// The hero's tick: timers, potion, dash, movement, abilities and attack.

import { CLASSES, DASH, HERO_RADIUS, MONSTERS, POTIONS } from '../content';
import { startSwap, stepAbilityMotion, stepHeroResources, useAbility } from './abilityLogic';
import { RULES, TICK_SECONDS, ticks } from '../rules';
import { moveBody } from './geometry';
import type { TickInput } from './input';
import type { RaidSim } from './raidSim';
import type { SimEvent } from './state';

export function stepHero(sim: RaidSim, input: TickInput, events: SimEvent[]): void {
  const h = sim.hero;
  const cls = CLASSES[h.classId];
  const stats = sim.loadout.stats;
  if (h.attackCooldown > 0) h.attackCooldown--;
  if (h.swingTicks > 0) h.swingTicks--;
  stepHeroResources(sim, events);
  if (h.dashCooldown > 0) h.dashCooldown--;
  if (h.invulnerableTicks > 0) h.invulnerableTicks--;
  if (h.potionCooldown > 0) h.potionCooldown--;
  if (h.slowTicks > 0) h.slowTicks--;
  if (h.rootTicks > 0) h.rootTicks--;

  if (h.dead) {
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

  // Facing: aim if given, otherwise the way you walk.
  const alen = Math.sqrt(input.aimX * input.aimX + input.aimY * input.aimY);
  if (alen > 0) {
    h.fx = input.aimX / alen;
    h.fy = input.aimY / alen;
  } else if (mlen > 0.1) {
    const flen = Math.sqrt(mx * mx + my * my);
    h.fx = mx / flen;
    h.fy = my / flen;
  }

  // Dual spec swap: a short cast, out of combat only.
  if (input.swap && h.swapTicks === 0) startSwap(sim, events);
  const swapping = h.swapTicks > 0;

  // Dash (not while rooted).
  if (input.dash && !swapping && !h.charge && h.dashCooldown === 0 && h.dashTicks === 0 && h.rootTicks === 0) {
    const dx = mlen > 0.1 ? mx : h.fx;
    const dy = mlen > 0.1 ? my : h.fy;
    const dlen = Math.sqrt(dx * dx + dy * dy);
    h.dashX = dx / dlen;
    h.dashY = dy / dlen;
    h.dashTicks = ticks(DASH.duration);
    h.dashCooldown = ticks(stats.dashCooldown);
    h.invulnerableTicks = Math.max(h.invulnerableTicks, ticks(DASH.duration));
    h.whirlTicks = 0;
    h.whirl = null;
    events.push({ type: 'dash' });
  }

  if (h.dashTicks > 0) {
    h.dashTicks--;
    const step = DASH.distance / ticks(DASH.duration);
    moveBody(sim.grid, h, h.dashX * step, h.dashY * step, HERO_RADIUS);
  } else if (h.rootTicks === 0 && !swapping && !h.charge) {
    let speed = sim.heroSpeed();
    if (h.slowTicks > 0) speed *= 0.5;
    if (h.whirlTicks > 0 && h.whirl) speed *= h.whirl.moveFactor;
    const step = speed * TICK_SECONDS;
    moveBody(sim.grid, h, mx * step, my * step, HERO_RADIUS);
  }

  // Abilities: slot from the input (the old "skill" button is slot 1).
  const slot = input.ability > 0 ? input.ability - 1 : input.skill ? 0 : -1;
  if (slot >= 0 && !swapping) useAbility(sim, slot, events);
  stepAbilityMotion(sim, events);

  // Basic attack.
  if (input.attack && !swapping && !h.charge && h.attackCooldown === 0 && h.dashTicks === 0 && h.whirlTicks === 0) {
    const atk = cls.attack;
    h.attackCooldown = ticks(atk.cooldown / sim.heroAttackSpeed());
    h.swingTicks = ticks(0.2);
    if (atk.kind === 'melee') {
      events.push({ type: 'swing' });
      const inArc = (tx: number, ty: number, r: number) => {
        const dx = tx - h.x;
        const dy = ty - h.y;
        const d = Math.sqrt(dx * dx + dy * dy);
        if (d > atk.range + r) return false;
        return d < 1e-4 || (dx * h.fx + dy * h.fy) / d >= atk.arcCos;
      };
      for (const m of sim.monsters) {
        if (m.mode === 'dead') continue;
        const def = MONSTERS[m.type];
        if (!inArc(m.x, m.y, def.radius)) continue;
        const p = sim.heroPower(atk.damage, false);
        sim.heroDamageMonster(m, p.amount, h.x, h.y, events, p.crit);
        const dx = m.x - h.x;
        const dy = m.y - h.y;
        const d = Math.sqrt(dx * dx + dy * dy);
        // Bosses and shield guards are too heavy to push around.
        if (m.hp > 0 && d > 1e-4 && m.mode !== 'dormant' && !m.boss && def.behaviour.kind !== 'guard') {
          sim.moveMonster(m, (dx / d) * atk.knockback, (dy / d) * atk.knockback);
        }
      }
      for (const t of sim.traps) {
        if (t.mode !== 'gone' && inArc(t.tx + 0.5, t.ty + 0.5, 0.45)) sim.damageTrap(t, atk.damage, events);
      }
    } else {
      const p = sim.heroPower(atk.damage, false);
      sim.spawnProjectile({
        kind: atk.projectile,
        fromHero: true,
        x: h.x + h.fx * 0.4,
        y: h.y + h.fy * 0.4,
        vx: h.fx * atk.speed,
        vy: h.fy * atk.speed,
        damage: p.amount,
        ticksLeft: ticks(atk.range / atk.speed),
        tx: 0,
        ty: 0,
        blastRadius: atk.blast,
      });
      events.push({ type: 'shot', from: 'hero', id: -1 });
    }
  }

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
