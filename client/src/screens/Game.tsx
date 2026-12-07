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
import { PHASE_LABELS } from '../lib/labels';
import { useAction } from '../lib/useAction';
import { EndRecap } from './End';
import { DayPanel } from './game/DayPanel';
import { NightPanel } from './game/NightPanel';

const TURN_VIBRATION_MS = 200;

/** C'est à moi d'agir (et pas seulement d'espionner ou de montrer ma carte). */
function isMyTurn(me: MeView): boolean {
  const n = me.night;
  return me.mustShoot || !!(n && (n.wolves || n.seer || n.witch || n.cupid || n.guardian || n.whiteWolf || n.raven));
}

/** Vibration courte quand mon tour commence : la seule autorisée sur un téléphone de joueur. */
function useTurnVibration(me: MeView): void {
  const myTurn = isMyTurn(me);
  const before = useRef(myTurn);
  useEffect(() => {
    if (myTurn && !before.current) navigator.vibrate?.(TURN_VIBRATION_MS);
    before.current = myTurn;
  }, [myTurn]);
}

export function Game({ room }: { room: RoomState }) {
  const { view } = room;
  const me = view.me!;
  const [cardOpen, setCardOpen] = useState(false);
  useTurnVibration(me);

  const phase = view.phase.name;
  const night = phase === 'night';
  const style = { '--bg': `url(${backgroundFor(phase, view.winner)})` } as CSSProperties;

  let main;
  if (phase === 'reveal') main = <Reveal view={view} me={me} />;
  else if (night) main = <NightPanel view={view} me={me} />;
  else if (phase === 'end') main = <EndRecap view={view} />;
  else main = <DayPanel view={view} me={me} />;

  return (
    <main className={`screen game phase-${phase} ${night ? 'is-night' : 'is-day'}`} style={style}>
      <SceneReveal phase={phase} winner={view.winner} />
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
