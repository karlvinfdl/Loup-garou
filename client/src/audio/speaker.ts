// Le haut-parleur de la partie : SEUL l'appareil narrateur joue du son.
// Ordre d'une réplique : bruitage → courte pause → voix. L'ambiance baisse pendant la voix.
// Secours : bruitages synthétisés, puis voix du navigateur, puis simple temps de lecture.

import type { AmbientId, NarrationCue, SfxId } from '@lg/shared';
import { playSynth, startSynthAmbient } from './synth';

export interface SoundSettings {
  /** Bruitages et ambiances. */
  sfxOn: boolean;
  /** Volume de l'ambiance, de 0 à 1. */
  ambientVolume: number;
  /** Cet appareil joue le son (désactivé quand on a transféré le son ailleurs). */
  soundHere: boolean;
}

const STORAGE_KEY = 'lg.sound';
const PAUSE_AFTER_SFX_MS = 300;
const MAX_SFX_WAIT_MS = 3000;
const DUCK_RATIO = 0.25;
const SPEECH_GUARD_MS = 14_000;
const MS_PER_WORD = 380;

const sleep = (ms: number) => new Promise<void>((r) => setTimeout(r, ms));

export function readingTime(text: string): number {
  const words = text.trim().split(/\s+/).length;
  return Math.min(9000, Math.max(1800, words * MS_PER_WORD));
}

function loadSettings(): SoundSettings {
  const fallback: SoundSettings = { sfxOn: true, ambientVolume: 0.5, soundHere: true };
  try {
    return { ...fallback, ...(JSON.parse(localStorage.getItem(STORAGE_KEY) ?? '{}') as Partial<SoundSettings>) };
  } catch {
    return fallback;
  }
}

class Speaker {
  private ctx: AudioContext | null = null;
  private sfxBus: GainNode | null = null;
  private ambientBus: GainNode | null = null;
  private voiceBus: GainNode | null = null;
  private readonly buffers = new Map<string, Promise<AudioBuffer | null>>();
  private ambient: AmbientId | null = null;
  private stopAmbient: (() => void) | null = null;
  private settingsValue = loadSettings();
  private readonly listeners = new Set<() => void>();

  get settings(): SoundSettings {
    return this.settingsValue;
  }

  /** Le son est bloqué tant qu'on n'a pas touché l'écran (règle des navigateurs, surtout iOS). */
  get locked(): boolean {
    return !this.ctx || this.ctx.state !== 'running';
  }

  readonly subscribe = (listener: () => void): (() => void) => {
    this.listeners.add(listener);
    return () => this.listeners.delete(listener);
  };

  private changed(): void {
    for (const l of this.listeners) l();
  }

