// Machine à états de la partie : découverte des cartes → nuit → aube → débat → vote → nuit…
// Chaque transition prépare des répliques ; la suite se déclenche quand le narrateur a fini.

import {
  CARDS,
  DYNAMIC,
  RAVEN_KEY,
  RAVEN_VOTES,
  ROLE_REGISTRY,
  SEER_STEP,
  SETTINGS,
  SPECIAL_ROLES,
  getRole,
  pickRandom,
  type DeathCause,
  type GameEventId,
  type NarrationId,
  type Next,
  type NightStepDef,
  type PhaseName,
  type PlayerId,
  type PlayerState,
  type RoleDef,
  type RoleId,
  type SfxId,
  type Stage,
  type WinConditionDef,
  type Winner,
} from '@lg/shared';
import { drawSecretCard, logCardUse } from './secretCards';
import { makeCtx, toCue, type Line, type Tx } from './tx';

/** Une mort à annoncer ; `text` remplace la phrase habituelle (ex. coup de fusil). */
export interface Death {
  id: PlayerId;
  cause: DeathCause;
  text?: string;
}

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

/** Tous les joueurs de ce rôle sont morts et leur mort a été annoncée au village. */
function publiclyGone(tx: Tx, role: RoleId): boolean {
  return tx.s.players.filter((p) => p.role === role).every((p) => !p.alive && p.death?.announced === true);
}

export function setPhase(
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

const nightNumber = (tx: Tx) => tx.s.night?.number ?? 0;
const findPlayer = (tx: Tx, id: PlayerId) => tx.s.players.find((p) => p.id === id);

export function highlight(tx: Tx, text: string): void {
  tx.s.highlights = [...tx.s.highlights, text];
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
  const p = findPlayer(tx, id);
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
      // On peut voter dès le débat (et changer d'avis jusqu'à sa fin).
      tx.s.vote = { ballots: {} };
      return setPhase(tx, 'debate', 'open', { deadline: tx.now + debateMs(tx) });
    case 'debateResume':
      return resumeDebate(tx);
    case 'voteOpen':
      return openVote(tx);
    case 'none':
      return;
  }
}

// ---------- découverte des cartes ----------

export function startReveal(tx: Tx): void {
  setPhase(tx, 'reveal', 'intro');
  // Petite mise en scène : la vallée paisible, les loups au loin, puis la découverte des cartes.
  say(
    tx,
    [
      { audioId: 'prologue_1', ambient: 'amb_day' },
      { audioId: 'prologue_2', sfx: 'howl', ambient: 'amb_night' },
      { audioId: 'prologue_3' },
      ...(tx.s.options.explainRules ? rulesLines(tx) : []),
      { audioId: 'intro', ambient: null },
    ],
    'revealCheck',
  );
}

/** Ordre de présentation des personnages : les loups d'abord, les simples villageois à la fin. */
const ROLE_ORDER: ReadonlyArray<RoleId> = ['loup', 'loup-blanc', ...SPECIAL_ROLES, 'villageois'];

/**
 * Les règles en quelques phrases, puis seulement les personnages de cette partie
 * (la composition est publique : elle est affichée dans la salle d'attente).
 */
function rulesLines(tx: Tx): Line[] {
  const present = new Set(tx.s.players.map((p) => p.role));
  const lines: Line[] = [{ audioId: 'rules_1' }, { audioId: 'rules_2' }, { audioId: 'rules_3' }, { audioId: 'rules_4' }];
  if (tx.s.options.secretCards !== 'none') lines.push({ audioId: 'rules_cards' });
  lines.push({ audioId: 'rules_roles' });
  for (const role of ROLE_ORDER) {
    if (present.has(role)) lines.push({ audioId: `role_${role}` as NarrationId });
  }
  return lines;
}

/** La nuit commence quand l'intro est finie ET que tout le monde a vu sa carte. */
export function maybeStartNight(tx: Tx): void {
  if (tx.s.phase.name !== 'reveal' || tx.s.speech) return;
  if (tx.s.phase.stage !== 'open') setPhase(tx, 'reveal', 'open');
  if (tx.s.players.every((p) => p.ready)) startNight(tx);
}

// ---------- nuit ----------

