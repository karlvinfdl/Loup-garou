// Mise en scène du début de partie : pendant que le narrateur raconte l'histoire du village,
// tous les écrans montrent la vallée paisible qui glisse lentement vers la nuit.
// Les cartes n'apparaissent qu'une fois l'histoire terminée.

import type { PlayerView } from '@lg/shared';
import { backgroundFor } from '../lib/assets';

/** L'histoire se joue tant que la découverte des cartes n'est pas ouverte. */
export const inPrologue = (view: PlayerView): boolean => view.phase.name === 'reveal' && view.phase.stage === 'intro';

export function Prologue({ view, caption }: { view: PlayerView; caption?: string | null }) {
  if (!inPrologue(view) || view.paused) return null;
  return (
    <div className="prologue" aria-live="polite">
      <div className="prologue-layer day" style={{ backgroundImage: `url(${backgroundFor('dawn', null)})` }} />
      <div className="prologue-layer night" style={{ backgroundImage: `url(${backgroundFor('night', null)})` }} />
      <p className="prologue-caption" key={caption ?? 'once'}>
        {caption || 'Il était une fois…'}
      </p>
    </div>
  );
}
