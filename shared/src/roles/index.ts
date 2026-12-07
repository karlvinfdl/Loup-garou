// Registre des rôles codés. Pour ajouter un rôle : créer son fichier et l'ajouter ici.

import type { RoleId } from '../types';
import { chasseur } from './chasseur';
import { corbeau } from './corbeau';
import { cupidon } from './cupidon';
import { loupBlanc } from './loup-blanc';
import { salvateur } from './salvateur';
import { ancien, chaperonRouge, idiot, petiteFille } from './simples';
import { loup } from './loup';
import { sorciere } from './sorciere';
import type { RoleDef } from './types';
import { villageois } from './villageois';
import { voyante } from './voyante';

export const ROLE_REGISTRY: Readonly<Partial<Record<RoleId, RoleDef>>> = {
  loup,
  voyante,
  sorciere,
  chasseur,
  villageois,
  'loup-blanc': loupBlanc,
  'petite-fille': petiteFille,
  cupidon,
  'chaperon-rouge': chaperonRouge,
  salvateur,
  idiot,
  ancien,
  corbeau,
};

export function isImplemented(id: RoleId): boolean {
  return ROLE_REGISTRY[id] !== undefined;
}

export function getRole(id: RoleId): RoleDef {
  const role = ROLE_REGISTRY[id];
  if (!role) throw new Error(`Rôle pas encore codé : ${id}`);
  return role;
}

export * from './types';
export { ROLE_NAMES } from './names';
export { VILLAGE_WIN, WOLVES_WIN } from './win';
export { WOLVES_STEP } from './loup';
export { SEER_STEP } from './voyante';
export { WITCH_STEP } from './sorciere';
export { CUPID_STEP, LOVERS_KEY, LOVERS_WIN } from './cupidon';
export { GUARDIAN_STEP } from './salvateur';
export { WHITE_WOLF_STEP, WHITE_WOLF_WIN } from './loup-blanc';
export { RAVEN_STEP, RAVEN_KEY, RAVEN_VOTES } from './corbeau';
