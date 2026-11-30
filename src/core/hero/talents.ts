// WoW-style talent trees: three per class, ten rows each. One point per level
// from level 9 (92 points at level 100). A row opens when the tree has five
// points per row above it; some talents need another talent maxed first (an
// arrow in the tree). Talents give stats, make spells stronger, add procs, or
// teach new spells. Each spec keeps its own points.

import { CLASS_KITS } from '../classes';
import type { Proc, TalentDef, TalentTreeDef } from '../combat/types';
import type { ClassId } from '../types';
import { MAX_LEVEL } from '../rules';
import { addMods, type StatMods } from './stats';

export { MAX_LEVEL };

export const FIRST_TALENT_LEVEL = 9;
export const POINTS_PER_ROW = 5;
export const TALENT_ROWS = 10;

export type TalentPoints = Record<string, number>;

export function classTrees(classId: ClassId): TalentTreeDef[] {
  return CLASS_KITS[classId].trees;
}

export function talentById(classId: ClassId, id: string): { tree: TalentTreeDef; talent: TalentDef } | null {
  for (const tree of classTrees(classId)) {
    const talent = tree.talents.find((t) => t.id === id);
    if (talent) return { tree, talent };
  }
  return null;
}

export function pointsAvailable(level: number): number {
  return Math.max(0, Math.min(MAX_LEVEL, level) - FIRST_TALENT_LEVEL + 1);
}

export function pointsSpent(points: TalentPoints): number {
  return Object.values(points).reduce((a, b) => a + (b ?? 0), 0);
}

export function treePoints(tree: TalentTreeDef, points: TalentPoints): number {
  return tree.talents.reduce((s, t) => s + (points[t.id] ?? 0), 0);
}

/** Points needed in a tree before a row opens. */
export function rowRequirement(row: number): number {
  return (row - 1) * POINTS_PER_ROW;
}

/** Points in the tree in rows above this one (what unlocks the row). */
function pointsAbove(tree: TalentTreeDef, points: TalentPoints, row: number): number {
  return tree.talents.reduce((s, t) => s + (t.row < row ? (points[t.id] ?? 0) : 0), 0);
}

/** Why a point can't go into this talent now, or null. */
export function cannotAdd(classId: ClassId, level: number, points: TalentPoints, id: string): string | null {
  const found = talentById(classId, id);
  if (!found) return 'Ukjent talent.';
  const { tree, talent } = found;
  if (pointsSpent(points) >= pointsAvailable(level)) return level < FIRST_TALENT_LEVEL ? `Talenter åpner på nivå ${FIRST_TALENT_LEVEL}.` : 'Ingen ledige poeng.';
  if ((points[id] ?? 0) >= talent.ranks) return 'Allerede fullt.';
  if (treePoints(tree, points) < rowRequirement(talent.row)) return `Trenger ${rowRequirement(talent.row)} poeng i ${tree.name}.`;
  if (talent.requires) {
    const req = talentById(classId, talent.requires);
    if (req && (points[req.talent.id] ?? 0) < req.talent.ranks) return `Trenger ${req.talent.name} først.`;
  }
  return null;
}

/** Why a point can't be taken back out (WoW: nothing above may lose its row or prerequisite). */
export function cannotRemove(classId: ClassId, points: TalentPoints, id: string): string | null {
  if (!(points[id] ?? 0)) return 'Ingen poeng her.';
  const next = { ...points, [id]: (points[id] ?? 0) - 1 };
  return talentProblems(classId, MAX_LEVEL, next).length > 0 ? 'Andre talenter avhenger av dette.' : null;
}

export function talentProblems(classId: ClassId, level: number, points: TalentPoints): string[] {
  const out: string[] = [];
  if (pointsSpent(points) > pointsAvailable(level)) out.push('For mange talentpoeng.');
  for (const [id, rank] of Object.entries(points)) {
    if (!rank) continue;
    const found = talentById(classId, id);
    if (!found) {
      out.push('Ukjent talent.');
      continue;
    }
    const { tree, talent } = found;
    if (rank < 0 || rank > talent.ranks || !Number.isInteger(rank)) out.push(`${talent.name}: ugyldig.`);
    if (pointsAbove(tree, points, talent.row) < rowRequirement(talent.row)) out.push(`${talent.name}: for få poeng over.`);
    if (talent.requires) {
      const req = talentById(classId, talent.requires);
      if (req && (points[req.talent.id] ?? 0) < req.talent.ranks) out.push(`${talent.name}: mangler ${req.talent.name}.`);
    }
  }
  return out;
}

export interface TalentEffects {
  mods: StatMods;
  /** By spell id: summed percentages. */
  spellMods: Record<string, { damage: number; cooldown: number; cost: number; cast: number }>;
  grants: string[];
  procs: Proc[];
}

/** What a set of points adds up to. */
export function talentEffects(classId: ClassId, points: TalentPoints): TalentEffects {
  const out: TalentEffects = { mods: {}, spellMods: {}, grants: [], procs: [] };
  for (const tree of classTrees(classId)) {
    for (const t of tree.talents) {
      const rank = Math.min(t.ranks, points[t.id] ?? 0);
      if (rank <= 0) continue;
      const e = t.effect;
      if (e.mods) addMods(out.mods, e.mods, rank);
      for (const [spell, m] of Object.entries(e.spellMods ?? {})) {
        const sm = (out.spellMods[spell] ??= { damage: 0, cooldown: 0, cost: 0, cast: 0 });
        sm.damage += (m.damage ?? 0) * rank;
        sm.cooldown += (m.cooldown ?? 0) * rank;
        sm.cost += (m.cost ?? 0) * rank;
        sm.cast += (m.cast ?? 0) * rank;
      }
      if (e.grants) out.grants.push(e.grants);
      if (e.proc) out.procs.push({ ...e.proc, chance: Math.min(1, e.proc.chance * rank) });
    }
  }
  return out;
}

/** The tree with the most points: the spec's "role" for the UI. */
export function mainTree(classId: ClassId, points: TalentPoints): TalentTreeDef | null {
  let best: TalentTreeDef | null = null;
  let bestPts = 0;
  for (const tree of classTrees(classId)) {
    const p = treePoints(tree, points);
    if (p > bestPts) {
      best = tree;
      bestPts = p;
    }
  }
  return best;
}
