// Écran de jeu d'un joueur : sous-titres du narrateur, action du moment, minuteur,
// vivants et morts, « Revoir ma carte » et sa carte secrète.

import { useEffect, useRef, useState, type CSSProperties } from 'react';
import type { MeView, PlayerView, RoomState } from '@lg/shared';
import { nameOf } from '../components/PlayerPicker';
import { RoleCard } from '../components/RoleCard';
import { Timer } from '../components/Timer';
import { Village } from '../components/Village';
import { backgroundFor } from '../lib/assets';
import { SceneReveal } from '../components/SceneReveal';
import { EventBanner } from '../components/EventBanner';
import { Prologue } from '../components/Prologue';
import { useWakeLock } from '../lib/wakeLock';
import { PauseBanner } from '../components/Pause';
import { PhoneVoiceToggle } from '../components/SoundPanel';
import { navigate } from '../lib/router';
import { PHASE_LABELS } from '../lib/labels';
import { useAction } from '../lib/useAction';
import { EndRecap } from './End';
import { DayPanel } from './game/DayPanel';
import { NightPanel } from './game/NightPanel';

/** Deux pulsations brèves : « c'est ton tour » (la seule vibration permise sur un téléphone de joueur). */
const TURN_VIBRATION: number[] = [250, 120, 250];
/** Durée du signal lumineux (pour les iPhone, qui ne vibrent pas depuis un site). */
const TURN_GLOW_MS = 2400;

/** C'est à moi d'agir (et pas seulement d'espionner ou de montrer ma carte). */
function isMyTurn(me: MeView): boolean {
  const n = me.night;
  return me.mustShoot || !!(n && (n.wolves || n.seer || n.witch || n.cupid || n.guardian || n.whiteWolf || n.raven));
}

/** Quand mon tour commence : vibration courte et lueur à l'écran. Renvoie true pendant la lueur. */
function useTurnSignal(me: MeView): boolean {
  const myTurn = isMyTurn(me);
  const before = useRef(myTurn);
  const [glow, setGlow] = useState(false);
  useEffect(() => {
    const started = myTurn && !before.current;
    before.current = myTurn;
    if (!started) return;
    navigator.vibrate?.(TURN_VIBRATION);
    setGlow(true);
  }, [myTurn]);
  // Minuteur à part : il ne doit pas être annulé quand le tour se termine avant la fin de la lueur.
  useEffect(() => {
    if (!glow) return;
    const timer = setTimeout(() => setGlow(false), TURN_GLOW_MS);
    return () => clearTimeout(timer);
  }, [glow]);
  return glow;
}

export function Game({ room }: { room: RoomState }) {
  const { view } = room;
  const me = view.me!;
  const [cardOpen, setCardOpen] = useState(false);
  const glow = useTurnSignal(me);
  useWakeLock(true);

  const phase = view.phase.name;
  const night = phase === 'night';
  const style = { '--bg': `url(${backgroundFor(phase, view.winner)})` } as CSSProperties;

  let main;
  if (phase === 'reveal') main = <Reveal view={view} me={me} />;
  else if (night) main = <NightPanel view={view} me={me} />;
  else if (phase === 'end') main = <EndRecap view={view} />;
  else main = <DayPanel view={view} me={me} />;

  return (
    <main className={`screen game phase-${phase} ${night ? 'is-night' : 'is-day'}${glow ? ' my-turn' : ''}${view.paused ? ' is-paused' : ''}`} style={style}>
      <SceneReveal phase={phase} winner={view.winner} />
      <Prologue view={view} caption={view.subtitle}>
        <PhoneVoiceToggle compact />
      </Prologue>
      <PauseBanner view={view} />
      <EventBanner view={view} />
      <p className="subtitle" aria-live="polite">
        {view.subtitle ?? ' '}
      </p>
      {phase !== 'end' && (
        <header className="game-head">
          <h1 className="phase">{PHASE_LABELS[phase]}</h1>
          <Timer view={view} />
        </header>
      )}
      {!me.alive && phase !== 'end' && !me.mustShoot && (
        <p className="dead-banner">Tu es mort. Reste silencieux et regarde la partie.</p>
      )}
      {me.alive && view.day?.gagged === me.id && <p className="dead-banner">Tu es bâillonné : plus un mot jusqu’au vote.</p>}

      {main}

      {!night && phase !== 'reveal' && phase !== 'end' && me.role && (
        <button className="link see-card" onClick={() => setCardOpen(true)}>
          Revoir ma carte
        </button>
      )}
      {!night && phase !== 'reveal' && phase !== 'end' && <Village view={view} me={me} />}
      {cardOpen && <CardSheet view={view} me={me} onClose={() => setCardOpen(false)} />}
      <footer className="game-foot">
        <PhoneVoiceToggle compact />
        <button className="link" onClick={() => navigate('/')}>
          {phase === 'end' ? 'Retour à l’accueil' : 'Quitter la partie'}
        </button>
      </footer>
    </main>
  );
}

/** Découverte de la carte : maintenir pour la retourner, puis « J'ai vu ma carte ». */
function Reveal({ view, me }: { view: PlayerView; me: MeView }) {
  const { error, busy, play } = useAction();
  const [seen, setSeen] = useState(false);
  const readyCount = view.players.filter((p) => p.ready).length;
  if (!me.role) return null;
  return (
    <section className="reveal">
      <RoleCard role={me.role} name={me.name} playerId={me.id} hold onSeen={() => setSeen(true)} />
      <Secrets view={view} me={me} />
      {me.ready ? (
        <p className="waiting">
          En attente des autres : {readyCount} / {view.players.length}
        </p>
      ) : (
        <button className="primary" disabled={busy || !seen} onClick={() => void play({ type: 'ready' })}>
          {seen ? 'J’ai vu ma carte' : 'Retourne d’abord ta carte'}
        </button>
      )}
      {error && <p className="error">{error}</p>}
    </section>
  );
}

/** Complices, amoureux et carnet : visibles seulement sur ce téléphone. */
function Secrets({ view, me }: { view: PlayerView; me: MeView }) {
  return (
    <>
      {me.teammates.length > 0 && (
        <p className="secret-line">🐺 Tes complices : {me.teammates.map((id) => nameOf(view.players, id)).join(', ')}</p>
      )}
      {me.lover && <p className="secret-line">♥ Tu es amoureux de {me.lover.name}.</p>}
    </>
  );
}

function CardSheet({ view, me, onClose }: { view: PlayerView; me: MeView; onClose: () => void }) {
  return (
    <div className="sheet" role="dialog" aria-modal="true" aria-label="Ma carte">
      <div className="sheet-body">
        <RoleCard role={me.role!} name={me.name} playerId={me.id} hold />
        <Secrets view={view} me={me} />
        {me.notes.length > 0 && (
          <>
            <h2>Mon carnet</h2>
            <ul className="recap-list">
              {me.notes.map((n, i) => (
                <li key={i}>{n}</li>
              ))}
            </ul>
          </>
        )}
        <button className="primary" onClick={onClose}>
          Fermer
        </button>
      </div>
    </div>
  );
}
