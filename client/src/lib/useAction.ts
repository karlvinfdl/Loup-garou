// Envoie une demande au serveur et garde le message d'erreur à afficher.

import { useCallback, useState } from 'react';
import type { Action } from '@lg/shared';
import { roomClient } from './room';

type Request = () => Promise<{ ok: boolean; message?: string }>;

export function useAction() {
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const act = useCallback(async (request: Request): Promise<boolean> => {
    setError(null);
    setBusy(true);
    try {
      const ack = await request();
      if (!ack.ok) setError(ack.message ?? 'Erreur');
      return ack.ok;
    } catch {
      setError('Pas de connexion au serveur.');
      return false;
    } finally {
      setBusy(false);
    }
  }, []);
  /** Raccourci pour une action de jeu. */
  const play = useCallback((action: Action) => act(() => roomClient.send('game:action', action)), [act]);
  return { error, busy, act, play };
}
