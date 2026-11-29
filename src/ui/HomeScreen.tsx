// Home: your castle, your hero, and the castles you can raid.

import { useState, useSyncExternalStore } from 'react';
import { castleBuildPoints, heartLimits, validationState } from '../core/building';
import { demoCastleWithBoss } from '../core/castles/demo';
import { CLASSES, MONSTERS } from '../core/content';
import { BOSS_IDS, type BossId, type Castle, type ClassId } from '../core/types';
import { formatClock } from '../game/hud';
import { store, type Profile } from '../meta/store';
import { sfx } from '../game/sound';
import type { RaidPlan } from './App';

interface Target {
  key: string;
  castle: Castle;
  owner: string;
  note: string;
}

export function HomeScreen({ profile, onEdit, onRaid, onProfiles }: { profile: Profile; onEdit: () => void; onRaid: (p: RaidPlan) => void; onProfiles: () => void }) {
  const save = useSyncExternalStore(
    (l) => store.subscribe(l),
    () => store.snapshot,
  );
  const [demoBoss, setDemoBoss] = useState<BossId>('troll_chieftain');
  const [muted, setMuted] = useState(sfx.muted);
  const castle = profile.castle;
  const state = validationState(castle);
  const limits = heartLimits(castle.heartLevel);

  const targets: Target[] = [];
  for (const p of save.profiles) {
    if (p.id === profile.id) continue;
    if (validationState(p.castle).kind === 'needs-validation') continue;
    targets.push({ key: p.id, castle: p.castle, owner: p.name, note: `Mål ${formatClock(p.castle.validation?.targetTimeMs ?? 60_000)}` });
  }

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
          <button className="chip" onClick={onProfiles}>
            {profile.name} · bytt
          </button>
        </div>
      </header>

      <div className="home-grid">
        <section className="panel">
          <h2>{castle.name}</h2>
          <p className={`status ${state.kind}`}>
            {state.kind === 'live' && `Live · eierens tid ${formatClock(castle.validation?.targetTimeMs ?? 0)}`}
            {state.kind === 'adjusted' && 'Live · justert etter validering'}
            {state.kind === 'needs-validation' && state.reason}
          </p>
          <p className="dim">
            {castle.rooms.length}/{limits.maxRooms} rom · {castleBuildPoints(castle)}/{limits.buildPoints} byggepoeng · hjertnivå {castle.heartLevel}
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

        <section className="panel wide">
          <h2>Raid</h2>
          <div className="target-list">
            <div className="target">
              <div>
                <b>Prøveborgen</b>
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
                  onRaid({ mode: 'raid', castle: c, title: `${c.name} · ${MONSTERS[demoBoss].name}`, returnTo: 'home' });
                }}
              >
                Raid
              </button>
            </div>
            {targets.map((t) => (
              <div className="target" key={t.key}>
                <div>
                  <b>{t.castle.name}</b>
                  <small>
                    {t.owner} · {t.note}
                  </small>
                </div>
                <button className="go" onClick={() => onRaid({ mode: 'raid', castle: t.castle, title: `${t.castle.name} (${t.owner})`, returnTo: 'home' })}>
                  Raid
                </button>
              </div>
            ))}
            {targets.length === 0 && <p className="dim small">Flere spillere på samme enhet? Legg dem til under «bytt» – slottene deres dukker opp her når de er validert.</p>}
          </div>
        </section>
      </div>
      <p className="keys">PC: WASD flytt · mus sikt · klikk angrep · E/høyreklikk evne · mellomrom dash · Q drikk · Nettbrett: spak til venstre, knapper til høyre</p>
    </div>
  );
}
