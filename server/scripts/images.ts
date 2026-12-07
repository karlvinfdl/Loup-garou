// Convertit les images de assets-source/ en WebP optimisés dans client/public/.
// Lancer : pnpm images   (depuis la racine)
// Les images manquantes sont remplacées par des illustrations provisoires, sans texte.

import { existsSync, mkdirSync, readdirSync, writeFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import sharp, { type Sharp } from 'sharp';

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '../..');
const SRC = join(ROOT, 'assets-source');
const OUT = join(ROOT, 'client/public');
const QUALITY = 82;

const ROLES = [
  'loup', 'loup-blanc', 'voyante', 'sorciere', 'chasseur', 'villageois', 'petite-fille',
  'cupidon', 'chaperon-rouge', 'salvateur', 'idiot', 'ancien', 'corbeau',
] as const;
const ITEMS = [
  'fusil', 'protection', 'chouette', 'double', 'baillon', 'lettre', 'piege', 'amulette', 'somnambule', 'deguisement',
] as const;
/** Images avec une fausse signature dans le coin en bas à droite : on recadre un peu. */
const SIGNED = new Set(['fusil', 'baillon', 'chouette']);
const WOLF_CAMP = new Set(['loup', 'loup-blanc']);

const CARD = { width: 1024, height: 1536 };
const ITEM = 1024;
const BG = { width: 1080, height: 1920 };

const src = (...parts: string[]) => {
  const path = join(SRC, ...parts);
  return existsSync(path) ? path : null;
};
const out = (...parts: string[]) => {
  const path = join(OUT, ...parts);
  mkdirSync(dirname(path), { recursive: true });
  return path;
};
const webp = (img: Sharp, path: string) => img.webp({ quality: QUALITY }).toFile(path);

// ---------- Illustrations provisoires (aucun texte) ----------

const SYMBOLS: Record<string, string> = {
  // croissant de lune
  loup: '<path d="M560 420a230 230 0 1 0 0 400a180 180 0 1 1 0-400z" fill="#c63a2e"/>',
  // œil
  voyante:
    '<path d="M300 620q212-210 424 0q-212 210-424 0z" fill="none" stroke="#e3c79a" stroke-width="22"/><circle cx="512" cy="620" r="70" fill="#e3c79a"/>',
  // fiole
  sorciere:
    '<path d="M462 420h100v120l110 190a60 60 0 0 1-52 90h-216a60 60 0 0 1-52-90l110-190z" fill="none" stroke="#8fb08a" stroke-width="22"/><path d="M380 700h264l26 40a40 40 0 0 1-34 60h-248a40 40 0 0 1-34-60z" fill="#8fb08a"/>',
  // viseur
  chasseur:
    '<circle cx="512" cy="620" r="170" fill="none" stroke="#e3c79a" stroke-width="20"/><path d="M512 400v440M292 620h440" stroke="#e3c79a" stroke-width="16"/>',
  // maison
  villageois: '<path d="M322 640l190-170l190 170v200h-380z" fill="#e3c79a"/><rect x="472" y="730" width="80" height="110" fill="#161d23"/>',
  // motif du dos : lune dans un cercle d'or
  dos:
    '<circle cx="512" cy="768" r="300" fill="none" stroke="#e3c79a" stroke-width="10"/><circle cx="512" cy="768" r="260" fill="none" stroke="#e3c79a" stroke-width="3"/><path d="M560 600a170 170 0 1 0 0 336a135 135 0 1 1 0-336z" fill="#e3c79a"/>',
  // bouclier
  protection: '<path d="M512 250l230 80v190q0 200-230 300q-230-100-230-300v-190z" fill="none" stroke="#9fb8c4" stroke-width="26"/>',
  // mâchoires de piège
  piege:
    '<path d="M260 560h504" stroke="#b8ad98" stroke-width="20"/><path d="M280 560l40-120l40 120l40-120l40 120l40-120l40 120l40-120l40 120l40-120l40 120l40-120l40 120" fill="none" stroke="#b8ad98" stroke-width="14"/><circle cx="512" cy="620" r="40" fill="#c63a2e"/>',
  // lune et étoiles (somnambule)
  somnambule:
    '<path d="M560 320a200 200 0 1 0 0 360a160 160 0 1 1 0-360z" fill="#c4ccd6"/><circle cx="700" cy="330" r="12" fill="#c4ccd6"/><circle cx="760" cy="430" r="8" fill="#c4ccd6"/><circle cx="660" cy="250" r="6" fill="#c4ccd6"/>',
};

