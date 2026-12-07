// Une « transaction » : une copie modifiable de l'état, l'heure, le hasard,
// et les répliques produites pendant l'opération. Si l'opération échoue, la copie est jetée.

import {
  CARDS,
  LOVERS_KEY,
  NARRATION,
  ROLE_REGISTRY,
  lineBase,
  lineVariants,
  type AmbientId,
  type CardId,
  type GameState,
  type NarrationCue,
  type NarrationId,
  type RoleCtx,
  type RoleId,
  type Rng,
  type SfxId,
} from '@lg/shared';

export interface Tx {
  s: GameState;
  now: number;
  rng: Rng;
  cues: NarrationCue[];
}

/** Une réplique à jouer : bruitage, puis MP3 fixe ou texte dynamique. */
export interface Line {
  audioId?: NarrationId;
  ttsText?: string;
  sfx?: SfxId;
  sfxAfter?: SfxId;
  ambient?: AmbientId | null;
  /** Joueur dont la mort devient publique quand cette réplique est jouée. */
  reveals?: string;
}

export function makeCtx(tx: Tx): RoleCtx {
  const s = tx.s;
  const player = (id: string) => s.players.find((p) => p.id === id);
  return {
    state: s,
    now: tx.now,
    rng: tx.rng,
    player,
    alive: () => s.players.filter((p) => p.alive),
    aliveWithRole: (...roles: RoleId[]) =>
      s.players.filter((p) => p.alive && p.role !== null && roles.includes(p.role)),
    isWolfPack: (id) => {
      const role = player(id)?.role;
      return role ? ROLE_REGISTRY[role]?.wolfPack === true : false;
    },
    stepData<T>(stepId: string, init: () => T): T {
      const night = s.night;
      if (!night) throw new Error('Pas de nuit en cours');
      if (!(stepId in night.data)) night.data[stepId] = init();
      return night.data[stepId] as T;
    },
    roleData<T>(key: string, init: () => T): T {
      if (!(key in s.roleData)) s.roleData[key] = init();
      return s.roleData[key] as T;
    },
    highlight(text) {
      s.highlights = [...s.highlights, text];
    },
    note(id, text) {
      s.notes[id] = [...(s.notes[id] ?? []), text];
    },
    seenRole(id) {
      const role = player(id)?.role;
      if (!role) throw new Error(`Rôle inconnu pour ${id}`);
      const card = s.cards[id];
      const isWolf = ROLE_REGISTRY[role]?.wolfPack === true;
      return card ? (CARDS[card.id].onSeen?.(role, isWolf) ?? role) : role;
    },
    cardOf: (id): CardId | null => s.cards[id]?.id ?? null,
    lovers() {
      const data = s.roleData[LOVERS_KEY] as { pair: [string, string] | null } | undefined;
      return data?.pair ?? null;
    },
  };
}

/**
 * Choisit une variante de la réplique (« wolves », « wolves__2 »…), jamais la même que la dernière fois.
 * Le choix dépend du numéro de réplique, pas du hasard de la partie : les tirages des rôles ne bougent pas.
 */
function vary(tx: Tx, id: NarrationId): NarrationId {
  const all = lineVariants(id);
  if (all.length < 2) return id;
  const base = lineBase(id);
  const fresh = all.filter((v) => v !== tx.s.lastLines[base]);
  const pick = fresh[(tx.s.seq * 7) % fresh.length]!;
  tx.s.lastLines = { ...tx.s.lastLines, [base]: pick };
  return pick;
}

export function toCue(tx: Tx, line: Line): NarrationCue {
  tx.s.seq += 1;
  const audioId = line.audioId === undefined ? undefined : vary(tx, line.audioId);
  const text = line.ttsText ?? (audioId ? NARRATION[audioId] : '');
  const cue: NarrationCue = { seq: tx.s.seq, text };
  if (audioId !== undefined) cue.audioId = audioId;
  if (line.ttsText !== undefined) cue.ttsText = line.ttsText;
  if (line.sfx !== undefined) cue.sfx = line.sfx;
  if (line.sfxAfter !== undefined) cue.sfxAfter = line.sfxAfter;
  if (line.ambient !== undefined) cue.ambient = line.ambient;
  if (line.reveals !== undefined) tx.s.pendingReveals[cue.seq] = line.reveals;
  return cue;
}

/** Réplique jouée sans attendre la fin (ex. « Plus que trente secondes »). */
export function announce(tx: Tx, line: Line): void {
  const cue = toCue(tx, line);
  tx.cues.push(cue);
  tx.s.subtitle = cue.text;
}
