// Home: your castle, your hero, and the castles you can raid.

import { useEffect, useState, useSyncExternalStore } from 'react';
import { castleBuildPoints, heartLimits, validationState } from '../core/building';
import { demoCastleWithBoss } from '../core/castles/demo';
import { CLASSES, MONSTERS } from '../core/content';
import { BOSS_IDS, type BossId, type Castle, type ClassId } from '../core/types';
import { formatClock } from '../game/hud';
import { store, type Profile } from '../meta/store';
import { sfx } from '../game/sound';
import { cachedDailyAi, dailyAiCastles, personalityOf, type DailyAi } from '../meta/aiCastles';
import { online, type FriendTarget } from '../net/online';
import { isShielded } from '../meta/wallet';
import { GettingStarted, LeaderboardPanel, TreasuryPanel } from './HomePanels';
import type { RaidPlan } from './App';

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

export function HomeScreen({
  profile,
  onEdit,
  onRaid,
  onProfiles,
  onFriends,
}: {
  profile: Profile;
  onEdit: () => void;
  onRaid: (p: RaidPlan) => void;
  onProfiles: () => void;
  onFriends: () => void;
}) {
  const net = useSyncExternalStore(
    (l) => online.subscribe(l),
    () => online.status,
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
  const save = useSyncExternalStore(
    (l) => store.subscribe(l),
    () => store.snapshot,
  );
  const [demoBoss, setDemoBoss] = useState<BossId>('troll_chieftain');
  const [muted, setMuted] = useState(sfx.muted);
  const castle = profile.castle;
  const state = validationState(castle);
  const limits = heartLimits(castle.heartLevel);

  const aiLevel = Math.max(1, castle.heartLevel);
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
  const targets: Target[] = [];
  if (friendTargets) {
    for (const f of friendTargets) {
      if (validationState(f.castle).kind === 'needs-validation') continue;
      targets.push({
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
      targets.push({ key: `castle:${p.castle.id}`, castle: p.castle, owner: p.name, note: `Mål ${formatClock(p.castle.validation?.targetTimeMs ?? 60_000)} · ${p.gold} gull`, tag: 'Familie' });
    }
  }
  const aiTargets: Target[] = (ai ?? []).map((a) => ({
    key: a.key,
    castle: a.castle,
    owner: a.owner,
    note: `${personalityOf(a).title} · nivå ${a.level} · mål ${formatClock(a.castle.validation?.targetTimeMs ?? 60_000)}`,
    tag: personalityOf(a).tagline,
    online: { aiKey: a.key },
  }));
  const record = (key: string) => profile.records?.[key];

  const setClass = (classId: ClassId) => store.update(profile.id, (p) => ({ ...p, classId }));

  return (
    <div className="home">
      <header className="home-head">
        <h1>Rikere enn Kongen</h1>
        <div className="home-head-right">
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
          <span className="chip wallet-chip">
            💰 {profile.gold} · 👑 {profile.crowns}
          </span>
          <button className={`chip ${net.kind === 'on' ? 'online' : ''}`} onClick={onFriends}>
            {net.kind === 'on' ? '● Venner' : 'Venner'}
          </button>
          <button className="chip" onClick={onProfiles}>
            {profile.name} · bytt
          </button>
        </div>
      </header>

      <div className="home-grid">
        <GettingStarted profile={profile} />
        <section className="panel">
          <h2>{castle.name}</h2>
          <p className={`status ${state.kind}`}>
            {state.kind === 'live' && `Live · eierens tid ${formatClock(castle.validation?.targetTimeMs ?? 0)}`}
            {state.kind === 'adjusted' && 'Live · justert etter validering'}
            {state.kind === 'needs-validation' && state.reason}
          </p>
          <p className="dim">
            {castle.rooms.length}/{limits.maxRooms} rom · {castleBuildPoints(castle)}/{limits.buildPoints} byggepoeng · hjertenivå {castle.heartLevel}
          </p>
          <button className="primary" onClick={onEdit}>
            Bygg slottet
          </button>
          {state.kind === 'needs-validation' && <p className="dim small">Andre kan raide slottet når du selv har klart det («Valider» i byggeren).</p>}
        </section>

        <section className="panel">
          <h2>Helten</h2>
          <p className="pick-label">Velg våpen – våpenet er klassen</p>
          <div className="class-pick">
            {(['knight', 'hunter'] as ClassId[]).map((id) => {
              const c = CLASSES[id];
              return (
                <button key={id} className={profile.classId === id ? 'selected' : ''} onClick={() => setClass(id)}>
                  <b>{c.name}</b>
                  <small>
                    {c.weapon} · {c.maxHp} HP
                    <br />
                    {c.attack.name} + {c.skill.name}
                  </small>
                </button>
              );
            })}
          </div>
          <p className="dim small">Profil: {profile.type === 'junior' ? 'Junior (mer tid)' : 'Standard'}</p>
        </section>

        <TreasuryPanel profile={profile} />
        <LeaderboardPanel profile={profile} />

        <section className="panel wide">
          <h2>Raid</h2>
          <p className="dim small">Dagens AI-slott byttes ut ved midnatt. Alle på samme nivå får de samme slottene.</p>
          <div className="target-list">
            <div className="target">
              <div>
                <b>
                  Prøveborgen {record(`demo:${demoBoss}`) && <Stars n={record(`demo:${demoBoss}`)!.stars} />}
                </b>
                <small>Øvingsslott med alle monstre og feller</small>
                <div className="boss-pick">
                  {BOSS_IDS.map((id) => (
                    <button key={id} className={demoBoss === id ? 'selected' : ''} onClick={() => setDemoBoss(id)}>
                      {MONSTERS[id].name}
                    </button>
                  ))}
                </div>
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
            {[...targets, ...aiTargets].map((t) => {
              const rec = record(t.key);
              return (
                <div className="target" key={t.key}>
                  <div>
                    <b>
                      {t.castle.name} {rec && <Stars n={rec.stars} />}
                    </b>
                    <small>
                      {t.owner} · {t.note}
                    </small>
                    {t.tag && <small className="tag">{t.tag}</small>}
                  </div>
                  <button className="go" onClick={() => onRaid({ mode: 'raid', castle: t.castle, title: `${t.castle.name} (${t.owner})`, returnTo: 'home', recordKey: t.key, ...(t.online ? { online: t.online } : {}) })}>
                    Raid
                  </button>
                </div>
              );
            })}
            {!ai && !aiError && <p className="dim small">Dagens AI-slott bygges …</p>}
            {aiError && <p className="dim small">AI-slottene kunne ikke bygges i dag.</p>}
            {targets.length === 0 && (
              <p className="dim small">
                {net.kind === 'on'
                  ? 'Legg til venner under «Venner» – slottene deres dukker opp her når de er validert.'
                  : 'Flere spillere på samme enhet? Legg dem til under «bytt». Venner på andre enheter finner du under «Venner».'}
              </p>
            )}
          </div>
        </section>
      </div>
      <p className="keys">PC: WASD flytt · mus sikt · klikk angrep · E/høyreklikk evne · mellomrom dash · Q drikk · Nettbrett: spak til venstre, knapper til høyre</p>
    </div>
  );
}
