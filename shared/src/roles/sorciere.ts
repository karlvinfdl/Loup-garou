// Sorcière : une potion de vie et une potion de mort, une fois chacune.
// Elle peut se sauver elle-même et utiliser les deux potions la même nuit.

import { SETTINGS } from '../settings';
import type { PlayerId } from '../types';
import type { NightStepDef, RoleCtx, RoleDef } from './types';
import { currentNight } from './util';
import { VILLAGE_WIN } from './win';

export const WITCH_STEP = 'witch';

interface Potions {
  heal: boolean;
  poison: boolean;
}

const potions = (ctx: RoleCtx) => ctx.roleData<Potions>('sorciere', () => ({ heal: true, poison: true }));
const done = (ctx: RoleCtx) => ctx.stepData<{ done: boolean }>(WITCH_STEP, () => ({ done: false }));
const witches = (ctx: RoleCtx) => ctx.aliveWithRole('sorciere');
const poisonTargets = (ctx: RoleCtx, witchId: PlayerId) =>
  ctx
    .alive()
    .filter((p) => p.id !== witchId)
    .map((p) => p.id);

export const witchStep: NightStepDef = {
  id: WITCH_STEP,
  order: 60,
  intro: () => ({ audioId: 'witch', sfx: 'witch' }),
  outro: () => ({ audioId: 'witch_end' }),
  canAct: (ctx) => {
    const p = potions(ctx);
    return witches(ctx).length > 0 && (p.heal || p.poison);
  },
  actors: (ctx) => witches(ctx).map((p) => p.id),
  timeoutMs: SETTINGS.nightStepTimeoutMs,
  actions: ['witch.decide'],

  handle(ctx, playerId, action) {
    if (action.type !== 'witch.decide') return 'notNow';
    const step = done(ctx);
    if (step.done) return 'alreadyDone';
    const p = potions(ctx);
    const night = currentNight(ctx);
    if (action.save) {
      if (!p.heal) return 'potionUsed';
      if (night.attack === null) return 'badTarget';
    }
    if (action.poison !== null) {
      if (!p.poison) return 'potionUsed';
      if (!poisonTargets(ctx, playerId).includes(action.poison)) return 'badTarget';
    }
    if (action.save && night.attack !== null) {
      night.shields.push(night.attack);
      p.heal = false;
      ctx.highlight(`Nuit ${night.number} : la sorcière a sauvé ${ctx.player(night.attack)?.name ?? '?'} avec sa potion de vie.`);
    }
    if (action.poison !== null) {
      night.kills.push({ id: action.poison, cause: 'poison' });
      p.poison = false;
      ctx.highlight(`Nuit ${night.number} : la sorcière a empoisonné ${ctx.player(action.poison)?.name ?? '?'}.`);
    }
    step.done = true;
    return null;
  },

  isComplete: (ctx) => done(ctx).done,
  onTimeout: () => {},

  privateView(ctx, viewerId) {
    if (!witches(ctx).some((w) => w.id === viewerId)) return null;
    const p = potions(ctx);
    const victim = currentNight(ctx).attack;
    return {
      witch: {
        victim,
        canHeal: p.heal && victim !== null,
        canPoison: p.poison,
        targets: poisonTargets(ctx, viewerId),
      },
    };
  },
};

export const sorciere: RoleDef = {
  id: 'sorciere',
  name: 'Sorcière',
  camp: 'village',
  power: 'Une potion de vie pour sauver la victime des loups, une potion de mort pour éliminer quelqu’un. Une fois chacune.',
  night: [witchStep],
  winCondition: VILLAGE_WIN,
};
