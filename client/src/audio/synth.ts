// Bruitages et ambiances synthétisés (Web Audio), repris du prototype.
// Utilisés en secours quand un fichier client/public/sfx/{id}.mp3 manque.

import type { AmbientId, SfxId } from '@lg/shared';

interface Kit {
  ctx: AudioContext;
  out: GainNode;
  reverb: ConvolverNode;
  noise: AudioBuffer;
}

let kit: Kit | null = null;

function makeKit(ctx: AudioContext, out: GainNode): Kit {
  const length = ctx.sampleRate * 2.5;
  const impulse = ctx.createBuffer(2, length, ctx.sampleRate);
  for (let c = 0; c < 2; c++) {
    const d = impulse.getChannelData(c);
    for (let i = 0; i < length; i++) d[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / length, 3);
  }
  const reverb = ctx.createConvolver();
  reverb.buffer = impulse;
  const wet = ctx.createGain();
  wet.gain.value = 0.35;
  reverb.connect(wet);
  wet.connect(out);
  const noise = ctx.createBuffer(1, ctx.sampleRate * 2, ctx.sampleRate);
  const nd = noise.getChannelData(0);
  for (let i = 0; i < nd.length; i++) nd[i] = Math.random() * 2 - 1;
  return { ctx, out, reverb, noise };
}

function getKit(ctx: AudioContext, out: GainNode): Kit {
  if (!kit || kit.ctx !== ctx || kit.out !== out) kit = makeKit(ctx, out);
  return kit;
}

function bus(k: Kit, dest: AudioNode, wet: boolean): GainNode {
  const g = k.ctx.createGain();
  g.connect(dest);
  if (wet) g.connect(k.reverb);
  return g;
}

function env(g: GainNode, t: number, attack: number, peak: number, decay: number): void {
  g.gain.setValueAtTime(0.0001, t);
  g.gain.exponentialRampToValueAtTime(peak, t + attack);
  g.gain.exponentialRampToValueAtTime(0.0001, t + attack + decay);
}

function osc(k: Kit, type: OscillatorType, f: number, t: number, dur: number, peak: number, dest: AudioNode, attack = 0.01) {
  const o = k.ctx.createOscillator();
  const g = k.ctx.createGain();
  o.type = type;
  o.frequency.setValueAtTime(f, t);
  o.connect(g);
  g.connect(dest);
  env(g, t, attack, peak, dur);
  o.start(t);
  o.stop(t + dur + 0.1);
  return o;
}

function noise(k: Kit, t: number, dur: number, peak: number, type: BiquadFilterType, freq: number, q: number, dest: AudioNode, attack = 0.005) {
  const s = k.ctx.createBufferSource();
  const f = k.ctx.createBiquadFilter();
  const g = k.ctx.createGain();
  s.buffer = k.noise;
  s.loop = true;
  f.type = type;
  f.frequency.value = freq;
  f.Q.value = q;
  s.connect(f);
  f.connect(g);
  g.connect(dest);
  env(g, t, attack, peak, dur);
  s.start(t, Math.random());
  s.stop(t + dur + 0.1);
  return f;
}

type Sound = (k: Kit, t: number, out: AudioNode) => number;

const howl: Sound = (k, t, out) => {
  const d = bus(k, out, true);
  const lp = k.ctx.createBiquadFilter();
  lp.type = 'lowpass';
  lp.frequency.value = 1800;
  lp.connect(d);
  for (const [delay, detune] of [
    [0, 1],
    [0.5, 1.5],
  ] as const) {
    const s = t + delay;
    const g = k.ctx.createGain();
    const lfo = k.ctx.createOscillator();
    const lg = k.ctx.createGain();
    const voices = [k.ctx.createOscillator(), k.ctx.createOscillator()];
    voices[0]!.type = 'sawtooth';
    voices[1]!.type = 'sine';
    for (const v of voices) {
      v.frequency.setValueAtTime(320 * detune, s);
      v.frequency.exponentialRampToValueAtTime(640 * detune, s + 0.9);
      v.frequency.setValueAtTime(640 * detune, s + 1.8);
      v.frequency.exponentialRampToValueAtTime(380 * detune, s + 3);
      v.connect(g);
      lg.connect(v.frequency);
    }
    lfo.frequency.value = 5.5;
    lg.gain.value = 9;
    lfo.connect(lg);
    g.connect(lp);
    g.gain.setValueAtTime(0.0001, s);
    g.gain.exponentialRampToValueAtTime(0.12, s + 0.5);
    g.gain.setValueAtTime(0.12, s + 2.2);
    g.gain.exponentialRampToValueAtTime(0.0001, s + 3.2);
    for (const x of [...voices, lfo]) {
      x.start(s);
      x.stop(s + 3.3);
    }
  }
  return 2.4;
};

