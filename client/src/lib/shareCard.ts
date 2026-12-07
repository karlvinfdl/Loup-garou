// « Enregistrer ma carte » : une image PNG de sa carte avec son prénom et le résultat.

import { getRole, type PlayerId, type RoleId, type Winner } from '@lg/shared';
import { roleImage } from './assets';

const WIDTH = 1024;
const HEIGHT = 1536;

export function didWin(role: RoleId, winner: Winner, lovers: PlayerId[], me: PlayerId): boolean {
  switch (winner) {
    case 'personne':
      return false;
    case 'amoureux':
      return lovers.includes(me);
    case 'loup-blanc':
      return role === 'loup-blanc';
    case 'loups':
      return role === 'loup';
    case 'village':
      return getRole(role).camp === 'village';
  }
}

function loadImage(src: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error(`Image introuvable : ${src}`));
    img.src = src;
  });
}

async function drawCard(role: RoleId, name: string, playerId: PlayerId, result: string): Promise<Blob> {
  await document.fonts.ready;
  const canvas = document.createElement('canvas');
  canvas.width = WIDTH;
  canvas.height = HEIGHT;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('Canvas indisponible');

  ctx.drawImage(await loadImage(roleImage(role, playerId)), 0, 0, WIDTH, HEIGHT);
  const shade = ctx.createLinearGradient(0, HEIGHT * 0.55, 0, HEIGHT);
  shade.addColorStop(0, 'rgba(8,10,12,0)');
  shade.addColorStop(1, 'rgba(8,10,12,0.95)');
  ctx.fillStyle = shade;
  ctx.fillRect(0, 0, WIDTH, HEIGHT);

  ctx.textAlign = 'center';
  ctx.fillStyle = '#ecd9b0';
  ctx.font = '120px "IM Fell English SC", Georgia, serif';
  ctx.fillText(name, WIDTH / 2, HEIGHT - 250, WIDTH - 80);
  ctx.fillStyle = '#efe6d4';
  ctx.font = '700 56px "Alegreya Sans", system-ui, sans-serif';
  ctx.fillText(result, WIDTH / 2, HEIGHT - 160, WIDTH - 80);
  ctx.strokeStyle = 'rgba(227,133,58,0.6)';
  ctx.lineWidth = 6;
  ctx.strokeRect(24, 24, WIDTH - 48, HEIGHT - 48);

  return new Promise((resolve, reject) =>
    canvas.toBlob((blob) => (blob ? resolve(blob) : reject(new Error('Image impossible'))), 'image/png'),
  );
}

/** Partage l'image (téléphone) ou la télécharge (ordinateur). */
export async function saveMyCard(role: RoleId, name: string, playerId: PlayerId, won: boolean): Promise<void> {
  const result = `${getRole(role).name} · ${won ? 'Victoire' : 'Défaite'}`;
  const blob = await drawCard(role, name, playerId, result);
  const file = new File([blob], `loup-garou-${name}.png`, { type: 'image/png' });
  if (navigator.canShare?.({ files: [file] })) {
    try {
      await navigator.share({ files: [file], title: 'Loup-Garou', text: result });
      return;
    } catch {
      // Partage annulé : on télécharge à la place.
    }
  }
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = file.name;
  link.click();
  setTimeout(() => URL.revokeObjectURL(url), 10_000);
}
