// The character maker: race, body, face, hair, marks and jewellery. The hero
// in the middle is the real one, and changes as you click.

import { useEffect, useRef, useState } from 'react';
import { BEARDS, BROWS, defaultLook, EXTRAS, FACES, HAIRS, MARK_COLORS, MARKS, RACE_IDS, RACES, randomLook, readLook, SCARS, TUNES, type Look } from '../core/hero/look';
import type { ClassId } from '../core/types';
import { sfx } from '../game/sound';
import { showLook } from '../game/look';
import { setLook } from '../meta/heroActions';
import type { Profile } from '../meta/store';
import { Panel } from './parts';

const css = (c: number): string => `#${c.toString(16).padStart(6, '0')}`;
type Part = 'rase' | 'ansikt' | 'haar' | 'tegn';
const PARTS: [Part, string][] = [['rase', 'Rase'], ['ansikt', 'Ansikt'], ['haar', 'Hår og skjegg'], ['tegn', 'Tegn og pynt']];

function Step({ label, value, count, names, onChange }: { label: string; value: number; count: number; names?: readonly string[]; onChange: (v: number) => void }) {
  const go = (d: number) => onChange((value + d + count) % count);
  return (
    <div className="lk-step">
      <span>{label}</span>
      <button type="button" aria-label={`Forrige: ${label}`} onClick={() => go(-1)}>‹</button>
      <b>{names ? names[value] : `${value + 1} av ${count}`}</b>
      <button type="button" aria-label={`Neste: ${label}`} onClick={() => go(1)}>›</button>
    </div>
  );
}
function Colors({ label, list, value, onChange }: { label: string; list: readonly number[]; value: number; onChange: (v: number) => void }) {
  return (
    <div className="lk-colors">
      <span>{label}</span>
      <div>
        {list.map((c, i) => (
          <button type="button" key={i} className={i === value ? 'on' : ''} style={{ background: css(c) }} aria-label={`${label} ${i + 1}`} aria-pressed={i === value} onClick={() => onChange(i)} />
        ))}
      </div>
    </div>
  );
}