function startNight(tx: Tx): void {
  const number = nightNumber(tx) + 1;
  tx.s.night = { number, steps: [], current: -1, attack: null, shields: [], kills: [], data: {} };
  tx.s.vote = null;
  tx.s.day = null;
  tx.s.debatePause = null;
  tx.s.event = rollNightEvent(tx, number);
  const ctx = makeCtx(tx);
  // Un rôle dont tous les porteurs sont morts, mort annoncée, n'est plus appelé : tout le village le sait.
  // (Un rôle vivant sans rien à faire reste appelé, avec une attente : là, ça cache vraiment quelque chose.)
  const unique = new Map(
    rolesInGame(tx)
      .filter((r) => !publiclyGone(tx, r.id))
      .flatMap((r) => (r.night ?? []).map((s) => [s.id, s] as const)),
  );
  tx.s.night.steps = [...unique.values()]
    .filter((s) => s.activeTonight?.(ctx) ?? true)
    .sort((a, b) => a.order - b.order)
    .map((s) => s.id);

  setPhase(tx, 'night', 'intro');
  const lines: Line[] = [{ audioId: pickLine(nightPool(tx, number), tx), sfx: 'snore', ambient: 'amb_night' }];
  if (tx.s.event) lines.push(eventLine(tx, tx.s.event));
  if (tx.s.options.seerMode === 'real') lines.push({ audioId: 'phone_up' });
  say(tx, lines, 'nightSteps');
}

// ---------- l'histoire avance : la phrase dépend de ce qui s'est passé ----------

/** À partir de combien de survivants on parle des « derniers survivants ». */
const LATE_GAME_ALIVE = 4;

const isLateGame = (tx: Tx) => tx.s.players.filter((p) => p.alive).length <= LATE_GAME_ALIVE;

/** Un loup est mort (et c'est annoncé) depuis la nuit dernière : la meute veut se venger. */
function wolfJustDied(tx: Tx, lastNight: number): boolean {
  return tx.s.players.some(
    (p) =>
      !p.alive &&
      (p.role === 'loup' || p.role === 'loup-blanc') &&
      p.death?.night === lastNight &&
      p.death.announced,
  );
}

function nightPool(tx: Tx, number: number): NarrationId[] {
  if (number === 1) return ['night_first_1', 'night_first_2'];
  if (wolfJustDied(tx, number - 1)) return ['night_revenge_1', 'night_revenge_2'];
  if (isLateGame(tx)) return ['night_late_1', 'night_late_2'];
  return ['night_1', 'night_2', 'night_3', 'night_4', 'night_5'];
}

const dayPool = (tx: Tx): NarrationId[] =>
  isLateGame(tx) ? ['day_late_1', 'day_late_2'] : ['day_1', 'day_2', 'day_3', 'day_4', 'day_5'];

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
  // Éclipse : la voyante est appelée comme d'habitude, mais son tour est simulé.
  const blinded = def.id === SEER_STEP && tx.s.event === 'eclipse';
  if (!blinded && def.canAct(makeCtx(tx))) {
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
  const outro = def.outro(makeCtx(tx));
  say(tx, Array.isArray(outro) ? outro : [outro], 'stepNext');
}

// ---------- aube ----------

/**
 * L'attaque des loups (ordre du brief) : piège, protections (salvateur, potion de vie),
 * pouvoirs de rôle (chaperon rouge, ancien), carte Protection ; sinon la cible meurt.
 */
function resolveAttack(tx: Tx, target: PlayerState, lines: Line[], deaths: Death[]): void {
  const ctx = makeCtx(tx);
  const night = nightNumber(tx);
  const trap = tx.s.traps.find((t) => t.target === target.id && t.night === night);
  if (trap) {
    const wolf = pickRandom(
      ctx.alive().filter((p) => ctx.isWolfPack(p.id)),
      tx.rng,
    );
    lines.push({ audioId: 'trap_used' });
    if (wolf) deaths.push({ id: wolf.id, cause: 'trap' });
    highlight(tx, `Nuit ${night} : le piège devant ${target.name} a eu raison d’un loup.`);
    return;
  }
  if (tx.s.night?.shields.includes(target.id)) {
    // Deux sources de protection : la sorcière (qui a déjà son moment fort) et le salvateur.
    const savedByWitch = tx.s.highlights.some((h) => h.startsWith(`Nuit ${night} :`) && h.includes(`sauvé ${target.name}`));
    if (!savedByWitch) highlight(tx, `Nuit ${night} : les loups ont attaqué ${target.name}, mais le salvateur veillait.`);
    return;
  }
  if (target.role && getRole(target.role).onAttacked?.(ctx, target)) {
    highlight(tx, `Nuit ${night} : les loups ont attaqué ${target.name}, qui a survécu.`);
    return;
  }
  const card = tx.s.cards[target.id];
  if (card && CARDS[card.id].protects) {
    logCardUse(tx, target.id, `a survécu à une attaque des loups la nuit ${night}`);
    lines.push({ audioId: 'protection_used' });
    return;
  }
  deaths.push({ id: target.id, cause: 'wolves' });
}

