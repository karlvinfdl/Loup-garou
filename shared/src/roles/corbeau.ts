// Corbeau : chaque nuit, il peut accuser un joueur. Au vote suivant, ce joueur part
// avec 2 voix contre lui, et c'est annoncé au début du débat.

import { SETTINGS } from '../settings';
import type { PlayerId } from '../types';
import type { NightStepDef, RoleCtx, RoleDef } from './types';
import { VILLAGE_WIN } from './win';

export const RAVEN_STEP = 'raven';
/** Mémoire durable : l'accusé de la nuit, lu au matin par le moteur. */
export const RAVEN_KEY = 'corbeau';
export const RAVEN_VOTES = 2;

const memory = (ctx: RoleCtx) => ctx.roleData<{ accused: PlayerId | null }>(RAVEN_KEY, () => ({ accused: null }));
const step = (ctx: RoleCtx) => ctx.stepData<{ done: boolean }>(RAVEN_STEP, () => ({ done: false }));
const ravens = (ctx: RoleCtx) => ctx.aliveWithRole('corbeau');
const targetsFor = (ctx: RoleCtx, me: PlayerId) =>
  ctx
    .alive()
    .filter((p) => p.id !== me)
    .map((p) => p.id);

export const ravenStep: NightStepDef = {
  id: RAVEN_STEP,
  order: 70,
  intro: () => ({ audioId: 'raven', sfx: 'raven' }),
  outro: () => ({ audioId: 'raven_end' }),
  canAct: (ctx) => ravens(ctx).length > 0,
  actors: (ctx) => ravens(ctx).map((p) => p.id),
  timeoutMs: SETTINGS.nightStepTimeoutMs,
  actions: ['raven.pick'],

  handle(ctx, playerId, action) {
    if (action.type !== 'raven.pick') return 'notNow';
    if (step(ctx).done) return 'alreadyDone';
    if (action.target !== null && !targetsFor(ctx, playerId).includes(action.target)) return 'badTarget';
    memory(ctx).accused = action.target;
    step(ctx).done = true;
    return null;
  },

  isComplete: (ctx) => step(ctx).done,
  onTimeout: () => {},

  privateView(ctx, viewerId) {
    if (!ravens(ctx).some((r) => r.id === viewerId)) return null;
    return { raven: { targets: targetsFor(ctx, viewerId) } };
  },
};

export const corbeau: RoleDef = {
  id: 'corbeau',
  name: 'Corbeau',
  camp: 'village',
  power: 'Chaque nuit, tu peux accuser un joueur : il commencera le vote avec 2 voix contre lui.',
  night: [ravenStep],
  winCondition: VILLAGE_WIN,
};
