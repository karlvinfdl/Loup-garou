import { describe, expect, it } from 'vitest';
import { drawCardId, seededRng, type Action, type CardId, type GameOptions, type GameState, type RoleId } from '@lg/shared';
import { GameEngine } from '../src/engine/GameEngine';
import { Clock, everyoneVotes, newGame, one, settle, skipDebate, startToNight, step } from './helpers';

// Rôles spéciaux, cartes secrètes et combinaisons délicates.

type Plan = Partial<Record<string, { role: RoleId; action: Action }>>;

const alive = (e: GameEngine, id: string) => e.snapshot.players.find((p) => p.id === id)?.alive;
const pack = (e: GameEngine) =>
  e.snapshot.players.filter((p) => p.alive && (p.role === 'loup' || p.role === 'loup-blanc'));

/** Action par défaut d'un tour de nuit : ne rien faire de marquant. */
function defaultAction(e: GameEngine, clock: Clock, s: string): { role: RoleId; action: Action } {
  switch (s) {
    case 'cupid': {
      const [a, b] = e.snapshot.players.filter((p) => p.role !== 'cupidon');
      return { role: 'cupidon', action: { type: 'cupid.pick', a: a!.id, b: b!.id } };
    }
    case 'guardian': {
      const g = one(e, 'salvateur');
      const night = e.viewFor(g.id, clock.now).me!.night!.guardian!;
      const wolfIds = pack(e).map((p) => p.id);
      const target = night.targets.find((t) => wolfIds.includes(t) && t !== night.lastProtected)!;
      return { role: 'salvateur', action: { type: 'guardian.protect', target } };
    }
    case 'white_wolf':
      return { role: 'loup-blanc', action: { type: 'whiteWolf.pick', target: null } };
    case 'seer':
      return { role: 'voyante', action: { type: 'seer.done' } };
    case 'witch':
      return { role: 'sorciere', action: { type: 'witch.decide', save: false, poison: null } };
    case 'raven':
      return { role: 'corbeau', action: { type: 'raven.pick', target: null } };
    default:
      throw new Error(`Pas d'action par défaut pour ${s}`);
  }
}

/** Joue une nuit entière : les loups visent `victim`, les autres suivent le plan ou ne font rien. */
function playNight(e: GameEngine, clock: Clock, victim: string, plan: Plan = {}): void {
  settle(e, clock);
  for (let i = 0; i < 30 && e.snapshot.phase.name === 'night'; i++) {
    const s = step(e)!;
    if (s === 'wolves') {
      for (const w of pack(e)) e.submitAction(w.id, { type: 'wolves.pick', target: victim }, clock.now);
    } else {
      const { role, action } = plan[s] ?? defaultAction(e, clock, s);
      const r = e.submitAction(one(e, role).id, action, clock.now);
      if (!r.ok) throw new Error(`${s} : ${r.message}`);
    }
    settle(e, clock);
  }
}

/** Copie l'état d'une partie en le modifiant (pour donner une carte précise, par exemple). */
function forge(e: GameEngine, change: (s: GameState) => void, seed = 3): GameEngine {
  const s = structuredClone(e.snapshot) as GameState;
  change(s);
  return new GameEngine(s, seededRng(seed));
}

function game(players: number, options: Partial<GameOptions>, seed = 1) {
  const clock = new Clock();
  const e = newGame(players, options, seed);
  startToNight(e, clock);
  return { e, clock };
}

const giveCard = (e: GameEngine, playerId: string, id: CardId) =>
  forge(e, (s) => {
    s.cards = { ...s.cards, [playerId]: { id, night: 1 } };
    s.cardLog = [...s.cardLog, { playerId, card: id, night: 1, used: null }];
  });

