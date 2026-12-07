// Moteur de jeu pur : aucune connexion réseau, aucun minuteur interne.
// Le serveur l'appelle, lui passe l'heure (now), et relaie les répliques au haut-parleur.
// Chaque opération travaille sur une copie de l'état : en cas d'erreur, rien n'est modifié.

import {
  ERRORS,
  fail,
  ok,
  type Action,
  type ErrorCode,
  type GameOptions,
  type GameState,
  type NarrationCue,
  type PlayerId,
  type PlayerView,
  type Result,
  type Rng,
} from '@lg/shared';
import { applyAction, tick } from './actions';
import { playNext } from './flow';
import { createState, join, kick, setOptions, start } from './lobby';
import type { Tx } from './tx';
import { buildView } from './views';

/** Sécurité : une boucle de minuteurs ne doit jamais tourner sans fin. */
const MAX_TICKS = 100;

function deepFreeze<T>(value: T): T {
  if (value && typeof value === 'object' && !Object.isFrozen(value)) {
    Object.freeze(value);
    for (const child of Object.values(value)) deepFreeze(child);
  }
  return value;
}

export interface CreateGameParams {
  code: string;
  host: { id: PlayerId; name: string };
  rng?: Rng;
}

export type CreateGameResult = { ok: true; engine: GameEngine } | { ok: false; error: ErrorCode; message: string };

export function createGame(params: CreateGameParams): CreateGameResult {
  const state = createState(params.code, params.host.id, params.host.name);
  if (typeof state === 'string') return { ok: false, error: state, message: ERRORS[state] };
  return { ok: true, engine: new GameEngine(state, params.rng ?? Math.random) };
}

export class GameEngine {
  private state: GameState;
  private outbox: NarrationCue[] = [];

  constructor(
    initial: GameState,
    private readonly rng: Rng,
  ) {
    this.state = deepFreeze(structuredClone(initial));
  }

  /** État complet, en lecture seule (pour le serveur et les tests). */
  get snapshot(): Readonly<GameState> {
    return this.state;
  }

  join(id: PlayerId, name: string): Result {
    return this.commit(0, (tx) => join(tx, id, name));
  }

  kick(by: PlayerId, target: PlayerId): Result {
    return this.commit(0, (tx) => kick(tx, by, target));
  }

  setOptions(by: PlayerId, patch: Partial<GameOptions>): Result {
    return this.commit(0, (tx) => setOptions(tx, by, patch));
  }

  start(by: PlayerId, now: number): Result {
    return this.commit(now, (tx) => start(tx, by));
  }

  submitAction(playerId: PlayerId, action: Action, now: number): Result {
    return this.commit(now, (tx) => applyAction(tx, playerId, action));
  }

  /** Le haut-parleur a fini de jouer la réplique `seq`. Les vieux numéros sont ignorés. */
  narrationEnded(seq: number, now: number): void {
    this.commit(now, (tx) => {
      if (tx.s.speech?.current?.seq === seq) playNext(tx);
      return null;
    });
  }

  /** À appeler régulièrement (ex. chaque seconde) : fait avancer les minuteurs. */
  advance(now: number): void {
    this.commit(now, (tx) => {
      for (let i = 0; i < MAX_TICKS && tick(tx); i++);
      return null;
    });
  }

  viewFor(playerId: PlayerId, now: number): PlayerView {
    return buildView(this.state, playerId, now);
  }

  /** Répliques à envoyer au haut-parleur depuis le dernier appel. */
  takeCues(): NarrationCue[] {
    const cues = this.outbox;
    this.outbox = [];
    return cues;
  }

  private commit(now: number, operation: (tx: Tx) => ErrorCode | null): Result {
    const tx: Tx = { s: structuredClone(this.state), now, rng: this.rng, cues: [] };
    const error = operation(tx);
    if (error) return fail(error);
    this.state = deepFreeze(tx.s);
    this.outbox = [...this.outbox, ...tx.cues];
    return ok();
  }
}
