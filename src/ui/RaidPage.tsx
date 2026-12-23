// Where to today? The nine places, what the family has built, and who comes along.

import { useState } from 'react';
import { CLASSES } from '../core/content';
import { AFFIX_INFO, DIFFICULTIES, DIFFICULTY, DUNGEONS, dungeonCastle, dungeonKey, dungeonMonsterLevel, previousDifficulty, weekKey, weeklyAffixes, type Difficulty, type Dungeon } from '../core/dungeons';
import { heroLevel } from '../core/hero/hero';
import { RARITY_COLORS, RARITY_NAMES } from '../core/hero/items';
import { TILESETS } from '../core/dungeon/tilesets';
import { mobDef } from '../core/mobs';
import { CLASS_IDS, type ClassId } from '../core/types';
import { formatClock } from '../game/hud';
import { portrait } from '../game/portraits';
import { sfx } from '../game/sound';
import { dungeonPlan, familyDungeons, familyPlan, type FamilyDungeon } from '../meta/dungeons';
import { group } from '../meta/group';
import type { Profile } from '../meta/store';
import type { RaidPlan } from './App';
import { GroupPanel } from './GroupPanel';
import { HubertBubble } from './HomePanels';
import type { HomeTab } from './HomeScreen';
import { Icon } from './icon';
import { Panel, Stars, Tabs } from './parts';
import { bossOf, placePicture } from './places';

type View = 'nine' | 'family' | 'group';
let lastPlace = 'taakeskogen';
let lastTier: Difficulty | null = null;

export function RaidPage({ profile, onRaid, onTab }: { profile: Profile; onRaid: (p: RaidPlan) => void; onTab: (t: HomeTab) => void }) {
  const [view, setView] = useState<View>('nine');
  const [placeId, setPlaceId] = useState(lastPlace);
  const family = familyDungeons(profile);
  const [famKey, setFamKey] = useState<string | null>(null);
  const place = DUNGEONS.find((d) => d.id === placeId) ?? DUNGEONS[0]!;
  const fam = family.find((f) => f.key === famKey) ?? family[0];
  const best = (id: string) => Math.max(0, ...DIFFICULTIES.map((d) => profile.records?.[dungeonKey(id, d)]?.stars ?? 0));
  const top = (id: string) => [...DIFFICULTIES].reverse().find((d) => (profile.records?.[dungeonKey(id, d)]?.stars ?? 0) > 0);
  const others = group.companionsOf(profile.id).length;

  return (
    <div className="raid-page">
      <Panel className="raid-list">
        <Tabs value={view} onChange={setView} list={[['nine', 'Stedene', 'raid'], ['family', 'Familien', 'venner'], ['group', others ? `Gruppe (${others + 1})` : 'Gruppe', '🤝']]} />
        {view === 'nine' && (
          <div className="place-grid">
            {DUNGEONS.map((d) => {
              const t = top(d.id);
              return (
                <button
                  key={d.id}
                  className={`place ${d.id === place.id ? 'on' : ''}`}
                  style={{ backgroundImage: `url(${placePicture(d.plan.tileset)})` }}
                  onClick={() => {
                    sfx.click();
                    lastPlace = d.id;
                    setPlaceId(d.id);
                  }}
                >
                  <b>{d.name}</b>
                  {t ? <Stars n={best(d.id)} size={17} /> : <small>Ny</small>}
                  {t && t !== 'normal' && <em style={{ color: DIFFICULTY[t].color }}>{DIFFICULTY[t].name}</em>}
                </button>
              );
            })}
          </div>
        )}
        {view === 'family' && (
          <div className="place-grid two">
            {family.map((f) => (
              <button key={f.key} className={`place ${f.key === fam?.key ? 'on' : ''}`} style={{ backgroundImage: `url(${placePicture(f.dungeon.tileset)})` }} onClick={() => setFamKey(f.key)}>
                <b>{f.dungeon.name}</b>
                <small>av {f.owner.name}</small>
              </button>
            ))}
            {family.length === 0 && (
              <div className="empty-word">
                <Icon sign="bygg" size={64} />
                <p>Ingen i familien har åpnet en dungeon ennå.</p>
                <p className="dim">En dungeon åpner for de andre når den som bygde den, har klart den selv.</p>
                <button className="btn" onClick={() => onTab('build')}>
                  Bygg en selv
                </button>
              </div>
            )}
          </div>
        )}
        {view === 'group' && <GroupPanel profile={profile} />}
      </Panel>

      <div className="hero-gap">
        <HubertBubble profile={profile} onQuests={() => onTab('quests')} />
      </div>

      {view === 'family' ? fam ? <FamilyDetail f={fam} profile={profile} onRaid={onRaid} /> : <span /> : <PlaceDetail place={place} profile={profile} onRaid={onRaid} />}
    </div>
  );
}

