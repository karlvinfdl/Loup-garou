import type { RoleId } from '../types';

/** Nom affiché de chaque rôle (y compris ceux pas encore codés). */
export const ROLE_NAMES: Readonly<Record<RoleId, string>> = {
  loup: 'Loup-garou',
  'loup-blanc': 'Loup blanc',
  voyante: 'Voyante',
  sorciere: 'Sorcière',
  chasseur: 'Chasseur',
  villageois: 'Villageois',
  'petite-fille': 'Petite fille',
  cupidon: 'Cupidon',
  'chaperon-rouge': 'Chaperon rouge',
  salvateur: 'Salvateur',
  idiot: 'Idiot du village',
  ancien: 'Ancien',
  corbeau: 'Corbeau',
};
