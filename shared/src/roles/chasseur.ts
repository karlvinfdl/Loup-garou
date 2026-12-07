// Chasseur : en mourant, il tire immédiatement sur un joueur.

import type { RoleDef } from './types';
import { VILLAGE_WIN } from './win';

export const chasseur: RoleDef = {
  id: 'chasseur',
  name: 'Chasseur',
  camp: 'village',
  power: 'Si tu meurs, tu tires immédiatement sur un joueur.',
  onDeath: () => [{ kind: 'shoot' }],
  winCondition: VILLAGE_WIN,
};
