// Villageois : pas de pouvoir.

import type { RoleDef } from './types';
import { VILLAGE_WIN } from './win';

export const villageois: RoleDef = {
  id: 'villageois',
  name: 'Villageois',
  camp: 'village',
  power: 'Pas de pouvoir. Observe, débats et vote pour démasquer les loups.',
  winCondition: VILLAGE_WIN,
};
