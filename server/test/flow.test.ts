import { describe, expect, it } from 'vitest';
import { SETTINGS, lineBase, pickRandom, seededRng, type Action } from '@lg/shared';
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

/** Nuit sans mort : les loups visent un villageois, la sorcière le sauve. */
function quietNight(e: GameEngine, clock: Clock): void {
  wolvesKill(e, clock, villagers(e)[0]!.id);
  seerSkip(e, clock);
  e.submitAction(one(e, 'sorciere').id, { type: 'witch.decide', save: true, poison: null }, clock.now);
  settle(e, clock);
}

describe('narrateur', () => {
  it('attend la fin de chaque réplique, ignore les vieux numéros, et continue seul après 15 s', () => {
    const clock = new Clock();
    const e = newGame(5);
    e.start(clock.now);
    const [first] = e.takeCues();
    expect(first).toMatchObject({ audioId: 'prologue_1', text: expect.stringContaining('Il était une fois') });

    e.narrationEnded(first!.seq - 1, clock.now);
    expect(e.snapshot.phase.stage).toBe('intro');
    e.advance(clock.add(SETTINGS.narrationTimeoutMs - 1));
    expect(e.takeCues()).toEqual([]);
    e.advance(clock.add(1));
    // L'histoire continue : les loups hurlent au loin, puis « Bienvenue à Brumeval », puis les cartes.
    expect(e.takeCues()).toMatchObject([{ audioId: 'prologue_2', sfx: 'howl' }]);
    for (const id of ['prologue_3', 'intro']) {
      expect(e.snapshot.phase.stage).toBe('intro');
      e.advance(clock.add(SETTINGS.narrationTimeoutMs));
      expect(e.takeCues()).toMatchObject([{ audioId: id }]);
    }
    e.advance(clock.add(SETTINGS.narrationTimeoutMs));
    expect(e.snapshot.phase).toMatchObject({ name: 'reveal', stage: 'open' });
  });

  it('la nuit commence par « La nuit tombe » avec le ronflement et l’ambiance de nuit', () => {
    const clock = new Clock();
    const e = newGame(5);
    startToNight(e, clock);
    const night = e.takeCues().find((c) => c.audioId?.startsWith('night_'));
    expect(night).toMatchObject({ sfx: 'snore', ambient: 'amb_night' });
  });

  it('les sous-titres suivent le narrateur', () => {
    const clock = new Clock();
    const e = newGame(5);
    startToNight(e, clock);
    expect(e.viewFor('p1', clock.now).subtitle).toBe(
      'Les loups-garous se réveillent et choisissent leur victime sur leur téléphone.',
    );
  });
});

