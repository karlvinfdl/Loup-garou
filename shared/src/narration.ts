// Textes du narrateur (section 8 du brief).
// Les répliques fixes sont générées à l'avance en MP3 (client/public/audio/{id}.mp3).
// Les répliques dynamiques (avec prénoms) passent par /api/tts.

import type { RoleId } from './types';

export const NARRATION = {
  prologue_1:
    'Il était une fois, au creux d’une vallée paisible, un petit village. Le soir, les cheminées fumaient, les enfants jouaient sur la place, et chacun dormait sur ses deux oreilles.',
  prologue_2:
    'Mais depuis quelques nuits, des hurlements montent de la forêt. Et certains villageois ne sont plus tout à fait ce qu’ils prétendent être.',
  prologue_3: 'Bienvenue à Brumeval. La partie commence. Préparez-vous.',
  intro: 'Chacun va découvrir sa carte en secret. Ne montrez votre écran à personne.',
  night_1: 'La nuit tombe sur le village. Tout le monde ferme les yeux.',
  night_2: 'Le soleil disparaît derrière la forêt. Le village s’endort.',
  night_3: 'Une nouvelle nuit commence. Fermez les yeux.',
  phone_up: 'Posez votre téléphone écran vers le haut devant vous, puis fermez les yeux.',
  cupid: 'Cupidon se réveille. Il choisit deux amoureux.',
  cupid_end: 'Cupidon se rendort.',
  lovers: 'Les amoureux regardent discrètement leur téléphone pour découvrir leur partenaire.',
  guardian: 'Le salvateur se réveille. Il choisit qui protéger cette nuit.',
  guardian_end: 'Le salvateur se rendort.',
  wolves: 'Les loups-garous se réveillent et choisissent leur victime sur leur téléphone.',
  wolves_end: 'Les loups-garous ont fait leur choix. Ils se rendorment.',
  white_wolf: 'Le loup blanc se réveille. Il peut dévorer un autre loup.',
  white_wolf_end: 'Le loup blanc se rendort.',
  seer: 'La voyante se réveille. Elle choisit un joueur dont elle veut connaître le rôle.',
  seer_real:
    'La voyante se réveille. Elle choisit un joueur sur son téléphone, puis ouvre les yeux et regarde le téléphone de ce joueur.',
  seer_end: 'La voyante se rendort.',
  witch: 'La sorcière se réveille. Elle découvre la victime de cette nuit.',
  witch_end: 'La sorcière se rendort.',
  raven: 'Le corbeau se réveille. Il peut accuser un joueur.',
  raven_end: 'Le corbeau se rendort.',
  day_1: 'Le jour se lève sur le village. Tout le monde ouvre les yeux.',
  day_2: 'Le coq chante. Réveillez-vous, villageois.',
  day_3: 'Le soleil se lève. Ouvrez les yeux.',
  no_death_1: 'Miracle. Personne n’est mort cette nuit.',
  no_death_2: 'Le village se réveille au complet ce matin.',
  card: 'Un joueur reçoit une carte secrète. Regardez discrètement votre téléphone.',
  protection_used: 'Une potion de protection a sauvé quelqu’un cette nuit.',
  trap_used: 'Un loup est tombé dans un piège à loup cette nuit ! Sa victime a survécu.',
  debate_1: 'Villageois, vous avez une minute pour débattre. Qui est le loup ?',
  debate_2: 'Villageois, vous avez deux minutes pour débattre. Qui est le loup ?',
  debate_3: 'Villageois, vous avez trois minutes pour débattre. Qui est le loup ?',
  debate_5: 'Villageois, vous avez cinq minutes pour débattre. Qui est le loup ?',
  debate_30: 'Plus que trente secondes.',
  vote: 'Le temps est écoulé. Votez sur votre téléphone.',
  no_vote: 'Égalité. Le village n’élimine personne aujourd’hui.',
  hunter: 'Le chasseur est mort. Dans un dernier souffle, il tire sur un joueur.',
  village_wins: 'Tous les loups-garous ont été éliminés. Le village a gagné !',
  wolves_win: 'Les loups-garous ont dévoré le village. Les loups ont gagné !',
  white_wolf_wins: 'Le loup blanc est le dernier survivant. Il a trahi tout le monde.',
  lovers_win: 'Les amoureux sont les derniers survivants. L’amour a triomphé.',
  nobody_wins:
    'Le soleil se lève sur un village désert. Ni les loups, ni les villageois n’ont survécu. Personne n’a gagné.',
} as const;

export type NarrationId = keyof typeof NARRATION;

/** Liste { id, text } lue par le script de génération des MP3. */
export const NARRATION_LIST: ReadonlyArray<{ id: NarrationId; text: string }> = (
  Object.keys(NARRATION) as NarrationId[]
).map((id) => ({ id, text: NARRATION[id] }));

export const ROLE_ARTICLE: Readonly<Record<RoleId, string>> = {
  loup: 'un loup-garou',
  'loup-blanc': 'le loup blanc',
  voyante: 'la voyante',
  sorciere: 'la sorcière',
  chasseur: 'le chasseur',
  'petite-fille': 'la petite fille',
  cupidon: 'Cupidon',
  'chaperon-rouge': 'le chaperon rouge',
  salvateur: 'le salvateur',
  idiot: 'l’idiot du village',
  ancien: 'l’ancien',
  corbeau: 'le corbeau',
  villageois: 'un villageois',
};

const wasRole = (role: RoleId): string => `C’était ${ROLE_ARTICLE[role]}.`;

/** Répliques dynamiques (toujours terminées par « C'était … »). */
export const DYNAMIC = {
  foundDead: (name: string, role: RoleId) => `${name} a été retrouvé mort ce matin. ${wasRole(role)}`,
  votedOut: (name: string, role: RoleId) => `Le village a décidé d’éliminer ${name}. ${wasRole(role)}`,
  hunterShot: (name: string, role: RoleId) => `Le chasseur a abattu ${name}. ${wasRole(role)}`,
  gunShot: (shooter: string, name: string, role: RoleId) => `${shooter} sort un fusil et abat ${name}. ${wasRole(role)}`,
  grief: (name: string, role: RoleId) => `${name} meurt de chagrin, son amour est mort. ${wasRole(role)}`,
  idiot: (name: string) => `${name} est l’idiot du village. Le village l’épargne, mais il ne votera plus.`,
  amulet: (name: string, wolf: string) => `L’amulette de ${name} révèle un de ses assassins : ${wolf}.`,
  raven: (name: string) => `Le corbeau accuse ${name}.`,
  gagged: (name: string) => `${name} est bâillonné jusqu’au vote.`,
  letter: (message: string) => `Une lettre anonyme arrive au village : ${message}`,
} as const;
