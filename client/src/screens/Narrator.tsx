// Écrans de l'appareil narrateur (tablette ou téléphone posé sur la table).
// Il n'est pas un joueur : il montre le code et le QR, parle, et a les boutons de l'organisateur.
// Il ne voit jamais de secret (sa vue est la même que celle d'un spectateur).

import { useEffect, useState } from 'react';
import QRCode from 'qrcode';
import { ROLE_NAMES, SETTINGS, type NarrationCue, type RoomState } from '@lg/shared';
import { roomClient } from '../lib/room';
import { PHASE_LABELS } from './Game';

type Request = () => Promise<{ ok: boolean; message?: string }>;

function useAction() {
  const [error, setError] = useState<string | null>(null);
  const act = async (request: Request) => {
    setError(null);
    try {
      const ack = await request();
      if (!ack.ok) setError(ack.message ?? 'Erreur');
    } catch {
      setError('Pas de connexion au serveur.');
    }
  };
  return { error, act };
}

function useQrCode(url: string): string | null {
  const [image, setImage] = useState<string | null>(null);
  useEffect(() => {
    let alive = true;
    QRCode.toDataURL(url, { margin: 1, width: 320, color: { dark: '#0d1230', light: '#f6f1e3' } })
      .then((data) => alive && setImage(data))
      .catch(() => alive && setImage(null));
    return () => {
      alive = false;
    };
  }, [url]);
  return image;
}

export function NarratorLobby({ room }: { room: RoomState }) {
  const { view, bots } = room;
  const qr = useQrCode(`${location.origin}/join/${view.code}`);
  const { error, act } = useAction();
  const count = view.players.length;
  const missing = Math.max(0, SETTINGS.minPlayers - count);
  const composition = view.composition;

  return (
    <main className="screen narrator lobby">
      <header className="lobby-head">
        <p className="label">Scannez pour rejoindre</p>
        {qr && <img className="qr" src={qr} alt={`QR code pour rejoindre la partie ${view.code}`} />}
        <p className="big-code">{view.code}</p>
        <p className="hint">ou allez sur {location.host} et tapez ce code</p>
      </header>

      <section>
        <h2>
          Joueurs <span className="muted">({count}/{SETTINGS.maxPlayers})</span>
        </h2>
        {count === 0 && <p className="hint">Personne pour l’instant…</p>}
        <ul className="players">
          {view.players.map((p) => (
            <li key={p.id}>
              <span className="player-name">{p.name}</span>
              {bots.includes(p.id) && <span className="badge robot">robot</span>}
              <button
                className="small danger"
                aria-label={`Retirer ${p.name}`}
                onClick={() => void act(() => roomClient.send('room:kick', { playerId: p.id }))}
              >
                Retirer
              </button>
            </li>
          ))}
        </ul>
      </section>

      {composition && count > 0 && (
        <section className="composition">
          <h2>Composition</h2>
          <p>
            {composition.wolves} loup{composition.wolves > 1 ? 's' : ''}
            {composition.specials.map((r) => ` · ${ROLE_NAMES[r]}`).join('')}
            {composition.villagers > 0 && ` · ${composition.villagers} villageois`}
          </p>
          {composition.warning && <p className="warning">{composition.warning}</p>}
        </section>
      )}

      {error && <p className="error">{error}</p>}

      <div className="stack">
        <div className="row">
          <button onClick={() => void act(() => roomClient.send('room:addBot'))}>+ Robot</button>
          <button disabled={bots.length === 0} onClick={() => void act(() => roomClient.send('room:removeBot'))}>
            − Robot
          </button>
        </div>
        <button className="primary" disabled={missing > 0} onClick={() => void act(() => roomClient.send('game:start'))}>
          {missing > 0 ? `Encore ${missing} joueur${missing > 1 ? 's' : ''}` : 'Lancer la partie'}
        </button>
      </div>
    </main>
  );
}

export function NarratorGame({ room, cue }: { room: RoomState; cue: NarrationCue | null }) {
  const { view } = room;
  const { error, act } = useAction();
  const inDebate = view.phase.name === 'debate' && view.phase.stage === 'open';
  const text = cue?.text ?? view.subtitle;

  return (
    <main className={`screen narrator game ${view.phase.name === 'night' ? 'is-night' : 'is-day'}`}>
      <h1 className="phase">{PHASE_LABELS[view.phase.name]}</h1>
      <p className="subtitle big" aria-live="polite">
        {text ?? ' '}
      </p>

      {view.winner && (
        <p className="winner">{view.winner === 'village' ? 'Le village a gagné !' : 'Les loups ont gagné !'}</p>
      )}

      {inDebate && (
        <div className="row">
          <button onClick={() => void act(() => roomClient.send('game:narrator', { type: 'debate.addTime' }))}>
            + 30 s
          </button>
          <button className="primary" onClick={() => void act(() => roomClient.send('game:narrator', { type: 'debate.skip' }))}>
            Passer au vote
          </button>
        </div>
      )}
      {error && <p className="error">{error}</p>}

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
      <p className="hint center">Écran narrateur complet : étape 3.</p>
    </main>
  );
}
