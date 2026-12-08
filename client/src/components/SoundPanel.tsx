// Réglages du son, sur l'appareil narrateur seulement.

import { useEffect, useReducer, useState } from 'react';
import QRCode from 'qrcode';
import { speaker } from '../audio/speaker';
import { roomClient } from '../lib/room';

/** Se redessine quand le son change (déblocage, réglages). */
export function useSpeaker() {
  const [, refresh] = useReducer((n: number) => n + 1, 0);
  useEffect(() => speaker.subscribe(refresh), []);
  return speaker;
}

/** Gros bouton quand le navigateur bloque encore le son (par exemple après un rechargement). */
export function UnlockSound() {
  const s = useSpeaker();
  if (!s.settings.soundHere || (!s.locked && !s.elsewhere)) return null;
  return (
    <button className="unlock" onClick={() => s.unlock()}>
      {s.locked ? '🔊 Touchez ici pour activer le son' : '🔊 Le son sort d’un autre onglet : touchez ici pour l’avoir ici'}
    </button>
  );
}

export function SoundPanel({ code }: { code: string }) {
  const s = useSpeaker();
  const [transfer, setTransfer] = useState<string | null>(null);
  const { sfxOn, ambientVolume, soundHere } = s.settings;

  const showTransfer = async () => {
    const token = roomClient.getSnapshot().session?.token;
    if (!token) return;
    const url = `${location.origin}/speaker/${code}#${token}`;
    setTransfer(await QRCode.toDataURL(url, { margin: 1, width: 280, color: { dark: '#0d1115', light: '#efe6d4' } }));
  };

  return (
    <section className="settings sound">
      <h2>Son</h2>
      <UnlockSound />
      <label className="check">
        <input type="checkbox" checked={soundHere} onChange={(e) => s.update({ soundHere: e.target.checked })} />
        Le son sort de cet appareil
      </label>
      <label className="check">
        <input type="checkbox" checked={sfxOn} onChange={(e) => s.update({ sfxOn: e.target.checked })} />
        Bruitages et ambiances {sfxOn ? 'activés' : 'coupés'}
      </label>
      <label className="field">
        <span>Volume de l’ambiance</span>
        <input
          type="range"
          min={0}
          max={1}
          step={0.05}
          value={ambientVolume}
          disabled={!sfxOn}
          onChange={(e) => s.update({ ambientVolume: Number(e.target.value) })}
        />
      </label>
      {transfer ? (
        <div className="transfer">
          <p className="hint">
            Scannez ce code avec la tablette ou l’ordinateur branché sur l’enceinte : il deviendra le haut-parleur.
            Ensuite, décochez « Le son sort de cet appareil » ici. Ne montrez ce code à aucun joueur.
          </p>
          <img className="qr" src={transfer} alt="QR code pour transférer le son" />
          <button className="link" onClick={() => setTransfer(null)}>
            Cacher ce code
          </button>
        </div>
      ) : (
        <button onClick={() => void showTransfer()}>Transférer le son sur un autre appareil</button>
      )}
    </section>
  );
}

/**
 * Téléphone d'un joueur : entendre aussi le narrateur (pratique à distance).
 * Coupé par défaut : dans la même pièce, tous les téléphones parleraient en même temps.
 */
export function PhoneVoiceToggle({ compact = false }: { compact?: boolean }) {
  const s = useSpeaker();
  const on = s.settings.phoneVoice;
  const toggle = () => {
    if (on && !s.locked) {
      s.update({ phoneVoice: false });
      s.halt();
      return;
    }
    s.unlock(); // ce toucher débloque le son (obligatoire sur iPhone)
    s.update({ phoneVoice: true });
  };
  const label = !on
    ? '🔇 Son du narrateur coupé'
    : s.locked
      ? '🔊 Toucher pour réactiver le son'
      : '🔊 Son du narrateur activé';
  return (
    <div className={`phone-voice${compact ? ' compact' : ''}`}>
      <button className={`chip ${on ? 'on' : ''}`} aria-pressed={on} onClick={toggle}>
        {label}
      </button>
      {!compact && (
        <p className="hint">
          Tu joues à distance ? Active le son pour entendre le narrateur sur ton téléphone. Dans la même pièce, laisse-le
          coupé.
        </p>
      )}
    </div>
  );
}
