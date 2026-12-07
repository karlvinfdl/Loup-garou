// Génère les répliques fixes du narrateur en MP3 (voix ElevenLabs) dans client/public/audio/.
// Lancer : pnpm narration   (lit server/.env)
// Ne régénère jamais une réplique dont le texte, la voix et le modèle n'ont pas changé (manifest.json).

import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { NARRATION_LIST } from '@lg/shared';
import { synthesize, voiceConfig, voiceHash } from '../src/audio/elevenlabs';

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '../..');
const OUT = join(ROOT, 'client/public/audio');
const MANIFEST = join(OUT, 'manifest.json');

const config = voiceConfig();
if (!config) {
  console.error('Il manque ELEVENLABS_API_KEY ou ELEVENLABS_VOICE_ID dans server/.env.');
  process.exit(1);
}
mkdirSync(OUT, { recursive: true });
const manifest: Record<string, string> = existsSync(MANIFEST) ? JSON.parse(readFileSync(MANIFEST, 'utf8')) : {};

let made = 0;
let kept = 0;
for (const { id, text } of NARRATION_LIST) {
  const hash = voiceHash(config, text);
  const file = join(OUT, `${id}.mp3`);
  if (manifest[id] === hash && existsSync(file)) {
    kept++;
    continue;
  }
  process.stdout.write(`${id}… `);
  writeFileSync(file, await synthesize(config, text));
  manifest[id] = hash;
  writeFileSync(MANIFEST, `${JSON.stringify(manifest, null, 2)}\n`); // après chaque fichier : rien de perdu en cas d'arrêt
  made++;
  console.log('ok');
}
console.log(`${made} réplique(s) générée(s), ${kept} déjà à jour.`);
