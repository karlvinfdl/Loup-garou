// Tous les chiffres du jeu au même endroit : valeurs de départ, à régler en jouant.

export const SETTINGS = {
  minPlayers: 5,
  maxPlayers: 18,
  nameMaxLength: 20,

  /** Si le haut-parleur ne répond pas « narration terminée », on continue quand même. */
  narrationTimeoutMs: 15_000,

  /** Anti-triche : un rôle vivant sans action est quand même narré, avec une attente au hasard (un rôle dont la mort est annoncée n'est plus appelé). */
  fakeTurnMinMs: 6_000,
  fakeTurnMaxMs: 10_000,

  wolvesTimeoutMs: 90_000,
  /** Voyante, sorcière… : temps maximum avant de passer au rôle suivant. */
  nightStepTimeoutMs: 60_000,
  /** Le chasseur doit tirer : sinon cible au hasard. */
  hunterTimeoutMs: 60_000,
  /** Après ce délai, ceux qui n'ont pas voté sont comptés comme « personne ». */
  voteTimeoutMs: 120_000,

  debateWarningMs: 30_000,
  debateAddMs: 30_000,
  defaultDebateMinutes: 2,
} as const;

export const DEBATE_MINUTES = [1, 2, 3, 5] as const;
