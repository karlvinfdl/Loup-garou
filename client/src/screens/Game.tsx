// Écran de jeu MINIMAL de l'étape 2 (l'écran complet arrive à l'étape 3) :
// sous-titre, phase, ma carte, vivants et morts.

import { ROLE_NAMES, type PhaseName, type RoomState } from '@lg/shared';
import { roomClient } from '../lib/room';

export const PHASE_LABELS: Record<PhaseName, string> = {
  lobby: "Salle d'attente",
  reveal: 'Découverte des cartes',
  night: 'La nuit',
  dawn: "L'aube",
  hunter: 'Le chasseur',
  debate: 'Le débat',
  vote: 'Le vote',
  verdict: 'Le verdict',
  end: 'Fin de la partie',
};

export function Game({ room }: { room: RoomState }) {
  const { view } = room;
  const me = view.me!;
  const text = view.subtitle;

  return (
    <main className={`screen game ${view.phase.name === 'night' ? 'is-night' : 'is-day'}`}>
      <p className="subtitle" aria-live="polite">
        {text ?? ' '}
      </p>
      <h1 className="phase">{PHASE_LABELS[view.phase.name]}</h1>

      <section className="my-card">
        <p className="label">Ta carte</p>
        <p className="role">{me.role ? ROLE_NAMES[me.role] : '—'}</p>
        {!me.alive && <p className="warning">Tu es mort. Reste silencieux.</p>}
        {view.phase.name === 'reveal' && !me.ready && (
          <button className="primary" onClick={() => void roomClient.send('game:action', { type: 'ready' })}>
            J'ai vu ma carte
          </button>
        )}
      </section>

      {view.winner && (
        <p className="winner">{view.winner === 'village' ? 'Le village a gagné !' : 'Les loups ont gagné !'}</p>
      )}

      <section>
        <h2>Le village</h2>
        <ul className="players">
          {view.players.map((p) => (
            <li key={p.id} className={p.alive ? '' : 'dead'}>
              <span className="player-name">{p.name}</span>
              {p.role && <span className="badge">{ROLE_NAMES[p.role]}</span>}
            </li>
          ))}
        </ul>
      </section>
      <p className="hint center">Écran de jeu complet : étape 3.</p>
    </main>
  );
}
