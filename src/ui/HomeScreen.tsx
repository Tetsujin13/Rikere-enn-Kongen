// Home: one shell with a fixed menu (left on wide screens, bottom bar on
// tablets and phones). Each menu item has its own page: Raid, Slottet,
// Helten, Byen, Oppdrag, Venner, Rangering.

import { useEffect, useState, useSyncExternalStore, type ReactNode } from 'react';
import { castleBuildPoints, heartLimits, validationState } from '../core/building';
import { heroLevel, specTalents } from '../core/hero/hero';
import { pointsAvailable, pointsSpent } from '../core/hero/talents';
import { demoCastleWithBoss } from '../core/castles/demo';
import { HALL_CASTLE } from '../core/castles/monasteryHall';
import { practiceLoadout } from '../core/practice';
import { mineAmount, mineCapacity } from '../core/economy';
import { CLASSES, MONSTERS } from '../core/content';
import { BOSS_IDS, CLASS_IDS, type BossId, type Castle, type ClassId } from '../core/types';
import { formatClock } from '../game/hud';
import { store, type Profile } from '../meta/store';
import { sfx } from '../game/sound';
import { graphics } from '../game/post';
import { cachedDailyAi, dailyAiCastles, personalityOf, type DailyAi } from '../meta/aiCastles';
import { online, type FriendTarget } from '../net/online';
import { isShielded } from '../meta/wallet';
import { currentQuests, questProgress } from '../meta/quests';
import { GettingStarted, HubertBubble, LeaderboardPanel, TreasuryPanel } from './HomePanels';
import { HeroScreen } from './HeroScreen';
import { TownScreen } from './TownScreen';
import { QuestScreen } from './QuestScreen';
import { OnlineScreen } from './OnlineScreen';
import type { RaidPlan } from './App';
import { GroupPanel } from './GroupPanel';
import { DungeonPanel } from './DungeonPanel';

export type HomeTab = 'raid' | 'castle' | 'hero' | 'town' | 'quests' | 'friends' | 'ranking';

const TABS: { id: HomeTab; icon: string; name: string }[] = [
  { id: 'raid', icon: '⚔️', name: 'Raid' },
  { id: 'castle', icon: '🏰', name: 'Slottet' },
  { id: 'hero', icon: '🧙', name: 'Helten' },
  { id: 'town', icon: '⚒️', name: 'Byen' },
  { id: 'quests', icon: '📜', name: 'Oppdrag' },
  { id: 'friends', icon: '👥', name: 'Venner' },
  { id: 'ranking', icon: '🏆', name: 'Rangering' },
];

interface Target {
  key: string;
  castle: Castle;
  owner: string;
  note: string;
  tag?: string;
  online?: RaidPlan['online'];
}

function Stars({ n }: { n: number }) {
  return (
    <span className="mini-stars">
      {[1, 2, 3].map((i) => (
        <span key={i} className={n >= i ? 'on' : 'off'}>
          ★
        </span>
      ))}
    </span>
  );
}

/** Small numbers or "!" on the menu so you see where something waits. */
function useBadges(profile: Profile): Partial<Record<HomeTab, string>> {
  const now = Date.now();
  const h = profile.hero;
  const spec = h.specs[h.activeSpec] ?? h.specs[0]!;
  const freeTalents = pointsAvailable(heroLevel(h)) - pointsSpent(specTalents(h, spec));
  const readyQuests = currentQuests(profile).filter((q) => questProgress(profile, q.key) >= q.def.target && !profile.quests.claimed.includes(q.key)).length;
  const castleNeeds = validationState(profile.castle).kind === 'needs-validation';
  const mineFull = mineAmount(profile.mineCollectedAt, now, profile.castle.heartLevel) >= mineCapacity(profile.castle.heartLevel);
  return {
    ...(freeTalents > 0 ? { hero: String(freeTalents) } : {}),
    ...(readyQuests > 0 ? { quests: String(readyQuests) } : {}),
    ...(castleNeeds || mineFull ? { castle: '!' } : {}),
  };
}