function dawn(tx: Tx): void {
  const night = tx.s.night;
  if (!night) throw new Error('Pas de nuit en cours');
  const lines: Line[] = [];
  const deaths: Death[] = [];
  const attacked = night.attack !== null ? findPlayer(tx, night.attack) : undefined;
  if (attacked?.alive) resolveAttack(tx, attacked, lines, deaths);
  for (const kill of night.kills) {
    if (!deaths.some((d) => d.id === kill.id)) deaths.push(kill);
  }
  tx.s.traps = tx.s.traps.filter((t) => t.night > night.number);

  setPhase(tx, 'dawn', 'done');
  tx.s.event = null;
  tx.s.afterDeaths = 'debate';
  const deathLines = killPlayers(tx, deaths);
  if (deathLines.length === 0) {
    lines.push({ audioId: pickLine(['no_death_1', 'no_death_2', 'no_death_3', 'no_death_4'], tx) });
  }

  // L'accusé du corbeau (s'il a survécu à la nuit) part au vote avec 2 voix contre lui.
  const ravenMemory = tx.s.roleData[RAVEN_KEY] as { accused: PlayerId | null } | undefined;
  const accused = ravenMemory?.accused ?? null;
  if (ravenMemory) tx.s.roleData[RAVEN_KEY] = { accused: null };
  tx.s.day = { raven: accused && findPlayer(tx, accused)?.alive ? accused : null, gagged: null, letters: [] };

  const dayLine: Line = { audioId: pickLine(dayPool(tx), tx), sfx: 'rooster', ambient: 'amb_day' };
  say(tx, [dayLine, ...lines, ...deathLines], 'afterDeaths');
}

// ---------- morts ----------

const DEATH_TEXT: Record<DeathCause, (name: string, role: RoleId, v: number) => string> = {
  wolves: DYNAMIC.foundDead,
  poison: DYNAMIC.foundDead,
  white_wolf: DYNAMIC.foundDead,
  trap: DYNAMIC.foundDead,
  vote: DYNAMIC.votedOut,
  hunter: DYNAMIC.hunterShot,
  grief: DYNAMIC.grief,
  gun: DYNAMIC.foundDead,
};

const SHOT_CAUSES: ReadonlyArray<DeathCause> = ['hunter', 'gun'];
/** Morts découvertes au petit matin : le village pleure (sauf si c'était un loup). */
const NIGHT_CAUSES: ReadonlyArray<DeathCause> = ['wolves', 'poison', 'white_wolf', 'trap'];

/** Bruitages d'une annonce de mort : un loup qui tombe est acclamé, une victime de la nuit pleurée. */
function deathSounds(cause: DeathCause, role: RoleId): Pick<Line, 'sfx' | 'sfxAfter'> {
  const wolf = getRole(role).camp === 'loups' || role === 'loup-blanc';
  const sfx: SfxId = SHOT_CAUSES.includes(cause) ? 'gunshot' : !wolf && NIGHT_CAUSES.includes(cause) ? 'cry' : 'bell';
  return wolf ? { sfx, sfxAfter: 'cheer' } : { sfx };
}

/**
 * Tue les joueurs et prépare les annonces (une cloche par mort), avec les morts en chaîne
 * (chagrin des amoureux), l'amulette, et les tirs du chasseur à venir.
 */
export function killPlayers(tx: Tx, deaths: ReadonlyArray<Death>): Line[] {
  const ctx = makeCtx(tx);
  const lines: Line[] = [];
  const queue = [...deaths];
  for (let death = queue.shift(); death !== undefined; death = queue.shift()) {
    const p = findPlayer(tx, death.id);
    if (!p || !p.alive || p.role === null) continue;
    const role = p.role;
    p.alive = false;
    p.death = { cause: death.cause, night: nightNumber(tx), announced: false };
    lines.push({
      ...deathSounds(death.cause, role),
      ttsText: death.text ?? DEATH_TEXT[death.cause](p.name, role, tx.s.seq + lines.length),
      reveals: p.id,
    });
    if (death.cause === 'grief') highlight(tx, `${p.name} est mort de chagrin après la mort de son amour.`);

    const card = tx.s.cards[p.id];
    if (card && death.cause === 'wolves' && CARDS[card.id].revealsWolf) {
      const wolf = pickRandom(
        ctx.alive().filter((w) => ctx.isWolfPack(w.id)),
        tx.rng,
      );
      if (wolf) {
        lines.push({ ttsText: DYNAMIC.amulet(p.name, wolf.name) });
        logCardUse(tx, p.id, `a révélé en mourant que ${wolf.name} était un loup`);
      }
    }
    // Les morts ne gardent pas leur carte (l'historique reste pour la fin).
    const { [p.id]: _gone, ...others } = tx.s.cards;
    tx.s.cards = others;

    for (const effect of getRole(role).onDeath?.(ctx, p, death.cause) ?? []) {
      if (effect.kind === 'shoot') tx.s.shooters = [...tx.s.shooters, p.id];
    }
    for (const r of rolesInGame(tx)) queue.push(...(r.afterAnyDeath?.(ctx, p) ?? []));
  }
  return lines;
}

