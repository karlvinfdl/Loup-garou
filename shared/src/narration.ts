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
  // Explication des règles (réglage « Expliquer les règles »), juste après l'histoire.
  rules_1:
    'Voici les règles. Parmi vous se cachent des loups-garous. Les villageois doivent les démasquer. Les loups, eux, doivent dévorer le village sans se faire prendre.',
  rules_2:
    'Chaque nuit, tout le monde ferme les yeux. Je réveille les personnages un par un, et ils agissent en secret sur leur téléphone.',
  rules_3:
    'Chaque matin, j’annonce les victimes de la nuit. Le village débat, puis vote sur son téléphone pour éliminer un suspect. On peut voter pendant le débat.',
  rules_4: 'Un joueur éliminé ne parle plus et ne révèle rien. Il regarde la fin de la partie en silence.',
  rules_cards:
    'Chaque matin, un joueur reçoit aussi une carte secrète sur son téléphone, avec un petit pouvoir. Gardez-la pour vous jusqu’au bon moment.',
  rules_roles: 'Voici les personnages de cette partie.',
  role_loup:
    'Les loups-garous se réveillent chaque nuit et choisissent ensemble une victime. Le jour, ils font semblant d’être de simples villageois.',
  'role_loup-blanc':
    'Le loup blanc chasse avec la meute, mais une nuit sur deux, il peut dévorer un autre loup. Il ne gagne que s’il est le dernier survivant.',
  role_voyante: 'La voyante découvre chaque nuit le vrai rôle d’un joueur de son choix.',
  role_sorciere:
    'La sorcière a deux potions : une pour sauver la victime des loups, une pour empoisonner quelqu’un. Chacune ne sert qu’une fois.',
  role_chasseur: 'Le chasseur, s’il meurt, tire aussitôt sur le joueur de son choix et l’emporte avec lui.',
  'role_petite-fille':
    'La petite fille espionne les loups : pendant leur tour, elle entrevoit la première lettre du prénom de leur victime.',
  role_cupidon: 'Cupidon, la première nuit, rend deux joueurs amoureux. Si l’un meurt, l’autre meurt de chagrin.',
  'role_chaperon-rouge': 'Le chaperon rouge ne peut pas être dévoré par les loups tant que le chasseur est en vie.',
  role_salvateur:
    'Le salvateur protège chaque nuit un joueur contre les loups, mais jamais le même deux nuits de suite.',
  role_idiot: 'L’idiot du village, s’il est éliminé par le vote, est épargné. Mais il perd le droit de voter.',
  role_ancien: 'L’ancien est robuste : il survit à la première attaque des loups.',
  role_corbeau:
    'Le corbeau peut accuser un joueur chaque nuit. Au vote suivant, ce joueur part avec deux voix contre lui.',
  role_villageois:
    'Les simples villageois n’ont pas de pouvoir, mais leur flair et leur vote sont les meilleures armes du village.',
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

  // ---------- Pour varier : d'autres façons de dire la même chose ----------
  // « base__2 » est une variante de « base » : le moteur alterne, sans jamais répéter la même deux fois de suite.
  night_4: 'Les cloches sonnent la fin du jour. Brumeval retient son souffle… et ferme les yeux.',
  night_5: 'Le brouillard monte de la vallée. Encore une nuit. Fermez les yeux… et priez pour vous réveiller.',
  day_4: 'Le jour se lève sur Brumeval. Ouvrez les yeux… et comptez-vous.',
  day_5: 'Les premiers rayons percent la brume. Le village se réveille, le cœur battant.',
  no_death_3: 'Les loups sont rentrés bredouilles. Personne n’est mort cette nuit.',
  no_death_4: 'Étrange… Cette nuit, personne n’a disparu. Les loups préparent-ils quelque chose ?',
  wolves__2: 'Les loups-garous ouvrent les yeux. Ils ont faim… Choisissez votre proie sur votre téléphone.',
  wolves__3: 'Dans l’ombre, les loups-garous se réveillent et se reconnaissent. Mettez-vous d’accord sur une victime.',
  wolves_end__2: 'La meute a choisi. Les loups-garous referment les yeux, l’air parfaitement innocent.',
  wolves_end__3: 'C’est décidé. Les loups-garous se rendorment, le ventre qui gronde.',
  seer__2: 'La voyante ouvre les yeux. Sa boule de cristal s’éclaire… De qui veut-elle percer le secret ?',
  seer__3: 'La voyante se réveille. Cette nuit encore, un masque va tomber. Choisissez un joueur.',
  seer_end__2: 'La voyante garde ce secret pour elle… et se rendort.',
  witch__2: 'La sorcière se réveille et se penche sur ses fioles. Elle découvre qui les loups ont attaqué.',
  witch__3: 'La sorcière ouvre les yeux. Ce soir, elle tient peut-être une vie entre ses mains.',
  witch_end__2: 'La sorcière range ses potions… et se rendort.',
  guardian__2: 'Le salvateur se réveille. Qui veillera-t-il cette nuit ?',
  guardian_end__2: 'Le salvateur reprend sa garde en silence, et se rendort.',
  raven__2: 'Le corbeau ouvre un œil. Sur qui va-t-il jeter le soupçon ?',
  raven_end__2: 'Le corbeau replie ses ailes et se rendort.',
  white_wolf__2: 'Le loup blanc se réveille, seul. Va-t-il trahir la meute cette nuit ?',
  white_wolf_end__2: 'Le loup blanc se rendort, son secret bien gardé.',
  card__2: 'Quelqu’un vient de recevoir une carte secrète. Jetez un œil discret à votre téléphone.',
  debate_30__2: 'Trente secondes. Il est temps de vous décider.',
  debate_1__2: 'Le village se réunit sur la place. Une minute pour démasquer les loups.',
  debate_2__2: 'Le village se réunit sur la place. Deux minutes pour démasquer les loups.',
  debate_3__2: 'Le village se réunit sur la place. Trois minutes pour démasquer les loups.',
  debate_5__2: 'Le village se réunit sur la place. Cinq minutes pour démasquer les loups.',
  debate_1__3: 'Les regards se croisent, les soupçons montent. Vous avez une minute. Qui ment ?',
  debate_2__3: 'Les regards se croisent, les soupçons montent. Vous avez deux minutes. Qui ment ?',
  debate_3__3: 'Les regards se croisent, les soupçons montent. Vous avez trois minutes. Qui ment ?',
  debate_5__3: 'Les regards se croisent, les soupçons montent. Vous avez cinq minutes. Qui ment ?',
  vote__2: 'Le débat est clos. Sur vos téléphones, désignez celui que vous croyez coupable.',
  vote__3: 'Fini de parler. Le village doit trancher. Votez maintenant.',
  no_vote__2: 'Le village n’arrive pas à se décider. Personne ne sera éliminé aujourd’hui.',
  hunter__2: 'Le chasseur s’effondre… mais il a encore la force de lever son fusil. Sur qui va-t-il tirer ?',

  // ---------- L'histoire avance : phrases choisies selon ce qui se passe ----------
  night_first_1: 'La première nuit tombe sur Brumeval. Les volets se ferment, les bougies s’éteignent. Fermez les yeux.',
  night_first_2: 'Le soleil se couche sur la première nuit de cette histoire. Tout le village ferme les yeux.',
  night_revenge_1: 'Les loups ont perdu l’un des leurs. Cette nuit, ils ont soif de vengeance… Fermez les yeux.',
  night_revenge_2: 'La meute pleure un frère tombé. La nuit sera cruelle… Fermez les yeux.',
  night_late_1: 'Il ne reste plus grand monde à Brumeval. Cette nuit pourrait être la dernière. Fermez les yeux.',
  night_late_2: 'Le village n’est plus que l’ombre de lui-même. Les survivants ferment les yeux en tremblant.',
  day_late_1: 'L’aube se lève sur un village presque vide. Ouvrez les yeux, survivants.',
  day_late_2: 'Encore un matin… Mais pour combien de temps ? Ouvrez les yeux.',
  vote_late_1: 'C’est peut-être le vote qui décidera de tout. Réfléchissez bien… et votez.',
  // ---------- Événements surprises (réglage « Événements surprises ») ----------
  event_eclipse:
    'Cette nuit, une éclipse plonge la vallée dans le noir complet. La boule de cristal de la voyante restera muette.',
  event_orage: 'Un orage éclate sur Brumeval ! Tout le monde court se mettre à l’abri : le débat sera deux fois plus court.',
  event_fete: 'C’est jour de fête au village ! On sort les tables et le vin chaud : vous avez une minute de plus pour débattre.',
  event_brouillard:
    'Un épais brouillard recouvre la place. Aujourd’hui, le vote reste secret : personne ne saura combien de voix chacun a reçues.',
  event_rumeur_1: 'Une rumeur court au marché… Il ne resterait plus qu’un seul loup parmi vous.',
  event_rumeur_2: 'Une rumeur court au marché… Il resterait encore deux loups parmi vous.',
  event_rumeur_3: 'Une rumeur court au marché… Il resterait encore trois loups parmi vous.',
  event_rumeur_4: 'Une rumeur court au marché… Il resterait au moins quatre loups parmi vous. Méfiez-vous de tout le monde.',
} as const;