function Poster({ picture, face, boss, name, where }: { picture: string; face: string; boss: string; name: string; where: string }) {
  return (
    <header className="poster" style={{ backgroundImage: `url(${picture})` }}>
      <div className="poster-boss">
        <img src={face} alt="" />
        <i className="me-ring" />
      </div>
      <h2>{name}</h2>
      <p>
        {where} · {boss}
      </p>
    </header>
  );
}

function PlaceDetail({ place, profile, onRaid }: { place: Dungeon; profile: Profile; onRaid: (p: RaidPlan) => void }) {
  const level = heroLevel(profile.hero);
  const stars = (d: Difficulty) => profile.records?.[dungeonKey(place.id, d)]?.stars ?? 0;
  const open = (d: Difficulty) => {
    const prev = previousDifficulty(d);
    return !prev || stars(prev) > 0;
  };
  const [tier, setTier] = useState<Difficulty | null>(lastTier);
  const pick: Difficulty = tier && open(tier) ? tier : 'normal';
  const def = DIFFICULTY[pick];
  const [lent, setLent] = useState<ClassId | null>(null);
  const [choosing, setChoosing] = useState(false);
  const set = place.plan.tileset, boss = bossOf(set);
  const rec = profile.records?.[dungeonKey(place.id, pick)];
  const affixes = weeklyAffixes(weekKey());

  const go = () => {
    if (lent) {
      onRaid(dungeonPlan(place.plan, lent));
      return;
    }
    onRaid({
      mode: 'raid',
      castle: { ...dungeonCastle(place, pick), monsterLevel: dungeonMonsterLevel(place, pick, level), difficulty: pick, ...(pick === 'mythic' ? { affixes } : {}) },
      title: place.name,
      hint: def.name,
      returnTo: 'home',
      recordKey: dungeonKey(place.id, pick),
      online: { dungeon: { id: place.id, difficulty: pick } },
    });
  };

  return (
    <Panel className="raid-detail">
      <Poster picture={placePicture(set)} face={portrait('mob', boss)} boss={mobDef(boss).name} name={place.name} where={TILESETS[set].name === place.name ? `${place.plan.mobs.length} fiender` : TILESETS[set].name} />
      <p className="blurb">{place.blurb}</p>
      {!lent && (
        <>
          <div className="tiers">
            {DIFFICULTIES.map((d) => (
              <button
                key={d}
                className={`tier ${pick === d ? 'on' : ''}`}
                style={{ ['--c' as string]: DIFFICULTY[d].color }}
                disabled={!open(d)}
                title={open(d) ? DIFFICULTY[d].name : `Klar ${DIFFICULTY[previousDifficulty(d) ?? 'normal'].name} først`}
                onClick={() => {
                  lastTier = d;
                  setTier(d);
                }}
              >
                <b>{DIFFICULTY[d].name}</b>
                {open(d) ? <Stars n={stars(d)} size={15} /> : <Icon sign="🔒" bare size={18} />}
              </button>
            ))}
          </div>
          <ul className="facts">
            <li>
              <Icon sign="mob" size={34} />
              <span>
                Fiender på nivå {dungeonMonsterLevel(place, pick, level)}
                {pick === 'heroic' || pick === 'mythic' ? <small>Ta med gruppe eller godt utstyr</small> : <small>Følger nivået ditt</small>}
              </span>
            </li>
            <li>
              <Icon sign="lager" size={34} />
              <span>
                {pick === 'normal' ? 'Gull og utstyr på nivået ditt' : <>Minst <b style={{ color: RARITY_COLORS[def.minRarity] }}>{RARITY_NAMES[def.minRarity].toLowerCase()}</b> utstyr, {def.extraDrops} ekstra</>}
                <small>{pick === 'normal' ? 'Vanskeligere grader gir bedre ting' : `${String(def.gold).replace('.', ',')} ganger så mye gull · tingene er ${def.itemLevelBonus} nivå bedre`}</small>
              </span>
            </li>
            <li>
              <Icon sign="⏱️" size={34} />
              <span>
                Skatten låses etter {pick === 'mythic' ? 10 : 15} min
                <small>{rec?.bestTimeMs ? `Din beste tid: ${formatClock(rec.bestTimeMs)}` : 'Tre stjerner: under 4:30 og ingen dødsfall'}</small>
              </span>
            </li>
            {pick === 'mythic' && affixes.map((a) => (
              <li key={a}>
                <Icon sign={AFFIX_INFO[a].icon} tile="shadow" size={34} />
                <span>
                  {AFFIX_INFO[a].name}
                  <small>{AFFIX_INFO[a].text}</small>
                </span>
              </li>
            ))}
          </ul>
        </>
      )}
      {lent && <p className="lent">Du låner en {CLASSES[lent].name.toLowerCase()} på nivå 30. Øving gir ikke gull eller utstyr.</p>}
      {choosing && (
        <div className="class-row">
          {CLASS_IDS.map((c) => (
            <button key={c} className={lent === c ? 'on' : ''} title={CLASSES[c].name} onClick={() => setLent(lent === c ? null : c)}>
              <img src={portrait('hero', c)} alt={CLASSES[c].name} />
            </button>
          ))}
        </div>
      )}
      <div className="detail-foot">
        <button className="btn go-in" onClick={go}>
          Gå inn
        </button>
        <button
          className="btn dim"
          onClick={() => {
            setChoosing(!choosing);
            setLent(null);
          }}
        >
          {choosing ? 'Bruk min egen helt' : 'Prøv en annen klasse'}
        </button>
      </div>
    </Panel>
  );
}

