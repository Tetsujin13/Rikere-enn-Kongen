// Pieces shared by the home pages: Hubert, the mine and the ranking.

import { useEffect, useState, useSyncExternalStore } from 'react';
import { MAX_HEART_LEVEL, heartHeroRequirement } from '../core/building';
import { heartUpgradeCost, mineAmount, mineCapacity, mineRate } from '../core/economy';
import { heroLevel } from '../core/hero/hero';
import { sfx } from '../game/sound';
import { portrait } from '../game/portraits';
import { store, type Profile } from '../meta/store';
import { collectMine, isShielded, upgradeHeart } from '../meta/wallet';
import { currentQuests, questProgress } from '../meta/quests';
import { online, type LeaderRow } from '../net/online';
import { Icon } from './icon';
import { Bar, Crowns, Gold, Panel } from './parts';

function useNow(intervalMs: number): number {
  const [now, setNow] = useState(Date.now());
  useEffect(() => {
    const t = setInterval(() => setNow(Date.now()), intervalMs);
    return () => clearInterval(t);
  }, [intervalMs]);
  return now;
}

function timeLeft(ms: number): string {
  const m = Math.ceil(ms / 60_000);
  return m >= 60 ? `${Math.floor(m / 60)} t ${m % 60} min` : `${m} min`;
}

/** The mine digs while you're away. */
export function MinePanel({ profile }: { profile: Profile }) {
  const now = useNow(5000);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<string | null>(null);
  const deep = profile.castle.heartLevel;
  const mined = mineAmount(profile.mineCollectedAt, now, deep), cap = mineCapacity(deep), cost = heartUpgradeCost(deep);
  const need = heartHeroRequirement(deep), tooLow = need !== null && heroLevel(profile.hero) < need;
  const run = (fn: () => Promise<unknown>) => {
    setBusy(true);
    setMessage(null);
    fn().then(
      () => setBusy(false),
      (e: unknown) => {
        setBusy(false);
        setMessage(e instanceof Error ? e.message : String(e));
      },
    );
  };
  return (
    <div className="home-grid">
      <Panel title={`Gruva, nivå ${deep}`}>
        <div className="npc-row">
          <Icon sign="⛏️" size={72} />
          <div>
            <p>Den graver mens du sover, men stopper når kista er full etter åtte timer.</p>
            <p className="dim">{mineRate(deep)} gull i timen.</p>
          </div>
        </div>
        <Bar value={mined} max={cap} text={`${mined} / ${cap}`} className="gold tall" />
        <button
          className="btn go-in"
          disabled={busy || mined <= 0}
          onClick={() =>
            run(async () => {
              if ((await collectMine(profile)) > 0) sfx.coin();
            })
          }
        >
          Samle gullet
        </button>
        {message && <p className="bad">{message}</p>}
      </Panel>
      <Panel title="Grav dypere">
        {cost === null || deep >= MAX_HEART_LEVEL ? (
          <p>Du har gravd til bunns. Dypere ned bor det noen, og de vil ha fred.</p>
        ) : (
          <>
            <p>
              Nivå {deep + 1} gir {mineRate(deep + 1)} gull i timen.
            </p>
            {tooLow && <p className="bad">Helten din må være på nivå {need} først.</p>}
            <button className="btn" disabled={busy || profile.gold < cost || tooLow} onClick={() => run(() => upgradeHeart(profile).then(() => sfx.fanfare()))}>
              Grav for <Gold n={cost} />
            </button>
          </>
        )}
        <h3>Skattkammeret</h3>
        <p className="dim">30 % av gullet ditt er alltid trygt. Klarer noen dungeonen din, tar de en del av resten.</p>
        {isShielded(profile, now) && (
          <p className="ok">
            <Icon sign="🛡️" bare size={24} /> Skjoldet er oppe i {timeLeft((profile.shieldUntil ?? now) - now)}. Ingen kan raide deg så lenge.
          </p>
        )}
      </Panel>
    </div>
  );
}

