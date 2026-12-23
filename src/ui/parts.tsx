// Small pieces every page uses.

import type { ReactNode } from 'react';
import { WEAPON_EFFECTS } from '../core/hero/forgeQuality';
import { ABILITIES } from '../core/hero/abilities';
import { RARITY_COLORS, RARITY_NAMES, SLOT_NAMES, type EquipSlot, type Item, type ItemSlot } from '../core/hero/items';
import { formatMod, type StatKey } from '../core/hero/stats';
import { CLASSES } from '../core/content';
import { Icon } from './icon';

export function Stars({ n, size = 18 }: { n: number; size?: number }) {
  return (
    <span className="star-row" role="img" aria-label={`${n} av 3 stjerner`}>
      {[1, 2, 3].map((i) => (
        <Icon key={i} sign="stjerne" bare size={size} className={i <= n ? '' : 'off'} />
      ))}
    </span>
  );
}

export function Gold({ n, size = 20 }: { n: number | string; size?: number }) {
  return (
    <span className="money">
      <Icon sign="🪙" bare size={size} />
      {n}
    </span>
  );
}
export function Crowns({ n, size = 20 }: { n: number | string; size?: number }) {
  return (
    <span className="money">
      <Icon sign="👑" bare size={size} />
      {n}
    </span>
  );
}

const SLOT_SIGN: Record<ItemSlot, string> = {
  weapon: 'slot-weapon', shield: 'slot-offhand', head: 'slot-head', neck: 'slot-neck', chest: 'slot-chest', arms: 'slot-arms', wrist: 'slot-wrist', waist: 'slot-waist', legs: 'slot-legs', feet: 'slot-feet', ring: 'slot-ring', trinket: 'slot-trinket',
};
export const slotSign = (s: ItemSlot): string => SLOT_SIGN[s];
export const itemSign = (i: Pick<Item, 'slot' | 'classId'>): string => (i.slot === 'weapon' && i.classId ? `arm-${i.classId}` : SLOT_SIGN[i.slot]);
export const slotNameOf = (i: Pick<Item, 'slot'>): string => (i.slot === 'weapon' ? 'Våpen' : i.slot === 'shield' ? 'Skjold' : SLOT_NAMES[i.slot === 'ring' ? 'ring1' : i.slot === 'trinket' ? 'trinket1' : (i.slot as EquipSlot)]);

export const MATERIAL_SIGN: Record<string, string> = { snot: '🤧', bone: '🦴', scrap: '⛓️', hair: '🦁', ember: '🔥', powder: '🧨', herb: '🌿', crystal: '💎', crown_shard: '👑', slime_core: '🟢', ash_heart: '🖤', kings_gold: '💰' };

/** An item in its frame, with everything it does on a card when you point at it. */
export function ItemBox({ item, empty, size = 54, selected, compare, onClick, onContext, children }: { item?: Item | null; empty?: ItemSlot; size?: number; selected?: boolean; compare?: Item | null; onClick?: () => void; onContext?: () => void; children?: ReactNode }) {
  return (
    <button
      type="button"
      className={`item-box ${item ? `q-${item.rarity}` : 'empty'} ${selected ? 'sel' : ''}`}
      style={{ width: size, height: size }}
      aria-label={item?.name ?? 'Tom plass'}
      onClick={onClick}
      onContextMenu={(e) => {
        if (!onContext) return;
        e.preventDefault();
        onContext();
      }}
    >
      <Icon sign={item ? itemSign(item) : slotSign(empty ?? 'weapon')} tile={item ? 'plain' : 'steel'} size={size - 12} />
      {item && <span className="tip"><ItemCard item={item} />{compare && compare.uid !== item.uid && <><em>På deg nå</em><ItemCard item={compare} /></>}</span>}
      {children}
    </button>
  );
}

export function ItemName({ item }: { item: Item }) {
  return <b style={{ color: RARITY_COLORS[item.rarity] }}>{item.name}</b>;
}

export function ItemCard({ item }: { item: Item }) {
  const tags = item.tags ?? [];
  return (
    <span className="item-card">
      <ItemName item={item} />
      <small className="dim">
        {RARITY_NAMES[item.rarity]} {slotNameOf(item).toLowerCase()} · nivå {item.level}
        {item.classId ? ` · ${CLASSES[item.classId].name}` : ''}
        {tags.includes('masterwork') ? ' · mesterverk' : tags.includes('forged') ? ' · smidd' : ''}
      </small>
      {Object.entries(item.mods).map(([k, v]) => (
        <small key={k} className="mod">
          {formatMod(k as StatKey, v as number)}
        </small>
      ))}
      {(item.effects ?? []).map((e) => (
        <small key={e.id} className="fx">
          <Icon sign={WEAPON_EFFECTS[e.id]?.icon ?? '✨'} bare size={18} /> {WEAPON_EFFECTS[e.id]?.name} {e.rank}: {WEAPON_EFFECTS[e.id]?.text}
        </small>
      ))}
      {item.teaches.length > 0 && <small className="teaches">Lærer deg {item.teaches.map((id) => ABILITIES[id]?.name ?? id).join(' og ')}</small>}
    </span>
  );
}

export function Panel({ title, side, className = '', children }: { title?: ReactNode; side?: ReactNode; className?: string; children: ReactNode }) {
  return (
    <section className={`panel ${className}`}>
      {(title || side) && (
        <header className="panel-head">
          <h2>{title}</h2>
          {side}
        </header>
      )}
      {children}
    </section>
  );
}

export function Tabs<T extends string>({ value, onChange, list }: { value: T; onChange: (t: T) => void; list: readonly (readonly [T, string, string?])[] }) {
  return (
    <nav className="tabs">
      {list.map(([id, name, sign]) => (
        <button key={id} className={value === id ? 'on' : ''} onClick={() => onChange(id)}>
          {sign && <Icon sign={sign} bare size={26} />}
          {name}
        </button>
      ))}
    </nav>
  );
}

export function Bar({ value, max, text, className = '' }: { value: number; max: number; text?: string; className?: string }) {
  return (
    <div className={`bar ${className}`}>
      <i style={{ width: `${Math.max(0, Math.min(100, (value / Math.max(1, max)) * 100))}%` }} />
      {text && <span>{text}</span>}
    </div>
  );
}

/** A short word from the game; tap it away. */
export function Note({ text, onClose }: { text: string | null; onClose: () => void }) {
  return text ? (
    <button className="note" onClick={onClose}>
      {text}
    </button>
  ) : null;
}
