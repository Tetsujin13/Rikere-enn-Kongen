// The town: Smia (forge weapons and shields along WoW-style forge trees), the
// shopkeeper (rare, very expensive stock; buys your loot) and your materials.
// MerchantPanel is the wandering merchant's stand on the result card.

import { useState } from 'react';
import { CLASSES } from '../core/content';
import { RARITY_COLORS, RARITY_NAMES, type Item } from '../core/hero/items';
import { formatMod, STAT_NAMES, type StatKey } from '../core/hero/stats';
import { masterworkChance, nodeEffects, WEAPON_EFFECTS } from '../core/hero/forgeQuality';
import { ForgeCeremony } from './ForgeCeremony';
import { ABILITIES } from '../core/hero/abilities';
import { CLASS_FORGE_TREE, FORGE_TREE_NAMES, FORGE_TREES } from '../core/hero/forgeTrees';
import { heroLevel } from '../core/hero/hero';
import {
  forgeProblem,
  isStarterNode,
  MATERIALS,
  sellValue,
  smithyUpgradeCost,
  TIER_HERO_LEVEL,
  TIER_SMITHY,
  WEAPON_NODES,
  type Offer,
  type WeaponNode,
} from '../core/hero/weapons';
import { toClassId } from '../core/types';
import { sfx } from '../game/sound';
import type { Profile } from '../meta/store';
import { buyFromMerchant, buyFromShop, forge, merchantOffers, sell, todaysShop, upgradeSmithy } from '../meta/town';

type Tab = 'smithy' | 'shop' | 'materials';

const err = (e: unknown) => (e instanceof Error ? e.message : String(e));

export function TownScreen({ profile, onClose }: { profile: Profile; onClose: () => void }) {
  const [tab, setTab] = useState<Tab>('smithy');
  const [message, setMessage] = useState<string | null>(null);
  return (
    <div className="home hero-screen">
      <header className="home-head">
        <h1>Byen</h1>
        <div className="home-head-right">
          <span className="chip wallet-chip">💰 {profile.gold}</span>
          <button className="chip" onClick={onClose}>
            ← Hjem
          </button>
        </div>
      </header>
      <nav className="hero-tabs">
        {(
          [
            ['smithy', `⚒️ Smia (nivå ${profile.smithyLevel})`],
            ['shop', '🪙 Kjøpmannen'],
            ['materials', '🧺 Materialer'],
          ] as [Tab, string][]
        ).map(([id, name]) => (
          <button key={id} className={tab === id ? 'on' : ''} onClick={() => setTab(id)}>
            {name}
          </button>
        ))}
      </nav>
      {message && (
        <p className="check center" onClick={() => setMessage(null)}>
          {message}
        </p>
      )}
      {tab === 'smithy' && <SmithyTab profile={profile} say={setMessage} />}
      {tab === 'shop' && <ShopTab profile={profile} say={setMessage} />}
      {tab === 'materials' && <MaterialsTab profile={profile} />}
    </div>
  );
}

// ---------------------------------------------------------------- smithy

const SMITH_LINES = [
  '«Jeg er Smeden. Jeg smir ting. Det står på skiltet.»',
  '«Gi meg et våpen og litt troll, og du får et bedre våpen. Trollhår, altså. Ikke et helt troll.»',
  '«Tegninger? Kjøpmannen har noen. Han tar seg godt betalt. Gubben Gnom er billigere, hvis du finner ham.»',
  '«Kongegull? Hvis du finner det, så sier du ikke hvor du fikk det fra. Avtale?»',
];

