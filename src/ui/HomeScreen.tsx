// Home: your hero in camp, with the pages round them. A bar at the bottom
// takes you between them, like the one you fight with.

import { useEffect, useState, useSyncExternalStore, type ReactNode } from 'react';
import { heroLevel, specTalents } from '../core/hero/hero';
import { pointsAvailable, pointsSpent } from '../core/hero/talents';
import type { Dungeon } from '../core/dungeon/dungeon';
import { mineAmount, mineCapacity } from '../core/economy';
import type { Profile } from '../meta/store';
import { sfx } from '../game/sound';
import { graphics } from '../game/post';
import { online } from '../net/online';
import { currentQuests, questProgress } from '../meta/quests';
import { facesChanged, facesTurn, ownFace } from '../game/portraits';
import { HeroScreen } from './HeroScreen';
import { TownScreen } from './TownScreen';
import { QuestScreen } from './QuestScreen';
import { OnlineScreen } from './OnlineScreen';
import { RaidPage } from './RaidPage';
import { WorkshopPage } from './WorkshopPage';
import type { RaidPlan } from './App';
import { Icon } from './icon';
import { Crowns, Gold } from './parts';

export type HomeTab = 'castle' | 'raid' | 'hero' | 'town' | 'build' | 'quests' | 'friends';

const TABS: { id: HomeTab; icon: string; name: string }[] = [
  { id: 'castle', icon: '🏰', name: 'Borgen' },
  { id: 'raid', icon: 'raid', name: 'Raid' },
  { id: 'hero', icon: 'helt', name: 'Helten' },
  { id: 'town', icon: 'by', name: 'Byen' },
  { id: 'build', icon: '🔨', name: 'Bygg' },
  { id: 'quests', icon: 'oppdrag', name: 'Oppdrag' },
  { id: 'friends', icon: 'venner', name: 'Venner' },
];

/** Small numbers or "!" on the bar so you see where something waits. */
function useBadges(profile: Profile): Partial<Record<HomeTab, string>> {
  const h = profile.hero;
  const spec = h.specs[h.activeSpec] ?? h.specs[0]!;
  const freeTalents = pointsAvailable(heroLevel(h)) - pointsSpent(specTalents(h, spec));
  const readyQuests = currentQuests(profile).filter((q) => questProgress(profile, q.key) >= q.def.target && !profile.quests.claimed.includes(q.key)).length;
  const mineFull = mineAmount(profile.mineCollectedAt, Date.now(), profile.castle.heartLevel) >= mineCapacity(profile.castle.heartLevel);
  return {
    ...(freeTalents > 0 ? { hero: String(freeTalents) } : {}),
    ...(readyQuests > 0 ? { quests: String(readyQuests) } : {}),
    ...(mineFull ? { town: '!' } : {}),
  };
}

export function HomeScreen({
  profile,
  tab,
  part,
  onTab,
  onBuild,
  onRaid,
  onProfiles,
  ready,
}: {
  profile: Profile;
  tab: HomeTab;
  /** The part of the page to open at. */
  part?: string | undefined;
  onTab: (t: HomeTab) => void;
  onBuild: (d: Dungeon | null) => void;
  onRaid: (p: RaidPlan) => void;
  onProfiles: () => void;
  /** The camp is up. */
  ready: boolean;
}) {
  const net = useSyncExternalStore(
    (l) => online.subscribe(l),
    () => online.status,
  );
  useSyncExternalStore(facesChanged, facesTurn);
  const [muted, setMuted] = useState(sfx.muted);
  const [quality, setQuality] = useState(graphics.quality);
  const badges = useBadges(profile);
  // Esc closes the page and lets you walk on.
  useEffect(() => {
    const key = (e: KeyboardEvent) => {
      if (e.code === 'Escape' && tab !== 'castle') onTab('castle');
    };
    window.addEventListener('keydown', key);
    return () => window.removeEventListener('keydown', key);
  }, [tab, onTab]);

  let page: ReactNode;
  switch (tab) {
    case 'castle':
      page = null;
      break;
    case 'raid':
      page = <RaidPage profile={profile} onRaid={onRaid} onTab={onTab} />;
      break;
    case 'hero':
      page = <HeroScreen key={part} profile={profile} {...(part ? { start: part } : {})} />;
      break;
    case 'town':
      page = <TownScreen key={part} profile={profile} start={part} />;
      break;
    case 'build':
      page = <WorkshopPage profile={profile} onRaid={onRaid} onBuild={onBuild} />;
      break;
    case 'quests':
      page = <QuestScreen profile={profile} onTab={onTab} />;
      break;
    case 'friends':
      page = <OnlineScreen profile={profile} />;
      break;
  }

  return (
    <div className={`shell ${ready ? 'ready' : ''} ${tab === 'castle' ? 'outdoors' : ''}`}>
      <header className="shell-top">
        <button className="me-plate" onClick={onProfiles} title="Bytt spiller">
          <img src={ownFace(profile.classId, profile.hero.look)} alt="" />
          <i className="me-ring" />
          <b>{profile.name}</b>
          <small>nivå {heroLevel(profile.hero)}</small>
        </button>
        <h1 className="shell-logo">Rikere enn Kongen</h1>
        <div className="shell-res">
          <Gold n={profile.gold} size={26} />
          <Crowns n={profile.crowns} size={26} />
          <button
            className="round"
            title={muted ? 'Lyd av' : 'Lyd på'}
            onClick={() => {
              sfx.setMuted(!muted);
              setMuted(!muted);
            }}
          >
            <Icon sign={muted ? '🔇' : '🔊'} bare size={26} />
          </button>
          <button
            className="round"
            title={quality === 'high' ? 'Pen grafikk. Trykk for rask (eldre nettbrett).' : 'Rask grafikk. Trykk for pen.'}
            onClick={() => {
              const q = quality === 'high' ? 'low' : 'high';
              graphics.setQuality(q);
              setQuality(q);
            }}
          >
            <Icon sign={quality === 'high' ? '✨' : '🏃'} bare size={26} />
          </button>
        </div>
      </header>

      <main className={`shell-main tab-${tab}`}>
        {page}
        {tab === 'castle' && ready && (matchMedia('(pointer: coarse)').matches ? (
          <p className="stroll-help">Venstre tommel: gå (helt ut: sprint) · høyre tommel: se rundt · <b>trykk på folk</b> for å snakke</p>
        ) : (
          <p className="stroll-help">W A S D: gå · mellomrom: hopp · C: rull · hold Shift: sprint · hold høyre musknapp: se rundt · <b>F</b>: snakk og slå</p>
        ))}
      </main>

      <nav className="shell-nav">
        {TABS.map((t) => (
          <button
            key={t.id}
            className={tab === t.id ? 'on' : ''}
            onClick={() => {
              sfx.click();
              onTab(t.id);
            }}
          >
            <span className="nav-slot">
              <Icon sign={t.icon} tile={tab === t.id ? 'holy' : 'plain'} size={44} />
            </span>
            <span className="nav-name">{t.name}</span>
            {badges[t.id] && <span className="nav-badge">{badges[t.id]}</span>}
            {t.id === 'friends' && net.kind === 'on' && <span className="nav-dot" title="Tilkoblet" />}
          </button>
        ))}
      </nav>
    </div>
  );
}
