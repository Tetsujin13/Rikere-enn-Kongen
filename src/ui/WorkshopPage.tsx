// Your own dungeons: build, clear them yourself, and they open for the family.

import { CLASSES } from '../core/content';
import { dungeonProblems, type Dungeon } from '../core/dungeon/dungeon';
import { SAMPLES } from '../core/dungeon/samples';
import { TILESETS } from '../core/dungeon/tilesets';
import { builtBy, clearedBy, ownPlan } from '../meta/dungeons';
import { store, type Profile } from '../meta/store';
import { formatClock } from '../game/hud';
import type { RaidPlan } from './App';
import { Icon } from './icon';
import { Panel } from './parts';
import { placePicture } from './places';

export function WorkshopPage({ profile, onRaid, onBuild }: { profile: Profile; onRaid: (p: RaidPlan) => void; onBuild: (d: Dungeon | null) => void }) {
  const mine = builtBy(profile);
  const remove = (d: Dungeon) => {
    if (window.confirm(`Slette «${d.name}»?`)) store.update(profile.id, (p) => ({ ...p, dungeons: (p.dungeons ?? []).filter((x) => (x as Dungeon).id !== d.id) }));
  };
  const copy = (d: Dungeon): Dungeon => ({ ...structuredClone(d), id: `d${Date.now().toString(36)}`, name: `${d.name} (min)`.slice(0, 40) });
  return (
    <div className="page-wide">
      <Panel
        title="Mine dungeons"
        side={
          <button className="btn go-in" onClick={() => onBuild(null)}>
            Ny dungeon
          </button>
        }
      >
        {mine.length === 0 && (
          <p className="lead">
            Bygg rom og trapper, sett ut fiender i grupper, og gjem feller. Klarer du den selv med {CLASSES[profile.classId].name.toLowerCase()}en din, åpner den for de andre i familien.
          </p>
        )}
        <div className="built-grid">
          {mine.map((d) => {
            const bad = dungeonProblems(d), done = clearedBy(profile, d);
            return (
              <article key={d.id} className="built">
                <div className="built-pic" style={{ backgroundImage: `url(${placePicture(d.tileset)})` }}>
                  <b>{d.name}</b>
                  <small>
                    {TILESETS[d.tileset].name} · {d.mobs.length} fiender · {d.traps.length} feller
                  </small>
                </div>
                <p className={`built-state ${bad.length ? 'bad' : done ? 'ok' : ''}`}>
                  <Icon sign={bad.length ? 'nei' : done ? 'ja' : '🔒'} bare size={24} />
                  {bad.length ? bad[0] : done ? `Åpen for familien. Tid å slå: ${formatClock(done.bestTimeMs ?? 0)}` : 'Klar den selv for å åpne den for de andre'}
                </p>
                <div className="built-foot">
                  <button className="btn" disabled={bad.length > 0} onClick={() => onRaid(ownPlan(d))}>
                    Spill
                  </button>
                  <button className="btn dim" onClick={() => onBuild(d)}>
                    Bygg videre
                  </button>
                  <button className="link" onClick={() => remove(d)}>
                    Slett
                  </button>
                </div>
              </article>
            );
          })}
        </div>
      </Panel>
      <Panel title="Start fra et av de ni stedene">
        <div className="place-grid wide">
          {SAMPLES.map((d) => (
            <button key={d.id} className="place" style={{ backgroundImage: `url(${placePicture(d.tileset)})` }} onClick={() => onBuild(copy(d))}>
              <b>{d.name}</b>
              <small>Lag min egen av denne</small>
            </button>
          ))}
        </div>
      </Panel>
    </div>
  );
}
