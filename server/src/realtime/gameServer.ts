// Branche Socket.io sur les parties.
// - Chaque téléphone de joueur ne reçoit que SA vue filtrée.
// - L'appareil narrateur (tablette, téléphone posé sur la table) n'est pas un joueur :
//   il reçoit la vue publique, les répliques à dire, et a les boutons de l'organisateur.

import type { Server, Socket } from 'socket.io';
import { z } from 'zod';
import {
  ERRORS,
  SETTINGS,
  type Ack,
  type ClientToServerEvents,
  type CloseReason,
  type ErrorCode,
  type GameOptions,
  type GameState,
  type PlayerId,
  type RoomState,
  type ServerToClientEvents,
  type Session,
} from '@lg/shared';
import { SERVER_CONFIG } from '../config';
import { logger } from '../logger';
import { BotDriver } from './bots';
import { RoomRegistry, type Room } from './rooms';

interface SocketData {
  code?: string;
  /** null = l'appareil narrateur ; undefined = pas encore dans une partie. */
  playerId?: PlayerId | null;
}

export type GameIo = Server<ClientToServerEvents, ServerToClientEvents, Record<string, never>, SocketData>;
type GameSocket = Socket<ClientToServerEvents, ServerToClientEvents, Record<string, never>, SocketData>;

const CLEANUP_EVERY_MS = 60_000;

// ---------- Vérification des messages reçus ----------

const id = z.string().min(1).max(64);
const joinSchema = z.object({ code: z.string().max(10), name: z.string().max(100) });
const resumeSchema = z.object({ code: z.string().max(10), token: z.string().min(1).max(100) });
const kickSchema = z.object({ playerId: id });
const seqSchema = z.object({ seq: z.number().int().nonnegative() });
const optionsSchema = z
  .object({
    debateMinutes: z.union([z.literal(1), z.literal(2), z.literal(3), z.literal(5)]),
    seerMode: z.enum(['phone', 'real']),
    secretCards: z.enum(['none', 'screen']),
    wolves: z.number().int().min(0).max(SETTINGS.maxPlayers).nullable(),
    specialRoles: z.array(z.string().max(30)).max(20).nullable(),
    explainRules: z.boolean(),
    events: z.boolean(),
  })
  .partial()
  .strict();
const actionSchema = z.discriminatedUnion('type', [
  z.object({ type: z.literal('ready') }),
  z.object({ type: z.literal('wolves.pick'), target: id }),
  z.object({ type: z.literal('wolves.chat'), text: z.string().max(500) }),
  z.object({ type: z.literal('seer.look'), target: id }),
  z.object({ type: z.literal('seer.done') }),
  z.object({ type: z.literal('witch.decide'), save: z.boolean(), poison: id.nullable() }),
  z.object({ type: z.literal('hunter.shoot'), target: id }),
  z.object({ type: z.literal('vote'), target: id.nullable() }),
  z.object({ type: z.literal('cupid.pick'), a: id, b: id }),
  z.object({ type: z.literal('guardian.protect'), target: id }),
  z.object({ type: z.literal('whiteWolf.pick'), target: id.nullable() }),
  z.object({ type: z.literal('raven.pick'), target: id.nullable() }),
  z.object({ type: z.literal('card.use'), target: id.optional(), message: z.string().max(500).optional() }),
]);
const narratorActionSchema = z.discriminatedUnion('type', [
  z.object({ type: z.literal('debate.addTime') }),
  z.object({ type: z.literal('debate.skip') }),
  z.object({ type: z.literal('pause') }),
  z.object({ type: z.literal('resume') }),
]);

type Failure = Extract<Ack, { ok: false }>;
const failure = (error: ErrorCode): Failure => ({ ok: false, error, message: ERRORS[error] });

/** Une réponse sûre même si l'appareil n'a pas fourni de fonction de réponse. */
function safeReply<T extends object>(reply: unknown): (r: Ack<T>) => void {
  return typeof reply === 'function' ? (reply as (r: Ack<T>) => void) : () => {};
}

const playerRoom = (code: string, playerId: PlayerId) => `${code}:p:${playerId}`;
const narratorRoom = (code: string) => `${code}:narrateur`;

type Operation = () => ErrorCode | null;

// ---------- Le serveur de jeu ----------

