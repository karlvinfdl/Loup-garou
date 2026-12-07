// Garde l'écran allumé pendant la partie : un téléphone posé la nuit ne doit pas s'éteindre,
// sinon il ne peut plus vibrer ni afficher le tour du joueur.

import { useEffect } from 'react';

type Sentinel = { release(): Promise<void> };
type WakeLockApi = { request(type: 'screen'): Promise<Sentinel> };

export function useWakeLock(active: boolean): void {
  useEffect(() => {
    const api = (navigator as Navigator & { wakeLock?: WakeLockApi }).wakeLock;
    if (!active || !api) return;
    let sentinel: Sentinel | null = null;
    let stopped = false;
    const request = async () => {
      try {
        const s = await api.request('screen');
        if (stopped) void s.release();
        else sentinel = s;
      } catch {
        // Refusé (batterie faible, onglet caché…) : on réessaiera au retour sur la page.
      }
    };
    // Le verrou saute quand la page est cachée : on le reprend quand elle revient.
    const onVisible = () => {
      if (document.visibilityState === 'visible') void request();
    };
    void request();
    document.addEventListener('visibilitychange', onVisible);
    return () => {
      stopped = true;
      document.removeEventListener('visibilitychange', onVisible);
      void sentinel?.release();
    };
  }, [active]);
}
