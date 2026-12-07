// Hasard injectable : le moteur reçoit une fonction rng() pour que les tests soient reproductibles.

export type Rng = () => number;

export function pickRandom<T>(list: ReadonlyArray<T>, rng: Rng): T | undefined {
  if (list.length === 0) return undefined;
  return list[Math.floor(rng() * list.length)];
}

/** Renvoie une nouvelle liste mélangée (Fisher-Yates), sans toucher à l'originale. */
export function shuffled<T>(list: ReadonlyArray<T>, rng: Rng): T[] {
  const out = [...list];
  for (let i = out.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    const tmp = out[i] as T;
    out[i] = out[j] as T;
    out[j] = tmp;
  }
  return out;
}

/** Petit générateur déterministe (mulberry32), pratique pour les tests et les robots. */
export function seededRng(seed: number): Rng {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