export interface GameServerOptions {
  registry?: RoomRegistry;
  bots?: BotDriver;
  now?: () => number;
  /** false dans les tests qui avancent le temps à la main. */
  autoTick?: boolean;
}

/** Nombre de répliques dynamiques gardées en mémoire par partie. */
const SPOKEN_MEMORY = 60;

export class GameServer {
  readonly registry: RoomRegistry;
  private readonly bots: BotDriver;
  private readonly now: () => number;
  private readonly lastSent = new Map<string, Readonly<GameState>>();
  /** Répliques dynamiques récemment envoyées à chaque narrateur (seules autorisées sur /api/tts). */
  private readonly spoken = new Map<string, string[]>();
  private timer: NodeJS.Timeout | null = null;
  private lastCleanup = 0;

  constructor(
    private readonly io: GameIo,
    options: GameServerOptions = {},
  ) {
    this.registry = options.registry ?? new RoomRegistry();
    this.bots = options.bots ?? new BotDriver();
    this.now = options.now ?? Date.now;
    io.on('connection', (socket) => this.onConnection(socket));
    if (options.autoTick !== false) this.timer = setInterval(() => this.tick(), SERVER_CONFIG.tickMs);
  }

  /** La partie existe et ce texte vient d'elle : le narrateur peut le faire dire par la voix. */
  allowsTts(code: string, text: string): boolean {
    return !!this.registry.get(code) && (this.spoken.get(code)?.includes(text) ?? false);
  }

  stop(): void {
    if (this.timer) clearInterval(this.timer);
    this.timer = null;
  }

  /** Fait avancer minuteurs et robots, envoie ce qui a changé, nettoie les vieilles parties. */
  tick(): void {
    const now = this.now();
    for (const room of this.registry.all()) {
      try {
        this.watchNarrator(room, now);
        room.engine.advance(now);
        this.bots.tick(room, now);
        this.sync(room);
      } catch (error) {
        logger.error(`Partie ${room.code} : erreur pendant le tick`, error);
      }
    }
    if (now - this.lastCleanup >= CLEANUP_EVERY_MS) {
      this.lastCleanup = now;
      for (const code of this.registry.cleanup(now)) this.closeRoom(code);
    }
  }

  /** Pause automatique si plus aucun appareil narrateur n'est connecté depuis 30 s ; reprise à son retour. */
  private watchNarrator(room: Room, now: number): void {
    const present = (this.io.sockets.adapter.rooms.get(narratorRoom(room.code))?.size ?? 0) > 0;
    if (present) {
      room.narratorAwaySince = null;
      room.engine.resumeAfterReconnect(now);
      return;
    }
    room.narratorAwaySince ??= now;
    if (now - room.narratorAwaySince >= SERVER_CONFIG.narratorGraceMs && !room.engine.snapshot.paused) {
      if (room.engine.pauseForDisconnect(now).ok) logger.info(`Partie ${room.code} : narrateur absent, pause`);
    }
  }

