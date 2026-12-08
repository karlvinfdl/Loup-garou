import { useEffect, useState } from 'react';
import type { CloseReason } from '@lg/shared';
import { roomClient, useRoom, type ClientState } from './lib/room';
import { navigate, useRoute } from './lib/router';
import { Game } from './screens/Game';
import { NarratorGame, NarratorLobby } from './screens/Narrator';
import { Home, Join } from './screens/Home';
import { Lobby } from './screens/Lobby';

const CLOSED_MESSAGES: Record<CloseReason, string> = {
  kicked: 'Le narrateur t’a retiré de la partie.',
  expired: 'Cette partie est terminée et a été fermée.',
  left: 'Tu as quitté la partie.',
  closed: 'La partie a été fermée par le narrateur.',
};

export function App() {
  const state = useRoom();
  const route = useRoute();
  const sessionCode = state.session?.code ?? null;

  useEffect(() => {
    if (state.resuming) return;
    // Le QR code de sa propre partie : on y retourne directement.
    if (sessionCode && route.name === 'join' && route.code === sessionCode) navigate(`/play/${sessionCode}`, true);
    // Plus de place dans cette partie (quittée, fermée, retiré) : retour à l'accueil, ou au formulaire du lien.
    if (!sessionCode && route.name === 'play') navigate(state.closed ? '/' : `/join/${route.code}`, true);
  }, [state.resuming, state.closed, sessionCode, route]);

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

  // Encore une place dans une partie, mais on est ailleurs (bouton « retour », « Quitter », appli rouverte).
  if (sessionCode && route.name !== 'play') {
    return (
      <>
        {banner}
        <StillInGame state={state} code={sessionCode} />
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

/**
 * « Tu es encore dans la partie ABCD » : y retourner, ou la quitter pour de bon.
 * Ce qui arrive en quittant dépend de qui on est et du moment, et c'est dit avant de confirmer.
 */
function StillInGame({ state, code }: { state: ClientState; code: string }) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const room = state.room;
  const narrator = room?.isNarrator ?? state.session?.playerId === null;
  const phase = room?.view.phase.name ?? null;
  const inLobby = phase === 'lobby';
  const ended = phase === 'end';

  const consequence = narrator
    ? 'La partie sera fermée pour tous les joueurs.'
    : inLobby || ended
      ? 'Ta place sera libérée.'
      : 'La partie continue sans toi : tu ne pourras plus y revenir.';

  const quit = async () => {
    setBusy(true);
    setError(null);
    try {
      if (narrator) {
        const ack = await roomClient.close();
        if (!ack.ok) roomClient.forget('left');
      } else if (inLobby) {
        const ack = await roomClient.leave();
        if (!ack.ok) roomClient.forget('left');
      } else {
        roomClient.forget('left');
      }
      navigate('/', true);
    } catch {
      setError('Pas de connexion au serveur. Réessaie.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <main className="screen center still-in-game">
      <p className="label">Partie en cours</p>
      <p className="big-code">{code}</p>
      <p className="hint">{narrator ? 'Cet appareil est le narrateur de cette partie.' : 'Tu as encore ta place dans cette partie.'}</p>
      <div className="stack">
        <button className="primary" onClick={() => navigate(`/play/${code}`)}>
          Retourner dans la partie
        </button>
        <button disabled={busy} onClick={() => void quit()}>
          {narrator ? 'Fermer la partie' : 'Quitter la partie'}
        </button>
        <p className="hint center">{consequence}</p>
        {error && <p className="error">{error}</p>}
      </div>
    </main>
  );
}
