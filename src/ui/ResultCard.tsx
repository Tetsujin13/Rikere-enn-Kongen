// The end of a raid: how it went, what you got, and on to the next.

import type { RaidResult } from '../app/raidRunner';
import { CLASSES } from '../core/content';
import { ABILITIES } from '../core/hero/abilities';
import type { HeroGains } from '../core/hero/hero';
import { MATERIALS, WEAPON_NODES, type MaterialDrops } from '../core/hero/weapons';
import type { ActiveQuest } from '../core/quests';
import { cardOf } from '../core/run/cards';
import { formatClock, formatTime } from '../game/hud';
import type { Profile } from '../meta/store';
import type { Reward } from '../meta/wallet';
import type { RaidPlan } from './App';
import { Icon } from './icon';
import { Crowns, Gold, ItemBox, MATERIAL_SIGN, Stars } from './parts';
import { placePicture } from './places';
import { MerchantPanel } from './TownScreen';

export type ServerCheck = { kind: 'offline' } | { kind: 'group'; leader: string } | { kind: 'checking' } | { kind: 'ok'; gold: number } | { kind: 'mismatch' } | { kind: 'failed'; message: string };

function CheckLine({ check }: { check: ServerCheck }) {
  switch (check.kind) {
    case 'offline':
      return null;
    case 'checking':
      return <p className="dim">Sjekker raidet på serveren …</p>;
    case 'ok':
      return <p className="ok">Registrert på nett</p>;
    case 'group':
      return <p className="dim">{check.leader} leverer gruppens raid. Belønningen kommer i sekken din.</p>;
    case 'mismatch':
      return <p className="bad">Serveren fikk et annet resultat. Det er serverens som teller.</p>;
    case 'failed':
      return <p className="bad">Ikke registrert på nett: {check.message}</p>;
  }
}

