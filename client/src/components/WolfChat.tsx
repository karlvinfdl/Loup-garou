// Messages secrets de la meute pendant le tour des loups : phrases rapides ou texte libre.
// Rien ne sonne ni ne vibre : la nuit doit rester silencieuse autour de la table.

import { useEffect, useRef, useState, type FormEvent } from 'react';
import { SETTINGS, type PlayerView, type WolfMessage } from '@lg/shared';
import { nameOf } from './PlayerPicker';

/** Combien de messages restent affichés (les plus récents). */
const VISIBLE_MESSAGES = 8;
const QUICK = ['👍 D’accord', '🤔 Pas lui', '🔄 On change ?', '🐺 Vite !'];

interface Props {
  view: PlayerView;
  chat: WolfMessage[];
  send: (text: string) => Promise<boolean>;
  busy: boolean;
}

export function WolfChat({ view, chat, send, busy }: Props) {
  const [text, setText] = useState('');
  const list = useRef<HTMLOListElement>(null);
  const me = view.me?.id;

  useEffect(() => {
    list.current?.scrollTo({ top: list.current.scrollHeight });
  }, [chat.length]);

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    if (text.trim() && (await send(text))) setText('');
  };

  return (
    <div className="wolf-chat">
      <h3>Entre loups</h3>
      {chat.length === 0 ? (
        <p className="hint">Personne d’autre ne voit ces messages.</p>
      ) : (
        <ol ref={list} className="wolf-messages">
          {chat.slice(-VISIBLE_MESSAGES).map((m, i) => (
            <li key={`${chat.length}-${i}`} className={m.from === me ? 'mine' : ''}>
              <span className="who">{m.from === me ? 'Toi' : nameOf(view.players, m.from)}</span> {m.text}
            </li>
          ))}
        </ol>
      )}
      <div className="row wrap">
        {QUICK.map((q) => (
          <button key={q} className="chip" disabled={busy} onClick={() => void send(q)}>
            {q}
          </button>
        ))}
      </div>
      <form className="row" onSubmit={(e) => void submit(e)}>
        <input
          value={text}
          onChange={(e) => setText(e.target.value)}
          maxLength={SETTINGS.wolfChatMaxLength}
          placeholder="Message à la meute"
          aria-label="Message à la meute"
          autoComplete="off"
        />
        <button type="submit" disabled={busy || !text.trim()}>
          Envoyer
        </button>
      </form>
    </div>
  );
}
