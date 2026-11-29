// Canvas drawing for the castle editor: a clear top-down plan, not the 3D view.

import { buildCastleMap, Tile, type CastleMap } from '../core/castleMap';
import { ELITE, MONSTERS, TRAPS } from '../core/content';
import { CELL_TILES } from '../core/rooms';
import { isBossId, type Castle, type MonsterId, type Placement, type RoomInstance, type TrapId } from '../core/types';
import { doorLaneTiles, localToRoom, roomTiles } from '../core/building';

export const TILE_COLORS: Record<number, string> = {
  [Tile.Floor]: '#9a7652',
  [Tile.Wall]: '#2a1f18',
  [Tile.Pillar]: '#5e4d3c',
  [Tile.Vault]: '#f2c14e',
  [Tile.Pit]: '#07050a',
  [Tile.Table]: '#6b4423',
};

export const MONSTER_STYLE: Record<MonsterId, { color: string; label: string }> = {
  snotling: { color: '#7cc35a', label: 'Sn' },
  skeleton_archer: { color: '#e9e2cf', label: 'Sk' },
  troll: { color: '#7f8f6a', label: 'Tr' },
  shaman: { color: '#8e5bc2', label: 'Sj' },
  bomb_beetle: { color: '#3a3533', label: 'Bb' },
  shield_guard: { color: '#8f98a3', label: 'Sv' },
  fire_imp: { color: '#d9452b', label: 'Im' },
  mimic: { color: '#9a6a34', label: 'Mi' },
  troll_chieftain: { color: '#5c7a48', label: 'TH' },
  snot_king: { color: '#5aa33a', label: 'SK' },
  fire_witch: { color: '#a8321f', label: 'IH' },
};

export const TRAP_STYLE: Record<TrapId, { color: string; label: string }> = {
  spikes: { color: '#c9ced6', label: 'Pi' },
  flamethrower: { color: '#ff7a1a', label: 'Fl' },
  slime: { color: '#8fd14f', label: 'Sl' },
  barricade: { color: '#8a5a2b', label: 'Ba' },
  hamster_wheel: { color: '#d9a066', label: 'Hj' },
  arrow_trap: { color: '#8a8178', label: 'Pf' },
  bear_trap: { color: '#9aa0a8', label: 'Bj' },
  powder_barrel: { color: '#d93a2b', label: 'Kt' },
  bonus_chest: { color: '#f2c14e', label: 'Bk' },
};

export const DIRECTIONAL: readonly TrapId[] = ['flamethrower', 'arrow_trap', 'hamster_wheel'];

export interface View {
  ox: number;
  oy: number;
  scale: number;
}

function drawTiles(ctx: CanvasRenderingContext2D, map: CastleMap, x0: number, y0: number, w: number, h: number, view: View): void {
  for (let y = y0; y < y0 + h; y++) {
    for (let x = x0; x < x0 + w; x++) {
      const t = map.tiles[y * map.width + x] as number;
      if (map.roomOf[y * map.width + x] === -1) continue;
      ctx.fillStyle = TILE_COLORS[t] ?? '#000';
      ctx.fillRect(view.ox + (x - x0) * view.scale, view.oy + (y - y0) * view.scale, view.scale + 0.5, view.scale + 0.5);
    }
  }
}

function drawMarker(ctx: CanvasRenderingContext2D, cx: number, cy: number, r: number, p: Pick<Placement, 'kind'> & { type: MonsterId | TrapId; elite?: boolean; rotation?: number }, labels: boolean): void {
  const isMonster = p.kind === 'monster';
  const style = isMonster ? MONSTER_STYLE[p.type as MonsterId] : TRAP_STYLE[p.type as TrapId];
  const boss = isMonster && isBossId(p.type as MonsterId);
  const radius = boss ? r * 1.25 : r;
  ctx.beginPath();
  if (isMonster) ctx.arc(cx, cy, radius, 0, Math.PI * 2);
  else ctx.roundRect(cx - radius, cy - radius, radius * 2, radius * 2, radius * 0.3);
  ctx.fillStyle = style.color;
  ctx.fill();
  ctx.lineWidth = Math.max(1, r * 0.15);
  ctx.strokeStyle = boss || p.elite ? '#f2c14e' : 'rgba(0,0,0,0.6)';
  if (boss || p.elite) ctx.lineWidth = Math.max(2, r * 0.3);
  ctx.stroke();
  if (labels && r >= 8) {
    ctx.fillStyle = ['#e9e2cf', '#c9ced6', '#f2c14e', '#8fd14f', '#d9a066'].includes(style.color) ? '#1b1410' : '#fff7e6';
    ctx.font = `700 ${Math.round(r * 0.9)}px Trebuchet MS, sans-serif`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(style.label, cx, cy + 1);
  }
  if (!isMonster && DIRECTIONAL.includes(p.type as TrapId)) {
    // Arrow showing which way the trap faces (east before rotation).
    const a = ((p.rotation ?? 0) * Math.PI) / 180;
    ctx.save();
    ctx.translate(cx, cy);
    ctx.rotate(a);
    ctx.beginPath();
    ctx.moveTo(radius * 1.05, 0);
    ctx.lineTo(radius * 1.7, 0);
    ctx.moveTo(radius * 1.45, -radius * 0.3);
    ctx.lineTo(radius * 1.75, 0);
    ctx.lineTo(radius * 1.45, radius * 0.3);
    ctx.strokeStyle = '#ffd56b';
    ctx.lineWidth = Math.max(1.5, r * 0.18);
    ctx.stroke();
    ctx.restore();
  }
}

