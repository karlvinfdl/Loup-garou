import { describe, expect, it } from 'vitest';
import { seededRng } from '@lg/shared';
import { SERVER_CONFIG } from '../src/config';
import { normalizeCode, RoomRegistry, type RegistryDeps } from '../src/realtime/rooms';

function deps(): RegistryDeps {
  let n = 0;
  return { rng: seededRng(1), newToken: () => `tok${++n}`, newId: () => `p${++n}` };
}

const created = (registry: RoomRegistry, now = 0) => {
  const result = registry.create(now);
  if (!result.ok) throw new Error(result.error);
  return result.value;
};

const joined = (registry: RoomRegistry, code: string, name: string) => {
  const result = registry.join(code, name, 0);
  if (!result.ok) throw new Error(result.error);
  return result.value.session;
};

describe('codes de partie', () => {
  it('accepte minuscules et espaces, refuse les lettres ambiguës', () => {
    expect(normalizeCode(' abcd ')).toBe('ABCD');
    expect(normalizeCode('AB1D')).toBeNull();
    expect(normalizeCode('ABCO')).toBeNull();
    expect(normalizeCode('ABCDE')).toBeNull();
  });
});

describe('RoomRegistry', () => {
  it('crée une partie vide ; l’appareil qui la crée est le narrateur, pas un joueur', () => {
    const registry = new RoomRegistry(deps());
    const { room, session } = created(registry);
    expect(room.code).toMatch(/^[A-Z]{4}$/);
    expect(session).toMatchObject({ code: room.code, playerId: null });
    expect(room.engine.snapshot.players).toEqual([]);
    expect(room.tokens.get(session.token)).toBeNull();
  });

  it('rejoint avec le code en minuscules ; code inconnu refusé', () => {
    const registry = new RoomRegistry(deps());
    const { room } = created(registry);
    expect(joined(registry, room.code.toLowerCase(), 'Bob').playerId).toBeTruthy();
    expect(room.engine.snapshot.players).toHaveLength(1);
    expect(registry.join('ZZZZ', 'Bob', 0)).toEqual({ ok: false, error: 'roomNotFound' });
  });

  it('refuse un nom déjà pris', () => {
    const registry = new RoomRegistry(deps());
    const { room } = created(registry);
    joined(registry, room.code, 'Alice');
    expect(registry.join(room.code, 'alice', 0)).toEqual({ ok: false, error: 'nameTaken' });
  });

  it('le narrateur et les joueurs retrouvent leur place avec leur jeton, pas avec un faux', () => {
    const registry = new RoomRegistry(deps());
    const { room, session: narrator } = created(registry);
    const alice = joined(registry, room.code, 'Alice');
    const back = registry.resume(room.code, narrator.token);
    expect(back.ok && back.value.session.playerId).toBeNull();
    const aliceBack = registry.resume(room.code, alice.token);
    expect(aliceBack.ok && aliceBack.value.session.playerId).toBe(alice.playerId);
    expect(registry.resume(room.code, 'faux')).toEqual({ ok: false, error: 'badToken' });
  });

  it('un joueur retiré ne peut plus revenir avec son jeton', () => {
    const registry = new RoomRegistry(deps());
    const { room } = created(registry);
    const bob = joined(registry, room.code, 'Bob');
    room.engine.kick(bob.playerId!);
    expect(registry.resume(room.code, bob.token)).toEqual({ ok: false, error: 'badToken' });
    registry.forget(room, bob.playerId!);
    expect(room.tokens.has(bob.token)).toBe(false);
  });

  it('robots : 10 au maximum, noms différents, retirés du dernier au premier', () => {
    const registry = new RoomRegistry(deps());
    const { room } = created(registry);
    for (let i = 0; i < SERVER_CONFIG.maxBots; i++) expect(registry.addBot(room, 0).ok).toBe(true);
    expect(registry.addBot(room, 0)).toEqual({ ok: false, error: 'tooManyBots' });
    const names = room.engine.snapshot.players.map((p) => p.name);
    expect(new Set(names).size).toBe(names.length);
    const last = room.bots.at(-1);
    expect(registry.removeBot(room, 0)).toEqual({ ok: true, value: last });
    expect(room.bots).toHaveLength(SERVER_CONFIG.maxBots - 1);
  });

  it('retirer un robot quand il n’y en a pas : erreur claire', () => {
    const registry = new RoomRegistry(deps());
    const { room } = created(registry);
    expect(registry.removeBot(room, 0)).toEqual({ ok: false, error: 'noBot' });
  });

  it('nettoie les parties finies depuis 2 h et les parties abandonnées', () => {
    const registry = new RoomRegistry(deps());
    const idle = created(registry, 0).room;
    const active = created(registry, 0).room;
    active.lastActivity = SERVER_CONFIG.idleRoomTtlMs;
    const ended = created(registry, 0).room;
    ended.endedAt = 0;
    ended.lastActivity = SERVER_CONFIG.idleRoomTtlMs;
    const removed = registry.cleanup(SERVER_CONFIG.idleRoomTtlMs);
    expect(removed.sort()).toEqual([idle.code, ended.code].sort());
    expect(registry.get(active.code)).toBe(active);
  });

  it('refuse de créer une partie quand le serveur est plein', () => {
    const registry = new RoomRegistry(deps());
    for (let i = 0; i < SERVER_CONFIG.maxRooms; i++) created(registry);
    expect(registry.create(0)).toEqual({ ok: false, error: 'serverFull' });
  });
});
