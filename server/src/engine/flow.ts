// Machine à états de la partie : découverte des cartes → nuit → aube → débat → vote → nuit…
// Chaque transition prépare des répliques ; la suite se déclenche quand le narrateur a fini.

import {
  DYNAMIC,
  ROLE_REGISTRY,
  SETTINGS,
  getRole,
  pickRandom,
  type DeathCause,
  type NarrationId,
  type Next,
  type NightStepDef,
  type PhaseName,
  type PlayerId,
  type RoleDef,
  type RoleId,
  type Stage,
  type Winner,
} from '@lg/shared';
import { makeCtx, toCue, type Line, type Tx } from './tx';

// ---------- outils ----------

const STEPS: ReadonlyMap<string, NightStepDef> = new Map(
  Object.values(ROLE_REGISTRY).flatMap((role) => (role?.night ?? []).map((step) => [step.id, step] as const)),
);

export function stepDef(id: string): NightStepDef {
  const def = STEPS.get(id);
  if (!def) throw new Error(`Étape de nuit inconnue : ${id}`);
  return def;
}

/** Étape de nuit en cours, ou null. */
export function currentStep(tx: Tx): NightStepDef | null {
  const id = tx.s.phase.name === 'night' ? tx.s.phase.step : null;
  return id ? stepDef(id) : null;
}

function rolesInGame(tx: Tx): RoleDef[] {
  const ids = new Set(tx.s.players.map((p) => p.role).filter((r): r is RoleId => r !== null));
  return [...ids].map(getRole);
}

function setPhase(
  tx: Tx,
  name: PhaseName,
  stage: Stage,
  opts: { step?: string; actor?: PlayerId; deadline?: number } = {},
): void {
  tx.s.phase = {
    name,
    stage,
    step: opts.step ?? null,
    actor: opts.actor ?? null,
    deadline: opts.deadline ?? null,
  };
}

function pickLine(ids: NarrationId[], tx: Tx): NarrationId {
  return pickRandom(ids, tx.rng) ?? ids[0]!;
}

// ---------- narrateur ----------

/** Fait parler le narrateur, puis lance `then` quand toutes les répliques sont finies. */
export function say(tx: Tx, lines: Line[], then: Next): void {
  tx.s.speech = { queue: lines.map((l) => toCue(tx, l)), current: null, then };
  playNext(tx);
}

/** Réplique suivante, ou la suite du jeu si la file est vide. */
export function playNext(tx: Tx): void {
  const speech = tx.s.speech;
  if (!speech) return;
  const [cue, ...rest] = speech.queue;
  if (!cue) {
    tx.s.speech = null;
    run(tx, speech.then);
    return;
  }
  tx.s.speech = { ...speech, queue: rest, current: { seq: cue.seq, timeoutAt: tx.now + SETTINGS.narrationTimeoutMs } };
  tx.cues.push(cue);
  tx.s.subtitle = cue.text;
  revealDeath(tx, cue.seq);
}

/** La mort (et le rôle) d'un joueur devient publique au moment où le narrateur l'annonce. */
function revealDeath(tx: Tx, seq: number): void {
  const id = tx.s.pendingReveals[seq];
  if (id === undefined) return;
  const { [seq]: _done, ...rest } = tx.s.pendingReveals;
  tx.s.pendingReveals = rest;
  const p = tx.s.players.find((x) => x.id === id);
  if (p?.death) p.death = { ...p.death, announced: true };
}

function run(tx: Tx, next: Next): void {
  switch (next) {
    case 'revealCheck':
      return maybeStartNight(tx);
    case 'nightSteps':
      return startStep(tx, 0);
    case 'stepOpen':
      return openStep(tx);
    case 'stepNext':
      return startStep(tx, (tx.s.night?.current ?? 0) + 1);
    case 'afterDeaths':
      return afterDeaths(tx);
    case 'hunterOpen': {
      const actor = tx.s.phase.actor ?? undefined;
      return setPhase(tx, 'hunter', 'open', { actor, deadline: tx.now + SETTINGS.hunterTimeoutMs });
    }
    case 'debateOpen':
      tx.s.debateWarned = false;
      return setPhase(tx, 'debate', 'open', { deadline: tx.now + tx.s.options.debateMinutes * 60_000 });
    case 'voteOpen':
      tx.s.vote = { ballots: {} };
      return setPhase(tx, 'vote', 'open', { deadline: tx.now + SETTINGS.voteTimeoutMs });
    case 'none':
      return;
  }
}

