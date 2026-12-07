// Salvateur : chaque nuit, protège un joueur des loups (lui-même compris),
// jamais le même deux nuits de suite. Ne protège pas de la potion de mort.

import { SETTINGS } from '../settings';
import type { PlayerId } from '../types';
import type { NightStepDef, RoleCtx, RoleDef } from './types';
import { currentNight } from './util';
import { VILLAGE_WIN } from './win';

export const GUARDIAN_STEP = 'guardian';

const memory = (ctx: RoleCtx) => ctx.roleData<{ last: PlayerId | null }>('salvateur', () => ({ last: null }));
const step = (ctx: RoleCtx) => ctx.stepData<{ done: boolean }>(GUARDIAN_STEP, () => ({ done: false }));
const guardians = (ctx: RoleCtx) => ctx.aliveWithRole('salvateur');
const targets = (ctx: RoleCtx) =>
  ctx
    .alive()
    .map((p) => p.id)
    .filter((id) => id !== memory(ctx).last);

export const guardianStep: NightStepDef = {
  id: GUARDIAN_STEP,
  order: 20,
  intro: () => ({ audioId: 'guardian', sfx: 'guardian' }),
  outro: () => ({ audioId: 'guardian_end' }),
  canAct: (ctx) => guardians(ctx).length > 0,
  actors: (ctx) => guardians(ctx).map((p) => p.id),
  timeoutMs: SETTINGS.nightStepTimeoutMs,
  actions: ['guardian.protect'],

  handle(ctx, _playerId, action) {
    if (action.type !== 'guardian.protect') return 'notNow';
    if (step(ctx).done) return 'alreadyDone';
    if (action.target === memory(ctx).last) return 'sameAsLastNight';
    if (!targets(ctx).includes(action.target)) return 'badTarget';
    currentNight(ctx).shields.push(action.target);
    memory(ctx).last = action.target;
    step(ctx).done = true;
    return null;
  },

  isComplete: (ctx) => step(ctx).done,
  onTimeout(ctx) {
    // Personne n'est protégé cette nuit : il pourra protéger n'importe qui la prochaine fois.
    memory(ctx).last = null;
  },

  privateView(ctx, viewerId) {
    if (!guardians(ctx).some((g) => g.id === viewerId)) return null;
    return { guardian: { targets: targets(ctx), lastProtected: memory(ctx).last } };
  },
};

export const salvateur: RoleDef = {
  id: 'salvateur',
  name: 'Salvateur',
  camp: 'village',
  power: 'Chaque nuit, tu protèges un joueur des loups, jamais le même deux nuits de suite.',
  night: [guardianStep],
  winCondition: VILLAGE_WIN,
};
