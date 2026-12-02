// "Gruppe" on the raid page: bot companions on this device, and a real
// online group with friends when the game is connected.

import { useEffect, useState, useSyncExternalStore } from 'react';
import { CLASSES } from '../core/content';
import { heroLevel, raidLoadouts } from '../core/hero/hero';
import { MAX_PARTY } from '../core/sim/raidSim';
import { CLASS_IDS, type ClassId } from '../core/types';
import { CLASS_COLORS } from '../game/classColors';
import { group } from '../meta/group';
import { store, type Profile } from '../meta/store';
import { online, type Friend } from '../net/online';

const classOfProfile = (p: Profile): ClassId => raidLoadouts(p.hero)[0]?.classId ?? p.classId;

export function GroupPanel({ profile }: { profile: Profile }) {
  useSyncExternalStore(
    (l) => group.subscribe(l),
    () => group.snapshot,
  );
  const save = useSyncExternalStore(
    (l) => store.subscribe(l),
    () => store.snapshot,
  );
  const net = useSyncExternalStore(
    (l) => online.subscribe(l),
    () => online.status,
  );
  const [picking, setPicking] = useState(false);
  const [friends, setFriends] = useState<Friend[]>([]);

  const isOn = net.kind === 'on';
  useEffect(() => {
    if (!isOn) return;
    void group.refresh(profile);
    online.friends(profile).then(setFriends, () => setFriends([]));
    // Look for invitations now and then while this page is open.
    const t = window.setInterval(() => void group.refresh(profile), 15000);
    return () => window.clearInterval(t);
  }, [isOn, profile.id]); // eslint-disable-line react-hooks/exhaustive-deps

  const companions = group.companionsOf(profile.id);
  const party = isOn ? group.party?.party ?? null : null;
  const invites = isOn ? group.party?.invites ?? [] : [];
  const leader = group.isLeader(profile);
  const inOnlineGroup = !!party;
  const myClass = classOfProfile(profile);
  const others = save.profiles.filter((p) => p.id !== profile.id && !companions.some((c) => c.kind === 'profile' && c.profileId === p.id));
  const full = companions.length >= MAX_PARTY - 1;

  return (
    <section className="page-section group-panel">
      <h2>Gruppe</h2>
      <p className="dim small">Raid sammen, opptil {MAX_PARTY} helter. Monstrene får mer liv jo flere dere er, så fordel rollene: en tank med skjold holder fiendene, en healer holder gruppen i live.</p>

      {invites.length > 0 && (
        <div className="group-invites">
          {invites.map((inv) => (
            <div className="group-invite" key={inv.partyId}>
              <span>
                <b>{inv.leaderName}</b> inviterer deg til gruppen sin.
              </span>
              <button className="primary small" onClick={() => void group.call(profile, { action: 'accept', partyId: inv.partyId })}>
                Bli med
              </button>
              <button className="small" onClick={() => void group.call(profile, { action: 'decline', partyId: inv.partyId })}>
                Nei takk
              </button>
            </div>
          ))}
        </div>
      )}

      {!inOnlineGroup && (
        <>
          <div className="group-row">
            <span className="group-chip me" style={{ borderColor: CLASS_COLORS[myClass] }}>
              <b style={{ color: CLASS_COLORS[myClass] }}>{profile.name}</b>
              <small>{CLASSES[myClass].name} · nivå {heroLevel(profile.hero)}</small>
            </span>
            {group.companionHeroes(profile).map((c, i) => {
              const cls = c.loadouts[0]?.classId ?? 'warrior';
              return (
                <span className="group-chip" key={i} style={{ borderColor: CLASS_COLORS[cls] }}>
                  <b style={{ color: CLASS_COLORS[cls] }}>{c.name}</b>
                  <small>{CLASSES[cls].name} · følgesvenn</small>
                  <button className="chip-x" title="Ta ut av gruppen" onClick={() => group.removeCompanion(profile.id, i)}>
                    ×
                  </button>
                </span>
              );
            })}
            {!full && (
              <button className="group-add" onClick={() => setPicking((v) => !v)}>
                + Følgesvenn
              </button>
            )}
          </div>
          {picking && !full && (
            <div className="group-picker">
              {others.length > 0 && (
                <>
                  <p className="dim small">Ta med familien (deres egne helter, styrt av autopiloten):</p>
                  <div className="group-picks">
                    {others.map((p) => {
                      const cls = classOfProfile(p);
                      return (
                        <button
                          key={p.id}
                          className="group-pick"
                          style={{ borderColor: CLASS_COLORS[cls] }}
                          onClick={() => {
                            group.addCompanion(profile.id, { kind: 'profile', profileId: p.id });
                            setPicking(false);
                          }}
                        >
                          <b style={{ color: CLASS_COLORS[cls] }}>{p.name}</b>
                          <small>{CLASSES[cls].name}</small>
                        </button>
                      );
                    })}
                  </div>
                </>
              )}
              <p className="dim small">Eller en leiesoldat på ditt nivå:</p>
              <div className="group-picks">
                {CLASS_IDS.map((c) => (
                  <button
                    key={c}
                    className="group-pick"
                    style={{ borderColor: CLASS_COLORS[c] }}
                    onClick={() => {
                      group.addCompanion(profile.id, { kind: 'class', classId: c });
                      setPicking(false);
                    }}
                  >
                    <b style={{ color: CLASS_COLORS[c] }}>{CLASSES[c].name}</b>
                  </button>
                ))}
              </div>
            </div>
          )}
          {companions.length > 0 && isOn && <p className="dim small">Raid med følgesvenner spilles på denne enheten og gir bare XP og loot her, ikke på serveren. Lag en nettgruppe for å raide med venner.</p>}
        </>
      )}

      {isOn && !inOnlineGroup && (
        <button className="small" onClick={() => void group.call(profile, { action: 'create' })}>
          Lag nettgruppe med venner
        </button>
      )}

      {party && (
        <div className="online-group">
          <div className="group-row">
            {party.members.map((m) => (
              <span className={`group-chip ${m.status}`} key={m.playerId} style={{ borderColor: CLASS_COLORS[m.classId] }}>
                <b style={{ color: CLASS_COLORS[m.classId] }}>
                  {m.slot === 0 ? '👑 ' : ''}
                  {m.name}
                </b>
                <small>{m.status === 'invited' ? 'invitert …' : m.ready ? `${CLASSES[m.classId].name} · klar ✓` : 'gjør seg klar …'}</small>
                {leader && m.slot !== 0 && (
                  <button className="chip-x" title="Fjern fra gruppen" onClick={() => void group.call(profile, { action: 'kick', memberId: m.playerId })}>
                    ×
                  </button>
                )}
              </span>
            ))}
          </div>
          {leader ? (
            <>
              {party.members.length < MAX_PARTY && (
                <div className="group-invite-friends">
                  {friends
                    .filter((f) => !party.members.some((m) => m.playerId === f.id))
                    .map((f) => (
                      <button key={f.id} className="small" onClick={() => void group.call(profile, { action: 'invite', friendId: f.id })}>
                        Inviter {f.name}
                      </button>
                    ))}
                  {friends.length === 0 && <span className="dim small">Legg til venner under «Venner» for å invitere dem.</span>}
                </div>
              )}
              <p className="dim small">Du leder gruppen: velg et slott under, så blir alle som er klare med.</p>
            </>
          ) : (
            <p className="dim small">Venter på at {party.members.find((m) => m.slot === 0)?.name ?? 'lederen'} starter et raid …</p>
          )}
          <button className="small" onClick={() => void group.call(profile, { action: 'leave' })}>
            {leader ? 'Oppløs gruppen' : 'Forlat gruppen'}
          </button>
        </div>
      )}
      {group.partyError && <p className="error small">{group.partyError}</p>}
    </section>
  );
}
