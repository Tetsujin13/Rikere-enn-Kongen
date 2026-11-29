// Changing the hero: equipment, ability slots, talents, specs. Spending gold
// (dual spec, talent reset) goes through the wallet rules / the server.

import { ABILITIES, ABILITY_SLOTS, isActive, usableBy, type AbilityKind } from '../core/hero/abilities';
import {
  applyRaid,
  availableAbilities,
  DUAL_SPEC_COST,
  heroLevel,
  itemByUid,
  specClass,
  TALENT_RESET_COST,
  type HeroData,
  type HeroGains,
  type RaidFacts,
  type Spec,
} from '../core/hero/hero';
import { itemSlotOf, type EquipSlot } from '../core/hero/items';
import { cannotAdd } from '../core/hero/talents';
import type { ClassId } from '../core/types';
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

/** Drops slotted attacks the new weapon can't use. */
function tidyAbilities(h: HeroData, spec: Spec): Spec {
  const cls = specClass(h, spec);
  const avail = availableAbilities(h, spec);
  const abilities = { ...spec.abilities };
  for (const kind of Object.keys(abilities) as AbilityKind[]) {
    abilities[kind] = abilities[kind].filter((id) => {
      const a = ABILITIES[id];
      return !!a && avail.has(id) && usableBy(a, cls);
    });
  }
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
    // A new weapon brings its first move if the attack slots are empty.
    if (slot === 'weapon' && tidy.abilities.attack.length === 0) {
      const cls = specClass(next, tidy);
      const first = [...availableAbilities(next, tidy)].find((id) => {
        const a = ABILITIES[id];
        return a && a.kind === 'attack' && usableBy(a, cls);
      });
      if (first) tidy.abilities.attack = [first];
    }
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
  if (isActive(a) && !usableBy(a, specClass(h, spec))) return 'Krever et annet våpen.';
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

export function addTalent(profile: Profile, classId: ClassId, talentId: string): string | null {
  const h = latest(profile).hero;
  const points = h.talents[classId] ?? {};
  const why = cannotAdd(classId, heroLevel(h), points, talentId);
  if (why) return why;
  updateHero(profile, (hero) => ({ ...hero, talents: { ...hero.talents, [classId]: { ...(hero.talents[classId] ?? {}), [talentId]: (points[talentId] ?? 0) + 1 } } }));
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

export async function resetTalents(profile: Profile, classId: ClassId): Promise<void> {
  await spend(profile, 'reset-talents', TALENT_RESET_COST);
  updateHero(profile, (hero) => ({ ...hero, talents: { ...hero.talents, [classId]: {} } }));
}

export async function buyDualSpec(profile: Profile): Promise<void> {
  if (latest(profile).hero.dualSpec) return;
  await spend(profile, 'buy-dual-spec', DUAL_SPEC_COST);
  updateHero(profile, (hero) => {
    const first = hero.specs[0]!;
    // The second spec starts as a copy with another weapon, so the swap does something.
    const otherWeapon = hero.items.find((i) => i.slot === 'weapon' && i.classId && i.uid !== first.equipment.weapon);
    const second: Spec = { equipment: { ...first.equipment, ...(otherWeapon ? { weapon: otherWeapon.uid } : {}) }, abilities: { attack: [], spell: [...first.abilities.spell], skill: [...first.abilities.skill], trait: [...first.abilities.trait] } };
    const withSpec: HeroData = { ...hero, dualSpec: true, specs: [first, second] };
    const tidy = tidyAbilities(withSpec, second);
    const cls = specClass(withSpec, tidy);
    const firstMove = [...availableAbilities(withSpec, tidy)].find((id) => ABILITIES[id]?.kind === 'attack' && usableBy(ABILITIES[id]!, cls));
    if (firstMove) tidy.abilities.attack = [firstMove];
    return { ...withSpec, specs: [first, tidy] };
  });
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
