// The town: Smia (forge weapons and shields along WoW-style forge trees), the
// shopkeeper (rare, very expensive stock; buys your loot) and your materials.
// MerchantPanel is the wandering merchant's stand on the result card.

import { useState } from 'react';
import { CLASSES } from '../core/content';
import { ARMOUR_BASES, RARITY_COLORS, RARITY_NAMES, type Item } from '../core/hero/items';
import { CRAFT_GRADES, craftCost, craftProblem, GRADES, meltYield, type CraftGrade } from '../core/hero/armoury';
import { STAT_NAMES, type StatKey } from '../core/hero/stats';
import { masterworkChance, nodeEffects, WEAPON_EFFECTS } from '../core/hero/forgeQuality';
import { ForgeCeremony } from './ForgeCeremony';
import { MinePanel } from './HomePanels';
import { Icon } from './icon';
import { Gold, ItemBox, ItemName, MATERIAL_SIGN, Note, Panel, Tabs } from './parts';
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
import { buyFromMerchant, buyFromShop, craft, forge, melt, merchantOffers, sell, todaysShop, upgradeSmithy } from '../meta/town';

type Tab = 'smithy' | 'shop' | 'mine' | 'materials';

const err = (e: unknown) => (e instanceof Error ? e.message : String(e));

export function TownScreen({ profile, start }: { profile: Profile; start?: string | undefined }) {
  const [tab, setTab] = useState<Tab>((start as Tab | undefined) ?? 'smithy');
  const [message, setMessage] = useState<string | null>(null);
  return (
    <div className="page-wide">
      <Panel className="page-head">
        <Tabs value={tab} onChange={setTab} list={[['smithy', 'Smia', '⚒️'], ['shop', 'Kjøpmannen', '🎒'], ['mine', 'Gruva', '⛏️'], ['materials', 'Materialer', '🧺']]} />
      </Panel>
      <Note text={message} onClose={() => setMessage(null)} />
      {tab === 'smithy' && <SmithyTab profile={profile} say={setMessage} />}
      {tab === 'shop' && <ShopTab profile={profile} say={setMessage} />}
      {tab === 'mine' && <MinePanel profile={profile} />}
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
  const [what, setWhat] = useState<'weapon' | 'armour' | 'melt'>('weapon');
  return (
    <>
      <Panel className="smithy-seg">
        <div className="seg wrap">
          {([['weapon', 'Våpen og skjold'], ['armour', 'Rustning og smykker'], ['melt', 'Smelteovnen']] as const).map(([id, name]) => (
            <button key={id} className={what === id ? 'on' : ''} onClick={() => setWhat(id)}>
              {name}
            </button>
          ))}
        </div>
      </Panel>
      {what === 'weapon' ? <WeaponSmithy profile={profile} say={say} /> : what === 'armour' ? <Armoury profile={profile} say={say} /> : <Melting profile={profile} say={say} />}
    </>
  );
}

// --------------------------------------------------------------- armour

function Armoury({ profile, say }: { profile: Profile; say: (m: string | null) => void }) {
  const [base, setBase] = useState('helm');
  const [grade, setGrade] = useState<CraftGrade>('uncommon');
  const [focus, setFocus] = useState<StatKey | null>(null);
  const [ceremony, setCeremony] = useState<Item | null>(null);
  const level = heroLevel(profile.hero), b = ARMOUR_BASES.find((x) => x.id === base)!;
  const st = { gold: profile.gold, smithyLevel: profile.smithyLevel, materials: profile.materials, level };
  const why = craftProblem(base, grade, st), cost = craftCost(base, grade, level);
  const stats = Object.keys(b.stats) as StatKey[];
  const wearing = profile.hero.items.filter((i) => i.slot === b.slot && Object.values(profile.hero.specs[profile.hero.activeSpec]!.equipment).includes(i.uid));
  return (
    <div className="smithy">
      <Panel title="Hva skal smeden lage?">
        <div className="craft-grid">
          {ARMOUR_BASES.map((x) => (
            <button key={x.id} className={`craft-pick ${x.id === base ? 'on' : ''}`} onClick={() => { setBase(x.id); setFocus(null); }}>
              <Icon sign={`slot-${x.slot}`} size={46} />
              <b>{x.name}</b>
              <small>{Object.keys(x.stats).slice(0, 2).map((k) => STAT_NAMES[k as StatKey].toLowerCase()).join(', ')}</small>
            </button>
          ))}
        </div>
      </Panel>
      <section className="panel forge-details">
        <header className="panel-head">
          <Icon sign={`slot-${b.slot}`} size={54} />
          <h2>{b.name}</h2>
        </header>
        <div className="grade-row">
          {CRAFT_GRADES.map((g) => (
            <button key={g} className={`grade q-${g} ${g === grade ? 'on' : ''}`} style={{ color: RARITY_COLORS[g] }} onClick={() => setGrade(g)}>
              {RARITY_NAMES[g]}
              <small>{level < GRADES[g].hero ? `helt ${GRADES[g].hero}` : profile.smithyLevel < GRADES[g].smithy ? `smie ${GRADES[g].smithy}` : 'kan lages'}</small>
            </button>
          ))}
        </div>
        <p className="small">Be smeden legge mest vekt på:</p>
        <div className="seg wrap">
          <button className={focus === null ? 'on' : ''} onClick={() => setFocus(null)}>
            Litt av alt
          </button>
          {stats.map((k) => (
            <button key={k} className={focus === k ? 'on' : ''} onClick={() => setFocus(k)}>
              {STAT_NAMES[k]}
            </button>
          ))}
        </div>
        <ul className="needs">
          {Object.entries(cost.materials).map(([m, k]) => (
            <li key={m} className={(profile.materials[m] ?? 0) >= k ? 'ok' : 'bad'}>
              <Icon sign={MATERIAL_SIGN[m] ?? '🧺'} size={38} />
              <span>
                {MATERIALS[m]?.name}
                <small>
                  {profile.materials[m] ?? 0} av {k}
                </small>
              </span>
            </li>
          ))}
          <li className={profile.gold >= cost.gold ? 'ok' : 'bad'}>
            <Icon sign="🪙" size={38} />
            <span>
              Gull
              <small>
                {profile.gold} av {cost.gold}
              </small>
            </span>
          </li>
        </ul>
        <button className="btn go-in" disabled={!!why} onClick={() => craft(profile, base, grade, focus).then(setCeremony, (e: unknown) => say(err(e)))}>
          Smi
        </button>
        {why && <p className="dim">{why}</p>}
        <p className="small forge-fx">Ting fra smia er 15 % sterkere enn det du finner, og {Math.round(masterworkChance(profile.smithyLevel) * 100)} % av dem blir mesterverk: ett hakk bedre.</p>
        {wearing.length > 0 && (
          <p className="small">
            På deg nå: {wearing.map((i) => <ItemName key={i.uid} item={i} />)}
          </p>
        )}
      </section>
      {ceremony && <ForgeCeremony item={ceremony} before={null} onClose={() => setCeremony(null)} />}
    </div>
  );
}

function Melting({ profile, say }: { profile: Profile; say: (m: string | null) => void }) {
  const [over, setOver] = useState<Item | null>(null);
  const loose = profile.hero.items.filter((i) => !i.uid.startsWith('w-') && !profile.hero.specs.some((s) => Object.values(s.equipment).includes(i.uid)));
  const list = (m: Record<string, number>) => Object.entries(m).map(([k, n]) => `${n} × ${MATERIALS[k]?.name}`).join(', ');
  const do1 = (it: Item) =>
    melt(profile, it.uid).then(
      (got) => {
        sfx.coin();
        setOver(null);
        say(`${it.name} ble til ${list(got)}.`);
      },
      (e: unknown) => say(err(e)),
    );
  const poor = loose.filter((i) => i.rarity === 'common' || i.rarity === 'uncommon');
  return (
    <Panel
      title="Smelteovnen"
      side={
        poor.length > 1 && (
          <button
            className="btn small"
            onClick={async () => {
              if (!window.confirm(`Smelte alle ${poor.length} vanlige og uvanlige ting du ikke bruker?`)) return;
              const all: Record<string, number> = {};
              for (const i of poor) for (const [k, n] of Object.entries(await melt(profile, i.uid).catch(() => ({})))) all[k] = (all[k] ?? 0) + n;
              sfx.coin();
              say(`Du fikk ${list(all)}.`);
            }}
          >
            Smelt alt det enkle ({poor.length})
          </button>
        )
      }
    >
      <p className="lead">Ting du ikke trenger, blir til materialer du kan smi med. Jo sjeldnere ting, jo bedre materialer. Det du har på deg, vises ikke.</p>
      <div className="bag-grid">
        {loose.map((it) => (
          <ItemBox key={it.uid} item={it} selected={over?.uid === it.uid} onClick={() => setOver(it)} />
        ))}
      </div>
      {loose.length === 0 && <p className="dim">Sekken er tom. Ut og finn noe!</p>}
      {over && (
        <div className="melt-row">
          <span>
            <ItemName item={over} /> blir til <b>{list(meltYield(over))}</b>
          </span>
          <button className="btn" onClick={() => void do1(over)}>
            Smelt
          </button>
        </div>
      )}
    </Panel>
  );
}

function WeaponSmithy({ profile, say }: { profile: Profile; say: (m: string | null) => void }) {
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
    <div className="smithy">
      <Panel className="forge-tree" title={`Smia, nivå ${profile.smithyLevel}`} side={
        cost !== null && (
          <button
            className="btn small"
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
            Bygg ut <Gold n={cost} />
          </button>
        )
      }>
        <button className="npc-row" onClick={() => setLine((line + 1) % SMITH_LINES.length)}>
          <Icon sign="⚒️" size={58} />
          <p className="npc-line">{SMITH_LINES[line]}</p>
        </button>
        <div className="seg wrap">
          {Object.keys(FORGE_TREES).map((id) => (
            <button key={id} className={treeId === id ? 'on' : ''} onClick={() => setTreeId(id)}>
              {FORGE_TREE_NAMES[id]}
            </button>
          ))}
        </div>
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
            <ForgeNode key={n.id} node={n} profile={profile} onFocus={setFocus} focused={(focus ?? tree[0])?.id === n.id} />
          ))}
        </div>
      </Panel>
      <ForgeDetails node={focus ?? tree[0] ?? null} profile={profile} say={say} />
    </div>
  );
}

