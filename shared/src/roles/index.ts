// Registre des rôles codés. Pour ajouter un rôle : créer son fichier et l'ajouter ici.

import type { RoleId } from '../types';
import { chasseur } from './chasseur';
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
