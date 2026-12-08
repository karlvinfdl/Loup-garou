// La nuit sur le téléphone d'un joueur. Tous voient « Ferme les yeux »,
// sauf celui dont c'est le tour (et la petite fille qui espionne, en tout petit).

import { useState } from 'react';
import { ROLE_NAMES, type MeView, type NightPrivate, type PlayerId, type PlayerView } from '@lg/shared';
import { nameOf, PlayerPicker } from '../../components/PlayerPicker';
import { RoleCard } from '../../components/RoleCard';
import { WolfChat } from '../../components/WolfChat';
import { useAction } from '../../lib/useAction';

type Play = ReturnType<typeof useAction>['play'];

export function NightPanel({ view, me }: { view: PlayerView; me: MeView }) {
  const night = me.night;
  const { error, busy, play } = useAction();

  if (night?.shownCard) {
    // Voyante « en vrai » : ce téléphone montre sa carte, en silence. Le joueur garde les yeux fermés.
    return (
      <div className="night-shown">
        <RoleCard role={night.shownCard} name={me.name} playerId={me.id} />
      </div>
    );
  }

  const panel = night ? actorPanel(view, night, play, busy) : null;
  return (
    <div className="night">
      {panel ?? <ClosedEyes spy={night?.spy?.letters ?? null} />}
      {error && <p className="error">{error}</p>}
    </div>
  );
}

function ClosedEyes({ spy }: { spy: string[] | null }) {
  return (
    <div className="closed-eyes">
      <p className="eyes">Ferme les yeux</p>
      <p className="hint">Pose ton téléphone. Le narrateur te dira quand les rouvrir.</p>
      {spy && spy.length > 0 && <p className="spy">{spy.join(' · ')}</p>}
    </div>
  );
}

function actorPanel(view: PlayerView, night: NightPrivate, play: Play, busy: boolean) {
  if (night.wolves) return <WolvesPanel view={view} wolves={night.wolves} play={play} busy={busy} />;
  if (night.seer) return <SeerPanel view={view} seer={night.seer} play={play} busy={busy} />;
  if (night.witch) return <WitchPanel view={view} witch={night.witch} play={play} busy={busy} />;
  if (night.cupid) return <CupidPanel view={view} targets={night.cupid.targets} play={play} busy={busy} />;
  if (night.guardian) return <GuardianPanel view={view} guardian={night.guardian} play={play} busy={busy} />;
  if (night.whiteWolf) {
    return (
      <OptionalPick
        view={view}
        title="Loup blanc"
        text="Tu peux dévorer un loup cette nuit, ou ne rien faire."
        targets={night.whiteWolf.targets}
        onPick={(target) => void play({ type: 'whiteWolf.pick', target })}
        busy={busy}
        danger
      />
    );
  }
  if (night.raven) {
    return (
      <OptionalPick
        view={view}
        title="Corbeau"
        text="Désigne un joueur : il aura 2 voix contre lui au prochain vote."
        targets={night.raven.targets}
        onPick={(target) => void play({ type: 'raven.pick', target })}
        busy={busy}
      />
    );
  }
  return null;
}

interface PanelProps {
  view: PlayerView;
  play: Play;
  busy: boolean;
}

function WolvesPanel({ view, wolves, play, busy }: PanelProps & { wolves: NonNullable<NightPrivate['wolves']> }) {
  const me = view.me!;
  const mine = wolves.picks[me.id];
  // Sous chaque cible : les prénoms des loups qui l'ont choisie.
  const notes: Record<PlayerId, string> = {};
  for (const [wolf, target] of Object.entries(wolves.picks)) {
    notes[target] = [notes[target], nameOf(view.players, wolf)].filter(Boolean).join(', ');
  }
  return (
    <section className="actor wolves">
      <h2>Les loups-garous</h2>
      <p>Mettez-vous d’accord sur une victime : le choix est validé quand tous les loups visent la même personne.</p>
      <PlayerPicker
        players={view.players}
        choices={wolves.targets}
        selected={mine ? [mine] : []}
        notes={notes}
        onPick={(target) => void play({ type: 'wolves.pick', target })}
        disabled={busy}
        danger
      />
      <WolfChat view={view} chat={wolves.chat} send={(text) => play({ type: 'wolves.chat', text })} busy={busy} />
    </section>
  );
}

