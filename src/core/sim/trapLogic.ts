// Trap behaviour. Traps hurt monsters too: placing them is a choice.

import { floorAt, floorOrigin, type TrapSpawn } from '../castleMap';
import { HERO_RADIUS, TRAPS } from '../content';
import { TICK_SECONDS, ticks } from '../rules';
import { transparent, walkable } from './geometry';
import type { RaidSim } from './raidSim';
import type { HeroState, MonsterState, SimEvent, TrapState } from './state';

export function initTrap(sim: RaidSim, spawn: TrapSpawn, id: number): TrapState {
  const def = TRAPS[spawn.type];
  const b = def.behaviour;
  const t: TrapState = {
    id,
    placementId: spawn.placementId,
    type: spawn.type,
    tx: spawn.tile.x,
    ty: spawn.tile.y,
    dirX: spawn.dir.x,
    dirY: spawn.dir.y,
    phase: 0,
    hp: 0,
    mode: 'armed',
    timer: 0,
    wheelPos: 0,
    wheelDir: 1,
    wheelMin: 0,
    wheelMax: 0,
    flameTiles: [],
    ...(spawn.hidden ? { hidden: true } : {}),
    lastHit: new Int32Array(sim.monsters.length + sim.heroes.length).fill(-1000),
  };
  const w = sim.map.width;
  switch (b.kind) {
    case 'spikes':
      // Checkerboard offset: neighbouring spikes alternate, so there is always a way through.
      t.phase = ((t.tx + t.ty) % 2) * ticks(b.upTime);
      break;
    case 'flamethrower':
      t.phase = ((t.tx * 7 + t.ty * 3) % 5) * ticks(0.4);
      for (let i = 1; i <= b.length; i++) {
        const x = t.tx + t.dirX * i;
        const y = t.ty + t.dirY * i;
        if (!transparent(sim.grid, x, y)) break;
        t.flameTiles.push(y * w + x);
      }
      break;
    case 'barricade':
      t.hp = b.hp * sim.dangerScale;
      break;
    case 'barrel':
      t.hp = 1;
      break;
    case 'wheel': {
      // Rolls along its facing axis as far as the floor allows, up to `reach` each way.
      const ax = Math.abs(t.dirX);
      const ay = Math.abs(t.dirY);
      let max = 0;
      while (max < b.reach && walkable(sim.grid, t.tx + ax * (max + 1), t.ty + ay * (max + 1))) max++;
      let min = 0;
      while (min < b.reach && walkable(sim.grid, t.tx - ax * (min + 1), t.ty - ay * (min + 1))) min++;
      t.wheelMin = -min;
      t.wheelMax = max;
      break;
    }
    case 'arrow':
      t.phase = ((t.tx + t.ty * 3) % 5) * ticks(0.5);
      t.timer = ticks(b.every) - t.phase;
      break;
    default:
      break;
  }
  return t;
}

/** Index into TrapState.lastHit: 0 = first hero, 1.. = monsters, then the other heroes. */
const heroSlotOf = (sim: RaidSim, i: number) => (i === 0 ? 0 : sim.monsters.length + i);
const monsterSlot = (m: MonsterState) => m.id + 1;

function insideTile(x: number, y: number, tx: number, ty: number, margin = 0.1): boolean {
  return x > tx + margin && x < tx + 1 - margin && y > ty + margin && y < ty + 1 - margin;
}