describe('nuit', () => {
  it('suit l’ordre : loups → voyante → sorcière', () => {
    const clock = new Clock();
    const e = newGame(6);
    startToNight(e, clock);
    expect(e.snapshot.night?.steps).toEqual(['wolves', 'seer', 'witch']);
    expect(step(e)).toBe('wolves');
    wolvesKill(e, clock, villagers(e)[0]!.id);
    expect(step(e)).toBe('seer');
    seerSkip(e, clock);
    expect(step(e)).toBe('witch');
  });

  it('un rôle dont la mort a été annoncée n’est plus appelé la nuit', () => {
    const clock = new Clock();
    const e = newGame(6);
    startToNight(e, clock);
    const seer = one(e, 'voyante');
    wolvesKill(e, clock, seer.id);
    seerSkip(e, clock);
    witchPass(e, clock);
    expect(e.snapshot.phase.name).toBe('debate');
    skipDebate(e, clock);
    everyoneVotes(e, clock, null);
    expect(e.snapshot.night?.steps).not.toContain('seer');
    expect(e.snapshot.night?.steps).toContain('witch');
  });

  it('anti-triche : un rôle vivant sans rien à faire est quand même narré, avec une attente de 6 à 10 s invisible', () => {
    const clock = new Clock();
    const e = newGame(6);
    startToNight(e, clock);
    const witch = one(e, 'sorciere');
    const [v0, v1] = villagers(e);
    wolvesKill(e, clock, v0!.id);
    seerSkip(e, clock);
    // La sorcière vide ses deux potions la première nuit.
    e.submitAction(witch.id, { type: 'witch.decide', save: true, poison: v1!.id }, clock.now);
    settle(e, clock);
    skipDebate(e, clock);
    everyoneVotes(e, clock, null);

    // Nuit 2 : on avance jusqu'au tour de la sorcière, qui n'a plus rien à faire.
    const target = e.snapshot.players.find((p) => p.alive && p.role === 'villageois')!;
    for (const w of withRole(e, 'loup')) e.submitAction(w.id, { type: 'wolves.pick', target: target.id }, clock.now);
    for (let i = 0; i < 20 && !(step(e) === 'witch' && e.snapshot.phase.stage !== 'intro'); i++) {
      if (e.snapshot.speech?.current) e.narrationEnded(e.snapshot.speech.current.seq, clock.now);
      else if (step(e) === 'seer') e.submitAction(one(e, 'voyante').id, { type: 'seer.done' }, clock.now);
    }
    const phase = e.snapshot.phase;
    expect(phase).toMatchObject({ step: 'witch', stage: 'fake' });
    const wait = phase.deadline! - clock.now;
    expect(wait).toBeGreaterThanOrEqual(SETTINGS.fakeTurnMinMs);
    expect(wait).toBeLessThanOrEqual(SETTINGS.fakeTurnMaxMs);

    // Vu des téléphones : pareil qu'un vrai tour, sans minuteur.
    const villager = e.snapshot.players.find((p) => p.alive && p.role === 'villageois')!;
    expect(e.viewFor(villager.id, clock.now).phase).toMatchObject({ name: 'night', step: 'witch', stage: 'open', deadline: null });

    // Les erreurs ne trahissent rien non plus : même réponse qu'en vrai tour.
    const pass = { type: 'witch.decide', save: false, poison: null } as const;
    expect(e.submitAction(villager.id, pass, clock.now)).toMatchObject({ error: 'notYourTurn' });
    expect(e.submitAction(witch.id, pass, clock.now)).toMatchObject({ error: 'notYourTurn' });

    e.advance(clock.add(wait));
    expect(e.snapshot.phase).toMatchObject({ step: 'witch', stage: 'outro' });
  });

  it('anti-triche : un non-acteur reçoit la même erreur pendant un vrai tour', () => {
    const clock = new Clock();
    const e = newGame(6);
    startToNight(e, clock);
    wolvesKill(e, clock, villagers(e)[0]!.id);
    expect(e.snapshot.phase).toMatchObject({ step: 'seer', stage: 'open' });
    const villager = villagers(e)[1]!;
    expect(e.submitAction(villager.id, { type: 'seer.look', target: villager.id }, clock.now)).toMatchObject({
      error: 'notYourTurn',
    });
    expect(
      e.submitAction(villager.id, { type: 'witch.decide', save: false, poison: null }, clock.now),
    ).toMatchObject({ error: 'notYourTurn' });
  });

  it('un mort reste « vivant » sur les téléphones jusqu’à ce que le narrateur l’annonce', () => {
    const clock = new Clock();
    const e = newGame(6);
    startToNight(e, clock);
    const victim = villagers(e)[0]!;
    const watcher = villagers(e)[1]!;
    wolvesKill(e, clock, victim.id);
    seerSkip(e, clock);
    e.submitAction(one(e, 'sorciere').id, { type: 'witch.decide', save: false, poison: null }, clock.now);
    e.narrationEnded(e.snapshot.speech!.current!.seq, clock.now); // « La sorcière se rendort »
    // Le coq chante : la mort est déjà décidée, mais pas encore annoncée.
    expect(e.snapshot.phase.name).toBe('dawn');
    const before = e.viewFor(watcher.id, clock.now).players.find((p) => p.id === victim.id);
    expect(before).toMatchObject({ alive: true, role: null });
    expect(e.viewFor(victim.id, clock.now).me?.alive).toBe(true);

    e.narrationEnded(e.snapshot.speech!.current!.seq, clock.now); // annonce de la mort
    const after = e.viewFor(watcher.id, clock.now).players.find((p) => p.id === victim.id);
    expect(after).toMatchObject({ alive: false, role: 'villageois' });
  });

  it('à l’aube : le coq, l’ambiance de jour, puis des pleurs et une annonce par mort', () => {
    const clock = new Clock();
    const e = newGame(6);
    startToNight(e, clock);
    const [v1, v2] = villagers(e);
    wolvesKill(e, clock, v1!.id);
    seerSkip(e, clock);
    e.takeCues();
    e.submitAction(one(e, 'sorciere').id, { type: 'witch.decide', save: false, poison: v2!.id }, clock.now);
    settle(e, clock);
    const cues = e.takeCues();
    expect(cues.find((c) => c.audioId?.startsWith('day_'))).toMatchObject({ sfx: 'rooster', ambient: 'amb_day' });
    const said = cues.filter((c) => c.sfx === 'cry' && !c.sfxAfter).map((c) => c.ttsText ?? '');
    expect(said).toHaveLength(2);
    expect(said[0]).toContain(v1!.name);
    expect(said[1]).toContain(v2!.name);
    // Deux annonces le même matin : deux tournures différentes.
    expect(said[0]!.replace(v1!.name, 'X')).not.toBe(said[1]!.replace(v2!.name, 'X'));
    for (const text of said) expect(text.endsWith('C’était un villageois.')).toBe(true);
  });

  it('un loup empoisonné : cloche, annonce, puis le village applaudit', () => {
    const clock = new Clock();
    const e = newGame(6);
    startToNight(e, clock);
    const [v1] = villagers(e);
    const wolf = one(e, 'loup');
    wolvesKill(e, clock, v1!.id);
    seerSkip(e, clock);
    e.takeCues();
    e.submitAction(one(e, 'sorciere').id, { type: 'witch.decide', save: false, poison: wolf.id }, clock.now);
    settle(e, clock);
    const cues = e.takeCues();
    expect(cues.find((c) => c.ttsText?.includes(wolf.name))).toMatchObject({ sfx: 'bell', sfxAfter: 'cheer' });
    expect(cues.find((c) => c.ttsText?.includes(v1!.name))).toMatchObject({ sfx: 'cry' });
    expect(cues.find((c) => c.ttsText?.includes(v1!.name))?.sfxAfter).toBeUndefined();
  });

  it('nuit sans mort : « Personne n’est mort »', () => {
    const clock = new Clock();
    const e = newGame(6);
    startToNight(e, clock);
    e.takeCues();
    quietNight(e, clock);
    const audio = e.takeCues().map((c) => c.audioId);
    expect(audio.some((a) => a?.startsWith('no_death_'))).toBe(true);
  });
});

