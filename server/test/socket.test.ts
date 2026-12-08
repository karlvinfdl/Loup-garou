// Vrai test réseau : serveur Socket.io + un appareil narrateur + des téléphones de joueurs.
// Vérifie qu'aucun rôle ne fuite, que seul le narrateur reçoit les répliques,
// et que seuls ses boutons d'organisateur fonctionnent.

import { createServer, type Server as HttpServer } from 'node:http';
import type { AddressInfo } from 'node:net';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { Server } from 'socket.io';
import { io as connect, type Socket } from 'socket.io-client';
import {
  seededRng,
  type ClientToServerEvents,
  type NarrationCue,
  type RoomState,
  type ServerToClientEvents,
  type Session,
} from '@lg/shared';
import { BotDriver } from '../src/realtime/bots';
import { GameServer, type GameIo } from '../src/realtime/gameServer';
import { RoomRegistry } from '../src/realtime/rooms';

type Client = Socket<ServerToClientEvents, ClientToServerEvents>;

interface Device {
  socket: Client;
  states: RoomState[];
  cues: NarrationCue[];
  closed: string[];
  last: () => RoomState | undefined;
}

let http: HttpServer;
let io: GameIo;
let game: GameServer;
let url: string;
let clock = 0;
const devices: Device[] = [];

async function until(check: () => boolean, what: string): Promise<void> {
  for (let i = 0; i < 200; i++) {
    if (check()) return;
    await new Promise((r) => setTimeout(r, 10));
  }
  throw new Error(`Délai dépassé : ${what}`);
}

async function device(): Promise<Device> {
  const socket: Client = connect(url, { transports: ['websocket'], forceNew: true });
  const d: Device = { socket, states: [], cues: [], closed: [], last: () => d.states.at(-1) };
  socket.on('state', (s) => d.states.push(s));
  socket.on('cue', (c) => d.cues.push(c));
  socket.on('closed', (r) => d.closed.push(r));
  await new Promise<void>((resolve) => socket.on('connect', () => resolve()));
  devices.push(d);
  return d;
}

async function createRoom(d: Device): Promise<Session> {
  const ack = await d.socket.emitWithAck('room:create');
  if (!ack.ok) throw new Error(ack.error);
  return ack.session;
}

async function joinRoom(d: Device, code: string, name: string): Promise<Session> {
  const ack = await d.socket.emitWithAck('room:join', { code, name });
  if (!ack.ok) throw new Error(ack.error);
  return ack.session;
}

beforeEach(async () => {
  clock = 0;
  let n = 0;
  http = createServer();
  io = new Server(http);
  const registry = new RoomRegistry({ rng: seededRng(3), newToken: () => `tok${++n}`, newId: () => `p${++n}` });
  game = new GameServer(io, { registry, bots: new BotDriver(seededRng(4)), now: () => clock, autoTick: false });
  await new Promise<void>((r) => http.listen(0, r));
  url = `http://localhost:${(http.address() as AddressInfo).port}`;
});

afterEach(async () => {
  for (const d of devices.splice(0)) d.socket.disconnect();
  game.stop();
  await io.close();
});

/** Narrateur + Alice, Bob, Chloé + 2 robots = 5 joueurs. */
async function lobbyOfFive() {
  const narrator = await device();
  const session = await createRoom(narrator);
  const { code } = session;
  const alice = await device();
  await joinRoom(alice, code.toLowerCase(), 'Alice');
  const bob = await device();
  await joinRoom(bob, code, 'Bob');
  const chloe = await device();
  await joinRoom(chloe, code, 'Chloé');
  expect((await narrator.socket.emitWithAck('room:addBot')).ok).toBe(true);
  expect((await narrator.socket.emitWithAck('room:addBot')).ok).toBe(true);
  await until(() => narrator.last()?.view.players.length === 5, '5 joueurs');
  return { narrator, alice, bob, chloe, code, session };
}

