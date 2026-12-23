// The hero: equipment (13 slots), the spellbook and action bar, passive
// abilities, WoW-style talent trees for the spec's class, and the hero
// trainer (dual spec).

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
import { EQUIP_SLOTS, itemSlotOf, SLOT_NAMES, type EquipSlot, type Item } from '../core/hero/items';
import { cannotAdd, cannotRemove, FIRST_TALENT_LEVEL, MAX_LEVEL, pointsAvailable, pointsSpent, rowRequirement, TALENT_ROWS, treePoints, type TalentPoints } from '../core/hero/talents';
import { CLASS_IDS, type ClassId } from '../core/types';
import { sfx } from '../game/sound';
import { addTalent, buyDualSpec, discardItem, equip, moveAbility, removeTalent, resetTalents, setActiveSpec, setBarSlot, slotAbility } from '../meta/heroActions';
import type { Profile } from '../meta/store';
import { portrait } from '../game/portraits';
import { Icon, schoolOf } from './icon';
import { LookTab } from './LookTab';
import { Bar, Gold, ItemBox, ItemCard, Note, Panel, Tabs } from './parts';

type Tab = 'look' | 'gear' | 'spells' | 'talents' | 'abilities' | 'trainer';
type Say = (m: string | null) => void;
/** Keys as they are on the bar: 1–4 and Shift + 1–4. */
const keyName = (i: number): string => (i < 4 ? String(i + 1) : `⇧${i - 3}`);

export function HeroScreen({ profile, start }: { profile: Profile; start?: string }) {
  const h = profile.hero;
  const [tab, setTab] = useState<Tab>(start === 'look' || start === 'first' ? 'look' : 'gear');
  const [specIndex, setSpecIndex] = useState(h.activeSpec);
  const [message, setMessage] = useState<string | null>(null);
  const spec = h.specs[specIndex] ?? h.specs[0]!;
  const classId = specClass(h, spec);
  const level = heroLevel(h);
  const lo = buildLoadout(h, specIndex);
  const free = pointsAvailable(level) - pointsSpent(specTalents(h, spec));
  const from = xpForLevel(level), to = xpForLevel(level + 1);

  return (
    <div className="page-wide hero-page">
      <Panel className="page-head">
        <div className="who">
          <b>{profile.name}</b>
          <span>
            {CLASSES[classId].name}, nivå {level}
          </span>
        </div>
        <Bar className="xp" value={level >= MAX_LEVEL ? 1 : h.xp - from} max={level >= MAX_LEVEL ? 1 : to - from} text={level >= MAX_LEVEL ? 'Toppnivå' : `${h.xp - from} / ${to - from} erfaring`} />
        {h.dualSpec && (
          <div className="seg">
            {h.specs.map((s, i) => (
              <button key={i} className={specIndex === i ? 'on' : ''} onClick={() => setSpecIndex(i)}>
                {CLASSES[specClass(h, s)].name}
                {h.activeSpec === i ? ' (i bruk)' : ''}
              </button>
            ))}
            {h.activeSpec !== specIndex && (
              <button className="link" onClick={() => setActiveSpec(profile, specIndex)}>
                Start raid med denne
              </button>
            )}
          </div>
        )}
        <Tabs
          value={tab}
          onChange={setTab}
          list={[
            ['look', 'Utseende', '👥'],
            ['gear', 'Utstyr', 'slot-chest'],
            ['spells', 'Trolldom', '📖'],
            ['talents', free > 0 ? `Talenter (${free})` : 'Talenter', '🌟'],
            ['abilities', 'Evner', '💪'],
            ['trainer', 'Heltetreneren', '🎖️'],
          ]}
        />
      </Panel>
      <Note text={message} onClose={() => setMessage(null)} />
      {tab === 'look' && <LookTab profile={profile} classId={classId} first={start === 'first'} />}
      {tab === 'gear' && <GearTab profile={profile} specIndex={specIndex} say={setMessage} lo={lo} />}
      {tab === 'spells' && <SpellsTab profile={profile} specIndex={specIndex} say={setMessage} />}
      {tab === 'abilities' && <AbilitiesTab profile={profile} specIndex={specIndex} say={setMessage} />}
      {tab === 'talents' && <TalentsTab profile={profile} specIndex={specIndex} classId={classId} say={setMessage} />}
      {tab === 'trainer' && <TrainerTab profile={profile} say={setMessage} />}
    </div>
  );
}

// ------------------------------------------------------------------ gear