export function stepTraps(sim: RaidSim, events: SimEvent[]): void {
  const w = sim.map.width;

  for (const t of sim.traps) {
    if (t.mode === 'gone') continue;
    const def = TRAPS[t.type];
    const b = def.behaviour;

    switch (b.kind) {
      case 'spikes': {
        const up = ticks(b.upTime);
        const period = up + ticks(b.downTime);
        if ((sim.tick + t.phase) % period >= up) break;
        const cycle = Math.floor((sim.tick + t.phase) / period);
        eachHero(sim, events, (h, slot) => {
          if (h.dashTicks !== 0 || !insideTile(h.x, h.y, t.tx, t.ty) || t.lastHit[slot] === cycle) return;
          t.lastHit[slot] = cycle;
          sim.damageHero(def.damage, 'trap', events);
        });
        for (const m of sim.monsters) {
          if (m.mode === 'dead' || !insideTile(m.x, m.y, t.tx, t.ty) || t.lastHit[monsterSlot(m)] === cycle) continue;
          t.lastHit[monsterSlot(m)] = cycle;
          sim.damageMonster(m, def.damage, m.x, m.y, events, true);
        }
        break;
      }

      case 'flamethrower': {
        const period = ticks(b.onTime) + ticks(b.offTime);
        if ((sim.tick + t.phase) % period >= ticks(b.onTime)) break;
        if (sim.tick % ticks(b.pulseEvery) !== 0) break;
        const inFlame = (x: number, y: number) => t.flameTiles.includes(Math.floor(y) * w + Math.floor(x));
        eachHero(sim, events, (h) => {
          if (inFlame(h.x, h.y)) sim.damageHero(def.damage, 'trap', events);
        });
        for (const m of sim.monsters) {
          if (m.mode !== 'dead' && inFlame(m.x, m.y)) sim.damageMonster(m, def.damage, m.x, m.y, events, true);
        }
        break;
      }

      case 'slime': {
        const r = b.radius;
        const inSlime = (x: number, y: number) => x >= t.tx - r && x < t.tx + 1 + r && y >= t.ty - r && y < t.ty + 1 + r;
        for (const h of sim.heroes) if (!h.dead && inSlime(h.x, h.y)) h.slowTicks = Math.max(h.slowTicks, 2);
        for (const m of sim.monsters) if (m.mode !== 'dead' && inSlime(m.x, m.y)) m.slowTicks = Math.max(m.slowTicks, 2);
        break;
      }

      case 'wheel': {
        const step = b.speed * TICK_SECONDS;
        t.wheelPos += t.wheelDir * step;
        if (t.wheelPos >= t.wheelMax) {
          t.wheelPos = t.wheelMax;
          t.wheelDir = -1;
        } else if (t.wheelPos <= t.wheelMin) {
          t.wheelPos = t.wheelMin;
          t.wheelDir = 1;
        }
        const wx = t.tx + 0.5 + Math.abs(t.dirX) * t.wheelPos;
        const wy = t.ty + 0.5 + Math.abs(t.dirY) * t.wheelPos;
        const cooldown = ticks(b.hitCooldown);
        eachHero(sim, events, (h, slot) => {
          if (h.dashTicks !== 0 || (h.x - wx) ** 2 + (h.y - wy) ** 2 > (b.radius + HERO_RADIUS) ** 2 || sim.tick - (t.lastHit[slot] as number) < cooldown) return;
          t.lastHit[slot] = sim.tick;
          if (sim.damageHero(def.damage, 'trap', events)) sim.knockHero(wx, wy, b.knockback);
        });
        for (const m of sim.monsters) {
          if (m.mode === 'dead' || m.mode === 'dormant') continue;
          const r = b.radius + sim.defs[m.type].radius;
          if ((m.x - wx) ** 2 + (m.y - wy) ** 2 <= r * r && sim.tick - (t.lastHit[monsterSlot(m)] as number) >= cooldown) {
            t.lastHit[monsterSlot(m)] = sim.tick;
            sim.damageMonster(m, def.damage, wx, wy, events, true);
          }
        }
        break;
      }

      case 'arrow': {
        if (--t.timer > 0) break;
        t.timer = ticks(b.every);
        sim.spawnProjectile({
          kind: 'trap_arrow',
          fromHero: false,
          x: t.tx + 0.5 + t.dirX * 0.6,
          y: t.ty + 0.5 + t.dirY * 0.6,
          vx: t.dirX * b.projectileSpeed,
          vy: t.dirY * b.projectileSpeed,
          damage: def.damage,
          ticksLeft: ticks(b.range / b.projectileSpeed),
          tx: 0,
          ty: 0,
          blastRadius: 0,
        });
        events.push({ type: 'shot', from: 'trap', id: t.id });
        break;
      }

      case 'beartrap': {
        if (t.mode === 'cooldown') {
          if (--t.timer <= 0) t.mode = 'armed';
          break;
        }
        const snap = () => {
          t.mode = 'cooldown';
          t.timer = ticks(b.rearm);
          events.push({ type: 'trapTriggered', id: t.id });
        };
        const caught = sim.heroes.find((h) => !h.dead && h.dashTicks === 0 && insideTile(h.x, h.y, t.tx, t.ty, 0.15));
        if (caught) {
          const h = caught;
          snap();
          h.rootTicks = ticks(b.root);
          events.push({ type: 'heroRooted' });
          sim.withHero(h.id, () => sim.damageHero(def.damage, 'trap', events), events);
          break;
        }
        for (const m of sim.monsters) {
          if (m.mode === 'dead' || m.mode === 'dormant' || !insideTile(m.x, m.y, t.tx, t.ty, 0.15)) continue;
          snap();
          m.rootTicks = ticks(b.root);
          sim.damageMonster(m, def.damage, m.x, m.y, events, true);
          break;
        }
        break;
      }

      case 'trapdoor': {
        if (t.mode === 'cooldown') {
          if (--t.timer <= 0) t.mode = 'armed';
          break;
        }
        const h = sim.heroes.find((x) => !x.dead && x.dashTicks === 0 && insideTile(x.x, x.y, t.tx, t.ty, 0.2));
        if (!h) break;
        t.mode = 'cooldown';
        t.timer = ticks(b.rearm);
        events.push({ type: 'trapTriggered', id: t.id });
        const landing = landingBelow(sim, t.tx, t.ty);
        sim.withHero(h.id, () => {
          if (landing) {
            sim.moveHeroTo(h, landing.x, landing.y);
            events.push({ type: 'heroFell', floor: landing.floor });
            // A hard landing: a share of your life, and a moment to get up.
            sim.damageHero(Math.max(def.damage, (h.maxHp * b.fallDamage) / sim.dangerScale), 'trap', events);
            h.rootTicks = ticks(0.7);
          } else {
            // Nothing below: just a nasty drop into a shallow hole.
            sim.damageHero(def.damage * 2, 'trap', events);
            h.rootTicks = ticks(1);
            events.push({ type: 'heroRooted' });
          }
        }, events);
        break;
      }

      case 'barrel': {
        if (t.mode !== 'fuse') break;
        if (--t.timer <= 0) {
          sim.removeTrap(t, events);
          sim.explode(t.tx + 0.5, t.ty + 0.5, b.blastRadius, def.damage, events);
        }
        break;
      }

      case 'chest': {
        if (t.mode !== 'armed') break;
        const reach = b.reach + 0.5;
        if (!sim.heroes.some((h) => !h.dead && (h.x - t.tx - 0.5) ** 2 + (h.y - t.ty - 0.5) ** 2 <= reach * reach) || sim.chestSealed(t)) break;
        t.mode = 'open';
        sim.roomGold += b.gold;
        events.push({ type: 'chestOpened', id: t.id, gold: b.gold });
        break;
      }

      case 'barricade':
        break;
    }
  }
}

