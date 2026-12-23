// The quest board: Hubert's story, today's three and this week's two.

import { useState } from 'react';
import { goalText, rewardText, STORY, type ActiveQuest, type Goal } from '../core/quests';
import { sfx } from '../game/sound';
import { claimQuest, currentQuests, questProgress } from '../meta/quests';
import type { Profile } from '../meta/store';
import type { HomeTab } from './HomeScreen';
import { Icon } from './icon';
import { Bar, Note, Panel } from './parts';

const SIGN: Partial<Record<Goal['kind'], string>> = { wins: 'raid', stars: 'stjerne', threeStars: '🌟', kills: 'mob', bossKills: 'boss', chests: 'lager', friendRaids: 'venner', aiWins: 'inngang', noDeathWins: '🛡️', mine: '⛏️', forge: '⚒️', validate: 'bygg', merchant: '🎒', level: 'helt', raidGold: '💰' };

export function QuestScreen({ profile, onTab }: { profile: Profile; onTab: (t: HomeTab) => void }) {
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
        <Icon sign={SIGN[q.def.goal.kind] ?? 'raid'} size={50} />
        <div>
          <b>{q.def.title}</b>
          <small>{goalText(q.def)}</small>
          <Bar value={p} max={q.def.target} text={`${Math.min(p, q.def.target)} / ${q.def.target}`} />
          <small className="reward-text">
            <Icon sign="🎁" bare size={20} /> {rewardText(q.def.reward)}
          </small>
        </div>
        {claimed ? (
          <Icon sign="ja" bare size={34} title="Hentet" />
        ) : (
          <button className={`btn small ${done ? 'go-in' : ''}`} disabled={!done} onClick={() => claim(q)}>
            Hent
          </button>
        )}
      </li>
    );
  };

  return (
    <div className="page-wide">
      <Note text={message} onClose={() => setMessage(null)} />
      <Panel title="Hubert, hoffnarren" side={<span className="dim">Kapittel {Math.min(chapter, STORY.length)} av {STORY.length}</span>}>
        <div className="npc-row">
          <Icon sign="narr" size={96} />
          <div>
            {lastDone && <p className="npc-line">«{lastDone}»</p>}
            <p className="npc-line">{story ? `«${story.def.text}»` : '«Du er rikere enn Kongen. Jeg har ikke flere planer. Jeg har faktisk aldri hatt en plan. Det gikk bra likevel!»'}</p>
          </div>
        </div>
        {story && (
          <ul className="quest-list">
            <Row q={story} />
          </ul>
        )}
        {story?.def.goal.kind === 'validate' && (
          <button className="link" onClick={() => onTab('build')}>
            Gå til byggeplassen
          </button>
        )}
      </Panel>
      <div className="home-grid">
        {(['daily', 'weekly'] as const).map((kind) => (
          <Panel key={kind} title={kind === 'daily' ? 'Dagens oppdrag' : 'Ukens oppdrag'} side={<span className="dim">{kind === 'daily' ? 'Nye hver dag' : 'Nye hver mandag'}</span>}>
            <ul className="quest-list">
              {quests
                .filter((q) => q.kind === kind)
                .map((q) => (
                  <Row key={q.key} q={q} />
                ))}
            </ul>
          </Panel>
        ))}
      </div>
    </div>
  );
}