describe('débat', () => {
  function toDebate() {
    const clock = new Clock();
    const e = newGame(6, { debateMinutes: 1 });
    startToNight(e, clock);
    quietNight(e, clock);
    return { e, clock };
  }

  it('dure le temps choisi et annonce « Plus que trente secondes » une seule fois', () => {
    const { e, clock } = toDebate();
    expect(e.snapshot.phase).toMatchObject({ name: 'debate', stage: 'open', deadline: clock.now + 60_000 });
    e.takeCues();
    e.advance(clock.add(29_000));
    expect(e.takeCues()).toEqual([]);
    e.advance(clock.add(1_000));
    e.advance(clock.add(1_000));
    expect(e.takeCues().map((c) => lineBase(c.audioId!))).toEqual(['debate_30']);
    e.advance(clock.add(29_000));
    expect(e.snapshot.phase).toMatchObject({ name: 'vote', stage: 'intro' });
    const vote = e.takeCues()[0]!;
    expect(lineBase(vote.audioId!)).toBe('vote');
    expect(vote.sfx).toBe('drumroll');
  });

  it('le narrateur peut ajouter 30 s ou passer au vote', () => {
    const { e, clock } = toDebate();
    const deadline = e.snapshot.phase.deadline!;
    expect(e.narratorAction({ type: 'debate.addTime' }, clock.now).ok).toBe(true);
    expect(e.snapshot.phase.deadline).toBe(deadline + 30_000);
    expect(e.narratorAction({ type: 'debate.skip' }, clock.now).ok).toBe(true);
    expect(e.snapshot.phase.name).toBe('vote');
  });
});