// ---------- découverte des cartes ----------

export function startReveal(tx: Tx): void {
  setPhase(tx, 'reveal', 'intro');
  say(tx, [{ audioId: 'intro' }], 'revealCheck');
}

/** La nuit commence quand l'intro est finie ET que tout le monde a vu sa carte. */
export function maybeStartNight(tx: Tx): void {
  if (tx.s.phase.name !== 'reveal' || tx.s.speech) return;
  if (tx.s.phase.stage !== 'open') setPhase(tx, 'reveal', 'open');
  if (tx.s.players.every((p) => p.ready)) startNight(tx);
}

// ---------- nuit ----------

function startNight(tx: Tx): void {
  const number = (tx.s.night?.number ?? 0) + 1;
  tx.s.night = { number, steps: [], current: -1, attack: null, shields: [], kills: [], data: {} };
  tx.s.vote = null;
  const ctx = makeCtx(tx);
  const unique = new Map(rolesInGame(tx).flatMap((r) => (r.night ?? []).map((s) => [s.id, s] as const)));
  tx.s.night.steps = [...unique.values()]
    .filter((s) => s.activeTonight?.(ctx) ?? true)
    .sort((a, b) => a.order - b.order)
    .map((s) => s.id);

  setPhase(tx, 'night', 'intro');
  const lines: Line[] = [
    { audioId: pickLine(['night_1', 'night_2', 'night_3'], tx), sfx: 'snore', ambient: 'amb_night' },
  ];
  if (tx.s.options.seerMode === 'real') lines.push({ audioId: 'phone_up' });
  say(tx, lines, 'nightSteps');
}

function startStep(tx: Tx, index: number): void {
  const night = tx.s.night;
  if (!night) throw new Error('Pas de nuit en cours');
  night.current = index;
  const id = night.steps[index];
  if (id === undefined) return dawn(tx);
  setPhase(tx, 'night', 'intro', { step: id });
  say(tx, [stepDef(id).intro(makeCtx(tx))], 'stepOpen');
}

/** Le rôle agit, ou (s'il est mort / n'a rien à faire) on attend 6 à 10 s pour ne rien trahir. */
function openStep(tx: Tx): void {
  const def = currentStep(tx);
  if (!def) return;
  if (def.canAct(makeCtx(tx))) {
    setPhase(tx, 'night', 'open', { step: def.id, deadline: tx.now + def.timeoutMs });
    return;
  }
  const wait = SETTINGS.fakeTurnMinMs + tx.rng() * (SETTINGS.fakeTurnMaxMs - SETTINGS.fakeTurnMinMs);
  setPhase(tx, 'night', 'fake', { step: def.id, deadline: tx.now + Math.round(wait) });
}

export function closeStep(tx: Tx): void {
  const def = currentStep(tx);
  if (!def) return;
  setPhase(tx, 'night', 'outro', { step: def.id });
  say(tx, [def.outro(makeCtx(tx))], 'stepNext');
}

// ---------- aube et morts ----------

function dawn(tx: Tx): void {
  const night = tx.s.night;
  if (!night) throw new Error('Pas de nuit en cours');
  const deaths: Array<{ id: PlayerId; cause: DeathCause }> = [];
  if (night.attack !== null && !night.shields.includes(night.attack)) {
    deaths.push({ id: night.attack, cause: 'wolves' });
  }
  for (const kill of night.kills) {
    if (!deaths.some((d) => d.id === kill.id)) deaths.push(kill);
  }

  setPhase(tx, 'dawn', 'done');
  tx.s.afterDeaths = 'debate';
  const lines: Line[] = [{ audioId: pickLine(['day_1', 'day_2', 'day_3'], tx), sfx: 'rooster', ambient: 'amb_day' }];
  const deathLines = killPlayers(tx, deaths);
  lines.push(...(deathLines.length > 0 ? deathLines : [{ audioId: pickLine(['no_death_1', 'no_death_2'], tx) }]));
  say(tx, lines, 'afterDeaths');
}

const DEATH_TEXT: Record<DeathCause, (name: string, role: RoleId) => string> = {
  wolves: DYNAMIC.foundDead,
  poison: DYNAMIC.foundDead,
  vote: DYNAMIC.votedOut,
  hunter: DYNAMIC.hunterShot,
};