describe('cupidon et amoureux', () => {
  const OPTIONS = { wolves: 1, specialRoles: ['cupidon', 'chasseur'] as RoleId[] }; // + 2 villageois

  it('lie un loup et un villageois : si l’un meurt, l’autre meurt de chagrin', () => {
    const { e, clock } = game(5, OPTIONS);
    const wolf = one(e, 'loup');
    const [v1, v2] = e.snapshot.players.filter((p) => p.role === 'villageois');
    playNight(e, clock, v1!.id, {
      cupid: { role: 'cupidon', action: { type: 'cupid.pick', a: wolf.id, b: v1!.id } },
    });
    expect(alive(e, v1!.id)).toBe(false);
    expect(alive(e, wolf.id)).toBe(false);
    expect(e.snapshot.winner).toBe('village');
    expect(alive(e, v2!.id)).toBe(true);
  });

  it('les amoureux savent qui ils aiment', () => {
    const { e, clock } = game(5, OPTIONS);
    const wolf = one(e, 'loup');
    const v1 = one(e, 'villageois');
    settle(e, clock);
    e.submitAction(one(e, 'cupidon').id, { type: 'cupid.pick', a: wolf.id, b: v1.id }, clock.now);
    settle(e, clock);
    expect(e.viewFor(wolf.id, clock.now).me?.lover).toMatchObject({ id: v1.id });
    expect(e.viewFor(v1.id, clock.now).me?.lover).toMatchObject({ id: wolf.id });
    expect(e.viewFor(one(e, 'chasseur').id, clock.now).me?.lover ?? null).toBeNull();
  });

  it('les amoureux loup + villageois gagnent s’ils restent seuls', () => {
    const { e, clock } = game(5, OPTIONS);
    const wolf = one(e, 'loup');
    const [v1, v2] = e.snapshot.players.filter((p) => p.role === 'villageois');
    playNight(e, clock, v2!.id, {
      cupid: { role: 'cupidon', action: { type: 'cupid.pick', a: wolf.id, b: v1!.id } },
    });
    skipDebate(e, clock);
    // Le chasseur est éliminé et abat Cupidon : il ne reste que le couple.
    everyoneVotes(e, clock, one(e, 'chasseur').id);
    e.submitAction(one(e, 'chasseur').id, { type: 'hunter.shoot', target: one(e, 'cupidon').id }, clock.now);
    settle(e, clock);
    expect(e.snapshot.winner).toBe('amoureux');
    expect(e.takeCues().at(-1)?.audioId).toBe('lovers_win');
  });

  it('égalité : le chasseur abat le loup amoureux, son amoureux meurt de chagrin, il ne reste personne', () => {
    const { e, clock } = game(5, OPTIONS);
    const wolf = one(e, 'loup');
    const [v1, v2] = e.snapshot.players.filter((p) => p.role === 'villageois');
    playNight(e, clock, v2!.id, {
      cupid: { role: 'cupidon', action: { type: 'cupid.pick', a: wolf.id, b: v1!.id } },
    });
    skipDebate(e, clock);
    everyoneVotes(e, clock, one(e, 'cupidon').id);
    playNight(e, clock, one(e, 'chasseur').id);
    e.submitAction(one(e, 'chasseur').id, { type: 'hunter.shoot', target: wolf.id }, clock.now);
    settle(e, clock);
    expect(e.snapshot.players.every((p) => !p.alive)).toBe(true);
    expect(e.snapshot.winner).toBe('personne');
  });

  it('un chasseur amoureux qui meurt de chagrin tire quand même', () => {
    const { e, clock } = game(5, OPTIONS);
    const hunter = one(e, 'chasseur');
    const [v1] = e.snapshot.players.filter((p) => p.role === 'villageois');
    playNight(e, clock, v1!.id, {
      cupid: { role: 'cupidon', action: { type: 'cupid.pick', a: hunter.id, b: v1!.id } },
    });
    expect(alive(e, hunter.id)).toBe(false);
    expect(e.snapshot.phase).toMatchObject({ name: 'hunter', actor: hunter.id });
  });

  it('refuse deux fois la même personne', () => {
    const { e, clock } = game(5, OPTIONS);
    const v = one(e, 'villageois');
    expect(e.submitAction(one(e, 'cupidon').id, { type: 'cupid.pick', a: v.id, b: v.id }, clock.now).ok).toBe(false);
  });
});

