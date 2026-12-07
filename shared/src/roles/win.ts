// Conditions de victoire communes aux camps.

import type { RoleCtx, WinConditionDef } from './types';

const pack = (ctx: RoleCtx) => ctx.alive().filter((p) => ctx.isWolfPack(p.id));

/** Village : plus aucun loup vivant. */
export const VILLAGE_WIN: WinConditionDef = {
  winner: 'village',
  priority: 10,
  check: (ctx) => pack(ctx).length === 0,
};

/** Loups : au moins aussi nombreux que les autres vivants. */
export const WOLVES_WIN: WinConditionDef = {
  winner: 'loups',
  priority: 20,
  check: (ctx) => {
    const wolves = pack(ctx).length;
    return wolves > 0 && wolves >= ctx.alive().length - wolves;
  },
};
