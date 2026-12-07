// Actions des joueurs et passage du temps (minuteurs).

import { SETTINGS, pickRandom, type Action, type ErrorCode, type NarratorAction, type PauseReason, type PlayerId } from '@lg/shared';
import { closeStep, currentStep, goVote, maybeStartNight, playNext, shoot, tally } from './flow';
import { useCard } from './secretCards';
import { announce, makeCtx, type Tx } from './tx';

/** Met la partie en pause (pas dans la salle d'attente ni à la fin). */
export function pauseGame(tx: Tx, reason: PauseReason): ErrorCode | null {
  const name = tx.s.phase.name;
  if (name === 'lobby' || name === 'end') return 'notNow';
  if (tx.s.paused) return null;
  tx.s.paused = { since: tx.now, reason, speechDone: false };
  return null;
}

/** Reprend la partie : les minuteurs repartent avec le temps qu'il leur restait. */
export function resumeGame(tx: Tx): ErrorCode | null {
  const paused = tx.s.paused;
  if (!paused) return 'notNow';
  const delta = Math.max(0, tx.now - paused.since);
  tx.s.paused = null;
  if (tx.s.phase.deadline !== null) tx.s.phase.deadline += delta;
  const current = tx.s.speech?.current;
  if (current) current.timeoutAt += delta;
  if (paused.speechDone) playNext(tx);
  return null;
}

/** Boutons du narrateur pendant le débat : +30 s, ou passer au vote. */
export function applyNarratorAction(tx: Tx, action: NarratorAction): ErrorCode | null {
  if (action.type === 'pause') return pauseGame(tx, 'narrator');
  if (action.type === 'resume') return resumeGame(tx);
  if (tx.s.paused) return 'paused';
  const phase = tx.s.phase;
  if (phase.name !== 'debate' || phase.stage !== 'open' || phase.deadline === null) return 'notNow';
  if (action.type === 'debate.skip') {
    goVote(tx);
    return null;
  }
  phase.deadline += SETTINGS.debateAddMs;
  if (phase.deadline - tx.now > SETTINGS.debateWarningMs) tx.s.debateWarned = false;
  return null;
}

/** Applique l'action d'un joueur ; renvoie un code d'erreur ou null. */
export function applyAction(tx: Tx, playerId: PlayerId, action: Action): ErrorCode | null {
  const p = tx.s.players.find((x) => x.id === playerId);
  if (!p) return 'unknownPlayer';
  if (tx.s.paused) return 'paused';
  const phase = tx.s.phase;

  switch (action.type) {
    case 'ready':
      if (phase.name !== 'reveal') return 'notNow';
      p.ready = true;
      maybeStartNight(tx);
      return null;

    case 'hunter.shoot': {
      if (phase.name !== 'hunter' || phase.stage !== 'open') return 'notNow';
      if (phase.actor !== playerId) return 'notYourTurn';
      const target = tx.s.players.find((x) => x.id === action.target);
      if (!target || !target.alive) return 'badTarget';
      shoot(tx, target.id);
      return null;
    }

    case 'vote':
      return castVote(tx, playerId, action.target);

    case 'card.use':
      return useCard(tx, playerId, action);

    default:
      return nightAction(tx, playerId, action);
  }
}

function castVote(tx: Tx, voterId: PlayerId, target: PlayerId | null): ErrorCode | null {
  const phase = tx.s.phase;
  const voter = tx.s.players.find((x) => x.id === voterId);
  const early = phase.name === 'debate' && phase.stage === 'open';
  if ((phase.name !== 'vote' && !early) || phase.stage !== 'open' || !tx.s.vote) return 'notNow';
  if (!voter?.alive) return 'dead';
  if (tx.s.revealed.includes(voterId)) return 'idiotNoVote';
  // Pendant le débat on peut changer d'avis ; une fois le vote ouvert, le bulletin est définitif.
  if (!early && voterId in tx.s.vote.ballots) return 'alreadyDone';
  if (target !== null) {
    const t = tx.s.players.find((x) => x.id === target);
    if (!t || !t.alive || t.id === voterId) return 'badTarget';
  }
  tx.s.vote.ballots[voterId] = target;
  if (early) return null;
  const everyone = tx.s.players
    .filter((x) => x.alive && !tx.s.revealed.includes(x.id))
    .every((x) => x.id in (tx.s.vote?.ballots ?? {}));
  if (everyone) tally(tx);
  return null;
}

function nightAction(tx: Tx, playerId: PlayerId, action: Action): ErrorCode | null {
  const phase = tx.s.phase;
  if (phase.name !== 'night') return 'notNow';
  const def = currentStep(tx);
  const ctx = makeCtx(tx);
  // Anti-triche : la nuit, tout joueur qui n'agit pas reçoit la même réponse,
  // que le tour soit vrai ou simulé, et quelle que soit l'action envoyée.
  const isActor = def !== null && phase.stage === 'open' && def.actors(ctx).includes(playerId);
  if (!def || !isActor) return 'notYourTurn';
  if (!def.actions.includes(action.type)) return 'notNow';
  const error = def.handle(ctx, playerId, action);
  if (error) return error;
  if (def.isComplete(ctx)) closeStep(tx);
  return null;
}

/** Fait avancer les minuteurs. Renvoie true si quelque chose a changé. */
export function tick(tx: Tx): boolean {
  if (tx.s.paused) return false;
  const speech = tx.s.speech;
  if (speech?.current && tx.now >= speech.current.timeoutAt) {
    playNext(tx);
    return true;
  }
  const phase = tx.s.phase;
  if (phase.stage !== 'open' && phase.stage !== 'fake') return false;
  if (phase.deadline === null) return false;

  if (phase.name === 'debate' && !tx.s.debateWarned && tx.now < phase.deadline) {
    if (phase.deadline - tx.now <= SETTINGS.debateWarningMs) {
      tx.s.debateWarned = true;
      announce(tx, { audioId: 'debate_30' });
      return true;
    }
  }
  if (tx.now < phase.deadline) return false;

  switch (phase.name) {
    case 'night': {
      const def = currentStep(tx);
      if (def && phase.stage === 'open') def.onTimeout(makeCtx(tx));
      closeStep(tx);
      return true;
    }
    case 'hunter': {
      const target = pickRandom(
        tx.s.players.filter((x) => x.alive),
        tx.rng,
      );
      if (!target) return false;
      shoot(tx, target.id);
      return true;
    }
    case 'debate':
      goVote(tx);
      return true;
    case 'vote':
      tally(tx);
      return true;
    default:
      return false;
  }
}
