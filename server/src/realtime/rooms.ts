// Les parties en cours, en mémoire : création, arrivée des joueurs, retour après rechargement, robots.

import { randomBytes } from 'node:crypto';
import { pickRandom, type ErrorCode, type PlayerId, type Rng, type Session } from '@lg/shared';
import { BOT_NAMES, SERVER_CONFIG } from '../config';
import { createGame, type GameEngine } from '../engine/GameEngine';

export interface Room {
  code: string;
  engine: GameEngine;
  /** Jeton secret → joueur (null = l'appareil narrateur). Le jeton permet de retrouver sa place. */
  tokens: Map<string, PlayerId | null>;
  bots: PlayerId[];
  lastActivity: number;
  endedAt: number | null;
  /** Depuis quand plus aucun appareil narrateur n'est connecté (null = il est là). */
  narratorAwaySince: number | null;
}

export type RoomResult<T> = { ok: true; value: T } | { ok: false; error: ErrorCode };

export interface RegistryDeps {
  rng: Rng;
  newToken: () => string;
  newId: () => string;
}

export const defaultDeps = (): RegistryDeps => ({
  rng: Math.random,
  newToken: () => randomBytes(24).toString('base64url'),
  newId: () => `p_${randomBytes(6).toString('hex')}`,
});

const fail = <T>(error: ErrorCode): RoomResult<T> => ({ ok: false, error });

/** Code saisi par un joueur : majuscules, sans espaces ; null s'il est mal formé. */
export function normalizeCode(raw: string): string | null {
  const code = raw.trim().toUpperCase();
  const allowed = new RegExp(`^[${SERVER_CONFIG.codeAlphabet}]{${SERVER_CONFIG.codeLength}}$`);
  return allowed.test(code) ? code : null;
}

export class RoomRegistry {
  private readonly rooms = new Map<string, Room>();

  constructor(private readonly deps: RegistryDeps = defaultDeps()) {}

  get(code: string): Room | undefined {
    const normalized = normalizeCode(code);
    return normalized ? this.rooms.get(normalized) : undefined;
  }

  all(): Room[] {
    return [...this.rooms.values()];
  }

  /** Nouvelle partie : l'appareil qui la crée devient le narrateur. */
  create(now: number): RoomResult<{ room: Room; session: Session }> {
    if (this.rooms.size >= SERVER_CONFIG.maxRooms) return fail('serverFull');
    const code = this.freeCode();
    const engine = createGame({ code, rng: this.deps.rng });
    const room: Room = { code, engine, tokens: new Map(), bots: [], lastActivity: now, endedAt: null, narratorAwaySince: null };
    this.rooms.set(code, room);
    return { ok: true, value: { room, session: this.issueToken(room, null) } };
  }

  join(rawCode: string, name: string, now: number): RoomResult<{ room: Room; session: Session }> {
    const room = this.get(rawCode);
    if (!room) return fail('roomNotFound');
    const id = this.deps.newId();
    const joined = room.engine.join(id, name);
    if (!joined.ok) return fail(joined.error);
    room.lastActivity = now;
    return { ok: true, value: { room, session: this.issueToken(room, id) } };
  }

  /** Retour d'un joueur avec son jeton (après un rechargement ou une coupure). */
  resume(rawCode: string, token: string): RoomResult<{ room: Room; session: Session }> {
    const room = this.get(rawCode);
    if (!room) return fail('roomNotFound');
    const playerId = room.tokens.get(token);
    if (playerId === undefined) return fail('badToken');
    const stillThere = playerId === null || room.engine.snapshot.players.some((p) => p.id === playerId);
    if (!stillThere) return fail('badToken');
    return { ok: true, value: { room, session: { code: room.code, playerId, token } } };
  }

  /** Oublie le jeton d'un joueur retiré ou parti. */
  forget(room: Room, playerId: PlayerId): void {
    for (const [token, id] of room.tokens) if (id === playerId) room.tokens.delete(token);
  }

  // addBot / removeBot : le serveur a déjà vérifié que c'est le narrateur qui demande.
  addBot(room: Room, now: number): RoomResult<PlayerId> {
    if (room.bots.length >= SERVER_CONFIG.maxBots) return fail('tooManyBots');
    const taken = new Set(room.engine.snapshot.players.map((p) => p.name));
    const name = BOT_NAMES.find((n) => !taken.has(n)) ?? `Robot ${room.bots.length + 1}`;
    const id = `bot_${this.deps.newId()}`;
    const joined = room.engine.join(id, name);
    if (!joined.ok) return fail(joined.error);
    room.bots = [...room.bots, id];
    room.lastActivity = now;
    return { ok: true, value: id };
  }

  removeBot(room: Room, now: number): RoomResult<PlayerId> {
    const last = room.bots.at(-1);
    if (!last) return fail('noBot');
    const kicked = room.engine.kick(last);
    if (!kicked.ok) return fail(kicked.error);
    room.bots = room.bots.slice(0, -1);
    room.lastActivity = now;
    return { ok: true, value: last };
  }

  delete(code: string): void {
    this.rooms.delete(code);
  }

  /** Supprime les parties finies depuis 2 h, ou abandonnées. Renvoie les codes supprimés. */
  cleanup(now: number): string[] {
    const removed: string[] = [];
    for (const room of this.rooms.values()) {
      if (room.endedAt === null && room.engine.snapshot.phase.name === 'end') room.endedAt = now;
      const ended = room.endedAt !== null && now - room.endedAt >= SERVER_CONFIG.endedRoomTtlMs;
      const idle = now - room.lastActivity >= SERVER_CONFIG.idleRoomTtlMs;
      if (ended || idle) removed.push(room.code);
    }
    for (const code of removed) this.rooms.delete(code);
    return removed;
  }

  private issueToken(room: Room, playerId: PlayerId | null): Session {
    const token = this.deps.newToken();
    room.tokens.set(token, playerId);
    return { code: room.code, playerId, token };
  }

  private freeCode(): string {
    const letters = [...SERVER_CONFIG.codeAlphabet];
    for (let attempt = 0; attempt < 1000; attempt++) {
      const code = Array.from({ length: SERVER_CONFIG.codeLength }, () => pickRandom(letters, this.deps.rng)).join('');
      if (!this.rooms.has(code)) return code;
    }
    throw new Error('Impossible de trouver un code de partie libre');
  }
}
