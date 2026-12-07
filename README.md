# Loup-Garou

Une partie de Loup-Garou autour d'une table, avec un téléphone par joueur.

- **L'appareil narrateur** (une tablette ou un téléphone posé au milieu de la table) crée la partie. Il affiche le QR code et le code, parle avec la voix d'Adrien (ElevenLabs), joue les bruitages et les ambiances, et porte tous les boutons de l'organisateur. Ce n'est pas un joueur : il ne voit jamais un secret.
- **Les joueurs** scannent le QR code, choisissent leur prénom et reçoivent leur carte illustrée. Ensuite, tout se fait sur leur téléphone : la nuit, les cartes secrètes, le vote. Leurs téléphones restent silencieux, sauf une petite vibration quand c'est leur tour.

## Contenu

```
shared/   règles communes : types, réglages, textes du narrateur, rôles (un fichier par rôle), cartes secrètes
server/   moteur de jeu (GameEngine), temps réel (Socket.io), voix (/api/tts), scripts images/sons, tests
client/   l'application (Vite + React), installable sur l'écran d'accueil
assets-source/   tes images d'origine (hors Git)
```

**Rôles (13) :**
- loup-garou, loup blanc ;
- voyante (« sur le téléphone » ou « en vrai »), sorcière, chasseur, petite fille, Cupidon, chaperon rouge, salvateur, idiot du village, ancien, corbeau ;
- villageois.

**Cartes secrètes (10) :** fusil, potion de protection, œil de chouette, bulletin double, bâillon, lettre anonyme, piège à loup, amulette, somnambule, déguisement. Un loup ne reçoit que le déguisement, et ne peut jamais tirer au fusil (même s'il l'avait avant de devenir loup).

**Fin de partie :**
- victoire du village, des loups, du loup blanc ou des amoureux, ou égalité si tout le monde meurt ;
- récapitulatif : rôles, cartes secrètes, moments forts ;
- « Enregistrer ma carte » sur chaque téléphone ;
- « Rejouer avec les mêmes joueurs » sur le narrateur.

## Commandes

pnpm passe par corepack, qui est fourni avec Node 20 ou plus.

```
corepack pnpm install                         # installer
corepack pnpm --filter @lg/server dev         # serveur de développement (port 3001)
corepack pnpm --filter @lg/client dev         # client de développement (port 5173, ouvert sur le réseau local)
corepack pnpm --filter @lg/server test        # tests
corepack pnpm -r typecheck                    # vérifier les types
corepack pnpm --filter @lg/client build       # compiler le client
corepack pnpm --filter @lg/server start       # lancer le jeu complet (sert aussi le client compilé)
```

Les raccourcis `pnpm dev`, `pnpm test`, etc. du `package.json` racine marchent une fois que `corepack enable` a installé la commande `pnpm`.

### Images : `pnpm images`

Les images vont dans `assets-source/` avec leur nom (`cards/loup.png`, `items/piege.png`, `bg/nuit.png`…). La commande les convertit en WebP dans `client/public/` et fait trois choses en plus :
- elle détoure le logo ;
- elle génère les icônes ;
- elle recadre les fausses signatures.

Les images manquantes sont remplacées par des illustrations provisoires sans texte. La commande en affiche la liste.

### Voix : `pnpm narration`

Elle génère les répliques fixes en MP3 dans `client/public/audio/`. Une réplique dont le texte, la voix et le modèle n'ont pas changé n'est jamais refaite : un fichier `manifest.json` le garantit. Les répliques avec des prénoms passent par `/api/tts` pendant la partie et sont gardées en cache dans `server/cache/tts/`.

### Bruitages : `pnpm sfx`

La commande crée avec ElevenLabs les bruitages et les ambiances qui manquent dans `client/public/sfx/`. Pour mettre tes propres sons, dépose `client/public/sfx/{id}.mp3`, par exemple `howl.mp3` : un fichier déjà présent n'est jamais remplacé. S'il manque un son, le jeu prend un bruitage synthétisé.

## Secrets

`server/.env` ne va jamais dans Git. Pour le créer, copie `server/.env.example` :

```
ELEVENLABS_API_KEY=...
ELEVENLABS_VOICE_ID=TTtB1x9U8PF0Vgf20IAP   # Adrien
ELEVENLABS_MODEL_ID=eleven_multilingual_v2
PORT=3001
```

La clé reste sur le serveur. Pour qu'on ne puisse pas s'en servir comme d'une voix gratuite, `/api/tts` n'accepte que deux choses :
- une partie en cours ;
- un texte que le serveur vient lui-même d'envoyer au narrateur de cette partie (300 caractères au maximum).

Sans clé, le jeu marche quand même : le narrateur prend la voix du navigateur.

## Réglages

- Les chiffres du jeu (durées, nombre de joueurs…) sont dans `shared/src/settings.ts`.
- Ceux du serveur (robots, nettoyage, anti-inondation) sont dans `server/src/config.ts`.

## Déploiement (un seul service)

Le serveur Express sert à la fois le client compilé, Socket.io et `/api`.

- **Installation et compilation :** `corepack enable && pnpm install --frozen-lockfile && pnpm build`
- **Démarrage :** `pnpm start`
- **Variables :** celles de `server/.env`. Le `PORT` est souvent fourni par l'hébergeur (Render, Railway).
- **Mémoire :** les parties vivent en mémoire. Il faut donc une seule instance, sans mise en veille pendant une partie.
- **HTTPS :** obligatoire pour la vibration, l'installation sur l'écran d'accueil et le son sur iPhone.

### Sur Render (offre gratuite)

Le fichier `render.yaml` décrit le service : construit avec le `Dockerfile`, à Francfort, offre gratuite.

1. Pousser ce dépôt sur GitHub.
2. Sur render.com : **New → Blueprint**, choisir le dépôt.
3. Saisir `ELEVENLABS_API_KEY` quand Render la demande (elle ne va jamais dans Git).
4. Vérifier : `https://<adresse-render>/api/health` répond `{"ok":true}`.

À chaque `git push`, Render remet le jeu à jour tout seul. Les parties en cours sont alors perdues.

Limites de l'offre gratuite :
- Le service s'endort après 15 minutes sans visite. La première ouverture prend ensuite environ une minute : ouvrir le lien un peu avant de jouer.
- Pendant une partie, les échanges avec les téléphones le gardent réveillé.
- Render peut redémarrer le service à tout moment, ce qui coupe la partie en cours. C'est rare.

`deploy/docker-compose.yml` reste disponible pour un serveur Docker avec Caddy, sur le réseau `standardiste_web`.

## Disque exFAT (D:)

Le disque n'accepte pas les liens symboliques. Deux réglages en tiennent compte :
- `.npmrc` utilise `node-linker=hoisted` ;
- `@lg/shared` est relié par un alias (dans tsconfig, vite et vitest) au lieu d'un lien pnpm.
