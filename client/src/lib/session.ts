// La place du joueur, gardée dans le téléphone pour revenir après un rechargement.

import type { Session } from '@lg/shared';

const KEY = 'lg.session';

export function loadSession(): Session | null {
  try {
    const raw = localStorage.getItem(KEY);
    if (!raw) return null;
    const value: unknown = JSON.parse(raw);
    if (
      typeof value === 'object' &&
      value !== null &&
      typeof (value as Session).code === 'string' &&
      ((value as Session).playerId === null || typeof (value as Session).playerId === 'string') &&
      typeof (value as Session).token === 'string'
    ) {
      return value as Session;
    }
  } catch {
    // Stockage illisible : on repart de zéro.
  }
  return null;
}

export function saveSession(session: Session): void {
  localStorage.setItem(KEY, JSON.stringify(session));
}

export function clearSession(): void {
  localStorage.removeItem(KEY);
}

const NAME_KEY = 'lg.name';

/** Le dernier prénom utilisé, pour ne pas le retaper. */
export const lastName = (): string => localStorage.getItem(NAME_KEY) ?? '';
export const rememberName = (name: string): void => localStorage.setItem(NAME_KEY, name.trim());

/**
 * Lien « transférer le son » (/speaker/CODE#jeton) : cet appareil devient le haut-parleur
 * de la partie (il rejoint comme narrateur, sans être joueur), puis on efface le jeton de l'adresse.
 */
function adoptSpeakerLink(): void {
  const match = /^\/speaker\/([A-Za-z]{4})\/?$/.exec(location.pathname);
  const token = location.hash.slice(1);
  if (!match || !token) return;
  const code = match[1]!.toUpperCase();
  saveSession({ code, playerId: null, token });
  try {
    const sound = JSON.parse(localStorage.getItem('lg.sound') ?? '{}') as Record<string, unknown>;
    localStorage.setItem('lg.sound', JSON.stringify({ ...sound, soundHere: true }));
  } catch {
    localStorage.setItem('lg.sound', JSON.stringify({ soundHere: true }));
  }
  history.replaceState(null, '', `/play/${code}`);
}
adoptSpeakerLink();

/**
 * QR code d'une autre partie (/join/CODE) : on oublie la place gardée dans l'ancienne,
 * sinon le téléphone y retournerait au lieu de rejoindre la nouvelle.
 * Même code : on garde la place (le joueur revient simplement dans sa partie).
 */
function forgetOtherGame(): void {
  const match = /^\/join\/([A-Za-z]{4})\/?$/.exec(location.pathname);
  if (!match) return;
  const saved = loadSession();
  if (saved && saved.code.toUpperCase() !== match[1]!.toUpperCase()) clearSession();
}
forgetOtherGame();
