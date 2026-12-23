// The new dungeons: ours and the player's own, playable with a ready-made hero.

import { useState } from 'react';
import { CLASSES } from '../core/content';
import { dungeonProblems, readDungeon, toCastle, type Dungeon } from '../core/dungeon/dungeon';
import { SAMPLES } from '../core/dungeon/samples';
import { TILESETS } from '../core/dungeon/tilesets';
import { practiceLoadout } from '../core/practice';
import { CLASS_IDS, type ClassId } from '../core/types';
import { store, type Profile } from '../meta/store';
import type { RaidPlan } from './App';

export function dungeonPlan(d: Dungeon, classId: ClassId, returnTo: RaidPlan['returnTo'] = 'home'): RaidPlan {
  return {
    mode: 'raid',
    castle: toCastle(d),
    title: `${d.name} · ${CLASSES[classId].name}`,
    returnTo,
    recordKey: `bygg:${d.id}:${classId}`,
    loadouts: [practiceLoadout(classId)],
    timeLimitSeconds: d.timeLimit,
  };
}

let lastClass: ClassId = 'mage';

export function PaintedDungeons({ profile, onRaid, onBuild }: { profile: Profile; onRaid: (p: RaidPlan) => void; onBuild: (d: Dungeon | null) => void }) {
  const [cls, setCls] = useState<ClassId>(lastClass);
  const mine = (profile.dungeons ?? []).map(readDungeon).filter((d): d is Dungeon => !!d);
  const pick = (id: ClassId) => {
    lastClass = id;
    setCls(id);
  };
  const remove = (d: Dungeon) => {
    if (window.confirm(`Slette «${d.name}»?`)) store.update(profile.id, (p) => ({ ...p, dungeons: (p.dungeons ?? []).filter((x) => (x as Dungeon).id !== d.id) }));
  };
  const card = (d: Dungeon, own: boolean) => {
    const bad = own ? dungeonProblems(d) : [];
    const rec = profile.records?.[`bygg:${d.id}:${cls}`];
    return (
      <div className={`raid-card dungeon-tile set-${d.tileset}`} key={d.id}>
        <div className="raid-card-head">
          <b>{d.name}</b>
          {rec && <span className="dim small">{'★'.repeat(rec.stars)}{'☆'.repeat(3 - rec.stars)}</span>}
        </div>
        <small>
          {TILESETS[d.tileset].name} · {d.mobs.length} fiender · {Math.round(d.timeLimit / 60)} min
        </small>
        {bad.length > 0 && <small className="bad">{bad[0]}</small>}
        <button className="go" disabled={bad.length > 0} onClick={() => onRaid(dungeonPlan(d, cls))}>
          Gå inn
        </button>
        <div className="tile-tools">
          <button onClick={() => onBuild(own ? d : { ...structuredClone(d), id: `d${Date.now().toString(36)}`, name: `${d.name} (min)` })}>{own ? 'Bygg videre' : 'Lag min egen av denne'}</button>
          {own && <button onClick={() => remove(d)}>Slett</button>}
        </div>
      </div>
    );
  };
  return (
    <section className="page-section">
      <h2>Dungeons</h2>
      <p className="dim small">Du får en ferdig helt på nivå 30. Velg klasse:</p>
      <div className="boss-pick">
        {CLASS_IDS.map((id) => (
          <button key={id} className={cls === id ? 'selected' : ''} onClick={() => pick(id)}>
            {CLASSES[id].name}
          </button>
        ))}
      </div>
      <div className="raid-cards">{SAMPLES.map((d) => card(d, false))}</div>
      <h2>Mine dungeons</h2>
      <div className="raid-cards">
        {mine.map((d) => card(d, true))}
        <div className="raid-card dungeon-tile new">
          <b>Bygg en dungeon</b>
          <small>Rom, trapper, fiender i grupper, feller og pynt.</small>
          <button className="go" onClick={() => onBuild(null)}>
            Ny dungeon
          </button>
        </div>
      </div>
    </section>
  );
}