/** A box in the forge tree: the weapon, and whether you have it, know it or can make it. */
function ForgeNode({ node, profile, onFocus, focused }: { node: WeaponNode; profile: Profile; onFocus: (n: WeaponNode) => void; focused: boolean }) {
  const owned = profile.hero.items.some((i) => i.base === node.id);
  const known = !node.plan || profile.plans.includes(node.id) || owned;
  const sources = profile.hero.items.filter((i) => node.from.includes(i.base));
  const why = forgeProblem(node, sources[0] ?? null, { gold: profile.gold, smithyLevel: profile.smithyLevel, materials: profile.materials, plans: profile.plans, level: heroLevel(profile.hero) });
  const state = owned ? 'owned' : !known ? 'unknown' : !why ? 'ready' : 'locked';
  return (
    <button className={`forge-box ${state} t${node.tier} ${focused ? 'focused' : ''}`} style={{ gridColumn: node.col, gridRow: node.tier }} onClick={() => onFocus(node)}>
      <Icon sign={known ? (node.classId ? `arm-${node.classId}` : 'slot-offhand') : '📜'} size={42} />
      <span>
        <b>{known ? node.name : 'Ukjent'}</b>
        <small>{owned ? 'Du har den' : !known ? 'Trenger tegning' : isStarterNode(node) ? 'Startvåpen' : !why ? 'Kan smies' : `Trinn ${node.tier}`}</small>
      </span>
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
        <h2>Ukjent våpen</h2>
        <p>Du trenger en tegning for å se hva dette er. Kjøpmannen selger noen, Gubben Gnom har dem billigere, og en sjelden gang finner du en i et raid.</p>
        <small className="dim">Smies av {node.from.map((id) => (profile.plans.includes(id) || profile.hero.items.some((i) => i.base === id) || !WEAPON_NODES[id]?.plan ? WEAPON_NODES[id]?.name : '?')).join(' eller ')}</small>
      </section>
    );
  }
  return (
    <section className="panel forge-details">
      <header className="panel-head">
        <Icon sign={node.classId ? `arm-${node.classId}` : 'slot-offhand'} size={54} />
        <h2>{node.name}</h2>
      </header>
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
          <ul className="needs">
            {Object.entries(node.materials).map(([m, k]) => (
              <li key={m} className={(profile.materials[m] ?? 0) >= k ? 'ok' : 'bad'}>
                <Icon sign={MATERIAL_SIGN[m] ?? '🧺'} size={38} />
                <span>
                  {MATERIALS[m]?.name}
                  <small>
                    {profile.materials[m] ?? 0} av {k}
                  </small>
                </span>
              </li>
            ))}
            {node.gold > 0 && (
              <li className={profile.gold >= node.gold ? 'ok' : 'bad'}>
                <Icon sign="🪙" size={38} />
                <span>
                  Gull
                  <small>
                    {profile.gold} av {node.gold}
                  </small>
                </span>
              </li>
            )}
          </ul>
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
            className="btn go-in"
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
          {why && <p className="dim">{why}</p>}
        </>
      )}
      {owned.length > 0 && <p className="ok">Du har {owned.length}.</p>}
      {node.tier >= 3 && (
        <p className="small forge-fx">
          {nodeEffects(node).map((id) => (
            <span key={id}>
              <Icon sign={WEAPON_EFFECTS[id]?.icon ?? '✨'} bare size={22} /> {WEAPON_EFFECTS[id]?.name}{' '}
            </span>
          ))}
          <br />Smidde våpen er 20 % sterkere enn funnede. {Math.round(masterworkChance(profile.smithyLevel) * 100)} % av dem blir mesterverk her.
        </p>
      )}
      {ceremony && <ForgeCeremony item={ceremony.item} before={ceremony.before} onClose={() => setCeremony(null)} />}
    </section>
  );
}

