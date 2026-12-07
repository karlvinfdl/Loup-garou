// GET /api/tts?room=ABCD&text=… : répliques avec des prénoms, dites par la voix du narrateur.
// Protégée : seulement pour une partie en cours, et seulement un texte que le serveur
// vient lui-même d'envoyer à son narrateur (la route ne sert pas de synthèse vocale gratuite).

import { existsSync, mkdirSync } from 'node:fs';
import { readFile, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { Router } from 'express';
import { z } from 'zod';
import { logger } from '../logger';
import { synthesize as defaultSynthesize, voiceHash, type Synthesize, type VoiceConfig } from './elevenlabs';

export const TTS_MAX_CHARS = 300;

const query = z.object({
  room: z.string().trim().min(1).max(10),
  text: z.string().trim().min(1).max(TTS_MAX_CHARS),
});

export interface TtsDeps {
  config: VoiceConfig | null;
  cacheDir: string;
  /** La partie existe-t-elle, et ce texte vient-il d'elle ? */
  allowed: (room: string, text: string) => boolean;
  synthesize?: Synthesize;
}

export function ttsRouter({ config, cacheDir, allowed, synthesize = defaultSynthesize }: TtsDeps): Router {
  const router = Router();
  const pending = new Map<string, Promise<Buffer>>();
  if (!existsSync(cacheDir)) mkdirSync(cacheDir, { recursive: true });

  const audioFor = (cfg: VoiceConfig, text: string): Promise<Buffer> => {
    const hash = voiceHash(cfg, text);
    const file = join(cacheDir, `${hash}.mp3`);
    const inFlight = pending.get(hash);
    if (inFlight) return inFlight;
    const job = (async () => {
      if (existsSync(file)) return readFile(file);
      const audio = await synthesize(cfg, text);
      await writeFile(file, audio);
      return audio;
    })().finally(() => pending.delete(hash));
    pending.set(hash, job);
    return job;
  };

  router.get('/tts', async (req, res) => {
    const parsed = query.safeParse(req.query);
    if (!parsed.success) return void res.status(400).json({ ok: false, message: 'Texte manquant ou trop long.' });
    const { room, text } = parsed.data;
    if (!allowed(room.toUpperCase(), text)) {
      return void res.status(403).json({ ok: false, message: 'Pas de partie en cours pour ce texte.' });
    }
    // Sans clé : le téléphone narrateur utilisera la voix de son navigateur.
    if (!config) return void res.status(503).json({ ok: false, message: 'Voix non configurée.' });
    try {
      const audio = await audioFor(config, text);
      res.set({ 'content-type': 'audio/mpeg', 'cache-control': 'private, max-age=86400' }).send(audio);
    } catch (error) {
      logger.error('Voix ElevenLabs indisponible', error);
      res.status(502).json({ ok: false, message: 'Voix indisponible.' });
    }
  });
  return router;
}
