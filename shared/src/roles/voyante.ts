// Voyante : chaque nuit, découvre le rôle d'un joueur.
// Mode « en vrai » : le téléphone de la cible affiche sa carte, la voyante ouvre les yeux pour la voir.

import { SETTINGS } from '../settings';
import type { PlayerId } from '../types';
import { ROLE_NAMES } from './names';
import type { NightStepDef, RoleCtx, RoleDef } from './types';
import { currentNight } from './util';
import { VILLAGE_WIN } from './win';

export const SEER_STEP = 'seer';

interface SeerData {
  target: PlayerId | null;
  done: boolean;
}

const data = (ctx: RoleCtx) => ctx.stepData<SeerData>(SEER_STEP, () => ({ target: null, done: false }));
const seers = (ctx: RoleCtx) => ctx.aliveWithRole('voyante');
const isReal = (ctx: RoleCtx) => ctx.state.options.seerMode === 'real';
const targetsFor = (ctx: RoleCtx, seerId: PlayerId) =>
  ctx
    .alive()
    .filter((p) => p.id !== seerId)
    .map((p) => p.id);

export const seerStep: NightStepDef = {
  id: SEER_STEP,
  order: 50,
  intro: (ctx) => ({ audioId: isReal(ctx) ? 'seer_real' : 'seer', sfx: 'seer' }),
  outro: () => ({ audioId: 'seer_end' }),
  canAct: (ctx) => seers(ctx).length > 0,
  actors: (ctx) => seers(ctx).map((p) => p.id),
  timeoutMs: SETTINGS.nightStepTimeoutMs,
  actions: ['seer.look', 'seer.done'],

  handle(ctx, playerId, action) {
    const d = data(ctx);
    if (action.type === 'seer.done') {
      d.done = true;
      return null;
    }
    if (action.type !== 'seer.look') return 'notNow';
    if (d.target !== null) return 'alreadyDone';
    if (!targetsFor(ctx, playerId).includes(action.target)) return 'badTarget';
    d.target = action.target;
    if (!isReal(ctx)) {
      const seen = ctx.player(action.target);
      const night = currentNight(ctx).number;
      ctx.note(playerId, `Nuit ${night} : ${seen?.name ?? '?'} est ${ROLE_NAMES[ctx.seenRole(action.target)]}.`);
    }
    return null;
  },

  isComplete: (ctx) => data(ctx).done,
  onTimeout: () => {},

  privateView(ctx, viewerId) {
    const d = data(ctx);
    if (seers(ctx).some((s) => s.id === viewerId)) {
      const role = d.target !== null && !isReal(ctx) ? ctx.seenRole(d.target) : null;
      return { seer: { target: d.target, role, done: d.done, targets: targetsFor(ctx, viewerId) } };
    }
    // Mode « en vrai » : seul le téléphone de la cible montre sa carte, tant que la voyante regarde.
    if (isReal(ctx) && d.target === viewerId && !d.done) {
      return { shownCard: ctx.seenRole(viewerId) };
    }
    return null;
  },
};

export const voyante: RoleDef = {
  id: 'voyante',
  name: 'Voyante',
  camp: 'village',
  power: 'Chaque nuit, tu découvres le rôle d’un joueur.',
  night: [seerStep],
  winCondition: VILLAGE_WIN,
};
