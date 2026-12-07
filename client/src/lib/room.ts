// Connexion au serveur et état de la partie vue par CE téléphone.
// Un petit magasin simple, lu par React avec useSyncExternalStore.

import { useSyncExternalStore } from 'react';
import { io, type Socket } from 'socket.io-client';
import type {
  Ack,
  ClientToServerEvents,
  NarrationCue,
  RoomState,
  ServerToClientEvents,
  Session,
} from '@lg/shared';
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
  closed: 'kicked' | 'expired' | 'left' | null;
}

/** Temps de lecture d'une réplique tant qu'il n'y a pas de son (étape 7). */
const MS_PER_WORD = 380;
const MIN_READ_MS = 1800;
const MAX_READ_MS = 9000;
export function readingTime(text: string): number {
  const words = text.trim().split(/\s+/).length;
  return Math.min(MAX_READ_MS, Math.max(MIN_READ_MS, words * MS_PER_WORD));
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
  send<E extends 'room:leave' | 'room:addBot' | 'room:removeBot' | 'game:start' | 'game:restart'>(event: E): Promise<Ack>;
  send<E extends 'room:kick' | 'room:options' | 'game:action' | 'game:narrator'>(
    event: E,
    payload: Parameters<ClientToServerEvents[E]>[0],
  ): Promise<Ack>;
  send(event: keyof ClientToServerEvents, payload?: unknown): Promise<Ack> {
    const emit = this.socket.emitWithAck as (...args: unknown[]) => Promise<Ack>;
    return payload === undefined ? emit.call(this.socket, event) : emit.call(this.socket, event, payload);
  }

  async leave(): Promise<Ack> {
    const ack = await this.send('room:leave');
    if (ack.ok) this.forget();
    return ack;
  }

  /** Oublie la partie sur ce téléphone (retour à l'accueil). */
  forget(): void {
    clearSession();
    this.set({ session: null, room: null, cue: null, closed: null });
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
   * Narrateur « muet » (le son arrive à l'étape 7) : affiche la réplique,
   * puis dit au serveur qu'elle est finie. Le serveur ignore les numéros périmés.
   */
  private onCue(cue: NarrationCue): void {
    this.set({ cue });
    setTimeout(() => this.socket.emit('narration:ended', { seq: cue.seq }), readingTime(cue.text));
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