describe('vote', () => {
  function toVote() {
    const clock = new Clock();
    const e = newGame(6);
    startToNight(e, clock);
    quietNight(e, clock);
    skipDebate(e, clock);
    return { e, clock };
  }

  it('majorité relative : le plus visé est éliminé, et on repart pour une nuit', () => {
    const { e, clock } = toVote();
    const target = villagers(e)[1]!;
    e.takeCues();
    everyoneVotes(e, clock, target.id);
    expect(e.snapshot.players.find((p) => p.id === target.id)?.alive).toBe(false);
    expect(e.snapshot.lastVote?.eliminated).toBe(target.id);
    const said = e.takeCues().map((c) => c.ttsText ?? '');
    expect(said.some((t) => t.includes(target.name) && t.endsWith('C’était un villageois.'))).toBe(true);
    expect(e.snapshot.phase.name).toBe('night');
  });

  it('égalité : personne n’est éliminé', () => {
    const { e, clock } = toVote();
    const alive = e.snapshot.players.filter((p) => p.alive);
    const [a, b] = alive;
    alive.forEach((p, i) => {
      const target = i % 2 === 0 ? (p.id === a!.id ? b!.id : a!.id) : p.id === b!.id ? a!.id : b!.id;
      e.submitAction(p.id, { type: 'vote', target }, clock.now);
    });
    expect(e.takeCues().map((c) => c.audioId && lineBase(c.audioId))).toContain('no_vote');
    settle(e, clock);
    expect(e.snapshot.lastVote?.eliminated).toBeNull();
    expect(e.snapshot.players.filter((p) => p.alive)).toHaveLength(alive.length);
  });

  it('refuse le vote contre soi et le double vote ; le vote reste secret', () => {
    const { e, clock } = toVote();
    expect(e.submitAction('p1', { type: 'vote', target: 'p1' }, clock.now)).toMatchObject({ error: 'badTarget' });
    expect(e.submitAction('p1', { type: 'vote', target: null }, clock.now).ok).toBe(true);
    expect(e.submitAction('p1', { type: 'vote', target: 'p2' }, clock.now)).toMatchObject({ error: 'alreadyDone' });
    expect(e.viewFor('p1', clock.now).me?.myVote).toBeNull();
    expect(e.viewFor('p2', clock.now).me?.myVote).toBeUndefined();
    expect(e.viewFor('p2', clock.now).vote).toEqual({ cast: 1, total: 6 });
  });

  it('les morts ne votent pas', () => {
    const clock = new Clock();
    const e = newGame(6);
    startToNight(e, clock);
    const victim = villagers(e)[0]!;
    wolvesKill(e, clock, victim.id);
    seerSkip(e, clock);
    witchPass(e, clock);
    skipDebate(e, clock);
    expect(e.submitAction(victim.id, { type: 'vote', target: null }, clock.now)).toMatchObject({ error: 'dead' });
  });

  it('au bout du temps, ceux qui n’ont pas voté comptent comme « personne »', () => {
    const { e, clock } = toVote();
    const target = villagers(e)[1]!;
    e.submitAction(target.id === 'p1' ? 'p2' : 'p1', { type: 'vote', target: target.id }, clock.now);
    e.advance(clock.add(SETTINGS.voteTimeoutMs));
    expect(e.snapshot.lastVote?.eliminated).toBe(target.id);
  });
});

