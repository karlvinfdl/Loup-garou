// Loup-garou : chaque nuit, la meute choisit une victime ensemble.

import { SETTINGS } from '../settings';
import { pickRandom } from '../random';
import type { ErrorCode } from '../errors';
import type { PlayerId } from '../types';
import type { WolfMessage } from '../views';
import type { NightStepDef, RoleCtx, RoleDef } from './types';
import { WOLVES_WIN } from './win';
import { currentNight } from './util';

export const WOLVES_STEP = 'wolves';

interface WolvesData {
  picks: Record<PlayerId, PlayerId>;
  /** Messages secrets de la meute pendant son tour (effacés à la nuit suivante). */
  chat: WolfMessage[];
}

const data = (ctx: RoleCtx) => ctx.stepData<WolvesData>(WOLVES_STEP, () => ({ picks: {}, chat: [] }));
const pack = (ctx: RoleCtx) => ctx.alive().filter((p) => ctx.isWolfPack(p.id));
const preys = (ctx: RoleCtx) =>
  ctx
    .alive()
    .filter((p) => !ctx.isWolfPack(p.id))
    .map((p) => p.id);

/** Un loup écrit à la meute ; le message ne va qu'aux loups vivants (voir privateView). */
function sendChat(ctx: RoleCtx, playerId: PlayerId, raw: string): ErrorCode | null {
  const text = raw.replace(/\s+/g, ' ').trim();
  if (text.length === 0 || text.length > SETTINGS.wolfChatMaxLength) return 'badMessage';
  const d = data(ctx);
  if (d.chat.length >= SETTINGS.wolfChatMaxMessages) return 'chatFull';
  d.chat = [...d.chat, { from: playerId, text }];
  return null;
}

export const wolvesStep: NightStepDef = {
  id: WOLVES_STEP,
  order: 30,
  intro: () => ({ audioId: 'wolves', sfx: 'howl' }),
  outro: () => ({ audioId: 'wolves_end', sfx: 'growl' }),
  canAct: (ctx) => pack(ctx).length > 0 && preys(ctx).length > 0,
  actors: (ctx) => pack(ctx).map((p) => p.id),
  timeoutMs: SETTINGS.wolvesTimeoutMs,
  actions: ['wolves.pick', 'wolves.chat'],

  handle(ctx, playerId, action) {
    if (action.type === 'wolves.chat') return sendChat(ctx, playerId, action.text);
    if (action.type !== 'wolves.pick') return 'notNow';
    if (!preys(ctx).includes(action.target)) return 'badTarget';
    const d = data(ctx);
    d.picks[playerId] = action.target;
    // Validation quand tous les loups vivants sont d'accord.
    const choices = pack(ctx).map((w) => d.picks[w.id]);
    if (choices.every((c) => c === action.target)) {
      currentNight(ctx).attack = action.target;
    }
    return null;
  },

  isComplete: (ctx) => currentNight(ctx).attack !== null,

  onTimeout(ctx) {
    // Pas d'accord au bout du temps : au hasard parmi leurs choix (ou parmi les proies).
    const valid = preys(ctx);
    const choices = Object.values(data(ctx).picks).filter((t) => valid.includes(t));
    currentNight(ctx).attack = pickRandom(choices.length > 0 ? choices : valid, ctx.rng) ?? null;
  },

  privateView(ctx, viewerId) {
    if (pack(ctx).some((w) => w.id === viewerId)) {
      return { wolves: { picks: { ...data(ctx).picks }, targets: preys(ctx), chat: [...data(ctx).chat] } };
    }
    // Petite fille : elle entrevoit la première lettre des prénoms visés (« … » si c'est elle).
    const viewer = ctx.player(viewerId);
    if (viewer?.alive && viewer.role === 'petite-fille') {
      const targets = [...new Set(Object.values(data(ctx).picks))];
      const letters = targets.map((t) =>
        t === viewerId ? '…' : (ctx.player(t)?.name.charAt(0).toLocaleUpperCase('fr') ?? '?'),
      );
      return { spy: { letters } };
    }
    return null;
  },
};

export const loup: RoleDef = {
  id: 'loup',
  name: 'Loup-garou',
  camp: 'loups',
  power: 'Chaque nuit, avec les autres loups, tu choisis une victime. Le jour, fais-toi passer pour un villageois.',
  wolfPack: true,
  night: [wolvesStep],
  winCondition: WOLVES_WIN,
};
