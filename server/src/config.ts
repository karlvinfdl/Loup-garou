// Réglages du serveur (pas des règles du jeu : celles-ci sont dans shared/src/settings.ts).

function readPort(raw: string | undefined): number {
  const port = Number(raw ?? 3001);
  if (!Number.isInteger(port) || port <= 0 || port > 65_535) throw new Error(`PORT invalide : ${raw}`);
  return port;
}

export const SERVER_CONFIG = {
  port: readPort(process.env.PORT),
  /** Nombre maximum de parties en même temps sur le serveur. */
  maxRooms: 200,
  maxBots: 10,
  /** Une partie terminée est supprimée 2 h après la fin. */
  endedRoomTtlMs: 2 * 60 * 60_000,
  /** Une partie sans aucune activité est supprimée au bout de 6 h. */
  idleRoomTtlMs: 6 * 60 * 60_000,
  /** Fréquence des minuteurs et des robots. */
  tickMs: 500,
  /** Narrateur déconnecté plus longtemps que ça : la partie se met en pause. */
  narratorGraceMs: 30_000,
  botMinDelayMs: 2_000,
  botMaxDelayMs: 5_000,
  /** Lettres du code de partie (sans I ni O, qu'on confond avec 1 et 0). */
  codeAlphabet: 'ABCDEFGHJKLMNPQRSTUVWXYZ',
  codeLength: 4,
  /** Taille maximum d'un message reçu d'un téléphone. */
  maxMessageBytes: 10_000,
  /** Anti-inondation : au plus rateMaxEvents messages par téléphone toutes les rateWindowMs. */
  rateWindowMs: 5_000,
  rateMaxEvents: 40,
} as const;

export const BOT_NAMES = [
  'Robot Léon',
  'Robot Maya',
  'Robot Tom',
  'Robot Inès',
  'Robot Sam',
  'Robot Zoé',
  'Robot Hugo',
  'Robot Lou',
  'Robot Nina',
  'Robot Paul',
] as const;