describe('salvateur', () => {
  const OPTIONS = { wolves: 1, specialRoles: ['salvateur', 'sorciere'] as RoleId[] }; // + 3 villageois

  it('protège la victime des loups : personne ne meurt', () => {
    const { e, clock } = game(6, OPTIONS);
    const v = one(e, 'villageois');
    playNight(e, clock, v.id, { guardian: { role: 'salvateur', action: { type: 'guardian.protect', target: v.id } } });
    expect(alive(e, v.id)).toBe(true);
  });

  it('salvateur + sorcière sur la même cible : la cible survit, sans erreur', () => {
    const { e, clock } = game(6, OPTIONS);
    const v = one(e, 'villageois');
    playNight(e, clock, v.id, {
      guardian: { role: 'salvateur', action: { type: 'guardian.protect', target: v.id } },
      witch: { role: 'sorciere', action: { type: 'witch.decide', save: true, poison: null } },
    });
    expect(alive(e, v.id)).toBe(true);
    expect(e.snapshot.players.filter((p) => !p.alive)).toEqual([]);
  });

  it('ne protège pas deux nuits de suite la même personne', () => {
    const { e, clock } = game(6, OPTIONS);
    const [v1, v2] = e.snapshot.players.filter((p) => p.role === 'villageois');
    playNight(e, clock, v2!.id, { guardian: { role: 'salvateur', action: { type: 'guardian.protect', target: v1!.id } } });
    skipDebate(e, clock);
    everyoneVotes(e, clock, null);
    settle(e, clock);
    expect(step(e)).toBe('guardian');
    expect(
      e.submitAction(one(e, 'salvateur').id, { type: 'guardian.protect', target: v1!.id }, clock.now),
    ).toMatchObject({ error: 'sameAsLastNight' });
  });
});

describe('loup blanc', () => {
  const OPTIONS = { wolves: 1, specialRoles: ['loup-blanc', 'voyante', 'sorciere'] as RoleId[] }; // + 3 villageois

  it('joue avec la meute, tue un loup une nuit sur deux, et gagne seul', () => {
    const { e, clock } = game(7, OPTIONS);
    const wolf = one(e, 'loup');
    const white = one(e, 'loup-blanc');
    const [v1, v2, v3] = e.snapshot.players.filter((p) => p.role === 'villageois');
    expect(e.viewFor(white.id, clock.now).me?.night?.wolves).toBeDefined();
    playNight(e, clock, v1!.id);
    skipDebate(e, clock);
    everyoneVotes(e, clock, v2!.id);
    playNight(e, clock, v3!.id, {
      white_wolf: { role: 'loup-blanc', action: { type: 'whiteWolf.pick', target: wolf.id } },
    });
    expect(alive(e, wolf.id)).toBe(false);
    expect(e.snapshot.winner).toBeNull();
    skipDebate(e, clock);
    everyoneVotes(e, clock, one(e, 'voyante').id);
    playNight(e, clock, one(e, 'sorciere').id);
    expect(e.snapshot.winner).toBe('loup-blanc');
  });

  it('n’a pas de tour les nuits impaires', () => {
    const { e, clock } = game(7, OPTIONS);
    const seen: string[] = [];
    settle(e, clock);
    for (let i = 0; i < 30 && e.snapshot.phase.name === 'night'; i++) {
      seen.push(step(e)!);
      if (step(e) === 'wolves') {
        for (const w of pack(e)) e.submitAction(w.id, { type: 'wolves.pick', target: one(e, 'villageois').id }, clock.now);
      } else {
        const { role, action } = defaultAction(e, clock, step(e)!);
        e.submitAction(one(e, role).id, action, clock.now);
      }
      settle(e, clock);
    }
    expect(seen).not.toContain('white_wolf');
  });
});

describe('corbeau', () => {
  const OPTIONS = { wolves: 1, specialRoles: ['corbeau', 'sorciere'] as RoleId[] }; // + 4 villageois

  it('son accusé part avec 2 voix ; l’égalité avec un autre sauve tout le monde', () => {
    const { e, clock } = game(7, OPTIONS);
    const [v1, v2, , v4] = e.snapshot.players.filter((p) => p.role === 'villageois');
    playNight(e, clock, v4!.id, { raven: { role: 'corbeau', action: { type: 'raven.pick', target: v1!.id } } });
    const cues = e.takeCues().map((c) => c.ttsText ?? '');
    expect(cues.some((t) => t.includes(v1!.name))).toBe(true);
    skipDebate(e, clock);
    const voters = e.snapshot.players.filter((p) => p.alive && p.id !== v1!.id && p.id !== v2!.id).slice(0, 2);
    // Deux voix contre v2, les autres ne votent pour personne : 2 contre 2 (avec le corbeau).
    for (const p of e.snapshot.players.filter((x) => x.alive)) {
      const target = voters.some((x) => x.id === p.id) ? v2!.id : null;
      e.submitAction(p.id, { type: 'vote', target }, clock.now);
    }
    settle(e, clock);
    expect(alive(e, v1!.id)).toBe(true);
    expect(alive(e, v2!.id)).toBe(true);
  });

  it('sans autre vote, l’accusé du corbeau est éliminé', () => {
    const { e, clock } = game(7, OPTIONS);
    const [v1, , , v4] = e.snapshot.players.filter((p) => p.role === 'villageois');
    playNight(e, clock, v4!.id, { raven: { role: 'corbeau', action: { type: 'raven.pick', target: v1!.id } } });
    skipDebate(e, clock);
    everyoneVotes(e, clock, null);
    expect(alive(e, v1!.id)).toBe(false);
  });
});

