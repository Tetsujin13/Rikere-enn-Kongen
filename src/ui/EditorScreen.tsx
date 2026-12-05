// The castle editor, live in the game's own 3D view. Drag rooms, monsters and
// traps from the menu on the right into the castle; drag them around to move
// them, or back onto the menu to remove them. The camera pans by dragging
// empty ground (or right mouse / two fingers) and zooms with the wheel or a pinch.

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type * as THREE from 'three';
import { castleBuildPoints, castleProblems, heartLimits, placementCost, roomTiles, validationState } from '../core/building';
import { migrateCastle, rotateSide, SIDE_STEP } from '../core/castleMap';
import { MONSTERS, TRAPS, ELITE } from '../core/content';
import {
  addPlacement,
  addRoom,
  findPlacement,
  moveRoom,
  movePlacement,
  removePlacement,
  removeRoom,
  roomAtTile,
  roomCellFor,
  toggleElite,
  turnTrap,
  type EditResult,
  type NewThing,
} from '../core/editing';
import { CELL_TILES, ROOM_TEMPLATE_LIST, ROOM_TEMPLATES, isBossRoom } from '../core/rooms';
import { BOSS_IDS, FLOOR_NAMES, isBossId, type Castle, type MonsterId, type RoomInstance, type Rotation, type TilePos, type TrapId } from '../core/types';
import { EditorView, type EditorGhost } from '../game/editorView';
import { DIRECTIONAL, drawRoom, MONSTER_STYLE, placementLabel, TRAP_STYLE } from './editorDraw';
import { sfx } from '../game/sound';
import { lockedInCastle, UNLOCKS, type UnlockId } from '../core/economy';

export interface EditorProps {
  gl: THREE.WebGLRenderer;
  castle: Castle;
  /** Gold-unlocked monster and trap types; undefined = everything. */
  unlocked?: Set<string>;
  gold?: number;
  /** Buy an unlock; resolves when done. */
  onUnlock?: (id: UnlockId) => Promise<void>;
  onSave: (c: Castle) => void;
  onTest: (c: Castle, startRoom: number) => void;
  onValidate: (c: Castle) => void;
  onClose: () => void;
  /** The owner's hero level: adds build points. */
  heroLevel?: number;
}

type Drag =
  | { src: 'new'; thing: NewThing }
  | { src: 'placement'; id: string }
  | { src: 'room'; id: string; grab: TilePos; rotation: Rotation }
  | { src: 'pan' };

interface DragState {
  drag: Drag;
  pointerId: number;
  startX: number;
  startY: number;
  lastX: number;
  lastY: number;
  moved: boolean;
  /** For taps on the stage: what was under the pointer. */
  tapRoom: string | null;
}

const NORMAL_MONSTERS = (Object.keys(MONSTERS) as MonsterId[]).filter((id) => !isBossId(id));
const TRAP_IDS = Object.keys(TRAPS) as TrapId[];
const rotateBy = (r: Rotation): Rotation => ((r + 90) % 360) as Rotation;
const DRAG_START_PX = 7;
const HELP_KEY = 'rek.editorHelpSeen';

function thingName(t: NewThing): string {
  if (t.kind === 'room') return ROOM_TEMPLATES[t.template].name;
  if (t.kind === 'monster') return (t.elite ? `${ELITE.namePrefix} ` : '') + MONSTERS[t.type].name;
  return TRAPS[t.type].name;
}

