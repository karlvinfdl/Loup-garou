import { describe, expect, it } from 'vitest';
import { SETTINGS, type GameEventId } from '@lg/shared';
import type { GameEngine } from '../src/engine/GameEngine';
import {
  Clock,
  everyoneVotes,
  newGame,
  one,
  seerSkip,
  settle,
  skipDebate,
  startToNight,
  step,
  withRole,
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

/** Première partie (en essayant plusieurs graines) dont le premier débat a cet événement. */
function debateWith(event: GameEventId | null, options = {}) {
  for (let seed = 1; seed <= 300; seed++) {
    const clock = new Clock();
    const e = newGame(6, { debateMinutes: 1, events: true, ...options }, seed);
    startToNight(e, clock);
    quietNight(e, clock);
    if (e.snapshot.event === event) return { e, clock };
  }
  throw new Error(`Aucune graine ne donne l'événement ${String(event)}`);
}

/** Va jusqu'à la 2e nuit (personne n'est éliminé au vote). */
function toSecondNight(e: GameEngine, clock: Clock): void {
  skipDebate(e, clock);
  everyoneVotes(e, clock, null);
  settle(e, clock);
}

describe('événements surprises', () => {
  it('désactivés par défaut : jamais d’événement', () => {
    for (let seed = 1; seed <= 30; seed++) {
      const clock = new Clock();
      const e = newGame(6, {}, seed);
      startToNight(e, clock);
      quietNight(e, clock);
      expect(e.snapshot.event).toBeNull();
      expect(e.takeCues().some((c) => c.audioId?.startsWith('event_'))).toBe(false);
    }
  });

  it('un réglage « événements » invalide est refusé', () => {
    const e = newGame(5);
    expect(e.setOptions({ events: 'oui' as unknown as boolean }).ok).toBe(false);
  });

  it('orage : le débat est deux fois plus court (au moins 30 s), annoncé après la phrase du débat', () => {
    const { e, clock } = debateWith('orage', { debateMinutes: 2 });
    expect(e.snapshot.phase).toMatchObject({ name: 'debate', stage: 'open', deadline: clock.now + 60_000 });
    expect(e.viewFor('p1', clock.now).event).toBe('orage');
    const ids = e.takeCues().map((c) => c.audioId ?? '');
    expect(ids.indexOf('event_orage')).toBeGreaterThan(ids.findIndex((id) => id.startsWith('debate_')));
  });

  it('orage sur un débat d’une minute : 30 s minimum', () => {
    const { e, clock } = debateWith('orage');
    expect(e.snapshot.phase.deadline).toBe(clock.now + SETTINGS.stormMinDebateMs);
  });

  it('fête : une minute de plus, avec des applaudissements', () => {
    const { e, clock } = debateWith('fete');
    expect(e.snapshot.phase.deadline).toBe(clock.now + 60_000 + SETTINGS.feastAddMs);
    expect(e.takeCues().find((c) => c.audioId === 'event_fete')).toMatchObject({ sfx: 'cheer' });
  });

  it('rumeur : le narrateur dit combien de loups restent', () => {
    const { e } = debateWith('rumeur');
    const wolves = e.snapshot.players.filter((p) => p.alive && (p.role === 'loup' || p.role === 'loup-blanc')).length;
    expect(e.takeCues().some((c) => c.audioId === `event_rumeur_${Math.min(4, wolves)}`)).toBe(true);
  });

  it('brouillard : on connaît l’éliminé, pas le nombre de voix', () => {
    const { e, clock } = debateWith('brouillard');
    const target = villagers(e)[1]!.id;
    skipDebate(e, clock);
    everyoneVotes(e, clock, target);
    const last = e.viewFor('p1', clock.now).lastVote;
    expect(last).toEqual({ counts: {}, eliminated: target, secret: true });
  });

  it('l’événement du jour s’arrête à la nuit', () => {
    const { e, clock } = debateWith('fete');
    toSecondNight(e, clock);
    expect(e.snapshot.phase.name).toBe('night');
    expect(e.snapshot.event === null || e.snapshot.event === 'eclipse').toBe(true);
  });

  it('éclipse : à partir de la 2e nuit, la voyante est appelée mais son tour est simulé', () => {
    for (let seed = 1; seed <= 300; seed++) {
      const clock = new Clock();
      const e = newGame(6, { events: true }, seed);
      startToNight(e, clock);
      expect(e.snapshot.event).toBeNull(); // jamais la première nuit
      quietNight(e, clock);
      toSecondNight(e, clock);
      if (e.snapshot.event !== 'eclipse') continue;

      expect(e.takeCues().some((c) => c.audioId === 'event_eclipse')).toBe(true);
      for (const w of withRole(e, 'loup')) {
        e.submitAction(w.id, { type: 'wolves.pick', target: villagers(e)[0]!.id }, clock.now);
      }
      // On laisse seulement le narrateur parler (settle passerait aussi le tour simulé).
      for (let i = 0; i < 20 && e.snapshot.speech?.current; i++) {
        e.narrationEnded(e.snapshot.speech.current.seq, clock.now);
      }
      expect(step(e)).toBe('seer');
      expect(e.snapshot.phase.stage).toBe('fake');
      const seer = one(e, 'voyante');
      const result = e.submitAction(seer.id, { type: 'seer.look', target: villagers(e)[1]!.id }, clock.now);
      expect(result).toMatchObject({ ok: false, error: 'notYourTurn' });
      return;
    }
    throw new Error('Aucune graine ne donne d’éclipse');
  });
});

describe('messages secrets des loups', () => {
  function wolvesAwake() {
    const clock = new Clock();
    const e = newGame(8, { wolves: 2, specialRoles: [] });
    startToNight(e, clock);
    expect(step(e)).toBe('wolves');
    const [a, b] = withRole(e, 'loup');
    return { e, clock, a: a!, b: b! };
  }

  it('un loup écrit, toute la meute le lit, personne d’autre', () => {
    const { e, clock, a, b } = wolvesAwake();
    expect(e.submitAction(a.id, { type: 'wolves.chat', text: '  On prend   Joueur3 ? ' }, clock.now).ok).toBe(true);
    expect(e.viewFor(b.id, clock.now).me?.night?.wolves?.chat).toEqual([{ from: a.id, text: 'On prend Joueur3 ?' }]);
    const villager = villagers(e)[0]!;
    expect(JSON.stringify(e.viewFor(villager.id, clock.now))).not.toContain('Joueur3 ?');
    expect(JSON.stringify(e.viewFor(null, clock.now))).not.toContain('Joueur3 ?');
  });

  it('un non-loup reçoit la même réponse qu’à n’importe quelle action de nuit', () => {
    const { e, clock } = wolvesAwake();
    const villager = villagers(e)[0]!;
    expect(e.submitAction(villager.id, { type: 'wolves.chat', text: 'coucou' }, clock.now)).toMatchObject({
      ok: false,
      error: 'notYourTurn',
    });
  });

  it('refuse un message vide ou trop long, et limite le nombre de messages', () => {
    const { e, clock, a } = wolvesAwake();
    expect(e.submitAction(a.id, { type: 'wolves.chat', text: '   ' }, clock.now)).toMatchObject({ error: 'badMessage' });
    const long = 'x'.repeat(SETTINGS.wolfChatMaxLength + 1);
    expect(e.submitAction(a.id, { type: 'wolves.chat', text: long }, clock.now)).toMatchObject({ error: 'badMessage' });
    for (let i = 0; i < SETTINGS.wolfChatMaxMessages; i++) {
      expect(e.submitAction(a.id, { type: 'wolves.chat', text: `m${i}` }, clock.now).ok).toBe(true);
    }
    expect(e.submitAction(a.id, { type: 'wolves.chat', text: 'encore' }, clock.now)).toMatchObject({
      error: 'chatFull',
    });
  });

  it('parler ne fait pas finir le tour des loups, et les messages sont effacés la nuit suivante', () => {
    const { e, clock, a, b } = wolvesAwake();
    e.submitAction(a.id, { type: 'wolves.chat', text: 'Lui !' }, clock.now);
    expect(e.snapshot.phase).toMatchObject({ step: 'wolves', stage: 'open' });
    wolvesKill(e, clock, villagers(e)[0]!.id);
    settle(e, clock);
    skipDebate(e, clock);
    everyoneVotes(e, clock, null);
    settle(e, clock);
    expect(step(e)).toBe('wolves');
    expect(e.viewFor(b.id, clock.now).me?.night?.wolves?.chat).toEqual([]);
  });
});
