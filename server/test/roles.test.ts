import { describe, expect, it } from 'vitest';
import { lineBase } from '@lg/shared';
import type { GameEngine } from '../src/engine/GameEngine';
import {
  Clock,
  HOST,
  everyoneVotes,
  newGame,
  one,
  seerSkip,
  settle,
  skipDebate,
  startToNight,
  step,
  withRole,
  witchPass,
  wolvesKill,
} from './helpers';

const villagers = (e: GameEngine) => e.snapshot.players.filter((p) => p.role === 'villageois');
const isAlive = (e: GameEngine, id: string) => e.snapshot.players.find((p) => p.id === id)?.alive;

describe('loups-garous', () => {
  it('valident seulement quand tous les loups vivants sont d’accord', () => {
    const clock = new Clock();
    const e = newGame(8);
    startToNight(e, clock);
    expect(step(e)).toBe('wolves');
    const [w1, w2] = withRole(e, 'loup');
    const [v1, v2] = villagers(e);
    if (!w1 || !w2 || !v1 || !v2) throw new Error('composition inattendue');

    expect(e.submitAction(w1.id, { type: 'wolves.pick', target: v1.id }, clock.now).ok).toBe(true);
    expect(e.viewFor(w2.id, clock.now).me?.night?.wolves?.picks).toEqual({ [w1.id]: v1.id });
    e.submitAction(w2.id, { type: 'wolves.pick', target: v2.id }, clock.now);
    expect(e.snapshot.phase.stage).toBe('open');

    e.submitAction(w2.id, { type: 'wolves.pick', target: v1.id }, clock.now);
    expect(e.snapshot.night?.attack).toBe(v1.id);
    expect(e.snapshot.phase.stage).toBe('outro');
  });

  it('ne peuvent pas viser un loup, et un villageois ne peut pas choisir', () => {
    const clock = new Clock();
    const e = newGame(8);
    startToNight(e, clock);
    const [w1, w2] = withRole(e, 'loup');
    const [v1] = villagers(e);
    if (!w1 || !w2 || !v1) throw new Error('composition inattendue');
    expect(e.submitAction(w1.id, { type: 'wolves.pick', target: w2.id }, clock.now)).toMatchObject({
      error: 'badTarget',
    });
    expect(e.submitAction(v1.id, { type: 'wolves.pick', target: v1.id }, clock.now)).toMatchObject({
      error: 'notYourTurn',
    });
  });

  it('au bout de 90 s, choisissent au hasard parmi leurs choix', () => {
    const clock = new Clock();
    const e = newGame(8);
    startToNight(e, clock);
    const [w1, w2] = withRole(e, 'loup');
    const [v1, v2] = villagers(e);
    if (!w1 || !w2 || !v1 || !v2) throw new Error('composition inattendue');
    e.submitAction(w1.id, { type: 'wolves.pick', target: v1.id }, clock.now);
    e.submitAction(w2.id, { type: 'wolves.pick', target: v2.id }, clock.now);
    e.advance(clock.add(89_000));
    expect(e.snapshot.phase.stage).toBe('open');
    e.advance(clock.add(1_000));
    expect([v1.id, v2.id]).toContain(e.snapshot.night?.attack);
  });

  it('sans aucun choix au bout de 90 s, la victime est une proie au hasard (jamais un loup)', () => {
    const clock = new Clock();
    const e = newGame(8);
    startToNight(e, clock);
    e.advance(clock.add(90_000));
    const victim = e.snapshot.players.find((p) => p.id === e.snapshot.night?.attack);
    expect(victim).toBeDefined();
    expect(victim?.role).not.toBe('loup');
  });

  it('voient leurs complices, les autres non', () => {
    const clock = new Clock();
    const e = newGame(8);
    startToNight(e, clock);
    const [w1, w2] = withRole(e, 'loup');
    const [v1] = villagers(e);
    if (!w1 || !w2 || !v1) throw new Error('composition inattendue');
    expect(e.viewFor(w1.id, clock.now).me?.teammates).toEqual([w2.id]);
    expect(e.viewFor(v1.id, clock.now).me?.teammates).toEqual([]);
  });
});