export function HomeScreen({
  profile,
  tab,
  onTab,
  onEdit,
  onRaid,
  onProfiles,
}: {
  profile: Profile;
  tab: HomeTab;
  onTab: (t: HomeTab) => void;
  onEdit: () => void;
  onRaid: (p: RaidPlan) => void;
  onProfiles: () => void;
}) {
  const net = useSyncExternalStore(
    (l) => online.subscribe(l),
    () => online.status,
  );
  const [muted, setMuted] = useState(sfx.muted);
  const [quality, setQuality] = useState(graphics.quality);
  const badges = useBadges(profile);
  const goHome = () => onTab('raid');

  let page: ReactNode;
  switch (tab) {
    case 'raid':
      page = <RaidPage profile={profile} onRaid={onRaid} onTab={onTab} />;
      break;
    case 'castle':
      page = <CastlePage profile={profile} onEdit={onEdit} />;
      break;
    case 'hero':
      page = <HeroScreen profile={profile} onClose={goHome} />;
      break;
    case 'town':
      page = <TownScreen profile={profile} onClose={goHome} />;
      break;
    case 'quests':
      page = <QuestScreen profile={profile} onClose={goHome} />;
      break;
    case 'friends':
      page = <OnlineScreen profile={profile} onClose={goHome} />;
      break;
    case 'ranking':
      page = (
        <div className="page-narrow">
          <LeaderboardPanel profile={profile} />
        </div>
      );
      break;
  }

  return (
    <div className="shell">
      <header className="shell-top">
        <h1 className="shell-logo">Rikere enn Kongen</h1>
        <div className="shell-res">
          <span title="Gull">💰 {profile.gold}</span>
          <span title="Kroner">👑 {profile.crowns}</span>
        </div>
        <div className="shell-tools">
          <button
            className="icon-btn"
            title={muted ? 'Lyd av' : 'Lyd på'}
            onClick={() => {
              sfx.setMuted(!muted);
              setMuted(!muted);
            }}
          >
            {muted ? '🔇' : '🔊'}
          </button>
          <button
            className="chip"
            title="Høy: glød, fargetoner og støv i lyset. Lav: raskere på eldre nettbrett."
            onClick={() => {
              const q = quality === 'high' ? 'low' : 'high';
              graphics.setQuality(q);
              setQuality(q);
            }}
          >
            ✨ {quality === 'high' ? 'Høy' : 'Lav'}
          </button>
          <button className="chip" onClick={onProfiles} title="Bytt spiller">
            {profile.name} ⇄
          </button>
        </div>
      </header>

      <nav className="shell-nav">
        {TABS.map((t) => (
          <button key={t.id} className={tab === t.id ? 'on' : ''} onClick={() => onTab(t.id)}>
            <span className="nav-icon">{t.icon}</span>
            <span className="nav-name">{t.name}</span>
            {badges[t.id] && <span className="nav-badge">{badges[t.id]}</span>}
            {t.id === 'friends' && net.kind === 'on' && <span className="nav-dot" title="Tilkoblet" />}
          </button>
        ))}
      </nav>

      <main className={`shell-main tab-${tab}`}>{page}</main>
    </div>
  );
}

// ------------------------------------------------------------ Raid

