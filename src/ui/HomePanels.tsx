// Home screen panels: treasury (gold, mine, heart), leaderboard, getting started.

import { useEffect, useState, useSyncExternalStore } from 'react';
import { MAX_HEART_LEVEL, heartHeroRequirement, heartLimits } from '../core/building';
import { heartUpgradeCost, mineAmount, mineCapacity, mineRate } from '../core/economy';
import { sfx } from '../game/sound';
import { store, type Profile } from '../meta/store';
import { collectMine, isShielded, markTutorial, upgradeHeart } from '../meta/wallet';
import { currentQuests, questProgress } from '../meta/quests';
import { online, type LeaderRow } from '../net/online';
import { CLASSES } from '../core/content';
import { buildLoadout, heroLevel, learningAbilities, specTalents, xpForLevel } from '../core/hero/hero';
import { MAX_LEVEL, pointsAvailable, pointsSpent } from '../core/hero/talents';
import { ABILITIES } from '../core/hero/abilities';

export function HeroSummary({ profile, onOpen }: { profile: Profile; onOpen: () => void }) {
  const h = profile.hero;
  const level = heroLevel(h);
  const lo = buildLoadout(h);
  const from = xpForLevel(level);
  const to = xpForLevel(level + 1);
  const pct = level >= MAX_LEVEL ? 100 : ((h.xp - from) / (to - from)) * 100;
  const spec = h.specs[h.activeSpec]!;
  const free = pointsAvailable(level) - pointsSpent(specTalents(h, spec));
  const learning = learningAbilities(h, spec);
  return (
    <section className="panel">
      <h2>
        {profile.name} · {CLASSES[lo.classId].name} <small className="dim">nivå {level}</small>
      </h2>
      <div className="xp-bar" title={`${h.xp} erfaring`}>
        <div className="xp-fill" style={{ width: `${pct}%` }} />
      </div>
      <p className="dim small">
        {CLASSES[lo.classId].weapon} · {lo.stats.maxHp} liv · {Math.round((lo.stats.damageMult - 1) * 100)} % ekstra skade · {lo.bar.length} trolldommer på linja
      </p>
      {free > 0 && <p className="status needs-validation">{free} ledige talentpoeng!</p>}
      {learning.length > 0 && (
        <p className="dim small">
          Lærer: {learning.map((id) => `${ABILITIES[id]?.name} ${h.ap[id] ?? 0}/${ABILITIES[id]?.ap}`).join(', ')}
        </p>
      )}
      {h.dualSpec && <p className="dim small">Dobbel spesialisering: bytt i raid med X / ⇄-knappen.</p>}
      <button className="primary" onClick={onOpen}>
        Helten, utstyr og talenter
      </button>
    </section>
  );
}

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

export function TreasuryPanel({ profile }: { profile: Profile }) {
  const now = useNow(5000);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<string | null>(null);
  const heart = profile.castle.heartLevel;
  const mined = mineAmount(profile.mineCollectedAt, now, heart);
  const cap = mineCapacity(heart);
  const cost = heartUpgradeCost(heart);
  const level = heroLevel(profile.hero);
  const next = heart < MAX_HEART_LEVEL ? heartLimits(heart + 1, level) : null;
  const needHero = heartHeroRequirement(heart);
  const heroTooLow = needHero !== null && level < needHero;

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
    <section className="panel">
      <h2>Skattkammeret</h2>
      <div className="wallet">
        <span className="gold-big">💰 {profile.gold}</span>
        <span className="crowns-big">👑 {profile.crowns}</span>
      </div>
      <p className="dim small">30 % av gullet er alltid trygt. Den som raider deg tar en del av resten, men du mister bare halvparten av det de får.</p>
      {isShielded(profile, now) && <p className="status live">🛡️ Skjold i {timeLeft((profile.shieldUntil ?? now) - now)} – ingen kan raide deg.</p>}

      <div className="mine">
        <div className="mine-bar">
          <div className="mine-fill" style={{ width: `${Math.min(100, (mined / cap) * 100)}%` }} />
        </div>
        <div className="mine-row">
          <span>
            ⛏️ Gruva: {mined}/{cap} ({mineRate(heart)}/t)
          </span>
          <button
            className="go small"
            disabled={busy || mined <= 0}
            onClick={() =>
              run(async () => {
                const got = await collectMine(profile);
                if (got > 0) sfx.coin();
                markTutorial(profile, 'mine');
              })
            }
          >
            Samle
          </button>
        </div>
      </div>

      <div className="mine-row">
        <span>
          ❤️ Hjertenivå {heart}
          {next && (
            <small className="dim">
              {' '}
              → {next.maxRooms} rom, {next.buildPoints} BP{heroTooLow && ` · krever heltenivå ${needHero}`}
            </small>
          )}
        </span>
        {cost !== null ? (
          <button
            className="go small"
            disabled={busy || profile.gold < cost || heroTooLow}
            onClick={() => {
              if (window.confirm(`Oppgradere hjertet til nivå ${heart + 1} for ${cost} gull?`)) run(() => upgradeHeart(profile).then(() => sfx.fanfare()));
            }}
          >
            {cost} 💰
          </button>
        ) : (
          <span className="dim small">Toppnivå</span>
        )}
      </div>
      {message && <p className="check bad">{message}</p>}
    </section>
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
  }, [net.kind, profile.id, profile.crowns]);

  const list: LeaderRow[] =
    rows ??
    [...save.profiles]
      .sort((a, b) => b.crowns - a.crowns || a.name.localeCompare(b.name))
      .map((p) => ({ playerId: p.id, name: p.name, crowns: p.crowns, heartLevel: p.castle.heartLevel, isMe: p.id === profile.id }));

  return (
    <section className="panel">
      <h2>Rangering</h2>
      <p className="dim small">{rows ? 'Deg, vennene dine og familien.' : 'Spillerne på denne enheten.'} Kroner får du for raid og for slott som holder stand.</p>
      <ol className="leaders">
        {list.slice(0, 10).map((r, i) => (
          <li key={r.playerId} className={r.isMe ? 'me' : ''}>
            <span className="rank">{i === 0 ? '👑' : i + 1}</span>
            <span className="who">{r.name}</span>
            <span className="dim small">❤️{r.heartLevel}</span>
            <b>{r.crowns}</b>
          </li>
        ))}
      </ol>
    </section>
  );
}

