// Bandeau de l'événement surprise en cours (orage, fête, éclipse…), sur tous les écrans.

import type { GameEventId, PlayerView } from '@lg/shared';

const EVENTS: Readonly<Record<GameEventId, { icon: string; title: string; text: string }>> = {
  eclipse: { icon: '🌑', title: 'Éclipse', text: 'La voyante ne voit rien cette nuit.' },
  orage: { icon: '⛈️', title: 'Orage', text: 'Le débat est deux fois plus court.' },
  fete: { icon: '🎉', title: 'Fête au village', text: 'Une minute de débat en plus.' },
  brouillard: { icon: '🌫️', title: 'Brouillard', text: 'Vote secret : personne ne verra le nombre de voix.' },
  rumeur: { icon: '🗣️', title: 'Rumeur', text: 'Le narrateur a dit combien de loups restent.' },
};

export function EventBanner({ view }: { view: PlayerView }) {
  if (!view.event || view.phase.name === 'end') return null;
  const e = EVENTS[view.event];
  return (
    <p className="event-banner" role="status">
      <span className="event-icon" aria-hidden="true">
        {e.icon}
      </span>
      <strong>{e.title}</strong> · {e.text}
    </p>
  );
}
