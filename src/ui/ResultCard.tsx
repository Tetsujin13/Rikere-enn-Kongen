import type { RaidResult } from '../app/raidRunner';
import { CLASSES } from '../core/content';
import { formatClock, formatTime } from '../game/hud';
import type { RaidPlan } from './App';
import type { Reward } from '../meta/wallet';
import type { HeroGains } from '../core/hero/hero';
import { ABILITIES } from '../core/hero/abilities';
import { RARITY_COLORS } from '../core/hero/items';
import { MATERIALS, WEAPON_NODES, type MaterialDrops } from '../core/hero/weapons';
import { MerchantPanel } from './TownScreen';
import type { Profile } from '../meta/store';
import type { ActiveQuest } from '../core/quests';

function LootLine({ loot }: { loot: MaterialDrops | null }) {
  if (!loot) return null;
  const mats = Object.entries(loot.materials);
  if (mats.length === 0 && loot.weapons.length === 0 && loot.plans.length === 0) return null;
  return (
    <div className="gains">
      {mats.length > 0 && <p>Materialer: {mats.map(([id, n]) => `${n} × ${MATERIALS[id]?.name ?? id}`).join(', ')}</p>}
      {loot.weapons.length > 0 && (
        <p>
          Våpen:{' '}
          {loot.weapons.map((w) => (
            <span key={w.uid} style={{ color: RARITY_COLORS[w.rarity] }}>
              {w.name}{' '}
            </span>
          ))}
        </p>
      )}
      {loot.plans.length > 0 && <p className="level-up">En tegning! {loot.plans.map((id) => WEAPON_NODES[id]?.name).join(', ')}</p>}
    </div>
  );
}

function GainsLine({ gains }: { gains: HeroGains | null }) {
  if (!gains || (gains.xp === 0 && gains.items.length === 0)) return null;
  return (
    <div className="gains">
      <p>
        +{gains.xp} erfaring
        {gains.levelAfter > gains.levelBefore && <b className="level-up"> · Nivå {gains.levelAfter}! Nytt talentpoeng.</b>}
      </p>
      {gains.learnedNow.length > 0 && <p className="learned">Lærte for godt: {gains.learnedNow.map((id) => ABILITIES[id]?.name ?? id).join(', ')}</p>}
      {gains.items.length > 0 && (
        <p>
          Fant:{' '}
          {gains.items.map((it, i) => (
            <span key={it.uid} style={{ color: RARITY_COLORS[it.rarity] }}>
              {i > 0 ? ', ' : ''}
              {it.name}
            </span>
          ))}
        </p>
      )}
    </div>
  );
}

export type ServerCheck = { kind: 'offline' } | { kind: 'group'; leader: string } | { kind: 'checking' } | { kind: 'ok'; gold: number } | { kind: 'mismatch' } | { kind: 'failed'; message: string };

function CheckLine({ check }: { check: ServerCheck }) {
  switch (check.kind) {
    case 'offline':
      return null;
    case 'checking':
      return <p className="check checking">Sjekker raidet på serveren …</p>;
    case 'ok':
      return <p className="check ok">✔ Registrert på nett</p>;
    case 'group':
      return <p className="check checking">{check.leader} leverer gruppens raid til serveren. Belønningen kommer i sekken din.</p>;
    case 'mismatch':
      return <p className="check bad">Serveren fikk et annet resultat. Det er serverens som teller.</p>;
    case 'failed':
      return <p className="check bad">Ikke registrert på nett: {check.message}</p>;
  }
}

function RewardLine({ reward, check }: { reward: Reward | null; check: ServerCheck }) {
  if (check.kind === 'checking') return null;
  if (!reward) return null;
  if (reward.practice) return <p className="reward dim">Øvingsrunde – du har brukt opp gullforsøkene på dette slottet i dag.</p>;
  return (
    <p className="reward">
      <span className="gold">+{reward.gold} gull</span>
      {reward.plunder > 0 && <span className="dim"> (hvorav {reward.plunder} fra skattkammeret)</span>}
      {reward.crowns !== 0 && <span className="crowns"> · {reward.crowns > 0 ? '+' : ''}{reward.crowns} 👑</span>}
    </p>
  );
}