describe('vote pendant le débat', () => {
  function toDebate() {
    const clock = new Clock();
    const e = newGame(6);
    startToNight(e, clock);
    quietNight(e, clock);
    return { e, clock };
  }

  it('on peut voter et changer d’avis pendant le débat ; le bulletin reste secret', () => {
    const { e, clock } = toDebate();
    const [a, b] = villagers(e);
    expect(e.submitAction('p1', { type: 'vote', target: a!.id === 'p1' ? b!.id : a!.id }, clock.now).ok).toBe(true);
    expect(e.submitAction('p1', { type: 'vote', target: null }, clock.now).ok).toBe(true);
    expect(e.snapshot.phase.name).toBe('debate');
    expect(e.viewFor('p1', clock.now).me?.myVote).toBeNull();
    expect(e.viewFor('p2', clock.now).me?.myVote).toBeUndefined();
    expect(e.viewFor('p2', clock.now).vote).toEqual({ cast: 1, total: 6 });
  });

  it('les bulletins du débat comptent au vote, puis deviennent définitifs', () => {
    const { e, clock } = toDebate();
    const target = villagers(e)[1]!;
    const voter = e.snapshot.players.find((p) => p.id !== target.id)!;
    e.submitAction(voter.id, { type: 'vote', target: target.id }, clock.now);
    skipDebate(e, clock);
    expect(e.snapshot.phase).toMatchObject({ name: 'vote', stage: 'open' });
    expect(e.viewFor(voter.id, clock.now).me?.myVote).toBe(target.id);
    expect(e.submitAction(voter.id, { type: 'vote', target: null }, clock.now)).toMatchObject({ error: 'alreadyDone' });
    e.advance(clock.add(SETTINGS.voteTimeoutMs));
    expect(e.snapshot.lastVote?.eliminated).toBe(target.id);
  });

  it('si tout le monde a voté pendant le débat, le résultat tombe dès l’ouverture du vote', () => {
    const { e, clock } = toDebate();
    const target = villagers(e)[1]!;
    for (const p of e.snapshot.players) e.submitAction(p.id, { type: 'vote', target: p.id === target.id ? null : target.id }, clock.now);
    expect(e.snapshot.phase.name).toBe('debate');
    skipDebate(e, clock);
    expect(e.snapshot.lastVote?.eliminated).toBe(target.id);
  });
});

describe('victoire', () => {
  it('le village gagne quand le dernier loup est éliminé', () => {
    const clock = new Clock();
    const e = newGame(6);
    startToNight(e, clock);
    quietNight(e, clock);
    skipDebate(e, clock);
    e.takeCues();
    everyoneVotes(e, clock, one(e, 'loup').id);
    expect(e.snapshot.winner).toBe('village');
    expect(e.snapshot.phase.name).toBe('end');
    expect(e.takeCues().at(-1)).toMatchObject({ audioId: 'village_wins', sfx: 'village_win', ambient: null });
  });

  it('les loups gagnent dès qu’ils sont aussi nombreux que les autres', () => {
    const clock = new Clock();
    const e = newGame(5, { wolves: 2, specialRoles: [] });
    startToNight(e, clock);
    e.takeCues();
    wolvesKill(e, clock, villagers(e)[0]!.id); // 2 loups contre 2 villageois
    expect(e.snapshot.winner).toBe('loups');
    expect(e.takeCues().at(-1)).toMatchObject({ audioId: 'wolves_win', sfx: 'wolves_win' });
  });
});

