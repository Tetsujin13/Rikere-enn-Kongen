// The hero: equipment (13 slots), the spellbook and action bar, passive
// abilities, WoW-style talent trees for the spec's class, and the hero
// trainer (dual spec).

import { WEAPON_EFFECTS } from '../core/hero/forgeQuality';
import { useState } from 'react';
import { CLASSES } from '../core/content';
import { BAR_SIZE } from '../core/combat/loadout';
import { RESOURCE_NAMES, type SpellDef, type TalentDef, type TalentTreeDef } from '../core/combat/types';
import { CLASS_KITS } from '../core/classes';
import { ABILITIES, ABILITY_KIND_NAMES, ABILITY_LIST, ABILITY_SLOTS, type Ability, type AbilityKind } from '../core/hero/abilities';
import {
  actionBar,
  availableAbilities,
  buildLoadout,
  DUAL_SPEC_COST,
  heroLevel,
  itemByUid,
  knownSpells,
  learningAbilities,
  specClass,
  specTalents,
  TALENT_RESET_COST,
  xpForLevel,
} from '../core/hero/hero';
import { EQUIP_SLOTS, itemSlotOf, RARITY_COLORS, RARITY_NAMES, SLOT_NAMES, type EquipSlot, type Item } from '../core/hero/items';
import { formatMod, type StatKey } from '../core/hero/stats';
import { cannotAdd, cannotRemove, FIRST_TALENT_LEVEL, MAX_LEVEL, pointsAvailable, pointsSpent, rowRequirement, TALENT_ROWS, treePoints, type TalentPoints } from '../core/hero/talents';
import { CLASS_IDS, type ClassId } from '../core/types';
import { sfx } from '../game/sound';
import { addTalent, buyDualSpec, discardItem, equip, moveAbility, removeTalent, resetTalents, setActiveSpec, setBarSlot, slotAbility } from '../meta/heroActions';
import type { Profile } from '../meta/store';

type Tab = 'gear' | 'spells' | 'abilities' | 'talents' | 'trainer';

export function HeroScreen({ profile, onClose }: { profile: Profile; onClose: () => void }) {
  const h = profile.hero;
  const [tab, setTab] = useState<Tab>('gear');
  const [specIndex, setSpecIndex] = useState(h.activeSpec);
  const [message, setMessage] = useState<string | null>(null);
  const spec = h.specs[specIndex] ?? h.specs[0]!;
  const classId = specClass(h, spec);
  const level = heroLevel(h);
  const lo = buildLoadout(h, specIndex);
  const say = (m: string | null) => setMessage(m);

  return (
    <div className="home hero-screen">
      <header className="home-head">
        <h1>
          {profile.name} <small className="dim">nivå {level} {CLASSES[classId].name.toLowerCase()}</small>
        </h1>
        <div className="home-head-right">
          <span className="chip wallet-chip">💰 {profile.gold}</span>
          <button className="chip" onClick={onClose}>
            ← Hjem
          </button>
        </div>
      </header>
      <div className="hero-top">
        <div className="xp-bar wide">
          <div className="xp-fill" style={{ width: `${level >= MAX_LEVEL ? 100 : ((h.xp - xpForLevel(level)) / (xpForLevel(level + 1) - xpForLevel(level))) * 100}%` }} />
        </div>
        <span className="dim small">
          {level >= MAX_LEVEL ? 'Toppnivå' : `${h.xp - xpForLevel(level)} / ${xpForLevel(level + 1) - xpForLevel(level)} erfaring til nivå ${level + 1}`}
        </span>
        {h.dualSpec && (
          <div className="spec-pick">
            {h.specs.map((s, i) => (
              <button key={i} className={specIndex === i ? 'selected' : ''} onClick={() => setSpecIndex(i)}>
                Spes. {i + 1}: {CLASSES[specClass(h, s)].name}
                {h.activeSpec === i ? ' ★' : ''}
              </button>
            ))}
            {h.activeSpec !== specIndex && (
              <button className="link" onClick={() => setActiveSpec(profile, specIndex)}>
                Start raid med denne
              </button>
            )}
          </div>
        )}
      </div>
      <nav className="hero-tabs">
        {(
          [
            ['gear', 'Utstyr'],
            ['spells', 'Trolldom'],
            ['abilities', 'Evner'],
            ['talents', 'Talenter'],
            ['trainer', 'Heltetreneren'],
          ] as [Tab, string][]
        ).map(([id, name]) => (
          <button key={id} className={tab === id ? 'on' : ''} onClick={() => setTab(id)}>
            {name}
          </button>
        ))}
      </nav>
      {message && (
        <p className="check" onClick={() => say(null)}>
          {message}
        </p>
      )}

      {tab === 'gear' && <GearTab profile={profile} specIndex={specIndex} say={say} lo={lo} />}
      {tab === 'spells' && <SpellsTab profile={profile} specIndex={specIndex} say={say} />}
      {tab === 'abilities' && <AbilitiesTab profile={profile} specIndex={specIndex} say={say} />}
      {tab === 'talents' && <TalentsTab profile={profile} specIndex={specIndex} classId={classId} say={say} />}
      {tab === 'trainer' && <TrainerTab profile={profile} say={say} />}
    </div>
  );
}

