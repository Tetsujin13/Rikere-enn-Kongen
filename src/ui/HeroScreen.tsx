// The hero: equipment (13 slots), the ability menu (4 kinds with slots),
// talent trees per class, and the hero trainer (dual spec).

import { useState } from 'react';
import { CLASSES } from '../core/content';
import { ABILITIES, ABILITY_KIND_NAMES, ABILITY_LIST, ABILITY_SLOTS, isActive, usableBy, type Ability, type AbilityKind } from '../core/hero/abilities';
import {
  availableAbilities,
  buildLoadout,
  DUAL_SPEC_COST,
  heroLevel,
  itemByUid,
  learningAbilities,
  specClass,
  TALENT_RESET_COST,
  xpForLevel,
} from '../core/hero/hero';
import { EQUIP_SLOTS, itemSlotOf, RARITY_COLORS, RARITY_NAMES, SLOT_NAMES, type EquipSlot, type Item } from '../core/hero/items';
import { formatMod, type StatKey } from '../core/hero/stats';
import { cannotAdd, MAX_LEVEL, pointsAvailable, pointsSpent, POINTS_PER_TIER, TALENT_TREES, treePoints } from '../core/hero/talents';
import { CLASS_IDS, type ClassId } from '../core/types';
import { sfx } from '../game/sound';
import { addTalent, buyDualSpec, discardItem, equip, moveAbility, resetTalents, setActiveSpec, slotAbility } from '../meta/heroActions';
import type { Profile } from '../meta/store';

type Tab = 'gear' | 'abilities' | 'talents' | 'trainer';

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
      {tab === 'abilities' && <AbilitiesTab profile={profile} specIndex={specIndex} say={say} />}
      {tab === 'talents' && <TalentsTab profile={profile} initialClass={classId} say={say} />}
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
                  <ItemName item={it} /> <span className="dim small">({it.slot === 'weapon' ? 'våpen' : SLOT_NAMES[it.slot === 'ring' ? 'ring1' : it.slot === 'trinket' ? 'trinket1' : (it.slot as EquipSlot)].toLowerCase()})</span>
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

function AbilitiesTab({ profile, specIndex, say }: { profile: Profile; specIndex: number; say: (m: string | null) => void }) {
  const h = profile.hero;
  const spec = h.specs[specIndex]!;
  const classId = specClass(h, spec);
  const available = availableAbilities(h, spec);
  const learning = new Set(learningAbilities(h, spec));
  const kinds: AbilityKind[] = ['attack', 'spell', 'skill', 'trait'];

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
          Utstyr lærer deg evner. Mens du har tingen på deg kan du bruke evnen, og hvert raid gir AP. Når baren er full, kan du den for alltid. Angrep hører til våpenet;
          trylleformler, ferdigheter og evner kan alle bruke.
        </p>
      </section>
      {kinds.map((kind) => {
        const slotted = spec.abilities[kind];
        // Only what the class you're playing can use: no Fireball in the knight's menu.
        const known = ABILITY_LIST.filter((a) => a.kind === kind && usableBy(a, classId) && (available.has(a.id) || (h.ap[a.id] ?? 0) > 0));
        return (
          <section className="panel" key={kind}>
            <h2>
              {ABILITY_KIND_NAMES[kind]}{' '}
              <small className="dim">
                {slotted.length}/{ABILITY_SLOTS[kind]} plasser{isActive({ kind } as Ability) ? ' · knapper i raid' : ' · alltid på'}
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
                const usable = available.has(a.id) && (!isActive(a) || usableBy(a, classId));
                const isSlotted = slotted.includes(a.id);
                return (
                  <li key={a.id} className={`${isSlotted ? 'on' : ''} ${usable ? '' : 'off'}`}>
                    <div>
                      <b>{a.name}</b>
                      {isActive(a) && (
                        <small className="dim">
                          {a.cost > 0 ? `${a.cost} Kraft` : 'gratis'} · {a.cooldown} s{a.kind === 'attack' && a.classes ? ` · ${a.classes.map((c) => CLASSES[c].name).join('/')}` : ''}
                        </small>
                      )}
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

function TalentsTab({ profile, initialClass, say }: { profile: Profile; initialClass: ClassId; say: (m: string | null) => void }) {
  const h = profile.hero;
  const [cls, setCls] = useState<ClassId>(initialClass);
  const level = heroLevel(h);
  const points = h.talents[cls] ?? {};
  const free = pointsAvailable(level) - pointsSpent(points);
  return (
    <div>
      <div className="class-tabs">
        {CLASS_IDS.map((c) => (
          <button key={c} className={cls === c ? 'selected' : ''} onClick={() => setCls(c)}>
            {CLASSES[c].name}
          </button>
        ))}
      </div>
      <p className="dim small center">
        {free} ledige poeng for {CLASSES[cls].name.toLowerCase()} (ett per nivå). Hver klasse har sine egne poeng. Et nytt lag åpner seg for hvert {POINTS_PER_TIER}. poeng i treet.{' '}
        <button
          className="link"
          disabled={pointsSpent(points) === 0}
          onClick={() => {
            if (window.confirm(`Nullstille talentene for ${CLASSES[cls].name.toLowerCase()} for ${TALENT_RESET_COST} gull?`))
              resetTalents(profile, cls).then(
                () => say('Talentene er nullstilt.'),
                (e: unknown) => say(e instanceof Error ? e.message : String(e)),
              );
          }}
        >
          Nullstill ({TALENT_RESET_COST} 💰)
        </button>
      </p>
      <div className="trees">
        {TALENT_TREES[cls].map((tree) => (
          <section className="panel tree" key={tree.id}>
            <h2>
              {tree.name} <small className="dim">{treePoints(tree, points)}</small>
            </h2>
            {tree.talents.map((t) => {
              const rank = points[t.id] ?? 0;
              const why = cannotAdd(cls, level, points, t.id);
              return (
                <button
                  key={t.id}
                  className={`talent ${rank > 0 ? 'has' : ''} ${rank >= t.maxRank ? 'full' : ''} ${why && rank === 0 ? 'locked' : ''}`}
                  onClick={() => {
                    const r = addTalent(profile, cls, t.id);
                    say(r);
                    if (!r) sfx.click();
                  }}
                  title={why ?? ''}
                >
                  <span className="talent-head">
                    <b>{t.name}</b>
                    <span className="rank">
                      {rank}/{t.maxRank}
                    </span>
                  </span>
                  <small>{t.description}</small>
                </button>
              );
            })}
          </section>
        ))}
      </div>
    </div>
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