  private onConnection(socket: GameSocket): void {
    this.limitRate(socket);
    const on = (event: keyof ClientToServerEvents, handler: (...args: unknown[]) => void) => {
      socket.on(event, ((...args: unknown[]) => {
        try {
          handler(...args);
        } catch (error) {
          logger.error(`Erreur sur l'événement ${event}`, error);
          safeReply(args.at(-1))(failure('badRequest'));
        }
      }) as never);
    };

    // --- Entrer dans une partie ---

    on('room:create', (reply) => {
      const respond = safeReply<{ session: Session }>(reply);
      const created = this.registry.create(this.now());
      if (!created.ok) return respond(failure(created.error));
      logger.info(`Partie ${created.value.room.code} créée`);
      this.bind(socket, created.value.room, created.value.session, respond);
    });

    on('room:join', (payload, reply) => {
      const respond = safeReply<{ session: Session }>(reply);
      const parsed = joinSchema.safeParse(payload);
      if (!parsed.success) return respond(failure('badRequest'));
      const joined = this.registry.join(parsed.data.code, parsed.data.name, this.now());
      if (!joined.ok) return respond(failure(joined.error));
      this.bind(socket, joined.value.room, joined.value.session, respond);
    });

    on('room:resume', (payload, reply) => {
      const respond = safeReply<{ session: Session }>(reply);
      const parsed = resumeSchema.safeParse(payload);
      if (!parsed.success) return respond(failure('badRequest'));
      const resumed = this.registry.resume(parsed.data.code, parsed.data.token);
      if (!resumed.ok) return respond(failure(resumed.error));
      this.bind(socket, resumed.value.room, resumed.value.session, respond);
    });

    // --- Joueurs ---

    on('room:leave', (reply) => {
      this.asPlayer(socket, reply, (room, me) => () => {
        const result = room.engine.leave(me);
        if (!result.ok) return result.error;
        this.dismiss(room, me, 'left');
        return null;
      });
    });

    on('game:action', (payload, reply) => {
      const parsed = actionSchema.safeParse(payload);
      this.asPlayer(socket, reply, (room, me) => () => {
        if (!parsed.success) return 'badRequest';
        const result = room.engine.submitAction(me, parsed.data, this.now());
        return result.ok ? null : result.error;
      });
    });

    // --- Appareil narrateur ---

    on('room:kick', (payload, reply) => {
      const parsed = kickSchema.safeParse(payload);
      this.asNarrator(socket, reply, (room) => () => {
        if (!parsed.success) return 'badRequest';
        const target = parsed.data.playerId;
        const result = room.engine.kick(target);
        if (!result.ok) return result.error;
        if (room.bots.includes(target)) {
          room.bots = room.bots.filter((b) => b !== target);
          this.bots.forget(target);
        }
        this.dismiss(room, target, 'kicked');
        return null;
      });
    });

    on('room:options', (payload, reply) => {
      const parsed = optionsSchema.safeParse(payload);
      this.asNarrator(socket, reply, (room) => () => {
        if (!parsed.success) return 'badOption';
        // Le moteur revérifie tout (rôles connus, nombre de loups…).
        const result = room.engine.setOptions(parsed.data as Partial<GameOptions>);
        return result.ok ? null : result.error;
      });
    });

    on('room:addBot', (reply) => {
      this.asNarrator(socket, reply, (room) => () => {
        const added = this.registry.addBot(room, this.now());
        return added.ok ? null : added.error;
      });
    });

    on('room:removeBot', (reply) => {
      this.asNarrator(socket, reply, (room) => () => {
        const removed = this.registry.removeBot(room, this.now());
        if (!removed.ok) return removed.error;
        this.bots.forget(removed.value);
        return null;
      });
    });

    on('room:close', (reply) => {
      const room = this.roomOf(socket);
      const respond = safeReply(reply);
      if (!room || socket.data.playerId === undefined) return respond(failure('notInRoom'));
      if (socket.data.playerId !== null) return respond(failure('notNarrator'));
      this.registry.delete(room.code);
      respond({ ok: true });
      this.closeRoom(room.code, 'closed');
    });

    on('game:start', (reply) => {
      this.asNarrator(socket, reply, (room) => () => {
        const result = room.engine.start(this.now());
        return result.ok ? null : result.error;
      });
    });

    on('game:restart', (reply) => {
      this.asNarrator(socket, reply, (room) => () => {
        const result = room.engine.restart();
        if (!result.ok) return result.error;
        room.endedAt = null;
        return null;
      });
    });

    on('game:narrator', (payload, reply) => {
      const parsed = narratorActionSchema.safeParse(payload);
      this.asNarrator(socket, reply, (room) => () => {
        if (!parsed.success) return 'badRequest';
        const result = room.engine.narratorAction(parsed.data, this.now());
        return result.ok ? null : result.error;
      });
    });

    on('narration:ended', (payload) => {
      const parsed = seqSchema.safeParse(payload);
      const room = this.roomOf(socket);
      // Seul l'appareil narrateur peut dire qu'une réplique est finie.
      if (!parsed.success || !room || socket.data.playerId !== null) return;
      room.engine.narrationEnded(parsed.data.seq, this.now());
      this.sync(room);
    });
  }

  /** Anti-inondation : un appareil ne peut pas envoyer plus de N messages par fenêtre. */
  private limitRate(socket: GameSocket): void {
    let windowStart = this.now();
    let count = 0;
    socket.use((_packet, next) => {
      const now = this.now();
      if (now - windowStart >= SERVER_CONFIG.rateWindowMs) {
        windowStart = now;
        count = 0;
      }
      count += 1;
      if (count > SERVER_CONFIG.rateMaxEvents) return next(new Error('trop de messages'));
      next();
    });
  }