  /** À appeler pendant un toucher (« Créer une partie », « Lancer »…) pour débloquer le son. */
  unlock(): void {
    try {
      if (!this.ctx) {
        const Ctx = window.AudioContext ?? (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
        this.ctx = new Ctx();
        const master = this.ctx.createGain();
        master.connect(this.ctx.destination);
        this.sfxBus = this.ctx.createGain();
        this.ambientBus = this.ctx.createGain();
        this.voiceBus = this.ctx.createGain();
        for (const g of [this.sfxBus, this.ambientBus, this.voiceBus]) g.connect(master);
        this.ambientBus.gain.value = this.settingsValue.ambientVolume;
        this.ctx.onstatechange = () => this.changed();
        // iOS : un son vide joué pendant le toucher ouvre la sortie audio.
        const silent = this.ctx.createBufferSource();
        silent.buffer = this.ctx.createBuffer(1, 1, 22_050);
        silent.connect(master);
        silent.start();
      }
      void this.ctx.resume().then(() => this.changed());
      window.speechSynthesis?.getVoices();
    } catch {
      // Pas de Web Audio : la voix du navigateur et les sous-titres prendront le relais.
    }
    this.changed();
  }

  update(patch: Partial<SoundSettings>): void {
    this.settingsValue = { ...this.settingsValue, ...patch };
    localStorage.setItem(STORAGE_KEY, JSON.stringify(this.settingsValue));
    if (this.ctx && this.ambientBus) {
      this.ambientBus.gain.setTargetAtTime(this.settingsValue.ambientVolume, this.ctx.currentTime, 0.2);
    }
    if (!this.settingsValue.sfxOn || !this.settingsValue.soundHere) this.halt();
    else if (this.ambient && !this.stopAmbient) this.startAmbient(this.ambient);
    this.changed();
  }

  /** Dit une réplique. La promesse se termine quand elle est finie. */
  async say(cue: NarrationCue, room: string): Promise<void> {
    const on = this.settingsValue.soundHere;
    if (cue.ambient !== undefined) this.setAmbient(cue.ambient);
    if (!on) return sleep(readingTime(cue.text));
    if (cue.sfx && this.settingsValue.sfxOn) {
      const seconds = await this.playSfx(cue.sfx);
      await sleep(Math.min(seconds * 1000, MAX_SFX_WAIT_MS) + PAUSE_AFTER_SFX_MS);
    }
    this.duck(true);
    try {
      await this.speak(cue, room);
    } finally {
      this.duck(false);
    }
    if (cue.sfxAfter && this.settingsValue.sfxOn) {
      const seconds = await this.playSfx(cue.sfxAfter);
      await sleep(Math.min(seconds * 1000, MAX_SFX_WAIT_MS));
    }
  }

  /** Coupe tout (fin de partie, son transféré ailleurs). */
  halt(): void {
    this.stopAmbient?.();
    this.stopAmbient = null;
  }

  /** Pause de la partie : voix, bruitages et ambiance se figent, puis reprennent là où ils étaient. */
  setPaused(paused: boolean): void {
    if (this.ctx) void (paused ? this.ctx.suspend() : this.ctx.resume()).catch(() => {});
    const synth = typeof window !== 'undefined' ? window.speechSynthesis : undefined;
    if (synth) {
      if (paused) synth.pause();
      else synth.resume();
    }
  }

  // ---------- voix ----------

  private async speak(cue: NarrationCue, room: string): Promise<void> {
    const url = cue.audioId
      ? `/audio/${cue.audioId}.mp3`
      : cue.ttsText
        ? `/api/tts?room=${encodeURIComponent(room)}&text=${encodeURIComponent(cue.ttsText)}`
        : null;
    const buffer = url ? await this.load(url, !cue.audioId) : null;
    if (buffer && this.voiceBus && !this.locked) return this.playBuffer(buffer, this.voiceBus);
    if (await this.browserVoice(cue.ttsText ?? cue.text)) return;
    await sleep(readingTime(cue.text));
  }

  private browserVoice(text: string): Promise<boolean> {
    const synth = window.speechSynthesis;
    if (!synth || typeof SpeechSynthesisUtterance === 'undefined') return Promise.resolve(false);
    return new Promise((resolve) => {
      const u = new SpeechSynthesisUtterance(text);
      u.lang = 'fr-FR';
      u.rate = 0.95;
      const french = synth.getVoices().find((v) => v.lang.startsWith('fr'));
      if (french) u.voice = french;
      const guard = setTimeout(() => {
        synth.cancel();
        resolve(true);
      }, Math.max(SPEECH_GUARD_MS, readingTime(text) * 1.5));
      u.onend = () => {
        clearTimeout(guard);
        resolve(true);
      };
      u.onerror = () => {
        clearTimeout(guard);
        resolve(false);
      };
      synth.speak(u);
    });
  }

  // ---------- bruitages et ambiances ----------

  private async playSfx(id: SfxId): Promise<number> {
    if (!this.ctx || !this.sfxBus || this.locked) return 0;
    const buffer = await this.load(`/sfx/${id}.mp3`, false);
    if (buffer) {
      void this.playBuffer(buffer, this.sfxBus);
      return buffer.duration;
    }
    return playSynth(this.ctx, this.sfxBus, id);
  }

  private setAmbient(id: AmbientId | null): void {
    if (id === this.ambient && (this.stopAmbient || !id)) return;
    this.halt();
    this.ambient = id;
    if (id) this.startAmbient(id);
  }

  private startAmbient(id: AmbientId): void {
    const ctx = this.ctx;
    const bus = this.ambientBus;
    if (!ctx || !bus || !this.settingsValue.sfxOn || !this.settingsValue.soundHere) return;
    let stopped = false;
    let stop: () => void = () => {
      stopped = true;
    };
    this.stopAmbient = () => stop();
    void this.load(`/sfx/${id}.mp3`, false).then((buffer) => {
      if (stopped || this.ambient !== id) return;
      if (buffer) {
        const source = ctx.createBufferSource();
        source.buffer = buffer;
        source.loop = true;
        source.connect(bus);
        source.start();
        stop = () => source.stop();
      } else {
        stop = startSynthAmbient(ctx, bus, id);
      }
    });
  }

  private duck(on: boolean): void {
    if (!this.ctx || !this.ambientBus) return;
    const level = this.settingsValue.ambientVolume * (on ? DUCK_RATIO : 1);
    this.ambientBus.gain.setTargetAtTime(level, this.ctx.currentTime, 0.3);
  }

  // ---------- fichiers ----------

  /** Charge et décode un son ; null s'il n'existe pas (ou si ce n'est pas du son). */
  private load(url: string, fresh: boolean): Promise<AudioBuffer | null> {
    const ctx = this.ctx;
    if (!ctx) return Promise.resolve(null);
    const cached = fresh ? undefined : this.buffers.get(url);
    if (cached) return cached;
    const job = fetch(url)
      .then(async (res) => {
        const type = res.headers.get('content-type') ?? '';
        if (!res.ok || !type.startsWith('audio')) return null;
        return ctx.decodeAudioData(await res.arrayBuffer());
      })
      .catch(() => null);
    if (!fresh) this.buffers.set(url, job);
    return job;
  }

  private playBuffer(buffer: AudioBuffer, bus: GainNode): Promise<void> {
    return new Promise((resolve) => {
      const source = this.ctx!.createBufferSource();
      source.buffer = buffer;
      source.connect(bus);
      source.onended = () => resolve();
      source.start();
    });
  }
}

export const speaker = new Speaker();