function RaidPage({ profile, onRaid, onTab }: { profile: Profile; onRaid: (p: RaidPlan) => void; onTab: (t: HomeTab) => void }) {
  const net = useSyncExternalStore(
    (l) => online.subscribe(l),
    () => online.status,
  );
  const save = useSyncExternalStore(
    (l) => store.subscribe(l),
    () => store.snapshot,
  );
  const [friendTargets, setFriendTargets] = useState<FriendTarget[] | null>(null);
  useEffect(() => {
    if (net.kind !== 'on') {
      setFriendTargets(null);
      return;
    }
    let live = true;
    online
      .ensurePlayer(profile)
      .then(() => online.targets(profile))
      .then(
        (t) => live && setFriendTargets(t),
        () => live && setFriendTargets(null),
      );
    return () => {
      live = false;
    };
    // Reload when the player or connection changes.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [net.kind, profile.id]);

  const [hallClass, setHallClass] = useState<ClassId>('mage');
  const [demoBoss, setDemoBoss] = useState<BossId>('troll_chieftain');
  const aiLevel = Math.max(1, Math.min(10, profile.castle.heartLevel));
  const [ai, setAi] = useState<DailyAi[] | null>(() => cachedDailyAi(aiLevel));
  const [aiError, setAiError] = useState(false);
  useEffect(() => {
    let live = true;
    dailyAiCastles(aiLevel).then(
      (list) => live && setAi(list),
      () => live && setAiError(true),
    );
    return () => {
      live = false;
    };
  }, [aiLevel]);

  const people: Target[] = [];
  if (friendTargets) {
    for (const f of friendTargets) {
      if (validationState(f.castle).kind === 'needs-validation') continue;
      people.push({
        key: `castle:${f.playerId}`,
        castle: f.castle,
        owner: f.name,
        note: `Mål ${formatClock(f.castle.validation?.targetTimeMs ?? 60_000)}`,
        tag: f.family ? 'Familie' : 'Venn',
        online: { ownerId: f.playerId },
      });
    }
  } else {
    for (const p of save.profiles) {
      if (p.id === profile.id) continue;
      if (validationState(p.castle).kind === 'needs-validation') continue;
      if (isShielded(p)) continue;
      people.push({ key: `castle:${p.castle.id}`, castle: p.castle, owner: p.name, note: `Mål ${formatClock(p.castle.validation?.targetTimeMs ?? 60_000)} · ${p.gold} gull`, tag: 'Familie' });
    }
  }
  const aiTargets: Target[] = (ai ?? []).map((a) => ({
    key: a.key,
    castle: a.castle,
    owner: a.owner,
    note: `${personalityOf(a).title} · mål ${formatClock(a.castle.validation?.targetTimeMs ?? 60_000)}`,
    tag: personalityOf(a).tagline,
    online: { aiKey: a.key },
  }));
  const record = (key: string) => profile.records?.[key];
  const go = (t: Target) => onRaid({ mode: 'raid', castle: t.castle, title: `${t.castle.name} (${t.owner})`, returnTo: 'home', recordKey: t.key, ...(t.online ? { online: t.online } : {}) });

  const card = (t: Target, i: number) => {
    const rec = record(t.key);
    return (
      <div className="raid-card" key={t.key}>
        <div className="raid-card-head">
          <b>{t.castle.name}</b>
          {rec ? <Stars n={rec.stars} /> : <span className="dim small">ikke prøvd</span>}
        </div>
        <small>
          {t.owner} · {t.note}
        </small>
        {t.tag && <small className="tag">{t.tag}</small>}
        <button className="go" onClick={() => go(t)} data-ai-index={i}>
          Raid
        </button>
      </div>
    );
  };

  return (
    <div className="page">
      <HubertBubble profile={profile} onQuests={() => onTab('quests')} />
      <GettingStarted profile={profile} />
      <GroupPanel profile={profile} />

      <section className="page-section">
        <h2>Dagens AI-slott</h2>
        <p className="dim small">Byttes ut ved midnatt. Monstrene følger nivået ditt – det siste er det tøffeste.</p>
        <div className="raid-cards">
          {aiTargets.map(card)}
          {!ai && !aiError && <p className="dim small">Dagens AI-slott bygges …</p>}
          {aiError && <p className="dim small">AI-slottene kunne ikke bygges i dag.</p>}
        </div>
      </section>

      <DungeonPanel profile={profile} onRaid={onRaid} />

      <section className="page-section">
        <h2>Familie og venner</h2>
        {people.length > 0 ? (
          <div className="raid-cards">{people.map(card)}</div>
        ) : (
          <p className="dim small">
            {net.kind === 'on' ? 'Ingen validerte slott ennå. Legg til venner under «Venner».' : 'Flere spillere på samme enhet? Legg dem til med navneknappen øverst. Venner på andre enheter finner du under «Venner».'}
          </p>
        )}
      </section>

      <section className="page-section">
        <h2>Øving</h2>
        <div className="raid-cards">
          <div className="raid-card wide">
            <div className="raid-card-head">
              <b>Klostersalen</b>
              {record(`hall:${hallClass}`) && <Stars n={record(`hall:${hallClass}`)!.stars} />}
            </div>
            <small>Ny! Sal på 45 × 75 m med ny bevegelse og kamp. Du får en ferdig helt på nivå 30. Trekk én gruppe om gangen, brems dem og hold avstand. Velg klasse:</small>
            <div className="boss-pick">
              {CLASS_IDS.map((id) => (
                <button key={id} className={hallClass === id ? 'selected' : ''} onClick={() => setHallClass(id)}>
                  {CLASSES[id].name}
                </button>
              ))}
            </div>
            <button
              className="go"
              onClick={() => onRaid({ mode: 'raid', castle: HALL_CASTLE, title: `Klostersalen · ${CLASSES[hallClass].name}`, returnTo: 'home', recordKey: `hall:${hallClass}`, loadouts: [practiceLoadout(hallClass)], timeLimitSeconds: 600 })}
            >
              Gå inn
            </button>
          </div>
          <div className="raid-card wide">
            <div className="raid-card-head">
              <b>Prøveborgen</b>
              {record(`demo:${demoBoss}`) && <Stars n={record(`demo:${demoBoss}`)!.stars} />}
            </div>
            <small>Alle monstre og feller. Velg sluttboss:</small>
            <div className="boss-pick">
              {BOSS_IDS.map((id) => (
                <button key={id} className={demoBoss === id ? 'selected' : ''} onClick={() => setDemoBoss(id)}>
                  {MONSTERS[id].name}
                </button>
              ))}
            </div>
            <button
              className="go"
              onClick={() => {
                const c = demoCastleWithBoss(demoBoss);
                onRaid({ mode: 'raid', castle: c, title: `${c.name} · ${MONSTERS[demoBoss].name}`, returnTo: 'home', recordKey: `demo:${demoBoss}` });
              }}
            >
              Raid
            </button>
          </div>
        </div>
      </section>
      <p className="keys">PC: W/S gå · A/D snu · Q/E sidesteg · høyre mus styr · begge museknapper løp · Tab/klikk mål · 1–4 og ⇧1–4 evner · V dash · R drikk · Nettbrett: spak til venstre, dra for å snu kameraet</p>
    </div>
  );
}

// ------------------------------------------------------------ Castle

function Meter({ label, used, max, note }: { label: string; used: number; max: number; note?: string }) {
  return (
    <div className="meter">
      <div className="meter-row">
        <span>{label}</span>
        <b className={used > max ? 'bad' : ''}>
          {used}/{max}
        </b>
      </div>
      <div className="meter-bar">
        <div className="meter-fill" style={{ width: `${Math.min(100, (used / Math.max(1, max)) * 100)}%` }} />
      </div>
      {note && <small className="dim">{note}</small>}
    </div>
  );
}

function CastlePage({ profile, onEdit }: { profile: Profile; onEdit: () => void }) {
  const castle = profile.castle;
  const state = validationState(castle);
  const limits = heartLimits(castle.heartLevel, heroLevel(profile.hero));
  return (
    <div className="page page-two">
      <section className="panel castle-card">
        <h2>{castle.name}</h2>
        <p className={`status ${state.kind}`}>
          {state.kind === 'live' && `Live · eierens tid ${formatClock(castle.validation?.targetTimeMs ?? 0)}`}
          {state.kind === 'adjusted' && 'Live · justert etter validering'}
          {state.kind === 'needs-validation' && state.reason}
        </p>
        <Meter label="Rom" used={castle.rooms.length} max={limits.maxRooms} />
        <Meter label="Byggepoeng" used={castleBuildPoints(castle)} max={limits.buildPoints} note={`${limits.heartPoints} fra hjertet + ${limits.heroPoints} fra helten (1 per nivå)`} />
        <button className="primary" onClick={onEdit}>
          🔨 Bygg slottet
        </button>
        {state.kind === 'needs-validation' && <p className="dim small">Andre kan raide slottet når du selv har klart det («Valider» i byggeren).</p>}
      </section>
      <TreasuryPanel profile={profile} />
    </div>
  );
}
