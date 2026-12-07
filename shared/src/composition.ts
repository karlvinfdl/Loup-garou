// Distribution automatique des rôles selon le nombre de joueurs (section 5 du brief).

import type { ErrorCode } from './errors';
import { isImplemented } from './roles';
import type { GameOptions, RoleId } from './types';

interface Row {
  min: number;
  max: number;
  wolves: number;
  specials: RoleId[];
}

const S5: RoleId[] = ['voyante'];
const S6: RoleId[] = [...S5, 'sorciere'];
const S7: RoleId[] = [...S6, 'chasseur', 'petite-fille'];
const S9: RoleId[] = [...S7, 'cupidon', 'chaperon-rouge'];
const S11: RoleId[] = [...S9, 'salvateur', 'idiot'];
const S13: RoleId[] = [...S11, 'loup-blanc', 'corbeau', 'ancien'];

const TABLE: ReadonlyArray<Row> = [
  { min: 1, max: 5, wolves: 1, specials: S5 },
  { min: 6, max: 6, wolves: 1, specials: S6 },
  { min: 7, max: 8, wolves: 2, specials: S7 },
  { min: 9, max: 10, wolves: 2, specials: S9 },
  { min: 11, max: 12, wolves: 3, specials: S11 },
  { min: 13, max: 15, wolves: 3, specials: S13 },
  { min: 16, max: Number.POSITIVE_INFINITY, wolves: 4, specials: S13 },
];

/** Rôles que l'hôte peut cocher ou décocher (tout sauf loup et villageois). */
export const SPECIAL_ROLES: ReadonlyArray<RoleId> = S13;

export interface Composition {
  wolves: number;
  specials: RoleId[];
  villagers: number;
}

/** Suggestion par défaut (seulement les rôles déjà codés). */
export function suggestComposition(players: number): Composition {
  const row = TABLE.find((r) => players >= r.min && players <= r.max) ?? TABLE[0]!;
  const specials = row.specials.filter(isImplemented);
  return { wolves: row.wolves, specials, villagers: Math.max(0, players - row.wolves - specials.length) };
}

/** Composition finale avec les choix de l'hôte, ou un code d'erreur. */
export function resolveComposition(players: number, options: GameOptions): Composition | ErrorCode {
  const suggested = suggestComposition(players);
  const wolves = options.wolves ?? suggested.wolves;
  const specials = (options.specialRoles ?? suggested.specials).filter(isImplemented);
  if (wolves < 1) return 'noWolf';
  const villagers = players - wolves - specials.length;
  if (villagers < 0) return 'badComposition';
  // Les loups ne doivent pas avoir déjà gagné avant la première nuit.
  const wolfCount = wolves + (specials.includes('loup-blanc') ? 1 : 0);
  if (wolfCount >= players - wolfCount) return 'tooManyWolves';
  return { wolves, specials, villagers };
}

/**
 * Avertissement si l'équilibre est mauvais : moins d'un loup par tranche complète de 5 joueurs,
 * ou plus d'un loup pour 3 joueurs. (Arrondi à l'inférieur : 6 joueurs avec 1 loup, comme le tableau, reste correct.)
 */
export function balanceWarning(players: number, composition: Composition): string | null {
  const wolfCount = composition.wolves + (composition.specials.includes('loup-blanc') ? 1 : 0);
  if (wolfCount < Math.floor(players / 5)) return 'Peu de loups : le village risque de gagner trop facilement.';
  if (wolfCount * 3 > players) return 'Beaucoup de loups : le village risque de perdre trop vite.';
  return null;
}

/** Liste complète des cartes à distribuer (avant mélange). */
export function roleList(composition: Composition): RoleId[] {
  return [
    ...Array.from({ length: composition.wolves }, (): RoleId => 'loup'),
    ...composition.specials,
    ...Array.from({ length: composition.villagers }, (): RoleId => 'villageois'),
  ];
}
