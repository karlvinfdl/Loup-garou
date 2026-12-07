// Minuteur commun : tout le monde voit le même temps (corrigé avec l'heure du serveur).

import type { PlayerView } from '@lg/shared';
import { formatTime, useRemaining } from '../lib/clock';

const WARNING_MS = 30_000;

export function Timer({ view }: { view: PlayerView }) {
  // Minuteur figé : pause de la partie, ou débat interrompu par un coup de fusil.
  const paused = view.paused ? view.paused.remaining : view.debatePause;
  const remaining = useRemaining(view, paused === null ? view.phase.deadline : null);
  const ms = paused ?? remaining;
  if (ms === null || (view.phase.stage !== 'open' && paused === null)) return null;
  return (
    <p className={`timer ${ms <= WARNING_MS ? 'urgent' : ''} ${paused !== null ? 'paused' : ''}`} aria-live="off">
      {formatTime(ms)}
      {paused !== null && <span className="muted"> (pause)</span>}
    </p>
  );
}
