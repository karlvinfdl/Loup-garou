// Codes d'erreur renvoyés par le moteur, avec un message simple pour le joueur.

export const ERRORS = {
  notHost: 'Seul l’hôte peut faire ça.',
  notInLobby: 'La partie a déjà commencé.',
  nameEmpty: 'Écris ton prénom.',
  nameTooLong: 'Ce prénom est trop long.',
  nameTaken: 'Ce prénom est déjà pris dans la partie.',
  idTaken: 'Ce joueur est déjà dans la partie.',
  gameFull: 'La partie est pleine.',
  unknownPlayer: 'Joueur inconnu.',
  cannotKickHost: 'L’hôte ne peut pas se retirer lui-même.',
  badOption: 'Réglage invalide.',
  tooFewPlayers: 'Il manque des joueurs pour lancer la partie.',
  tooManyPlayers: 'Il y a trop de joueurs.',
  badComposition: 'Trop de rôles spéciaux et de loups pour ce nombre de joueurs.',
  noWolf: 'Il faut au moins un loup.',
  tooManyWolves: 'Trop de loups : ils auraient gagné avant même la première nuit.',
  notNow: 'Ce n’est pas le moment.',
  notYourTurn: 'Ce n’est pas à toi d’agir.',
  dead: 'Tu es mort : tu regardes en silence.',
  badTarget: 'Cible impossible.',
  alreadyDone: 'C’est déjà fait.',
  potionUsed: 'Cette potion est déjà utilisée.',
} as const;

export type ErrorCode = keyof typeof ERRORS;

export type Result = { ok: true } | { ok: false; error: ErrorCode; message: string };

export const ok = (): Result => ({ ok: true });
export const fail = (error: ErrorCode): Result => ({ ok: false, error, message: ERRORS[error] });