const doom: Sound = (k, t, out) => {
  const d = bus(k, out, true);
  for (const f of [55, 82.4, 110]) osc(k, 'sawtooth', f, t, 3.5, 0.07, d, 0.6);
  return 1.5;
};

const shimmer: Sound = (k, t, out) => {
  const d = bus(k, out, true);
  [1318, 1760, 2093, 2637, 3136, 2349, 1975].forEach((f, i) => osc(k, 'sine', f, t + i * 0.12, 1.4, 0.07, d, 0.02));
  return 1.2;
};

const SOUNDS: Record<SfxId, Sound | null> = {
  amb_night: null,
  amb_day: null,
  snore(k, t, out) {
    const d = bus(k, out, false);
    for (let i = 0; i < 2; i++) {
      const s = t + i * 2.4;
      const f = noise(k, s, 1.3, 0.35, 'lowpass', 260, 4, d, 1.1);
      f.frequency.linearRampToValueAtTime(520, s + 1.2);
      const o = osc(k, 'sawtooth', 70, s, 1.3, 0.06, d, 1.1);
      o.frequency.linearRampToValueAtTime(95, s + 1.2);
      noise(k, s + 1.4, 0.7, 0.08, 'bandpass', 900, 1, d, 0.3);
    }
    return 2.2;
  },
  howl,
  growl(k, t, out) {
    const d = bus(k, out, true);
    const f = noise(k, t, 1.6, 0.4, 'lowpass', 180, 6, d, 0.3);
    f.frequency.linearRampToValueAtTime(320, t + 1.4);
    const o = osc(k, 'sawtooth', 55, t, 1.6, 0.08, d, 0.3);
    o.frequency.linearRampToValueAtTime(75, t + 1.4);
    return 1.4;
  },
  seer: shimmer,
  witch(k, t, out) {
    const d = bus(k, out, true);
    for (let i = 0; i < 18; i++) {
      const s = t + Math.random() * 2;
      const o = osc(k, 'sine', 180 + Math.random() * 200, s, 0.12, 0.12, d, 0.005);
      o.frequency.exponentialRampToValueAtTime(500 + Math.random() * 500, s + 0.1);
    }
    noise(k, t, 2.2, 0.05, 'lowpass', 300, 1, d, 0.4);
    return 1.6;
  },
  rooster(k, t, out) {
    const d = bus(k, out, true);
    const notes: Array<[number, number, number]> = [
      [600, 0, 0.18],
      [900, 0.22, 0.2],
      [1100, 0.46, 0.55],
      [800, 1.05, 0.35],
    ];
    for (const [f, s, dur] of notes) {
      const o = osc(k, 'sawtooth', f, t + s, dur, 0.05, d, 0.02);
      o.frequency.exponentialRampToValueAtTime(f * 1.15, t + s + dur * 0.7);
    }
    return 1.6;
  },
  bell(k, t, out) {
    const d = bus(k, out, true);
    for (const [f, p] of [
      [196, 0.25],
      [392, 0.12],
      [466, 0.08],
      [588, 0.06],
      [784, 0.04],
    ] as const) {
      osc(k, 'sine', f, t, 3.2, p, d, 0.005);
    }
    return 1.2;
  },
  reload(k, t, out) {
    const d = bus(k, out, true);
    noise(k, t, 0.03, 0.6, 'highpass', 2500, 1, d);
    noise(k, t + 0.18, 0.03, 0.5, 'highpass', 3000, 1, d);
    noise(k, t + 0.7, 0.09, 0.6, 'bandpass', 1300, 2, d);
    noise(k, t + 0.95, 0.07, 0.7, 'bandpass', 1700, 2, d);
    osc(k, 'square', 140, t + 0.95, 0.04, 0.15, d);
    return 1.4;
  },
  gunshot(k, t, out) {
    const d = bus(k, out, true);
    noise(k, t, 0.7, 1, 'lowpass', 2200, 0.7, d);
    const o = osc(k, 'sine', 110, t, 0.4, 0.8, d);
    o.frequency.exponentialRampToValueAtTime(40, t + 0.35);
    return 1;
  },
  drumroll(k, t, out) {
    const d = bus(k, out, true);
    for (let i = 0; i < 34; i++) noise(k, t + i * 0.045, 0.05, 0.08 + i * 0.006, 'bandpass', 260, 1.2, d);
    const o = osc(k, 'sine', 90, t + 1.6, 0.6, 0.7, d);
    o.frequency.exponentialRampToValueAtTime(45, t + 2.1);
    noise(k, t + 1.6, 0.3, 0.4, 'lowpass', 500, 1, d);
    return 2.2;
  },
  card: shimmer,
  village_win(k, t, out) {
    const d = bus(k, out, true);
    for (const [f, s] of [
      [523, 0],
      [659, 0.18],
      [784, 0.36],
      [1047, 0.54],
      [784, 0.9],
      [1047, 1.08],
    ] as const) {
      osc(k, 'square', f, t + s, 0.5, 0.05, d);
      osc(k, 'triangle', f / 2, t + s, 0.5, 0.08, d);
    }
    return 1.6;
  },
  wolves_win(k, t, out) {
    doom(k, t, out);
    return howl(k, t + 0.4, out) + 0.4;
  },
  // Sans fichier MP3, ces sons-là sont simplement omis (le synthé ne les imite pas bien).
  cry: null,
  cheer: null,
  cupid: null,
  guardian: null,
  raven: null,
};

