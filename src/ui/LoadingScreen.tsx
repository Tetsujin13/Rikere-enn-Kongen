// The painted curtain while a dungeon is fetched: where you are going, and one
// piece of advice.

import { TILESETS } from '../core/dungeon/tilesets';
import type { RaidPlan } from './App';
import { placePicture } from './places';

const TIPS = [
  'Tab velger neste fiende. Skift + Tab går bakover.',
  'Hold begge museknappene for å løpe dit du ser.',
  'Røde ringer på gulvet betyr «ikke stå her».',
  'Skjoldbærere stopper det som kommer forfra. Gå rundt.',
  'Ta den som leger de andre først.',
  'En gruppe våkner sammen. Dra dem bort før du slår til.',
  'Feller tar fiendene også.',
  'Går du opp i nivå, velger du et kort. Tre like blir noe helt annet.',
  'Skatten låses når tiden er ute. Gullet på veien beholder du.',
  'Den lille prikken i gulvet blinker? Da er det en felle.',
];

export function LoadingScreen({ plan, progress }: { plan: RaidPlan; progress: number }) {
  const set = plan.castle.layout?.look;
  const tip = TIPS[Math.abs([...plan.title].reduce((n, c) => n + c.charCodeAt(0), 0)) % TIPS.length]!;
  return (
    <div className="loading-screen" style={set ? { backgroundImage: `url(${placePicture(set)})` } : undefined}>
      <div className="loading-plate">
        <h1>{plan.title}</h1>
        <p className="loading-blurb">{[plan.hint, set ? TILESETS[set].blurb : ''].filter(Boolean).join(' · ')}</p>
        <div className="loading-bar" role="progressbar" aria-valuenow={Math.round(progress * 100)} aria-valuemin={0} aria-valuemax={100}>
          <i style={{ width: `${Math.round(progress * 100)}%` }} />
        </div>
        <p className="loading-tip">{tip}</p>
      </div>
    </div>
  );
}
