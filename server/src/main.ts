// Démarrage du serveur : pages du jeu (client compilé) + Socket.io.

import { existsSync } from 'node:fs';
import { createServer } from 'node:http';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import express from 'express';
import { Server } from 'socket.io';
import { voiceConfig } from './audio/elevenlabs';
import { ttsRouter } from './audio/ttsRoute';
import { SERVER_CONFIG } from './config';
import { logger } from './logger';
import { GameServer, type GameIo } from './realtime/gameServer';

const here = dirname(fileURLToPath(import.meta.url));
const clientDist = join(here, '..', '..', 'client', 'dist');

const app = express();
const http = createServer(app);
const io: GameIo = new Server(http, {
  maxHttpBufferSize: SERVER_CONFIG.maxMessageBytes,
  serveClient: false,
});
const game = new GameServer(io);
const voice = voiceConfig();
if (!voice) logger.warn('ElevenLabs non configuré (server/.env) : le narrateur utilisera la voix du navigateur.');

app.disable('x-powered-by');
app.get('/api/health', (_req, res) => {
  res.json({ ok: true });
});

app.use(
  '/api',
  ttsRouter({
    config: voice,
    cacheDir: join(here, '..', 'cache', 'tts'),
    allowed: (room, text) => game.allowsTts(room, text),
  }),
);

if (existsSync(clientDist)) {
  app.use(express.static(clientDist, { index: false, maxAge: '1h' }));
  // Toutes les autres adresses (/join/ABCD…) affichent l'application ; un fichier absent (/sfx/x.mp3) reste un 404.
  app.get(/^(?!\/api\/|\/socket\.io\/)(?!.*\.[a-z0-9]+$).*/i, (_req, res) => {
    res.sendFile(join(clientDist, 'index.html'));
  });
} else {
  logger.warn('client/dist introuvable : lance « corepack pnpm --filter @lg/client dev » pour le client.');
}

http.listen(SERVER_CONFIG.port, () => {
  logger.info(`Serveur Loup-Garou prêt sur http://localhost:${SERVER_CONFIG.port}`);
});

const shutdown = () => {
  game.stop();
  void io.close();
  http.close(() => process.exit(0));
};
process.on('SIGINT', shutdown);
process.on('SIGTERM', shutdown);