/** Joue un bruitage synthétisé ; renvoie sa durée utile en secondes (0 si inconnu). */
export function playSynth(ctx: AudioContext, out: GainNode, id: SfxId): number {
  const sound = SOUNDS[id];
  if (!sound) return 0;
  try {
    return sound(getKit(ctx, out), ctx.currentTime + 0.05, out);
  } catch {
    return 0;
  }
}

/** Ambiance synthétisée en boucle ; renvoie une fonction pour l'arrêter. */
export function startSynthAmbient(ctx: AudioContext, out: GainNode, kind: AmbientId): () => void {
  const k = getKit(ctx, out);
  let bed: AudioBufferSourceNode | null = null;
  if (kind === 'amb_night') {
    bed = ctx.createBufferSource();
    const f = ctx.createBiquadFilter();
    const g = ctx.createGain();
    bed.buffer = k.noise;
    bed.loop = true;
    f.type = 'bandpass';
    f.frequency.value = 500;
    f.Q.value = 0.6;
    g.gain.value = 0.035;
    bed.connect(f);
    f.connect(g);
    g.connect(out);
    bed.start();
  }
  const tick = () => {
    const t = ctx.currentTime + 0.05;
    if (kind === 'amb_night') {
      // grillons, et parfois une chouette
      for (let i = 0; i < 3; i++) osc(k, 'sine', 4400 + Math.random() * 300, t + i * 0.06 + Math.random() * 0.4, 0.03, 0.025, out, 0.004);
      if (Math.random() < 0.15) {
        osc(k, 'sine', 420, t + 0.5, 0.35, 0.05, out, 0.05);
        osc(k, 'sine', 360, t + 0.95, 0.6, 0.05, out, 0.05);
      }
    } else if (Math.random() < 0.6) {
      // oiseaux
      const s = t + Math.random() * 0.5;
      const count = 2 + Math.floor(Math.random() * 4);
      for (let i = 0; i < count; i++) {
        const o = osc(k, 'sine', 2400 + Math.random() * 1600, s + i * 0.11, 0.08, 0.03, out, 0.005);
        o.frequency.exponentialRampToValueAtTime(3800 + Math.random() * 900, s + i * 0.11 + 0.07);
      }
    }
  };
  tick();
  const timer = setInterval(tick, kind === 'amb_night' ? 700 : 1400);
  return () => {
    clearInterval(timer);
    try {
      bed?.stop();
    } catch {
      // déjà arrêté
    }
  };
}
