// Pick or create a player. Several players can share one device.

import { useState, useSyncExternalStore } from 'react';
import { CLASSES } from '../core/content';
import { heroLevel } from '../core/hero/hero';
import { CLASS_IDS, type ClassId, type ProfileType } from '../core/types';
import { ownFace, portrait } from '../game/portraits';
import { store } from '../meta/store';
import { Icon } from './icon';
import { Crowns } from './parts';

export function ProfileScreen({ onDone, canCancel }: { onDone: (fresh?: boolean) => void; canCancel: boolean }) {
  const save = useSyncExternalStore(
    (l) => store.subscribe(l),
    () => store.snapshot,
  );
  const [creating, setCreating] = useState(save.profiles.length === 0);
  const [name, setName] = useState('');
  const [type, setType] = useState<ProfileType>('standard');
  const [cls, setCls] = useState<ClassId>('warrior');

  return (
    <div className="screen-center front">
      <h1 className="big-logo">Rikere enn Kongen</h1>
      <div className="panel front-panel">
        {!creating && (
          <>
            <h2>Hvem spiller?</h2>
            <div className="profile-list">
              {save.profiles.map((p) => (
                <div key={p.id} className={`profile-row ${p.id === save.activeId ? 'on' : ''}`}>
                  <button
                    onClick={() => {
                      store.setActive(p.id);
                      onDone();
                    }}
                  >
                    <img src={ownFace(p.classId, p.hero.look)} alt="" />
                    <span>
                      <b>{p.name}</b>
                      <small>
                        {CLASSES[p.classId].name}, nivå {heroLevel(p.hero)}
                      </small>
                    </span>
                    <Crowns n={p.crowns} />
                  </button>
                  <button
                    className="drop"
                    title={`Slett ${p.name}`}
                    onClick={() => {
                      if (window.confirm(`Slette ${p.name} med helt, gull og dungeons? Dette kan ikke angres.`)) store.deleteProfile(p.id);
                    }}
                  >
                    <Icon sign="nei" bare size={22} />
                  </button>
                </div>
              ))}
            </div>
            <div className="row">
              <button className="btn" onClick={() => setCreating(true)}>
                Ny spiller
              </button>
              {canCancel && (
                <button className="btn dim" onClick={() => onDone()}>
                  Tilbake
                </button>
              )}
            </div>
          </>
        )}
        {creating && (
          <form
            onSubmit={(e) => {
              e.preventDefault();
              const n = name.trim();
              if (!n) return;
              store.createProfile(n, type, cls);
              onDone(true);
            }}
          >
            <h2>Hvem er du?</h2>
            <input className="text-input" value={name} maxLength={20} autoFocus onChange={(e) => setName(e.target.value)} placeholder="Navnet ditt" aria-label="Navnet ditt" />
            <h3>Velg klasse</h3>
            <div className="class-row big">
              {CLASS_IDS.map((c) => (
                <button type="button" key={c} className={cls === c ? 'on' : ''} onClick={() => setCls(c)}>
                  <img src={portrait('hero', c)} alt="" />
                  <small>{CLASSES[c].name}</small>
                </button>
              ))}
            </div>
            <p className="class-word">{CLASSES[cls].description} Du kan bytte klasse når du vil ved å bytte våpen.</p>
            <div className="seg">
              <button type="button" className={type === 'junior' ? 'on' : ''} onClick={() => setType('junior')}>
                9–12 år, litt mer tid
              </button>
              <button type="button" className={type === 'standard' ? 'on' : ''} onClick={() => setType('standard')}>
                13 år og eldre
              </button>
            </div>
            <div className="row">
              <button className="btn go-in" type="submit" disabled={!name.trim()}>
                Til leiren
              </button>
              {save.profiles.length > 0 && (
                <button type="button" className="btn dim" onClick={() => setCreating(false)}>
                  Avbryt
                </button>
              )}
            </div>
          </form>
        )}
      </div>
    </div>
  );
}
