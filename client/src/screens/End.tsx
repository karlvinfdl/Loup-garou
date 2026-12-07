// Fin de partie : toutes les cartes retournées, les cartes secrètes, les moments forts.

import { useState } from 'react';
import type { PlayerView } from '@lg/shared';
import { RoleCard } from '../components/RoleCard';
import { DEATH_LABELS, WINNER_TEXT } from '../lib/labels';
import { didWin, saveMyCard } from '../lib/shareCard';

export function EndRecap({ view, narrator }: { view: PlayerView; narrator?: React.ReactNode }) {
  const recap = view.recap;
  const me = view.me;
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  if (!recap || !view.winner) return null;
  const winner = view.winner;
  const mine = me ? recap.players.find((p) => p.id === me.id) : undefined;

  const save = async () => {
    if (!mine || !me) return;
    setSaving(true);
    setError(null);
    try {
      await saveMyCard(mine.role, mine.name, mine.id, didWin(mine.role, winner, recap.lovers, mine.id));
    } catch {
      setError('Impossible de créer l’image.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <section className="end">
      <h1 className="winner">{WINNER_TEXT[winner]}</h1>
      {mine && (
        <p className="center result">
          {didWin(mine.role, winner, recap.lovers, mine.id) ? 'Tu as gagné !' : 'Tu as perdu.'}
        </p>
      )}
      {mine && (
        <button className="primary" disabled={saving} onClick={() => void save()}>
          Enregistrer ma carte
        </button>
      )}
      {error && <p className="error">{error}</p>}
      {narrator}

      <ul className="card-grid">
        {recap.players.map((p) => (
          <li key={p.id} className={p.alive ? '' : 'dead'}>
            <RoleCard role={p.role} name={p.name} playerId={p.id} small />
            <p className="muted">
              {recap.lovers.includes(p.id) && '♥ '}
              {p.death ? `${DEATH_LABELS[p.death.cause]}${p.death.night > 0 ? ` (nuit ${p.death.night})` : ''}` : 'survivant'}
            </p>
          </li>
        ))}
      </ul>

      {recap.cards.length > 0 && (
        <>
          <h2>Les cartes secrètes</h2>
          <ul className="recap-list">
            {recap.cards.map((line, i) => (
              <li key={i}>{line}</li>
            ))}
          </ul>
        </>
      )}
      {recap.highlights.length > 0 && (
        <>
          <h2>Moments forts</h2>
          <ul className="recap-list">
            {recap.highlights.map((line, i) => (
              <li key={i}>{line}</li>
            ))}
          </ul>
        </>
      )}
    </section>
  );
}
