// Contrat d'un rôle. Ajouter un rôle = ajouter un fichier qui respecte ce contrat,
// sans toucher au moteur.

import type { NarrationId } from '../narration';
import type { GameState, PlayerState } from '../state';
import type { NightPrivate } from '../views';
import type { Action, Camp, CardId, DeathCause, PlayerId, RoleId, SfxId, Winner } from '../types';
import type { ErrorCode } from '../errors';

/** Outils que le moteur prête aux rôles pendant une action. `state` est une copie modifiable. */
export interface RoleCtx {
  readonly state: GameState;
  readonly now: number;
  rng(): number;
  player(id: PlayerId): PlayerState | undefined;
  alive(): PlayerState[];
  aliveWithRole(...roles: RoleId[]): PlayerState[];
  /** Le joueur joue avec la meute (il voit les loups et vote avec eux). */
  isWolfPack(id: PlayerId): boolean;
  /** Mémoire de l'étape de nuit en cours, créée au premier appel. */
  stepData<T>(stepId: string, init: () => T): T;
  /** Mémoire durable d'un rôle (d'une nuit à l'autre). */
  roleData<T>(key: string, init: () => T): T;
  /** Moment fort raconté à la fin de la partie. */
  highlight(text: string): void;
  /** Ajoute une ligne au carnet privé d'un joueur. */
  note(id: PlayerId, text: string): void;
  /** Rôle que la voyante voit (la carte Déguisement le change). */
  seenRole(id: PlayerId): RoleId;
  /** Carte secrète que tient un joueur, ou null. */
  cardOf(id: PlayerId): CardId | null;
  /** Les deux amoureux, ou null. */
  lovers(): [PlayerId, PlayerId] | null;
}

export interface NarrationLine {
  audioId: NarrationId;
  sfx?: SfxId;
}

export interface NightStepDef {
  id: string;
  /** Ordre dans la nuit : plus petit = plus tôt. */
  order: number;
  intro(ctx: RoleCtx): NarrationLine;
  outro(ctx: RoleCtx): NarrationLine | NarrationLine[];
  /** Cette étape existe-t-elle cette nuit ? (ex. Cupidon : nuit 1 seulement) */
  activeTonight?(ctx: RoleCtx): boolean;
  /** Quelqu'un de vivant a-t-il quelque chose à faire ? Sinon : attente anti-triche. */
  canAct(ctx: RoleCtx): boolean;
  /** Joueurs qui peuvent envoyer une action pendant cette étape. */
  actors(ctx: RoleCtx): PlayerId[];
  timeoutMs: number;
  /** Actions que cette étape accepte. */
  actions: ReadonlyArray<Action['type']>;
  /** Applique une action ; renvoie un code d'erreur ou null si tout va bien. */
  handle(ctx: RoleCtx, playerId: PlayerId, action: Action): ErrorCode | null;
  isComplete(ctx: RoleCtx): boolean;
  /** Temps écoulé : décider à la place des joueurs. */
  onTimeout(ctx: RoleCtx): void;
  privateView?(ctx: RoleCtx, viewerId: PlayerId): NightPrivate | null;
}

/** Effet de la mort d'un joueur. */
export type DeathEffect = { kind: 'shoot' };

export interface WinConditionDef {
  winner: Winner;
  /** Plus petit = vérifié en premier. */
  priority: number;
  check(ctx: RoleCtx): boolean;
}

export interface RoleDef {
  id: RoleId;
  name: string;
  camp: Camp;
  /** Pouvoir en une phrase (affiché sur la carte). */
  power: string;
  /** Joue avec les loups (voit la meute, participe au choix de la victime). */
  wolfPack?: boolean;
  night?: ReadonlyArray<NightStepDef>;
  onDeath?(ctx: RoleCtx, player: PlayerState, cause: DeathCause): DeathEffect[];
  /** Les loups attaquent ce joueur : true = il survit (Ancien, Chaperon rouge). */
  onAttacked?(ctx: RoleCtx, player: PlayerState): boolean;
  /** Le village vote contre ce joueur : true = il est épargné (Idiot). */
  onVotedOut?(ctx: RoleCtx, player: PlayerState): boolean;
  /** Après chaque mort dans la partie : morts en chaîne (chagrin des amoureux). */
  afterAnyDeath?(ctx: RoleCtx, dead: PlayerState): Array<{ id: PlayerId; cause: DeathCause }>;
  winCondition?: WinConditionDef;
  /** Conditions de victoire en plus (amoureux…). */
  extraWins?: ReadonlyArray<WinConditionDef>;
}
