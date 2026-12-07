// Cartes secrètes côté moteur : tirage du matin, utilisation, historique pour la fin.
// Règle : le narrateur dit seulement « Un joueur reçoit une carte secrète » — jamais qui, jamais laquelle.

import {
  CARDS,
  DYNAMIC,
  drawCardId,
  pickRandom,
  type Action,
  type ErrorCode,
  type PlayerId,
} from '@lg/shared';
import { highlight, killPlayers, say, setPhase } from './flow';
import { announce, makeCtx, type Line, type Tx } from './tx';

const nightNumber = (tx: Tx) => tx.s.night?.number ?? 0;

/** Note ce que le joueur a fait de sa carte, et la lui retire (une seule carte à la fois). */
export function logCardUse(tx: Tx, playerId: PlayerId, used: string): void {
  const card = tx.s.cards[playerId];
  if (!card) return;
  let index = -1;
  tx.s.cardLog.forEach((e, i) => {
    if (e.playerId === playerId && e.card === card.id && e.used === null) index = i;
  });
  if (index >= 0) {
    tx.s.cardLog = tx.s.cardLog.map((entry, i) => (i === index ? { ...entry, used } : entry));
  }
  const { [playerId]: _used, ...others } = tx.s.cards;
  tx.s.cards = others;
}

/**
 * Donne une carte tirée au sort à un joueur (point d'entrée unique, pour brancher plus tard
 * le scan des cartes physiques). Renvoie false s'il ne peut pas en recevoir.
 */
export function drawCard(tx: Tx, playerId: PlayerId): boolean {
  const holder = tx.s.players.find((p) => p.id === playerId);
  if (!holder?.alive || tx.s.cards[playerId]) return false;
  const id = drawCardId(tx.rng, makeCtx(tx).isWolfPack(playerId));
  tx.s.cards = { ...tx.s.cards, [playerId]: { id, night: nightNumber(tx) } };
  tx.s.cardLog = [...tx.s.cardLog, { playerId, card: id, night: nightNumber(tx), used: null }];
  const onReceive = CARDS[id].onReceive;
  if (onReceive) logCardUse(tx, playerId, onReceive(makeCtx(tx), holder));
  return true;
}

/** Chaque matin : un joueur vivant qui n'a pas de carte en reçoit une. */
export function drawSecretCard(tx: Tx): Line | null {
  const candidates = tx.s.players.filter((p) => p.alive && !tx.s.cards[p.id]);
  const holder = pickRandom(candidates, tx.rng);
  if (!holder || !drawCard(tx, holder.id)) return null;
  return { audioId: 'card', sfx: 'card' };
}

/** La carte peut-elle servir maintenant ? (débat ouvert, ou le jour pour l'Œil de chouette) */
export function cardUsableNow(tx: Tx, playerId: PlayerId): boolean {
  const card = tx.s.cards[playerId];
  if (!card || !CARDS[card.id].onUse) return false;
  if (CARDS[card.id].humansOnly && makeCtx(tx).isWolfPack(playerId)) return false;
  const { name, stage } = tx.s.phase;
  if (stage !== 'open') return false;
  if (CARDS[card.id].when === 'day') return name === 'debate' || name === 'vote';
  return name === 'debate';
}

type CardAction = Extract<Action, { type: 'card.use' }>;

export function useCard(tx: Tx, playerId: PlayerId, action: CardAction): ErrorCode | null {
  const holder = tx.s.players.find((p) => p.id === playerId);
  if (!holder) return 'unknownPlayer';
  if (!holder.alive) return 'dead';
  const card = tx.s.cards[playerId];
  if (!card) return 'noCard';
  const def = CARDS[card.id];
  if (!def.onUse || !cardUsableNow(tx, playerId)) return 'cardNotNow';
  const use = {
    ...(action.target !== undefined ? { target: action.target } : {}),
    ...(action.message !== undefined ? { message: action.message } : {}),
  };
  const result = def.onUse(makeCtx(tx), holder, use);
  if (typeof result === 'string') return result;
  logCardUse(tx, playerId, result.log);

  for (const effect of result.effects) {
    switch (effect.kind) {
      case 'note':
        tx.s.notes[playerId] = [...(tx.s.notes[playerId] ?? []), effect.text];
        break;
      case 'gag': {
        const target = tx.s.players.find((p) => p.id === effect.target);
        if (tx.s.day) tx.s.day = { ...tx.s.day, gagged: effect.target };
        announce(tx, { ttsText: DYNAMIC.gagged(target?.name ?? '?') });
        break;
      }
      case 'letter':
        if (tx.s.day) tx.s.day = { ...tx.s.day, letters: [...tx.s.day.letters, effect.message] };
        announce(tx, { ttsText: DYNAMIC.letter(effect.message) });
        break;
      case 'trap':
        tx.s.traps = [...tx.s.traps, { target: effect.target, by: playerId, night: nightNumber(tx) + 1 }];
        break;
      case 'kill':
        fireGun(tx, playerId, effect.target);
        break;
    }
  }
  return null;
}

/** Coup de fusil : le débat se met en pause pendant l'annonce, puis reprend. */
function fireGun(tx: Tx, shooterId: PlayerId, targetId: PlayerId): void {
  const shooter = tx.s.players.find((p) => p.id === shooterId);
  const target = tx.s.players.find((p) => p.id === targetId);
  if (!shooter || !target?.role) return;
  const deadline = tx.s.phase.deadline ?? tx.now;
  tx.s.debatePause = Math.max(0, deadline - tx.now);
  tx.s.afterDeaths = 'debateResume';
  setPhase(tx, 'debate', 'intro');
  highlight(tx, `${shooter.name} a sorti un fusil et abattu ${target.name} en plein débat.`);
  const lines = killPlayers(tx, [
    { id: targetId, cause: 'gun', text: DYNAMIC.gunShot(shooter.name, target.name, target.role) },
  ]);
  say(tx, lines, 'afterDeaths');
}
