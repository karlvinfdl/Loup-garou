// Appel à ElevenLabs (voix du narrateur). La clé reste sur le serveur : jamais envoyée au client.

import { createHash } from 'node:crypto';

export interface VoiceConfig {
  apiKey: string;
  voiceId: string;
  modelId: string;
}

/**
 * Voix d'un conteur qui joue son histoire : moins de stabilité et plus de style donnent
 * des intonations qui changent d'une phrase à l'autre (mystère, tension, soulagement).
 */
export const VOICE_SETTINGS = { stability: 0.38, similarity_boost: 0.8, style: 0.55, use_speaker_boost: true } as const;
const API = 'https://api.elevenlabs.io/v1';
const OUTPUT_FORMAT = 'mp3_44100_128';

/** Lit la configuration dans l'environnement ; null si la clé ou la voix manque. */
export function voiceConfig(env: NodeJS.ProcessEnv = process.env): VoiceConfig | null {
  const apiKey = env.ELEVENLABS_API_KEY?.trim();
  const voiceId = env.ELEVENLABS_VOICE_ID?.trim();
  if (!apiKey || !voiceId) return null;
  return { apiKey, voiceId, modelId: env.ELEVENLABS_MODEL_ID?.trim() || 'eleven_multilingual_v2' };
}

/** Empreinte du texte + voix + modèle + réglages : même empreinte = même fichier son. */
export function voiceHash(config: VoiceConfig, text: string): string {
  const settings = JSON.stringify(VOICE_SETTINGS);
  return createHash('sha256').update(`${config.voiceId}\n${config.modelId}\n${settings}\n${text}`).digest('hex');
}

export type Synthesize = (config: VoiceConfig, text: string) => Promise<Buffer>;

/** Texte → MP3. Lève une erreur claire si ElevenLabs refuse. */
export const synthesize: Synthesize = async (config, text) => {
  const response = await fetch(`${API}/text-to-speech/${encodeURIComponent(config.voiceId)}?output_format=${OUTPUT_FORMAT}`, {
    method: 'POST',
    headers: { 'xi-api-key': config.apiKey, 'content-type': 'application/json', accept: 'audio/mpeg' },
    body: JSON.stringify({ text, model_id: config.modelId, voice_settings: VOICE_SETTINGS }),
  });
  if (!response.ok) {
    const detail = (await response.text().catch(() => '')).slice(0, 200);
    throw new Error(`ElevenLabs a répondu ${response.status} ${detail}`);
  }
  return Buffer.from(await response.arrayBuffer());
};

/** Bruitage → MP3 (pour « pnpm sfx »). */
export async function generateSound(config: VoiceConfig, text: string, seconds: number): Promise<Buffer> {
  const response = await fetch(`${API}/sound-generation?output_format=${OUTPUT_FORMAT}`, {
    method: 'POST',
    headers: { 'xi-api-key': config.apiKey, 'content-type': 'application/json', accept: 'audio/mpeg' },
    body: JSON.stringify({ text, duration_seconds: seconds, prompt_influence: 0.5 }),
  });
  if (!response.ok) {
    const detail = (await response.text().catch(() => '')).slice(0, 200);
    throw new Error(`ElevenLabs a répondu ${response.status} ${detail}`);
  }
  return Buffer.from(await response.arrayBuffer());
}