describe('rôles sans tour de nuit', () => {
  it('petite fille : voit la première lettre de la victime, jamais la sienne', () => {
    const { e, clock } = game(8, { wolves: 2, specialRoles: ['petite-fille'] });
    const girl = one(e, 'petite-fille');
    const wolves = pack(e);
    const v = one(e, 'villageois');
    e.submitAction(wolves[0]!.id, { type: 'wolves.pick', target: v.id }, clock.now);
    e.submitAction(wolves[1]!.id, { type: 'wolves.pick', target: girl.id }, clock.now);
    const night = e.viewFor(girl.id, clock.now).me?.night;
    expect(night?.spy?.letters).toEqual(expect.arrayContaining(['J', '…']));
    expect(JSON.stringify(night)).not.toContain(v.id);
  });

  it('chaperon rouge : survit tant que le chasseur vit', () => {
    const { e, clock } = game(6, { wolves: 1, specialRoles: ['chaperon-rouge', 'chasseur'] });
    const red = one(e, 'chaperon-rouge');
    playNight(e, clock, red.id);
    expect(alive(e, red.id)).toBe(true);
    skipDebate(e, clock);
    everyoneVotes(e, clock, one(e, 'chasseur').id);
    e.submitAction(one(e, 'chasseur').id, { type: 'hunter.shoot', target: one(e, 'villageois').id }, clock.now);
    settle(e, clock);
    playNight(e, clock, red.id);
    expect(alive(e, red.id)).toBe(false);
  });

  it('ancien : survit à la première attaque seulement', () => {
    const { e, clock } = game(6, { wolves: 1, specialRoles: ['ancien'] });
    const elder = one(e, 'ancien');
    playNight(e, clock, elder.id);
    expect(alive(e, elder.id)).toBe(true);
    skipDebate(e, clock);
    everyoneVotes(e, clock, null);
    playNight(e, clock, elder.id);
    expect(alive(e, elder.id)).toBe(false);
  });

  it('idiot : épargné par le vote, révélé, ne vote plus, puis tué la nuit', () => {
    const { e, clock } = game(7, { wolves: 1, specialRoles: ['idiot'] });
    const idiot = one(e, 'idiot');
    const [v1, v2] = e.snapshot.players.filter((p) => p.role === 'villageois');
    playNight(e, clock, v1!.id);
    skipDebate(e, clock);
    everyoneVotes(e, clock, idiot.id);
    expect(alive(e, idiot.id)).toBe(true);
    const pub = e.viewFor(v2!.id, clock.now).players.find((p) => p.id === idiot.id);
    expect(pub).toMatchObject({ role: 'idiot', noVote: true });
    playNight(e, clock, v2!.id);
    skipDebate(e, clock);
    expect(e.viewFor(idiot.id, clock.now).me?.canVote).toBe(false);
    expect(e.submitAction(idiot.id, { type: 'vote', target: null }, clock.now)).toMatchObject({ error: 'idiotNoVote' });
    everyoneVotes(e, clock, null);
    playNight(e, clock, idiot.id);
    expect(alive(e, idiot.id)).toBe(false);
  });
});