  /** Demande d'un joueur (pas le narrateur). */
  private asPlayer(socket: GameSocket, reply: unknown, build: (room: Room, me: PlayerId) => Operation): void {
    const room = this.roomOf(socket);
    const me = socket.data.playerId;
    if (!room || me === undefined) return safeReply(reply)(failure('notInRoom'));
    if (me === null) return safeReply(reply)(failure('badRequest'));
    this.run(room, reply, build(room, me));
  }

  /** Demande réservée à l'appareil narrateur. */
  private asNarrator(socket: GameSocket, reply: unknown, build: (room: Room) => Operation): void {
    const room = this.roomOf(socket);
    if (!room || socket.data.playerId === undefined) return safeReply(reply)(failure('notInRoom'));
    if (socket.data.playerId !== null) return safeReply(reply)(failure('notNarrator'));
    this.run(room, reply, build(room));
  }

  private run(room: Room, reply: unknown, operation: Operation): void {
    const error = operation();
    room.lastActivity = this.now();
    safeReply(reply)(error ? failure(error) : { ok: true });
    this.sync(room);
  }

  private roomOf(socket: GameSocket): Room | undefined {
    return socket.data.code ? this.registry.get(socket.data.code) : undefined;
  }

  /** Relie cet appareil à sa place (joueur ou narrateur), puis lui envoie tout de suite sa vue. */
  private bind(
    socket: GameSocket,
    room: Room,
    session: Session,
    respond: (r: Ack<{ session: Session }>) => void,
  ): void {
    this.unbind(socket);
    socket.data = { code: room.code, playerId: session.playerId };
    const own = session.playerId === null ? narratorRoom(room.code) : playerRoom(room.code, session.playerId);
    void socket.join([room.code, own]);
    respond({ ok: true, session });
    this.sync(room);
    socket.emit('state', this.stateFor(room, session.playerId));
  }

  private unbind(socket: GameSocket): void {
    const { code, playerId } = socket.data;
    if (code) {
      void socket.leave(code);
      if (playerId === null) void socket.leave(narratorRoom(code));
      else if (playerId !== undefined) void socket.leave(playerRoom(code, playerId));
    }
    socket.data = {};
  }

  /** Un joueur sort de la partie : on oublie son jeton et on prévient ses téléphones. */
  private dismiss(room: Room, playerId: PlayerId, reason: 'kicked' | 'left'): void {
    this.registry.forget(room, playerId);
    this.io.to(playerRoom(room.code, playerId)).emit('closed', reason);
    for (const socket of this.io.of('/').sockets.values()) {
      if (socket.data.code === room.code && socket.data.playerId === playerId) this.unbind(socket);
    }
  }

  private closeRoom(code: string, reason: CloseReason = 'expired'): void {
    this.lastSent.delete(code);
    this.spoken.delete(code);
    this.io.to(code).emit('closed', reason);
    for (const socket of this.io.of('/').sockets.values()) {
      if (socket.data.code === code) this.unbind(socket);
    }
    logger.info(`Partie ${code} supprimée`);
  }

  /** Envoie les répliques au narrateur et, si la partie a changé, sa vue à chacun. */
  private sync(room: Room): void {
    for (const cue of room.engine.takeCues()) {
      if (cue.ttsText) {
        const recent = [...(this.spoken.get(room.code) ?? []), cue.ttsText].slice(-SPOKEN_MEMORY);
        this.spoken.set(room.code, recent);
      }
      this.io.to(narratorRoom(room.code)).emit('cue', cue);
      // Les joueurs aussi : leur téléphone ne la dit que s'ils ont activé le son du narrateur.
      this.io.to(room.code).except(narratorRoom(room.code)).emit('cue', cue);
    }
    const state = room.engine.snapshot;
    if (this.lastSent.get(room.code) === state) return;
    this.lastSent.set(room.code, state);
    this.io.to(narratorRoom(room.code)).emit('state', this.stateFor(room, null));
    for (const player of state.players) {
      if (room.bots.includes(player.id)) continue;
      this.io.to(playerRoom(room.code, player.id)).emit('state', this.stateFor(room, player.id));
    }
  }

  private stateFor(room: Room, playerId: PlayerId | null): RoomState {
    return {
      view: room.engine.viewFor(playerId, this.now()),
      bots: [...room.bots],
      isNarrator: playerId === null,
    };
  }
}
