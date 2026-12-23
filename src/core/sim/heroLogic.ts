// The hero's tick: timers, potion, dash, movement, then combat (targets,
// auto-attack, spells; see combat.ts).

import { HERO_RADIUS, POTIONS, STAMINA } from '../content';
import { RULES, TICK_SECONDS, ticks } from '../rules';
import { startSwap, stepCombat } from './combat';
import { moveBody } from './geometry';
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
  const mlen = Math.sqrt(mx * mx + my * my);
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

  // The dodge roll (not while rooted). Breaks casts.
  let moved = false;
  const cost = sim.wow ? sim.rollCost() : 0;
  if (h.sprintLock > 0) h.sprintLock--;
  if (input.ability > 0 && input.ability <= 10) h.sprintLock = ticks(0.5);
  if (input.dash && h.stamina >= cost && !swapping && !h.charge && h.dashCooldown === 0 && h.dashTicks === 0 && h.rootTicks === 0) {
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
    moved = true;
  } else if (h.rootTicks === 0 && !swapping && !h.charge && mlen > (sim.wow ? 0.008 : 0.05)) {
    let speed = sim.heroSpeed();
    if (h.slowTicks > 0) speed *= 0.5;
    if (h.sprinting) speed *= STAMINA.sprintSpeed;
    const step = speed * TICK_SECONDS;
    const ox = h.x;
    const oy = h.y;
    moveBody(sim.grid, h, mx * step, my * step, HERO_RADIUS);
    moved = h.x !== ox || h.y !== oy || mlen > 0.3;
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
