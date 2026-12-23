// Changing the hero: equipment, ability slots, talents, specs. Spending gold
// (dual spec, talent reset) goes through the wallet rules / the server.

import type { Look } from '../core/hero/look';
import { ABILITIES, ABILITY_SLOTS, type AbilityKind } from '../core/hero/abilities';
import { BAR_SIZE } from '../core/combat/loadout';
import {
  actionBar,
  applyRaid,
  availableAbilities,
  DUAL_SPEC_COST,
  heroLevel,
  itemByUid,
  knownSpells,
  newSpec,
  specClass,
  specTalents,
  TALENT_RESET_COST,
  type HeroData,
  type HeroGains,
  type RaidFacts,
  type Spec,
} from '../core/hero/hero';
import { itemSlotOf, type EquipSlot } from '../core/hero/items';
import { cannotAdd, cannotRemove } from '../core/hero/talents';
import { online } from '../net/online';
import { store, type Profile } from './store';

function latest(p: Profile): Profile {
  return store.snapshot.profiles.find((x) => x.id === p.id) ?? p;
}

function updateHero(p: Profile, fn: (h: HeroData) => HeroData): void {
  store.update(p.id, (q) => ({ ...q, hero: fn(q.hero) }));
}

function updateSpec(h: HeroData, index: number, fn: (s: Spec) => Spec): HeroData {
  return { ...h, specs: h.specs.map((s, i) => (i === index ? fn(s) : s)) };
}

/** Drops slotted passives that aren't available any more. */
function tidyAbilities(h: HeroData, spec: Spec): Spec {
  const avail = availableAbilities(h, spec);
  const abilities = { ...spec.abilities };
  for (const kind of Object.keys(abilities) as AbilityKind[]) abilities[kind] = abilities[kind].filter((id) => !!ABILITIES[id] && avail.has(id));
  return { ...spec, abilities };
}

export function equip(profile: Profile, specIndex: number, slot: EquipSlot, uid: string | null): string | null {
  const h = latest(profile).hero;
  const spec = h.specs[specIndex];
  if (!spec) return 'Ukjent spesialisering.';
  if (uid) {
    const item = itemByUid(h, uid);
    if (!item) return 'Finner ikke tingen.';
    if (item.slot !== itemSlotOf(slot)) return 'Passer ikke der.';
    if (item.level > heroLevel(h) + 2) return `Krever nivå ${item.level - 2}.`;
  }
  if (slot === 'weapon' && !uid) return 'Du må ha et våpen.';
  updateHero(profile, (hero) => {
    const next = updateSpec(hero, specIndex, (s) => {
      const equipment = { ...s.equipment };
      // The same ring or trinket can't sit in both slots.
      for (const k of Object.keys(equipment) as EquipSlot[]) if (uid && equipment[k] === uid) delete equipment[k];
      if (uid) equipment[slot] = uid;
      else delete equipment[slot];
      return { ...s, equipment };
    });
    const tidy = tidyAbilities(next, next.specs[specIndex]!);
    return updateSpec(next, specIndex, () => tidy);
  });
  return null;
}

export function slotAbility(profile: Profile, specIndex: number, kind: AbilityKind, id: string): string | null {
  const h = latest(profile).hero;
  const spec = h.specs[specIndex];
  const a = ABILITIES[id];
  if (!spec || !a) return 'Ukjent.';
  if (a.kind !== kind) return 'Feil type.';
  if (!availableAbilities(h, spec).has(id)) return 'Ikke lært ennå.';
  const current = spec.abilities[kind];
  if (current.includes(id)) {
    updateHero(profile, (hero) => updateSpec(hero, specIndex, (s) => ({ ...s, abilities: { ...s.abilities, [kind]: s.abilities[kind].filter((x) => x !== id) } })));
    return null;
  }
  if (current.length >= ABILITY_SLOTS[kind]) return `Alle ${ABILITY_SLOTS[kind]} plassene er i bruk. Ta ut en først.`;
  updateHero(profile, (hero) => updateSpec(hero, specIndex, (s) => ({ ...s, abilities: { ...s.abilities, [kind]: [...s.abilities[kind], id] } })));
  return null;
}

export function moveAbility(profile: Profile, specIndex: number, kind: AbilityKind, id: string, dir: -1 | 1): void {
  updateHero(profile, (hero) =>
    updateSpec(hero, specIndex, (s) => {
      const list = [...s.abilities[kind]];
      const i = list.indexOf(id);
      const j = i + dir;
      if (i < 0 || j < 0 || j >= list.length) return s;
      [list[i], list[j]] = [list[j]!, list[i]!];
      return { ...s, abilities: { ...s.abilities, [kind]: list } };
    }),
  );
}

export function addTalent(profile: Profile, specIndex: number, talentId: string): string | null {
  const h = latest(profile).hero;
  const spec = h.specs[specIndex];
  if (!spec) return 'Ukjent spesialisering.';
  const classId = specClass(h, spec);
  const points = specTalents(h, spec);
  const why = cannotAdd(classId, heroLevel(h), points, talentId);
  if (why) return why;
  updateHero(profile, (hero) => updateSpec(hero, specIndex, (s) => ({ ...s, talents: { ...s.talents, [classId]: { ...points, [talentId]: (points[talentId] ?? 0) + 1 } } })));
  return null;
}

