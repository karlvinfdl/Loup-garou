import type { NightState } from '../state';
import type { RoleCtx } from './types';

/** La nuit en cours. Une étape de nuit n'est jamais appelée hors de la nuit. */
export function currentNight(ctx: RoleCtx): NightState {
  const night = ctx.state.night;
  if (!night) throw new Error('Étape de nuit appelée en dehors de la nuit');
  return night;
}
