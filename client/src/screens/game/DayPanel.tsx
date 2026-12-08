// Le jour sur le téléphone d'un joueur : tir du chasseur, débat, vote, verdict.

import { useState } from 'react';
import { CARDS, ERRORS, LETTER_MAX, type MeView, type PlayerId, type PlayerView } from '@lg/shared';
import { nameOf, PlayerPicker } from '../../components/PlayerPicker';
import { itemImage } from '../../lib/assets';
import { useAction } from '../../lib/useAction';

export function DayPanel({ view, me }: { view: PlayerView; me: MeView }) {
  switch (view.phase.name) {
    case 'hunter':
      return <HunterPanel view={view} me={me} />;
    case 'debate':
      return (
        <>
          <DayNews view={view} />
          <VotePanel view={view} me={me} />
          <SecretCard view={view} me={me} />
        </>
      );
    case 'vote':
      return (
        <>
          <DayNews view={view} />
          <VotePanel view={view} me={me} />
          <SecretCard view={view} me={me} />
        </>
      );
    case 'verdict':
      return <Verdict view={view} />;
    default:
      return null;
  }
}

/** Ce que tout le village sait aujourd'hui : corbeau, bâillon, lettres anonymes. */
export function DayNews({ view }: { view: PlayerView }) {
  const day = view.day;
  if (!day || (!day.raven && !day.gagged && day.letters.length === 0)) return null;
  return (
    <section className="news">
      {day.raven && <p>🐦‍⬛ Le corbeau accuse {nameOf(view.players, day.raven)} : 2 voix contre lui au vote.</p>}
      {day.gagged && <p>🤐 {nameOf(view.players, day.gagged)} est bâillonné et ne peut plus parler jusqu’au vote.</p>}
      {day.letters.map((letter, i) => (
        <blockquote key={i} className="letter">
          « {letter} »<span className="muted"> — lettre anonyme</span>
        </blockquote>
      ))}
    </section>
  );
}

function HunterPanel({ view, me }: { view: PlayerView; me: MeView }) {
  const { error, busy, play } = useAction();
  if (!me.mustShoot) {
    return <p className="waiting">Le chasseur choisit sa dernière cible…</p>;
  }
  const targets = view.players.filter((p) => p.alive && p.id !== me.id).map((p) => p.id);
  return (
    <section className="actor hunter">
      <h2>Ton dernier tir</h2>
      <p>Tu es mort, mais tu emportes quelqu’un avec toi. Choisis bien.</p>
      <PlayerPicker
        players={view.players}
        choices={targets}
        selected={[]}
        onPick={(target) => void play({ type: 'hunter.shoot', target })}
        disabled={busy}
        danger
      />
      {error && <p className="error">{error}</p>}
    </section>
  );
}

function VotePanel({ view, me }: { view: PlayerView; me: MeView }) {
  const { error, busy, play } = useAction();
  const [choice, setChoice] = useState<PlayerId | null>(null);
  const [editing, setEditing] = useState(false);
  // Pendant le débat, le vote est déjà ouvert et on peut changer d'avis jusqu'à la fin.
  const early = view.phase.name === 'debate';
  const open = view.phase.stage === 'open' && view.vote !== null;
  const progress = view.vote && (
    <p className="muted center">
      {view.vote.cast} / {view.vote.total} ont voté
    </p>
  );
  const cast = async (target: PlayerId | null) => {
    if (await play({ type: 'vote', target })) {
      setEditing(false);
      setChoice(null);
    }
  };

  if (!me.alive) return early ? null : <p className="waiting">Tu regardes le vote en spectateur.{progress}</p>;
  if (!me.canVote) return early ? null : <p className="waiting">L’idiot du village ne vote plus.{progress}</p>;
  if (me.myVote !== undefined && !editing) {
    const said = me.myVote ? `Tu votes contre ${nameOf(view.players, me.myVote)}.` : 'Tu votes pour personne.';
    return (
      <section className="actor vote voted">
        <p>{said}</p>
        {early ? (
          <>
            <p className="muted">Tu peux changer d’avis jusqu’à la fin du débat.</p>
            <button disabled={busy} onClick={() => setEditing(true)}>
              Changer mon vote
            </button>
          </>
        ) : (
          <p className="muted">Ton vote est enregistré.</p>
        )}
        {progress}
      </section>
    );
  }
  if (!open) return progress ?? null;

  const targets = view.players.filter((p) => p.alive && p.id !== me.id).map((p) => p.id);
  return (
    <section className="actor vote">
      <h2>Ton vote secret</h2>
      <p>
        {early
          ? 'Tu peux voter dès maintenant, et changer d’avis tant que le débat dure.'
          : 'Contre qui votes-tu ? Le résultat sera révélé d’un coup.'}
      </p>
      <PlayerPicker
        players={view.players}
        choices={targets}
        selected={choice ? [choice] : []}
        onPick={(id) => setChoice(choice === id ? null : id)}
        disabled={busy}
        danger
      />
      <div className="row">
        <button disabled={busy} onClick={() => void cast(null)}>
          Personne
        </button>
        <button className="primary" disabled={busy || !choice} onClick={() => void cast(choice)}>
          {choice ? `Contre ${nameOf(view.players, choice)}` : 'Choisis un joueur'}
        </button>
      </div>
      {early && me.myVote !== undefined && (
        <button className="link" onClick={() => setEditing(false)}>
          Garder mon vote
        </button>
      )}
      {progress}
      {error && <p className="error">{error}</p>}
    </section>
  );
}

