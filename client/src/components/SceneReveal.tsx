// Tableau plein écran quand la nuit tombe, quand le jour se lève et à la fin :
// l'illustration apparaît en clair quelques secondes, puis l'interface revient.
// La nuit, des paupières se ferment sur l'image ; au matin, elles s'ouvrent (avec un clignement).

import { useEffect, useRef, useState } from 'react';
import type { PhaseName, Winner } from '@lg/shared';
import { backgroundFor } from '../lib/assets';
import { WINNER_TEXT } from '../lib/labels';

const SHOW_MS = 5000;

type Scene = { key: string; image: string; caption: string; night: boolean };

function sceneFor(phase: PhaseName, winner: Winner | null): Scene | null {
  if (phase === 'night') return { key: 'night', image: backgroundFor('night', null), caption: 'La nuit tombe', night: true };
  if (phase === 'dawn') return { key: 'dawn', image: backgroundFor('dawn', null), caption: 'Le jour se lève', night: false };
  if (phase === 'end' && winner) {
    return { key: 'end', image: backgroundFor('end', winner), caption: WINNER_TEXT[winner], night: false };
  }
  return null;
}

export function SceneReveal({ phase, winner }: { phase: PhaseName; winner: Winner | null }) {
  const [shown, setShown] = useState<Scene | null>(null);
  const last = useRef<string | null>(null);
  const scene = sceneFor(phase, winner);
  const key = scene?.key ?? phase;

  useEffect(() => {
    // Pas de tableau au premier affichage (rechargement en pleine nuit) : seulement au changement.
    const previous = last.current;
    last.current = key;
    if (previous === null || previous === key || !scene) return;
    setShown(scene);
    const timer = setTimeout(() => setShown(null), SHOW_MS);
    return () => clearTimeout(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key]);

  if (!shown) return null;
  return (
    <div
      className={`scene-reveal scene-${shown.key} ${shown.night ? 'is-night' : 'is-day'}`}
      style={{ backgroundImage: `url(${shown.image})` }}
      onClick={() => setShown(null)}
      role="presentation"
    >
      {shown.key !== 'end' && (
        <>
          <span className="lid top" aria-hidden="true" />
          <span className="lid bottom" aria-hidden="true" />
        </>
      )}
      <p className="scene-caption">{shown.caption}</p>
    </div>
  );
}