function SeerPanel({ view, seer, play, busy }: PanelProps & { seer: NonNullable<NightPrivate['seer']> }) {
  const real = view.options.seerMode === 'real';
  if (seer.target === null) {
    return (
      <section className="actor seer">
        <h2>La voyante</h2>
        <p>{real ? 'Choisis qui regarder : son téléphone affichera sa carte.' : 'Choisis un joueur pour découvrir son rôle.'}</p>
        <PlayerPicker
          players={view.players}
          choices={seer.targets}
          selected={[]}
          onPick={(target) => void play({ type: 'seer.look', target })}
          disabled={busy}
        />
      </section>
    );
  }
  const name = nameOf(view.players, seer.target);
  return (
    <section className="actor seer">
      <h2>La voyante</h2>
      {seer.role ? (
        <>
          <p>
            {name} est <strong>{ROLE_NAMES[seer.role]}</strong>.
          </p>
          <RoleCard role={seer.role} name={name} playerId={seer.target} small />
        </>
      ) : (
        <p>Ouvre les yeux sans bruit et regarde le téléphone de {name}.</p>
      )}
      <button className="primary" disabled={busy || seer.done} onClick={() => void play({ type: 'seer.done' })}>
        J’ai fini, je me rendors
      </button>
    </section>
  );
}

function WitchPanel({ view, witch, play, busy }: PanelProps & { witch: NonNullable<NightPrivate['witch']> }) {
  const [save, setSave] = useState(false);
  const [poison, setPoison] = useState<PlayerId | null>(null);
  const victim = witch.victim ? nameOf(view.players, witch.victim) : null;
  return (
    <section className="actor witch">
      <h2>La sorcière</h2>
      <p>{victim ? `Les loups ont attaqué ${victim}.` : 'Personne n’a été attaqué cette nuit.'}</p>
      {witch.canHeal && witch.victim && (
        <label className="check">
          <input type="checkbox" checked={save} onChange={(e) => setSave(e.target.checked)} />
          Utiliser la potion de vie pour sauver {victim}
        </label>
      )}
      {witch.canPoison ? (
        <>
          <p className="label">Potion de mort {poison ? `: ${nameOf(view.players, poison)}` : '(facultatif)'}</p>
          <PlayerPicker
            players={view.players}
            choices={witch.targets}
            selected={poison ? [poison] : []}
            onPick={(id) => setPoison(poison === id ? null : id)}
            disabled={busy}
            danger
          />
        </>
      ) : (
        <p className="muted">Ta potion de mort est déjà utilisée.</p>
      )}
      {!witch.canHeal && <p className="muted">Ta potion de vie est déjà utilisée.</p>}
      <button className="primary" disabled={busy} onClick={() => void play({ type: 'witch.decide', save, poison })}>
        {save || poison ? 'Valider mes potions' : 'Ne rien faire'}
      </button>
    </section>
  );
}

function CupidPanel({ view, targets, play, busy }: PanelProps & { targets: PlayerId[] }) {
  const [pair, setPair] = useState<PlayerId[]>([]);
  const toggle = (id: PlayerId) =>
    setPair((p) => (p.includes(id) ? p.filter((x) => x !== id) : p.length < 2 ? [...p, id] : [p[1]!, id]));
  return (
    <section className="actor cupid">
      <h2>Cupidon</h2>
      <p>Choisis deux amoureux. Si l’un meurt, l’autre meurt de chagrin.</p>
      <PlayerPicker players={view.players} choices={targets} selected={pair} onPick={toggle} disabled={busy} />
      <button
        className="primary"
        disabled={busy || pair.length !== 2}
        onClick={() => void play({ type: 'cupid.pick', a: pair[0]!, b: pair[1]! })}
      >
        Lier ces deux cœurs
      </button>
    </section>
  );
}

function GuardianPanel({ view, guardian, play, busy }: PanelProps & { guardian: NonNullable<NightPrivate['guardian']> }) {
  const choices = guardian.targets.filter((t) => t !== guardian.lastProtected);
  return (
    <section className="actor guardian">
      <h2>Le salvateur</h2>
      <p>
        Choisis qui protéger des loups cette nuit.
        {guardian.lastProtected && ` Pas ${nameOf(view.players, guardian.lastProtected)} : tu l’as protégé la nuit dernière.`}
      </p>
      <PlayerPicker
        players={view.players}
        choices={choices}
        selected={[]}
        onPick={(target) => void play({ type: 'guardian.protect', target })}
        disabled={busy}
      />
    </section>
  );
}

interface OptionalProps {
  view: PlayerView;
  title: string;
  text: string;
  targets: PlayerId[];
  onPick: (target: PlayerId | null) => void;
  busy: boolean;
  danger?: boolean;
}

function OptionalPick({ view, title, text, targets, onPick, busy, danger }: OptionalProps) {
  return (
    <section className="actor">
      <h2>{title}</h2>
      <p>{text}</p>
      <PlayerPicker players={view.players} choices={targets} selected={[]} onPick={onPick} disabled={busy} danger={danger} />
      <button disabled={busy} onClick={() => onPick(null)}>
        Personne cette nuit
      </button>
    </section>
  );
}
