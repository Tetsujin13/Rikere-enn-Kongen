// The castle editor: place rooms on the 6 × 6 grid, then fill each room with
// monsters and traps. Shows build points, problems and validation status.

import { useEffect, useMemo, useRef, useState, Fragment } from 'react';
import {
  castleBuildPoints,
  castleProblems,
  heartLimits,
  newId,
  placementCost,
  placementProblem,
  roomFits,
  roomTiles,
  roomToLocal,
  validationState,
} from '../core/building';
import { MONSTERS, TRAPS, ELITE } from '../core/content';
import { CELL_TILES, ROOM_TEMPLATE_LIST, ROOM_TEMPLATES, isBossRoom } from '../core/rooms';
import { BOSS_IDS, isBossId, type Castle, type MonsterId, type Placement, type RoomInstance, type RoomTemplateId, type Rotation, type TrapId } from '../core/types';
import { DIRECTIONAL, drawCastle, drawRoom, MONSTER_STYLE, placementLabel, TRAP_STYLE } from './editorDraw';
import { sfx } from '../game/sound';
import { lockedInCastle, UNLOCKS, type UnlockId } from '../core/economy';

type Tool =
  | { kind: 'select' }
  | { kind: 'room'; template: RoomTemplateId; rotation: Rotation }
  | { kind: 'monster'; type: MonsterId; elite: boolean }
  | { kind: 'trap'; type: TrapId; rotation: Rotation }
  | { kind: 'erase' };

