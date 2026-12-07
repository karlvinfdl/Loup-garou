// Minuteurs : on corrige l'heure du téléphone avec celle du serveur.

import { useEffect, useState } from 'react';
import type { PlayerView } from '@lg/shared';

const TICK_MS = 250;

/** Millisecondes restantes avant `deadline` (heure serveur), mises à jour 4 fois par seconde. */
export function useRemaining(view: PlayerView, deadline: number | null): number | null {
  const [offset, setOffset] = useState(0);
  const [, setTick] = useState(0);
  useEffect(() => setOffset(view.serverNow - Date.now()), [view.serverNow]);
  useEffect(() => {
    if (deadline === null) return;
    const id = setInterval(() => setTick((t) => t + 1), TICK_MS);
    return () => clearInterval(id);
  }, [deadline]);
  if (deadline === null) return null;
  return Math.max(0, deadline - (Date.now() + offset));
}

export function formatTime(ms: number): string {
  const total = Math.ceil(ms / 1000);
  return `${Math.floor(total / 60)}:${String(total % 60).padStart(2, '0')}`;
}
