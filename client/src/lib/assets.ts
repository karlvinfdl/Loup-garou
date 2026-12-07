// Chemins des images (générées par « pnpm images » dans client/public/).

import type { CardId, PhaseName, PlayerId, RoleId, Winner } from '@lg/shared';
import { VILLAGER_VARIANTS } from '../generated-images';

export const CARD_BACK = '/cards/dos.webp';
export const LOGO = '/logo.png';

/** Petit nombre stable tiré de l'identifiant : chaque villageois garde la même image. */
function hash(text: string): number {
  let h = 0;
  for (const ch of text) h = (h * 31 + ch.charCodeAt(0)) >>> 0;
  return h;
}

export function roleImage(role: RoleId, playerId?: PlayerId): string {
  if (role === 'villageois' && playerId && VILLAGER_VARIANTS.length > 0) {
    const choices = [1, ...VILLAGER_VARIANTS];
    const n = choices[hash(playerId) % choices.length]!;
    return n === 1 ? '/cards/villageois.webp' : `/cards/villageois-${n}.webp`;
  }
  return `/cards/${role}.webp`;
}

export const itemImage = (id: CardId): string => `/items/${id}.webp`;

export function backgroundFor(phase: PhaseName, winner: Winner | null): string {
  if (phase === 'end') {
    return winner === 'loups' || winner === 'loup-blanc' ? '/bg/victoire-loups.webp' : '/bg/victoire-village.webp';
  }
  if (phase === 'lobby') return '/bg/groupe.webp';
  if (phase === 'night' || phase === 'reveal') return '/bg/nuit.webp';
  return '/bg/jour.webp';
}