export interface EditorProps {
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

const NORMAL_MONSTERS = (Object.keys(MONSTERS) as MonsterId[]).filter((id) => !isBossId(id));
const TRAP_IDS = Object.keys(TRAPS) as TrapId[];
const rotateBy = (r: Rotation): Rotation => ((r + 90) % 360) as Rotation;

export function EditorScreen({ castle: initial, unlocked, gold = 0, onUnlock, onSave, onTest, onValidate, onClose, heroLevel = 1 }: EditorProps) {
  const [castle, setCastle] = useState<Castle>(initial);
  const [dirty, setDirty] = useState(false);
  const [roomId, setRoomId] = useState<string | null>(null);
  const [editingRoom, setEditingRoom] = useState(false);
  const [tool, setTool] = useState<Tool>({ kind: 'select' });
  const [tab, setTab] = useState<'rooms' | 'monsters' | 'traps'>('rooms');
  const [message, setMessage] = useState<string | null>(null);
  const [selectedPlacement, setSelectedPlacement] = useState<string | null>(null);
  const [showJson, setShowJson] = useState<'export' | 'import' | null>(null);
  const [jsonText, setJsonText] = useState('');
  const [hover, setHover] = useState<{ x: number; y: number } | null>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const wrapRef = useRef<HTMLDivElement>(null);
  const viewRef = useRef({ ox: 0, oy: 0, scale: 8 });

  const room = castle.rooms.find((r) => r.id === roomId) ?? null;
  const limits = heartLimits(castle.heartLevel, heroLevel);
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

  const change = (next: Castle) => {
    setCastle(next);
    setDirty(true);
  };
  const updateRoom = (id: string, fn: (r: RoomInstance) => RoomInstance) => change({ ...castle, rooms: castle.rooms.map((r) => (r.id === id ? fn(r) : r)) });

  // ------------------------------------------------------------ drawing
  useEffect(() => {
    const canvas = canvasRef.current;
    const wrap = wrapRef.current;
    if (!canvas || !wrap) return;
    const draw = () => {
      const dpr = Math.min(2, window.devicePixelRatio || 1);
      const w = wrap.clientWidth;
      const h = wrap.clientHeight;
      canvas.width = Math.round(w * dpr);
      canvas.height = Math.round(h * dpr);
      canvas.style.width = `${w}px`;
      canvas.style.height = `${h}px`;
      const ctx = canvas.getContext('2d');
      if (!ctx) return;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.clearRect(0, 0, w, h);
      if (editingRoom && room) {
        const size = roomTiles(room);
        const scale = Math.floor(Math.min((w - 16) / size.w, (h - 16) / size.h));
        const view = { ox: Math.round((w - size.w * scale) / 2), oy: Math.round((h - size.h * scale) / 2), scale };
        viewRef.current = view;
        drawRoom(ctx, castle, room, view, selectedPlacement);
      } else {
        const scale = Math.max(2, Math.floor(Math.min((w - 16) / (CELL_TILES * 6), (h - 16) / (CELL_TILES * 6)) * 4) / 4);
        const view = { ox: Math.round((w - CELL_TILES * 6 * scale) / 2), oy: Math.round((h - CELL_TILES * 6 * scale) / 2), scale };
        viewRef.current = view;
        drawCastle(ctx, castle, view, roomId, hover);
      }
    };
    draw();
    const ro = new ResizeObserver(draw);
    ro.observe(wrap);
    return () => ro.disconnect();
  }, [castle, roomId, editingRoom, room, selectedPlacement, hover]);

  // ----------------------------------------------------------- pointer
  const toTile = (e: React.PointerEvent): { x: number; y: number } => {
    const rect = (e.target as HTMLCanvasElement).getBoundingClientRect();
    const v = viewRef.current;
    return { x: Math.floor((e.clientX - rect.left - v.ox) / v.scale), y: Math.floor((e.clientY - rect.top - v.oy) / v.scale) };
  };

  const roomAtCell = (cx: number, cy: number) =>
    castle.rooms.find((r) => {
      const s = roomTiles(r);
      return cx >= r.cell.x && cy >= r.cell.y && cx < r.cell.x + s.w / CELL_TILES && cy < r.cell.y + s.h / CELL_TILES;
    }) ?? null;

  const onCastleClick = (tile: { x: number; y: number }) => {
    const cx = Math.floor(tile.x / CELL_TILES);
    const cy = Math.floor(tile.y / CELL_TILES);
    if (cx < 0 || cy < 0 || cx > 5 || cy > 5) return;
    const hit = roomAtCell(cx, cy);
    if (tool.kind === 'room' && !hit) {
      const oldBoss = isBossRoom(tool.template) ? castle.rooms.find((r) => isBossRoom(r.template)) : undefined;
      if (oldBoss) {
        // Swapping the boss room: the boss moves along, the rest of the old room's contents go.
        const boss = oldBoss.placements.find((p) => p.kind === 'monster' && isBossId(p.type));
        const at = ROOM_TEMPLATES[tool.template].boss!.bossAt;
        const swapped: RoomInstance = { id: oldBoss.id, template: tool.template, cell: { x: cx, y: cy }, rotation: tool.rotation, placements: boss ? [{ ...boss, tile: { ...at } }] : [] };
        const without = { ...castle, rooms: castle.rooms.filter((r) => r.id !== oldBoss.id) };
        if (!roomFits(without, swapped)) return setMessage('Bossrommet får ikke plass der.');
        change({ ...without, rooms: [...without.rooms, swapped] });
        setRoomId(swapped.id);
        setMessage(`Bossrommet er nå ${ROOM_TEMPLATES[tool.template].name.toLowerCase()}. Bossen ble med, resten må plasseres på nytt.`);
        sfx.click();
        return;
      }
      if (castle.rooms.length >= limits.maxRooms) return setMessage(`Maks ${limits.maxRooms} rom på hjertenivå ${castle.heartLevel}.`);
      const newRoom: RoomInstance = { id: newId('r'), template: tool.template, cell: { x: cx, y: cy }, rotation: tool.rotation, placements: [] };
      if (!roomFits(castle, newRoom)) return setMessage('Rommet får ikke plass der.');
      if (tool.template === 'entrance' && castle.rooms.some((r) => r.template === 'entrance')) return setMessage('Slottet har allerede en inngang.');
      change({ ...castle, rooms: [...castle.rooms, newRoom] });
      setRoomId(newRoom.id);
      setMessage(null);
      sfx.click();
      return;
    }
    if (tool.kind === 'erase' && hit) {
      if (hit.template === 'entrance' || isBossRoom(hit.template)) return setMessage('Inngang og bossrom kan flyttes, men ikke slettes.');
      change({ ...castle, rooms: castle.rooms.filter((r) => r.id !== hit.id) });
      setRoomId(null);
      return;
    }
    if (hit) {
      if (hit.id === roomId) setEditingRoom(true);
      setRoomId(hit.id);
      setMessage(null);
    } else {
      setRoomId(null);
    }
  };

  const onRoomClick = (tile: { x: number; y: number }) => {
    if (!room) return;
    const size = roomTiles(room);
    if (tile.x < 0 || tile.y < 0 || tile.x >= size.w || tile.y >= size.h) return;
    const local = roomToLocal(room, tile);
    const existing = room.placements.find((p) => p.tile.x === local.x && p.tile.y === local.y);
    if (tool.kind === 'erase' || (tool.kind === 'select' && existing && existing.id === selectedPlacement)) {
      if (existing) {
        if (existing.kind === 'monster' && isBossId(existing.type)) return setMessage('Sluttbossen kan byttes ut, men ikke fjernes.');
        updateRoom(room.id, (r) => ({ ...r, placements: r.placements.filter((p) => p.id !== existing.id) }));
        setSelectedPlacement(null);
      }
      return;
    }
    if (tool.kind === 'select') {
      setSelectedPlacement(existing?.id ?? null);
      return;
    }
    if (tool.kind === 'room') return;
    if (isLocked(tool.type)) return setMessage('Denne er ikke låst opp ennå.');
    if (tool.kind === 'monster' && tool.elite && isLocked('elite')) return setMessage('Eliter er ikke låst opp ennå.');
    // Final boss: replaces the current one.
    if (tool.kind === 'monster' && isBossId(tool.type)) {
      if (!isBossRoom(room.template)) return setMessage('Sluttbossen må stå i bossrommet.');
      const why = placementProblem({ ...room, placements: room.placements.filter((p) => !(p.kind === 'monster' && isBossId(p.type))) }, local, { kind: 'monster', type: tool.type });
      if (why) return setMessage(`Kan ikke stå der: ${why}.`);
      updateRoom(room.id, (r) => ({
        ...r,
        placements: [...r.placements.filter((p) => !(p.kind === 'monster' && isBossId(p.type))), { id: newId('b'), kind: 'monster', type: tool.type, tile: local }],
      }));
      sfx.click();
      return;
    }
    const placement: Placement =
      tool.kind === 'monster'
        ? { id: newId('m'), kind: 'monster', type: tool.type, tile: local, ...(tool.elite ? { elite: true } : {}) }
        : { id: newId('t'), kind: 'trap', type: tool.type, tile: local, ...(DIRECTIONAL.includes(tool.type) ? { rotation: tool.rotation } : {}) };
    const why = placementProblem(room, local, placement);
    if (why) return setMessage(`Kan ikke stå der: ${why}.`);
    if (bp + placementCost(placement) > limits.buildPoints) return setMessage(`Ikke nok byggepoeng (${bp + placementCost(placement)} av ${limits.buildPoints}).`);
    updateRoom(room.id, (r) => ({ ...r, placements: [...r.placements, placement] }));
    setMessage(null);
    sfx.click();
  };

  const onPointerDown = (e: React.PointerEvent) => {
    const tile = toTile(e);
    if (editingRoom) onRoomClick(tile);
    else onCastleClick(tile);
  };
  const onPointerMove = (e: React.PointerEvent) => {
    if (editingRoom || e.pointerType === 'touch') return;
    const t = toTile(e);
    const c = { x: Math.floor(t.x / CELL_TILES), y: Math.floor(t.y / CELL_TILES) };
    if (c.x < 0 || c.y < 0 || c.x > 5 || c.y > 5) setHover(null);
    else if (!hover || hover.x !== c.x || hover.y !== c.y) setHover(c);
  };

  // ----------------------------------------------------------- actions
  const rotateRoom = () => {
    if (!room) return;
    const next = { ...room, rotation: rotateBy(room.rotation) };
    if (!roomFits(castle, next, room.id)) return setMessage('Rommet får ikke plass når det roteres.');
    updateRoom(room.id, () => next);
  };
  const moveRoom = (dx: number, dy: number) => {
    if (!room) return;
    const next = { ...room, cell: { x: room.cell.x + dx, y: room.cell.y + dy } };
    if (!roomFits(castle, next, room.id)) return setMessage('Rommet får ikke plass der.');
    updateRoom(room.id, () => next);
  };
  const rotatePlacement = () => {
    if (!room || !selectedPlacement) return;
    updateRoom(room.id, (r) => ({
      ...r,
      placements: r.placements.map((p) => (p.id === selectedPlacement && p.kind === 'trap' ? { ...p, rotation: rotateBy(p.rotation ?? 0) } : p)),
    }));
  };
  const save = () => {
    const next = dirty ? { ...castle, version: castle.version + 1 } : castle;
    setCastle(next);
    setDirty(false);
    onSave(next);
    setMessage('Lagret.');
    return next;
  };
  const roomIndex = room ? castle.rooms.findIndex((r) => r.id === room.id) : -1;

  const statusText =
    state.kind === 'live' ? 'Live – andre kan raide slottet' : state.kind === 'adjusted' ? 'Live (justert etter validering)' : `Må valideres: ${state.reason}`;

  // --------------------------------------------------------------- UI
  return (
    <div className="editor">
      <header className="editor-head">
        <input
          className="castle-name"
          value={castle.name}
          maxLength={32}
          onChange={(e) => change({ ...castle, name: e.target.value })}
          aria-label="Navn på slottet"
        />
        <div className="meters">
          <span className={bp > limits.buildPoints ? 'bad' : ''}>
            {bp}/{limits.buildPoints} BP
          </span>
          <span className={castle.rooms.length > limits.maxRooms ? 'bad' : ''}>
            {castle.rooms.length}/{limits.maxRooms} rom
          </span>
          <span>Hjerte {castle.heartLevel}</span>
        </div>
        <div className={`status ${state.kind}`}>{statusText}</div>
        <div className="head-buttons">
          <button onClick={save} disabled={!dirty}>
            Lagre
          </button>
          <button
            onClick={() => {
              const c = dirty ? save() : castle;
              if (problems.length === 0) onTest(c, Math.max(0, roomIndex));
              else setMessage('Rett opp problemene først.');
            }}
          >
            Test {room ? 'fra rommet' : ''}
          </button>
          <button
            className="primary-small"
            onClick={() => {
              const c = dirty ? save() : castle;
              if (problems.length === 0) onValidate(c);
              else setMessage('Rett opp problemene først.');
            }}
          >
            Valider
          </button>
          <button
            onClick={() => {
              setJsonText(JSON.stringify(castle, null, 1));
              setShowJson('export');
            }}
          >
            Del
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

      <div className="editor-body">
        <div className="editor-canvas" ref={wrapRef}>
          <canvas ref={canvasRef} onPointerDown={onPointerDown} onPointerMove={onPointerMove} onPointerLeave={() => setHover(null)} />
          {editingRoom && room && (
            <div className="canvas-bar">
              <button onClick={() => setEditingRoom(false)}>← Hele slottet</button>
              <b>{ROOM_TEMPLATES[room.template].name}</b>
              {selectedPlacement && <span>Trykk på den valgte en gang til for å fjerne den</span>}
            </div>
          )}
          {!editingRoom && room && (
            <div className="canvas-bar">
              <b>{ROOM_TEMPLATES[room.template].name}</b>
              <button onClick={() => setEditingRoom(true)}>Rediger innhold</button>
              <button onClick={rotateRoom}>Roter</button>
              <button onClick={() => moveRoom(0, -1)} aria-label="Flytt opp">
                ↑
              </button>
              <button onClick={() => moveRoom(0, 1)} aria-label="Flytt ned">
                ↓
              </button>
              <button onClick={() => moveRoom(-1, 0)} aria-label="Flytt venstre">
                ←
              </button>
              <button onClick={() => moveRoom(1, 0)} aria-label="Flytt høyre">
                →
              </button>
            </div>
          )}
        </div>

        <aside className="palette">
          <div className="tools">
            <button className={tool.kind === 'select' ? 'on' : ''} onClick={() => setTool({ kind: 'select' })}>
              Velg
            </button>
            <button className={tool.kind === 'erase' ? 'on' : ''} onClick={() => setTool({ kind: 'erase' })}>
              Fjern
            </button>
            {selectedPlacement && editingRoom && (
              <button onClick={rotatePlacement} title="Roter fellen">
                Roter felle
              </button>
            )}
          </div>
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

          {tab === 'rooms' && (
            <div className="items">
              <p className="hint">Velg et rom og trykk på en tom rute i rutenettet. Trykk på et rom for å flytte, rotere eller fylle det.</p>
              {ROOM_TEMPLATE_LIST.map((t, i) => (
                <Fragment key={t.id}>
                {t.boss && !ROOM_TEMPLATE_LIST[i - 1]?.boss && <p className="hint">Bossrom: ett per slott. Velg et annet for å bytte. Bossen våkner først når helten er langt inne, og da låses porten.</p>}
                <button
                  className={`item ${tool.kind === 'room' && tool.template === t.id ? 'on' : ''}`}
                  onClick={() => setTool({ kind: 'room', template: t.id, rotation: tool.kind === 'room' ? tool.rotation : 0 })}
                >
                  <b>{t.name}</b>
                  <small>
                    {t.cellsW} × {t.cellsH}
                    {t.boss ? ` · ${t.boss.size} bossrom` : ''} · {t.description}
                  </small>
                </button>
                </Fragment>
              ))}
              {tool.kind === 'room' && (
                <button className="item" onClick={() => setTool({ ...tool, rotation: rotateBy(tool.rotation) })}>
                  <b>Rotasjon for nytt rom: {tool.rotation}°</b>
                </button>
              )}
            </div>
          )}

          {tab === 'monsters' && (
            <div className="items">
              <p className="hint">{editingRoom ? 'Trykk på gulvet for å plassere.' : 'Åpne et rom med «Rediger innhold» først.'}</p>
              <label className="elite-toggle">
                <input
                  type="checkbox"
                  checked={tool.kind === 'monster' && tool.elite}
                  onChange={(e) => {
                    if (tool.kind !== 'monster') return;
                    if (e.target.checked && !ensureUnlocked('elite', 'Eliter')) return;
                    setTool({ ...tool, elite: e.target.checked });
                  }}
                  disabled={tool.kind !== 'monster' || isBossId(tool.type)}
                />
                Elite (×{ELITE.buildPointFactor} BP, vokter bonuskister i rommet){isLocked('elite') ? ` · låst (${lockText('elite')})` : ''}
              </label>
              {NORMAL_MONSTERS.map((id) => (
                <PaletteItem
                  key={id}
                  on={tool.kind === 'monster' && tool.type === id}
                  locked={isLocked(id)}
                  lockText={lockText(id)}
                  color={MONSTER_STYLE[id].color}
                  label={MONSTER_STYLE[id].label}
                  name={MONSTERS[id].name}
                  detail={`${MONSTERS[id].buildPoints} BP · ${MONSTERS[id].description}`}
                  onClick={() => ensureUnlocked(id, MONSTERS[id].name) && setTool({ kind: 'monster', type: id, elite: tool.kind === 'monster' ? tool.elite : false })}
                />
              ))}
              <p className="hint">Sluttboss (bare i skattkammeret, gratis):</p>
              {BOSS_IDS.map((id) => (
                <PaletteItem
                  key={id}
                  on={tool.kind === 'monster' && tool.type === id}
                  locked={isLocked(id)}
                  lockText={lockText(id)}
                  color={MONSTER_STYLE[id].color}
                  label={MONSTER_STYLE[id].label}
                  name={MONSTERS[id].name}
                  detail={MONSTERS[id].description}
                  onClick={() => ensureUnlocked(id, MONSTERS[id].name) && setTool({ kind: 'monster', type: id, elite: false })}
                />
              ))}
            </div>
          )}

          {tab === 'traps' && (
            <div className="items">
              <p className="hint">{editingRoom ? 'Trykk på gulvet for å plassere. Piler viser retning.' : 'Åpne et rom med «Rediger innhold» først.'}</p>
              {tool.kind === 'trap' && DIRECTIONAL.includes(tool.type) && (
                <button className="item" onClick={() => setTool({ ...tool, rotation: rotateBy(tool.rotation) })}>
                  <b>Retning for ny felle: {['øst', 'sør', 'vest', 'nord'][tool.rotation / 90]}</b>
                </button>
              )}
              {TRAP_IDS.map((id) => (
                <PaletteItem
                  key={id}
                  on={tool.kind === 'trap' && tool.type === id}
                  locked={isLocked(id)}
                  lockText={lockText(id)}
                  color={TRAP_STYLE[id].color}
                  label={TRAP_STYLE[id].label}
                  name={TRAPS[id].name}
                  detail={`${TRAPS[id].buildPoints} BP · ${TRAPS[id].description}`}
                  square
                  onClick={() => ensureUnlocked(id, TRAPS[id].name) && setTool({ kind: 'trap', type: id, rotation: tool.kind === 'trap' ? tool.rotation : 0 })}
                />
              ))}
            </div>
          )}
        </aside>
      </div>

      <footer className="editor-foot">
        {message && <div className="message">{message}</div>}
        {problems.length > 0 ? (
          <ul className="problems">
            {problems.slice(0, 6).map((p) => (
              <li key={p}>{p}</li>
            ))}
            {problems.length > 6 && <li>… og {problems.length - 6} til</li>}
          </ul>
        ) : (
          <div className="ok">Ingen problemer. {state.kind === 'needs-validation' ? 'Valider slottet for å gjøre det live.' : ''}</div>
        )}
        {editingRoom && room && room.placements.length > 0 && (
          <div className="room-list">
            {room.placements.map((p) => (
              <span key={p.id} className={p.id === selectedPlacement ? 'sel' : ''} onClick={() => setSelectedPlacement(p.id)}>
                {placementLabel(p)}
              </span>
            ))}
          </div>
        )}
      </footer>

      {showJson && (
        <div className="modal" onClick={() => setShowJson(null)}>
          <div className="card wide" onClick={(e) => e.stopPropagation()}>
            <h2>{showJson === 'export' ? 'Del slottet' : 'Hent et slott'}</h2>
            <p>
              {showJson === 'export'
                ? 'Kopier teksten og send den til noen. De kan lime den inn under «Hent».'
                : 'Lim inn teksten du har fått. Det erstatter slottet du redigerer nå.'}
            </p>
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
                      if (parsed.schemaVersion !== 1 || !Array.isArray(parsed.rooms)) throw new Error('feil format');
                      change({ ...parsed, id: castle.id, ownerId: castle.ownerId, heartLevel: castle.heartLevel, validation: null });
                      setShowJson(null);
                      setRoomId(null);
                      setEditingRoom(false);
                      setMessage('Slottet er hentet. Lagre og valider det.');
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

function PaletteItem(props: { on: boolean; locked: boolean; lockText?: string; color: string; label: string; name: string; detail: string; square?: boolean; onClick: () => void }) {
  return (
    <button className={`item ${props.on ? 'on' : ''} ${props.locked ? 'locked' : ''}`} onClick={props.onClick}>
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
    </button>
  );
}