function placeholderSvg(name: string, width: number, height: number): Buffer {
  const wolf = WOLF_CAMP.has(name);
  const top = wolf ? '#4a1812' : '#2c3944';
  const symbol = SYMBOLS[name] ?? SYMBOLS.dos!;
  // Les symboles sont dessinés pour 1024 × 1536 (cartes) ; on les recentre pour les carrés.
  const shift = height === width ? -100 : 0;
  return Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}" viewBox="0 0 ${width} ${height}">
  <defs>
    <radialGradient id="g" cx="50%" cy="40%" r="70%">
      <stop offset="0" stop-color="${top}"/><stop offset="1" stop-color="#0b0e11"/>
    </radialGradient>
    <linearGradient id="b" x1="0" y1="0" x2="0" y2="1">
      <stop offset="0.6" stop-color="#0b0e11" stop-opacity="0"/><stop offset="1" stop-color="#0b0e11" stop-opacity="0.95"/>
    </linearGradient>
    <radialGradient id="f" cx="50%" cy="100%" r="60%">
      <stop offset="0" stop-color="#e3853a" stop-opacity="0.22"/><stop offset="1" stop-color="#e3853a" stop-opacity="0"/>
    </radialGradient>
    <filter id="n"><feTurbulence type="fractalNoise" baseFrequency="0.9" numOctaves="3" stitchTiles="stitch"/><feColorMatrix values="0 0 0 0 0.5  0 0 0 0 0.45  0 0 0 0 0.4  0 0 0 0.18 0"/></filter>
  </defs>
  <rect width="100%" height="100%" fill="url(#g)"/>
  <rect width="100%" height="100%" fill="url(#f)"/>
  <g transform="translate(${(width - 1024) / 2} ${shift})" opacity="0.9">${symbol}</g>
  <rect width="100%" height="100%" fill="url(#b)"/>
  <rect width="100%" height="100%" filter="url(#n)"/>
  <rect x="18" y="18" width="${width - 36}" height="${height - 36}" rx="14" fill="none" stroke="#e3c79a" stroke-opacity="0.25" stroke-width="3"/>
</svg>`);
}

// ---------- Traitements ----------

async function cards(): Promise<string[]> {
  const missing: string[] = [];
  for (const name of [...ROLES, 'dos']) {
    const file = src('cards', `${name}.png`) ?? src('cards', `${name}.jpg`);
    const target = out('cards', `${name}.webp`);
    if (file) await webp(sharp(file).resize(CARD.width, CARD.height, { fit: 'cover' }), target);
    else {
      missing.push(`cards/${name}`);
      await webp(sharp(placeholderSvg(name, CARD.width, CARD.height)), target);
    }
  }
  // Variantes de villageois : villageois-2.png, villageois-3.png…
  const variants = existsSync(join(SRC, 'cards'))
    ? readdirSync(join(SRC, 'cards')).filter((f) => /^villageois-\d+\.(png|jpg)$/.test(f))
    : [];
  for (const f of variants) {
    await webp(
      sharp(join(SRC, 'cards', f)).resize(CARD.width, CARD.height, { fit: 'cover' }),
      out('cards', f.replace(/\.(png|jpg)$/, '.webp')),
    );
  }
  const numbers = variants.map((f) => Number(/-(\d+)\./.exec(f)![1])).sort((a, b) => a - b);
  writeFileSync(
    join(ROOT, 'client/src/generated-images.ts'),
    `// Généré par « pnpm images ». Ne pas modifier à la main.\nexport const VILLAGER_VARIANTS: ReadonlyArray<number> = ${JSON.stringify(numbers)};\n`,
  );
  return missing;
}

async function items(): Promise<string[]> {
  const missing: string[] = [];
  for (const name of ITEMS) {
    const file = src('items', `${name}.png`) ?? src('items', `${name}.jpg`);
    const target = out('items', `${name}.webp`);
    if (!file) {
      missing.push(`items/${name}`);
      await webp(sharp(placeholderSvg(name, ITEM, ITEM)), target);
      continue;
    }
    let img = sharp(file);
    if (SIGNED.has(name)) {
      const { width = ITEM, height = ITEM } = await img.metadata();
      const side = Math.round(Math.min(width, height) * 0.935); // retire ~6 % à droite et en bas
      img = sharp(await img.extract({ left: 0, top: 0, width: side, height: side }).toBuffer());
    }
    await webp(img.resize(ITEM, ITEM, { fit: 'cover' }), target);
  }
  return missing;
}

