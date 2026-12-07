import { describe, expect, it } from 'vitest';
import { balanceWarning, resolveComposition, suggestComposition } from '@lg/shared';
import { createGame } from '../src/engine/GameEngine';
import { DEFAULT_OPTIONS } from '../src/engine/lobby';
import { Clock, HOST, newGame, settle } from './helpers';

describe('création et salle d’attente', () => {
  it('refuse un hôte sans prénom', () => {
    const res = createGame({ code: 'ABCD', host: { id: 'h', name: '   ' } });
    expect(res.ok).toBe(false);
  });

  it('nettoie les prénoms et refuse les doublons (sans tenir compte des majuscules)', () => {
    const engine = newGame(1);
    expect(engine.join('a', '  Léa   Martin ').ok).toBe(true);
    expect(engine.snapshot.players[1]?.name).toBe('Léa Martin');
    expect(engine.join('b', 'léa martin')).toMatchObject({ ok: false, error: 'nameTaken' });
    expect(engine.join('c', '')).toMatchObject({ ok: false, error: 'nameEmpty' });
    expect(engine.join('d', 'x'.repeat(21))).toMatchObject({ ok: false, error: 'nameTooLong' });
    expect(engine.join('a', 'Autre')).toMatchObject({ ok: false, error: 'idTaken' });
  });

  it('limite la partie à 18 joueurs', () => {
    const engine = newGame(18);
    expect(engine.join('x', 'Dix-neuf')).toMatchObject({ ok: false, error: 'gameFull' });
  });

  it('seul l’hôte retire un joueur, et jamais lui-même', () => {
    const engine = newGame(3);
    expect(engine.kick('p1', 'p2')).toMatchObject({ ok: false, error: 'notHost' });
    expect(engine.kick(HOST, HOST)).toMatchObject({ ok: false, error: 'cannotKickHost' });
    expect(engine.kick(HOST, 'p2').ok).toBe(true);
    expect(engine.snapshot.players.map((p) => p.id)).toEqual([HOST, 'p1']);
  });

  it('vérifie les réglages de l’hôte', () => {
    const engine = newGame(5);
    expect(engine.setOptions('p1', { debateMinutes: 3 })).toMatchObject({ ok: false, error: 'notHost' });
    expect(engine.setOptions(HOST, { debateMinutes: 4 as never })).toMatchObject({ error: 'badOption' });
    expect(engine.setOptions(HOST, { wolves: 0 })).toMatchObject({ error: 'badOption' });
    expect(engine.setOptions(HOST, { specialRoles: ['cupidon'] })).toMatchObject({ error: 'badOption' });
    expect(engine.setOptions(HOST, { specialRoles: ['voyante', 'voyante'] })).toMatchObject({ error: 'badOption' });
    expect(engine.setOptions(HOST, { inconnu: 1 } as never)).toMatchObject({ error: 'badOption' });
    expect(engine.snapshot.options).toEqual(DEFAULT_OPTIONS);

    expect(engine.setOptions(HOST, { debateMinutes: 5, seerMode: 'real', wolves: 1 }).ok).toBe(true);
    expect(engine.snapshot.options).toMatchObject({ debateMinutes: 5, seerMode: 'real', wolves: 1 });
  });

  it('ne lance pas sans 5 joueurs, ni sans être l’hôte', () => {
    const clock = new Clock();
    expect(newGame(4).start(HOST, clock.now)).toMatchObject({ ok: false, error: 'tooFewPlayers' });
    expect(newGame(5).start('p1', clock.now)).toMatchObject({ ok: false, error: 'notHost' });
  });

  it('refuse une composition impossible', () => {
    const engine = newGame(5, { wolves: 5 });
    expect(engine.start(HOST, 0)).toMatchObject({ ok: false, error: 'badComposition' });
  });

  it('refuse autant de loups que d’autres joueurs (ils auraient déjà gagné)', () => {
    const engine = newGame(6, { wolves: 3 });
    expect(engine.start(HOST, 0)).toMatchObject({ ok: false, error: 'tooManyWolves' });
    expect(engine.viewFor(HOST, 0).composition?.warning).toMatch(/Trop de loups/);
  });

  it('distribue les rôles et ouvre la découverte des cartes avec l’intro', () => {
    const clock = new Clock();
    const engine = newGame(6);
    expect(engine.start(HOST, clock.now).ok).toBe(true);
    const roles = engine.snapshot.players.map((p) => p.role).sort();
    expect(roles).toEqual(['loup', 'sorciere', 'villageois', 'villageois', 'villageois', 'voyante']);
    expect(engine.snapshot.phase).toMatchObject({ name: 'reveal', stage: 'intro' });
    expect(engine.takeCues().map((c) => c.audioId)).toEqual(['intro']);
    expect(engine.join('late', 'Retard')).toMatchObject({ ok: false, error: 'notInLobby' });
  });

  it('commence la nuit seulement quand tout le monde a vu sa carte et que l’intro est finie', () => {
    const clock = new Clock();
    const engine = newGame(5);
    engine.start(HOST, clock.now);
    for (const p of engine.snapshot.players) engine.submitAction(p.id, { type: 'ready' }, clock.now);
    expect(engine.snapshot.phase.name).toBe('reveal'); // l'intro parle encore
    settle(engine, clock);
    expect(engine.snapshot.phase.name).toBe('night');
  });

  it('attend le dernier joueur avant la nuit', () => {
    const clock = new Clock();
    const engine = newGame(5);
    engine.start(HOST, clock.now);
    settle(engine, clock);
    for (const p of engine.snapshot.players.slice(1)) engine.submitAction(p.id, { type: 'ready' }, clock.now);
    expect(engine.snapshot.phase).toMatchObject({ name: 'reveal', stage: 'open' });
    engine.submitAction(HOST, { type: 'ready' }, clock.now);
    expect(engine.snapshot.phase.name).toBe('night');
  });
});

describe('distribution automatique (section 5)', () => {
  it('suit le tableau du brief avec les rôles déjà codés', () => {
    expect(suggestComposition(5)).toEqual({ wolves: 1, specials: ['voyante'], villagers: 3 });
    expect(suggestComposition(6)).toEqual({ wolves: 1, specials: ['voyante', 'sorciere'], villagers: 3 });
    expect(suggestComposition(8)).toEqual({ wolves: 2, specials: ['voyante', 'sorciere', 'chasseur'], villagers: 3 });
    expect(suggestComposition(10).wolves).toBe(2);
    expect(suggestComposition(12).wolves).toBe(3);
    expect(suggestComposition(15).wolves).toBe(3);
    expect(suggestComposition(18).wolves).toBe(4);
  });

  it('respecte les choix de l’hôte', () => {
    const comp = resolveComposition(8, { ...DEFAULT_OPTIONS, wolves: 1, specialRoles: ['chasseur'] });
    expect(comp).toEqual({ wolves: 1, specials: ['chasseur'], villagers: 6 });
  });

  it('avertit quand l’équilibre est mauvais', () => {
    expect(balanceWarning(12, { wolves: 3, specials: [], villagers: 9 })).toBeNull();
    expect(balanceWarning(12, { wolves: 1, specials: [], villagers: 11 })).toMatch(/Peu de loups/);
    // Les suggestions du tableau ne déclenchent jamais d'avertissement.
    for (let n = 5; n <= 18; n++) expect(balanceWarning(n, suggestComposition(n))).toBeNull();
    expect(balanceWarning(6, { wolves: 3, specials: [], villagers: 3 })).toMatch(/Beaucoup de loups/);
  });
});
