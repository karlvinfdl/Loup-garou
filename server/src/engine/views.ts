// Vue filtrée de chaque joueur (l'hôte passe par la même fonction).
// Règle : jamais le rôle ni les secrets des autres, et rien qui trahisse un rôle mort la nuit.

import {
  CARDS,
  ERRORS,
  ROLE_NAMES,
  balanceWarning,
  resolveComposition,
  suggestComposition,
  type CompositionView,
  type EndRecap,
  type GameState,
  type MeView,
  type Phase,
  type PlayerId,
  type PlayerView,
} from '@lg/shared';
import { currentStep } from './flow';
import { cardUsableNow } from './secretCards';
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
function phaseView(tx: Tx, viewerId: PlayerId | null): Phase {
  const phase = tx.s.phase;
  if (phase.name !== 'night') return { ...phase };
  const def = currentStep(tx);
  const isActor = phase.stage === 'open' && def !== null && def.actors(makeCtx(tx)).includes(viewerId ?? '');
  return {
    ...phase,
    stage: phase.stage === 'fake' ? 'open' : phase.stage,
    deadline: isActor ? phase.deadline : null,
  };
}

function meView(tx: Tx, viewerId: PlayerId | null): MeView | null {
  const s = tx.s;
  const me = s.players.find((p) => p.id === viewerId);
  if (!me) return null;
  const ctx = makeCtx(tx);
  const teammates = ctx.isWolfPack(me.id)
    ? s.players.filter((p) => p.id !== me.id && ctx.isWolfPack(p.id)).map((p) => p.id)
    : [];
  const def = s.phase.stage === 'open' ? currentStep(tx) : null;
  const ballots = s.vote?.ballots ?? {};
  const pair = ctx.lovers();
  const loverId = pair?.includes(me.id) ? (pair[0] === me.id ? pair[1] : pair[0]) : null;
  const lover = loverId ? s.players.find((p) => p.id === loverId) : undefined;
  const card = s.cards[me.id];
  return {
    id: me.id,
    name: me.name,
    role: me.role,
    // Même règle pour soi : on apprend sa mort avec tout le monde.
    alive: me.alive || me.death?.announced !== true,
    ready: me.ready,
    teammates,
    lover: lover?.role ? { id: lover.id, name: lover.name, role: lover.role } : null,
    notes: [...(s.notes[me.id] ?? [])],
    night: def?.privateView?.(ctx, me.id) ?? null,
    mustShoot: s.phase.name === 'hunter' && s.phase.stage === 'open' && s.phase.actor === me.id,
    canVote: me.alive && !s.revealed.includes(me.id),
    myVote: me.id in ballots ? (ballots[me.id] ?? null) : undefined,
    card: card ? { id: card.id, usableNow: cardUsableNow(tx, me.id) } : null,
  };
}

/** Fin de partie : tout est révélé (rôles, morts, cartes secrètes, moments forts). */
function endRecap(tx: Tx): EndRecap {
  const s = tx.s;
  const nameOf = (id: PlayerId) => s.players.find((p) => p.id === id)?.name ?? '?';
  const cards = s.cardLog.map((entry) => {
    const card = CARDS[entry.card].name;
    const since = entry.night === 0 ? 'le début' : `la nuit ${entry.night}`;
    return entry.used
      ? `${nameOf(entry.playerId)} a reçu « ${card} » après ${since} et ${entry.used}.`
      : `${nameOf(entry.playerId)} avait « ${card} » depuis ${since} et ne s’en est jamais servi.`;
  });
  const lovers = makeCtx(tx).lovers();
  const highlights = [...s.highlights];
  if (lovers) {
    const [a, b] = lovers;
    const roleOf = (id: PlayerId) => {
      const role = s.players.find((p) => p.id === id)?.role;
      return role ? ROLE_NAMES[role] : '?';
    };
    highlights.unshift(`Cupidon avait uni ${nameOf(a)} (${roleOf(a)}) et ${nameOf(b)} (${roleOf(b)}).`);
  }
  return {
    players: s.players.flatMap((p) => {
      if (!p.role) return [];
      const death = p.death ? { cause: p.death.cause, night: p.death.night } : null;
      return [{ id: p.id, name: p.name, role: p.role, alive: p.alive, death }];
    }),
    cards,
    highlights,
    lovers: lovers ? [...lovers] : [],
  };
}

export function buildView(state: GameState, viewerId: PlayerId | null, now: number): PlayerView {
  // Copie : les étapes de nuit peuvent créer leur mémoire en la lisant.
  const tx: Tx = { s: structuredClone(state), now, rng: () => 0.5, cues: [] };
  const s = tx.s;
  const ended = s.phase.name === 'end';
  return {
    code: s.code,
    serverNow: now,
    phase: phaseView(tx, viewerId),
    players: s.players.map((p) => {
      // Une mort reste secrète tant que le narrateur ne l'a pas annoncée.
      const publiclyDead = !p.alive && p.death?.announced === true;
      return {
        id: p.id,
        name: p.name,
        alive: !publiclyDead,
        ready: p.ready,
        role: publiclyDead || ended || s.revealed.includes(p.id) ? p.role : null,
        noVote: s.revealed.includes(p.id),
      };
    }),
    options: { ...s.options },
    composition: compositionView(s),
    nightNumber: s.night?.number ?? 0,
    subtitle: s.subtitle,
    day: s.day ? { ...s.day, letters: [...s.day.letters] } : null,
    debatePause: s.debatePause,
    paused: s.paused
      ? {
          reason: s.paused.reason,
          remaining: (() => {
            const deadline = phaseView(tx, viewerId).deadline;
            return deadline === null ? null : Math.max(0, deadline - s.paused.since);
          })(),
        }
      : null,
    vote: s.vote
      ? {
          cast: Object.keys(s.vote.ballots).length,
          total: s.players.filter((p) => p.alive && !s.revealed.includes(p.id)).length,
        }
      : null,
    // Le dépouillement et l'annonce du narrateur arrivent dans la même opération.
    // Brouillard : seul le résultat est connu, pas le nombre de voix.
    lastVote: s.lastVote
      ? {
          counts: s.lastVote.secret ? {} : { ...s.lastVote.counts },
          eliminated: s.lastVote.eliminated,
          secret: s.lastVote.secret,
        }
      : null,
    winner: s.winner,
    recap: ended ? endRecap(tx) : null,
    event: s.event,
    me: meView(tx, viewerId),
  };
}