/** Joue une partie complète avec des choix au hasard, comme des robots. */
function playRandomGame(players: number, seed: number): GameEngine {
  const clock = new Clock();
  const rng = seededRng(seed * 7919);
  const e = newGame(players, { secretCards: seed % 2 === 0 ? 'screen' : 'none', events: seed % 3 !== 0 }, seed);
  startToNight(e, clock);
  const pick = <T>(list: ReadonlyArray<T>): T | undefined => pickRandom(list, rng);

  for (let turn = 0; turn < 2000 && e.snapshot.phase.name !== 'end'; turn++) {
    if (rng() < 0.05) {
      // Parfois, personne ne fait rien : les minuteurs doivent débloquer la partie.
      e.advance(clock.add(SETTINGS.voteTimeoutMs));
    }
    for (const { id } of e.snapshot.players) {
      const v = e.viewFor(id, clock.now);
      const me = v.me!;
      const night = me.night;
      const actions: Action[] = [];
      if (night?.wolves && rng() < 0.3) actions.push({ type: 'wolves.chat', text: 'On le prend ?' });
      if (night?.wolves) actions.push({ type: 'wolves.pick', target: pick(night.wolves.targets)! });
      if (night?.seer) {
        actions.push(
          night.seer.target === null ? { type: 'seer.look', target: pick(night.seer.targets)! } : { type: 'seer.done' },
        );
      }
      if (night?.witch) {
        const poison = night.witch.canPoison && rng() < 0.3 ? (pick(night.witch.targets) ?? null) : null;
        actions.push({ type: 'witch.decide', save: night.witch.canHeal && rng() < 0.5, poison });
      }
      if (night?.cupid) {
        const [a, b] = night.cupid.targets.slice().sort(() => rng() - 0.5);
        if (a && b) actions.push({ type: 'cupid.pick', a, b });
      }
      if (night?.guardian) {
        const last = night.guardian.lastProtected;
        actions.push({ type: 'guardian.protect', target: pick(night.guardian.targets.filter((t) => t !== last))! });
      }
      if (night?.whiteWolf) {
        actions.push({ type: 'whiteWolf.pick', target: rng() < 0.5 ? (pick(night.whiteWolf.targets) ?? null) : null });
      }
      if (night?.raven) {
        actions.push({ type: 'raven.pick', target: rng() < 0.6 ? (pick(night.raven.targets) ?? null) : null });
      }
      if (me.card?.usableNow && rng() < 0.3) {
        const others = v.players.filter((p) => p.alive && p.id !== id).map((p) => p.id);
        actions.push({ type: 'card.use', target: pick(others), message: 'Je vous observe.' });
      }
      if (me.mustShoot) {
        actions.push({ type: 'hunter.shoot', target: pick(v.players.filter((p) => p.alive).map((p) => p.id))! });
      }
      if (v.phase.name === 'vote' && v.phase.stage === 'open' && me.alive && me.canVote && me.myVote === undefined) {
        const others = v.players.filter((p) => p.alive && p.id !== id).map((p) => p.id);
        actions.push({ type: 'vote', target: rng() < 0.15 ? null : (pick(others) ?? null) });
      }
      for (const action of actions) e.submitAction(id, action, clock.now);
    }
    if (e.snapshot.phase.name === 'debate' && e.snapshot.phase.stage === 'open') {
      e.narratorAction({ type: 'debate.skip' }, clock.now);
    }
    settle(e, clock);
  }
  return e;
}

describe('parties complètes au hasard', () => {
  it.each([5, 6, 7, 8, 10, 12, 15, 18])('se terminent toujours avec un vainqueur (%i joueurs)', (players) => {
    for (let seed = 1; seed <= 12; seed++) {
      const e = playRandomGame(players, seed);
      expect(e.snapshot.phase.name).toBe('end');
      expect(e.snapshot.winner).not.toBeNull();
      expect(e.viewFor('p1', 0).players.every((p) => p.role !== null)).toBe(true);
    }
  });
});