/** Takes a point back out (free, as long as nothing depends on it). */
export function removeTalent(profile: Profile, specIndex: number, talentId: string): string | null {
  const h = latest(profile).hero;
  const spec = h.specs[specIndex];
  if (!spec) return 'Ukjent spesialisering.';
  const classId = specClass(h, spec);
  const points = specTalents(h, spec);
  const why = cannotRemove(classId, points, talentId);
  if (why) return why;
  const next = { ...points, [talentId]: (points[talentId] ?? 0) - 1 };
  if (!next[talentId]) delete next[talentId];
  updateHero(profile, (hero) => updateSpec(hero, specIndex, (s) => ({ ...s, talents: { ...s.talents, [classId]: next } })));
  return null;
}

/** Puts a known spell in an action bar slot (or clears it); a spell already on the bar swaps places. */
export function setBarSlot(profile: Profile, specIndex: number, slot: number, spellId: string | null): string | null {
  const h = latest(profile).hero;
  const spec = h.specs[specIndex];
  if (!spec || slot < 0 || slot >= BAR_SIZE) return 'Ugyldig plass.';
  const classId = specClass(h, spec);
  if (spellId && !knownSpells(classId, heroLevel(h), specTalents(h, spec)).some((s) => s.id === spellId)) return 'Du kan ikke den ennå.';
  const bar = actionBar(h, spec);
  while (bar.length < BAR_SIZE) bar.push(null);
  const from = spellId ? bar.indexOf(spellId) : -1;
  if (from >= 0) bar[from] = bar[slot] ?? null;
  bar[slot] = spellId;
  updateHero(profile, (hero) => updateSpec(hero, specIndex, (s) => ({ ...s, bars: { ...s.bars, [classId]: bar } })));
  return null;
}

async function spend(profile: Profile, action: 'buy-dual-spec' | 'reset-talents', cost: number): Promise<void> {
  const p = latest(profile);
  if (p.gold < cost) throw new Error(`Du trenger ${cost} gull.`);
  if (online.on && p.remoteId) {
    await online.economy(p, { action });
    return;
  }
  store.update(p.id, (q) => ({ ...q, gold: q.gold - cost }));
}

export async function resetTalents(profile: Profile, specIndex: number): Promise<void> {
  await spend(profile, 'reset-talents', TALENT_RESET_COST);
  updateHero(profile, (hero) => {
    const spec = hero.specs[specIndex];
    if (!spec) return hero;
    const classId = specClass(hero, spec);
    return updateSpec(hero, specIndex, (s) => ({ ...s, talents: { ...s.talents, [classId]: {} } }));
  });
}

export async function buyDualSpec(profile: Profile): Promise<void> {
  if (latest(profile).hero.dualSpec) return;
  await spend(profile, 'buy-dual-spec', DUAL_SPEC_COST);
  updateHero(profile, (hero) => {
    const first = hero.specs[0]!;
    // The second spec starts as a copy with another weapon, so the swap does something.
    const otherWeapon = hero.items.find((i) => i.slot === 'weapon' && i.classId && i.uid !== first.equipment.weapon);
    const second: Spec = { ...newSpec('warrior'), equipment: { ...first.equipment, ...(otherWeapon ? { weapon: otherWeapon.uid } : {}) }, abilities: { skill: [...first.abilities.skill], trait: [...first.abilities.trait] } };
    const withSpec: HeroData = { ...hero, dualSpec: true, specs: [first, second] };
    const tidy = tidyAbilities(withSpec, second);
    return { ...withSpec, specs: [first, tidy] };
  });
}

export function setLook(profile: Profile, look: Look): void {
  updateHero(profile, (hero) => ({ ...hero, look }));
}

export function setActiveSpec(profile: Profile, index: number): void {
  updateHero(profile, (hero) => (index < hero.specs.length ? { ...hero, activeSpec: index } : hero));
}

export function discardItem(profile: Profile, uid: string): string | null {
  const h = latest(profile).hero;
  if (uid.startsWith('w-')) return 'Startvåpen kan ikke kastes.';
  if (h.specs.some((s) => Object.values(s.equipment).includes(uid))) return 'Ta den av først.';
  updateHero(profile, (hero) => ({ ...hero, items: hero.items.filter((i) => i.uid !== uid) }));
  return null;
}

/** After a raid: XP, AP and loot (the server rolls the same, from the same seed). */
export function applyHeroRaid(profile: Profile, facts: RaidFacts, seed: number, practice: boolean, specsUsed: number[]): HeroGains {
  const p = latest(profile);
  // Specs used are relative to the active spec at raid start.
  const used = specsUsed.map((i) => (i === 0 ? p.hero.activeSpec : p.hero.activeSpec === 0 ? 1 : 0));
  const { hero, gains } = applyRaid(p.hero, facts, seed, { practice, specsUsed: used });
  store.update(p.id, (q) => ({ ...q, hero }));
  return gains;
}
