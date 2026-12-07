import { describe, expect, it } from 'vitest';
import { seededRng } from '@lg/shared';
import { SERVER_CONFIG } from '../src/config';
import { BotDriver, botWish } from '../src/realtime/bots';
import { RoomRegistry, type Room } from '../src/realtime/rooms';

const STEP_MS = 500;

/** Une partie où tous les joueurs sont des robots, pour la jouer jusqu'au bout. */
function robotRoom(seed: number, players: number): Room {
  let n = 0;
  const registry = new RoomRegistry({ rng: seededRng(seed), newToken: () => `t${++n}`, newId: () => `p${++n}` });
  const created = registry.create(0);
  if (!created.ok) throw new Error(created.error);
  const { room } = created.value;
  for (let i = 0; i < players; i++) registry.addBot(room, 0);
  const started = room.engine.start(0);
  if (!started.ok) throw new Error(started.error);
  return room;
}

/** Fait tourner la partie ; le narrateur finit chaque réplique au bout d'une seconde. */
function play(room: Room, driver: BotDriver, maxMs: number): number {
  let now = 0;
  let speechSince = null as { seq: number; at: number } | null;
  while (now < maxMs && room.engine.snapshot.phase.name !== 'end') {
    now += STEP_MS;
    room.engine.advance(now);
    driver.tick(room, now);
    room.engine.takeCues();
    const seq = room.engine.snapshot.speech?.current?.seq;
    if (seq === undefined) speechSince = null;
    else if (speechSince?.seq !== seq) speechSince = { seq, at: now };
    else if (now - speechSince.at >= 1000) room.engine.narrationEnded(seq, now);
  }
  return now;
}

describe('robots', () => {
  it.each([5, 8, 10])('jouent une partie complète à %i joueurs jusqu’à la victoire', (players) => {
    for (const seed of [1, 2, 3]) {
      const room = robotRoom(seed, players);
      play(room, new BotDriver(seededRng(seed + 100)), 4 * 60 * 60 * 1000);
      expect(room.engine.snapshot.phase.name).toBe('end');
      expect(room.engine.snapshot.winner).not.toBeNull();
    }
  });

  it('attendent entre 2 et 5 secondes avant d’agir', () => {
    const room = robotRoom(7, 5);
    const driver = new BotDriver(seededRng(7));
    const firstBot = room.bots[1]!;
    let now = 0;
    while (!room.engine.snapshot.players.find((p) => p.id === firstBot)?.ready) {
      now += 100;
      driver.tick(room, now);
    }
    expect(now).toBeGreaterThanOrEqual(SERVER_CONFIG.botMinDelayMs);
    expect(now).toBeLessThanOrEqual(SERVER_CONFIG.botMaxDelayMs + 200);
  });

  it('un robot loup suit le choix du loup humain', () => {
    const view = {
      phase: { name: 'night', stage: 'open', step: 'wolves', actor: null, deadline: null },
      nightNumber: 1,
      players: [
        { id: 'h', alive: true },
        { id: 'b', alive: true },
        { id: 'x', alive: true },
        { id: 'y', alive: true },
      ],
      me: { id: 'b', alive: true, ready: true, mustShoot: false, myVote: undefined, night: { wolves: { picks: { h: 'y' }, targets: ['x', 'y'] } } },
    } as never;
    const wish = botWish(view, new Set(['b']), seededRng(1));
    expect(wish?.action).toEqual({ type: 'wolves.pick', target: 'y' });
  });

  it("ne font rien quand ce n'est pas à eux", () => {
    const view = {
      phase: { name: 'debate', stage: 'open', step: null, actor: null, deadline: null },
      nightNumber: 1,
      players: [{ id: 'b', alive: true }],
      me: { id: 'b', alive: true, ready: true, mustShoot: false, myVote: undefined, night: null },
    } as never;
    expect(botWish(view, new Set(['b']), seededRng(1))).toBeNull();
  });
});