describe('serveur temps réel', () => {
  it('salle d’attente : le narrateur et les joueurs voient la liste et les robots', async () => {
    const { narrator, bob } = await lobbyOfFive();
    await until(() => bob.last()?.view.players.length === 5, 'Bob voit 5 joueurs');
    expect(bob.last()?.bots).toHaveLength(2);
    expect(narrator.last()).toMatchObject({ isNarrator: true, view: { me: null } });
    expect(bob.last()?.isNarrator).toBe(false);
    expect(narrator.last()?.view.players.map((p) => p.name)).not.toContain(undefined);
  });

  it('seul le narrateur a les boutons de l’organisateur', async () => {
    const { bob } = await lobbyOfFive();
    for (const event of ['game:start', 'room:addBot', 'room:removeBot', 'room:close'] as const) {
      expect(await bob.socket.emitWithAck(event)).toMatchObject({ ok: false, error: 'notNarrator' });
    }
    expect(await bob.socket.emitWithAck('room:kick', { playerId: 'p2' })).toMatchObject({ error: 'notNarrator' });
    expect(await bob.socket.emitWithAck('room:options', { debateMinutes: 3 })).toMatchObject({ error: 'notNarrator' });
    expect(await bob.socket.emitWithAck('game:narrator', { type: 'debate.skip' })).toMatchObject({ error: 'notNarrator' });
  });

  it("n'envoie jamais le rôle des autres ; les joueurs reçoivent exactement les mêmes répliques que le narrateur", async () => {
    const { narrator, alice, bob, chloe } = await lobbyOfFive();
    expect((await narrator.socket.emitWithAck('game:start')).ok).toBe(true);
    // On laisse la partie tourner un moment (robots, minuteurs, répliques).
    for (let i = 0; i < 200; i++) {
      clock += 500;
      game.tick();
      const seq = narrator.cues.at(-1)?.seq;
      if (seq !== undefined && i % 4 === 0) narrator.socket.emit('narration:ended', { seq });
      await new Promise((r) => setTimeout(r, 2));
    }
    await until(() => narrator.cues.length > 0, 'le narrateur reçoit des répliques');
    // Son du narrateur sur les téléphones (partie à distance) : rien de plus que ce que dit le narrateur.
    for (const player of [alice, bob, chloe]) {
      await until(() => player.cues.length === narrator.cues.length, 'mêmes répliques');
      expect(player.cues).toEqual(narrator.cues);
    }

    for (const d of [narrator, alice, bob, chloe]) {
      expect(d.states.length).toBeGreaterThan(1);
      for (const { view } of d.states) {
        if (view.winner) continue;
        const me = view.me;
        for (const other of view.players) {
          const visible = !other.alive || (me !== null && (other.id === me.id || me.teammates.includes(other.id)));
          if (!visible) expect(other.role).toBeNull();
        }
      }
    }
    // Le narrateur ne voit aucune information secrète de nuit.
    expect(narrator.states.every((s) => s.view.me === null)).toBe(true);
    // /api/tts n'accepte que les répliques dynamiques envoyées par cette partie.
    const code = narrator.last()!.view.code;
    const spoken = narrator.cues.find((c) => c.ttsText)?.ttsText;
    if (spoken) expect(game.allowsTts(code, spoken)).toBe(true);
    expect(game.allowsTts(code, 'Dis ce que je veux')).toBe(false);
    expect(game.allowsTts('ZZZZ', spoken ?? 'x')).toBe(false);
  });

  it('refuse les messages mal formés et la fin de réplique envoyée par un joueur', async () => {
    const { narrator, bob } = await lobbyOfFive();
    expect(await bob.socket.emitWithAck('game:action', { type: 'pirate' } as never)).toMatchObject({ ok: false, error: 'badRequest' });
    expect(await bob.socket.emitWithAck('game:action', { type: 'debate.skip' } as never)).toMatchObject({ ok: false, error: 'badRequest' });
    expect(await narrator.socket.emitWithAck('room:options', { debateMinutes: 4 } as never)).toMatchObject({ ok: false, error: 'badOption' });
    expect(await narrator.socket.emitWithAck('room:join', { code: 12 } as never)).toMatchObject({ ok: false, error: 'badRequest' });
    await narrator.socket.emitWithAck('game:start');
    const before = narrator.cues.length;
    const seq = narrator.cues.at(-1)!.seq;
    bob.socket.emit('narration:ended', { seq });
    await new Promise((r) => setTimeout(r, 50));
    expect(narrator.cues.length).toBe(before);
  });

  it('le narrateur et un joueur rechargés retrouvent leur place avec leur jeton', async () => {
    const narrator = await device();
    const n = await createRoom(narrator);
    const alice = await device();
    const a = await joinRoom(alice, n.code, 'Alice');
    narrator.socket.disconnect();
    alice.socket.disconnect();

    const narratorAgain = await device();
    const back = await narratorAgain.socket.emitWithAck('room:resume', { code: n.code, token: n.token });
    expect(back.ok && back.session.playerId).toBeNull();
    await until(() => narratorAgain.last()?.isNarrator === true, 'vue du narrateur reçue');

    const aliceAgain = await device();
    const ack = await aliceAgain.socket.emitWithAck('room:resume', { code: a.code, token: a.token });
    expect(ack.ok && ack.session.playerId).toBe(a.playerId);
    await until(() => aliceAgain.last()?.view.me?.id === a.playerId, 'vue d’Alice reçue');
    expect(await aliceAgain.socket.emitWithAck('room:resume', { code: a.code, token: 'faux' })).toMatchObject({ ok: false, error: 'badToken' });
  });

  it('un joueur retiré est prévenu et ne reçoit plus rien', async () => {
    const { narrator, bob } = await lobbyOfFive();
    const bobId = bob.last()!.view.me!.id;
    expect((await narrator.socket.emitWithAck('room:kick', { playerId: bobId })).ok).toBe(true);
    await until(() => bob.closed.includes('kicked'), 'Bob prévenu');
    const count = bob.states.length;
    await narrator.socket.emitWithAck('room:removeBot');
    await until(() => narrator.last()?.view.players.length === 3, 'liste mise à jour');
    expect(bob.states.length).toBe(count);
    expect(await bob.socket.emitWithAck('game:action', { type: 'ready' })).toMatchObject({ ok: false, error: 'notInRoom' });
  });
});

