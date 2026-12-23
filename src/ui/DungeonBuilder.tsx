// The dungeon builder: lay out rooms and stairs, place mobs one by one or in
// groups with their own noticing range, add traps and decoration, and try it.
// Seen from above; the game draws the walls, arches and ceilings itself.

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { CLASSES, TRAPS } from '../core/content';
import {
  AGGRO_DEFAULT, AGGRO_MAX, AGGRO_MIN, areasOf, DUNGEON_MARGIN, DUNGEON_SIZE, dungeonProblems, inRoom, makeRoom, MAX_DECOR, MAX_MOBS, MAX_TRAPS, newId, pillarSpots, readDungeon, RISE_MAX, roomAt, roomLevels,
  type Dungeon, type DungeonRoom,
} from '../core/dungeon/dungeon';
import { FORMS, NATURAL, outlinesOf, type FormId } from '../core/dungeon/outline';
import { DECOR, DECOR_IDS, PIECE_IDS, PIECES, TILESET_IDS, TILESETS, type DecorId, type PieceId, type TilesetId } from '../core/dungeon/tilesets';
import { MOB_IDS, mobDef, type MobId } from '../core/mobs';
import { CLASS_IDS, type ClassId, type Rotation, type Side4, type TrapId } from '../core/types';
import { portrait } from '../game/portraits';
import { drawIcon, Icon } from './icon';
import { painted, type PaintName } from '../game/textures';
import { assets } from '../game/assets';

type Tool =
  | { k: 'pick' }
  | { k: 'room'; piece: PieceId }
  | { k: 'mob'; mob: MobId }
  | { k: 'trap'; type: TrapId }
  | { k: 'decor'; piece: DecorId };
type Ref = { k: 'room' | 'mob' | 'trap' | 'decor'; id: string } | { k: 'start' | 'vault'; id: '' };
type Tab = 'rooms' | 'mobs' | 'traps' | 'decor';

const TRAP_LIST: TrapId[] = ['spikes', 'bear_trap', 'arrow_trap', 'flamethrower', 'slime', 'powder_barrel', 'hamster_wheel', 'trapdoor', 'barricade', 'bonus_chest'];
/** Signs in the icon sheet. */
const TRAP_SIGN: Record<string, string> = { spikes: '🪡', bear_trap: '🪤', arrow_trap: '➶', flamethrower: '🔥', slime: '🟢', powder_barrel: '💣', hamster_wheel: '☸', trapdoor: '⬚', barricade: '🧱', bonus_chest: '🎁' };
const DECOR_SIGN: Record<DecorId, string> = { kasser: '📦', toenner: '🛢', fakkel: 'ild', lykt: '🕯', tre: '🌲', busk: '🌿', stein: '🪨', ruin: '🏛', merke: '🗼', merke2: '🔣', krukke: '🏺', vaapen: '⚔', statue: '🗿', benk: '🪑', bord: '🍽', krystall: '💎', kiste: '⚰', bein: '🦴', teppe: '🟥', bod: '🎒', esse: '⚒️' };
const GROUP_COLORS = ['#ff8a5c', '#5cc8ff', '#c58aff', '#ffd45c', '#7be08a', '#ff7ab8', '#8fa8ff', '#e0b080'];
const FLOOR: Record<TilesetId, PaintName> = { solkloster: 'sol_floor', gruve: 'gruve_floor', krypt: 'krypt_floor', grotte: 'grotte_floor', skog: 'skog_grass', pyramide: 'pyr_floor', hav: 'hav_floor', isen: 'is_floor', slagg: 'lava_floor' };
const STAIR: Record<TilesetId, PaintName> = { solkloster: 'sol_stone', gruve: 'planks', krypt: 'krypt_stone', grotte: 'grotte_wall', skog: 'skog_rock', pyramide: 'pyr_stone', hav: 'hav_stone', isen: 'is_stone', slagg: 'lava_stone' };
const PER = 5;

export function emptyDungeon(): Dungeon {
  return {
    schema: 1, id: newId('d'), name: 'Min dungeon', tileset: 'solkloster', level: 30, timeLimit: 600,
    rooms: [makeRoom('forrom', 60, 120), makeRoom('gang', 64, 104)],
    groups: [], mobs: [], traps: [], decor: [], start: { x: 68, y: 128 }, vault: { x: 68, y: 122 },
  };
}

const clampRoom = (r: DungeonRoom): DungeonRoom => {
  const hi = DUNGEON_SIZE - DUNGEON_MARGIN;
  const w = Math.max(4, Math.min(hi - DUNGEON_MARGIN, Math.round(r.w))), h = Math.max(4, Math.min(hi - DUNGEON_MARGIN, Math.round(r.h)));
  return { ...r, w, h, x: Math.max(DUNGEON_MARGIN, Math.min(hi - w, Math.round(r.x))), y: Math.max(DUNGEON_MARGIN, Math.min(hi - h, Math.round(r.y))) };
};
const clampTile = (v: number) => Math.max(DUNGEON_MARGIN, Math.min(DUNGEON_SIZE - DUNGEON_MARGIN - 1, Math.floor(v)));

/** Pulls a room's edges to its neighbours' when they are close. */
function snap(r: DungeonRoom, others: DungeonRoom[]): DungeonRoom {
  let { x, y } = r;
  let bx = 2.5, by = 2.5;
  for (const o of others) {
    const overY = r.y < o.y + o.h + 1 && r.y + r.h > o.y - 1, overX = r.x < o.x + o.w + 1 && r.x + r.w > o.x - 1;
    if (overY) for (const q of [o.x + o.w, o.x - r.w]) if (Math.abs(r.x - q) < bx) { bx = Math.abs(r.x - q); x = q; }
    if (overX) for (const q of [o.y + o.h, o.y - r.h]) if (Math.abs(r.y - q) < by) { by = Math.abs(r.y - q); y = q; }
  }
  return { ...r, x, y };
}