const LEFT: EquipSlot[] = ['head', 'neck', 'chest', 'arms', 'wrist', 'weapon'];
const RIGHT: EquipSlot[] = ['waist', 'legs', 'feet', 'ring1', 'ring2', 'offhand'];
const BELOW: EquipSlot[] = ['trinket1', 'trinket2'];

function GearTab({ profile, specIndex, say, lo }: { profile: Profile; specIndex: number; say: Say; lo: ReturnType<typeof buildLoadout> }) {
  const h = profile.hero;
  const spec = h.specs[specIndex]!;
  const [slot, setSlot] = useState<EquipSlot | null>(null);
  const [picked, setPicked] = useState<string | null>(null);
  const equipped = new Set(Object.values(spec.equipment));
  const st = lo.stats;
  const rows: [string, string][] = [
    ['Liv', String(st.maxHp)],
    ['Skade', `${Math.round(st.damageMult * 100)} %`],
    ['Trolldomskraft', `${Math.round(st.spellPower * 100)} %`],
    ['Angrepsfart', `${Math.round(st.attackSpeedMult * 100)} %`],
    ['Rustning', `${Math.round(st.armor * 100)} %`],
    ['Kritisk sjanse', `${Math.round(st.crit * 100)} %`],
    ['Kritisk skade', `${Math.round(st.critMult * 100)} %`],
    ['Fart', st.speed.toFixed(1).replace('.', ',')],
    ['Kortere ventetid', `${Math.round((1 - st.cooldownMult) * 100)} %`],
    ['Livstyveri', `${Math.round(st.lifesteal * 100)} %`],
    ['Drikker', `${st.potions} (${Math.round(st.potionHeal * 100)} % liv)`],
    ['Ekstra gull', `${Math.round((st.goldFind - 1) * 100)} %`],
  ];
  const at = (s: EquipSlot) => {
    const it = itemByUid(h, spec.equipment[s]) ?? null;
    return (
      <div className="doll-slot" key={s}>
        <ItemBox item={it} empty={itemSlotOf(s)} selected={slot === s} size={62} onClick={() => setSlot(slot === s ? null : s)} />
        <small>{SLOT_NAMES[s]}</small>
      </div>
    );
  };
  const wear = (s: EquipSlot, uid: string | null) => {
    const why = equip(profile, specIndex, s, uid);
    say(why);
    if (!why) sfx.click();
    setPicked(null);
  };
  /** Where a thing from the bag goes: the chosen slot, else the first of its kind that is free. */
  const home = (it: Item): EquipSlot => {
    const fits = EQUIP_SLOTS.filter((s) => itemSlotOf(s) === it.slot);
    return slot && fits.includes(slot) ? slot : (fits.find((s) => !spec.equipment[s]) ?? fits[0]!);
  };
  const bag = h.items.filter((i) => !equipped.has(i.uid) && (!slot || i.slot === itemSlotOf(slot))).sort((a, b) => b.level - a.level);
  const sel = h.items.find((i) => i.uid === picked) ?? null;
  const worn = slot ? (itemByUid(h, spec.equipment[slot]) ?? null) : null;

  return (
    <div className="gear">
      <div className="doll">
        <div className="doll-col">{LEFT.map(at)}</div>
        <div className="hero-gap" />
        <div className="doll-col">{RIGHT.map(at)}</div>
        <div className="doll-row">{BELOW.map(at)}</div>
      </div>
      <Panel title={slot ? `${SLOT_NAMES[slot]} i sekken` : 'Sekken'} className="bag" side={slot && <button className="link" onClick={() => setSlot(null)}>Vis alt</button>}>
        <div className="bag-grid">
          {bag.map((it) => (
            <ItemBox key={it.uid} item={it} selected={picked === it.uid} compare={itemByUid(h, spec.equipment[home(it)]) ?? null} onClick={() => setPicked(picked === it.uid ? null : it.uid)} onContext={() => wear(home(it), it.uid)} />
          ))}
          {Array.from({ length: Math.max(0, 18 - bag.length) }, (_, i) => (
            <span key={i} className="item-box hole" />
          ))}
        </div>
        {sel ? (
          <div className="bag-act">
            <ItemCard item={sel} />
            <div className="row">
              <button className="btn go-in" onClick={() => wear(home(sel), sel.uid)}>
                Ta på
              </button>
              {!sel.uid.startsWith('w-') && (
                <button
                  className="link"
                  onClick={() => {
                    if (window.confirm(`Kaste ${sel.name}?`)) {
                      say(discardItem(profile, sel.uid));
                      setPicked(null);
                    }
                  }}
                >
                  Kast
                </button>
              )}
            </div>
          </div>
        ) : worn && slot ? (
          <div className="bag-act">
            <ItemCard item={worn} />
            {slot !== 'weapon' && (
              <button className="btn dim" onClick={() => wear(slot, null)}>
                Ta av
              </button>
            )}
          </div>
        ) : (
          <p className="dim">Trykk på en ting for å se på den. Høyreklikk tar den rett på. Våpenet bestemmer hvilken klasse du er.</p>
        )}
      </Panel>
      <Panel title="Egenskaper" className="stats">
        <dl>
          {rows.map(([k, v]) => (
            <div key={k}>
              <dt>{k}</dt>
              <dd>{v}</dd>
            </div>
          ))}
        </dl>
      </Panel>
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
  const place = (id: string) => {
    const slot = picked ?? bar.findIndex((x) => x === null);
    if (slot < 0) {
      say('Linja er full. Trykk på plassen du vil bytte først.');
      return;
    }
    say(setBarSlot(profile, specIndex, slot, id));
    setPicked(null);
    sfx.click();
  };
  return (
    <div className="spells">
      <Panel title="Handlingslinja" side={<span className="dim">{RESOURCE_NAMES[kit.resource]}{kit.formResources ? ', raseri i bjørneham og energi i katteham' : ''}</span>}>
        <div className="bar-editor">
          {bar.map((id, i) => {
            const sp = id ? known.find((x) => x.id === id) : undefined;
            return (
              <button key={i} className={`slot ${picked === i ? 'queued' : ''} ${sp ? '' : 'empty'}`} onClick={() => setPicked(picked === i ? null : i)} title={sp?.name ?? 'Tom plass'}>
                {sp && <Icon sign={sp.icon} tile={schoolOf(sp.effects)} />}
                <span className="key">{keyName(i)}</span>
              </button>
            );
          })}
          <p>
            {picked === null ? (
              'Trykk på en plass og så på en trolldom for å bytte den ut.'
            ) : (
              <>
                Velg en trolldom til tasten {keyName(picked)}, eller{' '}
                <button
                  className="link"
                  onClick={() => {
                    say(setBarSlot(profile, specIndex, picked, null));
                    setPicked(null);
                  }}
                >
                  tøm plassen
                </button>
              </>
            )}
          </p>
        </div>
      </Panel>
      <Panel title="Trolldomsboka" className="book">
        <ul className="spell-list">
          {known.map((sp) => (
            <li key={sp.id} className={bar.includes(sp.id) ? 'on' : ''}>
              <button onClick={() => place(sp.id)} title={picked !== null ? `Legg på tasten ${keyName(picked)}` : bar.includes(sp.id) ? 'Ligger på linja' : 'Legg på linja'}>
                <Icon sign={sp.icon} tile={schoolOf(sp.effects)} size={54} />
                <span>
                  <b>
                    {sp.name}
                    {sp.level === 0 && <em>talent</em>}
                    {bar.includes(sp.id) && <kbd>{keyName(bar.indexOf(sp.id))}</kbd>}
                  </b>
                  <small className="dim">{spellMeta(sp, classId)}</small>
                  <small>{sp.description}</small>
                </span>
              </button>
            </li>
          ))}
          {upcoming.map((sp) => (
            <li key={sp.id} className="future">
              <div>
                <Icon sign={sp.icon} tile={schoolOf(sp.effects)} size={54} />
                <span>
                  <b>{sp.name}</b>
                  <small className="dim">Lærer du på nivå {sp.level}</small>
                  <small>{sp.description}</small>
                </span>
              </div>
            </li>
          ))}
        </ul>
        {fromTalents.length > 0 && <p className="dim">Fra talenter: {fromTalents.map((x) => x.name).join(', ')}.</p>}
      </Panel>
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
      {kinds.map((kind) => {
        const slotted = spec.abilities[kind];
        const known = ABILITY_LIST.filter((a) => a.kind === kind && (available.has(a.id) || (h.ap[a.id] ?? 0) > 0));
        return (
          <Panel key={kind} title={ABILITY_KIND_NAMES[kind]} side={<span className="dim">{slotted.length} av {ABILITY_SLOTS[kind]} i bruk</span>}>
            {known.length === 0 && <p className="lead">Ingen ennå. Finn utstyr som lærer deg noe: bruk tingen i noen raid, og evnen er din for alltid.</p>}
            <ul className="ability-list">
              {known.map((a) => {
                const usable = available.has(a.id), on = slotted.includes(a.id);
                return (
                  <li key={a.id} className={`${on ? 'on' : ''} ${usable ? '' : 'off'}`}>
                    <div>
                      <b>{a.name}</b>
                      <small>{a.description}</small>
                      {h.learned.includes(a.id) ? <small className="ok">Lært</small> : <Bar value={h.ap[a.id] ?? 0} max={a.ap} text={status(a)} />}
                    </div>
                    {on && slotted.indexOf(a.id) > 0 && (
                      <button className="link" title="Flytt opp" onClick={() => moveAbility(profile, specIndex, kind, a.id, -1)}>
                        Opp
                      </button>
                    )}
                    {(usable || on) && (
                      <button className={`btn small ${on ? 'dim' : ''}`} onClick={() => say(slotAbility(profile, specIndex, kind, a.id))}>
                        {on ? 'Ta ut' : 'Bruk'}
                      </button>
                    )}
                  </li>
                );
              })}
            </ul>
          </Panel>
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
    <div className="talents">
      <Panel className="talent-info">
        {focus ? (
          <>
            <Icon sign={focus.icon} size={54} />
            <div>
              <b>
                {focus.name} <span className="dim">{focusRank} av {focus.ranks}</span>
              </b>
              <p>{focus.description}</p>
              {focusWhy && focusRank < focus.ranks && <p className="bad">{focusWhy}</p>}
            </div>
          </>
        ) : (
          <>
            <Icon sign="🌟" size={54} />
            <div>
              <b>{level < FIRST_TALENT_LEVEL ? `Talenter åpner på nivå ${FIRST_TALENT_LEVEL}` : `${free} ledige poeng`}</b>
              <p className="dim">Fem poeng i et tre åpner neste rad. Høyreklikk tar et poeng ut igjen.</p>
            </div>
          </>
        )}
        <button
          className="btn dim"
          disabled={pointsSpent(points) === 0}
          onClick={() => {
            if (window.confirm(`Nullstille talentene for ${TALENT_RESET_COST} gull?`))
              resetTalents(profile, specIndex).then(
                () => say('Talentene er nullstilt.'),
                (e: unknown) => say(e instanceof Error ? e.message : String(e)),
              );
          }}
        >
          Nullstill <Gold n={TALENT_RESET_COST} />
        </button>
      </Panel>
      <div className="trees">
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
      <header className="panel-head">
        <Icon sign={tree.icon} size={40} />
        <h2>{tree.name}</h2>
        <b className="tree-points">{spent}</b>
      </header>
      <p className="dim">{tree.role}</p>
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
              aria-label={`${t.name}, ${rank} av ${t.ranks}`}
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
              <Icon sign={t.icon} tile={state === 'locked' ? 'steel' : 'plain'} size={42} />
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
      <Panel title="Heltetreneren">
        <button className="npc-row" onClick={() => setLine((line + 1) % TRAINER_LINES.length)}>
          <Icon sign="🎖️" size={72} />
          <p className="npc-line">«{TRAINER_LINES[line]}»</p>
        </button>
        <h3>To spesialiseringer</h3>
        <p>Sett opp to helter i én, hver med sitt våpen, utstyr og sine talenter. Bytt med X i raidet når ingen fiender er i nærheten.</p>
        {h.dualSpec ? (
          <p className="ok">Du har to spesialiseringer. Velg mellom dem øverst på siden.</p>
        ) : (
          <button
            className="btn go-in"
            disabled={profile.gold < DUAL_SPEC_COST}
            onClick={() =>
              buyDualSpec(profile).then(
                () => {
                  sfx.fanfare();
                  say('Kjøpt! Sett opp den andre spesialiseringen med et annet våpen.');
                },
                (e: unknown) => say(e instanceof Error ? e.message : String(e)),
              )
            }
          >
            Kjøp for <Gold n={DUAL_SPEC_COST} />
          </button>
        )}
      </Panel>
      <Panel title="Klassene">
        <p className="dim">Alle startvåpnene ligger i sekken. Ta på et annet våpen for å bytte klasse.</p>
        <ul className="class-list">
          {CLASS_IDS.map((c) => (
            <li key={c}>
              <img src={portrait('hero', c)} alt="" />
              <span>
                <b>{CLASSES[c].name}</b> <small className="dim">{CLASSES[c].weapon}</small>
                <small>{CLASSES[c].description}</small>
              </span>
            </li>
          ))}
        </ul>
      </Panel>
    </div>
  );
}