/** The nearest floor tile one floor below (tx, ty), if there is a room there. */
function landingBelow(sim: RaidSim, tx: number, ty: number): { x: number; y: number; floor: number } | null {
  const here = floorAt(sim.map, tx);
  const below = floorOrigin(sim.map, here.floor - 1);
  if (below === null) return null;
  const lx = tx - here.x0 + below;
  for (let r = 0; r <= 5; r++) {
    let best: { x: number; y: number } | null = null;
    let bestD = Infinity;
    for (let dy = -r; dy <= r; dy++) {
      for (let dx = -r; dx <= r; dx++) {
        if (Math.max(Math.abs(dx), Math.abs(dy)) !== r || !walkable(sim.grid, lx + dx, ty + dy)) continue;
        const d = dx * dx + dy * dy;
        if (d < bestD) {
          bestD = d;
          best = { x: lx + dx + 0.5, y: ty + dy + 0.5 };
        }
      }
    }
    if (best) return { ...best, floor: here.floor - 1 };
  }
  return null;
}

/** Runs trap code for each living hero (as that hero), with its slot in TrapState.lastHit. */
function eachHero(sim: RaidSim, events: SimEvent[], fn: (h: HeroState, slot: number) => void): void {
  for (const h of sim.heroes) if (!h.dead) sim.withHero(h.id, () => fn(h, heroSlotOf(sim, h.id)), events);
}