export type NarrationId = keyof typeof NARRATION;

/** « wolves__2 » → « wolves » : la réplique de base d'une variante. */
export const lineBase = (id: NarrationId): NarrationId => id.split('__')[0] as NarrationId;

/** La réplique et toutes ses variantes (« wolves », « wolves__2 », « wolves__3 »). */
export function lineVariants(id: NarrationId): NarrationId[] {
  const base = lineBase(id);
  return (Object.keys(NARRATION) as NarrationId[]).filter((k) => lineBase(k) === base);
}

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

/** Plusieurs façons d'annoncer une mort ; `v` choisit la tournure (le moteur la fait varier). */
const FOUND_DEAD: ReadonlyArray<(name: string) => string> = [
  (n) => `${n} a été retrouvé mort ce matin.`,
  (n) => `Au petit matin, on a retrouvé le corps de ${n}.`,
  (n) => `${n} ne s’est pas réveillé ce matin.`,
  // Pas de griffes ni de poison : la tournure ne doit jamais trahir la cause (loups ou sorcière).
  (n) => `Le village découvre une triste nouvelle : ${n} n’est plus.`,
];
const VOTED_OUT: ReadonlyArray<(name: string) => string> = [
  (n) => `Le village a décidé d’éliminer ${n}.`,
  (n) => `La sentence est tombée : ${n} quitte le village.`,
  (n) => `Par la volonté du village, ${n} est éliminé.`,
];
const pickTurn = <T,>(list: ReadonlyArray<T>, v: number): T => list[Math.abs(v) % list.length]!;

