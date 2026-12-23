// Fetches the figures and scenery a raid needs before it starts, so nothing
// pops in while you play.

import { MOB_IDS, mobDef, type MobId } from '../core/mobs';
import type { CombatLoadout } from '../core/combat/loadout';
import type { Castle, ClassId } from '../core/types';
import { helperFigures } from './helpers';
import { loadAssets } from './assets';
import { heroFigure, mobFigure } from './cast/cast';
import { alongside, loadFigure } from './cast/figures';
import { kitsFor } from './world/scenery';

export function artFor(castle: Castle, classes: readonly ClassId[], loadouts: readonly CombatLoadout[] = []): string[] {
  const out = new Set<string>([...classes.map(heroFigure), 'kit_magi']);
  // Those your spells call for.
  for (const lo of loadouts) for (const s of lo.bar) for (const f of s.effects) {
    const id = f.k === 'summon' ? helperFigures(f.ally.look, f.ally.school) : null;
    if (id) out.add(mobFigure(id));
  }
  const set = castle.layout?.look;
  if (set) for (const k of kitsFor(set)) out.add(k);
  else out.add('kit_felles');
  if (castle.layout?.decor?.some((d) => d.piece === 'esse')) out.add('kit_slagg');
  const skins = new Set<MobId>();
  for (const p of castle.layout?.placements ?? []) if (p.kind === 'monster' && p.skin) skins.add(p.skin);
  // A boss may call for the small ones of its own people.
  for (const id of [...skins]) if (mobDef(id).boss) for (const m of MOB_IDS) if (mobDef(m).faction === mobDef(id).faction && mobDef(m).type === 'snotling') skins.add(m);
  for (const id of skins) out.add(mobFigure(id));
  return [...out];
}

/** Loads it all; `onProgress` gets 0..1. */
export async function prepareRaid(castle: Castle, loadouts: readonly CombatLoadout[], onProgress?: (f: number) => void): Promise<void> {
  const names = artFor(castle, [...new Set(loadouts.map((l) => l.classId))], loadouts);
  let done = 0;
  const total = names.length + 1;
  const tick = () => onProgress?.(++done / total);
  await Promise.all([loadAssets().then(tick), ...alongside.map((f) => f()), ...names.map((n) => loadFigure(n).then(tick))]);
}
