// Small synthesised sound effects with WebAudio: no audio files to load.
// Audio starts on the first user gesture (browsers require it).

import type { SimEvent } from '../core/sim/state';

type Wave = OscillatorType;

class Sfx {
  private ctx: AudioContext | null = null;
  private master: GainNode | null = null;
  private lastPlayed = new Map<string, number>();
  muted = false;

  constructor() {
    try {
      this.muted = localStorage.getItem('rek-muted') === '1';
    } catch {
      this.muted = false;
    }
    const unlock = () => {
      this.ensure();
      window.removeEventListener('pointerdown', unlock);
      window.removeEventListener('keydown', unlock);
    };
    window.addEventListener('pointerdown', unlock);
    window.addEventListener('keydown', unlock);
  }

  setMuted(m: boolean): void {
    this.muted = m;
    try {
      localStorage.setItem('rek-muted', m ? '1' : '0');
    } catch {
      /* private mode: just don't remember */
    }
  }

  private ensure(): AudioContext | null {
    if (this.ctx) return this.ctx;
    try {
      const Ctor = window.AudioContext ?? (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
      if (!Ctor) return null;
      this.ctx = new Ctor();
      this.master = this.ctx.createGain();
      this.master.gain.value = 0.35;
      this.master.connect(this.ctx.destination);
    } catch {
      this.ctx = null;
    }
    return this.ctx;
  }

  /** One tone with a pitch slide and a quick fade. */
  private tone(key: string, wave: Wave, from: number, to: number, seconds: number, volume = 0.6, minGap = 0.04): void {
    if (this.muted) return;
    const ctx = this.ensure();
    if (!ctx || !this.master) return;
    const now = ctx.currentTime;
    if (now - (this.lastPlayed.get(key) ?? -1) < minGap) return;
    this.lastPlayed.set(key, now);
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = wave;
    osc.frequency.setValueAtTime(from, now);
    osc.frequency.exponentialRampToValueAtTime(Math.max(20, to), now + seconds);
    gain.gain.setValueAtTime(volume, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + seconds);
    osc.connect(gain).connect(this.master);
    osc.start(now);
    osc.stop(now + seconds + 0.02);
  }

  /** A short burst of noise, for explosions and slams. */
  private noise(key: string, seconds: number, volume = 0.7, lowpass = 900): void {
    if (this.muted) return;
    const ctx = this.ensure();
    if (!ctx || !this.master) return;
    const now = ctx.currentTime;
    if (now - (this.lastPlayed.get(key) ?? -1) < 0.06) return;
    this.lastPlayed.set(key, now);
    const buffer = ctx.createBuffer(1, Math.floor(ctx.sampleRate * seconds), ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < data.length; i++) data[i] = (Math.random() * 2 - 1) * (1 - i / data.length);
    const src = ctx.createBufferSource();
    src.buffer = buffer;
    const filter = ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.value = lowpass;
    const gain = ctx.createGain();
    gain.gain.value = volume;
    src.connect(filter).connect(gain).connect(this.master);
    src.start(now);
  }

  coin(): void {
    this.tone('coin', 'square', 990, 1480, 0.12, 0.25, 0.05);
  }

  click(): void {
    this.tone('click', 'triangle', 660, 520, 0.06, 0.3);
  }

  fanfare(): void {
    [523, 659, 784, 1047].forEach((f, i) => setTimeout(() => this.tone(`fan${i}`, 'triangle', f, f, 0.22, 0.4), i * 110));
  }

  sad(): void {
    [392, 330, 262].forEach((f, i) => setTimeout(() => this.tone(`sad${i}`, 'sine', f, f * 0.97, 0.3, 0.4), i * 180));
  }

  handle(events: SimEvent[]): void {
    for (const e of events) {
      switch (e.type) {
        case 'swing':
          this.tone('swing', 'sawtooth', 320, 140, 0.09, 0.18);
          break;
        case 'shot':
          if (e.from === 'hero') this.tone('shot', 'triangle', 900, 300, 0.08, 0.2);
          else this.tone('eshot', 'triangle', 500, 200, 0.08, 0.12, 0.08);
          break;
        case 'monsterHit':
          this.tone('mhit', e.blocked ? 'square' : 'sine', e.blocked ? 700 : 220, e.blocked ? 600 : 110, 0.07, e.blocked ? 0.15 : 0.3);
          break;
        case 'heroHit':
          this.tone('hhit', 'sawtooth', 180, 80, 0.15, 0.35, 0.1);
          break;
        case 'monsterDied':
          if (e.gold > 0) this.coin();
          break;
        case 'explosion':
          this.noise('boom', 0.5, 0.8, 600);
          break;
        case 'slam':
          this.noise('slam', 0.3, 0.6, 300);
          break;
        case 'dash':
          this.tone('dash', 'sine', 300, 900, 0.12, 0.2);
          break;
        case 'skill':
          this.tone('skill', 'triangle', 400, 800, 0.15, 0.25);
          break;
        case 'potion':
          this.tone('potion', 'sine', 500, 1000, 0.25, 0.3);
          break;
        case 'bossPattern':
          this.tone('roar', 'sawtooth', 110, 70, 0.4, 0.35, 0.3);
          break;
        case 'secretOpened':
          this.noise('gate', 0.9, 0.7, 220);
          this.tone('bell', 'triangle', 660, 990, 0.35, 0.25);
          break;
        case 'heroFell':
          this.noise('slam', 0.35, 0.8, 260);
          break;
        case 'stairs':
          this.noise('step', 0.25, 0.25, 500);
          break;
        case 'chestOpened':
        case 'vaultOpened':
          this.fanfare();
          break;
        case 'heroDied':
          this.sad();
          break;
        case 'won':
          this.fanfare();
          break;
        case 'lost':
        case 'bossWipe':
          this.sad();
          break;
        case 'bossGateClosed':
          this.noise('gate', 0.6, 0.9, 200);
          this.tone('roar', 'sawtooth', 90, 60, 0.6, 0.35, 0.2);
          break;
        case 'overtime':
          this.tone('bell', 'square', 880, 440, 0.5, 0.2);
          break;
        case 'bossOnly':
          this.fanfare();
          break;
        default:
          break;
      }
    }
  }
}

export const sfx = new Sfx();
