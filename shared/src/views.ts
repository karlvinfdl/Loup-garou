// Ce que chaque appareil reçoit : jamais le rôle ni les secrets des autres.

import type { DayState, Phase } from './state';
import type { CardId, DeathCause, GameEventId, GameOptions, PauseReason, PlayerId, RoleId, Winner } from './types';

export interface PublicPlayer {
  id: PlayerId;
  name: string;
  alive: boolean;
  /** A vu sa carte (pendant la découverte des cartes). */
  ready: boolean;
  /** Connu seulement pour les morts, l'idiot épargné, et pour tout le monde à la fin. */
  role: RoleId | null;
  /** Ne vote plus (idiot du village révélé). */
  noVote: boolean;
}

/** Message secret entre loups (seuls les loups vivants le voient). */
export interface WolfMessage {
  from: PlayerId;
  text: string;
}

/** Informations de nuit réservées au joueur qui agit (ou qui espionne). */
export interface NightPrivate {
  wolves?: { picks: Record<PlayerId, PlayerId>; targets: PlayerId[]; chat: WolfMessage[] };
  seer?: { target: PlayerId | null; role: RoleId | null; done: boolean; targets: PlayerId[] };
  /** Voyante « en vrai » : ce téléphone affiche sa propre carte, en silence. */
  shownCard?: RoleId;
  witch?: { victim: PlayerId | null; canHeal: boolean; canPoison: boolean; targets: PlayerId[] };
  cupid?: { targets: PlayerId[] };
  guardian?: { targets: PlayerId[]; lastProtected: PlayerId | null };
  whiteWolf?: { targets: PlayerId[] };
  raven?: { targets: PlayerId[] };
  /** Petite fille : premières lettres des prénoms visés par les loups (« … » si c'est elle). */
  spy?: { letters: string[] };
}

export interface MeView {
  id: PlayerId;
  name: string;
  role: RoleId | null;
  alive: boolean;
  ready: boolean;
  /** Les loups voient leurs complices. */
  teammates: PlayerId[];
  /** Les amoureux voient leur partenaire et son rôle. */
  lover: { id: PlayerId; name: string; role: RoleId } | null;
  notes: string[];
  night: NightPrivate | null;
  /** Le chasseur mort doit choisir sa cible. */
  mustShoot: boolean;
  canVote: boolean;
  /** undefined = pas encore voté ; null = « personne ». */
  myVote: PlayerId | null | undefined;
  /** Sa carte secrète, et si elle peut servir maintenant. */
  card: { id: CardId; usableNow: boolean } | null;
}

export interface CompositionView {
  wolves: number;
  specials: RoleId[];
  villagers: number;
  /** Avertissement d'équilibre, ou null. */
  warning: string | null;
}

/** Récapitulatif révélé à la fin de la partie. */
export interface EndRecap {
  players: Array<{
    id: PlayerId;
    name: string;
    role: RoleId;
    alive: boolean;
    death: { cause: DeathCause; night: number } | null;
  }>;
  /** Phrases sur les cartes secrètes (« Inès avait le piège depuis la nuit 2… »). */
  cards: string[];
  highlights: string[];
  lovers: PlayerId[];
}

export interface PlayerView {
  code: string;
  /** Heure du serveur, pour calculer les minuteurs côté téléphone. */
  serverNow: number;
  phase: Phase;
  players: PublicPlayer[];
  options: GameOptions;
  /** Composition prévue (salle d'attente seulement). */
  composition: CompositionView | null;
  nightNumber: number;
  subtitle: string | null;
  /** Corbeau, bâillon, lettres anonymes : public pendant la journée. */
  day: DayState | null;
  /** Temps de débat restant pendant une pause (coup de fusil). */
  debatePause: number | null;
  /** Partie en pause ; remaining = temps figé du minuteur affiché (null s'il n'y en a pas). */
  paused: { reason: PauseReason; remaining: number | null } | null;
  vote: { cast: number; total: number } | null;
  lastVote: { counts: Record<PlayerId, number>; eliminated: PlayerId | null; secret: boolean } | null;
  winner: Winner | null;
  recap: EndRecap | null;
  /** Événement surprise en cours (orage, fête…), ou null. */
  event: GameEventId | null;
  /** null pour l'appareil narrateur (il ne voit aucun secret). */
  me: MeView | null;
}
