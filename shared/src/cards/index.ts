// Cartes secrètes (section 6 du brief) : un objet par carte.
// Le moteur tire une carte chaque matin pour un joueur vivant qui n'en a pas.
// Une carte utilisée devient publique par son effet ; tout est révélé à la fin.

import type { ErrorCode } from '../errors';
import { ROLE_NAMES } from '../roles/names';
import type { RoleCtx } from '../roles/types';
import type { PlayerState } from '../state';
import type { CardId, PlayerId, RoleId } from '../types';

/** Quand la carte sert : pendant le débat, le jour quand on veut, toute seule, ou dès la réception. */
export type CardWhen = 'debate' | 'day' | 'auto' | 'receive';

export interface CardUse {
  target?: PlayerId;
  message?: string;
}

/** Ce que l'utilisation produit ; le moteur s'occupe de l'annonce et des morts. */
export type CardEffect =
  | { kind: 'kill'; target: PlayerId }
  | { kind: 'gag'; target: PlayerId }
  | { kind: 'letter'; message: string }
  | { kind: 'trap'; target: PlayerId }
  | { kind: 'note'; text: string };

export interface CardDef {
  id: CardId;
  name: string;
  /** Effet en une phrase (affiché sur la carte). */
  effect: string;
  /** Poids dans le tirage au sort. */
  weight: number;
  when: CardWhen;
  needsTarget: boolean;
  needsMessage?: boolean;
  /** Utilisation volontaire : erreur, ou effets + phrase pour le récapitulatif. */
  onUse?(ctx: RoleCtx, holder: PlayerState, use: CardUse): ErrorCode | { effects: CardEffect[]; log: string };
  /** Effet immédiat à la réception (la carte est alors consommée) ; renvoie la phrase du récapitulatif. */
  onReceive?(ctx: RoleCtx, holder: PlayerState): string;
  /** Survit à la prochaine attaque des loups. */
  protects?: boolean;
  /** Poids de sa voix au prochain vote. */
  voteWeight?: number;
  /** Tué par les loups : révèle le prénom d'un loup. */
  revealsWolf?: boolean;
  /** Ce que la voyante voit à la place du vrai rôle. */
  onSeen?(realRole: RoleId, isWolf: boolean): RoleId;
  /** Seule carte qu'un loup peut recevoir. */
  forWolves?: boolean;
  /** Un loup ne peut pas s'en servir (ex. un villageois devenu loup qui garde son fusil). */
  humansOnly?: boolean;
}

export const LETTER_MAX = 140;

const INSULTS = [
  'connard',
  'connasse',
  'conne',
  'con',
  'salope',
  'salaud',
  'pute',
  'putain',
  'enculé',
  'encule',
  'bâtard',
  'batard',
  'nique',
  'niquer',
  'fdp',
  'pd',
  'pédé',
  'merde',
  'abruti',
  'débile',
  'tg',
];
const INSULT_RE = new RegExp(`(^|[^\\p{L}])(${INSULTS.join('|')})(?=$|[^\\p{L}])`, 'giu');

/** Remplace les insultes par des étoiles. */
export function cleanLetter(raw: string): string {
  return raw
    .replace(/\s+/g, ' ')
    .trim()
    .replace(INSULT_RE, (_m, before: string, word: string) => `${before}${'*'.repeat(word.length)}`);
}

const aliveTarget = (ctx: RoleCtx, holder: PlayerState, use: CardUse): PlayerState | ErrorCode => {
  const target = use.target ? ctx.player(use.target) : undefined;
  if (!target || !target.alive || target.id === holder.id) return 'badTarget';
  return target;
};