export function LeaderboardPanel({ profile }: { profile: Profile }) {
  const save = useSyncExternalStore(
    (l) => store.subscribe(l),
    () => store.snapshot,
  );
  const net = useSyncExternalStore(
    (l) => online.subscribe(l),
    () => online.status,
  );
  const [rows, setRows] = useState<LeaderRow[] | null>(null);
  useEffect(() => {
    if (net.kind !== 'on') {
      setRows(null);
      return;
    }
    let live = true;
    online.leaderboard(profile).then(
      (r) => live && setRows(r),
      () => live && setRows(null),
    );
    return () => {
      live = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [net.kind, profile.id, profile.crowns]);

  const list: LeaderRow[] = rows ?? [...save.profiles].sort((a, b) => b.crowns - a.crowns || a.name.localeCompare(b.name)).map((p) => ({ playerId: p.id, name: p.name, crowns: p.crowns, heartLevel: p.castle.heartLevel, isMe: p.id === profile.id }));
  const face = (id: string) => {
    const p = save.profiles.find((x) => x.id === id || x.remoteId === id);
    return p ? portrait('hero', p.classId) : '';
  };
  return (
    <Panel title="Hvem har flest kroner?">
      <p className="dim">{rows ? 'Deg, vennene dine og familien.' : 'Spillerne på denne enheten.'} Kroner får du for stjerner, og når dungeonen din holder stand.</p>
      <ol className="leaders">
        {list.slice(0, 10).map((r, i) => (
          <li key={r.playerId} className={r.isMe ? 'me' : ''}>
            <span className="rank">{i + 1}</span>
            {face(r.playerId) ? <img src={face(r.playerId)} alt="" /> : <Icon sign="helt" size={40} />}
            <b>{r.name}</b>
            <Crowns n={r.crowns} />
          </li>
        ))}
      </ol>
    </Panel>
  );
}

const HUBERT_IDLE = [
  'Visste du at Kongen har en egen stol bare for å telle gull? Den har puter. Gullputer.',
  'Kongen sier han er rik fordi han jobber hardt. Han har ikke jobbet siden 1987.',
  'Tips fra en narr: Får du tre like kort i et raid, skjer det noe. Jeg sier ikke hva. Det smeller.',
  'Kongens skattmester har to regnskap. Ett for Kongen, og ett som stemmer.',
  'Hvis du dør i et raid, ikke tenk på det. Kongen har dødd tre ganger. På papiret. Av skattemessige årsaker.',
  'Gubben Gnom selger tegninger billig. Ikke spør hvor han får dem fra. Det gjorde jeg. Han spurte hvor jeg fikk lua fra.',
  'Gjem fellene dine! Bare ikke foran inngangen. Folk må jo komme inn for å bli lurt.',
  'Faraoen i pyramiden heter Nesten-Evig. Han er litt sår for det første ordet.',
  'I Lysgrotta lyser alt. Det er vakkert. Så begynner det å bite.',
];

/** Hubert the jester: rivalry, nudges and gossip. */
export function HubertBubble({ profile, onQuests }: { profile: Profile; onQuests: () => void }) {
  const save = useSyncExternalStore(
    (l) => store.subscribe(l),
    () => store.snapshot,
  );
  const [i] = useState(() => Math.floor(Math.random() * HUBERT_IDLE.length));
  const rival = save.profiles.filter((p) => p.id !== profile.id && p.crowns > profile.crowns).sort((a, b) => b.crowns - a.crowns)[0];
  const story = currentQuests(profile).find((q) => q.kind === 'story');
  const done = story && questProgress(profile, story.key) >= story.def.target;
  let line = HUBERT_IDLE[i]!;
  if (done) line = 'Du klarte det! Kom og hent belønningen din før Kongen ser det.';
  else if (story && questProgress(profile, story.key) === 0 && !profile.quests.claimed.length) line = 'Psst! Du der! Har du lyst til å bli rikere enn Kongen? Jeg har en plan. Den er nesten lovlig.';
  else if (isShielded(profile)) line = 'Noen har vært innom og forsynt seg av gullet ditt. Skjoldet er oppe. Nå er det din tur til å forsyne deg.';
  else if (rival) line = `${rival.name} har ${rival.crowns} kroner. Du har ${profile.crowns}. Jeg sier ikke noe. Jeg bare nevner det.`;
  return (
    <button className={`hubert ${done ? 'done' : ''}`} onClick={onQuests}>
      <Icon sign="narr" size={58} />
      <span>
        <b>Hubert, hoffnarren</b>
        {line}
        {story && !done && <small>Oppdrag: {story.def.title}</small>}
      </span>
    </button>
  );
}
