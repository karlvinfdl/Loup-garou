// Mini-routeur : quatre adresses seulement (/, /join, /join/CODE, /play/CODE).
// Chaque écran a sa propre adresse : le bouton « retour » du téléphone revient à l'écran d'avant.

import { useSyncExternalStore } from 'react';

const listeners = new Set<() => void>();
window.addEventListener('popstate', () => listeners.forEach((l) => l()));

export function navigate(path: string, replace = false): void {
  if (path === location.pathname) return;
  if (replace) history.replaceState(null, '', path);
  else history.pushState(null, '', path);
  listeners.forEach((l) => l());
}

export type Route = { name: 'home' } | { name: 'join'; code: string | null } | { name: 'play'; code: string };

export function parseRoute(path: string): Route {
  if (/^\/join\/?$/.test(path)) return { name: 'join', code: null };
  const match = /^\/(join|play)\/([A-Za-z]{4})\/?$/.exec(path);
  if (!match) return { name: 'home' };
  return { name: match[1] as 'join' | 'play', code: match[2]!.toUpperCase() };
}

export function useRoute(): Route {
  const path = useSyncExternalStore(
    (l) => {
      listeners.add(l);
      return () => listeners.delete(l);
    },
    () => location.pathname,
  );
  return parseRoute(path);
}