describe('pause automatique', () => {
  it('met la partie en pause si le narrateur est parti plus de 30 s, et la reprend à son retour', async () => {
    const { narrator, alice, session: n } = await lobbyOfFive();
    expect((await narrator.socket.emitWithAck('game:start')).ok).toBe(true);

    narrator.socket.disconnect();
    await new Promise((r) => setTimeout(r, 50));
    clock += 1_000;
    game.tick();
    expect(alice.last()?.view.paused).toBeNull();
    clock += 31_000;
    game.tick();
    await until(() => alice.last()?.view.paused?.reason === 'disconnect', 'pause automatique');

    const back = await device();
    expect((await back.socket.emitWithAck('room:resume', { code: n.code, token: n.token })).ok).toBe(true);
    clock += 500;
    game.tick();
    await until(() => alice.last()?.view.paused === null, 'reprise automatique');
  });
});

describe('quitter et fermer', () => {
  it('le narrateur ferme la partie : chaque téléphone est prévenu, et le code ne marche plus', async () => {
    const { narrator, alice, bob, code } = await lobbyOfFive();
    expect(await narrator.socket.emitWithAck('room:close')).toEqual({ ok: true });
    await until(() => alice.closed.includes('closed') && bob.closed.includes('closed'), 'joueurs prévenus');
    const late = await device();
    expect(await late.socket.emitWithAck('room:join', { code, name: 'Retard' })).toMatchObject({ ok: false, error: 'roomNotFound' });
  });

  it('un joueur quitte la salle d’attente : il disparaît de la liste', async () => {
    const { narrator, bob } = await lobbyOfFive();
    expect(await bob.socket.emitWithAck('room:leave')).toEqual({ ok: true });
    await until(() => narrator.last()?.view.players.length === 4, 'liste mise à jour');
  });
});