describe('voyante', () => {
  it('découvre un rôle, le garde dans son carnet, une seule fois par nuit', () => {
    const clock = new Clock();
    const e = newGame(5);
    startToNight(e, clock);
    const seer = one(e, 'voyante');
    const wolf = one(e, 'loup');
    wolvesKill(e, clock, villagers(e)[0]!.id);
    expect(step(e)).toBe('seer');

    expect(e.submitAction(seer.id, { type: 'seer.look', target: wolf.id }, clock.now).ok).toBe(true);
    const view = e.viewFor(seer.id, clock.now).me;
    expect(view?.night?.seer).toMatchObject({ target: wolf.id, role: 'loup' });
    expect(view?.notes).toEqual([`Nuit 1 : ${wolf.name} est Loup-garou.`]);
    expect(e.submitAction(seer.id, { type: 'seer.look', target: wolf.id }, clock.now)).toMatchObject({
      error: 'alreadyDone',
    });

    e.submitAction(seer.id, { type: 'seer.done' }, clock.now);
    expect(e.snapshot.phase.stage).toBe('outro');
  });

  it('ne peut pas se regarder elle-même', () => {
    const clock = new Clock();
    const e = newGame(5);
    startToNight(e, clock);
    const seer = one(e, 'voyante');
    wolvesKill(e, clock, villagers(e)[0]!.id);
    expect(e.submitAction(seer.id, { type: 'seer.look', target: seer.id }, clock.now)).toMatchObject({
      error: 'badTarget',
    });
  });

  it('mode « en vrai » : la carte s’affiche sur le téléphone de la cible, pas sur celui de la voyante', () => {
    const clock = new Clock();
    const e = newGame(5, { seerMode: 'real' });
    startToNight(e, clock);
    expect(e.takeCues().map((c) => c.audioId)).toContain('phone_up');

    const seer = one(e, 'voyante');
    const [target, victim, other] = villagers(e);
    if (!target || !victim || !other) throw new Error('composition inattendue');
    wolvesKill(e, clock, victim.id);
    expect(e.takeCues().map((c) => c.audioId)).toContain('seer_real');

    e.submitAction(seer.id, { type: 'seer.look', target: target.id }, clock.now);
    expect(e.viewFor(target.id, clock.now).me?.night?.shownCard).toBe('villageois');
    expect(e.viewFor(seer.id, clock.now).me?.night?.seer?.role).toBeNull();
    expect(e.viewFor(seer.id, clock.now).me?.notes).toEqual([]);
    expect(e.viewFor(other.id, clock.now).me?.night).toBeNull();

    e.submitAction(seer.id, { type: 'seer.done' }, clock.now);
    expect(e.viewFor(target.id, clock.now).me?.night).toBeNull();
  });
});

describe('sorcière', () => {
  function toNight() {
    const clock = new Clock();
    const e = newGame(6);
    startToNight(e, clock);
    return { e, clock, witch: one(e, 'sorciere') };
  }

  it('voit la victime des loups et peut la sauver', () => {
    const { e, clock, witch } = toNight();
    const victim = villagers(e)[0]!;
    wolvesKill(e, clock, victim.id);
    seerSkip(e, clock);
    expect(step(e)).toBe('witch');
    expect(e.viewFor(witch.id, clock.now).me?.night?.witch).toMatchObject({
      victim: victim.id,
      canHeal: true,
      canPoison: true,
    });
    e.submitAction(witch.id, { type: 'witch.decide', save: true, poison: null }, clock.now);
    settle(e, clock);
    expect(isAlive(e, victim.id)).toBe(true);
    expect(e.snapshot.phase.name).toBe('debate');
  });

  it('peut se sauver elle-même', () => {
    const { e, clock, witch } = toNight();
    wolvesKill(e, clock, witch.id);
    seerSkip(e, clock);
    e.submitAction(witch.id, { type: 'witch.decide', save: true, poison: null }, clock.now);
    settle(e, clock);
    expect(isAlive(e, witch.id)).toBe(true);
  });

  it('peut utiliser les deux potions la même nuit, puis son tour est narré mais vide', () => {
    const { e, clock, witch } = toNight();
    const [v1, v2, v3] = villagers(e);
    if (!v1 || !v2 || !v3) throw new Error('composition inattendue');
    wolvesKill(e, clock, v1.id);
    seerSkip(e, clock);
    expect(
      e.submitAction(witch.id, { type: 'witch.decide', save: false, poison: witch.id }, clock.now),
    ).toMatchObject({ error: 'badTarget' });
    e.submitAction(witch.id, { type: 'witch.decide', save: true, poison: v2.id }, clock.now);
    settle(e, clock);
    expect(isAlive(e, v1.id)).toBe(true);
    expect(isAlive(e, v2.id)).toBe(false);

    skipDebate(e, clock);
    everyoneVotes(e, clock, null);
    expect(e.snapshot.night?.number).toBe(2);
    e.takeCues();
    wolvesKill(e, clock, v3.id);
    seerSkip(e, clock);
    // Plus de potions : « La sorcière se réveille » est quand même dit, puis l'attente anti-triche.
    const audio = e.takeCues().map((c) => c.audioId && lineBase(c.audioId));
    expect(audio).toContain('witch');
    expect(audio).toContain('witch_end');
    expect(e.snapshot.phase.name).toBe('debate');
    expect(isAlive(e, v3.id)).toBe(false);
  });

  it('refuse une potion déjà utilisée', () => {
    const { e, clock, witch } = toNight();
    const [v1, v2] = villagers(e);
    if (!v1 || !v2) throw new Error('composition inattendue');
    wolvesKill(e, clock, v1.id);
    seerSkip(e, clock);
    e.submitAction(witch.id, { type: 'witch.decide', save: true, poison: null }, clock.now);
    settle(e, clock);
    skipDebate(e, clock);
    everyoneVotes(e, clock, null);
    wolvesKill(e, clock, v2.id);
    seerSkip(e, clock);
    expect(step(e)).toBe('witch');
    expect(e.viewFor(witch.id, clock.now).me?.night?.witch?.canHeal).toBe(false);
    expect(e.submitAction(witch.id, { type: 'witch.decide', save: true, poison: null }, clock.now)).toMatchObject({
      error: 'potionUsed',
    });
  });
});