/** Tue les joueurs, prépare les annonces (une cloche par mort) et note les effets (tir du chasseur). */
export function killPlayers(tx: Tx, deaths: ReadonlyArray<{ id: PlayerId; cause: DeathCause }>): Line[] {
  const ctx = makeCtx(tx);
  const nightNumber = tx.s.night?.number ?? 0;
  const lines: Line[] = [];
  for (const death of deaths) {
    const p = tx.s.players.find((x) => x.id === death.id);
    if (!p || !p.alive || p.role === null) continue;
    p.alive = false;
    p.death = { cause: death.cause, night: nightNumber, announced: false };
    lines.push({
      sfx: death.cause === 'hunter' ? 'gunshot' : 'bell',
      ttsText: DEATH_TEXT[death.cause](p.name, p.role),
      reveals: p.id,
    });
    for (const effect of getRole(p.role).onDeath?.(ctx, p, death.cause) ?? []) {
      if (effect.kind === 'shoot') tx.s.shooters = [...tx.s.shooters, p.id];
    }
  }
  return lines;
}

function checkVictory(tx: Tx): Winner | null {
  const ctx = makeCtx(tx);
  const conditions = rolesInGame(tx)
    .map((r) => r.winCondition)
    .filter((c) => c !== undefined)
    .sort((a, b) => a.priority - b.priority);
  return conditions.find((c) => c.check(ctx))?.winner ?? null;
}

const WIN_LINES: Record<Winner, Line> = {
  village: { audioId: 'village_wins', sfx: 'village_win', ambient: null },
  loups: { audioId: 'wolves_win', sfx: 'wolves_win', ambient: null },
};

/** Après les annonces : tirs du chasseur, puis victoire, puis la suite (débat ou nuit). */
function afterDeaths(tx: Tx): void {
  const [shooter, ...others] = tx.s.shooters;
  const someoneToShoot = tx.s.players.some((p) => p.alive);
  if (shooter !== undefined && someoneToShoot) {
    tx.s.shooters = others;
    setPhase(tx, 'hunter', 'intro', { actor: shooter });
    say(tx, [{ audioId: 'hunter', sfx: 'reload' }], 'hunterOpen');
    return;
  }
  tx.s.shooters = [];
  const winner = checkVictory(tx);
  if (winner) {
    tx.s.winner = winner;
    setPhase(tx, 'end', 'done');
    say(tx, [WIN_LINES[winner]], 'none');
    return;
  }
  if (tx.s.afterDeaths === 'debate') startDebate(tx);
  else startNight(tx);
}

export function shoot(tx: Tx, target: PlayerId): void {
  const lines = killPlayers(tx, [{ id: target, cause: 'hunter' }]);
  setPhase(tx, 'hunter', 'done');
  say(tx, lines, 'afterDeaths');
}

// ---------- jour ----------

function startDebate(tx: Tx): void {
  setPhase(tx, 'debate', 'intro');
  tx.s.debateWarned = false;
  const id = `debate_${tx.s.options.debateMinutes}` as NarrationId;
  say(tx, [{ audioId: id }], 'debateOpen');
}

export function goVote(tx: Tx): void {
  setPhase(tx, 'vote', 'intro');
  say(tx, [{ audioId: 'vote', sfx: 'drumroll' }], 'voteOpen');
}

/** Majorité relative ; égalité ou aucune voix = personne n'est éliminé. */
export function tally(tx: Tx): void {
  const counts: Record<PlayerId, number> = {};
  for (const target of Object.values(tx.s.vote?.ballots ?? {})) {
    if (target !== null) counts[target] = (counts[target] ?? 0) + 1;
  }
  const max = Math.max(0, ...Object.values(counts));
  const top = Object.keys(counts).filter((id) => counts[id] === max);
  const eliminated = max > 0 && top.length === 1 ? top[0]! : null;

  tx.s.lastVote = { counts, eliminated };
  tx.s.vote = null;
  tx.s.afterDeaths = 'night';
  setPhase(tx, 'verdict', 'done');
  const lines = eliminated ? killPlayers(tx, [{ id: eliminated, cause: 'vote' }]) : [{ audioId: 'no_vote' as const }];
  say(tx, lines, 'afterDeaths');
}