export function ResultCard({
  plan,
  result,
  validated,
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
  validated: boolean;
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
  const star = (on: boolean) => <span className={on ? 'on' : 'off'}>★</span>;
  const item = (done: boolean, text: string) => (
    <li className={done ? 'done' : ''}>
      {done ? '✔' : '✘'} {text}
    </li>
  );

  let heading = won ? 'Skattkammeret er ditt!' : o.endReason === 'wipe' ? 'Bossen vant denne gangen' : o.endReason === 'bossOnly' ? 'Bossen er slått, men skatten ble låst' : 'Tiden rant ut';
  if (plan.mode === 'validate') heading = validated ? 'Slottet er live!' : won ? 'Slottet ble endret underveis' : 'Ikke validert ennå';
  if (plan.mode === 'test') heading = won ? 'Testen gikk bra' : 'Testen ble for vanskelig';

  return (
    <div className="screen-center">
      <div className="card">
        <h2>{heading}</h2>
        <p>
          {CLASSES[o.classId].name} · {plan.title}
          {o.monsterLevel > 1 ? ` · monsternivå ${o.monsterLevel}` : ''}
        </p>
        {o.endReason === 'wipe' && <p className="dim">Du døde i bossrommet etter at porten ble låst. Raidet må startes på nytt fra inngangen.</p>}
        {o.endReason === 'bossOnly' && <p className="dim">Tiden var ute, men du ga deg ikke! Du får bossens bytte, men ikke skatten.</p>}
        {plan.mode === 'raid' && (
          <>
            <div className="stars">
              {star(o.stars >= 1)}
              {star(o.stars >= 2)}
              {star(o.stars >= 3)}
            </div>
            <ul className="star-list">
              {item(o.reachedTreasure, 'Beseiret sluttbossen og nådde skatten innen tidsgrensen')}
              {item(o.beatTarget, `${plan.loadouts ? 'Slo måltiden' : 'Slo eierens tid'} (${formatClock(o.targetTimeMs)})`)}
              {item(o.noDeaths, 'Ingen dødsfall')}
            </ul>
          </>
        )}
        {plan.mode === 'validate' && (
          <p>
            {validated
              ? `Din tid, ${formatTime(o.timeMs)}, er nå målet andre må slå. Monstre du ikke drepte sover når andre raider.`
              : won
                ? 'Lagre og valider på nytt.'
                : 'Du må klare ditt eget slott før andre kan raide det. Prøv igjen, eller gjør det litt lettere.'}
          </p>
        )}
        {plan.mode === 'test' && <p>Testløp teller ikke. Bruk «Valider» når slottet er klart.</p>}
        <div className="result-grid">
          <div>
            <b>{formatTime(o.timeMs)}</b>tid
          </div>
          <div>
            <b>{o.roomGold}</b>gull
          </div>
          <div>
            <b>{o.deaths}</b>døde
          </div>
        </div>
        <RewardLine reward={reward} check={check} />
        <GainsLine gains={gains} />
        <LootLine loot={loot} />
        {questsDone.length > 0 && <p className="level-up">📜 Oppdrag fullført: {questsDone.map((q) => q.def.title).join(', ')} – hent belønningen under Oppdrag.</p>}
        {merchant && profile && <MerchantPanel profile={profile} seed={merchant.seed} raidId={merchant.raidId} />}
        {plan.mode === 'raid' && !plan.recordKey?.startsWith('ai:') && !plan.recordKey?.startsWith('castle:') && <p className="dim small">{plan.loadouts ? 'Øving med lånt helt – ingen gull, erfaring eller utstyr.' : 'Øvingsslott – ingen gull.'}</p>}
        <CheckLine check={check} />
        <button className="primary" onClick={onAgain}>
          {plan.mode === 'validate' && validated ? 'Valider på nytt' : 'Prøv igjen'}
        </button>
        <button className="secondary" onClick={onBack}>
          {plan.returnTo === 'editor' ? 'Tilbake til byggeren' : 'Hjem'}
        </button>
      </div>
    </div>
  );
}
