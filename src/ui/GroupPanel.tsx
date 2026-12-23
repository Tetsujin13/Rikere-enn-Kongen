// "Gruppe" on the raid page: bot companions on this device, and a real
// online group with friends when the game is connected.

import { useEffect, useState, useSyncExternalStore, type ReactNode } from 'react';
import { CLASSES } from '../core/content';
import { heroLevel, raidLoadouts } from '../core/hero/hero';
import { MAX_PARTY } from '../core/sim/raidSim';
import { CLASS_IDS, type ClassId } from '../core/types';
import { CLASS_COLORS } from '../game/classColors';
import { group } from '../meta/group';
import { store, type Profile } from '../meta/store';
import { online, type Friend } from '../net/online';
import { portrait } from '../game/portraits';
import { Icon } from './icon';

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

  const chip = (key: string | number, cls: ClassId, name: string, sub: string, extra?: ReactNode, dim = false) => (
    <li key={key} className={dim ? 'dim' : ''} style={{ ['--mine' as string]: CLASS_COLORS[cls] }}>
      <img src={portrait('hero', cls)} alt="" />
      <span>
        <b>{name}</b>
        <small>{sub}</small>
      </span>
      {extra}
    </li>
  );
  const drop = (title: string, onClick: () => void) => (
    <button className="drop" title={title} onClick={onClick}>
      <Icon sign="nei" bare size={20} />
    </button>
  );

  return (
    <div className="group-panel">
      <p className="dim">Opptil {MAX_PARTY} helter sammen. Fiendene får mer liv jo flere dere er: én med skjold holder dem opptatt, én leger, resten slår.</p>

      {invites.map((inv) => (
        <div className="invite" key={inv.partyId}>
          <span>
            <b>{inv.leaderName}</b> vil ha deg med.
          </span>
          <button className="btn small" onClick={() => void group.call(profile, { action: 'accept', partyId: inv.partyId })}>
            Bli med
          </button>
          <button className="btn small dim" onClick={() => void group.call(profile, { action: 'decline', partyId: inv.partyId })}>
            Nei takk
          </button>
        </div>
      ))}

      {!inOnlineGroup && (
        <>
          <ul className="party-list">
            {chip('me', myClass, profile.name, `${CLASSES[myClass].name} · nivå ${heroLevel(profile.hero)}`)}
            {group.companionHeroes(profile).map((c, i) => chip(i, c.loadouts[0]?.classId ?? 'warrior', c.name.replace(' (bot)', ''), 'Slåss av seg selv', drop('Ta ut av gruppen', () => group.removeCompanion(profile.id, i))))}
          </ul>
          {!full && (
            <>
              {others.length > 0 && (
                <>
                  <h3>Ta med familien</h3>
                  <div className="class-row">
                    {others.map((p) => (
                      <button key={p.id} title={p.name} onClick={() => group.addCompanion(profile.id, { kind: 'profile', profileId: p.id })}>
                        <img src={portrait('hero', classOfProfile(p))} alt="" />
                        <small>{p.name}</small>
                      </button>
                    ))}
                  </div>
                </>
              )}
              <h3>Lei en følgesvenn</h3>
              <div className="class-row">
                {CLASS_IDS.map((c) => (
                  <button key={c} title={CLASSES[c].name} onClick={() => group.addCompanion(profile.id, { kind: 'class', classId: c })}>
                    <img src={portrait('hero', c)} alt="" />
                    <small>{CLASSES[c].name}</small>
                  </button>
                ))}
              </div>
            </>
          )}
          {companions.length > 0 && isOn && <p className="dim">Raid med følgesvenner spilles bare på denne enheten.</p>}
        </>
      )}

      {isOn && !inOnlineGroup && (
        <button className="btn" onClick={() => void group.call(profile, { action: 'create' })}>
          Lag gruppe med venner på nett
        </button>
      )}

      {party && (
        <>
          <ul className="party-list">
            {party.members.map((m) =>
              chip(
                m.playerId,
                m.classId,
                m.name,
                m.status === 'invited' ? 'Invitert …' : m.ready ? `${CLASSES[m.classId].name} · klar` : 'Gjør seg klar …',
                m.slot === 0 ? <Icon sign="👑" bare size={26} title="Leder" /> : leader ? drop('Fjern fra gruppen', () => void group.call(profile, { action: 'kick', memberId: m.playerId })) : null,
                m.status === 'invited',
              ),
            )}
          </ul>
          {leader ? (
            <>
              <div className="row">
                {party.members.length < MAX_PARTY &&
                  friends
                    .filter((f) => !party.members.some((m) => m.playerId === f.id))
                    .map((f) => (
                      <button key={f.id} className="btn small" onClick={() => void group.call(profile, { action: 'invite', friendId: f.id })}>
                        Inviter {f.name}
                      </button>
                    ))}
                {friends.length === 0 && <span className="dim">Legg til venner under «Venner» for å invitere dem.</span>}
              </div>
              <p className="dim">Du leder gruppen. Velg et sted, så blir alle som er klare med.</p>
            </>
          ) : (
            <p className="dim">Venter på at {party.members.find((m) => m.slot === 0)?.name ?? 'lederen'} starter …</p>
          )}
          <button className="btn dim" onClick={() => void group.call(profile, { action: 'leave' })}>
            {leader ? 'Oppløs gruppen' : 'Forlat gruppen'}
          </button>
        </>
      )}
      {group.partyError && <p className="bad">{group.partyError}</p>}
    </div>
  );
}