function SmithyTab({ profile, say }: { profile: Profile; say: (m: string | null) => void }) {
  const [treeId, setTreeId] = useState<string>(CLASS_FORGE_TREE[profile.classId] ?? 'sword');
  const [line, setLine] = useState(0);
  const [focus, setFocus] = useState<WeaponNode | null>(null);
  const cost = smithyUpgradeCost(profile.smithyLevel);
  const tree = FORGE_TREES[treeId] ?? [];
  const byId = new Map(tree.map((n) => [n.id, n]));
  // Grid: three columns, five tiers. Arrows from each "from" to the node.
  const cx = (n: WeaponNode) => ((n.col - 0.5) / 3) * 100;
  const cy = (n: WeaponNode) => ((n.tier - 0.5) / 5) * 100;
  return (
    <div>
      <section className="panel trainer narrow">
        <div className="npc">🧑‍🏭</div>
        <div>
          <p className="npc-line" onClick={() => setLine((line + 1) % SMITH_LINES.length)}>
            {SMITH_LINES[line]}
          </p>
          <p className="dim small">
            Tre grunnvåpen øverst smies fra bunnen av. Pilene viser hva hvert våpen kan smis om til; det gamle våpenet går med (startvåpenet beholder du). Tegninger trengs
            fra trinn 3, og helten må ha nivå {TIER_HERO_LEVEL[2]}, {TIER_HERO_LEVEL[3]}, {TIER_HERO_LEVEL[4]} og {TIER_HERO_LEVEL[5]} for trinn 2–5.{' '}
            {cost !== null && (
              <button
                className="go small"
                disabled={profile.gold < cost}
                onClick={() => {
                  if (window.confirm(`Bygge ut smia til nivå ${profile.smithyLevel + 1} for ${cost} gull?`))
                    upgradeSmithy(profile).then(
                      () => {
                        sfx.fanfare();
                        say(`Smia er nå nivå ${profile.smithyLevel + 1}.`);
                      },
                      (e: unknown) => say(err(e)),
                    );
                }}
              >
                Bygg ut smia ({cost} 💰)
              </button>
            )}
          </p>
        </div>
      </section>
      <div className="class-tabs">
        {Object.keys(FORGE_TREES).map((id) => (
          <button key={id} className={treeId === id ? 'selected' : ''} onClick={() => setTreeId(id)}>
            {FORGE_TREE_NAMES[id]}
          </button>
        ))}
      </div>
      {treeId === 'shield' && <p className="dim small center">Skjold bæres i venstre hånd av krigere, paladiner og sjamaner.</p>}
      <div className="forge-layout">
        <div className="forge-grid">
          <svg className="talent-arrows" viewBox="0 0 100 100" preserveAspectRatio="none">
            {tree.flatMap((n) =>
              n.from
                .map((f) => byId.get(f))
                .filter((f): f is WeaponNode => !!f)
                .map((f) => <line key={`${f.id}-${n.id}`} x1={cx(f)} y1={cy(f) + 7} x2={cx(n)} y2={cy(n) - 7} className={profile.hero.items.some((i) => i.base === f.id) ? 'met' : ''} />),
            )}
          </svg>
          {tree.map((n) => (
            <ForgeNode key={n.id} node={n} profile={profile} say={say} onFocus={setFocus} focused={focus?.id === n.id} />
          ))}
        </div>
        <ForgeDetails node={focus ?? tree[0] ?? null} profile={profile} say={say} />
      </div>
    </div>
  );
}

/** A box in the forge tree: name and whether you have it, know it or can make it. */
function ForgeNode({ node, profile, onFocus, focused }: { node: WeaponNode; profile: Profile; say: (m: string | null) => void; onFocus: (n: WeaponNode) => void; focused: boolean }) {
  const owned = profile.hero.items.some((i) => i.base === node.id);
  const known = !node.plan || profile.plans.includes(node.id) || owned;
  const sources = profile.hero.items.filter((i) => node.from.includes(i.base));
  const why = forgeProblem(node, sources[0] ?? null, { gold: profile.gold, smithyLevel: profile.smithyLevel, materials: profile.materials, plans: profile.plans, level: heroLevel(profile.hero) });
  const state = owned ? 'owned' : !known ? 'unknown' : !why ? 'ready' : 'locked';
  return (
    <button className={`forge-box ${state} t${node.tier} ${focused ? 'focused' : ''}`} style={{ gridColumn: node.col, gridRow: node.tier }} onMouseEnter={() => onFocus(node)} onClick={() => onFocus(node)}>
      <b>{known ? node.name : '?'}</b>
      <small>{owned ? 'Du har den' : !known ? 'Trenger tegning' : isStarterNode(node) ? 'Startvåpen' : !why ? 'Kan smies!' : `Trinn ${node.tier}`}</small>
    </button>
  );
}

