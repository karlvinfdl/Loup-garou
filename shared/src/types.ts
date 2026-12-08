// Types communs au serveur et au client.

export type PlayerId = string;

/** Tous les rôles prévus par le brief (les noms collent aux images : cards/{id}.webp). */
export type RoleId =
  | 'loup'
  | 'loup-blanc'
  | 'voyante'
  | 'sorciere'
  | 'chasseur'
  | 'villageois'
  | 'petite-fille'
  | 'cupidon'
  | 'chaperon-rouge'
  | 'salvateur'
  | 'idiot'
  | 'ancien'
  | 'corbeau';

export type Camp = 'village' | 'loups' | 'solo';

/** Qui a gagné la partie. */
export type Winner = 'village' | 'loups' | 'loup-blanc' | 'amoureux' | 'personne';

export type SfxId =
  | 'amb_night'
  | 'amb_day'
  | 'snore'
  | 'howl'
  | 'growl'
  | 'seer'
  | 'witch'
  | 'rooster'
  | 'bell'
  | 'reload'
  | 'gunshot'
  | 'drumroll'
  | 'card'
  | 'village_win'
  | 'wolves_win'
  | 'cry'
  | 'cheer'
  | 'cupid'
  | 'guardian'
  | 'raven';

export type AmbientId = 'amb_night' | 'amb_day';

export type SeerMode = 'phone' | 'real';
export type SecretCardsMode = 'none' | 'screen';
export type DebateMinutes = 1 | 2 | 3 | 5;

export interface GameOptions {
  debateMinutes: DebateMinutes;
  seerMode: SeerMode;
  secretCards: SecretCardsMode;
  /** Nombre de loups simples choisi par l'hôte ; null = suggestion automatique. */
  wolves: number | null;
  /** Rôles spéciaux cochés par l'hôte ; null = suggestion automatique. */
  specialRoles: RoleId[] | null;
  /** Le narrateur explique les règles et les personnages de la partie après l'histoire du début. */
  explainRules: boolean;
  /** Événements surprises (orage, fête, éclipse…) qui changent une nuit ou une journée. */
  events: boolean;
}

/** Événements surprises annoncés par le narrateur (réglage « Événements surprises »). */
export type GameEventId = 'eclipse' | 'orage' | 'fete' | 'brouillard' | 'rumeur';

export type DeathCause = 'wolves' | 'poison' | 'vote' | 'hunter' | 'grief' | 'white_wolf' | 'gun' | 'trap';

/** Cartes secrètes (les noms collent aux images : items/{id}.webp). */
export type CardId =
  | 'fusil'
  | 'protection'
  | 'chouette'
  | 'double'
  | 'baillon'
  | 'lettre'
  | 'piege'
  | 'amulette'
  | 'somnambule'
  | 'deguisement';

/** Actions qu'un joueur envoie depuis son téléphone. */
export type Action =
  | { type: 'ready' }
  | { type: 'wolves.pick'; target: PlayerId }
  | { type: 'wolves.chat'; text: string }
  | { type: 'seer.look'; target: PlayerId }
  | { type: 'seer.done' }
  | { type: 'witch.decide'; save: boolean; poison: PlayerId | null }
  | { type: 'hunter.shoot'; target: PlayerId }
  | { type: 'vote'; target: PlayerId | null }
  | { type: 'cupid.pick'; a: PlayerId; b: PlayerId }
  | { type: 'guardian.protect'; target: PlayerId }
  | { type: 'whiteWolf.pick'; target: PlayerId | null }
  | { type: 'raven.pick'; target: PlayerId | null }
  | { type: 'card.use'; target?: PlayerId; message?: string };

/** Boutons de l'appareil narrateur pendant le débat. */
export type NarratorAction =
  | { type: 'debate.addTime' }
  | { type: 'debate.skip' }
  | { type: 'pause' }
  | { type: 'resume' };

/** Pourquoi la partie est en pause : bouton du narrateur, ou narrateur déconnecté trop longtemps. */
export type PauseReason = 'narrator' | 'disconnect';

export type ActionType = Action['type'];
