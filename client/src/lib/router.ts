// Mini-routeur : trois adresses seulement (/, /join/CODE, /play/CODE).

import { useSyncExternalStore } from 'react';

const listeners = new Set<() => void>();
window.addEventListener('popstate', () => listeners.forEach((l) => l()));

export function navigate(path: string, replace = false): void {
  if (path === location.pathname) return;
  if (replace) history.replaceState(null, '', path);
  else history.pushState(null, '', path);
  listeners.forEach((l) => l());
}

export type Route = { name: 'home' } | { name: 'join'; code: string } | { name: 'play'; code: string };

export function parseRoute(path: string): Route {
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
