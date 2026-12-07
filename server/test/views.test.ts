import { describe, expect, it } from 'vitest';
import type { RoleId } from '@lg/shared';
import { Clock, everyoneVotes, newGame, one, seerSkip, settle, skipDebate, startToNight, witchPass, wolvesKill } from './helpers';

const ROLE_WORDS: RoleId[] = ['loup', 'voyante', 'sorciere', 'chasseur', 'villageois'];

describe('vues filtrées : rien ne fuite', () => {
  it('pendant la nuit, chaque téléphone ne contient que son propre rôle', () => {
    const clock = new Clock();
    const e = newGame(8);
    startToNight(e, clock);
    for (const p of e.snapshot.players) {
      const view = e.viewFor(p.id, clock.now);
      expect(view.me?.role).toBe(p.role);
      expect(view.players.every((x) => x.role === null)).toBe(true);
      // Aucun autre nom de rôle n'apparaît nulle part dans ce qui est envoyé.
      const json = JSON.stringify({ ...view, me: { ...view.me, role: undefined } });
      for (const word of ROLE_WORDS.filter((r) => r !== p.role)) expect(json).not.toContain(`"${word}"`);
    }
  });

  it('seuls les loups voient les choix de la meute', () => {
    const clock = new Clock();
    const e = newGame(8);
    startToNight(e, clock);
    for (const p of e.snapshot.players) {
      const night = e.viewFor(p.id, clock.now).me?.night;
      if (p.role === 'loup') expect(night?.wolves).toBeDefined();
      else if (p.role === 'petite-fille') expect(night).toEqual({ spy: { letters: expect.any(Array) } });
      else expect(night).toBeNull();
    }
  });

  it('seule la sorcière voit la victime des loups', () => {
    const clock = new Clock();
    const e = newGame(6);
    startToNight(e, clock);
    const victim = e.snapshot.players.find((p) => p.role === 'villageois')!;
    wolvesKill(e, clock, victim.id);
    seerSkip(e, clock);
    for (const p of e.snapshot.players) {
      const json = JSON.stringify(e.viewFor(p.id, clock.now).me?.night ?? null);
      expect(json.includes(`"${victim.id}"`)).toBe(p.role === 'sorciere');
    }
  });

  it('le rôle d’un mort est révélé à tous ; à la fin, tous les rôles le sont', () => {
    const clock = new Clock();
    const e = newGame(6);
    startToNight(e, clock);
    const victim = e.snapshot.players.find((p) => p.role === 'villageois')!;
    wolvesKill(e, clock, victim.id);
    seerSkip(e, clock);
    witchPass(e, clock);
    const view = e.viewFor('p1', clock.now);
    expect(view.players.find((p) => p.id === victim.id)?.role).toBe('villageois');
    expect(view.players.filter((p) => p.alive).every((p) => p.role === null)).toBe(true);

    skipDebate(e, clock);
    everyoneVotes(e, clock, one(e, 'loup').id);
    settle(e, clock);
    expect(e.snapshot.phase.name).toBe('end');
    expect(e.viewFor('p1', clock.now).players.every((p) => p.role !== null)).toBe(true);
  });

  it('un inconnu ne reçoit aucune information personnelle', () => {
    const clock = new Clock();
    const e = newGame(5);
    startToNight(e, clock);
    expect(e.viewFor('intrus', clock.now).me).toBeNull();
  });

  it('dans la salle d’attente, la composition prévue est visible', () => {
    const e = newGame(6);
    expect(e.viewFor('p1', 0).composition).toEqual({
      wolves: 1,
      specials: ['voyante', 'sorciere'],
      villagers: 3,
      warning: null,
    });
  });
});
