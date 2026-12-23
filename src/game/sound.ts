// All sound is made here, with no files to load: small instruments (whoosh,
// thud, steel, glass, spark, crackle) that the events of a fight play, a room
// that answers with its own echo, and the air of each place in the background.
// Audio starts on the first press (browsers require it).

import { SPELLS } from '../core/classes';
import type { TilesetId } from '../core/dungeon/tilesets';
import type { SimEvent } from '../core/sim/state';
import { schoolOf } from '../ui/icon';

/** The air of a place: a bed of noise, a low hum, a long echo or none, and small sounds now and then. */
interface Air {
  wind: number;
  tone: number;
  hum: number[];
  echo: number;
  tail: number;
  now: ('drip' | 'bird' | 'bubble' | 'crackle' | 'creak' | 'chime' | 'groan' | 'gust' | 'clank')[];
  every: number;
}
const AIR: Record<TilesetId, Air> = {
  skog: { wind: 0.05, tone: 520, hum: [], echo: 0.05, tail: 0.5, now: ['bird', 'bird', 'gust'], every: 3.4 },
  solkloster: { wind: 0.012, tone: 260, hum: [98, 146.8], echo: 0.3, tail: 2.4, now: ['chime', 'creak'], every: 9 },
  gruve: { wind: 0.02, tone: 180, hum: [55], echo: 0.24, tail: 1.6, now: ['drip', 'creak', 'clank'], every: 5 },
  grotte: { wind: 0.016, tone: 300, hum: [82.4, 123.5], echo: 0.36, tail: 2.6, now: ['drip', 'drip', 'chime'], every: 2.6 },
  pyramide: { wind: 0.03, tone: 240, hum: [73.4], echo: 0.26, tail: 2, now: ['gust', 'creak'], every: 8 },
  hav: { wind: 0.055, tone: 150, hum: [61.7, 92.5], echo: 0.32, tail: 2.2, now: ['bubble', 'bubble', 'groan'], every: 2.4 },
  krypt: { wind: 0.024, tone: 200, hum: [65.4, 69.3], echo: 0.34, tail: 2.8, now: ['groan', 'drip', 'creak'], every: 6 },
  isen: { wind: 0.075, tone: 700, hum: [], echo: 0.1, tail: 0.9, now: ['gust', 'chime'], every: 5 },
  slagg: { wind: 0.045, tone: 120, hum: [48.9], echo: 0.2, tail: 1.4, now: ['crackle', 'crackle', 'groan', 'clank'], every: 2 },
};

const near = (v: number, by = 0.08): number => v * (1 + (Math.random() * 2 - 1) * by);

class Sfx {
  private ctx: AudioContext | null = null;
  private master: GainNode | null = null;
  private wet: GainNode | null = null;
  private room: ConvolverNode | null = null;
  private hiss: AudioBuffer | null = null;
  private lastPlayed = new Map<string, number>();
  private bed: { stop: () => void } | null = null;
  private place: TilesetId | null = null;
  muted = false;

  constructor() {
    try {
      this.muted = localStorage.getItem('rek-muted') === '1';
    } catch {
      this.muted = false;
    }
    if (typeof window === 'undefined') return;
    const unlock = () => {
      this.ensure();
      if (this.place) this.ambience(this.place);
      window.removeEventListener('pointerdown', unlock);
      window.removeEventListener('keydown', unlock);
    };
    window.addEventListener('pointerdown', unlock);
    window.addEventListener('keydown', unlock);
    // No sound from a tab nobody looks at.
    document.addEventListener('visibilitychange', () => {
      if (document.hidden) void this.ctx?.suspend();
      else void this.ctx?.resume();
    });
  }