export function EditorScreen({ gl, castle: initial, unlocked, gold = 0, onUnlock, onSave, onTest, onValidate, onClose, heroLevel = 1 }: EditorProps) {
  const [castle, setCastle] = useState<Castle>(initial);
  const [dirty, setDirty] = useState(false);
  const [sel, setSel] = useState<{ roomId: string | null; pid: string | null }>({ roomId: null, pid: null });
  const [tab, setTab] = useState<'rooms' | 'monsters' | 'traps'>('rooms');
  const [elite, setElite] = useState(false);
  const [newRotation, setNewRotation] = useState<Rotation>(0);
  const [message, setMessage] = useState<string | null>(null);
  const [chip, setChip] = useState<{ label: string; x: number; y: number; remove: boolean } | null>(null);
  const [showJson, setShowJson] = useState<'export' | 'import' | null>(null);
  const [jsonText, setJsonText] = useState('');
  const [problemsOpen, setProblemsOpen] = useState(false);
  const [topH, setTopH] = useState(58);
  const [help, setHelp] = useState(() => {
    try {
      return localStorage.getItem(HELP_KEY) !== '1';
    } catch {
      return true;
    }
  });

  const viewRef = useRef<EditorView | null>(null);
  const topRef = useRef<HTMLElement>(null);
  const paletteRef = useRef<HTMLElement>(null);
  const stageRef = useRef<HTMLDivElement>(null);
  const dragRef = useRef<DragState | null>(null);
  const touches = useRef(new Map<number, { x: number; y: number }>());
  const castleRef = useRef(castle);
  castleRef.current = castle;
  /** The floor being edited: the cellar, the castle or the tower. */
  const [floor, setFloor] = useState(0);
  const floorRef = useRef(floor);
  floorRef.current = floor;

  const limits = heartLimits(castle.heartLevel, heroLevel);
  const limitsRef = useRef(limits);
  limitsRef.current = limits;
  const bp = castleBuildPoints(castle);
  const problems = useMemo(() => {
    const list = castleProblems(castle, heroLevel);
    const locked = unlocked ? lockedInCastle(castle, [...unlocked]) : [];
    if (locked.length > 0) list.push(`Slottet bruker noe du ikke har låst opp: ${locked.map((id) => (id === 'elite' ? 'eliter' : id in MONSTERS ? MONSTERS[id as MonsterId].name : TRAPS[id as TrapId].name)).join(', ')}.`);
    return list;
  }, [castle, unlocked, heroLevel]);
  const state = validationState(castle);
  const isLocked = (id: UnlockId) => !!unlocked && !unlocked.has(id);
  const lockText = (id: UnlockId) => (castle.heartLevel < UNLOCKS[id].heart ? `krever hjerte ${UNLOCKS[id].heart}` : `${UNLOCKS[id].gold} 💰`);

  /** Picking a locked item offers to buy it. Returns true if it's usable now. */
  const ensureUnlocked = (id: UnlockId, name: string): boolean => {
    if (!isLocked(id)) return true;
    const rule = UNLOCKS[id];
    if (castle.heartLevel < rule.heart) {
      setMessage(`${name} krever hjertenivå ${rule.heart}.`);
      return false;
    }
    if (gold < rule.gold) {
      setMessage(`${name} koster ${rule.gold} gull. Du har ${gold}.`);
      return false;
    }
    if (onUnlock && window.confirm(`Låse opp ${name} for ${rule.gold} gull?`)) {
      onUnlock(id).then(
        () => {
          setMessage(`${name} er låst opp!`);
          sfx.fanfare();
        },
        (e: unknown) => setMessage(e instanceof Error ? e.message : String(e)),
      );
    }
    return false;
  };

  const apply = useCallback((r: EditResult, select?: { roomId: string | null; pid: string | null }): boolean => {
    if (!r.ok) {
      setMessage(r.why);
      sfx.click();
      return false;
    }
    setCastle(r.castle);
    setDirty(true);
    setMessage(r.note ?? null);
    if (r.selectRoom) setSel({ roomId: r.selectRoom, pid: null });
    else if (select) setSel(select);
    sfx.click();
    return true;
  }, []);

  // ------------------------------------------------------------ 3D view
  useEffect(() => {
    const view = new EditorView(gl);
    viewRef.current = view;
    const measure = () => {
      const right = paletteRef.current?.getBoundingClientRect().width ?? 0;
      const top = topRef.current?.getBoundingClientRect().height ?? 0;
      setTopH(top);
      view.setInset(right, top);
    };
    view.setCastle(castleRef.current);
    measure();
    view.frame(castleRef.current);
    view.start();
    const onResize = () => measure();
    window.addEventListener('resize', onResize);
    const ro = new ResizeObserver(onResize);
    if (paletteRef.current) ro.observe(paletteRef.current);
    if (topRef.current) ro.observe(topRef.current);
    return () => {
      window.removeEventListener('resize', onResize);
      ro.disconnect();
      view.dispose();
      viewRef.current = null;
    };
  }, [gl]);

  useEffect(() => {
    viewRef.current?.setCastle(castle, floor);
  }, [castle, floor]);

  useEffect(() => {
    const room = castle.rooms.find((r) => r.id === sel.roomId) ?? null;
    viewRef.current?.setSelection(sel.pid ? null : room, sel.pid);
  }, [castle, sel]);

  // Wheel zoom needs a non-passive listener.
  useEffect(() => {
    const el = stageRef.current;
    if (!el) return;
    const onWheel = (e: WheelEvent) => {
      e.preventDefault();
      viewRef.current?.zoom(e.deltaY > 0 ? 1.12 : 1 / 1.12, e.clientX, e.clientY);
    };
    el.addEventListener('wheel', onWheel, { passive: false });
    return () => el.removeEventListener('wheel', onWheel);
  }, []);

  // ------------------------------------------------------------ drag & drop
  const overPalette = (x: number, y: number) => {
    const r = paletteRef.current?.getBoundingClientRect();
    return !!r && x >= r.left && x <= r.right && y >= r.top && y <= r.bottom;
  };

  /** What dropping the current drag here would do, and the ghost to show. */
  const evaluate = (d: Drag, x: number, y: number): { result: EditResult | null; ghost: EditorGhost | null } => {
    const c = castleRef.current;
    const lim = limitsRef.current;
    const view = viewRef.current;
    if (!view || d.src === 'pan') return { result: null, ghost: null };
    const tile = view.tileAt(x, y);
    if (!tile) return { result: null, ghost: null };
    const trapDir = (rotation: Rotation, at: TilePos): TilePos => {
      const room = roomAtTile(c, at, floorRef.current)?.room;
      return SIDE_STEP[rotateSide('E', (((room?.rotation ?? 0) + rotation) % 360) as Rotation)];
    };
    if (d.src === 'new') {
      const t = d.thing;
      if (t.kind === 'room') {
        const tpl = ROOM_TEMPLATES[t.template];
        const turned = t.rotation === 90 || t.rotation === 270;
        const w = turned ? tpl.cellsH : tpl.cellsW;
        const h = turned ? tpl.cellsW : tpl.cellsH;
        const cell = roomCellFor(tile, { x: Math.floor((w - 1) / 2), y: Math.floor((h - 1) / 2) });
        const result = addRoom(c, t.template, t.rotation, cell, lim, floorRef.current);
        const room: RoomInstance = { id: 'ghost', template: t.template, cell, rotation: t.rotation, placements: [] };
        return { result, ghost: { kind: 'room', room, valid: result.ok } };
      }
      const result = addPlacement(c, t, tile, lim, floorRef.current);
      const ghost: EditorGhost = t.kind === 'monster' ? { kind: 'monster', type: t.type, elite: t.elite, tile, valid: result.ok } : { kind: 'trap', type: t.type, dir: trapDir(t.rotation, tile), tile, valid: result.ok };
      return { result, ghost };
    }
    if (d.src === 'placement') {
      const found = findPlacement(c, d.id);
      if (!found) return { result: null, ghost: null };
      const p = found.placement;
      const result = movePlacement(c, d.id, tile, floorRef.current);
      const ghost: EditorGhost = p.kind === 'monster' ? { kind: 'monster', type: p.type, elite: !!p.elite, tile, valid: result.ok } : { kind: 'trap', type: p.type, dir: trapDir(p.rotation ?? 0, tile), tile, valid: result.ok };
      return { result, ghost };
    }
    const room = c.rooms.find((r) => r.id === d.id);
    if (!room) return { result: null, ghost: null };
    const cell = roomCellFor(tile, d.grab);
    const result = moveRoom(c, d.id, cell, d.rotation);
    return { result, ghost: { kind: 'room', room: { ...room, cell, rotation: d.rotation }, valid: result.ok } };
  };

  const dragLabel = (d: Drag): string => {
    const c = castleRef.current;
    if (d.src === 'new') return thingName(d.thing);
    if (d.src === 'placement') {
      const f = findPlacement(c, d.id);
      return f ? placementLabel(f.placement) : '';
    }
    if (d.src === 'room') {
      const r = c.rooms.find((x) => x.id === d.id);
      return r ? ROOM_TEMPLATES[r.template].name : '';
    }
    return '';
  };

  const refreshDrag = (ds: DragState) => {
    const view = viewRef.current;
    if (!view || ds.drag.src === 'pan' || !ds.moved) return;
    const onPalette = overPalette(ds.lastX, ds.lastY);
    if (onPalette) {
      view.setGhost(null);
      setChip({ label: dragLabel(ds.drag), x: ds.lastX, y: ds.lastY, remove: ds.drag.src !== 'new' });
      return;
    }
    setChip(null);
    view.setGhost(evaluate(ds.drag, ds.lastX, ds.lastY).ghost);
  };

  const beginDrag = (drag: Drag, e: React.PointerEvent, tapRoom: string | null = null) => {
    dragRef.current = { drag, pointerId: e.pointerId, startX: e.clientX, startY: e.clientY, lastX: e.clientX, lastY: e.clientY, moved: false, tapRoom };
    if (drag.src === 'new') setMessage(null);
  };

  const endDrag = (ds: DragState, cancelled: boolean) => {
    const view = viewRef.current;
    dragRef.current = null;
    view?.setGhost(null);
    view?.setHidden([]);
    setChip(null);
    if (cancelled) return;
    const d = ds.drag;
    if (!ds.moved) {
      // A tap.
      if (d.src === 'new') {
        setMessage(`Dra ${thingName(d.thing).toLowerCase()} inn i slottet.`);
        return;
      }
      if (d.src === 'placement') {
        const f = findPlacement(castleRef.current, d.id);
        setSel({ roomId: f?.room.id ?? null, pid: d.id });
        return;
      }
      if (d.src === 'room') {
        setSel({ roomId: d.id, pid: null });
        return;
      }
      setSel({ roomId: ds.tapRoom, pid: null });
      return;
    }
    if (d.src === 'pan') return;
    if (overPalette(ds.lastX, ds.lastY)) {
      if (d.src === 'placement') apply(removePlacement(castleRef.current, d.id), { roomId: null, pid: null });
      if (d.src === 'room') apply(removeRoom(castleRef.current, d.id), { roomId: null, pid: null });
      return;
    }
    const { result } = evaluate(d, ds.lastX, ds.lastY);
    if (!result) return;
    if (d.src === 'placement') apply(result, { roomId: null, pid: d.id });
    else if (d.src === 'room') apply(result, { roomId: d.id, pid: null });
    else apply(result);
  };

  // One set of window listeners follows every drag, wherever the pointer goes.
  useEffect(() => {
    const move = (e: PointerEvent) => {
      const t = touches.current.get(e.pointerId);
      if (t) {
        if (touches.current.size >= 2) {
          // Two fingers: pan with the middle, zoom with the spread.
          const [a, b] = [...touches.current.values()] as [{ x: number; y: number }, { x: number; y: number }];
          const midBefore = { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 };
          const spreadBefore = Math.hypot(a.x - b.x, a.y - b.y);
          t.x = e.clientX;
          t.y = e.clientY;
          const [a2, b2] = [...touches.current.values()] as [{ x: number; y: number }, { x: number; y: number }];
          const midAfter = { x: (a2.x + b2.x) / 2, y: (a2.y + b2.y) / 2 };
          const spreadAfter = Math.hypot(a2.x - b2.x, a2.y - b2.y);
          viewRef.current?.pan(midBefore.x, midBefore.y, midAfter.x, midAfter.y);
          if (spreadBefore > 10 && spreadAfter > 10) viewRef.current?.zoom(spreadBefore / spreadAfter, midAfter.x, midAfter.y);
          return;
        }
        t.x = e.clientX;
        t.y = e.clientY;
      }
      const ds = dragRef.current;
      if (!ds || ds.pointerId !== e.pointerId) return;
      if (!ds.moved && Math.hypot(e.clientX - ds.startX, e.clientY - ds.startY) > DRAG_START_PX) {
        ds.moved = true;
        if (ds.drag.src === 'placement') viewRef.current?.setHidden([ds.drag.id]);
      }
      if (ds.drag.src === 'pan' && ds.moved) viewRef.current?.pan(ds.lastX, ds.lastY, e.clientX, e.clientY);
      ds.lastX = e.clientX;
      ds.lastY = e.clientY;
      refreshDrag(ds);
    };
    const up = (e: PointerEvent) => {
      touches.current.delete(e.pointerId);
      const ds = dragRef.current;
      if (!ds || ds.pointerId !== e.pointerId) return;
      endDrag(ds, e.type === 'pointercancel');
    };
    const key = (e: KeyboardEvent) => {
      if ((e.target as HTMLElement)?.tagName === 'INPUT' || (e.target as HTMLElement)?.tagName === 'TEXTAREA') return;
      const ds = dragRef.current;
      if (e.key === 'r' || e.key === 'R') {
        if (ds && ds.drag.src === 'new' && ds.drag.thing.kind !== 'monster') {
          ds.drag = { src: 'new', thing: { ...ds.drag.thing, rotation: rotateBy(ds.drag.thing.rotation) } };
          refreshDrag(ds);
        } else if (ds && ds.drag.src === 'room') {
          ds.drag = { ...ds.drag, rotation: rotateBy(ds.drag.rotation) };
          refreshDrag(ds);
        } else turnSelected();
      }
      if (e.key === 'Escape') {
        if (ds) endDrag(ds, true);
        else setSel({ roomId: null, pid: null });
      }
      if (e.key === 'Delete' || e.key === 'Backspace') removeSelected();
      if (e.key === 'f' || e.key === 'F') viewRef.current?.frame(castleRef.current);
    };
    window.addEventListener('pointermove', move);
    window.addEventListener('pointerup', up);
    window.addEventListener('pointercancel', up);
    window.addEventListener('keydown', key);
    return () => {
      window.removeEventListener('pointermove', move);
      window.removeEventListener('pointerup', up);
      window.removeEventListener('pointercancel', up);
      window.removeEventListener('keydown', key);
    };
  });

  const onStageDown = (e: React.PointerEvent) => {
    const view = viewRef.current;
    if (!view) return;
    if (e.pointerType === 'touch') {
      touches.current.set(e.pointerId, { x: e.clientX, y: e.clientY });
      if (touches.current.size >= 2) {
        // Second finger: stop whatever the first one was doing.
        if (dragRef.current) endDrag(dragRef.current, true);
        return;
      }
    }
    if (e.button === 1 || e.button === 2) {
      beginDrag({ src: 'pan' }, e);
      return;
    }
    const pid = view.placementAt(e.clientX, e.clientY);
    if (pid) {
      beginDrag({ src: 'placement', id: pid }, e);
      return;
    }
    const tile = view.tileAt(e.clientX, e.clientY);
    const at = tile ? roomAtTile(castleRef.current, tile, floorRef.current) : null;
    if (at && tile) {
      const grab = { x: Math.floor(tile.x / CELL_TILES) - at.room.cell.x, y: Math.floor(tile.y / CELL_TILES) - at.room.cell.y };
      beginDrag({ src: 'room', id: at.room.id, grab, rotation: at.room.rotation }, e);
      return;
    }
    beginDrag({ src: 'pan' }, e, null);
  };

  const startNew = (thing: NewThing, unlock: UnlockId | null, name: string) => (e: React.PointerEvent) => {
    if (e.button !== 0) return;
    if (unlock && !ensureUnlocked(unlock, name)) return;
    if (thing.kind === 'monster' && thing.elite && !ensureUnlocked('elite', 'Eliter')) return;
    e.preventDefault();
    beginDrag({ src: 'new', thing }, e);
  };

  // ------------------------------------------------------------ selection actions
  const selRoom = castle.rooms.find((r) => r.id === sel.roomId) ?? null;
  const selPlacement = sel.pid ? findPlacement(castle, sel.pid) : null;

  function turnSelected() {
    const c = castleRef.current;
    if (sel.pid) {
      const f = findPlacement(c, sel.pid);
      if (f?.placement.kind === 'trap' && DIRECTIONAL.includes(f.placement.type)) apply(turnTrap(c, sel.pid), sel);
      return;
    }
    const room = c.rooms.find((r) => r.id === sel.roomId);
    if (room) apply(moveRoom(c, room.id, room.cell, rotateBy(room.rotation)), sel);
  }
  function removeSelected() {
    const c = castleRef.current;
    if (sel.pid) apply(removePlacement(c, sel.pid), { roomId: sel.roomId, pid: null });
    else if (sel.roomId) apply(removeRoom(c, sel.roomId), { roomId: null, pid: null });
  }

  const save = () => {
    const next = dirty ? { ...castle, version: castle.version + 1 } : castle;
    setCastle(next);
    setDirty(false);
    onSave(next);
    setMessage('Lagret.');
    return next;
  };
  const roomIndex = selRoom ? castle.rooms.findIndex((r) => r.id === selRoom.id) : -1;
  const statusText = state.kind === 'live' ? '● Live' : state.kind === 'adjusted' ? '● Live (justert)' : '○ Ikke validert';
  const statusTitle = state.kind === 'live' ? 'Andre kan raide slottet.' : state.kind === 'adjusted' ? 'Live, men justert etter validering.' : state.reason;
  const closeHelp = () => {
    setHelp(false);
    try {
      localStorage.setItem(HELP_KEY, '1');
    } catch {
      // Private mode: show it again next time.
    }
  };

  // --------------------------------------------------------------- UI
  return (
    <div className="editor3d" onContextMenu={(e) => e.preventDefault()}>
      <header className="ed-top" ref={topRef}>
        <input className="castle-name" value={castle.name} maxLength={32} onChange={(e) => (setCastle({ ...castle, name: e.target.value }), setDirty(true))} aria-label="Navn på slottet" />
        <div className="ed-meters">
          <Meter label="Byggepoeng" used={bp} max={limits.buildPoints} title={`${limits.heartPoints} fra hjertet + ${limits.heroPoints} fra helten`} />
          <Meter label="Rom" used={castle.rooms.length} max={limits.maxRooms} />
        </div>
        <div className={`status ${state.kind}`} title={statusTitle}>
          {statusText}
        </div>
        <div className="head-buttons">
          <button onClick={save} disabled={!dirty}>
            💾 Lagre
          </button>
          <button
            title={selRoom ? 'Test fra det valgte rommet' : 'Test fra inngangen'}
            onClick={() => {
              const c = dirty ? save() : castle;
              if (problems.length === 0) onTest(c, Math.max(0, roomIndex));
              else (setMessage('Rett opp problemene først.'), setProblemsOpen(true));
            }}
          >
            ▶ Test
          </button>
          <button
            className="primary-small"
            onClick={() => {
              const c = dirty ? save() : castle;
              if (problems.length === 0) onValidate(c);
              else (setMessage('Rett opp problemene først.'), setProblemsOpen(true));
            }}
          >
            ✔ Valider
          </button>
          <button
            onClick={() => {
              setJsonText(JSON.stringify(castle, null, 1));
              setShowJson('export');
            }}
          >
            Del
          </button>
          <button onClick={() => setHelp(true)} title="Hjelp">
            ?
          </button>
          <button
            onClick={() => {
              if (!dirty || window.confirm('Lukke uten å lagre endringene?')) onClose();
            }}
          >
            Lukk
          </button>
        </div>
      </header>

      <div className="ed-stage" ref={stageRef} onPointerDown={onStageDown} />

      <div className="ed-float">
        {message && (
          <div className="ed-message" onClick={() => setMessage(null)}>
            {message}
          </div>
        )}
        <div className={`ed-problems ${problems.length ? 'bad' : 'ok'}`}>
          {problems.length === 0 ? (
            <span>✔ Ingen problemer. {state.kind === 'needs-validation' ? 'Valider slottet for å gjøre det live.' : ''}</span>
          ) : (
            <>
              <button className="link" onClick={() => setProblemsOpen(!problemsOpen)}>
                ⚠ {problems.length} {problems.length === 1 ? 'problem' : 'problemer'} {problemsOpen ? '▾' : '▸'}
              </button>
              {problemsOpen && (
                <ul>
                  {problems.slice(0, 8).map((p) => (
                    <li key={p}>{p}</li>
                  ))}
                  {problems.length > 8 && <li>… og {problems.length - 8} til</li>}
                </ul>
              )}
            </>
          )}
        </div>
        <div className="ed-floors" role="tablist" aria-label="Etasjer">
          {([1, 0, -1] as const).map((f) => {
            const rooms = castle.rooms.filter((r) => (r.floor ?? 0) === f || ((ROOM_TEMPLATES[r.template].stairs && (r.floor ?? 0) + ROOM_TEMPLATES[r.template].stairs!.dir === f) ?? false)).length;
            return (
              <button
                key={f}
                role="tab"
                aria-selected={floor === f}
                className={floor === f ? 'on' : ''}
                onClick={() => {
                  setFloor(f);
                  setSel({ roomId: null, pid: null });
                  requestAnimationFrame(() => viewRef.current?.frame(castleRef.current));
                }}
                title={f === 0 ? 'Slottet (første etasje)' : f < 0 ? 'Kjelleren: bygg en kjellertrapp eller spiraltrapp ned for å komme hit' : 'Tårnet: bygg en tårntrapp for å komme hit'}
              >
                <span className="ed-floor-icon">{f > 0 ? '🗼' : f < 0 ? '🕯️' : '🏰'}</span>
                {FLOOR_NAMES[f]}
                {rooms > 0 && <small>{rooms}</small>}
              </button>
            );
          })}
        </div>
        <div className="ed-cam">
          <button onClick={() => viewRef.current?.zoom(1 / 1.25, window.innerWidth / 2, window.innerHeight / 2)} aria-label="Zoom inn">
            ＋
          </button>
          <button onClick={() => viewRef.current?.zoom(1.25, window.innerWidth / 2, window.innerHeight / 2)} aria-label="Zoom ut">
            －
          </button>
          <button onClick={() => viewRef.current?.frame(castle)} title="Vis hele slottet (F)">
            ⛶
          </button>
        </div>
      </div>

      <aside className="ed-palette" ref={paletteRef} style={{ top: topH }}>
        {(selRoom || selPlacement) && (
          <div className="ed-selected">
            {selPlacement ? (
              <>
                <b>{placementLabel(selPlacement.placement)}</b>
                <small>
                  {placementCost(selPlacement.placement)} BP · i {ROOM_TEMPLATES[selPlacement.room.template].name.toLowerCase()}
                </small>
                <div className="row">
                  {selPlacement.placement.kind === 'monster' && !isBossId(selPlacement.placement.type) && (
                    <button onClick={() => (!isLocked('elite') || ensureUnlocked('elite', 'Eliter')) && apply(toggleElite(castle, sel.pid!, limits), sel)}>
                      ★ {selPlacement.placement.elite ? 'Vanlig' : 'Elite'}
                    </button>
                  )}
                  {selPlacement.placement.kind === 'trap' && DIRECTIONAL.includes(selPlacement.placement.type) && <button onClick={turnSelected}>⟳ Snu</button>}
                  {!(selPlacement.placement.kind === 'monster' && isBossId(selPlacement.placement.type)) && <button onClick={removeSelected}>🗑 Fjern</button>}
                  <button onClick={() => setSel({ roomId: null, pid: null })}>✕</button>
                </div>
              </>
            ) : (
              selRoom && (
                <>
                  <b>{ROOM_TEMPLATES[selRoom.template].name}</b>
                  <small>
                    {selRoom.placements.length} ting · {selRoom.placements.reduce((s, p) => s + placementCost(p), 0)} BP
                  </small>
                  <div className="row">
                    <button onClick={turnSelected}>⟳ Snu</button>
                    {selRoom.template !== 'entrance' && !isBossRoom(selRoom.template) && <button onClick={removeSelected}>🗑 Fjern</button>}
                    <button onClick={() => setSel({ roomId: null, pid: null })}>✕</button>
                  </div>
                </>
              )
            )}
          </div>
        )}

        <div className="tabs">
          <button className={tab === 'rooms' ? 'on' : ''} onClick={() => setTab('rooms')}>
            Rom
          </button>
          <button className={tab === 'monsters' ? 'on' : ''} onClick={() => setTab('monsters')}>
            Monstre
          </button>
          <button className={tab === 'traps' ? 'on' : ''} onClick={() => setTab('traps')}>
            Feller
          </button>
        </div>

        {chip?.remove && <div className="ed-trash">Slipp her for å fjerne</div>}

        {tab === 'rooms' && (
          <div className="items">
            <div className="ed-opts">
              <span className="hint">Dra inn i slottet. Gylne piler viser ledige dører.</span>
              <button onClick={() => setNewRotation(rotateBy(newRotation))} title="Snu (R)">
                ⟳ {newRotation}°
              </button>
            </div>
            {ROOM_TEMPLATE_LIST.map((t, i) => (
              <div key={t.id}>
                {t.boss && !ROOM_TEMPLATE_LIST[i - 1]?.boss && <p className="hint">Bossrom – ett per slott. Dra et nytt inn for å bytte.</p>}
                <div className="item drag" onPointerDown={startNew({ kind: 'room', template: t.id, rotation: newRotation }, null, t.name)}>
                  <RoomThumb template={t.id} rotation={newRotation} />
                  <span className="item-text">
                    <b>{t.name}</b>
                    <small>
                      {t.cellsW} × {t.cellsH}
                      {t.boss ? ` · ${t.boss.size}` : ''} · {t.description}
                    </small>
                  </span>
                </div>
              </div>
            ))}
          </div>
        )}

        {tab === 'monsters' && (
          <div className="items">
            <label className="elite-toggle">
              <input
                type="checkbox"
                checked={elite}
                onChange={(e) => {
                  if (e.target.checked && !ensureUnlocked('elite', 'Eliter')) return;
                  setElite(e.target.checked);
                }}
              />
              Elite (×{ELITE.buildPointFactor} BP, vokter bonuskister){isLocked('elite') ? ` · 🔒 ${lockText('elite')}` : ''}
            </label>
            {NORMAL_MONSTERS.map((id) => (
              <PaletteItem
                key={id}
                locked={isLocked(id)}
                lockText={lockText(id)}
                color={MONSTER_STYLE[id].color}
                label={MONSTER_STYLE[id].label}
                name={MONSTERS[id].name}
                detail={`${MONSTERS[id].buildPoints * (elite ? ELITE.buildPointFactor : 1)} BP · ${MONSTERS[id].description}`}
                onPointerDown={startNew({ kind: 'monster', type: id, elite }, id, MONSTERS[id].name)}
              />
            ))}
            <p className="hint">Sluttboss (gratis, i bossrommet – erstatter den gamle):</p>
            {BOSS_IDS.map((id) => (
              <PaletteItem
                key={id}
                locked={isLocked(id)}
                lockText={lockText(id)}
                color={MONSTER_STYLE[id].color}
                label={MONSTER_STYLE[id].label}
                name={MONSTERS[id].name}
                detail={MONSTERS[id].description}
                onPointerDown={startNew({ kind: 'monster', type: id, elite: false }, id, MONSTERS[id].name)}
              />
            ))}
          </div>
        )}

        {tab === 'traps' && (
          <div className="items">
            <div className="ed-opts">
              <span className="hint">Retning for nye feller:</span>
              <button onClick={() => setNewRotation(rotateBy(newRotation))} title="Snu (R)">
                ⟳ {['øst', 'sør', 'vest', 'nord'][newRotation / 90]}
              </button>
            </div>
            {TRAP_IDS.map((id) => (
              <PaletteItem
                key={id}
                locked={isLocked(id)}
                lockText={lockText(id)}
                color={TRAP_STYLE[id].color}
                label={TRAP_STYLE[id].label}
                name={TRAPS[id].name}
                detail={`${TRAPS[id].buildPoints} BP · ${TRAPS[id].description}`}
                square
                onPointerDown={startNew({ kind: 'trap', type: id, rotation: newRotation }, id, TRAPS[id].name)}
              />
            ))}
          </div>
        )}
      </aside>

      {chip && (
        <div className={`ed-chip ${chip.remove ? 'remove' : ''}`} style={{ left: chip.x, top: chip.y }}>
          {chip.remove ? '🗑 ' : ''}
          {chip.label}
        </div>
      )}

      {help && (
        <div className="modal" onClick={closeHelp}>
          <div className="card" onClick={(e) => e.stopPropagation()}>
            <h2>Slik bygger du</h2>
            <ul className="ed-help">
              <li>
                <b>Dra</b> rom, monstre og feller fra menyen til høyre inn i slottet.
              </li>
              <li>
                <b>Grønt</b> betyr at det passer, <b>rødt</b> at det ikke gjør det. Gylne piler viser dører som ikke leder noe sted ennå.
              </li>
              <li>
                <b>Dra</b> et rom eller et monster for å flytte det. Dra det tilbake til menyen for å fjerne det.
              </li>
              <li>
                <b>Trykk</b> på noe for å velge det: da kan du snu det, gjøre et monster til elite eller fjerne det.
              </li>
              <li>
                <b>Kameraet:</b> dra i tomt område, høyreklikk eller to fingre for å flytte. Hjul eller klyp for å zoome.
              </li>
              <li>
                <b>Etasjer:</b> bygg en trapp (spiraltrapp, kjellertrapp eller tårntrapp) og bytt etasje med knappene nede til venstre. Et <b>hemmelig kammer</b> skjules bak en sprukken vegg, og et <b>fanghull</b> sender raideren ned til etasjen under.
              </li>
              <li>
                <b>Tastatur:</b> R snur, Delete fjerner, F viser hele slottet, Esc avbryter.
              </li>
            </ul>
            <button className="primary" onClick={closeHelp}>
              Sett i gang!
            </button>
          </div>
        </div>
      )}

      {showJson && (
        <div className="modal" onClick={() => setShowJson(null)}>
          <div className="card wide" onClick={(e) => e.stopPropagation()}>
            <h2>{showJson === 'export' ? 'Del slottet' : 'Hent et slott'}</h2>
            <p>{showJson === 'export' ? 'Kopier teksten og send den til noen. De kan lime den inn under «Hent».' : 'Lim inn teksten du har fått. Det erstatter slottet du redigerer nå.'}</p>
            <textarea value={jsonText} onChange={(e) => setJsonText(e.target.value)} rows={10} spellCheck={false} />
            <div className="row">
              {showJson === 'export' ? (
                <>
                  <button
                    onClick={() => {
                      navigator.clipboard?.writeText(jsonText).then(
                        () => setMessage('Kopiert.'),
                        () => setMessage('Marker teksten og kopier den.'),
                      );
                    }}
                  >
                    Kopier
                  </button>
                  <button
                    onClick={() => {
                      setJsonText('');
                      setShowJson('import');
                    }}
                  >
                    Hent et annet slott
                  </button>
                </>
              ) : (
                <button
                  onClick={() => {
                    try {
                      const parsed = JSON.parse(jsonText) as Castle;
                      if (![1, 2, 3].includes(parsed.schemaVersion) || !Array.isArray(parsed.rooms)) throw new Error('feil format');
                      setCastle({ ...migrateCastle(parsed), id: castle.id, ownerId: castle.ownerId, heartLevel: castle.heartLevel, validation: null });
                      setDirty(true);
                      setShowJson(null);
                      setSel({ roomId: null, pid: null });
                      setMessage('Slottet er hentet. Lagre og valider det.');
                      viewRef.current?.frame(parsed);
                    } catch {
                      setMessage('Teksten er ikke et gyldig slott.');
                    }
                  }}
                >
                  Hent
                </button>
              )}
              <button onClick={() => setShowJson(null)}>Lukk</button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

function Meter({ label, used, max, title }: { label: string; used: number; max: number; title?: string }) {
  return (
    <div className="ed-meter" title={title}>
      <span>
        {label} <b className={used > max ? 'bad' : ''}>{used}</b>/{max}
      </span>
      <div className="meter-bar">
        <div className="meter-fill" style={{ width: `${Math.min(100, (used / Math.max(1, max)) * 100)}%` }} />
      </div>
    </div>
  );
}

function PaletteItem(props: { locked: boolean; lockText?: string; color: string; label: string; name: string; detail: string; square?: boolean; onPointerDown: (e: React.PointerEvent) => void }) {
  return (
    <div className={`item drag ${props.locked ? 'locked' : ''}`} onPointerDown={props.onPointerDown}>
      <span className={`swatch ${props.square ? 'sq' : ''}`} style={{ background: props.color }}>
        {props.label}
      </span>
      <span className="item-text">
        <b>
          {props.name}
          {props.locked ? ` · 🔒 ${props.lockText ?? ''}` : ''}
        </b>
        <small>{props.detail}</small>
      </span>
    </div>
  );
}

/** A small top-down plan of a room template, so you can see its shape and doors. */
function RoomThumb({ template, rotation }: { template: RoomInstance['template']; rotation: Rotation }) {
  const ref = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    const canvas = ref.current;
    const ctx = canvas?.getContext('2d');
    if (!canvas || !ctx) return;
    const room: RoomInstance = { id: 'thumb', template, cell: { x: 0, y: 0 }, rotation, placements: [] };
    const castle: Castle = { schemaVersion: 3, id: 'thumb', ownerId: null, name: '', version: 1, heartLevel: 1, validation: null, rooms: [room] };
    const size = roomTiles(room);
    const px = 52;
    canvas.width = px;
    canvas.height = px;
    const scale = (px - 2) / Math.max(size.w, size.h);
    ctx.clearRect(0, 0, px, px);
    drawRoom(ctx, castle, room, { ox: Math.floor((px - size.w * scale) / 2), oy: Math.floor((px - size.h * scale) / 2), scale }, null);
  }, [template, rotation]);
  return <canvas className="room-thumb" ref={ref} />;
}
