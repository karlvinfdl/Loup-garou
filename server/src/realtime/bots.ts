// Robots de test : ils jouent au hasard, avec 2 à 5 s de délai.
// Un robot loup suit le choix des loups humains (ou celui des autres robots loups).
// Ils ne voient que leur propre vue filtrée, exactement comme un vrai joueur.

import { pickRandom, shuffled, type Action, type PlayerId, type PlayerView, type Rng } from '@lg/shared';
import { SERVER_CONFIG } from '../config';
import type { Room } from './rooms';

/** Ce que le robot veut faire, et une clé qui reste la même tant que la situation ne change pas. */
export interface BotWish {
  action: Action;
  key: string;
}

function phaseKey(view: PlayerView): string {
  const { name, stage, step } = view.phase;
  return `${name}:${stage}:${step ?? ''}:${view.nightNumber}`;
}

function wolvesWish(view: PlayerView, bots: ReadonlySet<PlayerId>, rng: Rng): BotWish | null {
  const me = view.me;
  const wolves = me?.night?.wolves;
  if (!me || !wolves) return null;
  const picks = Object.entries(wolves.picks);
  const humanPick = picks.find(([wolf]) => !bots.has(wolf))?.[1];
  const valid = (t: PlayerId | undefined) => (t !== undefined && wolves.targets.includes(t) ? t : undefined);
  const desired =
    valid(humanPick) ?? valid(wolves.picks[me.id]) ?? valid(picks[0]?.[1]) ?? pickRandom(wolves.targets, rng);
  if (desired === undefined || wolves.picks[me.id] === desired) return null;
  // La clé change si un humain change d'avis : le robot le suit, avec un nouveau délai.
  return { action: { type: 'wolves.pick', target: desired }, key: `wolves:${humanPick ?? 'robots'}` };
}

/** Décision d'un robot à partir de sa vue (null = rien à faire). */
export function botWish(view: PlayerView, bots: ReadonlySet<PlayerId>, rng: Rng): BotWish | null {
  const me = view.me;
  if (!me) return null;
  const base = phaseKey(view);
  const others = view.players.filter((p) => p.alive && p.id !== me.id).map((p) => p.id);

  if (view.phase.name === 'reveal' && !me.ready) return { action: { type: 'ready' }, key: `${base}:ready` };

  const wolves = wolvesWish(view, bots, rng);
  if (wolves) return { ...wolves, key: `${base}:${wolves.key}` };

  const seer = me.night?.seer;
  if (seer && !seer.done) {
    if (seer.target === null) {
      const target = pickRandom(seer.targets, rng);
      if (target) return { action: { type: 'seer.look', target }, key: `${base}:look` };
    }
    return { action: { type: 'seer.done' }, key: `${base}:done` };
  }

  const witch = me.night?.witch;
  if (witch) {
    const save = witch.canHeal && witch.victim !== null && rng() < 0.5;
    const poison = witch.canPoison && rng() < 0.2 ? (pickRandom(witch.targets, rng) ?? null) : null;
    return { action: { type: 'witch.decide', save, poison }, key: `${base}:witch` };
  }

  const night = me.night;
  if (night?.cupid) {
    const [a, b] = shuffled(night.cupid.targets, rng);
    if (a && b) return { action: { type: 'cupid.pick', a, b }, key: `${base}:cupid` };
  }
  if (night?.guardian) {
    const target = pickRandom(night.guardian.targets, rng);
    if (target) return { action: { type: 'guardian.protect', target }, key: `${base}:guardian` };
  }
  if (night?.whiteWolf) {
    const target = rng() < 0.5 ? (pickRandom(night.whiteWolf.targets, rng) ?? null) : null;
    return { action: { type: 'whiteWolf.pick', target }, key: `${base}:whiteWolf` };
  }
  if (night?.raven) {
    const target = rng() < 0.6 ? (pickRandom(night.raven.targets, rng) ?? null) : null;
    return { action: { type: 'raven.pick', target }, key: `${base}:raven` };
  }

  // Une fois par phase, un robot peut jouer sa carte secrète.
  if (me.card?.usableNow && rng() < 0.3) {
    const target = pickRandom(others, rng);
    const action: Action = { type: 'card.use', message: 'Je vous observe. L’un de vous ment.' };
    if (target) action.target = target;
    return { action, key: `${base}:card:${me.card.id}` };
  }

  if (me.mustShoot) {
    const target = pickRandom(others, rng);
    if (target) return { action: { type: 'hunter.shoot', target }, key: `${base}:shoot` };
  }

  if (view.phase.name === 'vote' && view.phase.stage === 'open' && me.canVote && me.myVote === undefined) {
    const target = rng() < 0.15 ? null : (pickRandom(others, rng) ?? null);
    return { action: { type: 'vote', target }, key: `${base}:vote` };
  }
  return null;
}

/** Fait agir les robots d'une partie après un délai. */
export class BotDriver {
  private readonly due = new Map<PlayerId, { key: string; at: number }>();

  constructor(private readonly rng: Rng = Math.random) {}

  /** Renvoie true si un robot a agi. */
  tick(room: Room, now: number): boolean {
    let acted = false;
    const bots = new Set(room.bots);
    for (const bot of room.bots) {
      const wish = botWish(room.engine.viewFor(bot, now), bots, this.rng);
      if (!wish) {
        this.due.delete(bot);
        continue;
      }
      const entry = this.due.get(bot);
      if (!entry || entry.key !== wish.key) {
        this.due.set(bot, { key: wish.key, at: now + this.delay() });
        continue;
      }
      if (now < entry.at) continue;
      this.due.delete(bot);
      acted = room.engine.submitAction(bot, wish.action, now).ok || acted;
    }
    return acted;
  }

  forget(bot: PlayerId): void {
    this.due.delete(bot);
  }

  private delay(): number {
    const { botMinDelayMs: min, botMaxDelayMs: max } = SERVER_CONFIG;
    return Math.round(min + this.rng() * (max - min));
  }
}
