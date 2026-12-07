// Accueil (« Créer une partie » / « Rejoindre ») et page du QR code (/join/CODE).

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
  const [mode, setMode] = useState<'choice' | 'join'>('choice');
  const [name, setName] = useState(lastName);
  const [code, setCode] = useState('');
  const { error, busy, run } = useSubmit();

  const submit = (e: FormEvent) => {
    e.preventDefault();
    rememberName(name);
    void run(() => roomClient.join(code, name), goToGame);
  };

  return (
    <main className="screen home">
      <Hero />
      <p className="tagline">Un village, des loups, et vos téléphones.</p>
      {mode === 'choice' ? (
        <div className="stack">
          <button className="primary" onClick={() => setMode('join')}>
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
      ) : (
        <form className="stack" onSubmit={submit}>
          <label className="field">
            <span>Code de la partie</span>
            <input
              className="code-input"
              value={code}
              onChange={(e) => setCode(e.target.value.toUpperCase().replace(/[^A-Z]/g, ''))}
              maxLength={4}
              autoCapitalize="characters"
              required
            />
          </label>
          <NameInput value={name} onChange={setName} />
          {error && <p className="error">{error}</p>}
          <button className="primary" disabled={busy}>
            Entrer
          </button>
          <button type="button" className="link" onClick={() => setMode('choice')}>
            Retour
          </button>
        </form>
      )}
    </main>
  );
}

export function Join({ code }: { code: string }) {
  const [name, setName] = useState(lastName);
  const { error, busy, run } = useSubmit();

  const submit = (e: FormEvent) => {
    e.preventDefault();
    rememberName(name);
    void run(() => roomClient.join(code, name), goToGame);
  };

  return (
    <main className="screen home">
      <Hero />
      <p className="tagline">
        Partie <strong className="code">{code}</strong>
      </p>
      <form className="stack" onSubmit={submit}>
        <NameInput value={name} onChange={setName} />
        {error && <p className="error">{error}</p>}
        <button className="primary" disabled={busy}>
          Entrer dans le village
        </button>
        <button type="button" className="link" onClick={() => navigate('/')}>
          Accueil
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