describe('chasseur', () => {
  // 5 joueurs : 1 loup, voyante, sorcière, chasseur, 1 villageois.
  const OPTIONS = { wolves: 1, specialRoles: ['voyante' as const, 'sorciere' as const, 'chasseur' as const] };

  function toNight() {
    const clock = new Clock();
    const e = newGame(5, OPTIONS);
    startToNight(e, clock);
    return { e, clock, hunter: one(e, 'chasseur'), wolf: one(e, 'loup'), witch: one(e, 'sorciere') };
  }

  it('tué la nuit, il tire après l’annonce des morts', () => {
    const { e, clock, hunter } = toNight();
    const villager = one(e, 'villageois');
    wolvesKill(e, clock, hunter.id);
    seerSkip(e, clock);
    witchPass(e, clock);
    const cues = e.takeCues();
    expect(cues.some((c) => c.ttsText?.includes(hunter.name) && c.ttsText.endsWith('C’était le chasseur.'))).toBe(true);
    expect(cues.at(-1)).toMatchObject({ sfx: 'reload' });
    expect(lineBase(cues.at(-1)!.audioId!)).toBe('hunter');
    expect(e.snapshot.phase).toMatchObject({ name: 'hunter', stage: 'open', actor: hunter.id });
    expect(e.viewFor(hunter.id, clock.now).me?.mustShoot).toBe(true);

    expect(e.submitAction(villager.id, { type: 'hunter.shoot', target: hunter.id }, clock.now)).toMatchObject({
      error: 'notYourTurn',
    });
    expect(e.submitAction(hunter.id, { type: 'hunter.shoot', target: villager.id }, clock.now).ok).toBe(true);
    expect(e.takeCues()[0]).toMatchObject({
      sfx: 'gunshot',
      ttsText: `Le chasseur a abattu ${villager.name}. C’était un villageois.`,
    });
    settle(e, clock);
    expect(e.snapshot.phase.name).toBe('debate');
  });

  it('empoisonné par la sorcière, il tire aussi', () => {
    const { e, clock, hunter, witch } = toNight();
    wolvesKill(e, clock, one(e, 'villageois').id);
    seerSkip(e, clock);
    e.submitAction(witch.id, { type: 'witch.decide', save: false, poison: hunter.id }, clock.now);
    settle(e, clock);
    expect(e.snapshot.phase).toMatchObject({ name: 'hunter', actor: hunter.id });
  });

  it('éliminé par le vote, il tire avant la nuit', () => {
    const { e, clock, hunter, witch } = toNight();
    wolvesKill(e, clock, one(e, 'villageois').id);
    seerSkip(e, clock);
    e.submitAction(witch.id, { type: 'witch.decide', save: true, poison: null }, clock.now);
    settle(e, clock);
    skipDebate(e, clock);
    everyoneVotes(e, clock, hunter.id);
    expect(e.snapshot.phase).toMatchObject({ name: 'hunter', actor: hunter.id });
    e.submitAction(hunter.id, { type: 'hunter.shoot', target: one(e, 'voyante').id }, clock.now);
    settle(e, clock);
    expect(e.snapshot.phase.name).toBe('night');
  });

  it('sans choix au bout de 60 s, il tire au hasard', () => {
    const { e, clock, hunter } = toNight();
    wolvesKill(e, clock, hunter.id);
    seerSkip(e, clock);
    witchPass(e, clock);
    const aliveBefore = e.snapshot.players.filter((p) => p.alive).length;
    e.advance(clock.add(60_000));
    expect(e.snapshot.players.filter((p) => p.alive).length).toBe(aliveBefore - 1);
  });

  it('peut abattre le dernier loup : le village gagne', () => {
    const { e, clock, hunter, wolf } = toNight();
    wolvesKill(e, clock, hunter.id);
    seerSkip(e, clock);
    witchPass(e, clock);
    e.submitAction(hunter.id, { type: 'hunter.shoot', target: wolf.id }, clock.now);
    settle(e, clock);
    expect(e.snapshot.winner).toBe('village');
    expect(e.snapshot.phase.name).toBe('end');
  });
});

describe('hôte', () => {
  it('reste un joueur normal : il ne voit pas les rôles des autres', () => {
    const clock = new Clock();
    const e = newGame(5);
    startToNight(e, clock);
    const view = e.viewFor(HOST, clock.now);
    expect(view.players.filter((p) => p.id !== HOST).every((p) => p.role === null)).toBe(true);
  });
});