const CARD_LIST: CardDef[] = [
  {
    id: 'fusil',
    name: 'Fusil',
    effect: 'Pendant le débat, abats un joueur. Tout le monde saura que c’est toi.',
    weight: 3,
    when: 'debate',
    needsTarget: true,
    humansOnly: true,
    onUse(ctx, holder, use) {
      if (ctx.isWolfPack(holder.id)) return 'wolfCantUse';
      const target = aliveTarget(ctx, holder, use);
      if (typeof target === 'string') return target;
      return { effects: [{ kind: 'kill', target: target.id }], log: `a abattu ${target.name} avec le fusil` };
    },
  },
  {
    id: 'protection',
    name: 'Potion de protection',
    effect: 'Tu survis à la prochaine attaque des loups.',
    weight: 3,
    when: 'auto',
    needsTarget: false,
    protects: true,
  },
  {
    id: 'chouette',
    name: 'Œil de chouette',
    effect: 'Le jour, quand tu veux : découvre le prénom d’un joueur vivant qui n’est pas un loup.',
    weight: 3,
    when: 'day',
    needsTarget: false,
    onUse(ctx, holder) {
      const innocents = ctx.alive().filter((p) => p.id !== holder.id && !ctx.isWolfPack(p.id));
      const pick = innocents[Math.floor(ctx.rng() * innocents.length)];
      if (!pick) return 'badTarget';
      return {
        effects: [{ kind: 'note', text: `Œil de chouette : ${pick.name} n’est pas un loup.` }],
        log: `a appris que ${pick.name} n’était pas un loup`,
      };
    },
  },
  {
    id: 'double',
    name: 'Bulletin double',
    effect: 'Ta voix compte double au prochain vote.',
    weight: 2,
    when: 'auto',
    needsTarget: false,
    voteWeight: 2,
  },
  {
    id: 'baillon',
    name: 'Bâillon',
    effect: 'Pendant le débat, un joueur ne peut plus parler jusqu’au vote.',
    weight: 2,
    when: 'debate',
    needsTarget: true,
    onUse(ctx, holder, use) {
      const target = aliveTarget(ctx, holder, use);
      if (typeof target === 'string') return target;
      return { effects: [{ kind: 'gag', target: target.id }], log: `a bâillonné ${target.name}` };
    },
  },
  {
    id: 'lettre',
    name: 'Lettre anonyme',
    effect: 'Pendant le débat, envoie un message anonyme lu par le narrateur.',
    weight: 2,
    when: 'debate',
    needsTarget: false,
    needsMessage: true,
    onUse(_ctx, _holder, use) {
      const message = cleanLetter(use.message ?? '');
      if (message.length === 0 || message.length > LETTER_MAX) return 'badMessage';
      return { effects: [{ kind: 'letter', message }], log: `a envoyé une lettre anonyme : « ${message} »` };
    },
  },
  {
    id: 'piege',
    name: 'Piège à loup',
    effect: 'Pendant le débat, piège un joueur : si les loups l’attaquent la nuit suivante, il survit et un loup meurt.',
    weight: 2,
    when: 'debate',
    needsTarget: true,
    onUse(ctx, _holder, use) {
      const target = use.target ? ctx.player(use.target) : undefined;
      if (!target || !target.alive) return 'badTarget';
      return { effects: [{ kind: 'trap', target: target.id }], log: `a posé un piège devant ${target.name}` };
    },
  },
  {
    id: 'amulette',
    name: 'Amulette',
    effect: 'Si les loups te dévorent, le prénom d’un loup est révélé.',
    weight: 2,
    when: 'auto',
    needsTarget: false,
    revealsWolf: true,
  },
  {
    id: 'somnambule',
    name: 'Somnambule',
    effect: 'Carte piège : ton rôle a été montré en secret à un autre joueur.',
    weight: 2,
    when: 'receive',
    needsTarget: false,
    onReceive(ctx, holder) {
      const others = ctx.alive().filter((p) => p.id !== holder.id);
      const witness = others[Math.floor(ctx.rng() * others.length)];
      if (!witness || !holder.role) return 'n’a rien révélé (personne d’autre en vie)';
      ctx.note(witness.id, `Somnambule : tu as vu que ${holder.name} est ${ROLE_NAMES[holder.role]}.`);
      return `a montré son rôle à ${witness.name} en dormant`;
    },
  },
  {
    id: 'deguisement',
    name: 'Déguisement',
    effect: 'Si la voyante te regarde, elle voit le camp inverse.',
    weight: 3,
    when: 'auto',
    needsTarget: false,
    onSeen: (_role, isWolf) => (isWolf ? 'villageois' : 'loup'),
    forWolves: true,
  },
];

export const CARDS: Readonly<Record<CardId, CardDef>> = Object.fromEntries(
  CARD_LIST.map((c) => [c.id, c]),
) as Record<CardId, CardDef>;

export const CARD_IDS: ReadonlyArray<CardId> = CARD_LIST.map((c) => c.id);

/**
 * Tirage pondéré d'une carte (le « poids » de la table du brief).
 * Un loup ne tire que parmi les cartes faites pour lui (le déguisement).
 */
export function drawCardId(rng: () => number, forWolf = false): CardId {
  const pool = forWolf ? CARD_LIST.filter((c) => c.forWolves) : CARD_LIST;
  const total = pool.reduce((sum, c) => sum + c.weight, 0);
  let roll = rng() * total;
  for (const card of pool) {
    roll -= card.weight;
    if (roll < 0) return card.id;
  }
  return pool[pool.length - 1]!.id;
}
