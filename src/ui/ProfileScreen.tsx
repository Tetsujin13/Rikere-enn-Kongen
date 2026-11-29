// Pick or create a player. Several players can share one device.

import { useState, useSyncExternalStore } from 'react';
import type { ProfileType } from '../core/types';
import { store } from '../meta/store';

export function ProfileScreen({ onDone, canCancel }: { onDone: () => void; canCancel: boolean }) {
  const save = useSyncExternalStore(
    (l) => store.subscribe(l),
    () => store.snapshot,
  );
  const [creating, setCreating] = useState(save.profiles.length === 0);
  const [name, setName] = useState('');
  const [type, setType] = useState<ProfileType>('standard');

  return (
    <div className="screen-center">
      <div className="card">
        <h1>Rikere enn Kongen</h1>
        {!creating && (
          <>
            <p>Hvem spiller?</p>
            <div className="profile-list">
              {save.profiles.map((p) => (
                <div key={p.id} className="profile-row">
                  <button
                    className={p.id === save.activeId ? 'selected' : ''}
                    onClick={() => {
                      store.setActive(p.id);
                      onDone();
                    }}
                  >
                    <b>{p.name}</b>
                    <small>
                      {p.type === 'junior' ? 'Junior' : 'Standard'} · {p.castle.name}
                    </small>
                  </button>
                  <button
                    className="icon-btn small"
                    title={`Slett ${p.name}`}
                    onClick={() => {
                      if (window.confirm(`Slette ${p.name} og slottet ${p.castle.name}? Dette kan ikke angres.`)) store.deleteProfile(p.id);
                    }}
                  >
                    ✕
                  </button>
                </div>
              ))}
            </div>
            <button className="secondary" onClick={() => setCreating(true)}>
              + Ny spiller
            </button>
            {canCancel && (
              <button className="link" onClick={onDone}>
                Tilbake
              </button>
            )}
          </>
        )}
        {creating && (
          <form
            onSubmit={(e) => {
              e.preventDefault();
              const n = name.trim();
              if (!n) return;
              store.createProfile(n, type);
              onDone();
            }}
          >
            <p>Bygg et slott, fyll det med monstre og feller, og raid slottene til familie og venner.</p>
            <p className="pick-label">Navnet ditt</p>
            <input className="text-input" value={name} maxLength={20} autoFocus onChange={(e) => setName(e.target.value)} placeholder="F.eks. Ingrid" />
            <p className="pick-label">Profil</p>
            <div className="profile-pick">
              <button type="button" className={type === 'junior' ? 'selected' : ''} onClick={() => setType('junior')}>
                Junior<small>9–12 år · mer tid</small>
              </button>
              <button type="button" className={type === 'standard' ? 'selected' : ''} onClick={() => setType('standard')}>
                Standard<small>13+ og voksne</small>
              </button>
            </div>
            <button className="primary" type="submit" disabled={!name.trim()}>
              Lag slottet mitt
            </button>
            {save.profiles.length > 0 && (
              <button type="button" className="link" onClick={() => setCreating(false)}>
                Avbryt
              </button>
            )}
          </form>
        )}
      </div>
    </div>
  );
}
