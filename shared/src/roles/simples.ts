// Rôles du village sans étape de nuit : Petite fille, Chaperon rouge, Ancien, Idiot du village.

import type { RoleDef } from './types';
import { VILLAGE_WIN } from './win';

/** Pendant le tour des loups, elle voit la première lettre de leur victime (voir loup.ts). */
export const petiteFille: RoleDef = {
  id: 'petite-fille',
  name: 'Petite fille',
  camp: 'village',
  power: 'Pendant le tour des loups, tu entrevois la première lettre du prénom de leur victime.',
  winCondition: VILLAGE_WIN,
};

/** Tant que le chasseur est vivant, l'attaque des loups contre elle échoue. */
export const chaperonRouge: RoleDef = {
  id: 'chaperon-rouge',
  name: 'Chaperon rouge',
  camp: 'village',
  power: 'Tant que le chasseur est vivant, les loups ne peuvent pas te dévorer.',
  onAttacked: (ctx) => ctx.aliveWithRole('chasseur').length > 0,
  winCondition: VILLAGE_WIN,
};

/** Survit à la première attaque des loups. */
export const ancien: RoleDef = {
  id: 'ancien',
  name: 'Ancien',
  camp: 'village',
  power: 'Tu survis à la première attaque des loups.',
  onAttacked(ctx, player) {
    const used = ctx.roleData<Record<string, boolean>>('ancien', () => ({}));
    if (used[player.id]) return false;
    used[player.id] = true;
    return true;
  },
  winCondition: VILLAGE_WIN,
};

/** Éliminé par le vote : épargné et révélé, mais ne vote plus. */
export const idiot: RoleDef = {
  id: 'idiot',
  name: 'Idiot du village',
  camp: 'village',
  power: 'Si le village vote contre toi, il t’épargne, mais tu ne voteras plus.',
  onVotedOut: (ctx, player) => !ctx.state.revealed.includes(player.id),
  winCondition: VILLAGE_WIN,
};
