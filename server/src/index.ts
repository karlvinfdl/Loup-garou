// Point d'entrée du serveur. Étape 1 : seulement le moteur (Socket.io arrive à l'étape 2).
export { GameEngine, createGame, type CreateGameParams, type CreateGameResult } from './engine/GameEngine';
