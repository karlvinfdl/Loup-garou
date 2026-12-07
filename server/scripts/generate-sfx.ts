// Crée les bruitages et ambiances manquants avec ElevenLabs (client/public/sfx/{id}.mp3).
// Lancer : pnpm sfx            → tous les sons absents
//          pnpm sfx howl bell  → seulement ceux-là (s'ils sont absents)
// Un son déjà présent (fourni par toi dans assets-source/sons, ou déjà généré) n'est jamais refait.

import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import type { SfxId } from '@lg/shared';
import { generateSound, voiceConfig } from '../src/audio/elevenlabs';

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '../..');
const OUT = join(ROOT, 'client/public/sfx');
const MANIFEST = join(OUT, 'manifest.json');

/** Description (en anglais : le modèle la comprend mieux) et durée de chaque son. */
const SOUNDS: Record<SfxId, { prompt: string; seconds: number }> = {
  amb_night: { prompt: 'Seamless loop, quiet medieval village at night, crickets, distant owl, soft wind in trees, no music', seconds: 22 },
  amb_day: { prompt: 'Seamless loop, calm medieval village square by day, birds chirping, distant murmurs, light breeze, no music', seconds: 22 },
  snore: { prompt: 'A man snoring softly twice, cozy, close', seconds: 3 },
  howl: { prompt: 'A lone wolf howling under the full moon, distant echo in a forest', seconds: 4 },
  growl: { prompt: 'Low menacing wolf growl, close, deep', seconds: 2.5 },
  seer: { prompt: 'Mystical crystal ball shimmer, magical chime, ethereal', seconds: 2.5 },
  witch: { prompt: 'Bubbling cauldron with a magical potion, small bubbles, eerie', seconds: 3 },
  rooster: { prompt: 'A rooster crowing at dawn in a village, single crow', seconds: 3 },
  bell: { prompt: 'A single deep church bell toll, mournful, reverberating', seconds: 3 },
  reload: { prompt: 'An old hunting rifle being cocked and loaded, metallic clicks', seconds: 2 },
  gunshot: { prompt: 'A single old hunting rifle gunshot outdoors with echo', seconds: 2 },
  drumroll: { prompt: 'Dramatic snare drum roll ending with a single bass drum hit', seconds: 3 },
  card: { prompt: 'A playing card being dealt and flipped on a wooden table, with a tiny magical sparkle', seconds: 1.5 },
  village_win: { prompt: 'Short triumphant medieval fanfare with trumpets and village cheering', seconds: 5 },
  wolves_win: { prompt: 'Ominous dark orchestral hit followed by a pack of wolves howling', seconds: 5 },
};

const config = voiceConfig();
if (!config) {
  console.error('Il manque ELEVENLABS_API_KEY dans server/.env.');
  process.exit(1);
}
mkdirSync(OUT, { recursive: true });
const manifest: Record<string, string> = existsSync(MANIFEST) ? JSON.parse(readFileSync(MANIFEST, 'utf8')) : {};

const wanted = process.argv.slice(2);
const ids = (Object.keys(SOUNDS) as SfxId[]).filter((id) => wanted.length === 0 || wanted.includes(id));
let made = 0;
for (const id of ids) {
  const file = join(OUT, `${id}.mp3`);
  if (existsSync(file)) continue;
  const { prompt, seconds } = SOUNDS[id];
  process.stdout.write(`${id}… `);
  writeFileSync(file, await generateSound(config, prompt, seconds));
  manifest[id] = prompt;
  writeFileSync(MANIFEST, `${JSON.stringify(manifest, null, 2)}\n`);
  made++;
  console.log('ok');
}
console.log(`${made} son(s) créé(s). Les autres existaient déjà.`);
