// Codes d'erreur renvoyés par le moteur, avec un message simple pour le joueur.

export const ERRORS = {
  notNarrator: 'Seul l’appareil narrateur peut faire ça.',
  notInLobby: 'La partie a déjà commencé.',
  nameEmpty: 'Écris ton prénom.',
  nameTooLong: 'Ce prénom est trop long.',
  nameTaken: 'Ce prénom est déjà pris dans la partie.',
  idTaken: 'Ce joueur est déjà dans la partie.',
  gameFull: 'La partie est pleine.',
  unknownPlayer: 'Joueur inconnu.',
  badOption: 'Réglage invalide.',
  tooFewPlayers: 'Il manque des joueurs pour lancer la partie.',
  tooManyPlayers: 'Il y a trop de joueurs.',
  badComposition: 'Trop de rôles spéciaux et de loups pour ce nombre de joueurs.',
  noWolf: 'Il faut au moins un loup.',
  tooManyWolves: 'Trop de loups : ils auraient gagné avant même la première nuit.',
  notNow: 'Ce n’est pas le moment.',
  paused: 'La partie est en pause.',
  notYourTurn: 'Ce n’est pas à toi d’agir.',
  dead: 'Tu es mort : tu regardes en silence.',
  badTarget: 'Cible impossible.',
  alreadyDone: 'C’est déjà fait.',
  potionUsed: 'Cette potion est déjà utilisée.',
  sameAsLastNight: 'Tu ne peux pas protéger la même personne deux nuits de suite.',
  idiotNoVote: 'L’idiot du village ne vote plus.',
  noCard: 'Tu n’as pas de carte à utiliser.',
  cardNotNow: 'Cette carte ne s’utilise pas maintenant.',
  wolfCantUse: 'Un loup ne peut pas se servir de cette carte.',
  chatFull: 'Vous avez assez parlé pour cette nuit.',
  badMessage: 'Écris un message de 1 à 140 caractères.',
  notEnded: 'La partie n’est pas terminée.',
  // Connexion et salles
  roomNotFound: 'Aucune partie avec ce code.',
  badToken: 'Ta place dans cette partie n’existe plus.',
  badRequest: 'Demande invalide.',
  notInRoom: 'Tu n’es dans aucune partie.',
  tooManyBots: 'Pas plus de robots.',
  noBot: 'Il n’y a pas de robot à retirer.',
  serverFull: 'Le serveur est plein, réessaie plus tard.',
} as const;

export type ErrorCode = keyof typeof ERRORS;

export type Result = { ok: true } | { ok: false; error: ErrorCode; message: string };

export const ok = (): Result => ({ ok: true });
export const fail = (error: ErrorCode): Result => ({ ok: false, error, message: ERRORS[error] });
