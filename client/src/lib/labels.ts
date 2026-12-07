// Textes de l'interface (le narrateur, lui, est dans shared/narration.ts).

import type { Camp, DeathCause, PhaseName, Winner } from '@lg/shared';

export const PHASE_LABELS: Record<PhaseName, string> = {
  lobby: "Salle d'attente",
  reveal: 'Découverte des cartes',
  night: 'La nuit',
  dawn: "L'aube",
  hunter: 'Le chasseur',
  debate: 'Le débat',
  vote: 'Le vote',
  verdict: 'Le verdict',
  end: 'Fin de la partie',
};

export const WINNER_TEXT: Record<Winner, string> = {
  village: 'Le village a gagné !',
  loups: 'Les loups-garous ont gagné !',
  'loup-blanc': 'Le loup blanc a gagné seul !',
  amoureux: 'Les amoureux ont gagné !',
  personne: 'Égalité : personne ne survit.',
};

export const CAMP_LABELS: Record<Camp, string> = {
  village: 'Camp du village',
  loups: 'Camp des loups',
  solo: 'Seul contre tous',
};

export const DEATH_LABELS: Record<DeathCause, string> = {
  wolves: 'dévoré par les loups',
  poison: 'empoisonné',
  vote: 'éliminé par le village',
  hunter: 'abattu par le chasseur',
  grief: 'mort de chagrin',
  white_wolf: 'tué par le loup blanc',
  gun: 'abattu au fusil',
  trap: 'pris au piège',
};
