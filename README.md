# Loup-Garou

Partie de Loup-Garou autour d'une table, chacun sur son téléphone.

## État actuel : étape 1 (moteur de jeu, sans interface)

```
shared/   types communs, réglages, textes du narrateur, rôles (un fichier par rôle)
server/   moteur de jeu (GameEngine) + tests Vitest
```

## Commandes

pnpm passe par corepack (fourni avec Node) :

```
corepack pnpm install      # installer
corepack pnpm test         # lancer les tests
corepack pnpm typecheck    # vérifier les types
```

Le disque D: est en exFAT (pas de liens symboliques) : `.npmrc` utilise `node-linker=hoisted`,
et `@lg/shared` est relié par un alias (tsconfig + vitest) au lieu d'un lien pnpm.

## Réglages

Tous les chiffres (durées, nombre de joueurs…) sont dans `shared/src/settings.ts`.

## Secrets

`server/.env` (jamais dans Git) : copier `server/.env.example`.