/** Whole castle on the 6 × 6 macro grid. */
export function drawCastle(ctx: CanvasRenderingContext2D, castle: Castle, view: View, selected: string | null, hoverCell: { x: number; y: number } | null): CastleMap {
  const map = buildCastleMap(castle);
  const cellPx = CELL_TILES * view.scale;
  ctx.fillStyle = '#140f0c';
  ctx.fillRect(view.ox, view.oy, cellPx * 6, cellPx * 6);
  // Empty cells.
  ctx.setLineDash([4, 4]);
  ctx.strokeStyle = 'rgba(242,193,78,0.18)';
  ctx.lineWidth = 1;
  for (let cy = 0; cy < 6; cy++) for (let cx = 0; cx < 6; cx++) ctx.strokeRect(view.ox + cx * cellPx + 2, view.oy + cy * cellPx + 2, cellPx - 4, cellPx - 4);
  ctx.setLineDash([]);
  if (hoverCell) {
    ctx.fillStyle = 'rgba(242,193,78,0.12)';
    ctx.fillRect(view.ox + hoverCell.x * cellPx, view.oy + hoverCell.y * cellPx, cellPx, cellPx);
  }
  drawTiles(ctx, map, 0, 0, map.width, map.height, view);
  const r = Math.max(2.5, view.scale * 0.45);
  for (const m of map.monsters) drawMarker(ctx, view.ox + m.pos.x * view.scale, view.oy + m.pos.y * view.scale, r, { kind: 'monster', type: m.type, elite: m.elite }, false);
  for (const t of map.traps) drawMarker(ctx, view.ox + (t.tile.x + 0.5) * view.scale, view.oy + (t.tile.y + 0.5) * view.scale, r * 0.8, { kind: 'trap', type: t.type }, false);
  // Room outlines and names.
  for (const room of castle.rooms) {
    const size = roomTiles(room);
    const x = view.ox + room.cell.x * cellPx;
    const y = view.oy + room.cell.y * cellPx;
    ctx.strokeStyle = room.id === selected ? '#f2c14e' : 'rgba(255,247,230,0.25)';
    ctx.lineWidth = room.id === selected ? 3 : 1;
    ctx.strokeRect(x + 1, y + 1, size.w * view.scale - 2, size.h * view.scale - 2);
  }
  return map;
}

/** One room, zoomed in, with door lanes and placements. */
export function drawRoom(ctx: CanvasRenderingContext2D, castle: Castle, room: RoomInstance, view: View, selectedPlacement: string | null): void {
  const map = buildCastleMap(castle);
  const size = roomTiles(room);
  const x0 = room.cell.x * CELL_TILES;
  const y0 = room.cell.y * CELL_TILES;
  ctx.fillStyle = '#140f0c';
  ctx.fillRect(view.ox, view.oy, size.w * view.scale, size.h * view.scale);
  drawTiles(ctx, map, x0, y0, size.w, size.h, view);
  // Grid lines.
  ctx.strokeStyle = 'rgba(0,0,0,0.25)';
  ctx.lineWidth = 1;
  for (let i = 0; i <= size.w; i++) {
    ctx.beginPath();
    ctx.moveTo(view.ox + i * view.scale, view.oy);
    ctx.lineTo(view.ox + i * view.scale, view.oy + size.h * view.scale);
    ctx.stroke();
  }
  for (let j = 0; j <= size.h; j++) {
    ctx.beginPath();
    ctx.moveTo(view.ox, view.oy + j * view.scale);
    ctx.lineTo(view.ox + size.w * view.scale, view.oy + j * view.scale);
    ctx.stroke();
  }
  // Door lanes: keep them clear.
  ctx.fillStyle = 'rgba(120,180,255,0.18)';
  for (const key of doorLaneTiles(room)) {
    const [lx, ly] = key.split(',').map(Number) as [number, number];
    const p = localToRoom(room, { x: lx, y: ly });
    ctx.fillRect(view.ox + p.x * view.scale, view.oy + p.y * view.scale, view.scale, view.scale);
  }
  // Slime and flame reach, so the owner sees what a trap covers.
  for (const pl of room.placements) {
    if (pl.kind !== 'trap') continue;
    const p = localToRoom(room, pl.tile);
    if (pl.type === 'slime') {
      ctx.fillStyle = 'rgba(143,209,79,0.25)';
      ctx.fillRect(view.ox + (p.x - 1) * view.scale, view.oy + (p.y - 1) * view.scale, view.scale * 3, view.scale * 3);
    }
  }
  const r = view.scale * 0.38;
  for (const pl of room.placements) {
    const p = localToRoom(room, pl.tile);
    const cx = view.ox + (p.x + 0.5) * view.scale;
    const cy = view.oy + (p.y + 0.5) * view.scale;
    if (pl.id === selectedPlacement) {
      ctx.strokeStyle = '#fff';
      ctx.lineWidth = 2;
      ctx.strokeRect(cx - view.scale / 2 + 1, cy - view.scale / 2 + 1, view.scale - 2, view.scale - 2);
    }
    const rotation = pl.kind === 'trap' ? ((pl.rotation ?? 0) + room.rotation) % 360 : 0;
    drawMarker(ctx, cx, cy, r, { kind: pl.kind, type: pl.type, elite: pl.kind === 'monster' ? pl.elite : false, rotation }, true);
  }
}

export function placementLabel(p: Placement): string {
  if (p.kind === 'monster') return (p.elite ? `${ELITE.namePrefix} ` : '') + MONSTERS[p.type].name;
  return TRAPS[p.type].name;
}
