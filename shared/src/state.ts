// État complet d'une partie. Il reste sur le serveur : les joueurs ne reçoivent
// que leur vue filtrée (voir views.ts).

import type { NarrationId } from './narration';
import type {
  AmbientId,
  CardId,
  DeathCause,
  GameEventId,
  GameOptions,
  PauseReason,
  PlayerId,
  RoleId,
  SfxId,
  Winner,
} from './types';

export interface PlayerState {
  id: PlayerId;
  name: string;
  role: RoleId | null;
  alive: boolean;
  /** A appuyé sur « J'ai vu ma carte ». */
  ready: boolean;
  /** announced : le narrateur l'a annoncé (avant, les autres le voient encore vivant). */
  death: { cause: DeathCause; night: number; announced: boolean } | null;
}

export type PhaseName = 'lobby' | 'reveal' | 'night' | 'dawn' | 'hunter' | 'debate' | 'vote' | 'verdict' | 'end';

/**
 * intro : le narrateur annonce l'étape (rien n'est encore ouvert)
 * open  : les joueurs concernés peuvent agir
 * fake  : rôle mort ou sans action, on attend quand même (anti-triche)
 * outro : le narrateur conclut l'étape
 * done  : rien à faire, on attend la suite
 */
export type Stage = 'intro' | 'open' | 'fake' | 'outro' | 'done';

export interface Phase {
  name: PhaseName;
  stage: Stage;
  /** Étape de nuit en cours (ex. « wolves »). */
  step: string | null;
  /** Joueur qui doit agir (ex. le chasseur qui tire). */
  actor: PlayerId | null;
  /** Heure limite (ms depuis 1970), ou null. */
  deadline: number | null;
}

export interface NightState {
  number: number;
  steps: string[];
  current: number;
  /** Cible choisie par les loups. */
  attack: PlayerId | null;
  /** Joueurs protégés de l'attaque des loups cette nuit. */
  shields: PlayerId[];
  /** Autres morts de la nuit (potion de mort…). */
  kills: Array<{ id: PlayerId; cause: DeathCause }>;
  /** Mémoire de chaque étape de nuit, rangée par identifiant d'étape. */
  data: Record<string, unknown>;
}

/** Ce que le haut-parleur doit jouer : bruitage, puis voix (MP3 fixe ou synthèse). */
export interface NarrationCue {
  seq: number;
  /** Sous-titre affiché sur tous les téléphones. */
  text: string;
  audioId?: NarrationId;
  ttsText?: string;
  sfx?: SfxId;
  /** Bruitage joué juste après la voix (ex. applaudissements quand un loup meurt). */
  sfxAfter?: SfxId;
  /** Ambiance à lancer (null = couper). Absent = ne rien changer. */
  ambient?: AmbientId | null;
}

/** Ce qui se passe quand le narrateur a fini de parler. */
export type Next =
  | 'revealCheck'
  | 'nightSteps'
  | 'stepOpen'
  | 'stepNext'
  | 'afterDeaths'
  | 'hunterOpen'
  | 'debateOpen'
  | 'voteOpen'
  | 'debateResume'
  | 'none';

/** Carte secrète tenue par un joueur (une seule à la fois). */
export interface HeldCard {
  id: CardId;
  /** Nuit après laquelle il l'a reçue. */
  night: number;
}

/** Historique des cartes, révélé à la fin. */
export interface CardLogEntry {
  playerId: PlayerId;
  card: CardId;
  night: number;
  /** Ce qu'il en a fait, ou null s'il ne l'a jamais utilisée. */
  used: string | null;
}

/** Informations publiques de la journée. */
export interface DayState {
  /** Accusé du corbeau : 2 voix contre lui au prochain vote. */
  raven: PlayerId | null;
  /** Bâillonné jusqu'au vote. */
  gagged: PlayerId | null;
  letters: string[];
}

export interface Speech {
  queue: NarrationCue[];
  current: { seq: number; timeoutAt: number } | null;
  then: Next;
}

export interface GameState {
  code: string;
  options: GameOptions;
  players: PlayerState[];
  phase: Phase;
  night: NightState | null;
  /** Mémoire des rôles d'une nuit à l'autre (potions de la sorcière…). */
  roleData: Record<string, unknown>;
  /** Carnet privé de chaque joueur (visions de la voyante…). */
  notes: Record<PlayerId, string[]>;
  /** Joueurs morts qui doivent encore tirer (chasseur). */
  shooters: PlayerId[];
  /** Où aller une fois les morts annoncés. */
  afterDeaths: 'debate' | 'night' | 'debateResume';
  /** Temps de débat restant pendant une annonce (coup de fusil), sinon null. */
  debatePause: number | null;
  /** Partie en pause : minuteurs figés, actions refusées. speechDone = la réplique en cours s'est finie pendant la pause. */
  paused: { since: number; reason: PauseReason; speechDone: boolean } | null;
  day: DayState | null;
  cards: Record<PlayerId, HeldCard>;
  cardLog: CardLogEntry[];
  /** Pièges posés : actifs la nuit indiquée. */
  traps: Array<{ target: PlayerId; by: PlayerId; night: number }>;
  /** Joueurs vivants dont le rôle est public (idiot épargné). */
  revealed: PlayerId[];
  /** Moments forts, racontés à la fin. */
  highlights: string[];
  vote: { ballots: Record<PlayerId, PlayerId | null> } | null;
  /** secret : vote dans le brouillard, les voix ne sont pas montrées. */
  lastVote: { counts: Record<PlayerId, number>; eliminated: PlayerId | null; secret: boolean } | null;
  debateWarned: boolean;
  speech: Speech | null;
  /** Réplique (seq) → joueur dont la mort devient publique quand elle est jouée. */
  pendingReveals: Record<number, PlayerId>;
  seq: number;
  subtitle: string | null;
  /** Dernière variante dite pour chaque réplique : on ne la répète pas la fois suivante. */
  lastLines: Record<string, string>;
  /** Événement surprise en cours (public), ou null. */
  event: GameEventId | null;
  winner: Winner | null;
}
