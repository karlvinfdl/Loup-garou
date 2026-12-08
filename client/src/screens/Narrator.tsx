// Écrans de l'appareil narrateur (tablette ou téléphone posé sur la table).
// Il n'est pas un joueur : il montre le code et le QR, parle, et a les boutons de l'organisateur.
// Il ne voit jamais de secret (sa vue est la même que celle d'un spectateur).

import { useEffect, useState, type CSSProperties } from 'react';
import QRCode from 'qrcode';
import { ROLE_NAMES, SETTINGS, type NarrationCue, type RoomState } from '@lg/shared';
import { speaker } from '../audio/speaker';
import { SoundPanel, UnlockSound } from '../components/SoundPanel';
import { Timer } from '../components/Timer';
import { Village } from '../components/Village';
import { backgroundFor, LOGO } from '../lib/assets';
import { SceneReveal } from '../components/SceneReveal';
import { EventBanner } from '../components/EventBanner';
import { Prologue } from '../components/Prologue';
import { useWakeLock } from '../lib/wakeLock';
import { PauseBanner, PauseButton } from '../components/Pause';
import { PHASE_LABELS } from '../lib/labels';
import { roomClient } from '../lib/room';
import { navigate } from '../lib/router';
import { useAction } from '../lib/useAction';
import { EndRecap } from './End';
import { DayNews, Verdict } from './game/DayPanel';
import { NarratorSettings } from './NarratorSettings';

function useQrCode(url: string): string | null {
  const [image, setImage] = useState<string | null>(null);
  useEffect(() => {
    let alive = true;
    QRCode.toDataURL(url, { margin: 1, width: 320, color: { dark: '#0d1115', light: '#efe6d4' } })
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
    <main className="screen narrator lobby" style={{ '--bg': `url(${backgroundFor('lobby', null)})` } as CSSProperties}>
      <header className="lobby-head">
        <img className="logo small" src={LOGO} alt="" />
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

      <NarratorSettings view={view} />
      <SoundPanel code={view.code} />

      {error && <p className="error">{error}</p>}

      <div className="stack">
        <div className="row">
          <button onClick={() => void act(() => roomClient.send('room:addBot'))}>+ Robot</button>
          <button disabled={bots.length === 0} onClick={() => void act(() => roomClient.send('room:removeBot'))}>
            − Robot
          </button>
        </div>
        <button className="primary" disabled={missing > 0} onClick={() => {
            speaker.unlock();
            void act(() => roomClient.send('game:start'));
          }}>
          {missing > 0 ? `Encore ${missing} joueur${missing > 1 ? 's' : ''}` : 'Lancer la partie'}
        </button>
        <button className="link" onClick={() => navigate('/')}>
          Fermer la partie
        </button>
      </div>
    </main>
  );
}

export function NarratorGame({ room, cue }: { room: RoomState; cue: NarrationCue | null }) {
  const { view, bots } = room;
  const { error, busy, act } = useAction();
  const phase = view.phase.name;
  const inDebate = phase === 'debate' && view.phase.stage === 'open';
  const text = cue?.text ?? view.subtitle;
  const style = { '--bg': `url(${backgroundFor(phase, view.winner)})` } as CSSProperties;
  useWakeLock(true);

  const endButtons = (
    <div className="stack">
      <button className="primary" disabled={busy} onClick={() => void act(() => roomClient.send('game:restart'))}>
        Rejouer avec les mêmes joueurs
      </button>
      <button className="link" onClick={() => void roomClient.close().then(() => navigate('/', true))}>
        Nouvelle partie
      </button>
    </div>
  );

  return (
    <main className={`screen narrator game phase-${phase} ${phase === 'night' ? 'is-night' : 'is-day'}${view.paused ? ' is-paused' : ''}`} style={style}>
      {phase !== 'end' && (
        <header className="game-head">
          <h1 className="phase">{PHASE_LABELS[phase]}</h1>
          <Timer view={view} />
        </header>
      )}
      <SceneReveal phase={phase} winner={view.winner} />
      <Prologue view={view} caption={text} />
      <UnlockSound />
      <PauseBanner view={view} />
      <EventBanner view={view} />
      <PauseButton view={view} />
      <p className="subtitle big" aria-live="polite">
        {text ?? ' '}
      </p>

      {phase === 'reveal' && (
        <p className="waiting">
          Cartes vues : {view.players.filter((p) => p.ready).length} / {view.players.length}
        </p>
      )}
      {(phase === 'debate' || phase === 'vote') && <DayNews view={view} />}
      {(phase === 'vote' || phase === 'debate') && view.vote && (
        <p className="waiting">
          {view.vote.cast} / {view.vote.total} ont voté
        </p>
      )}
      {phase === 'verdict' && <Verdict view={view} />}
      {phase === 'end' && <EndRecap view={view} narrator={endButtons} />}

      {inDebate && (
        <div className="row">
          <button disabled={busy} onClick={() => void act(() => roomClient.send('game:narrator', { type: 'debate.addTime' }))}>
            + 30 s
          </button>
          <button
            className="primary"
            disabled={busy}
            onClick={() => void act(() => roomClient.send('game:narrator', { type: 'debate.skip' }))}
          >
            Passer au vote
          </button>
        </div>
      )}
      {error && <p className="error">{error}</p>}

      {phase !== 'end' && <Village view={view} me={null} bots={bots} />}
      {phase !== 'end' && (
        <button className="link" onClick={() => navigate('/')}>
          Quitter la partie
        </button>
      )}
    </main>
  );
}
