// Messages échangés entre les téléphones et le serveur (Socket.io).

import type { ErrorCode } from './errors';
import type { NarrationCue } from './state';
import type { Action, GameOptions, NarratorAction, PlayerId } from './types';
import type { PlayerView } from './views';

/**
 * Ce que l'appareil garde pour retrouver sa place après un rechargement.
 * playerId null = l'appareil narrateur (il parle, affiche le code, règle la partie, mais ne joue pas).
 */
export interface Session {
  code: string;
  playerId: PlayerId | null;
  token: string;
}

export type Ack<T extends object = object> =
  | ({ ok: true } & T)
  | { ok: false; error: ErrorCode; message: string };

type Reply<T extends object = object> = (response: Ack<T>) => void;

export interface ClientToServerEvents {
  /** Crée la partie : cet appareil devient le narrateur. */
  'room:create': (reply: Reply<{ session: Session }>) => void;
  'room:join': (payload: { code: string; name: string }, reply: Reply<{ session: Session }>) => void;
  'room:resume': (payload: { code: string; token: string }, reply: Reply<{ session: Session }>) => void;
  'room:leave': (reply: Reply) => void;
  // Réservé à l'appareil narrateur : retirer, régler, robots, lancer.
  'room:kick': (payload: { playerId: PlayerId }, reply: Reply) => void;
  'room:options': (payload: Partial<GameOptions>, reply: Reply) => void;
  'room:addBot': (reply: Reply) => void;
  'room:removeBot': (reply: Reply) => void;
  /** Le narrateur ferme la partie pour tout le monde. */
  'room:close': (reply: Reply) => void;
  'game:start': (reply: Reply) => void;
  /** Rejouer avec les mêmes joueurs. */
  'game:restart': (reply: Reply) => void;
  'game:action': (payload: Action, reply: Reply) => void;
  /** Boutons du narrateur pendant le débat. */
  'game:narrator': (payload: NarratorAction, reply: Reply) => void;
  /** Le narrateur a fini de jouer une réplique. */
  'narration:ended': (payload: { seq: number }) => void;
}

/** Pourquoi la partie s'est fermée pour ce téléphone (« closed » : le narrateur l'a fermée). */
export type CloseReason = 'kicked' | 'expired' | 'left' | 'closed';

/** Ce que chaque téléphone reçoit : sa vue filtrée, plus des infos de salle. */
export interface RoomState {
  view: PlayerView;
  bots: PlayerId[];
  /** Cet appareil est le narrateur (il parle et a les boutons de l'organisateur). */
  isNarrator: boolean;
}

export interface ServerToClientEvents {
  state: (state: RoomState) => void;
  /**
   * Une réplique du narrateur. Le narrateur la dit ; un joueur ne l'entend que s'il a activé
   * « le son du narrateur sur mon téléphone » (partie à distance). Rien de secret dedans : c'est le sous-titre.
   */
  cue: (cue: NarrationCue) => void;
  /** La partie est fermée pour ce téléphone. */
  closed: (reason: CloseReason) => void;
}
