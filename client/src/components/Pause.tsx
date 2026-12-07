// Pause de la partie : bandeau sur tous les appareils, bouton Pause / Reprendre pour le narrateur.

import { useEffect } from 'react';
import type { PlayerView } from '@lg/shared';
import { speaker } from '../audio/speaker';
import { roomClient } from '../lib/room';
import { useAction } from '../lib/useAction';

export function PauseBanner({ view }: { view: PlayerView }) {
  if (!view.paused) return null;
  return (
    <p className="banner info pause-banner" role="status">
      {view.paused.reason === 'disconnect'
        ? 'Partie en pause : l’appareil du narrateur s’est déconnecté. Elle reprendra dès qu’il revient.'
        : 'Partie en pause.'}
    </p>
  );
}

/** Bouton du narrateur ; fige aussi le son de cet appareil pendant la pause. */
export function PauseButton({ view }: { view: PlayerView }) {
  const { error, busy, act } = useAction();
  const paused = view.paused !== null;
  useEffect(() => {
    speaker.setPaused(paused);
  }, [paused]);
  if (view.phase.name === 'lobby' || view.phase.name === 'end') return null;
  return (
    <>
      <button
        className={paused ? 'primary pause-toggle' : 'pause-toggle'}
        disabled={busy}
        onClick={() => void act(() => roomClient.send('game:narrator', { type: paused ? 'resume' : 'pause' }))}
      >
        {paused ? '▶ Reprendre la partie' : '⏸ Pause'}
      </button>
      {error && <p className="error">{error}</p>}
    </>
  );
}
