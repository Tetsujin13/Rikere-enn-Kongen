// The hero's tick: timers, potion, dash, movement, attack and skill.

import { CLASSES, DASH, HERO_RADIUS, MONSTERS, POTIONS } from '../content';
import { RULES, TICK_SECONDS, ticks } from '../rules';
import { moveBody } from './geometry';
import type { TickInput } from './input';
import type { RaidSim } from './raidSim';
import type { SimEvent } from './state';

export function stepHero(sim: RaidSim, input: TickInput, events: SimEvent[]): void {
  const h = sim.hero;
  const cls = CLASSES[h.classId];
  if (h.attackCooldown > 0) h.attackCooldown--;
  if (h.swingTicks > 0) h.swingTicks--;
  if (h.skillCooldown > 0) h.skillCooldown--;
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
    const amount = Math.min(h.maxHp - h.hp, Math.round(h.maxHp * POTIONS.heal));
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

  // Dash (not while rooted).
  if (input.dash && h.dashCooldown === 0 && h.dashTicks === 0 && h.rootTicks === 0) {
    const dx = mlen > 0.1 ? mx : h.fx;
    const dy = mlen > 0.1 ? my : h.fy;
    const dlen = Math.sqrt(dx * dx + dy * dy);
    h.dashX = dx / dlen;
    h.dashY = dy / dlen;
    h.dashTicks = ticks(DASH.duration);
    h.dashCooldown = ticks(DASH.cooldown);
    h.invulnerableTicks = Math.max(h.invulnerableTicks, ticks(DASH.duration));
    h.whirlTicks = 0;
    events.push({ type: 'dash' });
  }

  if (h.dashTicks > 0) {
    h.dashTicks--;
    const step = DASH.distance / ticks(DASH.duration);
    moveBody(sim.grid, h, h.dashX * step, h.dashY * step, HERO_RADIUS);
  } else if (h.rootTicks === 0) {
    let speed = cls.speed;
    if (h.slowTicks > 0) speed *= 0.5;
    if (h.whirlTicks > 0 && cls.skill.kind === 'whirl') speed *= cls.skill.moveFactor;
    const step = speed * TICK_SECONDS;
    moveBody(sim.grid, h, mx * step, my * step, HERO_RADIUS);
  }

  // Skill.
  if (input.skill && h.skillCooldown === 0 && h.dashTicks === 0) {
    const skill = cls.skill;
    h.skillCooldown = ticks(skill.cooldown);
    events.push({ type: 'skill' });
    if (skill.kind === 'whirl') {
      h.whirlTicks = ticks(skill.duration);
      h.whirlHitsDone = 0;
    } else {
      for (const [c, s] of skill.fan) {
        // Rotate the fan direction (c, s) onto the facing vector.
        const dx = h.fx * c - h.fy * s;
        const dy = h.fx * s + h.fy * c;
        sim.spawnProjectile({
          kind: 'arrow',
          fromHero: true,
          x: h.x + dx * 0.4,
          y: h.y + dy * 0.4,
          vx: dx * skill.speed,
          vy: dy * skill.speed,
          damage: skill.damage,
          ticksLeft: ticks(skill.range / skill.speed),
          tx: 0,
          ty: 0,
          blastRadius: 0,
        });
      }
      h.swingTicks = ticks(0.2);
      events.push({ type: 'shot', from: 'hero', id: -1 });
    }
  }

  // Whirl: evenly spaced hits around the hero while spinning.
  if (h.whirlTicks > 0 && cls.skill.kind === 'whirl') {
    const skill = cls.skill;
    const total = ticks(skill.duration);
    h.whirlTicks--;
    const elapsed = total - h.whirlTicks;
    const due = Math.min(skill.hits, Math.floor((elapsed * skill.hits) / total));
    while (h.whirlHitsDone < due) {
      h.whirlHitsDone++;
      for (const m of sim.monsters) {
        if (m.mode === 'dead') continue;
        const r = skill.radius + MONSTERS[m.type].radius;
        if ((m.x - h.x) ** 2 + (m.y - h.y) ** 2 <= r * r) sim.damageMonster(m, skill.damagePerHit, h.x, h.y, events);
      }
      for (const t of sim.traps) {
        if (t.mode === 'gone') continue;
        if ((t.tx + 0.5 - h.x) ** 2 + (t.ty + 0.5 - h.y) ** 2 <= (skill.radius + 0.45) ** 2) sim.damageTrap(t, skill.damagePerHit, events);
      }
    }
  }

  // Basic attack.
  if (input.attack && h.attackCooldown === 0 && h.dashTicks === 0 && h.whirlTicks === 0) {
    const atk = cls.attack;
    h.attackCooldown = ticks(atk.cooldown);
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
        sim.damageMonster(m, atk.damage, h.x, h.y, events);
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
      sim.spawnProjectile({
        kind: 'arrow',
        fromHero: true,
        x: h.x + h.fx * 0.4,
        y: h.y + h.fy * 0.4,
        vx: h.fx * atk.speed,
        vy: h.fy * atk.speed,
        damage: atk.damage,
        ticksLeft: ticks(atk.range / atk.speed),
        tx: 0,
        ty: 0,
        blastRadius: 0,
      });
      events.push({ type: 'shot', from: 'hero', id: -1 });
    }
  }

  // Room change sets the respawn checkpoint.
  const room = sim.roomAt(h.x, h.y);
  if (room >= 0 && room !== h.room) {
    h.room = room;
    h.checkpointX = h.x;
    h.checkpointY = h.y;
    events.push({ type: 'roomEntered', room });
  }
}
