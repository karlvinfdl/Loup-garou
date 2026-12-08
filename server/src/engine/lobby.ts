// Salle d'attente : rejoindre, retirer un joueur, régler les options, lancer.

import {
  DEBATE_MINUTES,
  SETTINGS,
  SPECIAL_ROLES,
  isImplemented,
  resolveComposition,
  roleList,
  shuffled,
  type ErrorCode,
  type GameOptions,
  type GameState,
  type PlayerId,
  type PlayerState,
  type RoleId,
} from '@lg/shared';
import { startReveal } from './flow';
import type { Tx } from './tx';

export const DEFAULT_OPTIONS: GameOptions = {
  debateMinutes: SETTINGS.defaultDebateMinutes,
  seerMode: 'phone',
  secretCards: 'screen',
  wolves: null,
  specialRoles: null,
  explainRules: false,
  events: false,
};

function newPlayer(id: PlayerId, name: string): PlayerState {
  return { id, name, role: null, alive: true, ready: false, death: null };
}

type NameResult = { ok: true; name: string } | { ok: false; error: ErrorCode };

/** Prénom nettoyé (espaces en trop retirés), ou erreur. */
export function cleanName(raw: string, taken: ReadonlyArray<string>): NameResult {
  const name = raw.trim().replace(/\s+/g, ' ');
  if (name.length === 0) return { ok: false, error: 'nameEmpty' };
  if (name.length > SETTINGS.nameMaxLength) return { ok: false, error: 'nameTooLong' };
  const lower = name.toLocaleLowerCase('fr');
  if (taken.some((t) => t.toLocaleLowerCase('fr') === lower)) return { ok: false, error: 'nameTaken' };
  return { ok: true, name };
}

/** Partie vide : l'appareil narrateur l'a créée, les joueurs arrivent ensuite. */
export function createState(code: string): GameState {
  return {
    code,
    options: { ...DEFAULT_OPTIONS },
    players: [],
    phase: { name: 'lobby', stage: 'open', step: null, actor: null, deadline: null },
    night: null,
    roleData: {},
    notes: {},
    shooters: [],
    afterDeaths: 'debate',
    debatePause: null,
    paused: null,
    day: null,
    cards: {},
    cardLog: [],
    traps: [],
    revealed: [],
    highlights: [],
    vote: null,
    lastVote: null,
    debateWarned: false,
    speech: null,
    pendingReveals: {},
    seq: 0,
    subtitle: null,
    lastLines: {},
    event: null,
    winner: null,
  };
}

export function join(tx: Tx, id: PlayerId, rawName: string): ErrorCode | null {
  const s = tx.s;
  if (s.phase.name !== 'lobby') return 'notInLobby';
  if (s.players.some((p) => p.id === id)) return 'idTaken';
  if (s.players.length >= SETTINGS.maxPlayers) return 'gameFull';
  const cleaned = cleanName(
    rawName,
    s.players.map((p) => p.name),
  );
  if (!cleaned.ok) return cleaned.error;
  s.players = [...s.players, newPlayer(id, cleaned.name)];
  return null;
}

/** Le narrateur retire un joueur de la salle d'attente. */
export function kick(tx: Tx, target: PlayerId): ErrorCode | null {
  const s = tx.s;
  if (s.phase.name !== 'lobby') return 'notInLobby';
  if (!s.players.some((p) => p.id === target)) return 'unknownPlayer';
  s.players = s.players.filter((p) => p.id !== target);
  return null;
}

/** Un joueur quitte la salle d'attente de lui-même. */
export function leave(tx: Tx, id: PlayerId): ErrorCode | null {
  const s = tx.s;
  if (s.phase.name !== 'lobby') return 'notInLobby';
  if (!s.players.some((p) => p.id === id)) return 'unknownPlayer';
  s.players = s.players.filter((p) => p.id !== id);
  return null;
}

function validSpecials(list: unknown): list is RoleId[] {
  if (!Array.isArray(list)) return false;
  return (
    new Set(list).size === list.length &&
    list.every((r) => typeof r === 'string' && SPECIAL_ROLES.includes(r as RoleId) && isImplemented(r as RoleId))
  );
}

/** Vérifie chaque réglage reçu ; un seul mauvais = rien n'est changé. */
export function setOptions(tx: Tx, patch: Partial<GameOptions>): ErrorCode | null {
  const s = tx.s;
  if (s.phase.name !== 'lobby') return 'notInLobby';
  const allowed = new Set(Object.keys(DEFAULT_OPTIONS));
  if (Object.keys(patch).some((k) => !allowed.has(k))) return 'badOption';
  const { debateMinutes, seerMode, secretCards, wolves, specialRoles, explainRules, events } = patch;
  if (explainRules !== undefined && typeof explainRules !== 'boolean') return 'badOption';
  if (events !== undefined && typeof events !== 'boolean') return 'badOption';
  if (debateMinutes !== undefined && !(DEBATE_MINUTES as ReadonlyArray<number>).includes(debateMinutes)) {
    return 'badOption';
  }
  if (seerMode !== undefined && seerMode !== 'phone' && seerMode !== 'real') return 'badOption';
  if (secretCards !== undefined && secretCards !== 'none' && secretCards !== 'screen') return 'badOption';
  if (wolves !== undefined && wolves !== null) {
    if (!Number.isInteger(wolves) || wolves < 1 || wolves > SETTINGS.maxPlayers) return 'badOption';
  }
  if (specialRoles !== undefined && specialRoles !== null && !validSpecials(specialRoles)) return 'badOption';
  s.options = { ...s.options, ...patch };
  return null;
}

/** Rejouer avec les mêmes joueurs : retour à la salle d'attente, rôles et cartes effacés. */
export function restart(tx: Tx): ErrorCode | null {
  if (tx.s.phase.name !== 'end') return 'notEnded';
  const fresh = createState(tx.s.code);
  tx.s = {
    ...fresh,
    options: tx.s.options,
    players: tx.s.players.map((p) => newPlayer(p.id, p.name)),
    seq: tx.s.seq,
  };
  return null;
}

export function start(tx: Tx): ErrorCode | null {
  const s = tx.s;
  if (s.phase.name !== 'lobby') return 'notInLobby';
  const n = s.players.length;
  if (n < SETTINGS.minPlayers) return 'tooFewPlayers';
  if (n > SETTINGS.maxPlayers) return 'tooManyPlayers';
  const composition = resolveComposition(n, s.options);
  if (typeof composition === 'string') return composition;

  const roles = shuffled(roleList(composition), tx.rng);
  s.players = s.players.map((p, i) => ({ ...p, role: roles[i] ?? 'villageois', alive: true, ready: false }));
  startReveal(tx);
  return null;
}