// ------------------------------------------------------------------ gear

function ItemName({ item }: { item: Item }) {
  return <span style={{ color: RARITY_COLORS[item.rarity] }}>{item.name}</span>;
}

function ItemDetails({ item }: { item: Item }) {
  return (
    <small className="item-details">
      {RARITY_NAMES[item.rarity]} · nivå {item.level}
      {item.classId ? ` · ${CLASSES[item.classId].name}` : ''}
      {Object.entries(item.mods).map(([k, v]) => (
        <span key={k}> · {formatMod(k as StatKey, v as number)}</span>
      ))}
      {item.teaches.length > 0 && <span className="teaches"> · lærer {item.teaches.map((id) => ABILITIES[id]?.name ?? id).join(', ')}</span>}
      {(item.tags ?? []).includes('masterwork') && <span className="forge-fx"> · ✦ mesterverk</span>}
      {(item.tags ?? []).includes('forged') && !(item.tags ?? []).includes('masterwork') && <span className="dim"> · smidd</span>}
      {(item.effects ?? []).map((e) => (
        <span key={e.id} className="forge-fx" title={WEAPON_EFFECTS[e.id]?.text}>
          {' '}
          · {WEAPON_EFFECTS[e.id]?.icon} {WEAPON_EFFECTS[e.id]?.name} {'★'.repeat(e.rank)}
        </span>
      ))}
    </small>
  );
}

