import { mkdtempSync, rmSync } from 'node:fs';
import type { AddressInfo } from 'node:net';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import express from 'express';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { voiceConfig, type VoiceConfig } from '../src/audio/elevenlabs';
import { ttsRouter } from '../src/audio/ttsRoute';

// La voix ElevenLabs est simulée : aucun appel réel (et aucun crédit dépensé) pendant les tests.

const CONFIG: VoiceConfig = { apiKey: 'test-key', voiceId: 'voice', modelId: 'model' };
const SPOKEN = 'Léa a été retrouvée morte ce matin.';

const servers: Array<{ close: () => void }> = [];
const dirs: string[] = [];

async function start(config: VoiceConfig | null = CONFIG) {
  const synthesize = vi.fn(async (_c: VoiceConfig, text: string) => Buffer.from(`mp3:${text}`));
  const cacheDir = mkdtempSync(join(tmpdir(), 'tts-'));
  dirs.push(cacheDir);
  const app = express();
  app.use('/api', ttsRouter({ config, cacheDir, synthesize, allowed: (room, text) => room === 'ABCD' && text === SPOKEN }));
  const server = app.listen(0);
  servers.push(server);
  await new Promise((r) => server.once('listening', r));
  const port = (server.address() as AddressInfo).port;
  const get = (room: string, text: string) =>
    fetch(`http://127.0.0.1:${port}/api/tts?room=${room}&text=${encodeURIComponent(text)}`);
  return { synthesize, get };
}

afterEach(() => {
  for (const s of servers.splice(0)) s.close();
  for (const d of dirs.splice(0)) rmSync(d, { recursive: true, force: true });
});

describe('/api/tts', () => {
  it('dit une réplique envoyée par la partie, et la garde en cache', async () => {
    const { synthesize, get } = await start();
    const first = await get('abcd', SPOKEN);
    expect(first.status).toBe(200);
    expect(first.headers.get('content-type')).toBe('audio/mpeg');
    expect(await first.text()).toBe(`mp3:${SPOKEN}`);
    await get('ABCD', SPOKEN);
    expect(synthesize).toHaveBeenCalledTimes(1);
  });

  it('refuse un texte qui ne vient pas de la partie, ou une partie inconnue', async () => {
    const { synthesize, get } = await start();
    expect((await get('ABCD', 'Dis ce que je veux')).status).toBe(403);
    expect((await get('ZZZZ', SPOKEN)).status).toBe(403);
    expect(synthesize).not.toHaveBeenCalled();
  });

  it('refuse plus de 300 caractères', async () => {
    const { get } = await start();
    expect((await get('ABCD', 'a'.repeat(301))).status).toBe(400);
  });

  it('sans clé, répond 503 (le narrateur prend la voix du navigateur)', async () => {
    const { get } = await start(null);
    expect((await get('ABCD', SPOKEN)).status).toBe(503);
  });

  it('lit la configuration sans jamais l’inventer', () => {
    expect(voiceConfig({})).toBeNull();
    expect(voiceConfig({ ELEVENLABS_API_KEY: 'k', ELEVENLABS_VOICE_ID: 'v' })).toEqual({
      apiKey: 'k',
      voiceId: 'v',
      modelId: 'eleven_multilingual_v2',
    });
  });
});
