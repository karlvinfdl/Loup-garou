import { useEffect } from 'react';
import { useRoom } from './lib/room';
import { navigate, useRoute } from './lib/router';
import { Game } from './screens/Game';
import { NarratorGame, NarratorLobby } from './screens/Narrator';
import { Home, Join } from './screens/Home';
import { Lobby } from './screens/Lobby';

const CLOSED_MESSAGES = {
  kicked: 'Le narrateur t’a retiré de la partie.',
  expired: 'Cette partie est terminée et a été fermée.',
  left: 'Tu as quitté la partie.',
} as const;

export function App() {
  const state = useRoom();
  const route = useRoute();
  const sessionCode = state.session?.code ?? null;

  // Une place gardée dans le téléphone → on y retourne ; sinon, pas d'écran de jeu.
  useEffect(() => {
    if (state.resuming) return;
    if (sessionCode && route.name !== 'play') navigate(`/play/${sessionCode}`, true);
    if (!sessionCode && route.name === 'play') navigate(`/join/${route.code}`, true);
  }, [state.resuming, sessionCode, route]);

  const banner = !state.connected && <p className="banner">Connexion au serveur…</p>;

  if (state.resuming) {
    return (
      <>
        {banner}
        <main className="screen center">
          <p className="hint">Retour dans la partie…</p>
        </main>
      </>
    );
  }

  if (route.name === 'play' && state.room) {
    const { room } = state;
    const inLobby = room.view.phase.name === 'lobby';
    let screen;
    if (room.isNarrator) screen = inLobby ? <NarratorLobby room={room} /> : <NarratorGame room={room} cue={state.cue} />;
    else screen = inLobby ? <Lobby room={room} /> : <Game room={room} />;
    return (
      <>
        {banner}
        {screen}
      </>
    );
  }

  return (
    <>
      {banner}
      {state.closed && <p className="banner info">{CLOSED_MESSAGES[state.closed]}</p>}
      {route.name === 'join' ? <Join code={route.code} /> : <Home />}
    </>
  );
}