/** Details and the forge button for the chosen box. */
function ForgeDetails({ node, profile, say }: { node: WeaponNode | null; profile: Profile; say: (m: string | null) => void }) {
  const [from, setFrom] = useState<string>('');
  const [ceremony, setCeremony] = useState<{ item: Item; before: Item | null } | null>(null);
  if (!node) return null;
  const owned = profile.hero.items.filter((i) => i.base === node.id);
  const known = !node.plan || profile.plans.includes(node.id) || owned.length > 0;
  const sources = profile.hero.items.filter((i) => node.from.includes(i.base));
  const source = sources.find((s) => s.uid === from) ?? sources[0] ?? null;
  const why = forgeProblem(node, source, { gold: profile.gold, smithyLevel: profile.smithyLevel, materials: profile.materials, plans: profile.plans, level: heroLevel(profile.hero) });
  if (!known) {
    return (
      <section className="panel forge-details">
        <h3>Ukjent våpen</h3>
        <p className="dim">Du trenger en tegning for å se hva dette er. Kjøpmannen selger noen, Gubben Gnom har dem billigere, og en sjelden gang finner du en i et raid.</p>
        <small className="dim">Smies av {node.from.map((id) => (profile.plans.includes(id) || profile.hero.items.some((i) => i.base === id) || !WEAPON_NODES[id]?.plan ? WEAPON_NODES[id]?.name : '?')).join(' eller ')}</small>
      </section>
    );
  }
  return (
    <section className="panel forge-details">
      <h3>{node.name}</h3>
      <p className="dim small">
        Trinn {node.tier} · smie {TIER_SMITHY[node.tier]} · helt nivå {TIER_HERO_LEVEL[node.tier]}
        {node.plan ? ' · trenger tegning' : ''}
      </p>
      <p className="desc">{node.description}</p>
      <p className="small">
        Gir: {Object.keys(node.stats).length > 0 ? Object.keys(node.stats).map((k) => STAT_NAMES[k as StatKey].toLowerCase()).join(', ') : 'ingenting ekstra'}
        {node.teaches.length > 0 && <> · lærer {node.teaches.map((t) => ABILITIES[t]?.name).join(' og ')}</>}
      </p>
      {node.from.length > 0 && <p className="small">Smies av: {node.from.map((id) => WEAPON_NODES[id]?.name).join(' eller ')}</p>}
      {!isStarterNode(node) && (
        <>
          <p className="small">
            {Object.entries(node.materials)
              .map(([m, k]) => `${k} × ${MATERIALS[m]?.name} (har ${profile.materials[m] ?? 0})`)
              .join(' · ')}
            {node.gold > 0 && ` · ${node.gold} 💰`}
          </p>
          {sources.length > 1 && (
            <select value={source?.uid} onChange={(e) => setFrom(e.target.value)}>
              {sources.map((s) => (
                <option key={s.uid} value={s.uid}>
                  {s.name} (nivå {s.level})
                </option>
              ))}
            </select>
          )}
          <button
            className="go"
            disabled={!!why}
            onClick={() => {
              if (source && !source.uid.startsWith('w-') && !window.confirm(`Smi ${source.name} om til ${node.name}? Det gamle våpenet går med.`)) return;
              const before = source && !source.uid.startsWith('w-') ? source : null;
              forge(profile, node.id, source?.uid ?? '').then(
                (item) => {
                  setCeremony({ item, before });
                  say(`Smeden ga deg ${item.name}! Ta det på under Helten → Utstyr.`);
                },
                (e: unknown) => say(err(e)),
              );
            }}
          >
            Smi
          </button>
          {why && <small className="dim"> {why}</small>}
        </>
      )}
      {owned.length > 0 && <p className="ok small">Du har {owned.length}.</p>}
      {node.tier >= 3 && (
        <p className="small forge-fx">
          {nodeEffects(node).map((id) => (
            <span key={id}>
              {WEAPON_EFFECTS[id]?.icon} {WEAPON_EFFECTS[id]?.name}{' '}
            </span>
          ))}
          · smidde våpen er 20 % sterkere enn funnede, og {Math.round(masterworkChance(profile.smithyLevel) * 100)} % blir mesterverk her
        </p>
      )}
      {ceremony && <ForgeCeremony item={ceremony.item} before={ceremony.before} onClose={() => setCeremony(null)} />}
    </section>
  );
}

// ------------------------------------------------------------------ shop

function OfferView({ offer, profile, onBuy, bought }: { offer: Offer; profile: Profile; onBuy: () => void; bought?: boolean }) {
  return (
    <li>
      <div>
        {offer.kind === 'weapon' && offer.item && (
          <>
            <span style={{ color: RARITY_COLORS[offer.item.rarity] }}>{offer.item.name}</span>
            <small className="item-details">
              {RARITY_NAMES[offer.item.rarity]} {CLASSES[toClassId(offer.item.classId)].name.toLowerCase()}våpen · nivå {offer.item.level}
              {Object.entries(offer.item.mods).map(([k, v]) => (
                <span key={k}> · {formatMod(k as StatKey, v as number)}</span>
              ))}
            </small>
          </>
        )}
        {offer.kind === 'plan' && offer.plan && (
          <>
            <b>Tegning: {WEAPON_NODES[offer.plan]?.name}</b>
            <small className="item-details">
              {WEAPON_NODES[offer.plan]!.classId ? CLASSES[WEAPON_NODES[offer.plan]!.classId!].name : 'Skjold'}, trinn {WEAPON_NODES[offer.plan]?.tier}
              {profile.plans.includes(offer.plan) ? ' · du har den allerede' : ''}
            </small>
          </>
        )}
        {offer.kind === 'material' && offer.material && (
          <b>
            {offer.material.count} × {MATERIALS[offer.material.id]?.name}
          </b>
        )}
      </div>
      {bought ? (
        <span className="ok small">Kjøpt</span>
      ) : (
        <button className="go small" disabled={profile.gold < offer.price} onClick={onBuy}>
          {offer.price} 💰
        </button>
      )}
    </li>
  );
}