function GearTab({ profile, specIndex, say, lo }: { profile: Profile; specIndex: number; say: (m: string | null) => void; lo: ReturnType<typeof buildLoadout> }) {
  const h = profile.hero;
  const spec = h.specs[specIndex]!;
  const [slot, setSlot] = useState<EquipSlot | null>(null);
  const equipped = new Set(Object.values(spec.equipment));
  const fitting = slot ? h.items.filter((i) => i.slot === itemSlotOf(slot)) : [];
  const st = lo.stats;
  const rows: [string, string][] = [
    ['Liv', String(st.maxHp)],
    ['Skade', `${Math.round(st.damageMult * 100)} %`],
    ['Trolldomskraft', `${Math.round(st.spellPower * 100)} %`],
    ['Angrepsfart', `${Math.round(st.attackSpeedMult * 100)} %`],
    ['Fart', st.speed.toFixed(1)],
    ['Rustning', `${Math.round(st.armor * 100)} %`],
    ['Kritisk sjanse', `${Math.round(st.crit * 100)} %`],
    ['Kritisk skade', `${Math.round(st.critMult * 100)} %`],
    ['Kraft', `${st.kraftMax} (+${st.kraftRegen}/s)`],
    ['Ventetid', `${Math.round((1 - st.cooldownMult) * 100)} % kortere`],
    ['Livstyveri', `${Math.round(st.lifesteal * 100)} %`],
    ['Drikker', `${st.potions} × ${Math.round(st.potionHeal * 100)} %`],
    ['Gullfunn', `+${Math.round((st.goldFind - 1) * 100)} %`],
    ['Erfaring', `+${Math.round((st.xpBonus - 1) * 100)} %`],
  ];
  return (
    <div className="home-grid">
      <section className="panel">
        <h2>Utstyr</h2>
        <ul className="slots">
          {EQUIP_SLOTS.map((s) => {
            const it = itemByUid(h, spec.equipment[s]);
            return (
              <li key={s} className={slot === s ? 'sel' : ''} onClick={() => setSlot(slot === s ? null : s)}>
                <span className="slot-name">{SLOT_NAMES[s]}</span>
                {it ? <ItemName item={it} /> : <span className="dim">tomt</span>}
                {s === 'offhand' && !CLASS_KITS[specClass(h, spec)].shield && <span className="dim small"> (ikke for {CLASSES[specClass(h, spec)].name.toLowerCase()})</span>}
              </li>
            );
          })}
        </ul>
        <p className="dim small">Våpenet bestemmer klassen. Trykk på en plass for å bytte.</p>
      </section>
      <section className="panel">
        {slot ? (
          <>
            <h2>{SLOT_NAMES[slot]}</h2>
            {fitting.length === 0 && <p className="dim">Du har ingenting som passer her ennå. Raid slott og åpne kister!</p>}
            <ul className="item-list">
              {fitting.map((it) => (
                <li key={it.uid} className={spec.equipment[slot] === it.uid ? 'on' : ''}>
                  <div>
                    <ItemName item={it} />
                    <ItemDetails item={it} />
                  </div>
                  {spec.equipment[slot] === it.uid ? (
                    slot !== 'weapon' && (
                      <button className="link" onClick={() => say(equip(profile, specIndex, slot, null))}>
                        Ta av
                      </button>
                    )
                  ) : (
                    <button
                      className="go small"
                      onClick={() => {
                        const why = equip(profile, specIndex, slot, it.uid);
                        say(why);
                        if (!why) sfx.click();
                      }}
                    >
                      Bruk
                    </button>
                  )}
                </li>
              ))}
            </ul>
          </>
        ) : (
          <>
            <h2>Egenskaper</h2>
            <table className="stat-table">
              <tbody>
                {rows.map(([k, v]) => (
                  <tr key={k}>
                    <td>{k}</td>
                    <td>{v}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </>
        )}
      </section>
      <section className="panel wide">
        <h2>Sekken ({h.items.length})</h2>
        <ul className="item-list">
          {h.items
            .filter((i) => !equipped.has(i.uid))
            .map((it) => (
              <li key={it.uid}>
                <div>
                  <ItemName item={it} /> <span className="dim small">({it.slot === 'weapon' ? 'våpen' : it.slot === 'shield' ? 'skjold' : SLOT_NAMES[it.slot === 'ring' ? 'ring1' : it.slot === 'trinket' ? 'trinket1' : (it.slot as EquipSlot)].toLowerCase()})</span>
                  <ItemDetails item={it} />
                </div>
                {!it.uid.startsWith('w-') && (
                  <button
                    className="link"
                    onClick={() => {
                      if (window.confirm(`Kaste ${it.name}?`)) say(discardItem(profile, it.uid));
                    }}
                  >
                    kast
                  </button>
                )}
              </li>
            ))}
        </ul>
      </section>
    </div>
  );
}

// ------------------------------------------------------------- abilities

// --------------------------------------------------------------- spells

const fmtSeconds = (v: number) => `${Math.round(v * 10) / 10} s`;

export function spellCostText(s: SpellDef, classId: ClassId): string {
  const c = s.cost;
  const parts: string[] = [];
  if (c.mana) parts.push(`${Math.round(c.mana * 100)} % mana`);
  if (c.rage) parts.push(`${c.rage} raseri`);
  if (c.energy) parts.push(`${c.energy} energi`);
  if (c.focus) parts.push(`${c.focus} fokus`);
  if (c.runic) parts.push(`${c.runic} runekraft`);
  if (c.runes) parts.push(`${c.runes} rune${c.runes > 1 ? 'r' : ''}`);
  if (c.shards) parts.push(`${c.shards} sjelesplint`);
  if (parts.length === 0) parts.push('gratis');
  void classId;
  return parts.join(' + ');
}

function spellMeta(s: SpellDef, classId: ClassId): string {
  const bits = [spellCostText(s, classId), s.cast > 0 ? (s.channel ? `kanaliseres ${fmtSeconds(s.cast)}` : `${fmtSeconds(s.cast)} kasting`) : 'øyeblikkelig'];
  if (s.cooldown > 0) bits.push(`${fmtSeconds(s.cooldown)} ventetid`);
  bits.push(s.range === 'self' ? 'på deg selv' : s.range === 'melee' ? 'nærkamp' : `${s.range} m`);
  if (s.finisher) bits.push('avslutter');
  if (s.forms) bits.push(s.forms.map((f) => (f === 'cat' ? 'katteham' : f === 'bear' ? 'bjørneham' : 'druideham')).join('/'));
  return bits.join(' · ');
}

function SpellsTab({ profile, specIndex, say }: { profile: Profile; specIndex: number; say: (m: string | null) => void }) {
  const h = profile.hero;
  const spec = h.specs[specIndex]!;
  const classId = specClass(h, spec);
  const kit = CLASS_KITS[classId];
  const level = heroLevel(h);
  const points = specTalents(h, spec);
  const known = knownSpells(classId, level, points);
  const bar = actionBar(h, spec, level);
  while (bar.length < BAR_SIZE) bar.push(null);
  const [picked, setPicked] = useState<number | null>(null);
  const upcoming = kit.spells.filter((x) => x.level > level).slice(0, 4);
  const fromTalents = kit.spells.filter((x) => x.level === 0 && !known.includes(x));
  return (
    <div className="home-grid">
      <section className="panel wide">
        <h2>
          Handlingslinja <small className="dim">tast 1–0 · {RESOURCE_NAMES[kit.resource]}{kit.formResources ? ' (raseri i bjørneham, energi i katteham)' : ''}</small>
        </h2>
        <div className="bar-editor">
          {bar.map((id, i) => {
            const sp = id ? known.find((x) => x.id === id) : undefined;
            return (
              <button key={i} className={`bar-slot ${picked === i ? 'picked' : ''} ${sp ? '' : 'empty'}`} onClick={() => setPicked(picked === i ? null : i)} title={sp?.name ?? 'Tom plass'}>
                <span className="key">{(i + 1) % 10}</span>
                <span className="icon">{sp?.icon ?? '＋'}</span>
                <span className="label">{sp?.name ?? ''}</span>
              </button>
            );
          })}
        </div>
        <p className="dim small">
          {picked === null ? 'Trykk på en plass, og så på en trolldom under for å sette den der.' : `Plass ${(picked + 1) % 10}: velg en trolldom under, eller `}
          {picked !== null && (
            <button
              className="link"
              onClick={() => {
                say(setBarSlot(profile, specIndex, picked, null));
                setPicked(null);
              }}
            >
              tøm plassen
            </button>
          )}
        </p>
      </section>
      <section className="panel wide">
        <h2>
          Trolldomsboka <small className="dim">{kit.name.toLowerCase()} · nivå {level}</small>
        </h2>
        <ul className="spell-list">
          {known.map((sp) => (
            <li key={sp.id} className={bar.includes(sp.id) ? 'on' : ''}>
              <span className="spell-icon">{sp.icon}</span>
              <div>
                <b>{sp.name}</b>
                {sp.level === 0 && <span className="tag">talent</span>}
                <small className="dim">{spellMeta(sp, classId)}</small>
                <small className="desc">{sp.description}</small>
              </div>
              <button
                className="go small"
                onClick={() => {
                  const slot = picked ?? bar.findIndex((x) => x === null);
                  if (slot < 0) {
                    say('Linja er full. Trykk på en plass først.');
                    return;
                  }
                  say(setBarSlot(profile, specIndex, slot, sp.id));
                  setPicked(null);
                  sfx.click();
                }}
              >
                {picked !== null ? `Til plass ${(picked + 1) % 10}` : bar.includes(sp.id) ? 'På linja' : 'Legg til'}
              </button>
            </li>
          ))}
        </ul>
        {upcoming.length > 0 && (
          <>
            <h3 className="dim small">Lærer snart</h3>
            <ul className="spell-list future">
              {upcoming.map((sp) => (
                <li key={sp.id}>
                  <span className="spell-icon">{sp.icon}</span>
                  <div>
                    <b>{sp.name}</b> <small className="dim">nivå {sp.level}</small>
                    <small className="desc">{sp.description}</small>
                  </div>
                </li>
              ))}
            </ul>
          </>
        )}
        {fromTalents.length > 0 && <p className="dim small">Fra talenter: {fromTalents.map((x) => x.name).join(', ')}.</p>}
      </section>
    </div>
  );
}

// --------------------------------------------------------------- passives

function AbilitiesTab({ profile, specIndex, say }: { profile: Profile; specIndex: number; say: (m: string | null) => void }) {
  const h = profile.hero;
  const spec = h.specs[specIndex]!;
  const available = availableAbilities(h, spec);
  const learning = new Set(learningAbilities(h, spec));
  const kinds: AbilityKind[] = ['skill', 'trait'];

  const status = (a: Ability) => {
    if (h.learned.includes(a.id)) return 'Lært';
    if (learning.has(a.id)) return `Lærer ${h.ap[a.id] ?? 0}/${a.ap} AP`;
    const ap = h.ap[a.id] ?? 0;
    return ap > 0 ? `${ap}/${a.ap} AP – ta på tingen igjen` : 'Ukjent';
  };

  return (
    <div className="home-grid">
      <section className="panel wide">
        <p className="dim small">
          Utstyr lærer deg passive evner. Mens du har tingen på deg kan du bruke evnen, og hvert raid gir AP. Når baren er full, kan du den for alltid. Trolldom kommer fra
          klassen og nivået ditt.
        </p>
      </section>
      {kinds.map((kind) => {
        const slotted = spec.abilities[kind];
        const known = ABILITY_LIST.filter((a) => a.kind === kind && (available.has(a.id) || (h.ap[a.id] ?? 0) > 0));
        return (
          <section className="panel" key={kind}>
            <h2>
              {ABILITY_KIND_NAMES[kind]}{' '}
              <small className="dim">
                {slotted.length}/{ABILITY_SLOTS[kind]} plasser · alltid på
              </small>
            </h2>
            {slotted.length > 0 && (
              <ol className="slotted">
                {slotted.map((id, i) => (
                  <li key={id}>
                    <b>{ABILITIES[id]?.name}</b>
                    <span className="row-actions">
                      {i > 0 && (
                        <button className="link" onClick={() => moveAbility(profile, specIndex, kind, id, -1)}>
                          ↑
                        </button>
                      )}
                      <button className="link" onClick={() => say(slotAbility(profile, specIndex, kind, id))}>
                        ta ut
                      </button>
                    </span>
                  </li>
                ))}
              </ol>
            )}
            <ul className="ability-list">
              {known.map((a) => {
                const usable = available.has(a.id);
                const isSlotted = slotted.includes(a.id);
                return (
                  <li key={a.id} className={`${isSlotted ? 'on' : ''} ${usable ? '' : 'off'}`}>
                    <div>
                      <b>{a.name}</b>
                      <small className="desc">{a.description}</small>
                      <small className={h.learned.includes(a.id) ? 'ok' : 'dim'}>{status(a)}</small>
                      {!h.learned.includes(a.id) && (
                        <div className="ap-bar">
                          <div className="ap-fill" style={{ width: `${Math.min(100, ((h.ap[a.id] ?? 0) / Math.max(1, a.ap)) * 100)}%` }} />
                        </div>
                      )}
                    </div>
                    {usable && !isSlotted && (
                      <button className="go small" onClick={() => say(slotAbility(profile, specIndex, kind, a.id))}>
                        Sett inn
                      </button>
                    )}
                  </li>
                );
              })}
              {known.length === 0 && <li className="dim small">Ingen ennå. Finn utstyr som lærer deg noe.</li>}
            </ul>
          </section>
        );
      })}
    </div>
  );
}

// --------------------------------------------------------------- talents

const TALENT_COLS = 4;

function TalentsTab({ profile, specIndex, classId, say }: { profile: Profile; specIndex: number; classId: ClassId; say: (m: string | null) => void }) {
  const h = profile.hero;
  const spec = h.specs[specIndex]!;
  const level = heroLevel(h);
  const points = specTalents(h, spec);
  const free = pointsAvailable(level) - pointsSpent(points);
  const trees = CLASS_KITS[classId].trees;
  const [focus, setFocus] = useState<TalentDef | null>(null);
  const focusRank = focus ? (points[focus.id] ?? 0) : 0;
  const focusWhy = focus ? cannotAdd(classId, level, points, focus.id) : null;
  return (
    <div>
      <p className="dim small center">
        {level < FIRST_TALENT_LEVEL ? `Talenter åpner på nivå ${FIRST_TALENT_LEVEL}.` : `${free} ledige poeng`} · {CLASSES[classId].name} · én rad åpner seg for hvert 5. poeng i
        treet · pilene viser hva som må fylles først · høyreklikk (eller trykk lenge) for å ta ut et poeng.{' '}
        <button
          className="link"
          disabled={pointsSpent(points) === 0}
          onClick={() => {
            if (window.confirm(`Nullstille talentene for ${TALENT_RESET_COST} gull?`))
              resetTalents(profile, specIndex).then(
                () => say('Talentene er nullstilt.'),
                (e: unknown) => say(e instanceof Error ? e.message : String(e)),
              );
          }}
        >
          Nullstill ({TALENT_RESET_COST} 💰)
        </button>
      </p>
      {trees.length === 0 && <p className="center dim">Talenttrærne for {CLASSES[classId].name.toLowerCase()} blir plantet akkurat nå. Kom tilbake snart!</p>}
      <div className="talent-info panel">
        {focus ? (
          <>
            <b>
              {focus.icon} {focus.name}
            </b>{' '}
            <span className="dim">
              {focusRank}/{focus.ranks}
            </span>
            <div>{focus.description}</div>
            {focusWhy && focusRank < focus.ranks && <div className="dim small">{focusWhy}</div>}
          </>
        ) : (
          <span className="dim">Pek på (eller trykk på) et talent for å se hva det gjør.</span>
        )}
      </div>
      <div className="trees wow">
        {trees.map((tree) => (
          <TalentTree key={tree.id} tree={tree} classId={classId} level={level} points={points} profile={profile} specIndex={specIndex} say={say} onFocus={setFocus} />
        ))}
      </div>
    </div>
  );
}

function TalentTree({
  tree,
  classId,
  level,
  points,
  profile,
  specIndex,
  say,
  onFocus,
}: {
  tree: TalentTreeDef;
  classId: ClassId;
  level: number;
  points: TalentPoints;
  profile: Profile;
  specIndex: number;
  say: (m: string | null) => void;
  onFocus: (t: TalentDef) => void;
}) {
  const spent = treePoints(tree, points);
  const byId = new Map(tree.talents.map((t) => [t.id, t]));
  // Cell centres in percent, for the arrows.
  const cx = (t: TalentDef) => ((t.col - 0.5) / TALENT_COLS) * 100;
  const cy = (t: TalentDef) => ((t.row - 0.5) / TALENT_ROWS) * 100;
  return (
    <section className="panel tree">
      <h2>
        {tree.icon} {tree.name} <small className="dim">{spent} poeng</small>
      </h2>
      <p className="dim small">{tree.role}</p>
      <div className="talent-grid" style={{ gridTemplateColumns: `repeat(${TALENT_COLS}, 1fr)`, gridTemplateRows: `repeat(${TALENT_ROWS}, 1fr)` }}>
        <svg className="talent-arrows" viewBox="0 0 100 100" preserveAspectRatio="none">
          {tree.talents
            .filter((t) => t.requires && byId.has(t.requires))
            .map((t) => {
              const from = byId.get(t.requires!)!;
              const met = (points[from.id] ?? 0) >= from.ranks;
              return <line key={t.id} x1={cx(from)} y1={cy(from) + 3} x2={cx(t)} y2={cy(t) - 3} className={met ? 'met' : ''} markerEnd="url(#arrowhead)" />;
            })}
          <defs>
            <marker id="arrowhead" markerWidth="4" markerHeight="4" refX="2" refY="2" orient="auto">
              <path d="M0,0 L4,2 L0,4 z" fill="currentColor" />
            </marker>
          </defs>
        </svg>
        {tree.talents.map((t) => {
          const rank = points[t.id] ?? 0;
          const why = cannotAdd(classId, level, points, t.id);
          const rowOpen = spent >= rowRequirement(t.row);
          const state = rank >= t.ranks ? 'full' : rank > 0 ? 'has' : !why ? 'open' : rowOpen ? 'blocked' : 'locked';
          return (
            <button
              key={t.id}
              className={`wow-talent ${state} ${t.effect.grants ? 'grants' : ''}`}
              style={{ gridColumn: t.col, gridRow: t.row }}
              title={`${t.name} (${rank}/${t.ranks})\n${t.description}${why && rank < t.ranks ? `\n\n${why}` : ''}`}
              onMouseEnter={() => onFocus(t)}
              onFocus={() => onFocus(t)}
              onClick={() => {
                onFocus(t);
                const r = addTalent(profile, specIndex, t.id);
                say(r);
                if (!r) sfx.click();
              }}
              onContextMenu={(e) => {
                e.preventDefault();
                say(cannotRemove(classId, points, t.id) ?? removeTalent(profile, specIndex, t.id));
              }}
            >
              <span className="t-icon">{t.icon}</span>
              <span className="t-rank">
                {rank}/{t.ranks}
              </span>
            </button>
          );
        })}
      </div>
    </section>
  );
}

// --------------------------------------------------------------- trainer

const TRAINER_LINES = [
  'Velkommen! Jeg er Heltetreneren. Jeg har trent helter i førti år, og tre av dem lever fortsatt.',
  'To våpen, to stiler, én helt. Bytt midt i et raid – bare ikke midt i et slagsmål. Det har jeg prøvd.',
  'Tusen gull er mye, ja. Men tenk på alt gullet du skal stjele med det.',
  'Talentene dine kan nullstilles. Det koster litt. Anger har alltid en pris.',
];

function TrainerTab({ profile, say }: { profile: Profile; say: (m: string | null) => void }) {
  const h = profile.hero;
  const [line, setLine] = useState(0);
  return (
    <div className="home-grid">
      <section className="panel wide trainer">
        <div className="npc">🧔‍♂️</div>
        <div>
          <h2>Heltetreneren</h2>
          <p className="npc-line" onClick={() => setLine((line + 1) % TRAINER_LINES.length)}>
            «{TRAINER_LINES[line]}» <small className="dim">(trykk for mer)</small>
          </p>
        </div>
      </section>
      <section className="panel">
        <h2>Dobbel spesialisering</h2>
        <p className="dim small">
          Sett opp to spesialiseringer, hver med sitt våpen, utstyr og sine evner. I raidet bytter du med X eller ⇄-knappen når ingen fiender er i nærheten. Byttet
          tar 3 sekunder og avbrytes hvis du blir truffet.
        </p>
        {h.dualSpec ? (
          <p className="status live">✔ Du har dobbel spesialisering. Velg spesialisering øverst på siden.</p>
        ) : (
          <button
            className="primary"
            disabled={profile.gold < DUAL_SPEC_COST}
            onClick={() =>
              buyDualSpec(profile).then(
                () => {
                  sfx.fanfare();
                  say('Dobbel spesialisering kjøpt! Sett opp spes. 2 med et annet våpen.');
                },
                (e: unknown) => say(e instanceof Error ? e.message : String(e)),
              )
            }
          >
            Kjøp for {DUAL_SPEC_COST} 💰
          </button>
        )}
      </section>
      <section className="panel">
        <h2>Klasser</h2>
        <ul className="class-list">
          {CLASS_IDS.map((c) => (
            <li key={c}>
              <b>{CLASSES[c].name}</b> <span className="dim">({CLASSES[c].weapon})</span>
              <small>{CLASSES[c].description}</small>
            </li>
          ))}
        </ul>
      </section>
    </div>
  );
}
