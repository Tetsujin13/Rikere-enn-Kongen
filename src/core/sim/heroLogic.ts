// The hero's tick: timers, potion, dash, movement, then combat (targets,
// auto-attack, spells; see combat.ts).

import { HERO_RADIUS, POTIONS, STAMINA } from '../content';
import { RULES, TICK_SECONDS, ticks } from '../rules';
import { startSwap, stepCombat, targetSpot } from './combat';
import { circleHitsWall, fall, floorUnder, JUMP, moveBody, touched } from './geometry';
import type { TickInput } from './input';
import type { RaidSim } from './raidSim';
import type { SimEvent } from './state';

export function stepHero(sim: RaidSim, input: TickInput, events: SimEvent[]): void {
  const h = sim.hero;
  const stats = sim.loadout.stats;
  if (h.swingTicks > 0) h.swingTicks--;
  if (h.whirlTicks > 0) h.whirlTicks--;
  if (h.dashCooldown > 0) h.dashCooldown--;
  if (h.invulnerableTicks > 0) h.invulnerableTicks--;
  if (h.potionCooldown > 0) h.potionCooldown--;
  if (h.slowTicks > 0) h.slowTicks--;
  if (h.rootTicks > 0) h.rootTicks--;

  if (h.dead) {
    stepCombat(sim, input, false, events);
    if (--h.respawnTicks <= 0) {
      h.dead = false;
      h.hp = h.maxHp;
      h.x = h.checkpointX;
      h.y = h.checkpointY;
      h.z = sim.floorAt(h.x, h.y);
      h.vz = 0;
      h.slowTicks = 0;
      h.rootTicks = 0;
      h.invulnerableTicks = ticks(RULES.respawnInvulnerableSeconds);
      events.push({ type: 'heroRespawned' });
    }
    return;
  }

  // Out of combat, like WoW: after 6 seconds without fighting, health comes back quickly.
  if (h.hp < h.maxHp && sim.tick - Math.max(h.lastCombatTick, h.lastHurtTick) > ticks(6) && !sim.monsters.some((m) => m.aware && m.mode !== 'dead' && m.mode !== 'dormant' && (m.x - h.x) ** 2 + (m.y - h.y) ** 2 < sim.distances.calm ** 2)) {
    h.hp = Math.min(h.maxHp, h.hp + h.maxHp * 0.04 * TICK_SECONDS);
  }

  // Potion.
  if (input.potion && h.potions > 0 && h.potionCooldown === 0 && h.hp < h.maxHp) {
    const amount = Math.min(h.maxHp - h.hp, Math.round(h.maxHp * stats.potionHeal));
    h.hp += amount;
    h.potions--;
    h.potionCooldown = ticks(POTIONS.cooldown);
    events.push({ type: 'potion', amount });
  }

  let mx = input.moveX / 127;
  let my = input.moveY / 127;
  let mlen = Math.sqrt(mx * mx + my * my);
  // A blow asked for from too far off: walk up to the enemy, unless the player steers.
  if (h.chase > 0) h.chase--;
  // Never off a ledge, and never in the air.
  if (sim.wow && (mlen > 0.1 || !h.grounded || h.z - sim.floorAt(h.x, h.y) > 0.6)) h.chase = 0;
  else if (h.chase > 0 && !h.cast && h.rootTicks === 0) {
    const spot = targetSpot(sim, h.target);
    const dx = spot ? spot.x - h.x : 0, dy = spot ? spot.y - h.y : 0, d = Math.sqrt(dx * dx + dy * dy);
    if (spot && d - spot.r > sim.distances.melee * 0.72) {
      mx = dx / d;
      my = dy / d;
      mlen = 1;
    } else h.chase = 0;
  }
  if (mlen > 1) {
    mx /= mlen;
    my /= mlen;
  }

  // Facing: aim if given, otherwise the way you walk (combat turns you to your target).
  const alen = Math.sqrt(input.aimX * input.aimX + input.aimY * input.aimY);
  if (alen > 0) {
    h.fx = input.aimX / alen;
    h.fy = input.aimY / alen;
  } else if (mlen > 0.1 && !sim.wow) {
    const flen = Math.sqrt(mx * mx + my * my);
    h.fx = mx / flen;
    h.fy = my / flen;
  }

  // Where the player steers (for Blink): the way you walk, else the way you look.
  if (mlen > 0.1) {
    const l = Math.sqrt(mx * mx + my * my);
    h.headX = mx / l;
    h.headY = my / l;
  } else {
    h.headX = h.fx;
    h.headY = h.fy;
  }

  // Dual spec swap: a short cast, out of combat only.
  if (input.swap && h.swapTicks === 0) startSwap(sim, events);
  const swapping = h.swapTicks > 0;

  // Jumping, and a little forgiveness on both sides of it.
  const world = sim.grid.world;
  if (world) {
    if (input.jump) h.jumpTicks = 3;
    else if (h.jumpTicks > 0) h.jumpTicks--;
    if (h.grounded) h.coyote = 2;
    else if (h.coyote > 0) h.coyote--;
    if (h.jumpTicks > 0 && h.coyote > 0 && h.rootTicks === 0 && !h.charge && !swapping) {
      h.vz = JUMP * (h.run.sum.relics.vindfjaer ? 1.12 : 1) * (sim.wading() ? 0.85 : 1);
      h.grounded = false;
      h.jumpTicks = h.coyote = 0;
      events.push({ type: 'jump' });
    }
  }

  // The dodge roll (not while rooted). Breaks casts.
  let moved = false;
  const cost = sim.wow ? sim.rollCost() : 0;
  if (h.sprintLock > 0) h.sprintLock--;
  if (input.ability > 0 && input.ability <= 10) h.sprintLock = ticks(0.5);
  if (input.dash && h.grounded && h.stamina >= cost && !swapping && !h.charge && h.dashCooldown === 0 && h.dashTicks === 0 && h.rootTicks === 0) {
    const dx = mlen > 0.1 ? mx : h.fx;
    const dy = mlen > 0.1 ? my : h.fy;
    const dlen = Math.sqrt(dx * dx + dy * dy);
    h.dashX = dx / dlen;
    h.dashY = dy / dlen;
    h.dashTicks = ticks(sim.distances.dashSeconds);
    h.dashCooldown = ticks(sim.wow ? STAMINA.rollEvery : stats.dashCooldown);
    h.invulnerableTicks = Math.max(h.invulnerableTicks, ticks(sim.wow ? STAMINA.rollSafe : sim.distances.dashSeconds));
    h.stamina -= cost;
    h.staminaRest = ticks(STAMINA.rest);
    events.push({ type: 'dash' });
  }

  // Sprinting: only ahead, and not with a spell in hand.
  h.sprinting = sim.wow && input.sprint && !h.winded && h.stamina > 0 && h.sprintLock === 0 && h.dashTicks === 0 && h.rootTicks === 0 && !swapping && !h.charge && !h.cast && mlen > 0.3 && mx * h.fx + my * h.fy > 0.3 * mlen;
  if (sim.wow) stepStamina(sim);

  if (h.dashTicks > 0) {
    h.dashTicks--;
    const step = sim.distances.dash / ticks(sim.distances.dashSeconds);
    moveBody(sim.grid, h, h.dashX * step, h.dashY * step, HERO_RADIUS);
    // Straight through the crockery.
    if (world && touched >= 0) sim.smash(h.x + h.dashX * 0.5, h.y + h.dashY * 0.5, 0.6, h.z, events);
    moved = true;
  } else if (h.rootTicks === 0 && !swapping && !h.charge && mlen > (sim.wow ? 0.008 : 0.05)) {
    let speed = sim.heroSpeed();
    speed *= sim.heroPace();
    if (h.sprinting) speed *= STAMINA.sprintSpeed;
    const step = speed * TICK_SECONDS;
    const ox = h.x;
    const oy = h.y;
    moveBody(sim.grid, h, mx * step, my * step, HERO_RADIUS);
    moved = h.x !== ox || h.y !== oy || mlen > 0.3;
  }
  if (world) {
    const was = h.grounded, speed = -h.vz;
    h.grounded = fall(world, h, TICK_SECONDS);
    if (h.grounded && !was) {
      events.push({ type: 'land', speed });
      const pool = sim.wading();
      if (pool) events.push({ type: 'splash', pool });
    }
    // Lava bites as long as you stand in it.
    if (sim.tick % 10 === 0 && sim.wading() === 'lava') sim.damageHero(Math.max(1, (h.maxHp * 0.07) / Math.max(0.01, sim.mercy.damage * sim.dangerScale)), 'blast', events);
    // Nobody stays wedged: pushed against something and going nowhere, back to where there was room.
    if (h.grounded && !circleHitsWall(sim.grid, h.x, h.y, HERO_RADIUS - 0.02, h.z)) {
      h.safeX = h.x;
      h.safeY = h.y;
      h.wedged = 0;
    } else if (circleHitsWall(sim.grid, h.x, h.y, HERO_RADIUS - 0.1, h.z) && ++h.wedged > ticks(0.6)) {
      h.x = h.safeX;
      h.y = h.safeY;
      h.z = floorUnder(world, h.x, h.y, h.z);
      h.wedged = 0;
    }
  }
  // Swapping breaks on moving too.
  if (swapping && mlen > 0.3) {
    h.swapTicks = 0;
    events.push({ type: 'swapInterrupted' });
  }

  stepCombat(sim, input, moved, events);

  // Room change sets the respawn checkpoint.
  const room = sim.roomAt(h.x, h.y);
  if (room >= 0 && room !== h.room) {
    sim.noteRoomChange(h.room);
    h.room = room;
    h.checkpointX = h.x;
    h.checkpointY = h.y;
    events.push({ type: 'roomEntered', room });
  }
}

/** Breath goes down while sprinting and comes back after a moment's rest, faster when nobody is after you. */
function stepStamina(sim: RaidSim): void {
  const h = sim.hero;
  if (h.staminaRest > 0) h.staminaRest--;
  if (!h.sprinting && (h.staminaRest > 0 || h.stamina >= h.maxStamina)) return;
  const fight = sim.monsters.some((m) => m.aware && m.mode !== 'dead' && m.mode !== 'dormant' && (m.x - h.x) ** 2 + (m.y - h.y) ** 2 < sim.distances.calm ** 2);
  if (h.sprinting) {
    h.stamina = Math.max(0, h.stamina - (fight ? STAMINA.sprint.fight : STAMINA.sprint.calm) * TICK_SECONDS);
    h.staminaRest = ticks(STAMINA.rest);
    if (h.stamina === 0) h.winded = true;
  } else {
    h.stamina = Math.min(h.maxStamina, h.stamina + (fight ? STAMINA.refill.fight : STAMINA.refill.calm) * TICK_SECONDS);
    if (h.stamina >= STAMINA.winded) h.winded = false;
  }
}
