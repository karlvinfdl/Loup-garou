// Accueil (« Créer une partie » / « Rejoindre ») et page pour rejoindre (/join, ou /join/CODE depuis le QR code).

import { useState, type FormEvent } from 'react';
import { SETTINGS } from '@lg/shared';
import { speaker } from '../audio/speaker';
import { LOGO } from '../lib/assets';
import { roomClient } from '../lib/room';
import { navigate } from '../lib/router';
import { lastName, rememberName } from '../lib/session';

function useSubmit() {
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const run = async (action: () => Promise<{ ok: boolean; message?: string }>, then: () => void) => {
    setBusy(true);
    setError(null);
    try {
      const ack = await action();
      if (ack.ok) then();
      else setError(ack.message ?? 'Erreur');
    } catch {
      setError('Pas de connexion au serveur. Réessaie.');
    } finally {
      setBusy(false);
    }
  };
  return { error, busy, run };
}

function NameInput({ value, onChange }: { value: string; onChange: (v: string) => void }) {
  return (
    <label className="field">
      <span>Ton prénom</span>
      <input
        value={value}
        onChange={(e) => onChange(e.target.value)}
        maxLength={SETTINGS.nameMaxLength}
        autoComplete="given-name"
        autoFocus
        required
      />
    </label>
  );
}

export function Home() {
  const { error, busy, run } = useSubmit();
  return (
    <main className="screen home">
      <Hero />
      <p className="tagline">Un village, des loups, et vos téléphones.</p>
      <div className="stack">
        <button className="primary" onClick={() => navigate('/join')}>
          Rejoindre une partie
        </button>
        <button
          disabled={busy}
          onClick={() => {
            speaker.unlock(); // ce toucher débloque le son (iOS)
            void run(() => roomClient.create(), goToGame);
          }}
        >
          Créer une partie
        </button>
        <p className="hint center">
          « Créer » transforme cet appareil en narrateur : posez-le au milieu de la table.
        </p>
        {error && <p className="error">{error}</p>}
      </div>
    </main>
  );
}

/** Rejoindre : avec le code déjà rempli (QR code, /join/CODE) ou à taper (/join). */
export function Join({ code: fromLink }: { code: string | null }) {
  const [name, setName] = useState(lastName);
  const [typed, setTyped] = useState('');
  const code = fromLink ?? typed;
  const { error, busy, run } = useSubmit();

  const submit = (e: FormEvent) => {
    e.preventDefault();
    rememberName(name);
    void run(() => roomClient.join(code, name), goToGame);
  };

  return (
    <main className="screen home">
      <Hero />
      {fromLink && (
        <p className="tagline">
          Partie <strong className="code">{fromLink}</strong>
        </p>
      )}
      <form className="stack" onSubmit={submit}>
        {!fromLink && (
          <label className="field">
            <span>Code de la partie</span>
            <input
              className="code-input"
              value={typed}
              onChange={(e) => setTyped(e.target.value.toUpperCase().replace(/[^A-Z]/g, ''))}
              maxLength={4}
              autoCapitalize="characters"
              required
            />
          </label>
        )}
        <NameInput value={name} onChange={setName} />
        {error && <p className="error">{error}</p>}
        <button className="primary" disabled={busy}>
          Entrer dans le village
        </button>
        <button type="button" className="link" onClick={() => navigate('/')}>
          Retour à l’accueil
        </button>
      </form>
    </main>
  );
}

function goToGame() {
  const code = roomClient.getSnapshot().session?.code;
  if (code) navigate(`/play/${code}`, true);
}

/** L'illustration de groupe autour du feu, le logo et le titre. */
function Hero() {
  return (
    <header className="hero">
      <img className="hero-art" src="/bg/groupe.webp" alt="" />
      <img className="logo" src={LOGO} alt="" />
      <h1 className="title">Loup-Garou</h1>
    </header>
  );
}