  setMuted(m: boolean): void {
    this.muted = m;
    if (this.master && this.ctx) this.master.gain.setTargetAtTime(m ? 0 : 0.8, this.ctx.currentTime, 0.05);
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
      this.wire(new Ctor());
    } catch {
      this.ctx = null;
    }
    return this.ctx;
  }

  /** Master → a soft limiter, so twenty blows at once never crackle; and a room beside it. */
  wire(ctx: BaseAudioContext): void {
    this.ctx = ctx as AudioContext;
    const limit = ctx.createDynamicsCompressor();
    limit.threshold.value = -14;
    limit.ratio.value = 9;
    limit.attack.value = 0.002;
    limit.release.value = 0.16;
    limit.connect(ctx.destination);
    this.master = ctx.createGain();
    this.master.gain.value = this.muted ? 0 : 0.8;
    this.master.connect(limit);
    this.room = ctx.createConvolver();
    this.wet = ctx.createGain();
    this.wet.gain.value = 0.06;
    this.room.connect(this.wet).connect(this.master);
    this.setRoom(0.6);
    const n = ctx.sampleRate * 2;
    this.hiss = ctx.createBuffer(1, n, ctx.sampleRate);
    const d = this.hiss.getChannelData(0);
    for (let i = 0; i < n; i++) d[i] = Math.random() * 2 - 1;
  }

  private setRoom(seconds: number): void {
    const ctx = this.ctx!, n = Math.max(1, Math.floor(ctx.sampleRate * seconds));
    const b = ctx.createBuffer(2, n, ctx.sampleRate);
    for (let c = 0; c < 2; c++) {
      const d = b.getChannelData(c);
      let low = 0;
      for (let i = 0; i < n; i++) {
        // Stone swallows the high notes first.
        const k = i / n;
        low += (Math.random() * 2 - 1 - low) * (0.75 - 0.6 * k);
        d[i] = low * (1 - k) ** 2.6;
      }
    }
    this.room!.buffer = b;
  }

  /** True if this may sound now (the same one never stacks on itself). */
  private may(key: string, gap: number): boolean {
    if (this.muted || !this.ensure() || this.ctx!.state === 'suspended') return false;
    const now = this.ctx!.currentTime;
    if (now - (this.lastPlayed.get(key) ?? -9) < gap) return false;
    this.lastPlayed.set(key, now);
    return true;
  }

  private out(node: AudioNode, room = 1): void {
    node.connect(this.master!);
    if (room > 0) {
      const g = this.ctx!.createGain();
      g.gain.value = room;
      node.connect(g).connect(this.room!);
    }
  }

  private env(vol: number, attack: number, hold: number, at: number): GainNode {
    const g = this.ctx!.createGain();
    g.gain.setValueAtTime(0.0001, at);
    g.gain.exponentialRampToValueAtTime(Math.max(0.0002, vol), at + attack);
    g.gain.exponentialRampToValueAtTime(0.0001, at + attack + hold);
    return g;
  }

  private tone(wave: OscillatorType, from: number, to: number, seconds: number, vol: number, delay = 0, attack = 0.004): void {
    const ctx = this.ctx!, at = ctx.currentTime + delay, o = ctx.createOscillator();
    o.type = wave;
    o.frequency.setValueAtTime(from, at);
    o.frequency.exponentialRampToValueAtTime(Math.max(18, to), at + seconds);
    const g = this.env(vol * 1.7, attack, seconds, at);
    o.connect(g);
    this.out(g);
    o.start(at);
    o.stop(at + attack + seconds + 0.05);
  }

  /** Noise through a moving filter: wind of a blade, breath, fire, water. */
  private sweep(kind: BiquadFilterType, from: number, to: number, seconds: number, vol: number, q = 1, delay = 0, attack = 0.01): void {
    const ctx = this.ctx!, at = ctx.currentTime + delay, s = ctx.createBufferSource(), f = ctx.createBiquadFilter();
    s.buffer = this.hiss;
    s.loop = true;
    f.type = kind;
    f.Q.value = q;
    f.frequency.setValueAtTime(from, at);
    f.frequency.exponentialRampToValueAtTime(to, at + attack + seconds);
    // A narrow band lets little through, so it is given more.
    const g = this.env(vol * (kind === 'bandpass' ? 4.5 + q * 1.5 : 3.4), attack, seconds, at);
    s.connect(f).connect(g);
    this.out(g);
    s.start(at, Math.random() * 1.5);
    s.stop(at + attack + seconds + 0.05);
  }

  /** Struck metal or glass: a few partials that don't belong to one another. */
  private ring(base: number, partials: readonly number[], seconds: number, vol: number, delay = 0): void {
    partials.forEach((p, i) => this.tone('sine', base * p, base * p * 0.995, seconds / (1 + i * 0.55), vol / (1 + i * 0.6), delay, 0.002));
  }
  private readonly steel = [1, 2.32, 3.86, 5.43, 7.1];
  private readonly glass = [1, 2.76, 5.4];

  private crackle(n: number, over: number, vol: number, pitch = 2400): void {
    for (let i = 0; i < n; i++) this.sweep('bandpass', near(pitch, 0.5), near(pitch * 0.7, 0.4), 0.015 + Math.random() * 0.03, vol * (0.4 + Math.random()), 2, Math.random() * over, 0.001);
  }

  // ------------------------------------------------------------- the screens

  play(what: 'card' | 'lucky'): void {
    if (what === 'lucky' && this.may('lucky', 0.5)) [784, 988, 1175, 1568, 1976].forEach((f, i) => this.ring(f, this.glass, 1.2, 0.1, i * 0.08));
    if (what === 'card' && this.may('card', 0.2)) {
      this.sweep('bandpass', 900, 4200, 0.22, 0.14, 1.4);
      [587, 740, 880, 1175].forEach((f, i) => this.ring(f, this.glass, 0.9, 0.13, i * 0.07));
    }
  }
  /** Hammer on anvil, `near` 0–1. */
  clang(near: number): void {
    this.ring(520 + Math.random() * 60, this.steel, 0.5, 0.1 * near * near);
  }

  coin(): void {
    if (!this.may('coin', 0.05)) return;
    this.ring(near(1500), [1, 1.5, 2.67], 0.28, 0.12);
    this.ring(near(1960), [1, 1.5], 0.34, 0.09, 0.055);
  }
  click(): void {
    if (!this.may('click', 0.03)) return;
    this.tone('triangle', 420, 190, 0.05, 0.22);
    this.sweep('bandpass', 2600, 1500, 0.025, 0.1, 1.2);
  }
  fanfare(): void {
    if (!this.may('fan', 0.5)) return;
    // Two horns and a bell.
    [[392, 0, 0.16], [523, 0.15, 0.16], [659, 0.3, 0.16], [784, 0.45, 0.75], [523, 0.45, 0.75], [330, 0.45, 0.75]].forEach(([f, d, s]) => {
      this.tone('sawtooth', f!, f!, s!, 0.075, d, 0.025);
      this.tone('triangle', f! * 1.003, f! * 1.003, s!, 0.16, d, 0.02);
    });
    this.ring(1568, this.glass, 1.3, 0.1, 0.45);
  }
  sad(): void {
    if (!this.may('sad', 0.8)) return;
    [[220, 0], [207.6, 0.35], [164.8, 0.7]].forEach(([f, d]) => {
      this.tone('triangle', f!, f! * 0.98, 0.7, 0.24, d, 0.04);
      this.tone('sawtooth', f! / 2, f! * 0.49, 0.8, 0.06, d, 0.05);
    });
  }

  // ------------------------------------------------------------- the place

  /** Fills the background with the air of a place (null: silence). */
  ambience(set: TilesetId | null): void {
    this.place = set;
    this.bed?.stop();
    this.bed = null;
    if (!set || !this.ctx) return;
    const ctx = this.ctx, a = AIR[set], all = ctx.createGain(), at = ctx.currentTime;
    this.setRoom(a.tail);
    this.wet!.gain.value = a.echo;
    all.gain.setValueAtTime(0.0001, at);
    all.gain.exponentialRampToValueAtTime(1, at + 2.5);
    all.connect(this.master!);
    const s = ctx.createBufferSource(), f = ctx.createBiquadFilter(), g = ctx.createGain(), slow = ctx.createOscillator(), deep = ctx.createGain();
    s.buffer = this.hiss;
    s.loop = true;
    f.type = 'lowpass';
    f.frequency.value = a.tone;
    g.gain.value = a.wind;
    slow.frequency.value = 0.09;
    deep.gain.value = a.tone * 0.45;
    slow.connect(deep).connect(f.frequency);
    s.connect(f).connect(g).connect(all);
    const going: (AudioBufferSourceNode | OscillatorNode)[] = [s, slow];
    for (const h of a.hum) {
      const o = ctx.createOscillator(), v = ctx.createGain(), low = ctx.createBiquadFilter();
      o.type = 'sawtooth';
      o.frequency.value = h;
      low.type = 'lowpass';
      low.frequency.value = h * 2.2;
      v.gain.value = 0.014;
      o.connect(low).connect(v).connect(all);
      going.push(o);
    }
    for (const o of going) o.start();
    const timer = window.setInterval(() => {
      if (Math.random() < 1 / a.every && !this.muted && ctx.state === 'running') this.small(a.now[Math.floor(Math.random() * a.now.length)]!);
    }, 1000);
    this.bed = {
      stop: () => {
        window.clearInterval(timer);
        all.gain.setTargetAtTime(0, ctx.currentTime, 0.25);
        window.setTimeout(() => going.forEach((o) => o.stop()), 1500);
      },
    };
  }

  private small(k: Air['now'][number]): void {
    switch (k) {
      case 'drip':
        this.tone('sine', near(1300, 0.3), near(700, 0.2), 0.07, 0.05);
        break;
      case 'bird': {
        const f = near(2900, 0.25), n = 2 + Math.floor(Math.random() * 4);
        for (let i = 0; i < n; i++) this.tone('sine', near(f, 0.06), near(f * (i % 2 ? 1.3 : 0.8), 0.06), 0.09, 0.022, i * near(0.14, 0.2), 0.02);
        break;
      }
      case 'bubble':
        for (let i = 0; i < 5; i++) this.tone('sine', near(260, 0.3), near(720, 0.3), 0.08, 0.03, i * near(0.09, 0.5), 0.01);
        break;
      case 'crackle':
        this.crackle(7, 0.7, 0.07, 1900);
        break;
      case 'creak':
        this.tone('sawtooth', near(150, 0.3), near(210, 0.3), 0.35, 0.012, 0, 0.1);
        break;
      case 'chime':
        this.ring(near(1180, 0.3), this.glass, 2.2, 0.022);
        break;
      case 'groan':
        this.tone('sawtooth', near(70, 0.2), near(52, 0.2), 1.6, 0.028, 0, 0.5);
        break;
      case 'gust':
        this.sweep('bandpass', 300, near(850, 0.3), 1.6, 0.05, 1.6, 0, 0.9);
        break;
      case 'clank':
        this.ring(near(430, 0.3), this.steel, 0.7, 0.02);
        break;
    }
  }

  /** A foot meets the ground of this place. */
  step(set: TilesetId): void {
    if (!this.may('step', 0.18)) return;
    if (set === 'skog') this.sweep('bandpass', near(2600, 0.2), near(1500, 0.2), 0.07, 0.05, 0.8);
    else if (set === 'isen') this.sweep('bandpass', near(1700, 0.2), near(800, 0.2), 0.11, 0.09, 0.9);
    else if (set === 'hav') this.sweep('lowpass', near(700, 0.2), 260, 0.14, 0.09);
    else {
      this.tone('sine', near(150), 62, 0.045, 0.07);
      this.sweep('bandpass', near(1100, 0.2), 480, 0.04, 0.06, 1);
    }
  }

  // ------------------------------------------------------------- the fight

  /** A spell leaves the hand. */
  private cast(school: string): void {
    if (!this.may(`cast-${school}`, 0.09)) return;
    switch (school) {
      case 'fire':
        this.sweep('lowpass', 500, 2600, 0.3, 0.42, 0.8, 0, 0.03);
        this.crackle(5, 0.25, 0.1);
        break;
      case 'frost':
        this.sweep('highpass', 2400, 6000, 0.22, 0.1);
        this.ring(near(1700), this.glass, 0.5, 0.1);
        break;
      case 'arcane':
        this.tone('triangle', 420, 1260, 0.2, 0.2);
        this.tone('sine', 640, 1900, 0.24, 0.12, 0.03);
        break;
      case 'nature':
        this.sweep('bandpass', 1500, 700, 0.24, 0.24, 1.6);
        this.tone('triangle', 330, 494, 0.24, 0.16);
        break;
      case 'shadow':
        this.tone('sawtooth', 190, 62, 0.42, 0.13);
        this.sweep('bandpass', 900, 220, 0.4, 0.26, 2.4);
        break;
      case 'holy':
        [523, 784, 1047].forEach((f, i) => this.ring(f, [1, 2.01, 3], 0.7, 0.1, i * 0.035));
        break;
      default:
        this.sweep('bandpass', 700, 2300, 0.13, 0.34, 1.3);
        this.tone('triangle', 230, 110, 0.12, 0.16);
    }
  }

  /** …and lands. */
  private land(school: string, crit: boolean): void {
    if (!this.may(`land-${school}`, 0.07)) return;
    const v = crit ? 1.5 : 1;
    this.tone('sine', crit ? 170 : 140, 48, 0.13, 0.26 * v);
    if (school === 'fire') this.sweep('lowpass', 1800, 260, 0.24, 0.3 * v);
    else if (school === 'frost') this.ring(near(2300), this.glass, 0.24, 0.08 * v);
    else if (school === 'shadow') this.sweep('bandpass', 420, 160, 0.26, 0.28 * v, 2);
    else if (school === 'holy') this.ring(near(1040), [1, 2, 3.01], 0.34, 0.09 * v);
    else if (school === 'arcane') this.tone('triangle', 1150, 480, 0.12, 0.13 * v);
    else if (school === 'nature') this.sweep('bandpass', 1900, 1000, 0.1, 0.24 * v, 1.2);
    else this.sweep('bandpass', near(1300), 420, 0.09, 0.4 * v, 0.9);
    if (crit) this.ring(near(620), this.steel, 0.24, 0.05);
  }

  private boom(size: number): void {
    this.tone('sine', 120, 30, 0.45 * size, 0.6);
    this.sweep('lowpass', 1500, 120, 0.5 * size, 0.6);
    this.crackle(6, 0.4, 0.09, 1300);
  }

  handle(events: SimEvent[]): void {
    for (const e of events) {
      switch (e.type) {
        case 'swing':
          if (this.may('swing', 0.1)) this.sweep('bandpass', near(620), near(1900), 0.11, 0.24, 1.5);
          break;
        case 'castStart':
          if (this.may('gather', 0.2)) this.sweep('bandpass', 300, 1300, 0.5, 0.09, 2.6, 0, 0.25);
          break;
        case 'ability':
          this.cast(schoolOf(SPELLS[e.id]?.effects ?? []));
          break;
        case 'castInterrupted':
          if (this.may('fizzle', 0.3)) this.sweep('bandpass', 1500, 240, 0.22, 0.16, 1.6);
          break;
        case 'shot':
          if (e.from !== 'hero' && this.may('eshot', 0.12)) this.sweep('bandpass', 1700, 800, 0.1, 0.12, 2);
          break;
        case 'spellHit':
          this.land(e.school, e.crit);
          break;
        case 'monsterHit':
          if (e.blocked) {
            if (this.may('clang', 0.1)) this.ring(near(560), this.steel, 0.32, 0.12);
          } else if (this.may('mhit', 0.06)) {
            this.tone('sine', near(165), 58, 0.09, 0.3);
            this.sweep('bandpass', near(1500), 500, 0.06, 0.32, 0.9);
          }
          break;
        case 'smashed':
          if (this.may('smash', 0.05)) {
            const wood = e.part === 'kasse' || e.part === 'toenne' || e.part === 'kiste';
            this.sweep(wood ? 'lowpass' : 'highpass', wood ? near(1500) : near(2600), wood ? 240 : 5200, 0.16, wood ? 0.42 : 0.2, 0.8);
            this.tone('sine', near(wood ? 150 : 320), wood ? 60 : 190, 0.08, 0.26);
            if (!wood) [2300, 3100].forEach((f, i) => this.ring(near(f), [1, 1.5], 0.16, 0.05, 0.02 + i * 0.03));
          }
          if (e.gold) this.coin();
          break;
        case 'jump':
          this.sweep('bandpass', 500, 1100, 0.09, 0.05, 1);
          break;
        case 'splash':
          this.sweep('lowpass', near(1800), 300, 0.22, 0.2, 0.7);
          break;
        case 'avoided':
          if (this.may('miss', 0.15)) this.sweep('bandpass', 1300, 2600, 0.09, 0.09, 2);
          break;
        case 'blocked':
          if (this.may('clang', 0.1)) this.ring(near(470), this.steel, 0.4, 0.15);
          break;
        case 'heroHit':
          if (this.may('hhit', 0.16)) {
            this.tone('sine', 120, 42, 0.16, 0.42);
            this.sweep('lowpass', 1100, 260, 0.12, 0.4);
          }
          break;
        case 'heroHeal':
          if (this.may('heal', 0.5)) [659, 880].forEach((f, i) => this.ring(f, [1, 2], 0.5, 0.06, i * 0.08));
          break;
        case 'absorbed':
          if (this.may('absorb', 0.3)) this.ring(880, this.glass, 0.3, 0.06);
          break;
        case 'monsterAggro':
          if (this.may('wake', 0.7)) this.tone('sawtooth', near(210, 0.25), near(120, 0.25), 0.24, 0.07, 0, 0.03);
          break;
        case 'monsterDied':
          if (this.may('fall', 0.09)) {
            this.tone('sine', near(110), 38, 0.2, 0.26, 0.12);
            this.sweep('lowpass', 700, 160, 0.2, 0.22, 1, 0.1);
          }
          if (e.gold > 0) this.coin();
          break;
        case 'explosion':
          if (this.may('boom', 0.12)) this.boom(1);
          break;
        case 'ember':
          if (this.may('boom', 0.12)) this.boom(0.6);
          break;
        case 'slam':
          if (this.may('slam', 0.12)) {
            this.tone('sine', 95, 28, 0.4, 0.6);
            this.sweep('lowpass', 600, 90, 0.4, 0.5);
          }
          break;
        case 'nova':
          this.cast(e.school ?? (e.frost ? 'frost' : 'arcane'));
          break;
        case 'pulse':
          this.land(e.school, false);
          break;
        case 'chain':
          if (this.may('zap', 0.12)) {
            this.crackle(12, 0.16, 0.22, 3600);
            this.tone('sawtooth', 2200, 180, 0.12, 0.09);
          }
          break;
        case 'hammer':
          if (this.may('hammer', 0.2)) {
            this.boom(0.7);
            this.ring(260, this.steel, 0.9, 0.12);
          }
          break;
        case 'strikeIncoming':
          if (this.may('warn', 0.35)) this.tone('sine', 300, 210, 0.3, 0.1, 0, 0.08);
          break;
        case 'monsterWindup':
          if (this.may('windup', 0.4)) this.sweep('bandpass', 240, 620, 0.3, 0.12, 2, 0, 0.2);
          break;
        case 'dash':
          if (this.may('dash', 0.1)) this.sweep('bandpass', 500, 2700, 0.2, 0.4, 1.1, 0, 0.03);
          break;
        case 'heroBlink':
        case 'blink':
          if (this.may('blink', 0.15)) {
            this.tone('sine', 1500, 260, 0.16, 0.14);
            this.tone('sine', 300, 1700, 0.16, 0.14, 0.13);
          }
          break;
        case 'potion':
          if (this.may('potion', 0.2)) for (let i = 0; i < 4; i++) this.tone('sine', near(300 + i * 60), near(620 + i * 90), 0.07, 0.16, i * 0.09, 0.01);
          break;
        case 'bossPattern':
        case 'enraged':
          if (this.may('roar', 0.6)) {
            this.tone('sawtooth', 105, 58, 0.75, 0.22, 0, 0.06);
            this.tone('sawtooth', 111, 63, 0.75, 0.18, 0, 0.06);
            this.sweep('bandpass', 700, 260, 0.7, 0.24, 1.8, 0, 0.05);
          }
          break;
        case 'runLevel':
          if (this.may('level', 0.3)) {
            [440, 554, 659, 880, 1109].forEach((f, i) => this.ring(f, [1, 2, 3.01], 0.8, 0.09, i * 0.055));
            this.sweep('highpass', 2000, 7000, 0.6, 0.05, 1, 0, 0.2);
          }
          break;
        case 'trapTriggered':
          if (this.may('trap', 0.12)) this.ring(near(820), this.steel, 0.18, 0.1);
          break;
        case 'secretOpened':
        case 'bossGateClosed':
          this.sweep('lowpass', 240, 160, 0.9, 0.6);
          this.ring(150, this.steel, 1.1, 0.1, 0.5);
          break;
        case 'heroFell':
          this.tone('sine', 110, 34, 0.3, 0.5);
          break;
        case 'stairs':
          this.sweep('lowpass', 500, 300, 0.2, 0.2);
          break;
        case 'allySummoned':
          this.cast('arcane');
          break;
        case 'chestOpened':
          this.sweep('lowpass', 500, 900, 0.3, 0.2);
          for (let i = 0; i < 6; i++) this.ring(near(1700, 0.25), [1, 1.5, 2.67], 0.3, 0.08, 0.2 + i * 0.06);
          break;
        case 'heroDied':
        case 'lost':
        case 'bossWipe':
          this.sad();
          break;
        case 'vaultOpened':
        case 'won':
        case 'bossOnly':
          this.fanfare();
          break;
        case 'overtime':
          if (this.may('bell', 1)) [0, 0.6, 1.2].forEach((d) => this.ring(330, [1, 2, 2.4, 3, 4.2], 1.6, 0.16, d));
          break;
        default:
          break;
      }
    }
  }
}

export const sfx = new Sfx();
