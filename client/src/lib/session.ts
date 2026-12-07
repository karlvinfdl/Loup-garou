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
      typeof (value as Session).playerId === 'string' &&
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
