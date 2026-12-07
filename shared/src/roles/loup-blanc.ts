// Loup blanc : joue avec la meute, mais une nuit sur deux (nuits 2, 4, 6…) il peut dévorer un loup.
// Il gagne seulement s'il est le dernier survivant.

import { SETTINGS } from '../settings';
import type { PlayerId } from '../types';
import { wolvesStep } from './loup';
import type { NightStepDef, RoleCtx, RoleDef, WinConditionDef } from './types';
import { currentNight } from './util';

export const WHITE_WOLF_STEP = 'white_wolf';

const step = (ctx: RoleCtx) => ctx.stepData<{ done: boolean }>(WHITE_WOLF_STEP, () => ({ done: false }));
const whiteWolves = (ctx: RoleCtx) => ctx.aliveWithRole('loup-blanc');
const targetsFor = (ctx: RoleCtx, me: PlayerId) =>
  ctx
    .alive()
    .filter((p) => p.id !== me && ctx.isWolfPack(p.id))
    .map((p) => p.id);

export const whiteWolfStep: NightStepDef = {
  id: WHITE_WOLF_STEP,
  order: 40,
  intro: () => ({ audioId: 'white_wolf', sfx: 'howl' }),
  outro: () => ({ audioId: 'white_wolf_end' }),
  activeTonight: (ctx) => currentNight(ctx).number % 2 === 0,
  canAct: (ctx) => whiteWolves(ctx).some((w) => targetsFor(ctx, w.id).length > 0),
  actors: (ctx) => whiteWolves(ctx).map((p) => p.id),
  timeoutMs: SETTINGS.nightStepTimeoutMs,
  actions: ['whiteWolf.pick'],

  handle(ctx, playerId, action) {
    if (action.type !== 'whiteWolf.pick') return 'notNow';
    if (step(ctx).done) return 'alreadyDone';
    if (action.target !== null) {
      if (!targetsFor(ctx, playerId).includes(action.target)) return 'badTarget';
      currentNight(ctx).kills.push({ id: action.target, cause: 'white_wolf' });
    }
    step(ctx).done = true;
    return null;
  },

  isComplete: (ctx) => step(ctx).done,
  onTimeout: () => {},

  privateView(ctx, viewerId) {
    if (!whiteWolves(ctx).some((w) => w.id === viewerId)) return null;
    return { whiteWolf: { targets: targetsFor(ctx, viewerId) } };
  },
};

/** Le loup blanc est le seul survivant. */
export const WHITE_WOLF_WIN: WinConditionDef = {
  winner: 'loup-blanc',
  priority: 5,
  check(ctx) {
    const alive = ctx.alive();
    return alive.length === 1 && alive[0]?.role === 'loup-blanc';
  },
};

export const loupBlanc: RoleDef = {
  id: 'loup-blanc',
  name: 'Loup blanc',
  camp: 'solo',
  power: 'Tu chasses avec les loups, mais une nuit sur deux tu peux dévorer l’un d’eux. Tu gagnes seul, en dernier survivant.',
  wolfPack: true,
  night: [wolvesStep, whiteWolfStep],
  winCondition: WHITE_WOLF_WIN,
};
