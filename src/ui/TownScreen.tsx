// The town: Smia (forge weapons along each class's synthesis tree), the
// shopkeeper (rare, very expensive stock; buys your loot) and your materials.
// MerchantPanel is the wandering merchant's stand on the result card.

import { useState } from 'react';
import { CLASSES } from '../core/content';
import { RARITY_COLORS, RARITY_NAMES, type Item } from '../core/hero/items';
import { formatMod, type StatKey } from '../core/hero/stats';
import {
  classTree,
  forgeProblem,
  MATERIALS,
  sellValue,
  smithyUpgradeCost,
  TIER_SMITHY,
  WEAPON_NODES,
  type Offer,
  type WeaponNode,
} from '../core/hero/weapons';
import { CLASS_IDS, toClassId, type ClassId } from '../core/types';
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
  const [cls, setCls] = useState<ClassId>(profile.classId);
  const [line, setLine] = useState(0);
  const cost = smithyUpgradeCost(profile.smithyLevel);
  const tree = classTree(cls);
  return (
    <div>
      <section className="panel trainer narrow">
        <div className="npc">🧑‍🏭</div>
        <div>
          <p className="npc-line" onClick={() => setLine((line + 1) % SMITH_LINES.length)}>
            {SMITH_LINES[line]}
          </p>
          <p className="dim small">
            Smi et våpen om til det neste i treet. Det gamle våpenet går med (startvåpen beholder du). Tegninger trengs fra trinn 3.{' '}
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
        {CLASS_IDS.map((c) => (
          <button key={c} className={cls === c ? 'selected' : ''} onClick={() => setCls(c)}>
            {CLASSES[c].name}
          </button>
        ))}
      </div>
      <div className="forge-tree">
        {[1, 2, 3, 4, 5].map((tier) => (
          <div className="forge-tier" key={tier}>
            <div className="tier-label">
              Trinn {tier}
              {tier >= 2 && <small> · smie {TIER_SMITHY[tier]}</small>}
            </div>
            {tree
              .filter((n) => n.tier === tier)
              .map((n) => (
                <ForgeNode key={n.id} node={n} profile={profile} say={say} />
              ))}
          </div>
        ))}
      </div>
    </div>
  );
}

function ForgeNode({ node, profile, say }: { node: WeaponNode; profile: Profile; say: (m: string | null) => void }) {
  const owned = profile.hero.items.filter((i) => i.base === node.id);
  const known = !node.plan || profile.plans.includes(node.id) || owned.length > 0;
  const sources = profile.hero.items.filter((i) => node.from.includes(i.base));
  const [from, setFrom] = useState<string>(sources[0]?.uid ?? '');
  const source = sources.find((s) => s.uid === from) ?? sources[0] ?? null;
  const why = node.tier > 1 ? forgeProblem(node, source, { gold: profile.gold, smithyLevel: profile.smithyLevel, materials: profile.materials, plans: profile.plans }) : null;

  if (!known) {
    return (
      <div className="forge-node unknown" title="Du trenger en tegning for å se hva dette er.">
        <b>?</b>
        <small>Ukjent – trenger tegning</small>
        <small className="dim">fra {node.from.map((id) => (profile.plans.includes(id) || profile.hero.items.some((i) => i.base === id) || !WEAPON_NODES[id]?.plan ? WEAPON_NODES[id]?.name : '?')).join(' / ')}</small>
      </div>
    );
  }
  return (
    <div className={`forge-node ${owned.length > 0 ? 'owned' : ''}`}>
      <b>{node.name}</b>
      <small className="desc">{node.description}</small>
      {node.tier > 1 && (
        <>
          <small>
            {Object.entries(node.materials)
              .map(([m, k]) => `${k} × ${MATERIALS[m]?.name} (${profile.materials[m] ?? 0})`)
              .join(' · ')}
            {node.gold > 0 && ` · ${node.gold} 💰`}
          </small>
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
            className="go small"
            disabled={!!why}
            title={why ?? ''}
            onClick={() => {
              if (!source) return;
              if (!source.uid.startsWith('w-') && !window.confirm(`Smi ${source.name} om til ${node.name}? Det gamle våpenet går med.`)) return;
              forge(profile, node.id, source.uid).then(
                (item) => {
                  sfx.fanfare();
                  say(`Smeden ga deg ${item.name}! Ta det på under Helten → Utstyr.`);
                },
                (e: unknown) => say(err(e)),
              );
            }}
          >
            Smi
          </button>
          {why && <small className="dim">{why}</small>}
        </>
      )}
      {owned.length > 0 && <small className="ok">Du har {owned.length}</small>}
    </div>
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
              {CLASSES[WEAPON_NODES[offer.plan]!.classId].name}, trinn {WEAPON_NODES[offer.plan]?.tier}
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