function ShopTab({ profile, say }: { profile: Profile; say: (m: string | null) => void }) {
  const { day, offers } = todaysShop(profile);
  const sellable = profile.hero.items.filter((i) => !i.uid.startsWith('w-') && !profile.hero.specs.some((s) => Object.values(s.equipment).includes(i.uid)));
  return (
    <div className="home-grid">
      <section className="panel">
        <h2>Kjøpmannen</h2>
        <p className="npc-line">«Sjeldne varer til sjeldne priser! Nye varer hver morgen. Ingen pruting – jeg har ikke tid, jeg teller penger.»</p>
        <ul className="item-list">
          {offers.map((o) => (
            <OfferView
              key={o.id}
              offer={o}
              profile={profile}
              onBuy={() => {
                if (!window.confirm(`Kjøpe for ${o.price} gull?`)) return;
                buyFromShop(profile, day, o).then(
                  () => {
                    sfx.coin();
                    say('Takk for handelen!');
                  },
                  (e: unknown) => say(err(e)),
                );
              }}
            />
          ))}
        </ul>
      </section>
      <section className="panel">
        <h2>Selg</h2>
        <p className="dim small">Kjøpmannen kjøper det du ikke bruker. Ta av ting først.</p>
        <ul className="item-list">
          {sellable.map((it: Item) => (
            <li key={it.uid}>
              <span style={{ color: RARITY_COLORS[it.rarity] }}>{it.name}</span>
              <button
                className="go small"
                onClick={() =>
                  sell(profile, it.uid).then(
                    (v) => {
                      sfx.coin();
                      say(`Solgt for ${v} gull.`);
                    },
                    (e: unknown) => say(err(e)),
                  )
                }
              >
                +{sellValue(it)} 💰
              </button>
            </li>
          ))}
          {sellable.length === 0 && <li className="dim small">Ingenting å selge.</li>}
        </ul>
      </section>
    </div>
  );
}

function MaterialsTab({ profile }: { profile: Profile }) {
  return (
    <div className="home-grid">
      <section className="panel wide">
        <h2>Materialer</h2>
        <ul className="item-list">
          {Object.values(MATERIALS).map((m) => (
            <li key={m.id}>
              <div>
                <span style={{ color: RARITY_COLORS[m.rarity] }}>{m.name}</span>
                <small className="item-details">{m.description}</small>
              </div>
              <b>{profile.materials[m.id] ?? 0}</b>
            </li>
          ))}
        </ul>
        <p className="dim small">Monstre slipper materialer: snørrlinger snørr, troll hår, bosser noe helt spesielt.</p>
        <h2>Tegninger</h2>
        <p>{profile.plans.length === 0 ? <span className="dim">Ingen ennå.</span> : profile.plans.map((id) => WEAPON_NODES[id]?.name).join(', ')}</p>
      </section>
    </div>
  );
}

// -------------------------------------------------------------- merchant

export function MerchantPanel({ profile, seed, raidId }: { profile: Profile; seed: number; raidId: string | null }) {
  const [offers] = useState(() => merchantOffers(profile, seed));
  const [bought, setBought] = useState<string[]>([]);
  const [message, setMessage] = useState<string | null>(null);
  return (
    <div className="merchant">
      <p>
        <b>🎒 Gubben Gnom:</b> «Psst! Fine varer, lave priser, ingen spørsmål.»
      </p>
      <ul className="item-list">
        {offers.map((o) => (
          <OfferView
            key={o.id}
            offer={o}
            profile={profile}
            bought={bought.includes(o.id)}
            onBuy={() =>
              buyFromMerchant(profile, raidId, o).then(
                () => {
                  sfx.coin();
                  setBought((b) => [...b, o.id]);
                },
                (e: unknown) => setMessage(err(e)),
              )
            }
          />
        ))}
      </ul>
      {message && <p className="check bad">{message}</p>}
    </div>
  );
}
