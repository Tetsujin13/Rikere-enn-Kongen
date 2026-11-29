// App entry: start screen → raid → result screen.

import './style.css';
import type * as THREE from 'three';
import { Bot } from './core/bot';
import { DEMO_CASTLE } from './core/castles/demo';
import { TICK_SECONDS } from './core/rules';
import type { TickInput } from './core/sim/input';
import { RaidSim, type RaidOutcome } from './core/sim/raidSim';
import type { ProfileType } from './core/types';
import { Controls } from './game/controls';
import { formatClock, formatTime, Hud } from './game/hud';
import { RaidRenderer } from './game/renderer';

const canvas = document.getElementById('scene') as HTMLCanvasElement;
const overlay = document.getElementById('overlay') as HTMLDivElement;
const gl: THREE.WebGLRenderer = RaidRenderer.createGL(canvas);

let profile: ProfileType = 'standard';
/** `?bot` in the URL lets the autopilot play: a demo mode and a test hook. */
const botMode = new URLSearchParams(location.search).has('bot');

interface Raid {
  sim: RaidSim;
  view: RaidRenderer;
  controls: Controls;
  hud: Hud;
  /** Every input, so a raid can be replayed later (reprise, server checks). */
  inputs: TickInput[];
  stopped: boolean;
  bot: Bot | null;
}

let raid: Raid | null = null;
let preview: { sim: RaidSim; view: RaidRenderer } | null = null;

function startRaid(): void {
  stopPreview();
  stopRaid();
  overlay.innerHTML = '';
  const seed = (Date.now() & 0x7fffffff) >>> 0;
  const sim = new RaidSim(DEMO_CASTLE, { seed, profile });
  const view = new RaidRenderer(gl, sim);
  const controls = new Controls(canvas, view);
  const hud = new Hud(sim, view);
  raid = { sim, view, controls, hud, inputs: [], stopped: false, bot: botMode ? new Bot(sim) : null };
  runLoop(raid);
}

function stopRaid(): void {
  if (!raid) return;
  raid.stopped = true;
  raid.controls.dispose();
  raid.hud.hide();
  raid.view.dispose();
  raid = null;
}

function runLoop(r: Raid): void {
  let last = performance.now();
  let acc = 0;
  let resultShownAt = -1;
  const frame = (now: number) => {
    if (r.stopped) return;
    const dt = Math.min(0.25, (now - last) / 1000);
    last = now;
    acc += dt;
    while (acc >= TICK_SECONDS) {
      acc -= TICK_SECONDS;
      if (r.sim.status !== 'running') break;
      const input = r.bot ? r.bot.input() : r.controls.sample(r.sim);
      r.inputs.push(input);
      r.view.beforeStep();
      const events = r.sim.step(input);
      r.view.handleEvents(events);
      r.hud.handleEvents(events);
    }
    r.view.render(r.sim.status === 'running' ? acc / TICK_SECONDS : 1, dt);
    r.hud.update();
    if (r.sim.status !== 'running') {
      if (resultShownAt < 0) resultShownAt = now;
      // Let the victory or defeat land for a moment before the result card.
      if (now - resultShownAt > 900 && !overlay.firstChild) showResult(r.sim.outcome(), r.sim.status === 'won');
    }
    requestAnimationFrame(frame);
  };
  requestAnimationFrame(frame);
}

// --------------------------------------------------------------- screens

function showStart(): void {
  overlay.innerHTML = `
    <div class="card">
      <h1>Rikere enn Kongen</h1>
      <p>Raid <b>${DEMO_CASTLE.name}</b> og nå skattkammeret før tiden renner ut.
      Mål: ${formatClock(DEMO_CASTLE.validation?.targetTimeMs ?? 60_000)}.</p>
      <div class="profile-pick">
        <button data-profile="junior">Junior<small>9–12 år · mer tid</small></button>
        <button data-profile="standard">Standard<small>13+ og voksne</small></button>
      </div>
      <button class="primary" id="go">Start raid</button>
      <p class="keys">PC: WASD flytt · mus sikt · klikk slå · mellomrom dash<br/>Nettbrett: spak til venstre, knapper til høyre</p>
    </div>`;
  const buttons = overlay.querySelectorAll<HTMLButtonElement>('[data-profile]');
  const mark = () => buttons.forEach((b) => b.classList.toggle('selected', b.dataset.profile === profile));
  buttons.forEach((b) =>
    b.addEventListener('click', () => {
      profile = b.dataset.profile as ProfileType;
      mark();
    }),
  );
  mark();
  (overlay.querySelector('#go') as HTMLButtonElement).addEventListener('click', startRaid);
  startPreview();
}

function showResult(o: RaidOutcome, won: boolean): void {
  const star = (on: boolean) => `<span class="${on ? 'on' : 'off'}">★</span>`;
  const item = (done: boolean, text: string) => `<li class="${done ? 'done' : ''}">${done ? '✔' : '✘'} ${text}</li>`;
  overlay.innerHTML = `
    <div class="card">
      <h2>${won ? 'Skattkammeret er ditt!' : 'Tiden rant ut'}</h2>
      <div class="stars">${star(o.stars >= 1)}${star(o.stars >= 2)}${star(o.stars >= 3)}</div>
      <ul class="star-list">
        ${item(o.reachedTreasure, 'Nådde skattkammeret innen tidsgrensen')}
        ${item(o.beatTarget, `Slo eierens tid (${formatClock(o.targetTimeMs)})`)}
        ${item(o.noDeaths, 'Ingen dødsfall')}
      </ul>
      <div class="result-grid">
        <div><b>${formatTime(o.timeMs)}</b>tid</div>
        <div><b>${o.roomGold}</b>gull</div>
        <div><b>${o.deaths}</b>døde</div>
      </div>
      <button class="primary" id="again">Prøv igjen</button>
    </div>`;
  (overlay.querySelector('#again') as HTMLButtonElement).addEventListener('click', startRaid);
}

/** Slow camera drift over the castle behind the start screen. */
function startPreview(): void {
  if (preview) return;
  const sim = new RaidSim(DEMO_CASTLE, { seed: 1, profile });
  const view = new RaidRenderer(gl, sim);
  preview = { sim, view };
  const p = preview;
  const start = sim.map.heroStart;
  const end = sim.map.vault;
  let last = performance.now();
  const frame = (now: number) => {
    if (preview !== p) return;
    const t = (Math.sin(now / 6000 - Math.PI / 2) + 1) / 2;
    sim.hero.x = start.x + (end.x - start.x) * t;
    sim.hero.y = start.y + (end.y - start.y) * t;
    view.beforeStep();
    view.render(1, (now - last) / 1000);
    last = now;
    requestAnimationFrame(frame);
  };
  requestAnimationFrame(frame);
}

function stopPreview(): void {
  if (!preview) return;
  preview.view.dispose();
  preview = null;
}

document.getElementById('btn-restart')?.addEventListener('click', () => {
  stopRaid();
  showStart();
});

window.addEventListener('resize', () => {
  raid?.view.resize();
  preview?.view.resize();
});

showStart();
