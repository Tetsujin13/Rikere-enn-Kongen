import type { RaidResult } from '../app/raidRunner';
import { CLASSES } from '../core/content';
import { formatClock, formatTime } from '../game/hud';
import type { RaidPlan } from './App';

export type ServerCheck = { kind: 'offline' } | { kind: 'checking' } | { kind: 'ok'; gold: number } | { kind: 'mismatch' } | { kind: 'failed'; message: string };

function CheckLine({ check }: { check: ServerCheck }) {
  switch (check.kind) {
    case 'offline':
      return null;
    case 'checking':
      return <p className="check checking">Sjekker raidet på serveren …</p>;
    case 'ok':
      return <p className="check ok">✔ Registrert på nett{check.gold > 0 ? ` · +${check.gold} gull` : ''}</p>;
    case 'mismatch':
      return <p className="check bad">Serveren fikk et annet resultat. Det er serverens som teller.</p>;
    case 'failed':
      return <p className="check bad">Ikke registrert på nett: {check.message}</p>;
  }
}

export function ResultCard({ plan, result, validated, check, onAgain, onBack }: { plan: RaidPlan; result: RaidResult; validated: boolean; check: ServerCheck; onAgain: () => void; onBack: () => void }) {
  const o = result.outcome;
  const won = o.reachedTreasure;
  const star = (on: boolean) => <span className={on ? 'on' : 'off'}>★</span>;
  const item = (done: boolean, text: string) => (
    <li className={done ? 'done' : ''}>
      {done ? '✔' : '✘'} {text}
    </li>
  );

  let heading = won ? 'Skattkammeret er ditt!' : 'Tiden rant ut';
  if (plan.mode === 'validate') heading = validated ? 'Slottet er live!' : won ? 'Slottet ble endret underveis' : 'Ikke validert ennå';
  if (plan.mode === 'test') heading = won ? 'Testen gikk bra' : 'Testen ble for vanskelig';

  return (
    <div className="screen-center">
      <div className="card">
        <h2>{heading}</h2>
        <p>
          {CLASSES[o.classId].name} · {plan.title}
        </p>
        {plan.mode === 'raid' && (
          <>
            <div className="stars">
              {star(o.stars >= 1)}
              {star(o.stars >= 2)}
              {star(o.stars >= 3)}
            </div>
            <ul className="star-list">
              {item(o.reachedTreasure, 'Beseiret sluttbossen og nådde skatten innen tidsgrensen')}
              {item(o.beatTarget, `Slo eierens tid (${formatClock(o.targetTimeMs)})`)}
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