/** Répliques dynamiques (toujours terminées par « C'était … »). */
export const DYNAMIC = {
  foundDead: (name: string, role: RoleId, v = 0) => `${pickTurn(FOUND_DEAD, v)(name)} ${wasRole(role)}`,
  votedOut: (name: string, role: RoleId, v = 0) => `${pickTurn(VOTED_OUT, v)(name)} ${wasRole(role)}`,
  hunterShot: (name: string, role: RoleId) => `Le chasseur a abattu ${name}. ${wasRole(role)}`,
  gunShot: (shooter: string, name: string, role: RoleId) => `${shooter} sort un fusil et abat ${name}. ${wasRole(role)}`,
  grief: (name: string, role: RoleId) => `${name} meurt de chagrin, son amour est mort. ${wasRole(role)}`,
  idiot: (name: string) => `${name} est l’idiot du village. Le village l’épargne, mais il ne votera plus.`,
  amulet: (name: string, wolf: string) => `L’amulette de ${name} révèle un de ses assassins : ${wolf}.`,
  raven: (name: string) => `Le corbeau accuse ${name}.`,
  gagged: (name: string) => `${name} est bâillonné jusqu’au vote.`,
  letter: (message: string) => `Une lettre anonyme arrive au village : ${message}`,
} as const;
