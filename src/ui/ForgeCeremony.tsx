// The moment a weapon comes out of the forge (M25): three hammer blows with
// sparks, a flash in the weapon's rarity colour, then the reveal card with
// its stats, effects and how much stronger it is than what you had.

import { useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import { WEAPON_EFFECTS, effectProc, weaponPower } from '../core/hero/forgeQuality';
import { RARITY_COLORS, RARITY_NAMES, type Item } from '../core/hero/items';
import { formatMod, type StatKey } from '../core/hero/stats';
import { sfx } from '../game/sound';
import { Icon } from './icon';
import { itemSign } from './parts';

const BLOWS = 3;

export function ForgeCeremony({ item, before, onClose }: { item: Item; before: Item | null; onClose: () => void }) {
  const [phase, setPhase] = useState(0);
  const masterwork = (item.tags ?? []).includes('masterwork');
  const color = RARITY_COLORS[item.rarity];

  useEffect(() => {
    // Blows at 0.45 s intervals, then the flash and the reveal.
    const timers: number[] = [];
    for (let i = 1; i <= BLOWS; i++) {
      timers.push(
        window.setTimeout(() => {
          setPhase(i);
          sfx.click();
        }, i * 450),
      );
    }
    timers.push(
      window.setTimeout(() => {
        setPhase(BLOWS + 1);
        sfx.fanfare();
      }, (BLOWS + 1) * 450 + 150),
    );
    return () => timers.forEach((t) => window.clearTimeout(t));
  }, []);

  const revealed = phase > BLOWS;
  const gain = weaponPower(item) - weaponPower(before);

  return createPortal(
    <div className="forge-ceremony" onClick={revealed ? onClose : undefined} style={{ ['--rarity' as string]: color }}>
      {!revealed && (
        <div className="anvil-stage">
          <div className={`hammer ${phase > 0 ? `blow${phase}` : ''}`} key={phase}>
            <Icon sign="🔨" bare size={120} />
          </div>
          <div className="anvil"><Icon sign="⚒️" bare size={150} /></div>
          {phase > 0 && (
            <div className="sparks" key={`s${phase}`}>
              {Array.from({ length: 14 }, (_, i) => (
                <span key={i} style={{ ['--a' as string]: `${(i / 14) * 360}deg`, ['--d' as string]: `${40 + ((i * 37) % 50)}px` }} />
              ))}
            </div>
          )}
          <p className="forge-hint">Smeden slår …</p>
        </div>
      )}
      {revealed && (
        <div className={`reveal-card ${item.rarity} ${masterwork ? 'masterwork' : ''}`} onClick={(e) => e.stopPropagation()}>
          <div className="reveal-flash" />
          {masterwork && <div className="masterwork-banner">Mesterverk!</div>}
          <Icon sign={itemSign(item)} size={96} />
          <div className="reveal-rarity" style={{ color }}>
            {RARITY_NAMES[item.rarity]}
          </div>
          <h2 style={{ color }}>{item.name}</h2>
          <p className="dim small">Nivå {item.level} · smidd i din egen smie</p>
          <ul className="reveal-stats">
            {Object.entries(item.mods).map(([k, v]) => (
              <li key={k}>{formatMod(k as StatKey, v as number)}</li>
            ))}
          </ul>
          {(item.effects ?? []).map((e) => {
            const def = WEAPON_EFFECTS[e.id];
            const p = effectProc(e);
            if (!def || !p) return null;
            return (
              <div className="reveal-effect" key={e.id}>
                <b>
                  <Icon sign={def.icon} bare size={24} /> {def.name} {e.rank}
                </b>
                <small>
                  {def.text} ({Math.round(p.chance * 100)} % sjanse)
                </small>
              </div>
            );
          })}
          {before && (
            <p className={`reveal-gain ${gain > 0 ? 'up' : ''}`}>
              {gain > 0 ? `${gain} sterkere enn ${before.name}` : `Omtrent like sterkt som ${before.name}`}
            </p>
          )}
          <button className="primary" onClick={onClose}>
            Fantastisk!
          </button>
        </div>
      )}
    </div>,
    document.body,
  );
}
