import { describe, expect, it } from 'vitest';
import { Clock, newGame, one, startToNight, step } from './helpers';

function toWolfTurn() {
  const clock = new Clock();
  const e = newGame(6);
  startToNight(e, clock);
  expect(step(e)).toBe('wolves');
  expect(e.snapshot.phase.stage).toBe('open');
  return { e, clock };
}

describe('pause', () => {
  it('impossible dans la salle d’attente', () => {
    const e = newGame(6);
    expect(e.narratorAction({ type: 'pause' }, 0)).toMatchObject({ error: 'notNow' });
  });

  it('fige le minuteur, refuse les actions, puis repart avec le temps restant', () => {
    const { e, clock } = toWolfTurn();
    const left = e.snapshot.phase.deadline! - clock.now;
    expect(e.narratorAction({ type: 'pause' }, clock.now).ok).toBe(true);

    clock.add(left + 60_000); // bien après la fin normale du tour
    e.advance(clock.now);
    expect(e.snapshot.phase).toMatchObject({ step: 'wolves', stage: 'open' });
    const wolf = one(e, 'loup');
    expect(e.submitAction(wolf.id, { type: 'wolves.pick', target: one(e, 'voyante').id }, clock.now)).toMatchObject({
      error: 'paused',
    });
    expect(e.viewFor(null, clock.now).paused).toMatchObject({ reason: 'narrator' });

    expect(e.narratorAction({ type: 'resume' }, clock.now).ok).toBe(true);
    expect(e.snapshot.paused).toBeNull();
    expect(e.snapshot.phase.deadline! - clock.now).toBe(left);
  });

  it('une réplique finie pendant la pause : la suite vient à la reprise', () => {
    const { e, clock } = toWolfTurn();
    for (const w of e.snapshot.players.filter((p) => p.role === 'loup')) {
      e.submitAction(w.id, { type: 'wolves.pick', target: one(e, 'voyante').id }, clock.now);
    }
    const seq = e.snapshot.speech!.current!.seq; // « Les loups se rendorment »
    e.narratorAction({ type: 'pause' }, clock.now);
    e.narrationEnded(seq, clock.now);
    expect(e.snapshot.speech?.current?.seq).toBe(seq);
    e.narratorAction({ type: 'resume' }, clock.now);
    expect(e.snapshot.speech?.current?.seq).not.toBe(seq);
  });

  it('pause pour narrateur déconnecté : reprise seulement à son retour, pas sur une pause voulue', () => {
    const { e, clock } = toWolfTurn();
    expect(e.pauseForDisconnect(clock.now).ok).toBe(true);
    expect(e.snapshot.paused?.reason).toBe('disconnect');
    e.resumeAfterReconnect(clock.add(1_000));
    expect(e.snapshot.paused).toBeNull();

    e.narratorAction({ type: 'pause' }, clock.now);
    e.resumeAfterReconnect(clock.add(1_000));
    expect(e.snapshot.paused?.reason).toBe('narrator');
  });
});
