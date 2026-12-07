// Cupidon : la première nuit, il lie deux amoureux. Si l'un meurt, l'autre meurt de chagrin.
// Amoureux de camps différents : ils forment un troisième camp et gagnent s'ils sont les deux derniers.

import { SETTINGS } from '../settings';
import { shuffled } from '../random';
import type { PlayerId } from '../types';
import type { NightStepDef, RoleCtx, RoleDef, WinConditionDef } from './types';
import { currentNight } from './util';
import { VILLAGE_WIN } from './win';

export const CUPID_STEP = 'cupid';
/** Clé de la mémoire durable où sont rangés les amoureux. */
export const LOVERS_KEY = 'amoureux';

interface LoversData {
  pair: [PlayerId, PlayerId] | null;
}

const lovers = (ctx: RoleCtx) => ctx.roleData<LoversData>(LOVERS_KEY, () => ({ pair: null }));
const cupids = (ctx: RoleCtx) => ctx.aliveWithRole('cupidon');
const targets = (ctx: RoleCtx) => ctx.alive().map((p) => p.id);

export const cupidStep: NightStepDef = {
  id: CUPID_STEP,
  order: 10,
  intro: () => ({ audioId: 'cupid', sfx: 'cupid' }),
  outro: () => [{ audioId: 'cupid_end' }, { audioId: 'lovers' }],
  activeTonight: (ctx) => currentNight(ctx).number === 1,
  canAct: (ctx) => cupids(ctx).length > 0 && targets(ctx).length >= 2,
  actors: (ctx) => cupids(ctx).map((p) => p.id),
  timeoutMs: SETTINGS.nightStepTimeoutMs,
  actions: ['cupid.pick'],

  handle(ctx, _playerId, action) {
    if (action.type !== 'cupid.pick') return 'notNow';
    const data = lovers(ctx);
    if (data.pair !== null) return 'alreadyDone';
    const valid = targets(ctx);
    if (action.a === action.b || !valid.includes(action.a) || !valid.includes(action.b)) return 'badTarget';
    data.pair = [action.a, action.b];
    return null;
  },

  isComplete: (ctx) => lovers(ctx).pair !== null,

  onTimeout(ctx) {
    // Cupidon n'a pas choisi : deux amoureux au hasard.
    const [a, b] = shuffled(targets(ctx), ctx.rng);
    if (a !== undefined && b !== undefined) lovers(ctx).pair = [a, b];
  },

  privateView(ctx, viewerId) {
    if (!cupids(ctx).some((c) => c.id === viewerId)) return null;
    return { cupid: { targets: targets(ctx) } };
  },
};

/** Amoureux de camps différents, derniers survivants. */
export const LOVERS_WIN: WinConditionDef = {
  winner: 'amoureux',
  priority: 5,
  check(ctx) {
    const pair = ctx.lovers();
    const alive = ctx.alive();
    if (!pair || alive.length !== 2) return false;
    const [a, b] = pair;
    const bothAlive = alive.every((p) => p.id === a || p.id === b);
    return bothAlive && ctx.isWolfPack(a) !== ctx.isWolfPack(b);
  },
};

export const cupidon: RoleDef = {
  id: 'cupidon',
  name: 'Cupidon',
  camp: 'village',
  power: 'La première nuit, tu lies deux amoureux : si l’un meurt, l’autre meurt de chagrin.',
  night: [cupidStep],
  afterAnyDeath(ctx, dead) {
    const pair = ctx.lovers();
    if (!pair || !pair.includes(dead.id)) return [];
    const other = pair[0] === dead.id ? pair[1] : pair[0];
    return ctx.player(other)?.alive ? [{ id: other, cause: 'grief' }] : [];
  },
  winCondition: VILLAGE_WIN,
  extraWins: [LOVERS_WIN],
};