export function DungeonBuilder({ initial, onSave, onTest, onClose }: { initial: Dungeon | null; onSave: (d: Dungeon) => void; onTest: (d: Dungeon, cls: ClassId | null) => void; onClose: () => void }) {
  const [d, setD] = useState<Dungeon>(() => (initial ? (readDungeon(initial) ?? emptyDungeon()) : emptyDungeon()));
  const [tool, setTool] = useState<Tool>({ k: 'pick' });
  const [tab, setTab] = useState<Tab>('rooms');
  const [sel, setSel] = useState<Ref[]>([]);
  const [group, setGroup] = useState<string | null>(null);
  const [cls, setCls] = useState<ClassId | null>(null);
  const [saved, setSaved] = useState(!!initial);
  const [, redraw] = useState(0);
  const past = useRef<Dungeon[]>([]);
  const future = useRef<Dungeon[]>([]);
  const canvas = useRef<HTMLCanvasElement>(null);
  const view = useRef({ x: 75, y: 75, z: 5, w: 0, h: 0 });
  const hover = useRef<{ x: number; y: number } | null>(null);
  const images = useRef(new Map<string, HTMLImageElement>());

  useEffect(() => assets.onReady(() => redraw((n) => n + 1)), []);

  const problems = useMemo(() => dungeonProblems(d), [d]);
  // The walls as they will stand in the game (a plan with rooms on top of each other has none yet).
  const shapes = useMemo(() => { try { return outlinesOf(areasOf(d), NATURAL.has(d.tileset)).outlines; } catch { return []; } }, [d]);
  const levels = useMemo(() => roomLevels(d), [d]);
  const colorOf = useCallback((id: string | null) => (id ? GROUP_COLORS[Math.max(0, d.groups.findIndex((g) => g.id === id)) % GROUP_COLORS.length]! : '#f4ead2'), [d.groups]);

  /** Every change goes through here, so it can be undone. */
  const change = useCallback((f: (p: Dungeon) => Dungeon, remember = true) => {
    setSaved(false);
    setD((p) => {
      const n = f(p);
      if (n === p) return p;
      if (remember) {
        past.current = [...past.current.slice(-60), p];
        future.current = [];
      }
      return n;
    });
  }, []);
  const undo = () => {
    const p = past.current.pop();
    if (p) { future.current.push(d); setD(p); setSel([]); }
  };
  const redo = () => {
    const n = future.current.pop();
    if (n) { past.current.push(d); setD(n); setSel([]); }
  };
  const isSel = (k: Ref['k'], id: string) => sel.some((s) => s.k === k && s.id === id);
  const remove = () => {
    if (sel.length === 0) return;
    const has = (k: Ref['k'], id: string) => isSel(k, id);
    change((p) => ({ ...p, rooms: p.rooms.filter((r) => !has('room', r.id)), mobs: p.mobs.filter((m) => !has('mob', m.id)), traps: p.traps.filter((t) => !has('trap', t.id)), decor: p.decor.filter((t) => !has('decor', t.id)) }));
    setSel([]);
  };

  // ------------------------------------------------------------ drawing
  const toMap = (px: number, py: number) => { const v = view.current; return { x: v.x + (px - v.w / 2) / v.z, y: v.y + (py - v.h / 2) / v.z }; };
  const picture = (url: string) => {
    let im = images.current.get(url);
    if (!im) {
      im = new Image();
      im.onload = () => redraw((n) => n + 1);
      im.src = url;
      images.current.set(url, im);
    }
    return im.complete && im.naturalWidth > 0 ? im : null;
  };

  const draw = useCallback(() => {
    const c = canvas.current;
    if (!c) return;
    const v = view.current, dpr = Math.min(2, window.devicePixelRatio || 1);
    v.w = c.clientWidth;
    v.h = c.clientHeight;
    if (c.width !== Math.round(v.w * dpr) || c.height !== Math.round(v.h * dpr)) { c.width = Math.round(v.w * dpr); c.height = Math.round(v.h * dpr); }
    const g = c.getContext('2d')!;
    g.setTransform(dpr, 0, 0, dpr, 0, 0);
    g.fillStyle = '#15121c';
    g.fillRect(0, 0, v.w, v.h);
    const X = (x: number) => v.w / 2 + (x - v.x) * v.z, Y = (y: number) => v.h / 2 + (y - v.y) * v.z;
    // Paper grid.
    g.strokeStyle = 'rgba(255,240,210,0.05)';
    g.lineWidth = 1;
    g.beginPath();
    for (let i = 0; i <= DUNGEON_SIZE; i += 10) { g.moveTo(X(i), Y(0)); g.lineTo(X(i), Y(DUNGEON_SIZE)); g.moveTo(X(0), Y(i)); g.lineTo(X(DUNGEON_SIZE), Y(i)); }
    g.stroke();
    g.strokeStyle = 'rgba(255,240,210,0.25)';
    g.strokeRect(X(DUNGEON_MARGIN), Y(DUNGEON_MARGIN), (DUNGEON_SIZE - 2 * DUNGEON_MARGIN) * v.z, (DUNGEON_SIZE - 2 * DUNGEON_MARGIN) * v.z);

    const pattern = (name: PaintName) => {
      const im = painted(name)?.image as CanvasImageSource | undefined;
      if (!im) return null;
      const p = g.createPattern(im, 'repeat');
      const k = (PER * v.z) / 1024;
      p?.setTransform(new DOMMatrix([k, 0, 0, k, X(0), Y(0)]));
      return p;
    };
    const floor = pattern(FLOOR[d.tileset]), steps = pattern(STAIR[d.tileset]);
    const wall = d.tileset === 'solkloster' ? '#e4cfa4' : d.tileset === 'gruve' ? '#8a7466' : '#8088a4';
    // Walls first, then floors over them: rooms that touch open into each other by themselves.
    const trace = (i: number, r: DungeonRoom) => {
      const pts = shapes[i]?.pts;
      g.beginPath();
      if (pts && pts.length > 2) { pts.forEach(([x, y], k) => (k ? g.lineTo(X(x), Y(y)) : g.moveTo(X(x), Y(y)))); g.closePath(); } else g.rect(X(r.x), Y(r.y), r.w * v.z + 0.5, r.h * v.z + 0.5);
    };
    g.lineJoin = 'round';
    d.rooms.forEach((r, i) => { trace(i, r); g.strokeStyle = wall; g.lineWidth = 1.8 * v.z; g.stroke(); });
    const lo = Math.min(0, ...levels), hi = Math.max(1, ...levels);
    d.rooms.forEach((r, i) => {
      g.save();
      trace(i, r);
      g.fillStyle = (r.rise ? steps : floor) ?? '#7a6a58';
      g.fill();
      g.strokeStyle = g.fillStyle;
      g.lineWidth = 0.8;
      g.stroke();
      g.clip();
      // Higher floors are lighter.
      const k = (levels[i]! - lo) / (hi - lo || 1);
      g.fillStyle = `rgba(${k > 0.5 ? '255,240,210' : '10,6,24'},${Math.abs(k - 0.5) * 0.42})`;
      g.fillRect(X(r.x), Y(r.y), r.w * v.z + 0.5, r.h * v.z + 0.5);
      if (r.rise) {
        const n = Math.round(r.rise * 2.2), side = r.up === 'E' || r.up === 'W';
        g.strokeStyle = 'rgba(0,0,0,0.4)';
        g.beginPath();
        for (let q = 1; q < n; q++) { const t = q / n; if (side) { g.moveTo(X(r.x + r.w * t), Y(r.y)); g.lineTo(X(r.x + r.w * t), Y(r.y + r.h)); } else { g.moveTo(X(r.x), Y(r.y + r.h * t)); g.lineTo(X(r.x + r.w), Y(r.y + r.h * t)); } }
        g.stroke();
        const cx = X(r.x + r.w / 2), cy = Y(r.y + r.h / 2), a = r.up === 'E' ? 0 : r.up === 'S' ? Math.PI / 2 : r.up === 'W' ? Math.PI : -Math.PI / 2, l = Math.min(r.w, r.h) * v.z * 0.34;
        g.save();
        g.translate(cx, cy);
        g.rotate(a);
        g.fillStyle = '#fff3cf';
        g.strokeStyle = 'rgba(0,0,0,0.6)';
        g.lineWidth = 2;
        g.beginPath();
        g.moveTo(l, 0); g.lineTo(0, l * 0.6); g.lineTo(0, l * 0.22); g.lineTo(-l, l * 0.22); g.lineTo(-l, -l * 0.22); g.lineTo(0, -l * 0.22); g.lineTo(0, -l * 0.6);
        g.closePath();
        g.stroke();
        g.fill();
        g.restore();
      }
      g.restore();
      for (const p of pillarSpots(r)) { if (roomAt(d, p.x, p.y)?.id !== r.id) continue; g.fillStyle = wall; g.strokeStyle = 'rgba(0,0,0,0.5)'; g.beginPath(); g.arc(X(p.x + 1), Y(p.y + 1), v.z, 0, 7); g.fill(); g.stroke(); }
      if (v.z > 3) {
        g.font = `600 ${Math.max(10, Math.min(15, v.z * 2.2))}px Inter, system-ui, sans-serif`;
        g.textAlign = 'left';
        g.textBaseline = 'top';
        g.lineWidth = 3;
        g.strokeStyle = 'rgba(0,0,0,0.75)';
        g.fillStyle = '#fff3cf';
        const label = `${PIECES[r.kind].name}${r.rise ? ` ${r.rise} m opp` : levels[i] ? ` · ${levels[i]! > 0 ? '+' : ''}${levels[i]} m` : ''}`;
        g.strokeText(label, X(r.x) + 5, Y(r.y) + 5);
        g.fillText(label, X(r.x) + 5, Y(r.y) + 5);
      }
    });
    g.lineWidth = 2;
    for (const p of d.decor) {
      const s = v.z * (p.piece === 'teppe' ? 2.4 : 1.7);
      drawIcon(g, DECOR_SIGN[p.piece], X(p.x + 0.5), Y(p.y + 0.5), s * 1.25);
      if (isSel('decor', p.id)) ring(g, X(p.x + 0.5), Y(p.y + 0.5), v.z * 1.3);
    }
    for (const t of d.traps) {
      const x = X(t.x + 0.5), y = Y(t.y + 0.5), s = Math.max(9, v.z * 1.05);
      g.globalAlpha = t.hidden ? 0.72 : 1;
      g.fillStyle = '#5a1f1a';
      g.strokeStyle = t.hidden ? '#ffb0a0' : '#ff6a4a';
      g.setLineDash(t.hidden ? [4, 3] : []);
      g.fillRect(x - s, y - s, s * 2, s * 2);
      g.strokeRect(x - s, y - s, s * 2, s * 2);
      g.setLineDash([]);
      drawIcon(g, TRAP_SIGN[t.type] ?? '🪤', x, y, s * 1.9);
      if (t.type === 'arrow_trap' || t.type === 'flamethrower' || t.type === 'hamster_wheel') { const a = (t.rotation * Math.PI) / 180; g.beginPath(); g.moveTo(x + Math.cos(a) * s, y + Math.sin(a) * s); g.lineTo(x + Math.cos(a) * s * 2.6, y + Math.sin(a) * s * 2.6); g.stroke(); }
      g.globalAlpha = 1;
      if (isSel('trap', t.id)) ring(g, x, y, s * 1.7);
    }
    // Noticing ranges of what's selected, or of the open group.
    const shown = d.mobs.filter((m) => isSel('mob', m.id) || (m.group && m.group === group));
    for (const m of shown) {
      const a = m.aggro ?? d.groups.find((q) => q.id === m.group)?.aggro ?? AGGRO_DEFAULT, col = colorOf(m.group);
      g.beginPath();
      g.arc(X(m.x + 0.5), Y(m.y + 0.5), a * v.z, 0, 7);
      g.fillStyle = `${col}14`;
      g.fill();
      g.strokeStyle = `${col}88`;
      g.lineWidth = 1.5;
      g.stroke();
    }
    // Lines that tie a group together.
    for (const q of d.groups) {
      const ms = d.mobs.filter((m) => m.group === q.id);
      if (ms.length < 2) continue;
      const cx = ms.reduce((s, m) => s + m.x + 0.5, 0) / ms.length, cy = ms.reduce((s, m) => s + m.y + 0.5, 0) / ms.length;
      g.strokeStyle = colorOf(q.id);
      g.lineWidth = 2;
      g.setLineDash(q.linked ? [] : [4, 5]);
      g.beginPath();
      for (const m of ms) { g.moveTo(X(cx), Y(cy)); g.lineTo(X(m.x + 0.5), Y(m.y + 0.5)); }
      g.stroke();
      g.setLineDash([]);
    }
    for (const m of d.mobs) {
      const def = mobDef(m.mob), x = X(m.x + 0.5), y = Y(m.y + 0.5), r = Math.max(9, v.z * (def.boss ? 2.6 : m.elite ? 1.9 : 1.45));
      const lost = !roomAt(d, m.x, m.y);
      const im = picture(portrait('mob', m.mob) || 'data:,');
      g.save();
      g.beginPath();
      g.arc(x, y, r, 0, 7);
      g.fillStyle = '#3a3448';
      g.fill();
      if (im) { g.clip(); g.drawImage(im, x - r, y - r, r * 2, r * 2); }
      g.restore();
      g.beginPath();
      g.arc(x, y, r, 0, 7);
      g.lineWidth = def.boss ? 4 : 3;
      g.strokeStyle = lost ? '#ff2a2a' : def.boss ? '#ffb347' : colorOf(m.group);
      g.stroke();
      if (isSel('mob', m.id)) ring(g, x, y, r + 5);
    }
    for (const [k, p, icon] of [['start', d.start, 'inngang'], ['vault', d.vault, 'lager']] as const) {
      const x = X(p.x + 0.5), y = Y(p.y + 0.5), r = Math.max(11, v.z * 1.8);
      g.beginPath(); g.arc(x, y, r, 0, 7); g.fillStyle = k === 'start' ? '#2f6a3a' : '#7a5a1c'; g.fill(); g.strokeStyle = '#fff3cf'; g.lineWidth = 2; g.stroke();
      drawIcon(g, icon, x, y, r * 1.8);
      if (isSel(k, '')) ring(g, x, y, r + 5);
    }
    // Selected room: outline and handles.
    for (const r of d.rooms) if (isSel('room', r.id)) {
      g.strokeStyle = '#ffe08a'; g.lineWidth = 3; g.strokeRect(X(r.x), Y(r.y), r.w * v.z, r.h * v.z);
      g.fillStyle = '#ffe08a';
      for (const [hx, hy] of handles(r)) g.fillRect(X(hx) - 6, Y(hy) - 6, 12, 12);
      g.font = '700 13px Inter, system-ui, sans-serif'; g.textAlign = 'center'; g.textBaseline = 'bottom';
      g.fillText(`${r.w} × ${r.h} m`, X(r.x + r.w / 2), Y(r.y) - 8);
    }
    // Ghost of what will be placed.
    const h = hover.current;
    if (h && tool.k !== 'pick') {
      g.globalAlpha = 0.55;
      if (tool.k === 'room') { const p = PIECES[tool.piece]; const q = snap({ ...makeRoom(tool.piece, Math.round(h.x - p.w / 2), Math.round(h.y - p.h / 2)) }, d.rooms); g.fillStyle = '#ffe08a'; g.fillRect(X(q.x), Y(q.y), q.w * v.z, q.h * v.z); }
      else { g.fillStyle = roomAt(d, Math.floor(h.x), Math.floor(h.y)) ? '#ffe08a' : '#ff4a3a'; g.beginPath(); g.arc(X(Math.floor(h.x) + 0.5), Y(Math.floor(h.y) + 0.5), v.z * 1.3, 0, 7); g.fill(); }
      g.globalAlpha = 1;
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [d, shapes, sel, group, tool, levels, colorOf]);

  useEffect(draw);
  // Show the whole plan at first.
  useEffect(() => {
    const c = canvas.current;
    if (!c) return;
    const x0 = Math.min(...d.rooms.map((r) => r.x)), x1 = Math.max(...d.rooms.map((r) => r.x + r.w)), y0 = Math.min(...d.rooms.map((r) => r.y)), y1 = Math.max(...d.rooms.map((r) => r.y + r.h));
    if (Number.isFinite(x0)) Object.assign(view.current, { x: (x0 + x1) / 2, y: (y0 + y1) / 2, z: Math.max(2, Math.min(9, Math.min(c.clientWidth / (x1 - x0 + 24), c.clientHeight / (y1 - y0 + 24)))) });
    draw();
    const on = () => draw();
    window.addEventListener('resize', on);
    return () => window.removeEventListener('resize', on);
    // Only once, when the builder opens.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // ------------------------------------------------------------ hands on the map
  const drag = useRef<{ kind: 'pan' | 'move' | 'size'; px: number; py: number; start: Dungeon; vx: number; vy: number; handle?: number; moved: boolean; carried?: Set<string> } | null>(null);
  const pinch = useRef(new Map<number, { x: number; y: number }>());

  const hit = (x: number, y: number): Ref | null => {
    const near = (q: { x: number; y: number }, r: number) => Math.hypot(q.x + 0.5 - x, q.y + 0.5 - y) < Math.max(r, 11 / view.current.z);
    for (let i = d.mobs.length - 1; i >= 0; i--) if (near(d.mobs[i]!, mobDef(d.mobs[i]!.mob).boss ? 2.6 : 1.5)) return { k: 'mob', id: d.mobs[i]!.id };
    if (near(d.start, 1.8)) return { k: 'start', id: '' };
    if (near(d.vault, 1.8)) return { k: 'vault', id: '' };
    for (let i = d.traps.length - 1; i >= 0; i--) if (near(d.traps[i]!, 1.1)) return { k: 'trap', id: d.traps[i]!.id };
    for (let i = d.decor.length - 1; i >= 0; i--) if (near(d.decor[i]!, 1.1)) return { k: 'decor', id: d.decor[i]!.id };
    const r = roomAt(d, Math.floor(x), Math.floor(y));
    return r ? { k: 'room', id: r.id } : null;
  };

  const place = (x: number, y: number) => {
    const tx = clampTile(x), ty = clampTile(y);
    if (tool.k === 'room') {
      const p = PIECES[tool.piece];
      const r = clampRoom(snap(makeRoom(tool.piece, Math.round(x - p.w / 2), Math.round(y - p.h / 2)), d.rooms));
      if (r.rise) r.up = guessUp(r, d.rooms);
      change((q) => ({ ...q, rooms: [...q.rooms, r] }));
      setSel([{ k: 'room', id: r.id }]);
      setTool({ k: 'pick' });
      return;
    }
    if (!roomAt(d, tx, ty)) return;
    if (tool.k === 'mob' && d.mobs.length < MAX_MOBS) {
      const boss = mobDef(tool.mob).boss;
      const m = { id: newId('m'), mob: tool.mob, x: tx, y: ty, group: boss ? null : group };
      change((q) => ({ ...q, mobs: [...(boss ? q.mobs.filter((o) => !mobDef(o.mob).boss) : q.mobs), m] }));
      setSel([{ k: 'mob', id: m.id }]);
      if (boss) setTool({ k: 'pick' });
    } else if (tool.k === 'trap' && d.traps.length < MAX_TRAPS) {
      const t = { id: newId('t'), type: tool.type, x: tx, y: ty, rotation: 0 as Rotation, hidden: false };
      change((q) => ({ ...q, traps: [...q.traps, t] }));
      setSel([{ k: 'trap', id: t.id }]);
    } else if (tool.k === 'decor' && d.decor.length < MAX_DECOR) {
      const t = { id: newId('p'), piece: tool.piece, x: tx, y: ty, rotation: 0 as Rotation };
      change((q) => ({ ...q, decor: [...q.decor, t] }));
      setSel([{ k: 'decor', id: t.id }]);
    }
  };

  const spot = (e: React.PointerEvent | React.WheelEvent) => { const b = canvas.current!.getBoundingClientRect(); return { px: e.clientX - b.left, py: e.clientY - b.top }; };

  const down = (e: React.PointerEvent) => {
    canvas.current!.setPointerCapture(e.pointerId);
    const { px, py } = spot(e), p = toMap(px, py);
    pinch.current.set(e.pointerId, { x: px, y: py });
    const base = { px, py, start: d, vx: view.current.x, vy: view.current.y, moved: false };
    if (e.button !== 0 || pinch.current.size > 1) { drag.current = { kind: 'pan', ...base }; return; }
    if (tool.k !== 'pick') { place(p.x, p.y); drag.current = null; return; }
    const one = sel.length === 1 && sel[0]!.k === 'room' ? d.rooms.find((r) => r.id === sel[0]!.id) : undefined;
    if (one) {
      const i = handles(one).findIndex(([hx, hy]) => Math.hypot(hx - p.x, hy - p.y) * view.current.z < 14);
      if (i >= 0) { drag.current = { kind: 'size', handle: i, ...base }; return; }
    }
    const h = hit(p.x, p.y);
    if (!h) { setSel([]); drag.current = { kind: 'pan', ...base }; return; }
    let next = sel;
    if (e.shiftKey) next = isSel(h.k, h.id) ? sel.filter((s) => !(s.k === h.k && s.id === h.id)) : [...sel, h];
    else if (!isSel(h.k, h.id)) next = [h];
    setSel(next);
    if (h.k === 'mob') setGroup(d.mobs.find((m) => m.id === h.id)?.group ?? null);
    // A room takes along what stands in it.
    const carried = new Set<string>();
    for (const s of next) if (s.k === 'room') {
      const r = d.rooms.find((q) => q.id === s.id);
      if (r) for (const q of [...d.mobs, ...d.traps, ...d.decor, { id: 'start', ...d.start }, { id: 'vault', ...d.vault }]) if (roomAt(d, q.x, q.y)?.id === r.id) carried.add(q.id);
    } else carried.add(s.id || s.k);
    drag.current = { kind: 'move', ...base, carried };
  };

  const move = (e: React.PointerEvent) => {
    const { px, py } = spot(e), p = toMap(px, py);
    hover.current = p;
    const known = pinch.current.get(e.pointerId);
    if (known && pinch.current.size === 2) {
      const [a, b] = [...pinch.current.values()] as [{ x: number; y: number }, { x: number; y: number }];
      const before = Math.hypot(a.x - b.x, a.y - b.y);
      known.x = px; known.y = py;
      zoomAt((a.x + b.x) / 2, (a.y + b.y) / 2, Math.hypot(a.x - b.x, a.y - b.y) / Math.max(1, before));
      return;
    }
    if (known) { known.x = px; known.y = py; }
    const g = drag.current;
    if (!g) { draw(); return; }
    const v = view.current, dx = (px - g.px) / v.z, dy = (py - g.py) / v.z;
    if (!g.moved && Math.hypot(px - g.px, py - g.py) < 4) return;
    if (!g.moved && g.kind !== 'pan') { past.current = [...past.current.slice(-60), g.start]; future.current = []; }
    g.moved = true;
    if (g.kind === 'pan') { v.x = g.vx - dx; v.y = g.vy - dy; draw(); return; }
    if (g.kind === 'size') {
      const id = sel[0]!.id, [hx, hy] = SIDES[g.handle!]!;
      change((q) => ({ ...q, rooms: q.rooms.map((r) => {
        if (r.id !== id) return r;
        const o = g.start.rooms.find((x) => x.id === id)!;
        const x0 = hx < 0 ? Math.min(o.x + o.w - 4, Math.round(o.x + dx)) : o.x, y0 = hy < 0 ? Math.min(o.y + o.h - 4, Math.round(o.y + dy)) : o.y;
        const x1 = hx > 0 ? Math.max(o.x + 4, Math.round(o.x + o.w + dx)) : o.x + o.w, y1 = hy > 0 ? Math.max(o.y + 4, Math.round(o.y + o.h + dy)) : o.y + o.h;
        return clampRoom({ ...o, x: x0, y: y0, w: x1 - x0, h: y1 - y0 });
      }) }), false);
      return;
    }
    let mx = Math.round(dx), my = Math.round(dy);
    const rooms = new Set(sel.filter((s) => s.k === 'room').map((s) => s.id));
    if (rooms.size === 1) {
      const o = g.start.rooms.find((r) => rooms.has(r.id));
      if (o) { const s = clampRoom(snap({ ...o, x: o.x + mx, y: o.y + my }, g.start.rooms.filter((r) => r.id !== o.id))); mx = s.x - o.x; my = s.y - o.y; }
    }
    const S = g.start, has = g.carried!;
    const go = <T extends { x: number; y: number }>(q: T): T => ({ ...q, x: clampTile(q.x + mx), y: clampTile(q.y + my) });
    change((q) => ({
      ...q,
      rooms: S.rooms.map((r) => (rooms.has(r.id) ? { ...r, x: r.x + mx, y: r.y + my } : r)),
      mobs: S.mobs.map((m) => (has.has(m.id) ? go(m) : m)),
      traps: S.traps.map((m) => (has.has(m.id) ? go(m) : m)),
      decor: S.decor.map((m) => (has.has(m.id) ? go(m) : m)),
      start: has.has('start') ? go(S.start) : S.start,
      vault: has.has('vault') ? go(S.vault) : S.vault,
    }), false);
  };
  const upEnd = (e: React.PointerEvent) => { pinch.current.delete(e.pointerId); drag.current = null; };
  const zoomAt = (px: number, py: number, f: number) => {
    const v = view.current, before = toMap(px, py);
    v.z = Math.max(1.6, Math.min(26, v.z * f));
    const after = toMap(px, py);
    v.x += before.x - after.x;
    v.y += before.y - after.y;
    draw();
  };
  useEffect(() => {
    const c = canvas.current!;
    const wheel = (e: WheelEvent) => { e.preventDefault(); const b = c.getBoundingClientRect(); zoomAt(e.clientX - b.left, e.clientY - b.top, e.deltaY > 0 ? 1 / 1.14 : 1.14); };
    c.addEventListener('wheel', wheel, { passive: false });
    const key = (e: KeyboardEvent) => {
      if ((e.target as HTMLElement).tagName === 'INPUT') return;
      if (e.key === 'Escape') { setTool({ k: 'pick' }); setSel([]); }
      else if (e.key === 'Delete' || e.key === 'Backspace') remove();
      else if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'z') { e.preventDefault(); if (e.shiftKey) redo(); else undo(); }
      else if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'y') { e.preventDefault(); redo(); }
      else if (e.key.toLowerCase() === 'r') turn();
    };
    window.addEventListener('keydown', key);
    return () => { c.removeEventListener('wheel', wheel); window.removeEventListener('keydown', key); };
  });

  const turn = () => {
    const spin = (r: Rotation) => ((r + 90) % 360) as Rotation;
    const order: Side4[] = ['N', 'E', 'S', 'W'];
    change((q) => ({
      ...q,
      rooms: q.rooms.map((r) => {
        if (!isSel('room', r.id)) return r;
        const cx = r.x + r.w / 2, cy = r.y + r.h / 2;
        return clampRoom({ ...r, w: r.h, h: r.w, x: Math.round(cx - r.h / 2), y: Math.round(cy - r.w / 2), ...(r.up ? { up: order[(order.indexOf(r.up) + 1) % 4]! } : {}) });
      }),
      traps: q.traps.map((t) => (isSel('trap', t.id) ? { ...t, rotation: spin(t.rotation) } : t)),
      decor: q.decor.map((t) => (isSel('decor', t.id) ? { ...t, rotation: spin(t.rotation) } : t)),
    }));
  };

  // ------------------------------------------------------------ panels
  const picked = <T extends { id: string }>(k: Ref['k'], list: T[]) => list.filter((q) => isSel(k, q.id));
  const rooms = picked('room', d.rooms), mobs = picked('mob', d.mobs), traps = picked('trap', d.traps), decor = picked('decor', d.decor);
  const setRooms = (f: (r: DungeonRoom) => DungeonRoom) => change((q) => ({ ...q, rooms: q.rooms.map((r) => (isSel('room', r.id) ? clampRoom(f(r)) : r)) }));
  const setMobs = (f: (m: Dungeon['mobs'][number]) => Dungeon['mobs'][number]) => change((q) => ({ ...q, mobs: q.mobs.map((m) => (isSel('mob', m.id) ? f(m) : m)) }));
  const open = d.groups.find((g) => g.id === group);
  const setOpen = (f: Partial<Dungeon['groups'][number]>) => change((q) => ({ ...q, groups: q.groups.map((g) => (g.id === group ? { ...g, ...f } : g)) }));
  const newGroup = (members: string[]) => {
    const g = { id: newId('g'), name: `Gruppe ${d.groups.length + 1}`, aggro: AGGRO_DEFAULT, linked: true };
    change((q) => ({ ...q, groups: [...q.groups, g], mobs: q.mobs.map((m) => (members.includes(m.id) && !mobDef(m.mob).boss ? { ...m, group: g.id } : m)) }));
    setGroup(g.id);
  };
  const save = () => { onSave(d); setSaved(true); };
  const leave = () => { if (saved || past.current.length === 0 || window.confirm('Du har endringer som ikke er lagret. Gå ut likevel?')) onClose(); };
  const slider = (label: string, value: number, min: number, max: number, unit: string, set: (v: number) => void) => (
    <label className="db-slider">
      <span>{label}</span>
      <b>{value} {unit}</b>
      <input type="range" min={min} max={max} value={value} onChange={(e) => set(Number(e.target.value))} />
    </label>
  );
  const facesOf = (set: TilesetId) => MOB_IDS.filter((id) => mobDef(id).faction === set);
  const factions = [d.tileset, ...TILESET_IDS.filter((t) => t !== d.tileset)];

  return (
    <div className="db">
      <header className="db-top">
        <button className="db-btn" onClick={leave}>Ut</button>
        <input className="db-name" value={d.name} maxLength={40} aria-label="Navn på dungeonen" onChange={(e) => change((q) => ({ ...q, name: e.target.value }))} />
        <div className="db-seg">
          {TILESET_IDS.map((t) => (
            <button key={t} className={d.tileset === t ? 'on' : ''} title={TILESETS[t].blurb} onClick={() => change((q) => ({ ...q, tileset: t }))}>{TILESETS[t].name}</button>
          ))}
        </div>
        <button className="db-btn" onClick={undo} disabled={past.current.length === 0} title="Ctrl+Z">Angre</button>
        <button className="db-btn" onClick={redo} disabled={future.current.length === 0} title="Ctrl+Y">Gjør om</button>
        <span className={`db-state ${problems.length ? 'bad' : 'ok'}`}>{problems.length ? problems[0] : 'Klar til å spilles'}</span>
        <select value={cls ?? ''} onChange={(e) => setCls((e.target.value || null) as ClassId | null)} aria-label="Klasse du prøver med">
          <option value="">Min egen helt</option>
          {CLASS_IDS.map((c) => <option key={c} value={c}>{CLASSES[c].name}, nivå 30</option>)}
        </select>
        <button className="db-btn go" disabled={problems.length > 0} onClick={() => { save(); onTest(d, cls); }}>Spill den</button>
        <button className="db-btn save" onClick={save}>{saved ? 'Lagret' : 'Lagre'}</button>
      </header>

      <aside className="db-left">
        <div className="db-tabs">
          {([['rooms', 'Rom'], ['mobs', 'Fiender'], ['traps', 'Feller'], ['decor', 'Pynt']] as const).map(([k, n]) => (
            <button key={k} className={tab === k ? 'on' : ''} onClick={() => { setTab(k); setTool({ k: 'pick' }); }}>{n}</button>
          ))}
        </div>
        <button className={`db-item wide ${tool.k === 'pick' ? 'on' : ''}`} onClick={() => setTool({ k: 'pick' })}><Icon sign="🖐" size={34} /><b>Velg og flytt</b></button>
        <div className="db-list">
          {tab === 'rooms' && PIECE_IDS.map((p) => {
            const q = PIECES[p];
            return (
              <button key={p} className={`db-item ${tool.k === 'room' && tool.piece === p ? 'on' : ''}`} onClick={() => setTool({ k: 'room', piece: p })}>
                <span className="db-plan" style={{ width: 8 + q.w * 0.55, height: 8 + q.h * 0.55 }}>{'rise' in q ? '⬆' : ''}</span>
                <b>{q.name}</b><small>{q.w} × {q.h} m</small>
              </button>
            );
          })}
          {tab === 'mobs' && factions.map((f) => (
            <div key={f} className="db-faction">
              <h4>{TILESETS[f].name}</h4>
              {facesOf(f).map((id) => {
                const m = mobDef(id);
                return (
                  <button key={id} title={m.blurb} className={`db-item face ${tool.k === 'mob' && tool.mob === id ? 'on' : ''} ${m.boss ? 'boss' : ''}`} onClick={() => setTool({ k: 'mob', mob: id })}>
                    <img src={portrait('mob', id) || undefined} alt="" /><b>{m.name}</b>
                  </button>
                );
              })}
            </div>
          ))}
          {tab === 'traps' && TRAP_LIST.map((t) => (
            <button key={t} title={TRAPS[t].description} className={`db-item ${tool.k === 'trap' && tool.type === t ? 'on' : ''}`} onClick={() => setTool({ k: 'trap', type: t })}>
              <span className="db-icon"><Icon sign={TRAP_SIGN[t] ?? '🪤'} size={42} /></span><b>{TRAPS[t].name}</b>
            </button>
          ))}
          {tab === 'decor' && DECOR_IDS.map((p) => (
            <button key={p} className={`db-item ${tool.k === 'decor' && tool.piece === p ? 'on' : ''}`} onClick={() => setTool({ k: 'decor', piece: p })}>
              <span className="db-icon"><Icon sign={DECOR_SIGN[p]} size={42} /></span><b>{DECOR[p].name}</b>
            </button>
          ))}
        </div>
      </aside>

      <main className="db-map">
        <canvas ref={canvas} className={tool.k === 'pick' ? '' : 'placing'} onPointerDown={down} onPointerMove={move} onPointerUp={upEnd} onPointerCancel={upEnd} onPointerLeave={() => { hover.current = null; draw(); }} onContextMenu={(e) => { e.preventDefault(); setTool({ k: 'pick' }); }} />
        <div className="db-hint">
          {tool.k === 'pick' ? 'Dra for å flytte · Shift+klikk velger flere · hjul zoomer · dra i tomrommet for å se deg om' : tool.k === 'mob' ? (open && !mobDef(tool.mob).boss ? `Klikk på gulvet. Går inn i «${open.name}».` : 'Klikk på gulvet. Fienden står alene.') : 'Klikk på kartet for å plassere. Høyreklikk avslutter.'}
        </div>
      </main>

      <aside className="db-right">
        {rooms.length > 0 && (
          <section>
            <h3>{rooms.length === 1 ? PIECES[rooms[0]!.kind].name : `${rooms.length} rom`}</h3>
            {rooms.length === 1 && <>
              {slider('Bredde', rooms[0]!.w, 4, 80, 'm', (v) => setRooms((r) => ({ ...r, w: v })))}
              {slider('Lengde', rooms[0]!.h, 4, 100, 'm', (v) => setRooms((r) => ({ ...r, h: v })))}
            </>}
            {!rooms.some((r) => r.kind === 'trapp') && (
              <label className="db-form"><span>Form</span>
                <select value={rooms.every((r) => (r.form ?? 'auto') === (rooms[0]!.form ?? 'auto')) ? rooms[0]!.form ?? 'auto' : ''} onChange={(e) => { const form = e.target.value as FormId; setRooms(({ form: _f, ...r }) => (form === 'auto' ? r : { ...r, form })); }}>
                  {(Object.keys(FORMS) as FormId[]).map((f) => <option key={f} value={f}>{FORMS[f]}</option>)}
                </select>
              </label>
            )}
            <p>Det som står utenfor veggene, flyttes inn i rommet når du spiller.</p>
            {slider('Takhøyde', rooms[0]!.ceiling, 4, 20, 'm', (v) => setRooms((r) => ({ ...r, ceiling: v })))}
            {rooms[0]!.rise ? <>
              {slider('Stiger', rooms[0]!.rise, 1, RISE_MAX, 'm', (v) => setRooms((r) => (r.rise ? { ...r, rise: v } : r)))}
              <div className="db-row"><span>Opp mot</span>{(['N', 'E', 'S', 'W'] as const).map((s) => <button key={s} className={`db-btn ${rooms[0]!.up === s ? 'on' : ''}`} onClick={() => setRooms((r) => (r.rise ? { ...r, up: s } : r))}>{{ N: '↑', E: '→', S: '↓', W: '←' }[s]}</button>)}</div>
              <p>Alt som ligger bak toppen av trappen, løftes av seg selv.</p>
            </> : (
              <label className="db-check"><input type="checkbox" checked={rooms[0]!.pillars} onChange={(e) => setRooms((r) => ({ ...r, pillars: e.target.checked }))} /> Søylerekker</label>
            )}
            <div className="db-row"><button className="db-btn" onClick={turn}>Snu (R)</button><button className="db-btn bad" onClick={remove}>Slett</button></div>
          </section>
        )}
        {mobs.length > 0 && (
          <section>
            <h3>{mobs.length === 1 ? mobDef(mobs[0]!.mob).name : `${mobs.length} fiender`}</h3>
            {mobs.length === 1 && <p>{mobDef(mobs[0]!.mob).blurb}</p>}
            {mobs.every((m) => !mobDef(m.mob).boss) && (
              <label className="db-field">Gruppe
                <select value={mobs.every((m) => m.group === mobs[0]!.group) ? (mobs[0]!.group ?? '') : '?'} onChange={(e) => { const v = e.target.value || null; setMobs((m) => ({ ...m, group: v })); setGroup(v); }}>
                  {!mobs.every((m) => m.group === mobs[0]!.group) && <option value="?">Flere</option>}
                  <option value="">Alene</option>
                  {d.groups.map((g) => <option key={g.id} value={g.id}>{g.name}</option>)}
                </select>
              </label>
            )}
            {mobs.length > 1 && <button className="db-btn go" onClick={() => newGroup(mobs.map((m) => m.id))}>Lag gruppe av disse</button>}
            {(mobs.length === 1 && !mobs[0]!.group) || mobs.some((m) => m.aggro !== undefined) ? (
              slider('Oppdager deg på', mobs[0]!.aggro ?? AGGRO_DEFAULT, AGGRO_MIN, AGGRO_MAX, 'm', (v) => setMobs((m) => ({ ...m, aggro: v })))
            ) : mobs[0]!.group ? <button className="db-btn" onClick={() => setMobs((m) => ({ ...m, aggro: open?.aggro ?? AGGRO_DEFAULT }))}>Egen oppdagelsesavstand</button> : null}
            {mobs[0]!.group && mobs[0]!.aggro !== undefined && <button className="db-btn" onClick={() => setMobs(({ aggro: _a, ...m }) => m)}>Bruk gruppens avstand</button>}
            {mobs.every((m) => !mobDef(m.mob).boss) && <label className="db-check"><input type="checkbox" checked={mobs.every((m) => m.elite)} onChange={(e) => setMobs(({ elite: _e, ...m }) => (e.target.checked ? { ...m, elite: true } : m))} /> Mektig (sterkere, blir i rommet sitt)</label>}
            <div className="db-row"><button className="db-btn bad" onClick={remove}>Slett</button></div>
          </section>
        )}
        {traps.length > 0 && (
          <section>
            <h3>{TRAPS[traps[0]!.type].name}</h3>
            <p>{TRAPS[traps[0]!.type].description}</p>
            {!TRAPS[traps[0]!.type].blocks && <label className="db-check"><input type="checkbox" checked={traps.every((t) => t.hidden)} onChange={(e) => change((q) => ({ ...q, traps: q.traps.map((t) => (isSel('trap', t.id) ? { ...t, hidden: e.target.checked } : t)) }))} /> Skjult (synes først på nært hold)</label>}
            <div className="db-row"><button className="db-btn" onClick={turn}>Snu (R)</button><button className="db-btn bad" onClick={remove}>Slett</button></div>
          </section>
        )}
        {decor.length > 0 && (
          <section><h3>{DECOR[decor[0]!.piece].name}</h3><div className="db-row"><button className="db-btn" onClick={turn}>Snu (R)</button><button className="db-btn bad" onClick={remove}>Slett</button></div></section>
        )}

        <section>
          <h3>Grupper</h3>
          <div className="db-groups">
            {d.groups.map((g) => (
              <button key={g.id} className={group === g.id ? 'on' : ''} onClick={() => { setGroup(group === g.id ? null : g.id); setSel(group === g.id ? [] : d.mobs.filter((m) => m.group === g.id).map((m) => ({ k: 'mob', id: m.id }) as Ref)); }}>
                <i style={{ background: colorOf(g.id) }} />{g.name}<small>{d.mobs.filter((m) => m.group === g.id).length} · {g.aggro} m</small>
              </button>
            ))}
          </div>
          {open && (
            <div className="db-open">
              <input value={open.name} maxLength={30} aria-label="Navn på gruppen" onChange={(e) => setOpen({ name: e.target.value })} />
              {slider('Gruppen oppdager deg på', open.aggro, AGGRO_MIN, AGGRO_MAX, 'm', (v) => setOpen({ aggro: v }))}
              <label className="db-check"><input type="checkbox" checked={open.linked} onChange={(e) => setOpen({ linked: e.target.checked })} /> Våkner én, våkner alle</label>
              <p>Velg en fiende til venstre og klikk på gulvet for å legge den til.</p>
              <button className="db-btn bad" onClick={() => { change((q) => ({ ...q, groups: q.groups.filter((g) => g.id !== open.id), mobs: q.mobs.filter((m) => m.group !== open.id) })); setGroup(null); setSel([]); }}>Slett gruppen og fiendene</button>
            </div>
          )}
          <button className="db-btn go" onClick={() => { newGroup([]); setTab('mobs'); setSel([]); }}>+ Ny gruppe</button>
        </section>

        <section>
          <h3>Regler</h3>
          {slider('Tidsgrense', Math.round(d.timeLimit / 60), 1, 30, 'min', (v) => change((q) => ({ ...q, timeLimit: v * 60 })))}
          {slider('Nivå når du øver med lånt helt', d.level, 1, 100, '', (v) => change((q) => ({ ...q, level: v })))}
          {problems.length > 0 && <ul className="db-problems">{problems.map((p) => <li key={p}>{p}</li>)}</ul>}
        </section>
      </aside>
    </div>
  );
}

const SIDES: [number, number][] = [[-1, -1], [0, -1], [1, -1], [1, 0], [1, 1], [0, 1], [-1, 1], [-1, 0]];
const handles = (r: DungeonRoom): [number, number][] => SIDES.map(([x, y]) => [r.x + (r.w * (x + 1)) / 2, r.y + (r.h * (y + 1)) / 2]);

/** A new stair climbs away from the room it was put against. */
function guessUp(r: DungeonRoom, others: DungeonRoom[]): Side4 {
  const touch = (x: number, y: number) => others.some((o) => inRoom(o, Math.floor(x), Math.floor(y)));
  const cx = r.x + r.w / 2, cy = r.y + r.h / 2;
  if (touch(cx, r.y + r.h + 0.5)) return 'N';
  if (touch(cx, r.y - 0.5)) return 'S';
  if (touch(r.x - 0.5, cy)) return 'E';
  if (touch(r.x + r.w + 0.5, cy)) return 'W';
  return 'N';
}

function ring(g: CanvasRenderingContext2D, x: number, y: number, r: number): void {
  g.beginPath();
  g.arc(x, y, r, 0, 7);
  g.strokeStyle = '#ffe08a';
  g.lineWidth = 3;
  g.stroke();
}
