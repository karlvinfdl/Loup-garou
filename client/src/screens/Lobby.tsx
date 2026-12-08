// Salle d'attente sur le téléphone d'un joueur : la liste, le son du narrateur (à distance), et « Quitter ».
// Le code, le QR et les boutons de l'organisateur sont sur l'appareil narrateur.

import { useState } from 'react';
import { SETTINGS, type RoomState } from '@lg/shared';
import { PhoneVoiceToggle } from '../components/SoundPanel';
import { roomClient } from '../lib/room';

export function Lobby({ room }: { room: RoomState }) {
  const { view, bots } = room;
  const me = view.me!;
  const [error, setError] = useState<string | null>(null);

  const leave = async () => {
    setError(null);
    const ack = await roomClient.leave();
    if (!ack.ok) setError(ack.message);
  };

  return (
    <main className="screen lobby">
      <header className="lobby-head">
        <p className="label">Partie</p>
        <p className="big-code">{view.code}</p>
        <p className="hint">Bienvenue {me.name} ! Le narrateur lancera la partie.</p>
      </header>

      <section>
        <h2>
          Joueurs <span className="muted">({view.players.length}/{SETTINGS.maxPlayers})</span>
        </h2>
        <ul className="players">
          {view.players.map((p) => (
            <li key={p.id}>
              <span className="player-name">
                {p.name}
                {p.id === me.id && <span className="muted"> (toi)</span>}
              </span>
              {bots.includes(p.id) && <span className="badge robot">robot</span>}
            </li>
          ))}
        </ul>
      </section>

      <PhoneVoiceToggle />

      {error && <p className="error">{error}</p>}
      <div className="stack">
        <button className="link" onClick={() => void leave()}>
          Quitter la partie
        </button>
      </div>
    </main>
  );
}