function FamilyDetail({ f, profile, onRaid }: { f: FamilyDungeon; profile: Profile; onRaid: (p: RaidPlan) => void }) {
  const d = f.dungeon, set = d.tileset, chief = d.mobs.find((m) => mobDef(m.mob).boss)?.mob ?? bossOf(set);
  const rec = profile.records?.[f.key];
  return (
    <Panel className="raid-detail">
      <Poster picture={placePicture(set)} face={portrait('mob', chief)} boss={mobDef(chief).name} name={d.name} where={`Bygd av ${f.owner.name}`} />
      <ul className="facts">
        <li>
          <Icon sign="mob" size={34} />
          <span>
            {d.mobs.length} fiender på nivå {heroLevel(f.owner.hero)}
            <small>Følger nivået til {f.owner.name}</small>
          </span>
        </li>
        <li>
          <Icon sign="💰" size={34} />
          <span>
            {f.owner.name} har {f.owner.gold} gull
            <small>Klarer du det, tar du en del av det. 30 % er alltid trygt.</small>
          </span>
        </li>
        <li>
          <Icon sign="⏱️" size={34} />
          <span>
            Tid å slå: {formatClock(f.timeMs)}
            <small>Skatten låses etter {Math.round(d.timeLimit / 60)} min</small>
          </span>
        </li>
      </ul>
      {rec && <Stars n={rec.stars} size={26} />}
      <div className="detail-foot">
        <button className="btn go-in" onClick={() => onRaid(familyPlan(f))}>
          Raid {f.owner.name}
        </button>
      </div>
    </Panel>
  );
}
