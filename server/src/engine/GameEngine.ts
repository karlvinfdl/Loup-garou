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
  type NarratorAction,
  type PlayerId,
  type PlayerView,
  type Result,
  type Rng,
} from '@lg/shared';
import { applyAction, applyNarratorAction, pauseGame, resumeGame, tick } from './actions';
import { playNext } from './flow';
import { createState, join, kick, leave, restart, setOptions, start } from './lobby';
import type { Tx } from './tx';
import { buildView } from './views';

/** Sécurité : une boucle de minuteurs ne doit jamais tourner sans fin. */
const MAX_TICKS = 100;
/** Opération sans effet : on garde l'état tel quel. */
const SKIP = Symbol('skip');

function deepFreeze<T>(value: T): T {
  if (value && typeof value === 'object' && !Object.isFrozen(value)) {
    Object.freeze(value);
    for (const child of Object.values(value)) deepFreeze(child);
  }
  return value;
}

export interface CreateGameParams {
  code: string;
  rng?: Rng;
}

/** Nouvelle partie vide (créée par l'appareil narrateur). */
export function createGame(params: CreateGameParams): GameEngine {
  return new GameEngine(createState(params.code), params.rng ?? Math.random);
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

  // Les opérations ci-dessous sont réservées au narrateur : le serveur vérifie qui les demande.

  kick(target: PlayerId): Result {
    return this.commit(0, (tx) => kick(tx, target));
  }

  leave(id: PlayerId): Result {
    return this.commit(0, (tx) => leave(tx, id));
  }

  setOptions(patch: Partial<GameOptions>): Result {
    return this.commit(0, (tx) => setOptions(tx, patch));
  }

  start(now: number): Result {
    return this.commit(now, (tx) => start(tx));
  }

  /** Rejouer avec les mêmes joueurs (retour à la salle d'attente). */
  restart(): Result {
    return this.commit(0, (tx) => restart(tx));
  }

  narratorAction(action: NarratorAction, now: number): Result {
    return this.commit(now, (tx) => applyNarratorAction(tx, action));
  }

  submitAction(playerId: PlayerId, action: Action, now: number): Result {
    return this.commit(now, (tx) => applyAction(tx, playerId, action));
  }

  /** Le narrateur a fini de jouer la réplique `seq`. Les vieux numéros sont ignorés. */
  narrationEnded(seq: number, now: number): void {
    if (this.state.speech?.current?.seq !== seq) return;
    this.commit(now, (tx) => {
      // En pause : on retient que la réplique est finie, la suite viendra à la reprise.
      if (tx.s.paused) tx.s.paused.speechDone = true;
      else playNext(tx);
      return null;
    });
  }

  /** Narrateur déconnecté trop longtemps : pause automatique. */
  pauseForDisconnect(now: number): Result {
    return this.commit(now, (tx) => pauseGame(tx, 'disconnect'));
  }

  /** Le narrateur est revenu : on reprend si c'est sa déconnexion qui avait mis la pause. */
  resumeAfterReconnect(now: number): Result {
    if (this.state.paused?.reason !== 'disconnect') return ok();
    return this.commit(now, (tx) => resumeGame(tx));
  }

  /** À appeler régulièrement (ex. chaque seconde) : fait avancer les minuteurs. Renvoie true si la partie a changé. */
  advance(now: number): boolean {
    let changed = false;
    this.commit(now, (tx) => {
      for (let i = 0; i < MAX_TICKS && tick(tx); i++) changed = true;
      return changed ? null : SKIP;
    });
    return changed;
  }

  /** Vue filtrée d'un joueur ; null = l'appareil narrateur (aucun secret). */
  viewFor(playerId: PlayerId | null, now: number): PlayerView {
    return buildView(this.state, playerId, now);
  }

  /** Répliques à envoyer au haut-parleur depuis le dernier appel. */
  takeCues(): NarrationCue[] {
    const cues = this.outbox;
    this.outbox = [];
    return cues;
  }

  private commit(now: number, operation: (tx: Tx) => ErrorCode | null | typeof SKIP): Result {
    const tx: Tx = { s: structuredClone(this.state), now, rng: this.rng, cues: [] };
    const error = operation(tx);
    if (error === SKIP) return ok();
    if (error) return fail(error);
    this.state = deepFreeze(tx.s);
    this.outbox = [...this.outbox, ...tx.cues];
    return ok();
  }
}
