// Mise en scène du début de partie : pendant que le narrateur raconte l'histoire du village,
// tous les écrans montrent la vallée paisible (vidéo), puis la nuit tombe et des yeux de loups s'allument.
// Les cartes n'apparaissent qu'une fois l'histoire terminée.
// Les vidéos sont muettes (la voix et les sons viennent du haut-parleur) ; si elles ne se chargent pas,
// l'image fixe du village reste affichée.

import { useEffect, useRef, type ReactNode } from 'react';
import type { PlayerView } from '@lg/shared';
import { backgroundFor } from '../lib/assets';

/** Moment où la nuit remplace le jour (fin de la première phrase, quand les loups hurlent). */
const DUSK_AT_MS = 13_000;

const DAY_VIDEO = '/video/prologue-jour.mp4';
const NIGHT_VIDEO = '/video/prologue-nuit.mp4';

/** L'histoire se joue tant que la découverte des cartes n'est pas ouverte. */
export const inPrologue = (view: PlayerView): boolean => view.phase.name === 'reveal' && view.phase.stage === 'intro';

function Layer({ kind, video, autoStart }: { kind: 'day' | 'night'; video: string; autoStart: boolean }) {
  const ref = useRef<HTMLVideoElement>(null);
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const play = () => void el.play().catch(() => undefined); // lecture refusée : l'image fixe reste
    if (autoStart) {
      play();
      return;
    }
    const timer = setTimeout(play, DUSK_AT_MS);
    return () => clearTimeout(timer);
  }, [autoStart]);
  const poster = backgroundFor(kind === 'day' ? 'dawn' : 'night', null);
  return (
    <video
      ref={ref}
      className={`prologue-layer ${kind}`}
      src={video}
      poster={poster}
      style={{ backgroundImage: `url(${poster})` }}
      muted
      playsInline
      preload="auto"
      aria-hidden="true"
    />
  );
}

/** `children` : petits boutons posés en haut de la scène (ex. le son du narrateur sur le téléphone d'un joueur). */
export function Prologue({ view, caption, children }: { view: PlayerView; caption?: string | null; children?: ReactNode }) {
  if (!inPrologue(view) || view.paused) return null;
  return (
    <div className="prologue" aria-live="polite">
      <Layer kind="day" video={DAY_VIDEO} autoStart />
      <Layer kind="night" video={NIGHT_VIDEO} autoStart={false} />
      {children && <div className="prologue-tools">{children}</div>}
      <p className="prologue-caption" key={caption ?? 'once'}>
        {caption || 'Il était une fois…'}
      </p>
    </div>
  );
}