export function Verdict({ view }: { view: PlayerView }) {
  const last = view.lastVote;
  if (!last) return null;
  const rows = Object.entries(last.counts)
    .filter(([, n]) => n > 0)
    .sort((a, b) => b[1] - a[1]);
  return (
    <section className="verdict">
      <h2>Résultat du vote</h2>
      {last.secret && <p>🌫️ Vote dans le brouillard : les voix restent secrètes.</p>}
      {rows.length === 0 && !last.secret && <p>Personne n’a reçu de voix.</p>}
      <ul className="tally">
        {rows.map(([id, n]) => (
          <li key={id} className={id === last.eliminated ? 'out' : ''}>
            <span>{nameOf(view.players, id)}</span>
            <span>
              {n} voix
            </span>
          </li>
        ))}
      </ul>
      <p className="center">{last.eliminated ? `${nameOf(view.players, last.eliminated)} est éliminé.` : 'Égalité : personne n’est éliminé.'}</p>
    </section>
  );
}

/** Sa carte secrète : image, effet, et le bouton pour l'utiliser quand c'est possible. */
export function SecretCard({ view, me }: { view: PlayerView; me: MeView }) {
  const { error, busy, play } = useAction();
  const [target, setTarget] = useState<PlayerId | null>(null);
  const [message, setMessage] = useState('');
  if (!me.card || !me.alive) return null;
  const def = CARDS[me.card.id];
  const targets = view.players.filter((p) => p.alive && p.id !== me.id).map((p) => p.id);
  const ready = (!def.needsTarget || target !== null) && (!def.needsMessage || message.trim().length > 0);

  const use = async () => {
    const ok = await play({
      type: 'card.use',
      ...(def.needsTarget && target ? { target } : {}),
      ...(def.needsMessage ? { message } : {}),
    });
    if (ok) {
      setTarget(null);
      setMessage('');
    }
  };

  return (
    <section className="secret-card">
      <div className="secret-head">
        <img src={itemImage(me.card.id)} alt="" />
        <div>
          <p className="label">Ta carte secrète</p>
          <p className="secret-name">{def.name}</p>
          <p className="secret-effect">{def.effect}</p>
        </div>
      </div>
      {def.humansOnly && !me.card.usableNow && view.phase.name === 'debate' && view.phase.stage === 'open' && (
        <p className="hint">{ERRORS.wolfCantUse}</p>
      )}
      {me.card.usableNow && def.onUse && (
        <div className="stack">
          {def.needsTarget && (
            <PlayerPicker
              players={view.players}
              choices={targets}
              selected={target ? [target] : []}
              onPick={(id) => setTarget(target === id ? null : id)}
              disabled={busy}
            />
          )}
          {def.needsMessage && (
            <label className="field">
              <span>Ton message (anonyme, lu par le narrateur)</span>
              <textarea value={message} maxLength={LETTER_MAX} rows={3} onChange={(e) => setMessage(e.target.value)} />
              <span className="muted">
                {message.length}/{LETTER_MAX}
              </span>
            </label>
          )}
          <button className="primary" disabled={busy || !ready} onClick={() => void use()}>
            Utiliser {def.name.toLowerCase()}
          </button>
        </div>
      )}
      {!def.onUse && <p className="muted">Elle agit toute seule, au bon moment.</p>}
      {error && <p className="error">{error}</p>}
    </section>
  );
}
