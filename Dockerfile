# Image du jeu : un seul service (Express sert le client compilé, Socket.io et /api).
FROM node:22-alpine
WORKDIR /app
RUN corepack enable

# Dépendances d'abord (mises en cache tant que les package.json ne changent pas).
COPY package.json pnpm-lock.yaml pnpm-workspace.yaml .npmrc tsconfig.base.json ./
COPY shared/package.json shared/
COPY server/package.json server/
COPY client/package.json client/
RUN COREPACK_ENABLE_DOWNLOAD_PROMPT=0 pnpm install --frozen-lockfile

COPY shared shared
COPY server server
COPY client client
RUN pnpm --filter @lg/client build \
  && mkdir -p server/cache/tts \
  && chown -R node:node server/cache

ENV NODE_ENV=production PORT=3001
USER node
EXPOSE 3001
HEALTHCHECK --interval=30s --timeout=5s --start-period=20s \
  CMD node -e "fetch('http://127.0.0.1:'+(process.env.PORT||3001)+'/api/health').then(r=>process.exit(r.ok?0:1)).catch(()=>process.exit(1))"
WORKDIR /app/server
CMD ["node", "../node_modules/tsx/dist/cli.mjs", "src/main.ts"]
