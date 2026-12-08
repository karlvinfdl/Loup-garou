// Connexion au serveur et état de la partie vue par CE téléphone.
// Un petit magasin simple, lu par React avec useSyncExternalStore.

import { useSyncExternalStore } from 'react';
import { io, type Socket } from 'socket.io-client';
import type {
  Ack,
  ClientToServerEvents,
  CloseReason,
  NarrationCue,
  RoomState,
  ServerToClientEvents,
  Session,
} from '@lg/shared';
import { speaker } from '../audio/speaker';
import { clearSession, loadSession, saveSession } from './session';

type GameSocket = Socket<ServerToClientEvents, ClientToServerEvents>;

export interface ClientState {
  connected: boolean;
  /** On essaie de retrouver sa place (au chargement). */
  resuming: boolean;
  session: Session | null;
  room: RoomState | null;
  /** Dernière réplique à dire (seulement sur l'appareil narrateur). */
  cue: NarrationCue | null;
  closed: CloseReason | null;
}

class RoomClient {
  private readonly socket: GameSocket = io({ transports: ['websocket', 'polling'] });
  private state: ClientState = {
    connected: false,
    resuming: loadSession() !== null,
    session: loadSession(),
    room: null,
    cue: null,
    closed: null,
  };
  private readonly listeners = new Set<() => void>();
  /** Les répliques se disent l'une après l'autre. */
  private speech: Promise<void> = Promise.resolve();
  /** Téléphone d'un joueur : la réplique en cours, et la suivante (on saute celles en retard). */
  private playerSpeaking = false;
  private playerNext: NarrationCue | null = null;

  constructor() {
    this.socket.on('connect', () => {
      this.set({ connected: true });
      void this.resume();
    });
    this.socket.on('disconnect', () => this.set({ connected: false }));
    this.socket.on('state', (room) => this.set({ room }));
    this.socket.on('cue', (cue) => this.onCue(cue));
    this.socket.on('closed', (reason) => {
      clearSession();
      this.set({ session: null, room: null, cue: null, closed: reason });
    });
  }

  readonly subscribe = (listener: () => void): (() => void) => {
    this.listeners.add(listener);
    return () => this.listeners.delete(listener);
  };

  readonly getSnapshot = (): ClientState => this.state;

  /** Crée une partie : cet appareil devient le narrateur. */
  async create(): Promise<Ack> {
    return this.enter(await this.socket.emitWithAck('room:create'));
  }

  async join(code: string, name: string): Promise<Ack> {
    return this.enter(await this.socket.emitWithAck('room:join', { code, name }));
  }

  /** Envoie une demande au serveur et renvoie sa réponse. */
  send<E extends 'room:leave' | 'room:addBot' | 'room:removeBot' | 'room:close' | 'game:start' | 'game:restart'>(
    event: E,
  ): Promise<Ack>;
  send<E extends 'room:kick' | 'room:options' | 'game:action' | 'game:narrator'>(
    event: E,
    payload: Parameters<ClientToServerEvents[E]>[0],
  ): Promise<Ack>;
  send(event: keyof ClientToServerEvents, payload?: unknown): Promise<Ack> {
    const emit = this.socket.emitWithAck as (...args: unknown[]) => Promise<Ack>;
    return payload === undefined ? emit.call(this.socket, event) : emit.call(this.socket, event, payload);
  }

  /** Quitte la salle d'attente : on disparaît de la liste des joueurs. */
  async leave(): Promise<Ack> {
    const ack = await this.send('room:leave');
    if (ack.ok) this.forget('left');
    return ack;
  }

  /** Narrateur : ferme la partie pour tout le monde. */
  async close(): Promise<Ack> {
    const ack = await this.send('room:close');
    if (ack.ok) this.forget();
    return ack;
  }

  /** Oublie la partie sur ce téléphone (retour à l'accueil, avec un petit message si `reason`). */
  forget(reason: CloseReason | null = null): void {
    clearSession();
    speaker.halt();
    this.playerNext = null;
    this.set({ session: null, room: null, cue: null, closed: reason });
  }

  private enter(ack: Ack<{ session: Session }>): Ack {
    if (ack.ok) {
      saveSession(ack.session);
      this.set({ session: ack.session, closed: null });
    }
    return ack;
  }

  private async resume(): Promise<void> {
    const session = this.state.session;
    if (!session) return this.set({ resuming: false });
    const ack = await this.socket.emitWithAck('room:resume', { code: session.code, token: session.token });
    if (!ack.ok) {
      clearSession();
      this.set({ session: null, room: null });
    }
    this.set({ resuming: false });
  }

  /**
   * Appareil narrateur : dit la réplique (son), puis prévient le serveur qu'elle est finie.
   * Si le son a été transféré sur un autre appareil, c'est lui qui prévient (sinon : secours de 15 s).
   * Si la page est ouverte deux fois, seule celle qui parle prévient (l'autre finirait trop tôt).
   */
  private onCue(cue: NarrationCue): void {
    if (this.state.room && !this.state.room.isNarrator) return this.onPlayerCue(cue);
    this.set({ cue });
    const room = this.state.session?.code ?? '';
    this.speech = this.speech
      .then(() => speaker.say(cue, room))
      .catch(() => undefined)
      .then(() => speaker.shouldReport())
      .then((report) => {
        if (report) this.socket.emit('narration:ended', { seq: cue.seq });
      })
      .catch(() => undefined);
  }

  /**
   * Téléphone d'un joueur à distance : il dit la réplique s'il a activé le son du narrateur.
   * Il ne prévient jamais le serveur (c'est le narrateur qui mène) ; s'il prend du retard,
   * il saute aux dernières répliques au lieu de les empiler.
   */
  private onPlayerCue(cue: NarrationCue): void {
    if (!speaker.settings.phoneVoice) return;
    if (this.playerSpeaking) {
      this.playerNext = cue;
      return;
    }
    this.playerSpeaking = true;
    const room = this.state.session?.code ?? '';
    void speaker
      .say(cue, room)
      .catch(() => undefined)
      .then(() => {
        this.playerSpeaking = false;
        const next = this.playerNext;
        this.playerNext = null;
        if (next) this.onPlayerCue(next);
      });
  }

  private set(patch: Partial<ClientState>): void {
    this.state = { ...this.state, ...patch };
    for (const listener of this.listeners) listener();
  }
}

export const roomClient = new RoomClient();

export function useRoom(): ClientState {
  return useSyncExternalStore(roomClient.subscribe, roomClient.getSnapshot);
}