describe('explication des règles', () => {
  /** Toutes les répliques jusqu'à l'ouverture de la découverte des cartes. */
  function startLines(e: GameEngine, clock: Clock): string[] {
    e.start(clock.now);
    const ids: string[] = [];
    for (let i = 0; i < 60 && e.snapshot.phase.stage === 'intro'; i++) {
      ids.push(...e.takeCues().map((c) => c.audioId ?? ''));
      e.advance(clock.add(SETTINGS.narrationTimeoutMs));
    }
    return ids;
  }

  it('désactivée par défaut : l’histoire, puis directement les cartes', () => {
    expect(startLines(newGame(6), new Clock())).toEqual(['prologue_1', 'prologue_2', 'prologue_3', 'intro']);
  });

  it('activée : les règles, puis seulement les personnages de la partie, loups d’abord', () => {
    const e = newGame(6, { explainRules: true, specialRoles: ['voyante', 'sorciere'], wolves: 1 });
    const ids = startLines(e, new Clock());
    expect(ids.slice(0, 3)).toEqual(['prologue_1', 'prologue_2', 'prologue_3']);
    expect(ids).toContain('rules_cards');
    const roles = ids.filter((id) => id.startsWith('role_'));
    expect(roles).toEqual(['role_loup', 'role_voyante', 'role_sorciere', 'role_villageois']);
    expect(ids.at(-1)).toBe('intro');
    expect(e.snapshot.phase).toMatchObject({ name: 'reveal', stage: 'open' });
  });

  it('sans cartes secrètes, on n’en parle pas ; un mauvais réglage est refusé', () => {
    const ids = startLines(newGame(6, { explainRules: true, secretCards: 'none' }), new Clock());
    expect(ids).toContain('rules_1');
    expect(ids).not.toContain('rules_cards');
    expect(newGame(6).setOptions({ explainRules: 'oui' as never })).toMatchObject({ ok: false, error: 'badOption' });
  });
});

describe('le narrateur varie ses phrases', () => {
  const nightLine = (e: GameEngine) => e.takeCues().find((c) => c.audioId?.startsWith('night_'))?.audioId;
  const wolvesLine = (cues: ReturnType<GameEngine['takeCues']>) =>
    cues.find((c) => c.audioId && lineBase(c.audioId) === 'wolves')?.audioId;

  /** Une nuit où les loups tuent `target`, sans voyante ni sorcière. Renvoie toutes les répliques. */
  function night(e: GameEngine, clock: Clock, target: string) {
    const before = e.takeCues();
    wolvesKill(e, clock, target);
    seerSkip(e, clock);
    witchPass(e, clock);
    return [...before, ...e.takeCues()];
  }

  it('la première nuit a sa propre phrase', () => {
    const clock = new Clock();
    const e = newGame(6);
    startToNight(e, clock);
    expect(nightLine(e)).toMatch(/^night_first_/);
  });

  it('les loups ne sont jamais appelés deux nuits de suite avec la même phrase', () => {
    const clock = new Clock();
    const e = newGame(8, { wolves: 2 });
    startToNight(e, clock);
    const [v1, v2] = villagers(e);
    const first = wolvesLine(night(e, clock, v1!.id));
    skipDebate(e, clock);
    everyoneVotes(e, clock, null);
    const second = wolvesLine(night(e, clock, v2!.id));
    expect(first).toBeDefined();
    expect(second).toBeDefined();
    expect(second).not.toBe(first);
  });

  it('après la mort d’un loup, la nuit suivante parle de vengeance', () => {
    const clock = new Clock();
    const e = newGame(8, { wolves: 2 });
    startToNight(e, clock);
    const [v1] = villagers(e);
    night(e, clock, v1!.id);
    skipDebate(e, clock);
    e.takeCues();
    everyoneVotes(e, clock, withRole(e, 'loup')[0]!.id);
    expect(e.snapshot.phase.name).toBe('night');
    expect(nightLine(e)).toMatch(/^night_revenge_/);
  });
});