describe('cartes secrètes', () => {
  /** Une partie arrêtée au début du premier débat. */
  function atDebate(players = 7, options: Partial<GameOptions> = { wolves: 1, specialRoles: ['voyante', 'sorciere'] }) {
    const { e, clock } = game(players, options);
    playNight(e, clock, e.snapshot.players.filter((p) => p.role === 'villageois').at(-1)!.id);
    expect(e.snapshot.phase).toMatchObject({ name: 'debate', stage: 'open' });
    return { e, clock };
  }

  it('en mode écran, un joueur vivant reçoit une carte chaque matin, en secret', () => {
    const { e } = atDebate(7, { wolves: 1, specialRoles: ['voyante', 'sorciere'], secretCards: 'screen' });
    const held = Object.keys(e.snapshot.cards);
    expect(held).toHaveLength(1);
    const card = e.snapshot.cards[held[0]!]!.id;
    expect(e.viewFor(held[0]!, 0).me?.card?.id).toBe(card);
    const other = e.snapshot.players.find((p) => p.id !== held[0])!;
    expect(JSON.stringify(e.viewFor(other.id, 0))).not.toContain(`"${card}"`);
    expect(JSON.stringify(e.viewFor(null, 0))).not.toContain(`"${card}"`);
  });

  it('fusil : abat un joueur pendant le débat, puis le débat reprend', () => {
    const base = atDebate();
    const holder = one(base.e, 'voyante');
    const e = giveCard(base.e, holder.id, 'fusil');
    const victim = one(e, 'villageois');
    expect(e.submitAction(holder.id, { type: 'card.use', target: victim.id }, base.clock.now).ok).toBe(true);
    settle(e, base.clock);
    expect(alive(e, victim.id)).toBe(false);
    expect(e.snapshot.cards[holder.id]).toBeUndefined();
    expect(e.snapshot.phase).toMatchObject({ name: 'debate', stage: 'open' });
  });

  it('un loup ne peut pas tirer au fusil', () => {
    const base = atDebate();
    const wolf = one(base.e, 'loup');
    const e = giveCard(base.e, wolf.id, 'fusil');
    expect(e.viewFor(wolf.id, base.clock.now).me?.card).toMatchObject({ id: 'fusil', usableNow: false });
    const victim = one(e, 'villageois');
    expect(e.submitAction(wolf.id, { type: 'card.use', target: victim.id }, base.clock.now).ok).toBe(false);
    expect(alive(e, victim.id)).toBe(true);
  });

  it('un loup ne reçoit que le déguisement', () => {
    for (let seed = 1; seed <= 40; seed++) {
      expect(drawCardId(seededRng(seed), true)).toBe('deguisement');
    }
    const drawn = new Set(Array.from({ length: 200 }, (_, i) => drawCardId(seededRng(i))));
    expect(drawn.size).toBeGreaterThan(5);
  });

  it('une carte ne sert qu’au bon moment, et une seule fois', () => {
    const base = atDebate();
    const holder = one(base.e, 'voyante');
    const e = giveCard(base.e, holder.id, 'baillon');
    const v = one(e, 'villageois');
    expect(e.submitAction(holder.id, { type: 'card.use', target: holder.id }, base.clock.now)).toMatchObject({
      error: 'badTarget',
    });
    expect(e.submitAction(holder.id, { type: 'card.use', target: v.id }, base.clock.now).ok).toBe(true);
    expect(e.snapshot.day?.gagged).toBe(v.id);
    expect(e.submitAction(holder.id, { type: 'card.use', target: v.id }, base.clock.now)).toMatchObject({
      error: 'noCard',
    });
    const other = giveCard(base.e, holder.id, 'protection');
    expect(other.submitAction(holder.id, { type: 'card.use' }, base.clock.now)).toMatchObject({ error: 'cardNotNow' });
  });

  it('lettre anonyme : lue par le narrateur, gros mots masqués', () => {
    const base = atDebate();
    const holder = one(base.e, 'voyante');
    const e = giveCard(base.e, holder.id, 'lettre');
    e.takeCues();
    expect(e.submitAction(holder.id, { type: 'card.use', message: '' }, base.clock.now)).toMatchObject({
      error: 'badMessage',
    });
    expect(e.submitAction(holder.id, { type: 'card.use', message: 'Méfiez-vous, connard' }, base.clock.now).ok).toBe(
      true,
    );
    const text = e.takeCues().map((c) => c.ttsText ?? '').join(' ');
    expect(text).toContain('Méfiez-vous');
    expect(text).not.toContain('connard');
    expect(text).not.toContain(holder.name);
  });

  it('bulletin double : la voix compte deux fois', () => {
    const base = atDebate();
    const holder = one(base.e, 'voyante');
    const e = giveCard(base.e, holder.id, 'double');
    const [a, b] = e.snapshot.players.filter((p) => p.alive && p.role === 'villageois');
    skipDebate(e, base.clock);
    const third = e.snapshot.players.find((p) => p.alive && p.id !== holder.id && p.id !== a!.id && p.id !== b!.id)!;
    for (const p of e.snapshot.players.filter((x) => x.alive)) {
      const target = p.id === holder.id ? a!.id : p.id === third.id ? b!.id : null;
      e.submitAction(p.id, { type: 'vote', target }, base.clock.now);
    }
    settle(e, base.clock);
    expect(alive(e, a!.id)).toBe(false);
    expect(alive(e, b!.id)).toBe(true);
  });

  it('potion de protection : survit une fois aux loups', () => {
    const base = atDebate();
    const v = one(base.e, 'villageois');
    const e = giveCard(base.e, v.id, 'protection');
    skipDebate(e, base.clock);
    everyoneVotes(e, base.clock, null);
    playNight(e, base.clock, v.id);
    expect(alive(e, v.id)).toBe(true);
    expect(e.snapshot.cards[v.id]).toBeUndefined();
  });

  it('piège : les loups attaquent le piégé, il survit et un loup meurt', () => {
    const base = atDebate(8, { wolves: 2, specialRoles: ['voyante', 'sorciere'] });
    const holder = one(base.e, 'voyante');
    const e = giveCard(base.e, holder.id, 'piege');
    const v = one(e, 'villageois');
    expect(e.submitAction(holder.id, { type: 'card.use', target: v.id }, base.clock.now).ok).toBe(true);
    skipDebate(e, base.clock);
    everyoneVotes(e, base.clock, null);
    playNight(e, base.clock, v.id);
    expect(alive(e, v.id)).toBe(true);
    expect(pack(e)).toHaveLength(1);
  });

  it('amulette : dévoré, le prénom d’un loup est révélé', () => {
    const base = atDebate(8, { wolves: 2, specialRoles: ['voyante', 'sorciere'] });
    const v = one(base.e, 'villageois');
    const e = giveCard(base.e, v.id, 'amulette');
    skipDebate(e, base.clock);
    everyoneVotes(e, base.clock, null);
    e.takeCues();
    playNight(e, base.clock, v.id);
    const text = e.takeCues().map((c) => c.ttsText ?? '').join(' ');
    expect(alive(e, v.id)).toBe(false);
    expect(pack(e).some((w) => text.includes(w.name))).toBe(true);
  });

  it('œil de chouette : apprend le prénom d’un non-loup, dans son carnet', () => {
    const base = atDebate();
    const holder = one(base.e, 'voyante');
    const e = giveCard(base.e, holder.id, 'chouette');
    expect(e.submitAction(holder.id, { type: 'card.use' }, base.clock.now).ok).toBe(true);
    const notes = e.snapshot.notes[holder.id] ?? [];
    expect(notes.at(-1)).toMatch(/n’est pas un loup/);
    expect(notes.at(-1)).not.toContain(`${one(e, 'loup').name} `);
  });

  it('déguisement : la voyante voit le camp inverse', () => {
    const base = atDebate();
    const wolf = one(base.e, 'loup');
    const e = giveCard(base.e, wolf.id, 'deguisement');
    skipDebate(e, base.clock);
    everyoneVotes(e, base.clock, null);
    settle(e, base.clock);
    for (const w of pack(e)) e.submitAction(w.id, { type: 'wolves.pick', target: one(e, 'villageois').id }, base.clock.now);
    settle(e, base.clock);
    expect(step(e)).toBe('seer');
    const seer = one(e, 'voyante');
    expect(e.submitAction(seer.id, { type: 'seer.look', target: wolf.id }, base.clock.now).ok).toBe(true);
    expect(JSON.stringify(e.viewFor(seer.id, base.clock.now).me?.night)).toContain('villageois');
  });

  it('le récapitulatif de fin montre qui avait quelle carte', () => {
    const base = atDebate();
    const holder = one(base.e, 'voyante');
    const e = giveCard(base.e, holder.id, 'fusil');
    e.submitAction(holder.id, { type: 'card.use', target: one(e, 'loup').id }, base.clock.now);
    settle(e, base.clock);
    expect(e.snapshot.winner).toBe('village');
    const recap = e.viewFor(null, base.clock.now).recap;
    expect(JSON.stringify(recap?.cards)).toContain('fusil');
  });
});