// ------------------------------------------------------------------ shop

function OfferView({ offer, profile, onBuy, bought }: { offer: Offer; profile: Profile; onBuy: () => void; bought?: boolean }) {
  const node = offer.plan ? WEAPON_NODES[offer.plan] : undefined;
  return (
    <li>
      {offer.kind === 'weapon' && offer.item ? <ItemBox item={offer.item} /> : <span className="item-box q-uncommon"><Icon sign={offer.kind === 'plan' ? '📜' : (MATERIAL_SIGN[offer.material?.id ?? ''] ?? '🧺')} size={42} /></span>}
      <div>
        {offer.kind === 'weapon' && offer.item && (
          <>
            <ItemName item={offer.item} />
            <small className="dim">
              {CLASSES[toClassId(offer.item.classId)].name}, nivå {offer.item.level}
            </small>
          </>
        )}
        {node && (
          <>
            <b>Tegning: {node.name}</b>
            <small className="dim">
              {node.classId ? CLASSES[node.classId].name : 'Skjold'}, trinn {node.tier}
              {offer.plan && profile.plans.includes(offer.plan) ? ' · du har den allerede' : ''}
            </small>
          </>
        )}
        {offer.kind === 'material' && offer.material && (
          <>
            <b>{MATERIALS[offer.material.id]?.name}</b>
            <small className="dim">{offer.material.count} stykker</small>
          </>
        )}
      </div>
      {bought ? (
        <span className="ok">Kjøpt</span>
      ) : (
        <button className="btn small" disabled={profile.gold < offer.price} onClick={onBuy}>
          <Gold n={offer.price} />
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
      <Panel title="Kjøpmannen">
        <div className="npc-row">
          <Icon sign="🎒" size={58} />
          <p className="npc-line">«Sjeldne varer til sjeldne priser! Nye varer hver morgen. Ingen pruting. Jeg har ikke tid, jeg teller penger.»</p>
        </div>
        <ul className="offers">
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
      </Panel>
      <Panel title="Selg">
        <p className="dim">Trykk på en ting for å selge den. Det du har på deg, vises ikke her.</p>
        <div className="bag-grid">
          {sellable.map((it: Item) => (
            <ItemBox
              key={it.uid}
              item={it}
              onClick={() => {
                if (!window.confirm(`Selge ${it.name} for ${sellValue(it)} gull?`)) return;
                sell(profile, it.uid).then(
                  (v) => {
                    sfx.coin();
                    say(`Solgt for ${v} gull.`);
                  },
                  (e: unknown) => say(err(e)),
                );
              }}
            >
              <span className="price">{sellValue(it)}</span>
            </ItemBox>
          ))}
          {Array.from({ length: Math.max(0, 24 - sellable.length) }, (_, i) => (
            <span key={i} className="item-box hole" />
          ))}
        </div>
      </Panel>
    </div>
  );
}

function MaterialsTab({ profile }: { profile: Profile }) {
  return (
    <div className="home-grid">
      <Panel title="Materialer">
        <ul className="needs grid">
          {Object.values(MATERIALS).map((m) => (
            <li key={m.id} className={(profile.materials[m.id] ?? 0) > 0 ? '' : 'none'}>
              <Icon sign={MATERIAL_SIGN[m.id] ?? '🧺'} size={46} />
              <span>
                <b style={{ color: RARITY_COLORS[m.rarity] }}>
                  {m.name} × {profile.materials[m.id] ?? 0}
                </b>
                <small>{m.description}</small>
              </span>
            </li>
          ))}
        </ul>
      </Panel>
      <Panel title="Tegninger">
        {profile.plans.length === 0 ? (
          <p className="lead">Ingen ennå. Kjøpmannen og Gubben Gnom selger dem, og en sjelden gang ligger det en i et skattkammer.</p>
        ) : (
          <ul className="needs">
            {profile.plans.map((id) => (
              <li key={id}>
                <Icon sign="📜" size={38} />
                <span>
                  {WEAPON_NODES[id]?.name}
                  <small>Trinn {WEAPON_NODES[id]?.tier}</small>
                </span>
              </li>
            ))}
          </ul>
        )}
      </Panel>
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
      <div className="npc-row">
        <Icon sign="🎒" size={50} />
        <p className="npc-line">
          <b>Gubben Gnom:</b> «Psst! Fine varer, lave priser, ingen spørsmål.»
        </p>
      </div>
      <ul className="offers">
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
      {message && <p className="bad">{message}</p>}
    </div>
  );
}