export function ResultCard({
  plan,
  result,
  opened,
  check,
  reward,
  gains = null,
  loot = null,
  merchant = null,
  profile,
  questsDone = [],
  onAgain,
  onBack,
}: {
  plan: RaidPlan;
  result: RaidResult;
  /** Your own dungeon just opened for the family. */
  opened: boolean;
  check: ServerCheck;
  reward: Reward | null;
  gains?: HeroGains | null;
  loot?: MaterialDrops | null;
  merchant?: { seed: number; raidId: string | null } | null;
  profile?: Profile;
  questsDone?: ActiveQuest[];
  onAgain: () => void;
  onBack: () => void;
}) {
  const o = result.outcome;
  const won = o.reachedTreasure;
  const heading = won ? 'Skatten er din!' : o.endReason === 'wipe' ? 'Bossen vant denne gangen' : o.endReason === 'bossOnly' ? 'Bossen falt, men skatten ble låst' : 'Tiden rant ut';
  const look = plan.castle.layout?.look;
  const things = [...(gains?.items ?? []), ...(loot?.weapons ?? [])];
  const mats = Object.entries(loot?.materials ?? {});
  const run = result.sim.heroes[result.sim.localHero]?.run;
  const cards = Object.entries(run?.cards ?? {}).flatMap(([id, rank]) => {
    const c = cardOf(id, { ...run!.cards, [id]: rank - 1 }, result.sim.loadout.bar);
    return c ? [{ id, rank, name: c.name, icon: c.icon }] : [];
  });
  const goal = (done: boolean, text: string) => (
    <li className={done ? 'done' : ''}>
      <Icon sign="stjerne" bare size={22} className={done ? '' : 'off'} />
      {text}
    </li>
  );

  return (
    <div className="screen-center">
      <div className={`result ${won ? 'won' : 'lost'}`}>
        <header className="poster" style={look ? { backgroundImage: `url(${placePicture(look)})` } : undefined}>
          <h1>{heading}</h1>
          <p>
            {plan.title} · {CLASSES[o.classId].name}
            {plan.hint && !plan.loadouts ? ` · ${plan.hint}` : ''}
          </p>
        </header>
        <div className="result-stars">
          <Stars n={o.stars} size={74} />
        </div>
        <div className="result-body">
          <section>
            <ul className="star-goals">
              {goal(o.reachedTreasure, 'Slo bossen og nådde skatten')}
              {goal(o.beatTarget, `Raskere enn ${formatClock(o.targetTimeMs)}`)}
              {goal(o.noDeaths, 'Ingen dødsfall')}
            </ul>
            <dl className="result-facts">
              <div>
                <dt>Tid</dt>
                <dd>{formatTime(o.timeMs)}</dd>
              </div>
              <div>
                <dt>Dødsfall</dt>
                <dd>{o.deaths}</dd>
              </div>
              <div>
                <dt>Nivå i raidet</dt>
                <dd>{run?.level ?? 0}</dd>
              </div>
            </dl>
            {cards.length > 0 && (
              <div className="result-cards">
                {cards.map((c) => (
                  <span key={c.id} title={`${c.name} ${c.rank}`}>
                    <Icon sign={c.icon} size={36} />
                    <b>{c.rank}</b>
                  </span>
                ))}
              </div>
            )}
          </section>
          <section>
            {check.kind !== 'checking' && reward && !reward.practice && (
              <p className="reward">
                <Gold n={`+${reward.gold}`} size={34} />
                {reward.crowns !== 0 && <Crowns n={`${reward.crowns > 0 ? '+' : ''}${reward.crowns}`} size={34} />}
              </p>
            )}
            {reward && reward.plunder > 0 && <p className="dim">{reward.plunder} av gullet lå i skattkammeret.</p>}
            {gains && gains.xp > 0 && (
              <p>
                +{gains.xp} erfaring{gains.levelAfter > gains.levelBefore && <b className="level-up"> Nivå {gains.levelAfter}! Nytt talentpoeng.</b>}
              </p>
            )}
            {things.length > 0 && (
              <div className="bag-grid">
                {things.map((it) => (
                  <ItemBox key={it.uid} item={it} size={58} />
                ))}
              </div>
            )}
            {mats.length > 0 && (
              <div className="mats">
                {mats.map(([id, n]) => (
                  <span key={id} title={MATERIALS[id]?.name}>
                    <Icon sign={MATERIAL_SIGN[id] ?? '🧺'} size={40} />
                    <b>{n}</b>
                  </span>
                ))}
              </div>
            )}
            {(loot?.plans.length ?? 0) > 0 && <p className="level-up">En tegning: {loot!.plans.map((id) => WEAPON_NODES[id]?.name).join(', ')}</p>}
            {(gains?.learnedNow.length ?? 0) > 0 && <p className="ok">Lærte for godt: {gains!.learnedNow.map((id) => ABILITIES[id]?.name ?? id).join(', ')}</p>}
            {questsDone.length > 0 && <p className="level-up">Oppdrag klart: {questsDone.map((q) => q.def.title).join(', ')}</p>}
            {opened && <p className="ok">Dungeonen din er åpen for familien. Tiden din er den de må slå.</p>}
            {plan.loadouts && <p className="dim">Øving med lånt helt gir ikke gull, erfaring eller utstyr.</p>}
            {!won && o.endReason !== 'bossOnly' && !plan.loadouts && <p className="dim">Gullet du plukket opp på veien beholder du.</p>}
            <CheckLine check={check} />
          </section>
        </div>
        {merchant && profile && <MerchantPanel profile={profile} seed={merchant.seed} raidId={merchant.raidId} />}
        <footer>
          <button className="btn go-in" onClick={onBack}>
            {plan.returnTo === 'builder' ? 'Tilbake til byggeplassen' : 'Til leiren'}
          </button>
          <button className="btn dim" onClick={onAgain}>
            En gang til
          </button>
        </footer>
      </div>
    </div>
  );
}