export function LookTab({ profile, classId, first }: { profile: Profile; classId: ClassId; first?: boolean }) {
  const [look, change] = useState<Look>(() => readLook(profile.hero.look, classId));
  const [part, setPart] = useState<Part>('rase');
  const R = RACES[look.race];
  const saved = useRef(look);
  const now = useRef(look);
  now.current = look;
  // The figure follows at once; the store hears about it when you have settled on something.
  useEffect(() => {
    showLook(look);
    if (look === saved.current) return;
    const t = window.setTimeout(() => {
      saved.current = look;
      setLook(profile, look);
    }, 500);
    return () => window.clearTimeout(t);
  }, [look, profile]);
  useEffect(() => () => {
    if (now.current !== saved.current) setLook(profile, now.current);
    // Only on the way out.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  const set = (p: Partial<Look>) => {
    sfx.click();
    change((l) => readLook({ ...l, ...p }, classId));
  };
  const chance = () => {
    sfx.click();
    // A new face, but the race and sex you chose.
    change(randomLook((Math.random() * 2 ** 31) | 0, { race: look.race, sex: look.sex, hat: look.hat }));
  };
  return (
    <div className="look">
      <div className={`hero-gap ${part === 'rase' ? '' : 'closeup'}`} />
      <Panel className="look-panel">
        <div className="lk-top">
          <h2>{first ? 'Lag helten din' : 'Utseende'}</h2>
          <button type="button" className="btn" onClick={chance}>Tilfeldig</button>
          <button type="button" className="btn dim" onClick={() => { sfx.click(); change(defaultLook(classId)); }}>Slik klassen er</button>
        </div>
        <div className="seg lk-parts">
          {PARTS.map(([id, name]) => (
            <button type="button" key={id} className={part === id ? 'on' : ''} onClick={() => setPart(id)}>{name}</button>
          ))}
        </div>
        <div className="lk-body">
          {part === 'rase' && (
            <>
              <div className="seg">
                <button type="button" className={look.sex === 'm' ? 'on' : ''} onClick={() => set({ sex: 'm' })}>Mann</button>
                <button type="button" className={look.sex === 'k' ? 'on' : ''} onClick={() => set({ sex: 'k', beard: 0 })}>Kvinne</button>
              </div>
              <div className="lk-races">
                {RACE_IDS.map((r) => (
                  <button type="button" key={r} className={look.race === r ? 'on' : ''} onClick={() => set({ race: r, skin: Math.min(look.skin, RACES[r].skins.length - 1) })}>
                    <i style={{ background: css(RACES[r].skins[1] ?? RACES[r].skins[0]!) }} />
                    <span><b>{RACES[r].name}</b><small>{RACES[r].blurb}</small></span>
                  </button>
                ))}
              </div>
              <Colors label="Hud" list={R.skins} value={look.skin} onChange={(skin) => set({ skin })} />
              <label className="lk-check"><input type="checkbox" checked={look.hat} onChange={(e) => set({ hat: e.target.checked })} /> Vis hatt, hette eller hjelm</label>
            </>
          )}
          {part === 'ansikt' && (
            <>
              <Step label="Ansikt" value={look.face} count={FACES} onChange={(face) => set({ face })} />
              <Colors label="Hud" list={R.skins} value={look.skin} onChange={(skin) => set({ skin })} />
              <Colors label="Øyne" list={R.eyes} value={look.eyes} onChange={(eyes) => set({ eyes })} />
              <div className="lk-tunes">
                {TUNES.map((t, i) => (
                  <label key={t.id}>
                    <span>{t.name}</span>
                    <small>{t.ends[0]}</small>
                    <input type="range" min={-1} max={1} step={0.05} value={look.tune[i] ?? 0} onChange={(e) => { const tune = look.tune.slice(); tune[i] = Number(e.target.value); change((l) => ({ ...l, tune })); }} />
                    <small>{t.ends[1]}</small>
                  </label>
                ))}
              </div>
            </>
          )}
          {part === 'haar' && (
            <>
              <div className="lk-chips">
                {HAIRS.map((h, i) => (
                  <button type="button" key={h.id} className={look.hair === i ? 'on' : ''} onClick={() => set({ hair: i })}>{h.name}</button>
                ))}
              </div>
              <Colors label="Hårfarge" list={R.hair} value={look.hairColor} onChange={(hairColor) => set({ hairColor })} />
              <Step label="Øyenbryn" value={look.brow} count={BROWS.length} names={BROWS} onChange={(brow) => set({ brow })} />
              <h3>Skjegg</h3>
              <div className="lk-chips">
                {BEARDS.map((b, i) => (
                  <button type="button" key={b} className={look.beard === i ? 'on' : ''} onClick={() => set({ beard: i })}>{b}</button>
                ))}
              </div>
            </>
          )}
          {part === 'tegn' && (
            <>
              <h3>Tatoveringer og krigsmaling</h3>
              <div className="lk-chips">
                {MARKS.map((m, i) => (
                  <button type="button" key={m} className={look.mark === i ? 'on' : ''} onClick={() => set({ mark: i })}>{m}</button>
                ))}
              </div>
              <Colors label="Farge" list={MARK_COLORS} value={look.markColor} onChange={(markColor) => set({ markColor })} />
              <h3>Arr</h3>
              <div className="lk-chips">
                {SCARS.map((s, i) => (
                  <button type="button" key={s} className={look.scar === i ? 'on' : ''} onClick={() => set({ scar: i })}>{s}</button>
                ))}
              </div>
              <h3>Pynt</h3>
              <div className="lk-chips">
                {EXTRAS.map((x, i) => (
                  <button type="button" key={x} className={look.extra === i ? 'on' : ''} onClick={() => set({ extra: i })}>{x}</button>
                ))}
              </div>
            </>
          )}
        </div>
      </Panel>
    </div>
  );
}
