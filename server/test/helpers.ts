// Outils pour les tests : créer une partie, faire parler le narrateur, avancer le temps.

import { seededRng, type GameOptions, type PlayerState, type RoleId } from '@lg/shared';
import { createGame, type GameEngine } from '../src/engine/GameEngine';

export const HOST = 'p0';

export class Clock {
  now = 1_000_000;
  add(ms: number): number {
    this.now += ms;
    return this.now;
  }
}

export function newGame(players = 5, options: Partial<GameOptions> = {}, seed = 1): GameEngine {
  const res = createGame({ code: 'ABCD', host: { id: HOST, name: 'Joueur0' }, rng: seededRng(seed) });
  if (!res.ok) throw new Error(res.message);
  const engine = res.engine;
  for (let i = 1; i < players; i++) {
    const joined = engine.join(`p${i}`, `Joueur${i}`);
    if (!joined.ok) throw new Error(joined.message);
  }
  if (Object.keys(options).length > 0) {
    const set = engine.setOptions(HOST, options);
    if (!set.ok) throw new Error(set.message);
  }
  return engine;
}

/**
 * Laisse le narrateur finir toutes ses répliques et passe les attentes anti-triche,
 * jusqu'à ce que le jeu attende une action d'un joueur.
 */
export function settle(engine: GameEngine, clock: Clock): void {
  for (let i = 0; i < 500; i++) {
    const s = engine.snapshot;
    if (s.speech?.current) {
      engine.narrationEnded(s.speech.current.seq, clock.now);
      continue;
    }
    if (s.phase.name === 'night' && s.phase.stage === 'fake' && s.phase.deadline !== null) {
      clock.now = s.phase.deadline;
      engine.advance(clock.now);
      continue;
    }
    return;
  }
  throw new Error('settle : la partie ne s’arrête jamais');
}

/** Lance la partie et fait voir sa carte à tout le monde : on arrive au premier rôle de la nuit 1. */
export function startToNight(engine: GameEngine, clock: Clock): void {
  const started = engine.start(HOST, clock.now);
  if (!started.ok) throw new Error(started.message);
  settle(engine, clock);
  for (const p of engine.snapshot.players) engine.submitAction(p.id, { type: 'ready' }, clock.now);
  settle(engine, clock);
}

export function withRole(engine: GameEngine, role: RoleId): PlayerState[] {
  return engine.snapshot.players.filter((p) => p.role === role);
}

export function one(engine: GameEngine, role: RoleId): PlayerState {
  const p = withRole(engine, role)[0];
  if (!p) throw new Error(`Aucun joueur avec le rôle ${role}`);
  return p;
}

/** Un joueur vivant qui n'a aucun des rôles donnés. */
export function someoneElse(engine: GameEngine, ...exclude: RoleId[]): PlayerState {
  const p = engine.snapshot.players.find((x) => x.alive && x.role !== null && !exclude.includes(x.role));
  if (!p) throw new Error('Personne d’autre');
  return p;
}

export function step(engine: GameEngine): string | null {
  return engine.snapshot.phase.name === 'night' ? engine.snapshot.phase.step : null;
}

/** Les loups vivants choisissent tous la même cible. */
export function wolvesKill(engine: GameEngine, clock: Clock, target: string): void {
  for (const w of engine.snapshot.players.filter((p) => p.alive && p.role === 'loup')) {
    const r = engine.submitAction(w.id, { type: 'wolves.pick', target }, clock.now);
    if (!r.ok) throw new Error(r.message);
  }
  settle(engine, clock);
}

/** Termine le tour de la voyante sans rien regarder. */
export function seerSkip(engine: GameEngine, clock: Clock): void {
  if (step(engine) !== 'seer' || engine.snapshot.phase.stage !== 'open') return;
  engine.submitAction(one(engine, 'voyante').id, { type: 'seer.done' }, clock.now);
  settle(engine, clock);
}

export function witchPass(engine: GameEngine, clock: Clock): void {
  if (step(engine) !== 'witch' || engine.snapshot.phase.stage !== 'open') return;
  engine.submitAction(one(engine, 'sorciere').id, { type: 'witch.decide', save: false, poison: null }, clock.now);
  settle(engine, clock);
}

/** Saute le débat (l'hôte passe au vote). */
export function skipDebate(engine: GameEngine, clock: Clock): void {
  const r = engine.submitAction(HOST, { type: 'debate.skip' }, clock.now);
  if (!r.ok) throw new Error(r.message);
  settle(engine, clock);
}

/** Tous les vivants votent contre `target` (sauf `target`, qui vote contre personne). */
export function everyoneVotes(engine: GameEngine, clock: Clock, target: string | null): void {
  for (const p of engine.snapshot.players.filter((x) => x.alive)) {
    const t = p.id === target ? null : target;
    engine.submitAction(p.id, { type: 'vote', target: t }, clock.now);
  }
  settle(engine, clock);
}
