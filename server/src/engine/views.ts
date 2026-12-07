// Vue filtrée de chaque joueur (l'hôte passe par la même fonction).
// Règle : jamais le rôle ni les secrets des autres, et rien qui trahisse un rôle mort la nuit.

import {
  ERRORS,
  balanceWarning,
  resolveComposition,
  suggestComposition,
  type CompositionView,
  type GameState,
  type MeView,
  type Phase,
  type PlayerId,
  type PlayerView,
} from '@lg/shared';
import { currentStep } from './flow';
import { makeCtx, type Tx } from './tx';

function compositionView(s: GameState): CompositionView | null {
  if (s.phase.name !== 'lobby') return null;
  const n = s.players.length;
  const resolved = resolveComposition(n, s.options);
  if (typeof resolved === 'string') {
    const fallback = suggestComposition(n);
    return { ...fallback, warning: ERRORS[resolved] };
  }
  return { ...resolved, warning: balanceWarning(n, resolved) };
}

/**
 * Anti-triche : la nuit, personne ne doit savoir si un rôle joue vraiment ou si on attend pour rien.
 * L'attente « fake » est montrée comme « open », et seul celui qui agit voit le minuteur.
 */
function phaseView(tx: Tx, viewerId: PlayerId): Phase {
  const phase = tx.s.phase;
  if (phase.name !== 'night') return { ...phase };
  const def = currentStep(tx);
  const isActor = phase.stage === 'open' && def !== null && def.actors(makeCtx(tx)).includes(viewerId);
  return {
    ...phase,
    stage: phase.stage === 'fake' ? 'open' : phase.stage,
    deadline: isActor ? phase.deadline : null,
  };
}

function meView(tx: Tx, viewerId: PlayerId): MeView | null {
  const s = tx.s;
  const me = s.players.find((p) => p.id === viewerId);
  if (!me) return null;
  const ctx = makeCtx(tx);
  const teammates = ctx.isWolfPack(me.id)
    ? s.players.filter((p) => p.id !== me.id && ctx.isWolfPack(p.id)).map((p) => p.id)
    : [];
  const def = s.phase.stage === 'open' ? currentStep(tx) : null;
  const ballots = s.vote?.ballots ?? {};
  return {
    id: me.id,
    name: me.name,
    role: me.role,
    // Même règle pour soi : on apprend sa mort avec tout le monde.
    alive: me.alive || me.death?.announced !== true,
    ready: me.ready,
    teammates,
    notes: [...(s.notes[me.id] ?? [])],
    night: def?.privateView?.(ctx, me.id) ?? null,
    mustShoot: s.phase.name === 'hunter' && s.phase.stage === 'open' && s.phase.actor === me.id,
    myVote: me.id in ballots ? (ballots[me.id] ?? null) : undefined,
  };
}

export function buildView(state: GameState, viewerId: PlayerId, now: number): PlayerView {
  // Copie : les étapes de nuit peuvent créer leur mémoire en la lisant.
  const tx: Tx = { s: structuredClone(state), now, rng: () => 0.5, cues: [] };
  const s = tx.s;
  const ended = s.phase.name === 'end';
  return {
    code: s.code,
    serverNow: now,
    hostId: s.hostId,
    phase: phaseView(tx, viewerId),
    players: s.players.map((p) => {
      // Une mort reste secrète tant que le narrateur ne l'a pas annoncée.
      const publiclyDead = !p.alive && p.death?.announced === true;
      return {
        id: p.id,
        name: p.name,
        alive: !publiclyDead,
        isHost: p.id === s.hostId,
        ready: p.ready,
        role: publiclyDead || ended ? p.role : null,
      };
    }),
    options: { ...s.options },
    composition: compositionView(s),
    nightNumber: s.night?.number ?? 0,
    subtitle: s.subtitle,
    vote: s.vote
      ? { cast: Object.keys(s.vote.ballots).length, total: s.players.filter((p) => p.alive).length }
      : null,
    // Le dépouillement et l'annonce du narrateur arrivent dans la même opération.
    lastVote: s.lastVote ? { counts: { ...s.lastVote.counts }, eliminated: s.lastVote.eliminated } : null,
    winner: s.winner,
    me: meView(tx, viewerId),
  };
}