// ---------- victoire ----------

/** Plus personne en vie : égalité (décision de Karlvin). */
const NOBODY_WINS: WinConditionDef = {
  winner: 'personne',
  priority: 0,
  check: (ctx) => ctx.alive().length === 0,
};

function checkVictory(tx: Tx): Winner | null {
  const ctx = makeCtx(tx);
  const conditions = new Set<WinConditionDef>([NOBODY_WINS]);
  for (const role of rolesInGame(tx)) {
    if (role.winCondition) conditions.add(role.winCondition);
    for (const extra of role.extraWins ?? []) conditions.add(extra);
  }
  const sorted = [...conditions].sort((a, b) => a.priority - b.priority);
  return sorted.find((c) => c.check(ctx))?.winner ?? null;
}

const WIN_LINES: Record<Winner, Line> = {
  village: { audioId: 'village_wins', sfx: 'village_win', ambient: null },
  loups: { audioId: 'wolves_win', sfx: 'wolves_win', ambient: null },
  'loup-blanc': { audioId: 'white_wolf_wins', sfx: 'wolves_win', ambient: null },
  amoureux: { audioId: 'lovers_win', sfx: 'village_win', ambient: null },
  personne: { audioId: 'nobody_wins', sfx: 'bell', ambient: null },
};

/** Après les annonces : tirs du chasseur, puis victoire, puis la suite (débat, nuit ou reprise du débat). */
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
  else if (tx.s.afterDeaths === 'debateResume') resumeDebate(tx);
  else startNight(tx);
}

export function shoot(tx: Tx, target: PlayerId): void {
  const shooter = findPlayer(tx, tx.s.phase.actor ?? '');
  const victim = findPlayer(tx, target);
  if (shooter && victim) highlight(tx, `Le chasseur ${shooter.name} a abattu ${victim.name} dans un dernier souffle.`);
  const lines = killPlayers(tx, [{ id: target, cause: 'hunter' }]);
  setPhase(tx, 'hunter', 'done');
  say(tx, lines, 'afterDeaths');
}

// ---------- événements surprises ----------

const DAY_EVENTS: ReadonlyArray<GameEventId> = ['orage', 'fete', 'brouillard', 'rumeur'];
/** La rumeur dit combien de loups restent ; au-delà de 4, elle dit « au moins quatre ». */
const RUMOR_MAX = 4;

/** Au début du débat : peut-être un orage, une fête, du brouillard ou une rumeur. */
function rollDayEvent(tx: Tx): GameEventId | null {
  if (!tx.s.options.events || tx.rng() >= SETTINGS.dayEventChance) return null;
  return pickRandom(DAY_EVENTS, tx.rng) ?? null;
}

/** À partir de la 2e nuit : peut-être une éclipse, s'il reste (pour le village) une voyante à aveugler. */
function rollNightEvent(tx: Tx, number: number): GameEventId | null {
  if (!tx.s.options.events || number < 2) return null;
  const seer = tx.s.players.some((p) => p.role === 'voyante') && !publiclyGone(tx, 'voyante');
  if (!seer || tx.rng() >= SETTINGS.nightEventChance) return null;
  return 'eclipse';
}

function eventLine(tx: Tx, event: GameEventId): Line {
  if (event === 'fete') return { audioId: 'event_fete', sfx: 'cheer' };
  if (event !== 'rumeur') return { audioId: `event_${event}` as NarrationId };
  const ctx = makeCtx(tx);
  const wolves = ctx.alive().filter((p) => ctx.isWolfPack(p.id)).length;
  return { audioId: `event_rumeur_${Math.min(RUMOR_MAX, Math.max(1, wolves))}` as NarrationId };
}

/** Durée du débat : réglage de l'hôte, raccourcie par l'orage ou allongée par la fête. */
function debateMs(tx: Tx): number {
  const base = tx.s.options.debateMinutes * 60_000;
  if (tx.s.event === 'orage') return Math.max(SETTINGS.stormMinDebateMs, Math.round(base * SETTINGS.stormDebateFactor));
  if (tx.s.event === 'fete') return base + SETTINGS.feastAddMs;
  return base;
}

