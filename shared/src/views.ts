// Ce que chaque téléphone reçoit : jamais le rôle ni les secrets des autres.

import type { Phase } from './state';
import type { GameOptions, PlayerId, RoleId, Winner } from './types';

export interface PublicPlayer {
  id: PlayerId;
  name: string;
  alive: boolean;
  isHost: boolean;
  /** A vu sa carte (pendant la découverte des cartes). */
  ready: boolean;
  /** Connu seulement pour les morts, et pour tout le monde à la fin. */
  role: RoleId | null;
}

/** Informations de nuit réservées au joueur qui agit. */
export interface NightPrivate {
  wolves?: { picks: Record<PlayerId, PlayerId>; targets: PlayerId[] };
  seer?: { target: PlayerId | null; role: RoleId | null; done: boolean; targets: PlayerId[] };
  /** Voyante « en vrai » : ce téléphone affiche sa propre carte, en silence. */
  shownCard?: RoleId;
  witch?: { victim: PlayerId | null; canHeal: boolean; canPoison: boolean; targets: PlayerId[] };
}

export interface MeView {
  id: PlayerId;
  name: string;
  role: RoleId | null;
  alive: boolean;
  ready: boolean;
  /** Les loups voient leurs complices. */
  teammates: PlayerId[];
  notes: string[];
  night: NightPrivate | null;
  /** Le chasseur mort doit choisir sa cible. */
  mustShoot: boolean;
  /** undefined = pas encore voté ; null = « personne ». */
  myVote: PlayerId | null | undefined;
}

export interface CompositionView {
  wolves: number;
  specials: RoleId[];
  villagers: number;
  /** Avertissement d'équilibre, ou null. */
  warning: string | null;
}

export interface PlayerView {
  code: string;
  /** Heure du serveur, pour calculer les minuteurs côté téléphone. */
  serverNow: number;
  hostId: PlayerId;
  phase: Phase;
  players: PublicPlayer[];
  options: GameOptions;
  /** Composition prévue (salle d'attente seulement). */
  composition: CompositionView | null;
  nightNumber: number;
  subtitle: string | null;
  vote: { cast: number; total: number } | null;
  lastVote: { counts: Record<PlayerId, number>; eliminated: PlayerId | null } | null;
  winner: Winner | null;
  /** null si ce joueur n'est pas dans la partie. */
  me: MeView | null;
}
