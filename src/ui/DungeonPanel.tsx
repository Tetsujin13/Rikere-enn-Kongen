// "Fangehull og festninger": PvE dungeons at Normal, Elite, Heroisk and Mytisk.

import { useState } from 'react';
import { AFFIX_INFO, DIFFICULTIES, DIFFICULTY, DUNGEONS, dungeonCastle, dungeonKey, dungeonMonsterLevel, previousDifficulty, weekKey, weeklyAffixes, type Difficulty, type Dungeon } from '../core/dungeons';
import { heroLevel } from '../core/hero/hero';
import { RARITY_COLORS, RARITY_NAMES } from '../core/hero/items';
import type { Profile } from '../meta/store';
import type { RaidPlan } from './App';

function Stars({ n }: { n: number }) {
  return (
    <span className="stars">
      {[1, 2, 3].map((i) => (
        <span key={i} className={i <= n ? 'on' : ''}>
          ★
        </span>
      ))}
    </span>
  );
}

export function DungeonPanel({ profile, onRaid }: { profile: Profile; onRaid: (p: RaidPlan) => void }) {
  const [chosen, setChosen] = useState<Record<string, Difficulty>>({});
  const level = heroLevel(profile.hero);
  const affixes = weeklyAffixes(weekKey());
  const cleared = (id: string, d: Difficulty) => (profile.records?.[dungeonKey(id, d)]?.stars ?? 0) > 0;
  const unlocked = (id: string, d: Difficulty) => {
    const prev = previousDifficulty(d);
    return !prev || cleared(id, prev);
  };

  const go = (dg: Dungeon, d: Difficulty) => {
    const castle = {
      ...dungeonCastle(dg, d),
      monsterLevel: dungeonMonsterLevel(dg, d, level),
      difficulty: d,
      ...(d === 'mythic' ? { affixes } : {}),
    };
    onRaid({
      mode: 'raid',
      castle,
      title: `${dg.name} (${DIFFICULTY[d].name})`,
      returnTo: 'home',
      recordKey: dungeonKey(dg.id, d),
      online: { dungeon: { id: dg.id, difficulty: d } },
    });
  };

  return (
    <section className="page-section dungeon-panel">
      <h2>Fangehull og festninger</h2>
      <p className="dim small">Klar en vanskelighetsgrad for å låse opp den neste. Jo vanskeligere, jo bedre loot: høyere gjenstandsnivå, sjeldnere ting og flere av dem. Ta gjerne med en gruppe!</p>
      <div className="affix-line small">
        <b>Ukens mytiske påvirkninger:</b>{' '}
        {affixes.map((a) => (
          <span key={a} className="affix" title={AFFIX_INFO[a].text}>
            {AFFIX_INFO[a].icon} {AFFIX_INFO[a].name}
          </span>
        ))}
      </div>
      <div className="raid-cards">
        {DUNGEONS.map((dg) => {
          const open = DIFFICULTIES.filter((d) => unlocked(dg.id, d));
          const pick = chosen[dg.id] ?? (open[open.length - 1] as Difficulty);
          const def = DIFFICULTY[pick];
          const rec = profile.records?.[dungeonKey(dg.id, pick)];
          const tooLow = level + 3 < dg.minLevel;
          return (
            <div className={`raid-card dungeon ${dg.kind}`} key={dg.id}>
              <div className="raid-card-head">
                <b>
                  {dg.kind === 'keep' ? '🏰 ' : '🕳️ '}
                  {dg.name}
                </b>
                {rec ? <Stars n={rec.stars} /> : <span className="dim small">ikke prøvd</span>}
              </div>
              <small>{dg.blurb}</small>
              <small className="dim">
                {dg.kind === 'keep' ? 'Festning' : 'Fangehull'} · monsternivå {dungeonMonsterLevel(dg, pick, level)}
                {dg.minLevel > 1 ? ` · anbefalt nivå ${dg.minLevel}+` : ''}
              </small>
              <div className="diff-row">
                {DIFFICULTIES.map((d) => {
                  const ok = unlocked(dg.id, d);
                  return (
                    <button
                      key={d}
                      className={`diff ${d} ${pick === d ? 'on' : ''}`}
                      style={{ borderColor: DIFFICULTY[d].color, color: ok ? DIFFICULTY[d].color : undefined }}
                      disabled={!ok}
                      title={ok ? DIFFICULTY[d].name : `Klar ${DIFFICULTY[previousDifficulty(d) ?? 'normal'].name} først`}
                      onClick={() => setChosen({ ...chosen, [dg.id]: d })}
                    >
                      {ok ? '' : '🔒 '}
                      {DIFFICULTY[d].name}
                      {cleared(dg.id, d) ? ' ✓' : ''}
                    </button>
                  );
                })}
              </div>
              <small className="loot-line">
                Loot: minst <span style={{ color: RARITY_COLORS[def.minRarity] }}>{RARITY_NAMES[def.minRarity].toLowerCase()}</span>
                {def.itemLevelBonus > 0 ? `, +${def.itemLevelBonus} gjenstandsnivå` : ''}
                {def.extraDrops > 0 ? `, +${def.extraDrops} ekstra` : ''} · gull ×{def.gold}
              </small>
              {tooLow && <small className="warn">Dette blir tøft på ditt nivå.</small>}
              <button className="go" onClick={() => go(dg, pick)}>
                Gå inn ({def.name})
              </button>
            </div>
          );
        })}
      </div>
    </section>
  );
}
