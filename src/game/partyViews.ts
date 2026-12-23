// The other heroes in a group: their models, animations, name plates and
// health bars. The local hero is drawn by RaidRenderer itself.

import * as THREE from 'three';
import { STAMINA } from '../core/content';
import { spellMove } from './cast/spellMoves';
import type { HeroState, RaidSim, SimEvent } from '../core/sim/raidSim';
import { CLASS_COLORS } from './classColors';
import { createHero, type HeroModel } from './models';
import { applyWeaponGlow } from './weaponGlow';

interface PartyView {
  index: number;
  model: HeroModel;
  glow: ((t: number) => void) | null;
  form: string;
  prev: { x: number; y: number };
  z?: number;
  down: boolean;
  flashUntil: number;
  plate: THREE.Sprite;
  bar: THREE.Group;
  fill: THREE.Mesh;
}

function nameSprite(text: string, color: string): THREE.Sprite {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 64;
  const ctx = canvas.getContext('2d') as CanvasRenderingContext2D;
  ctx.font = 'bold 34px Trebuchet MS, sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.lineWidth = 6;
  ctx.strokeStyle = 'rgba(0,0,0,0.75)';
  ctx.strokeText(text, 128, 34);
  ctx.fillStyle = color;
  ctx.fillText(text, 128, 34);
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  const sprite = new THREE.Sprite(new THREE.SpriteMaterial({ map: tex, depthWrite: false, transparent: true }));
  sprite.scale.set(1.3, 0.33, 1);
  return sprite;
}

const lerpAngle = (a: number, b: number, k: number) => {
  let d = b - a;
  while (d > Math.PI) d -= Math.PI * 2;
  while (d < -Math.PI) d += Math.PI * 2;
  return a + d * k;
};

export class PartyViews {
  private views: PartyView[] = [];

  constructor(
    private scene: THREE.Scene,
    private sim: RaidSim,
    names: readonly string[],
  ) {
    sim.heroes.forEach((h, i) => {
      if (i === sim.localHero) return;
      const model = createHero(h.classId, 'caster', h.loadouts[h.spec]?.look);
      model.root.position.set(h.x, 0, h.y);
      scene.add(model.root);
      const plate = nameSprite(names[i] ?? `Helt ${i + 1}`, CLASS_COLORS[h.classId] ?? '#ffffff');
      scene.add(plate);
      const bar = new THREE.Group();
      const bg = new THREE.Mesh(new THREE.PlaneGeometry(0.8, 0.09), new THREE.MeshBasicMaterial({ color: 0x000000, transparent: true, opacity: 0.6, depthWrite: false }));
      const fill = new THREE.Mesh(new THREE.PlaneGeometry(0.76, 0.06).translate(0.38, 0, 0), new THREE.MeshBasicMaterial({ color: 0x4ed15a, depthWrite: false }));
      fill.position.set(-0.38, 0, 0.001);
      bar.add(bg, fill);
      scene.add(bar);
      const glow = applyWeaponGlow(model, h.loadouts[h.spec]?.weaponGlow);
      this.views.push({ index: i, model, glow, form: 'caster', prev: { x: h.x, y: h.y }, down: false, flashUntil: 0, plate, bar, fill });
    });
  }

  beforeStep(): void {
    for (const v of this.views) {
      const h = this.sim.heroes[v.index] as HeroState;
      v.prev.x = h.x;
      v.prev.y = h.y;
    }
  }

  /** Events made by another hero (see RaidRunner's split). */
  handle(e: SimEvent, t: number): void {
    const v = this.views.find((x) => x.index === e.hero);
    if (!v) return;
    const a = v.model.actor;
    switch (e.type) {
      case 'swing':
        if (a?.swing) a.swing(0.12);
        else a?.once('attack', { speed: 1.5 });
        break;
      case 'shot':
        if (e.from !== 'hero') break;
        if (a?.swing) a.swing(0.08);
        else a?.once(a?.style === 'caster' ? 'cast' : 'shoot', { speed: 1.6 });
        break;
      case 'castDone':
      case 'ability':
        if (a?.act && !(this.sim.heroes[v.index] as HeroState).cast) a.act(spellMove(this.spellAt(v.index, e.slot), a.style).go, { hitIn: 0.12 });
        else if (a && !(this.sim.heroes[v.index] as HeroState).cast) a.once(a.style === 'caster' ? 'cast' : a.style === 'ranged' ? 'shoot' : 'special', { speed: 1.5 });
        break;
      case 'heroHit':
        v.flashUntil = t + 0.18;
        if (a?.flinch) a.flinch(Math.random() * 2 - 1, 1);
        else if (a && !a.busy()) a.once('hit', { speed: 1.8 });
        break;
      case 'dash':
        if (a?.roll) a.roll(0, 0.62);
        else a?.once('dodge', { speed: 1.7 });
        break;
      case 'won':
        a?.once('cheer', { hold: true });
        break;
    }
  }