async function backgrounds(): Promise<string[]> {
  const missing: string[] = [];
  const wide = src('bg', 'groupe-large.png');
  if (wide) await webp(sharp(wide).resize({ width: 1920, withoutEnlargement: true }), out('bg', 'groupe-large.webp'));

  // Groupe vertical : fourni, sinon le centre de groupe-large.
  const tall = src('bg', 'groupe.png');
  const groupe = tall
    ? sharp(tall).resize(BG.width, BG.height, { fit: 'cover' })
    : wide
      ? sharp(wide).resize(BG.width, BG.height, { fit: 'cover', position: 'centre' })
      : null;
  if (!tall) missing.push('bg/groupe (vertical)');
  if (groupe) await webp(groupe, out('bg', 'groupe.webp'));

  // Fonds : fournis, sinon un cadrage net de l'illustration de groupe, à peine retouché
  // (la nuit côté loup et plus froide, le jour autour du feu, la victoire du village côté chasseur).
  const crops: Record<string, { position: string; brightness: number; saturation: number }> = {
    accueil: { position: 'centre', brightness: 1, saturation: 1 },
    nuit: { position: 'left', brightness: 0.75, saturation: 0.7 },
    jour: { position: 'centre', brightness: 1.05, saturation: 1.1 },
    'victoire-village': { position: 'right', brightness: 1, saturation: 1 },
    'victoire-loups': { position: 'left', brightness: 0.8, saturation: 1 },
  };
  for (const [name, crop] of Object.entries(crops)) {
    const file = src('bg', `${name}.png`) ?? src('bg', `${name}.jpg`);
    const target = out('bg', `${name}.webp`);
    if (file) {
      await webp(sharp(file).resize(BG.width, BG.height, { fit: 'cover' }), target);
      continue;
    }
    missing.push(`bg/${name}`);
    if (!wide) continue;
    await webp(
      sharp(wide)
        .resize(BG.width, BG.height, { fit: 'cover', position: crop.position })
        .modulate({ brightness: crop.brightness, saturation: crop.saturation }),
      target,
    );
  }
  return missing;
}

/** Détoure le fond noir du logo : on « remplit » depuis les bords tout ce qui est presque noir. */
async function logo(): Promise<string[]> {
  const file = src('logo.png');
  if (!file) return ['logo'];
  const { data, info } = await sharp(file).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
  const { width, height } = info;
  // Le fond n'est pas d'un noir pur (grain jusqu'à ~65) : on décide sur une version floutée.
  const soft = await sharp(file).greyscale().blur(4).extractChannel(0).raw().toBuffer();
  const dark = (i: number) => soft[i]! < 40;
  const seen = new Uint8Array(width * height);
  const stack: number[] = [];
  for (let x = 0; x < width; x++) stack.push(x, (height - 1) * width + x);
  for (let y = 0; y < height; y++) stack.push(y * width, y * width + width - 1);
  while (stack.length > 0) {
    const i = stack.pop()!;
    if (seen[i] || !dark(i)) continue;
    seen[i] = 1;
    const x = i % width;
    if (x > 0) stack.push(i - 1);
    if (x < width - 1) stack.push(i + 1);
    if (i >= width) stack.push(i - width);
    if (i < width * (height - 1)) stack.push(i + width);
  }
  // Dans la zone de fond, l'opacité suit la luminosité : le noir disparaît, les ombres de l'or
  // deviennent translucides au lieu d'être découpées (couleur « dé-prémultipliée » pour rester juste).
  const LOW = 40;
  const HIGH = 110;
  for (let i = 0; i < width * height; i++) {
    if (!seen[i]) continue;
    const lum = Math.max(data[i * 4]!, data[i * 4 + 1]!, data[i * 4 + 2]!);
    const a = Math.max(0, Math.min(1, (Math.max(soft[i]!, lum * 0.8) - LOW) / (HIGH - LOW)));
    for (let c = 0; c < 3; c++) data[i * 4 + c] = a > 0 ? Math.min(255, Math.round(data[i * 4 + c]! / Math.max(a, 0.35))) : 0;
    data[i * 4 + 3] = Math.round(a * 255);
  }
  const cut = sharp(data, { raw: { width, height, channels: 4 } }).trim();
  const transparent = await cut.png().toBuffer();
  await sharp(transparent).resize(512, 512, { fit: 'contain', background: { r: 0, g: 0, b: 0, alpha: 0 } }).png().toFile(out('logo.png'));

  // Icônes : le logo sur fond charbon (lisible sur tous les écrans d'accueil), avec une marge de sécurité.
  for (const size of [192, 512]) {
    const inner = Math.round(size * 0.78);
    const icon = await sharp(transparent).resize(inner, inner, { fit: 'contain', background: { r: 0, g: 0, b: 0, alpha: 0 } }).toBuffer();
    await sharp({ create: { width: size, height: size, channels: 4, background: '#0d1115' } })
      .composite([{ input: icon, gravity: 'centre' }])
      .png()
      .toFile(out(`icon-${size}.png`));
  }
  const fav = await sharp(transparent).resize(64, 64, { fit: 'contain', background: { r: 0, g: 0, b: 0, alpha: 0 } }).png().toBuffer();
  writeFileSync(out('favicon.png'), fav);
  return [];
}

const missing = [...(await cards()), ...(await items()), ...(await backgrounds()), ...(await logo())];
console.log('Images converties dans client/public/.');
if (missing.length > 0) console.log(`Provisoires (à fournir dans assets-source/) : ${missing.join(', ')}`);