// ---------- jour ----------

function startDebate(tx: Tx): void {
  setPhase(tx, 'debate', 'intro');
  tx.s.debateWarned = false;
  const lines: Line[] = [];
  if (tx.s.options.secretCards === 'screen') {
    const card = drawSecretCard(tx);
    if (card) lines.push(card);
  }
  const accused = tx.s.day?.raven ? findPlayer(tx, tx.s.day.raven) : undefined;
  if (accused?.alive) lines.push({ ttsText: DYNAMIC.raven(accused.name) });
  lines.push({ audioId: `debate_${tx.s.options.debateMinutes}` as NarrationId });
  tx.s.event = rollDayEvent(tx);
  if (tx.s.event) lines.push(eventLine(tx, tx.s.event));
  say(tx, lines, 'debateOpen');
}

/** Après un coup de fusil : le débat reprend là où il s'était arrêté. */
function resumeDebate(tx: Tx): void {
  const remaining = tx.s.debatePause ?? 0;
  tx.s.debatePause = null;
  tx.s.afterDeaths = 'night';
  setPhase(tx, 'debate', 'open', { deadline: tx.now + remaining });
}

export function goVote(tx: Tx): void {
  setPhase(tx, 'vote', 'intro');
  say(tx, [{ audioId: isLateGame(tx) ? 'vote_late_1' : 'vote', sfx: 'drumroll' }], 'voteOpen');
}

/** Ouvre le vote en gardant les bulletins déposés pendant le débat (s'ils sont encore valables). */
function openVote(tx: Tx): void {
  const voters = new Set(tx.s.players.filter((p) => p.alive && !tx.s.revealed.includes(p.id)).map((p) => p.id));
  const alive = new Set(tx.s.players.filter((p) => p.alive).map((p) => p.id));
  const early = Object.entries(tx.s.vote?.ballots ?? {}).filter(
    ([voter, target]) => voters.has(voter) && (target === null || alive.has(target)),
  );
  tx.s.vote = { ballots: Object.fromEntries(early) };
  setPhase(tx, 'vote', 'open', { deadline: tx.now + SETTINGS.voteTimeoutMs });
  if ([...voters].every((id) => id in (tx.s.vote?.ballots ?? {}))) tally(tx);
}

/** Poids d'un bulletin : 2 avec le Bulletin double (la carte est alors utilisée). */
function ballotWeight(tx: Tx, voter: PlayerId, target: PlayerId): number {
  const card = tx.s.cards[voter];
  const weight = card ? (CARDS[card.id].voteWeight ?? 1) : 1;
  if (weight !== 1) logCardUse(tx, voter, `a voté double contre ${findPlayer(tx, target)?.name ?? '?'}`);
  return weight;
}

/** Majorité relative, avec le corbeau (+2) et le bulletin double ; égalité = personne n'est éliminé. */
export function tally(tx: Tx): void {
  const counts: Record<PlayerId, number> = {};
  for (const [voter, target] of Object.entries(tx.s.vote?.ballots ?? {})) {
    if (target !== null) counts[target] = (counts[target] ?? 0) + ballotWeight(tx, voter, target);
  }
  const accused = tx.s.day?.raven;
  if (accused && findPlayer(tx, accused)?.alive) counts[accused] = (counts[accused] ?? 0) + RAVEN_VOTES;

  const max = Math.max(0, ...Object.values(counts));
  const top = Object.keys(counts).filter((id) => counts[id] === max);
  const eliminated = max > 0 && top.length === 1 ? top[0]! : null;

  tx.s.lastVote = { counts, eliminated, secret: tx.s.event === 'brouillard' };
  tx.s.vote = null;
  tx.s.afterDeaths = 'night';
  if (tx.s.day) tx.s.day = { ...tx.s.day, raven: null, gagged: null };
  setPhase(tx, 'verdict', 'done');
  say(tx, verdictLines(tx, eliminated), 'afterDeaths');
}

function verdictLines(tx: Tx, eliminated: PlayerId | null): Line[] {
  const p = eliminated ? findPlayer(tx, eliminated) : undefined;
  if (!p || !p.role) return [{ audioId: 'no_vote' }];
  if (getRole(p.role).onVotedOut?.(makeCtx(tx), p)) {
    tx.s.revealed = [...tx.s.revealed, p.id];
    highlight(tx, `${p.name}, l’idiot du village, a été épargné par le vote.`);
    return [{ ttsText: DYNAMIC.idiot(p.name) }];
  }
  return killPlayers(tx, [{ id: p.id, cause: 'vote' }]);
}