  private spellAt(hero: number, slot: number): string | undefined {
    const h = this.sim.heroes[hero] as HeroState;
    return h.loadouts[h.spec]?.bar[slot]?.id;
  }

  render(alpha: number, dt: number, t: number, camera: THREE.Camera): void {
    const sim = this.sim;
    for (const v of this.views) {
      const h = sim.heroes[v.index] as HeroState;
      if (h.form !== v.form) {
        v.form = h.form;
        const old = v.model;
        v.model = createHero(h.classId, h.form, h.loadouts[h.spec]?.look);
        v.glow = applyWeaponGlow(v.model, h.loadouts[h.spec]?.weaponGlow);
        v.model.root.rotation.copy(old.root.rotation);
        this.scene.remove(old.root);
        this.scene.add(v.model.root);
      }
      const x = v.prev.x + (h.x - v.prev.x) * alpha;
      const y = v.prev.y + (h.y - v.prev.y) * alpha;
      const m = v.model;
      v.glow?.(t);
      v.z = (v.z ?? h.z) + (h.z - (v.z ?? h.z)) * (1 - Math.exp(-dt * 22));
      m.root.position.set(x, v.z, y);
      m.actor?.air?.(h.grounded ? null : Math.max(-1, Math.min(1, h.vz / 7)));
      const moving = Math.abs(h.x - v.prev.x) + Math.abs(h.y - v.prev.y) > 0.01;
      m.root.rotation.y = lerpAngle(m.root.rotation.y, h.dashTicks > 0 ? Math.atan2(h.dashX, h.dashY) : Math.atan2(h.fx, h.fy), Math.min(1, dt * 18));
      const a = m.actor;
      if (a) {
        a.update(dt);
        if (!moving) a.setMoving(false);
        if (h.dead) {
          if (!v.down) {
            v.down = true;
            a.once('death', { hold: true, speed: 1.3 });
          }
        } else {
          if (v.down) {
            v.down = false;
            a.once('hit', { speed: 3 });
          }
          const inFight = sim.monsters.some((mo) => mo.aware && mo.mode !== 'dead' && Math.hypot(mo.x - h.x, mo.y - h.y) < 7);
          if (h.whirlTicks > 0) a.loop('channel', 1.2);
          else if (h.cast && a.act) a.act(spellMove(this.spellAt(v.index, h.cast.slot), a.style).hold ?? 'gather', { loop: true });
          else if (h.cast) a.loop('channel');
          else if (moving && sim.wow) a.runAt(sim.heroSpeed() * (h.sprinting ? STAMINA.sprintSpeed : 1));
          else if (moving) a.loop('run', 1.15);
          else a.loop(inFight ? 'combat' : 'idle');
        }
      } else {
        m.body.position.y = 0.55 + (moving ? Math.abs(Math.sin(t * 12)) * 0.05 : 0);
        m.root.rotation.z = h.dead ? Math.PI / 2 : 0;
      }
      const flashing = t < v.flashUntil;
      for (const mat of m.materials) mat.emissive.setHex(flashing ? 0x991a10 : ((mat.userData.baseEmissive as number | undefined) ?? 0x000000));
      const top = (m.actor?.height ?? 1.1) + 0.35;
      v.plate.position.set(x, top + 0.18, y);
      v.plate.material.opacity = h.dead ? 0.45 : 1;
      v.bar.position.set(x, top, y);
      v.bar.quaternion.copy(camera.quaternion);
      v.bar.visible = !h.dead;
      v.fill.scale.x = Math.max(0.001, h.hp / h.maxHp);
    }
  }
}
