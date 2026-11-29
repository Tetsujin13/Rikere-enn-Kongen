// The quest board: Hubert's story, today's three and this week's two.

import { useState } from 'react';
import { goalText, rewardText, STORY, type ActiveQuest } from '../core/quests';
import { sfx } from '../game/sound';
import { claimQuest, currentQuests, questProgress } from '../meta/quests';
import type { Profile } from '../meta/store';

export function QuestScreen({ profile, onClose }: { profile: Profile; onClose: () => void }) {
  const [message, setMessage] = useState<string | null>(null);
  const [lastDone, setLastDone] = useState<string | null>(null);
  const quests = currentQuests(profile);
  const story = quests.find((q) => q.kind === 'story');
  const chapter = story ? STORY.findIndex((s) => s.id === story.def.id) + 1 : STORY.length;

  const claim = (q: ActiveQuest) =>
    claimQuest(profile, q).then(
      () => {
        sfx.fanfare();
        setMessage(`Belønning: ${rewardText(q.def.reward)}`);
        if (q.kind === 'story') setLastDone(q.def.done ?? null);
      },
      (e: unknown) => setMessage(e instanceof Error ? e.message : String(e)),
    );

  const Row = ({ q }: { q: ActiveQuest }) => {
    const p = questProgress(profile, q.key);
    const done = p >= q.def.target;
    const claimed = profile.quests.claimed.includes(q.key);
    return (
      <li className={`quest ${claimed ? 'claimed' : done ? 'done' : ''}`}>
        <div>
          <b>{q.def.title}</b>
          <small>{goalText(q.def)}</small>
          <div className="quest-bar">
            <div className="quest-fill" style={{ width: `${Math.min(100, (p / q.def.target) * 100)}%` }} />
            <span>
              {Math.min(p, q.def.target)}/{q.def.target}
            </span>
          </div>
          <small className="reward-text">🎁 {rewardText(q.def.reward)}</small>
        </div>
        {claimed ? (
          <span className="ok small">Hentet</span>
        ) : (
          <button className="go small" disabled={!done} onClick={() => claim(q)}>
            Hent
          </button>
        )}
      </li>
    );
  };

  return (
    <div className="home hero-screen">
      <header className="home-head">
        <h1>Oppdrag</h1>
        <div className="home-head-right">
          <span className="chip wallet-chip">💰 {profile.gold}</span>
          <button className="chip" onClick={onClose}>
            ← Hjem
          </button>
        </div>
      </header>
      {message && (
        <p className="check center" onClick={() => setMessage(null)}>
          {message}
        </p>
      )}
      <div className="home-grid">
        <section className="panel wide hubert">
          <div className="npc">🃏</div>
          <div>
            <b>
              Hubert, hoffnarren <small className="dim">· kapittel {Math.min(chapter, STORY.length)} av {STORY.length}</small>
            </b>
            {lastDone && <p className="npc-line">«{lastDone}»</p>}
            {story ? <p className="npc-line">«{story.def.text}»</p> : <p className="npc-line">«Du er rikere enn Kongen. Jeg har ikke flere planer. Jeg har faktisk aldri hatt en plan. Det gikk bra likevel!»</p>}
            {story && (
              <ul className="quest-list">
                <Row q={story} />
              </ul>
            )}
          </div>
        </section>
        <section className="panel">
          <h2>Dagens oppdrag</h2>
          <p className="dim small">Nye hver dag. Alle får de samme.</p>
          <ul className="quest-list">
            {quests
              .filter((q) => q.kind === 'daily')
              .map((q) => (
                <Row key={q.key} q={q} />
              ))}
          </ul>
        </section>
        <section className="panel">
          <h2>Ukens oppdrag</h2>
          <p className="dim small">Større oppgaver, større belønning. Nye hver mandag.</p>
          <ul className="quest-list">
            {quests
              .filter((q) => q.kind === 'weekly')
              .map((q) => (
                <Row key={q.key} q={q} />
              ))}
          </ul>
        </section>
      </div>
    </div>
  );
}