const STEPS: { id: string; text: string }[] = [
  { id: 'raid', text: 'Vinn et raid – prøv Prøveborgen eller et AI-slott' },
  { id: 'mine', text: 'Samle gull fra gruva' },
  { id: 'build', text: 'Bygg om slottet ditt og lagre' },
  { id: 'validate', text: 'Valider slottet så andre kan raide det' },
];

export function GettingStarted({ profile }: { profile: Profile }) {
  if (profile.tutorial.includes('hidden')) return null;
  const done = STEPS.filter((s) => profile.tutorial.includes(s.id)).length;
  if (done === STEPS.length) return null;
  return (
    <section className="panel wide getting-started">
      <h2>
        Kom i gang <small className="dim">{done}/{STEPS.length}</small>
      </h2>
      <p className="dim small">Kongen er rik. Du er det ikke – ennå. Raid slott, fyll skattkammeret og bygg et slott som får vennene dine til å gråte.</p>
      <ul>
        {STEPS.map((s) => (
          <li key={s.id} className={profile.tutorial.includes(s.id) ? 'done' : ''}>
            {profile.tutorial.includes(s.id) ? '✔' : '○'} {s.text}
          </li>
        ))}
      </ul>
      <button className="link" onClick={() => markTutorial(profile, 'hidden')}>
        Skjul
      </button>
    </section>
  );
}


// ------------------------------------------------------------ quests on home

export function QuestChip({ profile, onClick }: { profile: Profile; onClick: () => void }) {
  const ready = currentQuests(profile).filter((q) => questProgress(profile, q.key) >= q.def.target && !profile.quests.claimed.includes(q.key)).length;
  return (
    <button className={`chip ${ready > 0 ? 'online' : ''}`} onClick={onClick}>
      📜 Oppdrag{ready > 0 ? ` (${ready})` : ''}
    </button>
  );
}

const HUBERT_IDLE = [
  'Visste du at Kongen har en egen stol bare for å telle gull? Den har puter. Gullputer.',
  'Kongen sier han er rik fordi han jobber hardt. Han har ikke jobbet siden 1987.',
  'Tips fra en narr: Bonuskister er bevoktet av eliter. Elitene er bevoktet av … ingen. Bare slå dem.',
  'Kongens skattmester har to regnskap. Ett for Kongen, og ett som stemmer.',
  'Hvis du dør i et raid, ikke tenk på det. Kongen har dødd tre ganger. På papiret. Av skattemessige årsaker.',
  'Gubben Gnom selger tegninger billig. Ikke spør hvor han får dem fra. Det gjorde jeg. Han spurte hvor jeg fikk lua fra.',
  'Bygg feller i døråpningene! Bare ikke foran inngangen. Folk må jo komme inn for å bli lurt.',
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
  let line = HUBERT_IDLE[i]!;
  if (isShielded(profile)) line = 'Noen har vært innom slottet ditt og forsynt seg. Skjoldet er oppe – nå er det din tur til å forsyne deg.';
  else if (rival) line = `${rival.name} har ${rival.crowns} kroner. Du har ${profile.crowns}. Jeg sier ikke noe. Jeg bare nevner det.`;
  else if (story && questProgress(profile, story.key) === 0 && !profile.quests.claimed.length) line = 'Psst! Du der! Har du lyst til å bli rikere enn Kongen? Jeg har en plan. Den er nesten lovlig.';
  return (
    <section className="panel wide hubert">
      <div className="npc">🃏</div>
      <div>
        <b>Hubert, hoffnarren</b>
        <p className="npc-line">«{line}»</p>
        {story && (
          <button className="link" onClick={onQuests}>
            Fortelling: {story.def.title}
          </button>
        )}
      </div>
    </section>
  );
}
