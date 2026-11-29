var DOOR_OFFSETS = [
	5,
	6,
	7
];
function blank(cellsW, cellsH) {
	return Array.from({ length: cellsH * 13 }, () => Array.from({ length: cellsW * 13 }, () => "#"));
}
function fill(g, x0, y0, x1, y1, ch) {
	for (let y = y0; y <= y1; y++) {
		const row = g[y];
		if (!row) continue;
		for (let x = x0; x <= x1; x++) if (x >= 0 && x < row.length) row[x] = ch;
	}
}
function put(g, points, ch) {
	for (const [x, y] of points) {
		const row = g[y];
		if (row && x >= 0 && x < row.length) row[x] = ch;
	}
}
function toRows(g) {
	return g.map((r) => r.join(""));
}
function template(id, name, description, cellsW, cellsH, doors, draw) {
	const g = blank(cellsW, cellsH);
	draw(g);
	return {
		id,
		name,
		description,
		cellsW,
		cellsH,
		rows: toRows(g),
		doors
	};
}
var d = (side, seg = 0) => ({
	side,
	seg
});
var LIST = [
	template("entrance", "Inngang", "Her starter raidet.", 1, 1, [d("N")], (g) => {
		fill(g, 1, 1, 11, 11, ".");
		put(g, [
			[3, 3],
			[9, 3],
			[3, 9],
			[9, 9]
		], "o");
		put(g, [[6, 7]], "S");
	}),
	template("treasure", "Skattkammer", "Målet. Hvelvet står mot bakveggen.", 1, 1, [d("S")], (g) => {
		fill(g, 1, 1, 11, 11, ".");
		put(g, [
			[2, 2],
			[10, 2],
			[2, 10],
			[10, 10]
		], "o");
		put(g, [[6, 2]], "T");
	}),
	template("corridor", "Korridor", "Smal inn og ut, litt bredere på midten.", 1, 1, [d("N"), d("S")], (g) => {
		fill(g, 5, 1, 7, 11, ".");
		fill(g, 4, 3, 8, 9, ".");
		fill(g, 3, 4, 9, 8, ".");
	}),
	template("corner", "Hjørne", "En blindsone rundt hjørnet.", 1, 1, [d("S"), d("E")], (g) => {
		fill(g, 4, 4, 11, 7, ".");
		fill(g, 4, 8, 8, 8, ".");
		fill(g, 5, 9, 7, 11, ".");
	}),
	template("hall", "Hall", "Åpent rom med fire søyler og dører på alle kanter.", 1, 1, [
		d("N"),
		d("E"),
		d("S"),
		d("W")
	], (g) => {
		fill(g, 1, 1, 11, 11, ".");
		put(g, [
			[3, 3],
			[9, 3],
			[3, 9],
			[9, 9]
		], "o");
	}),
	template("tjunction", "T-kryss", "Tre veier møtes.", 1, 1, [
		d("W"),
		d("E"),
		d("S")
	], (g) => {
		fill(g, 1, 4, 11, 8, ".");
		fill(g, 4, 4, 8, 11, ".");
	}),
	template("cross", "Kors", "Fire smale ganger og en liten plass i midten.", 1, 1, [
		d("N"),
		d("E"),
		d("S"),
		d("W")
	], (g) => {
		fill(g, 1, 5, 11, 7, ".");
		fill(g, 5, 1, 7, 11, ".");
		fill(g, 4, 4, 8, 8, ".");
	}),
	template("pillarhall", "Søylesal", "Mange søyler å gjemme seg bak.", 1, 1, [d("N"), d("S")], (g) => {
		fill(g, 1, 1, 11, 11, ".");
		for (const x of [
			2,
			4,
			8,
			10
		]) for (const y of [
			3,
			6,
			9
		]) put(g, [[x, y]], "o");
	}),
	template("bridge", "Bro", "En smal bro over et stup. Ikke bli dyttet.", 1, 1, [d("N"), d("S")], (g) => {
		fill(g, 1, 1, 11, 11, "~");
		fill(g, 1, 1, 11, 2, ".");
		fill(g, 1, 10, 11, 11, ".");
		fill(g, 5, 1, 7, 11, ".");
		fill(g, 3, 5, 9, 7, ".");
	}),
	template("maze", "Irrgang", "Veien går i sikksakk.", 1, 1, [d("N"), d("S")], (g) => {
		fill(g, 1, 1, 11, 11, ".");
		fill(g, 1, 4, 8, 4, "#");
		fill(g, 4, 8, 11, 8, "#");
	}),
	template("arena", "Arena", "Rundt rom uten steder å gjemme seg.", 1, 1, [d("W"), d("E")], (g) => {
		for (let y = 1; y <= 11; y++) for (let x = 1; x <= 11; x++) if ((x - 6) ** 2 + (y - 6) ** 2 <= 30.25) put(g, [[x, y]], ".");
	}),
	template("dining", "Spisesal", "Lange bord, og en midtgang mellom dem.", 1, 1, [d("N"), d("S")], (g) => {
		fill(g, 1, 1, 11, 11, ".");
		fill(g, 2, 3, 4, 4, "t");
		fill(g, 8, 3, 10, 4, "t");
		fill(g, 2, 8, 4, 9, "t");
		fill(g, 8, 8, 10, 9, "t");
	}),
	template("longhall", "Langhall", "Dobbelt så lang. Perfekt for skyttere.", 2, 1, [
		d("W"),
		d("E"),
		d("N", 1),
		d("S", 0)
	], (g) => {
		fill(g, 1, 1, 24, 11, ".");
		put(g, [
			[6, 3],
			[6, 9],
			[12, 3],
			[12, 9],
			[13, 3],
			[13, 9],
			[19, 3],
			[19, 9]
		], "o");
	})
];
var ROOM_TEMPLATES = Object.fromEntries(LIST.map((t) => [t.id, t]));
// src/core/types.ts
var BOSS_IDS = [
	"troll_chieftain",
	"snot_king",
	"fire_witch"
];
var isBossId = (id) => BOSS_IDS.includes(id);
var MAP_TILES = 78;
var Tile = /* @__PURE__ */ function(Tile) {
	Tile[Tile["Floor"] = 0] = "Floor";
	Tile[Tile["Wall"] = 1] = "Wall";
	Tile[Tile["Pillar"] = 2] = "Pillar";
	Tile[Tile["Vault"] = 3] = "Vault";
	Tile[Tile["Pit"] = 4] = "Pit";
	Tile[Tile["Table"] = 5] = "Table";
	return Tile;
}({});
/** Tiles you can walk on. */
function tileWalkable(t) {
	return t === 0;
}
/** Tiles you can see and shoot across. */
function tileTransparent(t) {
	return t === 0 || t === 4 || t === 5;
}
var SIDE_ORDER = [
	"N",
	"E",
	"S",
	"W"
];
var OPPOSITE$1 = {
	N: "S",
	S: "N",
	E: "W",
	W: "E"
};
var SIDE_STEP = {
	N: {
		x: 0,
		y: -1
	},
	S: {
		x: 0,
		y: 1
	},
	E: {
		x: 1,
		y: 0
	},
	W: {
		x: -1,
		y: 0
	}
};
/** Rotates a side clockwise by a rotation. */
function rotateSide(side, rotation) {
	return SIDE_ORDER[(SIDE_ORDER.indexOf(side) + rotation / 90) % 4];
}
/**
* Rotates a tile position clockwise inside a w × h grid (w, h before rotation).
* Defaults to one square cell.
*/
function rotateLocal(pos, rotation, w = 13, h = 13) {
	let { x, y } = pos;
	let cw = w;
	let ch = h;
	for (let i = 0; i < rotation / 90; i++) {
		const nx = ch - 1 - y;
		const ny = x;
		x = nx;
		y = ny;
		[cw, ch] = [ch, cw];
	}
	return {
		x,
		y
	};
}
/** Size in cells of a template after rotation. */
function rotatedCells(t, rotation) {
	return rotation === 90 || rotation === 270 ? {
		w: t.cellsH,
		h: t.cellsW
	} : {
		w: t.cellsW,
		h: t.cellsH
	};
}
function charToTile(ch) {
	switch (ch) {
		case "#": return 1;
		case "o": return 2;
		case "T": return 3;
		case "~": return 4;
		case "t": return 5;
		default: return 0;
	}
}
/** Local edge tiles of a door, before rotation. */
function doorTiles(t, door) {
	const w = t.cellsW * 13;
	const h = t.cellsH * 13;
	const base = door.seg * 13;
	return DOOR_OFFSETS.map((o) => {
		switch (door.side) {
			case "N": return {
				x: base + o,
				y: 0
			};
			case "S": return {
				x: base + o,
				y: h - 1
			};
			case "W": return {
				x: 0,
				y: base + o
			};
			case "E": return {
				x: w - 1,
				y: base + o
			};
		}
	});
}
function buildCastleMap(castle) {
	const width = MAP_TILES;
	const height = MAP_TILES;
	const tiles = new Uint8Array(width * height).fill(1);
	const roomOf = new Int16Array(width * height).fill(-1);
	const errors = [];
	const monsters = [];
	const traps = [];
	const links = [];
	let heroStart = null;
	let vault = null;
	const idx = (x, y) => y * width + x;
	const occupied = /* @__PURE__ */ new Map();
	const validRoom = [];
	const doors = [];
	const doorAt = /* @__PURE__ */ new Map();
	castle.rooms.forEach((room, r) => {
		const t = ROOM_TEMPLATES[room.template];
		if (!t) {
			errors.push(`Rom ${room.id} har en ukjent mal.`);
			validRoom.push(false);
			return;
		}
		const size = rotatedCells(t, room.rotation);
		const cells = [];
		for (let cy = room.cell.y; cy < room.cell.y + size.h; cy++) for (let cx = room.cell.x; cx < room.cell.x + size.w; cx++) cells.push(`${cx},${cy}`);
		if (room.cell.x < 0 || room.cell.y < 0 || room.cell.x + size.w > 6 || room.cell.y + size.h > 6) {
			errors.push(`Rom ${room.id} ligger utenfor rutenettet.`);
			validRoom.push(false);
			return;
		}
		if (cells.some((c) => occupied.has(c))) {
			errors.push(`Rom ${room.id} overlapper et annet rom.`);
			validRoom.push(false);
			return;
		}
		for (const c of cells) occupied.set(c, r);
		validRoom.push(true);
		const tw = t.cellsW * 13;
		const th = t.cellsH * 13;
		const ox = room.cell.x * 13;
		const oy = room.cell.y * 13;
		for (let ly = 0; ly < th; ly++) {
			const row = t.rows[ly] ?? "";
			for (let lx = 0; lx < tw; lx++) {
				const ch = row[lx] ?? "#";
				const p = rotateLocal({
					x: lx,
					y: ly
				}, room.rotation, tw, th);
				const wx = ox + p.x;
				const wy = oy + p.y;
				tiles[idx(wx, wy)] = charToTile(ch);
				roomOf[idx(wx, wy)] = r;
				if (ch === "S") {
					if (heroStart) errors.push("Slottet har mer enn én inngang.");
					heroStart = {
						x: wx + .5,
						y: wy + .5
					};
				}
				if (ch === "T") {
					if (vault) errors.push("Slottet har mer enn ett skattkammer.");
					vault = {
						x: wx + .5,
						y: wy + .5
					};
				}
			}
		}
		for (const door of t.doors) {
			const world = doorTiles(t, door).map((p) => {
				const q = rotateLocal(p, room.rotation, tw, th);
				return {
					x: ox + q.x,
					y: oy + q.y
				};
			});
			const rec = {
				room: r,
				side: rotateSide(door.side, room.rotation),
				tiles: world
			};
			const i = doors.push(rec) - 1;
			for (const p of world) doorAt.set(`${p.x},${p.y}`, i);
		}
	});
	for (const door of doors) {
		const step = SIDE_STEP[door.side];
		const mid = door.tiles[1];
		const otherIndex = doorAt.get(`${mid.x + step.x},${mid.y + step.y}`);
		if (otherIndex === void 0) continue;
		const other = doors[otherIndex];
		if (other.room === door.room || other.side !== OPPOSITE$1[door.side]) continue;
		if (door.room < other.room) links.push([door.room, other.room]);
		for (const p of door.tiles) tiles[idx(p.x, p.y)] = 0;
	}
	castle.rooms.forEach((room, r) => {
		if (!validRoom[r]) return;
		const t = ROOM_TEMPLATES[room.template];
		const tw = t.cellsW * 13;
		const th = t.cellsH * 13;
		for (const pl of room.placements) {
			const p = rotateLocal(pl.tile, room.rotation, tw, th);
			const wx = room.cell.x * 13 + p.x;
			const wy = room.cell.y * 13 + p.y;
			if (tiles[idx(wx, wy)] !== 0) {
				errors.push(`${pl.id} står ikke på gulvet i rom ${room.id}.`);
				continue;
			}
			if (pl.kind === "monster") {
				if (isBossId(pl.type) && room.template !== "treasure") errors.push(`Sluttbossen ${pl.id} må stå i skattkammeret.`);
				if (isBossId(pl.type) && pl.elite) errors.push(`Sluttbossen ${pl.id} kan ikke være elite.`);
				monsters.push({
					placementId: pl.id,
					type: pl.type,
					elite: !!pl.elite && !isBossId(pl.type),
					room: r,
					pos: {
						x: wx + .5,
						y: wy + .5
					}
				});
			} else {
				const total = ((pl.rotation ?? 0) + room.rotation) % 360;
				traps.push({
					placementId: pl.id,
					type: pl.type,
					tile: {
						x: wx,
						y: wy
					},
					dir: SIDE_STEP[rotateSide("E", total)]
				});
			}
		}
	});
	const bosses = monsters.filter((m) => isBossId(m.type)).length;
	if (bosses === 0) errors.push("Skattkammeret mangler en sluttboss.");
	if (bosses > 1) errors.push("Slottet kan bare ha én sluttboss.");
	if (!heroStart) errors.push("Slottet mangler en inngang.");
	if (!vault) errors.push("Slottet mangler et skattkammer.");
	const entranceRoom = castle.rooms.findIndex((rm) => rm.template === "entrance");
	if (entranceRoom >= 0) {
		const seen = /* @__PURE__ */ new Set([entranceRoom]);
		const queue = [entranceRoom];
		while (queue.length > 0) {
			const cur = queue.shift();
			for (const [a, b] of links) {
				const next = a === cur ? b : b === cur ? a : -1;
				if (next >= 0 && !seen.has(next)) {
					seen.add(next);
					queue.push(next);
				}
			}
		}
		castle.rooms.forEach((rm, i) => {
			if (validRoom[i] && !seen.has(i)) errors.push(`Rom ${rm.id} er ikke koblet til inngangen.`);
		});
	}
	const start = heroStart;
	const goal = vault;
	if (start && goal) {
		const dist = floodDistances(walkMask(tiles), width, height, Math.floor(start.x), Math.floor(start.y));
		const gx = Math.floor(goal.x);
		const gy = Math.floor(goal.y);
		if (![
			[gx + 1, gy],
			[gx - 1, gy],
			[gx, gy + 1],
			[gx, gy - 1]
		].some(([x, y]) => (dist[idx(x, y)] ?? -1) >= 0)) errors.push("Det finnes ingen vei fra inngangen til skattkammeret.");
	}
	return {
		width,
		height,
		tiles,
		roomOf,
		heroStart: start ?? {
			x: .5,
			y: .5
		},
		vault: goal ?? {
			x: .5,
			y: .5
		},
		monsters,
		traps,
		links,
		errors
	};
}
function walkMask(tiles) {
	const out = new Uint8Array(tiles.length);
	for (let i = 0; i < tiles.length; i++) out[i] = tileWalkable(tiles[i]) ? 1 : 0;
	return out;
}
function sightMask(tiles) {
	const out = new Uint8Array(tiles.length);
	for (let i = 0; i < tiles.length; i++) out[i] = tileTransparent(tiles[i]) ? 1 : 0;
	return out;
}
/**
* Breadth-first distances (in steps) from a tile to every walkable tile.
* Unreachable tiles get -1. Used for validity checks, monster chasing and the bot.
*/
function floodDistances(walk, width, height, sx, sy) {
	const dist = new Int32Array(width * height).fill(-1);
	if (sx < 0 || sy < 0 || sx >= width || sy >= height) return dist;
	if (walk[sy * width + sx] !== 1) return dist;
	const queue = new Int32Array(width * height);
	let head = 0;
	let tail = 0;
	queue[tail++] = sy * width + sx;
	dist[sy * width + sx] = 0;
	while (head < tail) {
		const cur = queue[head++];
		const cx = cur % width;
		const cy = (cur - cx) / width;
		const nd = dist[cur] + 1;
		if (cx + 1 < width && dist[cur + 1] === -1 && walk[cur + 1] === 1) {
			dist[cur + 1] = nd;
			queue[tail++] = cur + 1;
		}
		if (cx > 0 && dist[cur - 1] === -1 && walk[cur - 1] === 1) {
			dist[cur - 1] = nd;
			queue[tail++] = cur - 1;
		}
		if (cy + 1 < height && dist[cur + width] === -1 && walk[cur + width] === 1) {
			dist[cur + width] = nd;
			queue[tail++] = cur + width;
		}
		if (cy > 0 && dist[cur - width] === -1 && walk[cur - width] === 1) {
			dist[cur - width] = nd;
			queue[tail++] = cur - width;
		}
	}
	return dist;
}
// src/core/content.ts
/** Shared by all classes in M2. Moves to the ability system in M7. */
var DASH = {
	distance: 4,
	duration: .2,
	cooldown: 4
};
var POTIONS = {
	perRaid: 3,
	/** Share of max HP restored. */
	heal: .4,
	cooldown: 1
};
/** Brief invulnerability after taking a hit, so swarms don't stack instantly. */
var HURT_INVULNERABLE = .25;
var HERO_RADIUS = .35;
/** cos/sin of −30°, −15°, 0°, 15°, 30°: a 60° fan of five directions. */
var FAN_60 = [
	[.8660254037844387, -.5],
	[.9659258262890683, -.25881904510252074],
	[1, 0],
	[.9659258262890683, .25881904510252074],
	[.8660254037844387, .5]
];
var CLASSES = {
	knight: {
		id: "knight",
		name: "Ridder",
		weapon: "Sverd og skjold",
		maxHp: 100,
		speed: 4.5,
		attack: {
			kind: "melee",
			name: "Sverdslag",
			damage: 12,
			cooldown: .45,
			arcDegrees: 100,
			arcCos: .6427876096865394,
			range: 1.2,
			knockback: .35
		},
		skill: {
			kind: "whirl",
			name: "Virvel",
			cooldown: 8,
			hits: 3,
			damagePerHit: 8,
			radius: 1.8,
			duration: .6,
			moveFactor: .6
		}
	},
	hunter: {
		id: "hunter",
		name: "Jeger",
		weapon: "Bue",
		maxHp: 85,
		speed: 4.8,
		attack: {
			kind: "shot",
			name: "Pil",
			damage: 10,
			cooldown: .4,
			speed: 14,
			range: 9
		},
		skill: {
			kind: "multishot",
			name: "Flerskudd",
			cooldown: 6,
			arrows: 5,
			damage: 8,
			speed: 14,
			range: 8,
			fan: FAN_60
		}
	}
};
var MONSTERS = {
	snotling: {
		name: "Snørrling",
		description: "Svak, rask og aldri alene. Roper på vennene sine.",
		maxHp: 18,
		damage: 4,
		speed: 3.5,
		radius: .3,
		aggroRange: 4,
		callRange: 3,
		goldDrop: 2,
		buildPoints: 1,
		unlockGold: 0,
		behaviour: {
			kind: "melee",
			attackRange: .45,
			windup: .3,
			attackCooldown: 1,
			knockback: 0
		}
	},
	skeleton_archer: {
		name: "Skjelettskytter",
		description: "Skyter fra avstand og rygger unna når du kommer nær.",
		maxHp: 24,
		damage: 8,
		speed: 2,
		radius: .3,
		aggroRange: 6,
		callRange: 3,
		goldDrop: 4,
		buildPoints: 3,
		unlockGold: 150,
		behaviour: {
			kind: "archer",
			range: 6,
			keepDistance: 4,
			fleeDistance: 2.5,
			windup: .5,
			attackCooldown: 1.6,
			projectileSpeed: 9
		}
	},
	troll: {
		name: "Troll",
		description: "Tregt og tungt. Lader opp et slag som kaster deg bakover.",
		maxHp: 120,
		damage: 18,
		speed: 1.6,
		radius: .5,
		aggroRange: 4,
		callRange: 3,
		goldDrop: 10,
		buildPoints: 6,
		unlockGold: 400,
		behaviour: {
			kind: "melee",
			attackRange: .6,
			windup: .8,
			attackCooldown: 2,
			knockback: 1.5
		}
	},
	shaman: {
		name: "Sjaman",
		description: "Helbreder allierte i nærheten. Holder seg bak de andre.",
		maxHp: 30,
		damage: 0,
		speed: 2,
		radius: .3,
		aggroRange: 5,
		callRange: 4,
		goldDrop: 5,
		buildPoints: 4,
		unlockGold: 600,
		behaviour: {
			kind: "healer",
			keepDistance: 5,
			healRadius: 3,
			healPerPulse: 3,
			pulseEvery: .5
		}
	},
	bomb_beetle: {
		name: "Bombebille",
		description: "Løper rett på deg og eksploderer. Drep den før lunta brenner ut.",
		maxHp: 12,
		damage: 25,
		speed: 4.2,
		radius: .3,
		aggroRange: 5,
		callRange: 2,
		goldDrop: 3,
		buildPoints: 2,
		unlockGold: 250,
		behaviour: {
			kind: "bomber",
			triggerRange: .4,
			fuse: .5,
			blastRadius: 1.8
		}
	},
	shield_guard: {
		name: "Skjoldvakt",
		description: "Tar knapt skade forfra. Snur seg sakte – gå rundt den.",
		maxHp: 60,
		damage: 10,
		speed: 2.2,
		radius: .4,
		aggroRange: 4,
		callRange: 3,
		goldDrop: 6,
		buildPoints: 4,
		unlockGold: 350,
		behaviour: {
			kind: "guard",
			attackRange: .55,
			windup: .5,
			attackCooldown: 1.4,
			knockback: .5,
			blockFactor: .2,
			blockCos: .5,
			turnRate: .06
		}
	},
	fire_imp: {
		name: "Ildimp",
		description: "Kaster ildkuler som eksploderer der du stod. Ikke bli stående.",
		maxHp: 20,
		damage: 14,
		speed: 2.6,
		radius: .3,
		aggroRange: 6,
		callRange: 3,
		goldDrop: 5,
		buildPoints: 4,
		unlockGold: 450,
		behaviour: {
			kind: "lobber",
			range: 6.5,
			keepDistance: 4.5,
			windup: .6,
			attackCooldown: 2.5,
			projectileSpeed: 6,
			blastRadius: 1.2
		}
	},
	mimic: {
		name: "Mimik",
		description: "Ser ut som en kiste. Biter hardt når du kommer for nær.",
		maxHp: 70,
		damage: 20,
		speed: 2.8,
		radius: .45,
		aggroRange: 1.8,
		callRange: 0,
		goldDrop: 15,
		buildPoints: 5,
		unlockGold: 500,
		behaviour: {
			kind: "mimic",
			revealRange: 1.8,
			attackRange: .5,
			windup: .4,
			attackCooldown: 1.5,
			knockback: .8
		}
	},
	troll_chieftain: {
		name: "Trollhøvdingen",
		description: "Sjefen for alle troll. Slår hardt, får bakken til å skjelve og stormer mot deg.",
		boss: true,
		maxHp: 600,
		damage: 24,
		speed: 1.8,
		radius: .75,
		aggroRange: 7,
		callRange: 6,
		goldDrop: 60,
		buildPoints: 15,
		unlockGold: 0,
		behaviour: {
			kind: "boss",
			keepDistance: 0,
			enrageAt: .5,
			enrageCooldownFactor: .65,
			patterns: [
				{
					kind: "quake",
					name: "Jordskjelv",
					maxDistance: 4.5,
					windup: 1.4,
					radius: 3.5,
					damage: 30,
					knockback: 1.5,
					cooldown: 9
				},
				{
					kind: "charge",
					name: "Stormløp",
					minDistance: 3.5,
					maxDistance: 9,
					windup: .8,
					distance: 7,
					speed: 10,
					damage: 22,
					knockback: 2,
					cooldown: 7
				},
				{
					kind: "slam",
					name: "Køllesmell",
					maxGap: .9,
					windup: .8,
					radius: 1.9,
					damage: 24,
					knockback: 2,
					cooldown: 2.2
				}
			]
		}
	},
	snot_king: {
		name: "Snørrkongen",
		description: "Den største snørrlingen av dem alle. Spruter slim og roper på undersåttene sine.",
		boss: true,
		maxHp: 480,
		damage: 16,
		speed: 2.2,
		radius: .7,
		aggroRange: 7,
		callRange: 6,
		goldDrop: 60,
		buildPoints: 15,
		unlockGold: 0,
		behaviour: {
			kind: "boss",
			keepDistance: 0,
			enrageAt: .5,
			enrageCooldownFactor: .65,
			patterns: [
				{
					kind: "summon",
					name: "Til meg, undersåtter!",
					windup: 1,
					monster: "snotling",
					count: 3,
					reserve: 9,
					cooldown: 10
				},
				{
					kind: "spray",
					name: "Snørrsprut",
					maxDistance: 6,
					windup: .7,
					count: 5,
					damage: 6,
					slowSeconds: 2,
					speed: 7,
					range: 7,
					cooldown: 5
				},
				{
					kind: "slam",
					name: "Kongebitt",
					maxGap: .8,
					windup: .6,
					radius: 1.4,
					damage: 16,
					knockback: 1,
					cooldown: 1.6
				}
			]
		}
	},
	fire_witch: {
		name: "Ildheksa",
		description: "Holder avstand, regner ild over deg og forsvinner når du kommer nær.",
		boss: true,
		maxHp: 380,
		damage: 16,
		speed: 2.4,
		radius: .45,
		aggroRange: 8,
		callRange: 6,
		goldDrop: 60,
		buildPoints: 15,
		unlockGold: 0,
		behaviour: {
			kind: "boss",
			keepDistance: 5,
			enrageAt: .5,
			enrageCooldownFactor: .65,
			patterns: [
				{
					kind: "quake",
					name: "Ildring",
					maxDistance: 2.4,
					windup: .8,
					radius: 2.3,
					damage: 20,
					knockback: 1.5,
					cooldown: 6
				},
				{
					kind: "blink",
					name: "Forsvinn",
					maxDistance: 2.6,
					distance: 5,
					cooldown: 5
				},
				{
					kind: "volley",
					name: "Ildregn",
					maxDistance: 9,
					windup: .9,
					count: 3,
					spread: 1.6,
					damage: 16,
					blastRadius: 1.3,
					speed: 6,
					cooldown: 3.5
				}
			]
		}
	}
};
/**
* Elite monsters are optional mid-way bosses: any normal monster can be made
* elite. They hit harder, live longer, stay in their room, guard the bonus
* chests in it, and gain one extra ability depending on their kind:
* melee kinds slam everything around them, archers fire three bolts,
* imps throw three fireballs, shamans heal twice as much over a wider area,
* bomb beetles explode bigger. Below half HP they become enraged.
*/
var ELITE = {
	hpFactor: 4,
	damageFactor: 1.5,
	goldFactor: 5,
	buildPointFactor: 4,
	/** Visual size; the collision radius stays the same. */
	scale: 1.35,
	slamRadius: 1.6,
	healFactor: 2,
	healRadiusFactor: 1.5,
	blastFactor: 1.6,
	enrageAt: .5,
	enrageCooldownFactor: .6,
	enrageSpeedFactor: 1.3,
	namePrefix: "Mektig"
};
var TRAPS = {
	spikes: {
		name: "Pigger",
		description: "Spretter opp og ned. Treffer monstre også.",
		damage: 10,
		blocks: false,
		buildPoints: 1,
		unlockGold: 0,
		behaviour: {
			kind: "spikes",
			upTime: 1,
			downTime: 1
		}
	},
	flamethrower: {
		name: "Flammekaster",
		description: "Spruter ild 4 ruter i én retning, 3 s på og 2 s av.",
		damage: 4,
		blocks: true,
		buildPoints: 3,
		unlockGold: 200,
		behaviour: {
			kind: "flamethrower",
			length: 4,
			onTime: 3,
			offTime: 2,
			pulseEvery: .25
		}
	},
	slime: {
		name: "Slimgulv",
		description: "Gjør alt som går gjennom 50 % tregere.",
		damage: 0,
		blocks: false,
		buildPoints: 2,
		unlockGold: 150,
		behaviour: {
			kind: "slime",
			radius: 1,
			slowFactor: .5
		}
	},
	barricade: {
		name: "Barrikade",
		description: "Sperrer veien til noen hugger den ned.",
		damage: 0,
		blocks: true,
		buildPoints: 2,
		unlockGold: 100,
		behaviour: {
			kind: "barricade",
			hp: 80
		}
	},
	hamster_wheel: {
		name: "Hamsterhjul",
		description: "Et knusehjul drevet av en svært motivert hamster. Ruller frem og tilbake.",
		damage: 12,
		blocks: false,
		buildPoints: 4,
		unlockGold: 300,
		behaviour: {
			kind: "wheel",
			reach: 2,
			speed: 2.5,
			radius: .55,
			knockback: 1.5,
			hitCooldown: 1
		}
	},
	arrow_trap: {
		name: "Pilfelle",
		description: "En statue som skyter en pil hvert 2,5 sekund.",
		damage: 8,
		blocks: true,
		buildPoints: 3,
		unlockGold: 250,
		behaviour: {
			kind: "arrow",
			every: 2.5,
			projectileSpeed: 9,
			range: 10
		}
	},
	bear_trap: {
		name: "Bjørnefelle",
		description: "Holder fast den som tråkker på den i 1,5 sekund.",
		damage: 6,
		blocks: false,
		buildPoints: 2,
		unlockGold: 150,
		behaviour: {
			kind: "beartrap",
			root: 1.5,
			rearm: 6
		}
	},
	powder_barrel: {
		name: "Kruttønne",
		description: "Eksploderer når noe treffer den. Kan brukes mot monstrene.",
		damage: 30,
		blocks: true,
		buildPoints: 2,
		unlockGold: 200,
		behaviour: {
			kind: "barrel",
			fuse: .5,
			blastRadius: 2.2
		}
	},
	bonus_chest: {
		name: "Bonuskiste",
		description: "Ekstra gull. Forseglet så lenge et elitemonster i samme rom lever.",
		damage: 0,
		blocks: true,
		buildPoints: 3,
		unlockGold: 250,
		behaviour: {
			kind: "chest",
			gold: 40,
			reach: 1.4
		}
	}
};
// src/core/rng.ts
function createRng(seed) {
	let s = seed >>> 0;
	const nextU32 = () => {
		s = s + 0x6d2b79f5 >>> 0;
		let t = s;
		t = Math.imul(t ^ t >>> 15, t | 1);
		t ^= t + Math.imul(t ^ t >>> 7, t | 61);
		return (t ^ t >>> 14) >>> 0;
	};
	return {
		next: () => nextU32() / 4294967296,
		int: (min, max) => min + nextU32() % (max - min + 1),
		state: () => s
	};
}
/** FNV-1a hash of a string, for seeds and state hashes. */
function hashString(text) {
	let h = 0x811c9dc5;
	for (let i = 0; i < text.length; i++) {
		h ^= text.charCodeAt(i);
		h = Math.imul(h, 16777619);
	}
	return h >>> 0;
}
// src/core/building.ts
/** Slottshjerte levels: limits for building. Gold costs live in economy.ts. */
var HEART_LEVELS = [
	{
		level: 1,
		maxRooms: 4,
		buildPoints: 20
	},
	{
		level: 2,
		maxRooms: 5,
		buildPoints: 30
	},
	{
		level: 3,
		maxRooms: 6,
		buildPoints: 42
	},
	{
		level: 4,
		maxRooms: 8,
		buildPoints: 56
	},
	{
		level: 5,
		maxRooms: 10,
		buildPoints: 72
	}
];
var MAX_HEART_LEVEL = HEART_LEVELS.length;
function heartLimits(level) {
	const row = HEART_LEVELS[Math.max(1, Math.min(MAX_HEART_LEVEL, level)) - 1] ?? HEART_LEVELS[0];
	return {
		maxRooms: row.maxRooms,
		buildPoints: row.buildPoints
	};
}
/** Build points one placement costs. Final bosses are free: every castle must have one. */
function placementCost(p) {
	if (p.kind === "monster") {
		if (isBossId(p.type)) return 0;
		return MONSTERS[p.type].buildPoints * (p.elite ? ELITE.buildPointFactor : 1);
	}
	return TRAPS[p.type].buildPoints;
}
function castleBuildPoints(c) {
	let sum = 0;
	for (const r of c.rooms) for (const p of r.placements) sum += placementCost(p);
	return sum;
}
/** Fingerprint of the rooms and doors. Changing it needs a full re-validation. */
function structureHash(c) {
	return hashString([...c.rooms].sort((a, b) => a.cell.y - b.cell.y || a.cell.x - b.cell.x).map((r) => `${r.template}@${r.cell.x},${r.cell.y}/${r.rotation}`).join(";")).toString(36);
}
/** Soft change = monsters and traps only, and at most 10 % more build points. */
function validationState(c) {
	const v = c.validation;
	if (!v) return {
		kind: "needs-validation",
		reason: "Slottet er ikke validert ennå."
	};
	if (v.structureHash !== structureHash(c)) return {
		kind: "needs-validation",
		reason: "Rom eller dører er endret."
	};
	if (castleBuildPoints(c) > v.bpAtValidation * 1.1 + .001) return {
		kind: "needs-validation",
		reason: "Mer enn 10 % flere byggepoeng enn ved validering."
	};
	return v.castleVersion === c.version ? { kind: "live" } : { kind: "adjusted" };
}
/** Validation record after the owner beat their own castle. */
function makeValidation(c, timeMs, killedPlacementIds) {
	const sleeping = [];
	for (const r of c.rooms) for (const p of r.placements) if (p.kind === "monster" && !isBossId(p.type) && !killedPlacementIds.has(p.id)) sleeping.push(p.id);
	return {
		castleVersion: c.version,
		structureHash: structureHash(c),
		bpAtValidation: castleBuildPoints(c),
		targetTimeMs: timeMs,
		sleepingPlacementIds: sleeping
	};
}
/** Everything wrong with a castle for its owner's heart level, in plain Norwegian. */
function castleProblems(c) {
	const map = buildCastleMap(c);
	const problems = [...map.errors];
	if (problems.length === 0 && trapsBlockVault(map)) problems.push("Feller som ikke kan ødelegges (flammekastere, pilfeller, kister) sperrer veien til skattkammeret.");
	const limits = heartLimits(c.heartLevel);
	if (c.rooms.length > limits.maxRooms) problems.push(`For mange rom: ${c.rooms.length} av maks ${limits.maxRooms} på hjertenivå ${c.heartLevel}.`);
	const bp = castleBuildPoints(c);
	if (bp > limits.buildPoints) problems.push(`For mange byggepoeng: ${bp} av maks ${limits.buildPoints}.`);
	for (const r of c.rooms) for (const p of r.placements) {
		const why = placementProblem(r, p.tile, p);
		if (why) problems.push(`${placementName(p)} i ${ROOM_TEMPLATES[r.template].name.toLowerCase()}: ${why}`);
	}
	return problems;
}
/** True if unbreakable blockers wall off the vault (barricades and barrels can be broken). */
function trapsBlockVault(map) {
	const walk = walkMask(map.tiles);
	for (const t of map.traps) {
		const b = TRAPS[t.type];
		if (b.blocks && b.behaviour.kind !== "barricade" && b.behaviour.kind !== "barrel") walk[t.tile.y * map.width + t.tile.x] = 0;
	}
	const dist = floodDistances(walk, map.width, map.height, Math.floor(map.heroStart.x), Math.floor(map.heroStart.y));
	const gx = Math.floor(map.vault.x);
	const gy = Math.floor(map.vault.y);
	return ![
		[gx + 1, gy],
		[gx - 1, gy],
		[gx, gy + 1],
		[gx, gy - 1]
	].some(([x, y]) => (dist[y * map.width + x] ?? -1) >= 0);
}
function placementName(p) {
	if (p.kind === "monster") return (p.elite ? `${ELITE.namePrefix} ` : "") + MONSTERS[p.type].name;
	return TRAPS[p.type].name;
}
/** The template character at a local tile. */
function templateChar(room, p) {
	return ROOM_TEMPLATES[room.template].rows[p.y]?.[p.x] ?? "#";
}
/** Local tiles of the door lanes: 3 tiles in from each door's centre. Only barricades may stand there. */
function doorLaneTiles(room) {
	const t = ROOM_TEMPLATES[room.template];
	const w = t.cellsW * 13;
	const h = t.cellsH * 13;
	const out = /* @__PURE__ */ new Set();
	const mid = DOOR_OFFSETS[1];
	for (const d of t.doors) {
		const base = d.seg * 13 + mid;
		for (let k = 1; k <= 3; k++) {
			if (d.side === "N") out.add(`${base},${k}`);
			if (d.side === "S") out.add(`${base},${h - 1 - k}`);
			if (d.side === "W") out.add(`${k},${base}`);
			if (d.side === "E") out.add(`${w - 1 - k},${base}`);
		}
	}
	return out;
}
function placementProblem(room, tile, p) {
	const ch = templateChar(room, tile);
	if (ch !== ".") return ch === "S" ? "helten starter her" : "ikke gulv";
	if (p.kind === "monster" && isBossId(p.type) && room.template !== "treasure") return "sluttbossen må stå i skattkammeret";
	if (!(p.kind === "trap" && p.type === "barricade") && doorLaneTiles(room).has(`${tile.x},${tile.y}`)) return "døråpningen må være fri (bare barrikader)";
	if (room.placements.find((q) => q.id !== p.id && q.tile.x === tile.x && q.tile.y === tile.y)) return "ruten er opptatt";
	return null;
}
// src/core/sim/geometry.ts
function walkable(g, tx, ty) {
	if (tx < 0 || ty < 0 || tx >= g.width || ty >= g.height) return false;
	return g.walk[ty * g.width + tx] === 1;
}
function transparent(g, tx, ty) {
	if (tx < 0 || ty < 0 || tx >= g.width || ty >= g.height) return false;
	return g.sight[ty * g.width + tx] === 1;
}
/** True if a circle at (x, y) with radius r overlaps any non-walkable tile. */
function circleHitsWall(g, x, y, r) {
	const minX = Math.floor(x - r);
	const maxX = Math.floor(x + r);
	const minY = Math.floor(y - r);
	const maxY = Math.floor(y + r);
	const r2 = r * r;
	for (let ty = minY; ty <= maxY; ty++) for (let tx = minX; tx <= maxX; tx++) {
		if (walkable(g, tx, ty)) continue;
		const cx = x < tx ? tx : x > tx + 1 ? tx + 1 : x;
		const cy = y < ty ? ty : y > ty + 1 ? ty + 1 : y;
		const dx = x - cx;
		const dy = y - cy;
		if (dx * dx + dy * dy < r2) return true;
	}
	return false;
}
/**
* Moves a circular body by (dx, dy), sliding along walls.
* Large moves are split into steps of at most 0.25 tiles so nothing tunnels.
*/
function moveBody(g, body, dx, dy, r) {
	const len = Math.sqrt(dx * dx + dy * dy);
	if (len === 0) return;
	const steps = Math.max(1, Math.ceil(len / .25));
	const sx = dx / steps;
	const sy = dy / steps;
	for (let i = 0; i < steps; i++) {
		let movedX = sx === 0;
		let movedY = sy === 0;
		if (sx !== 0 && !circleHitsWall(g, body.x + sx, body.y, r)) {
			body.x += sx;
			movedX = true;
		}
		if (sy !== 0 && !circleHitsWall(g, body.x, body.y + sy, r)) {
			body.y += sy;
			movedY = true;
		}
		if (!movedY && Math.abs(sy) > Math.abs(sx)) {
			const c = Math.floor(body.x) + .5;
			const nudge = Math.sign(c - body.x) * Math.min(Math.abs(c - body.x), Math.abs(sy));
			if (nudge !== 0 && !circleHitsWall(g, body.x + nudge, body.y, r)) body.x += nudge;
		} else if (!movedX && Math.abs(sx) > Math.abs(sy)) {
			const c = Math.floor(body.y) + .5;
			const nudge = Math.sign(c - body.y) * Math.min(Math.abs(c - body.y), Math.abs(sx));
			if (nudge !== 0 && !circleHitsWall(g, body.x, body.y + nudge, r)) body.y += nudge;
		}
	}
}
/** Line of sight between two points: no opaque tile along the segment. */
function hasLineOfSight(g, ax, ay, bx, by) {
	const dx = bx - ax;
	const dy = by - ay;
	const len = Math.sqrt(dx * dx + dy * dy);
	const steps = Math.max(1, Math.ceil(len / .25));
	for (let i = 1; i < steps; i++) {
		const t = i / steps;
		if (!transparent(g, Math.floor(ax + dx * t), Math.floor(ay + dy * t))) return false;
	}
	return true;
}
/** Clear walking line (used for "can I move straight there?"). */
function hasWalkLine(g, ax, ay, bx, by) {
	const dx = bx - ax;
	const dy = by - ay;
	const len = Math.sqrt(dx * dx + dy * dy);
	const steps = Math.max(1, Math.ceil(len / .25));
	for (let i = 1; i < steps; i++) {
		const t = i / steps;
		if (!walkable(g, Math.floor(ax + dx * t), Math.floor(ay + dy * t))) return false;
	}
	return true;
}
/** Can a circle of radius r slide straight from a to b without touching a wall? */
function hasClearPath(g, ax, ay, bx, by, r) {
	const dx = bx - ax;
	const dy = by - ay;
	const len = Math.sqrt(dx * dx + dy * dy);
	const steps = Math.max(1, Math.ceil(len / .2));
	for (let i = 1; i <= steps; i++) {
		const t = i / steps;
		if (circleHitsWall(g, ax + dx * t, ay + dy * t, r)) return false;
	}
	return true;
}
// src/core/sim/input.ts
var NO_INPUT = {
	moveX: 0,
	moveY: 0,
	aimX: 0,
	aimY: 0,
	attack: false,
	skill: false,
	dash: false,
	potion: false
};
var clampAxis = (v) => Math.max(-127, Math.min(127, Math.round(v * 127))) || 0;
/** Builds a quantized input from float directions in −1..1. */
function makeInput(moveX, moveY, aimX, aimY, flags = {}) {
	const len = Math.sqrt(moveX * moveX + moveY * moveY);
	const mx = len > 1 ? moveX / len : moveX;
	const my = len > 1 ? moveY / len : moveY;
	const alen = Math.sqrt(aimX * aimX + aimY * aimY);
	const ax = alen > 0 ? aimX / alen : 0;
	const ay = alen > 0 ? aimY / alen : 0;
	return {
		moveX: clampAxis(mx),
		moveY: clampAxis(my),
		aimX: clampAxis(ax),
		aimY: clampAxis(ay),
		attack: flags.attack ?? false,
		skill: flags.skill ?? false,
		dash: flags.dash ?? false,
		potion: flags.potion ?? false
	};
}
var FLAG_ATTACK = 1;
var FLAG_SKILL = 2;
var FLAG_DASH = 4;
var FLAG_POTION = 8;
function decodeInputs(data) {
	const bin = atob(data);
	if (bin.length % 6 !== 0) throw new Error("Ugyldig opptak");
	const out = [];
	const s8 = (v) => v > 127 ? v - 256 : v;
	for (let i = 0; i < bin.length; i += 6) {
		const run = bin.charCodeAt(i);
		const flags = bin.charCodeAt(i + 5);
		const input = {
			moveX: Math.max(-127, s8(bin.charCodeAt(i + 1))),
			moveY: Math.max(-127, s8(bin.charCodeAt(i + 2))),
			aimX: Math.max(-127, s8(bin.charCodeAt(i + 3))),
			aimY: Math.max(-127, s8(bin.charCodeAt(i + 4))),
			attack: (flags & FLAG_ATTACK) !== 0,
			skill: (flags & FLAG_SKILL) !== 0,
			dash: (flags & FLAG_DASH) !== 0,
			potion: (flags & FLAG_POTION) !== 0
		};
		for (let k = 0; k < run; k++) out.push(input);
	}
	return out;
}
// src/core/bot.ts
var Bot = class {
	sim;
	toVault;
	/** Distances to the vault around current blockers (refreshed now and then). */
	live = null;
	liveTick = -999;
	/** Livelock guard: when nothing gets hurt and the vault gets no closer, push in. */
	progressTick = 0;
	lastMonsterHp = -1;
	bestVaultDist = Number.MAX_SAFE_INTEGER;
	pushUntil = -1;
	/** The monster we're fighting: chased for a while even out of sight, so we don't dither at corners. */
	engaged = null;
	engagedUntil = -1;
	constructor(sim) {
		this.sim = sim;
		const { map } = sim;
		const tiles = map.tiles.slice();
		const vx = Math.floor(map.vault.x);
		const vy = Math.floor(map.vault.y);
		tiles[vy * map.width + vx] = Tile.Floor;
		this.toVault = floodDistances(walkMask(tiles), map.width, map.height, vx, vy);
	}
	input() {
		const sim = this.sim;
		const h = sim.hero;
		if (h.dead || sim.status !== "running") return NO_INPUT;
		const cls = CLASSES[h.classId];
		this.trackProgress();
		const pushing = sim.tick < this.pushUntil;
		const ranged = cls.attack.kind === "shot";
		const potion = h.hp < h.maxHp * .35 && h.potions > 0;
		const dodge = this.dodge();
		if (dodge) return makeInput(dodge.x, dodge.y, 0, 0, {
			potion,
			dash: dodge.dash
		});
		let target = null;
		let near = 0;
		for (const m of sim.monsters) {
			if (m.mode === "dead" || m.mode === "dormant" || !m.aware) continue;
			const dx = m.x - h.x;
			const dy = m.y - h.y;
			const dist = Math.sqrt(dx * dx + dy * dy);
			if (dist < 2.2) near++;
			if (dist > (ranged ? 7 : 4) || !hasLineOfSight(sim.grid, h.x, h.y, m.x, m.y)) continue;
			const reach = ranged ? pushing ? 2.2 : 7 : (cls.attack.kind === "melee" ? cls.attack.range : 1) + MONSTERS[m.type].radius;
			if (!target || dist < target.dist) target = {
				x: m.x,
				y: m.y,
				dist,
				reach
			};
		}
		if (target) {
			const picked = sim.monsters.find((m) => m.x === target.x && m.y === target.y) ?? null;
			this.engaged = picked;
			this.engagedUntil = sim.tick + 40;
		} else if (this.engaged && sim.tick < this.engagedUntil && this.engaged.mode !== "dead" && this.engaged.mode !== "dormant") {
			const m = this.engaged;
			const dist = Math.hypot(m.x - h.x, m.y - h.y);
			if (dist < 10) target = {
				x: m.x,
				y: m.y,
				dist,
				reach: ranged ? pushing ? 2.2 : 7 : (cls.attack.kind === "melee" ? cls.attack.range : 1) + MONSTERS[m.type].radius
			};
		}
		const boss = sim.boss;
		if (!target && boss && (boss.aware || h.room === boss.homeRoom)) {
			const dist = Math.hypot(boss.x - h.x, boss.y - h.y);
			const reach = ranged ? pushing ? 2.5 : 6 : (cls.attack.kind === "melee" ? cls.attack.range : 1) + MONSTERS[boss.type].radius;
			target = {
				x: boss.x,
				y: boss.y,
				dist,
				reach
			};
		}
		if (target) {
			const ax = target.x - h.x;
			const ay = target.y - h.y;
			const inReach = target.dist <= target.reach * .9;
			const skill = cls.skill.kind === "whirl" ? near >= 2 : inReach;
			const tooClose = ranged && !pushing && target.dist < 2.5;
			let mx = tooClose ? -ax : inReach ? 0 : ax;
			let my = tooClose ? -ay : inReach ? 0 : ay;
			if (!tooClose && !inReach && !hasClearPath(sim.grid, h.x, h.y, target.x, target.y, .35)) {
				const step = this.stepTowards(target.x, target.y);
				if (step) {
					mx = step.x - h.x;
					my = step.y - h.y;
				}
			}
			const clearShot = !ranged || hasClearPath(sim.grid, h.x, h.y, target.x, target.y, .15);
			if (ranged && inReach && !clearShot) {
				const step = this.stepTowards(target.x, target.y);
				if (step) {
					mx = step.x - h.x;
					my = step.y - h.y;
				}
			}
			return makeInput(mx, my, ax, ay, {
				attack: inReach && clearShot && hasLineOfSight(sim.grid, h.x, h.y, target.x, target.y),
				skill,
				potion
			});
		}
		const w = sim.map.width;
		const cx = Math.floor(h.x);
		const cy = Math.floor(h.y);
		const live = this.liveField();
		const field = (live[cy * w + cx] ?? -1) >= 0 ? live : this.toVault;
		const here = field[cy * w + cx] ?? -1;
		let bx = sim.map.vault.x;
		let by = sim.map.vault.y;
		let best = here;
		let nextTile = null;
		for (const [nx, ny] of [
			[cx, cy - 1],
			[cx + 1, cy],
			[cx, cy + 1],
			[cx - 1, cy]
		]) {
			const d = field[ny * w + nx] ?? -1;
			if (d >= 0 && d < best) {
				best = d;
				bx = nx + .5;
				by = ny + .5;
				nextTile = {
					x: nx,
					y: ny
				};
			}
		}
		if (nextTile && field === this.toVault) for (let k = 0; k < 4; k++) {
			const blocker = sim.blockerTrap(cx + (nextTile.x - cx) * (k + 1), cy + (nextTile.y - cy) * (k + 1));
			if (blocker && (blocker.type === "barricade" || blocker.type === "powder_barrel")) {
				const ax = blocker.tx + .5 - h.x;
				const ay = blocker.ty + .5 - h.y;
				const close = Math.sqrt(ax * ax + ay * ay) <= (ranged ? 6 : 1.3);
				return makeInput(close ? 0 : ax, close ? 0 : ay, ax, ay, {
					attack: close,
					potion
				});
			}
		}
		return makeInput(bx - h.x, by - h.y, 0, 0, { potion });
	}
	trackProgress() {
		const sim = this.sim;
		let hp = 0;
		for (const m of sim.monsters) if (m.mode !== "dead" && !m.reserve) hp += m.hp;
		const w = sim.map.width;
		const d = this.toVault[Math.floor(sim.hero.y) * w + Math.floor(sim.hero.x)] ?? -1;
		if (hp !== this.lastMonsterHp || d >= 0 && d < this.bestVaultDist || sim.hero.dead) {
			this.lastMonsterHp = hp;
			if (d >= 0 && d < this.bestVaultDist) this.bestVaultDist = d;
			this.progressTick = sim.tick;
		}
		if (sim.tick - this.progressTick > 120 && sim.tick >= this.pushUntil) {
			this.pushUntil = sim.tick + 100;
			this.progressTick = sim.tick;
		}
	}
	liveField() {
		const sim = this.sim;
		if (!this.live || sim.tick - this.liveTick >= 10) {
			const { map } = sim;
			const walk = sim.grid.walk.slice();
			const vx = Math.floor(map.vault.x);
			const vy = Math.floor(map.vault.y);
			walk[vy * map.width + vx] = 1;
			this.live = floodDistances(walk, map.width, map.height, vx, vy);
			this.liveTick = sim.tick;
		}
		return this.live;
	}
	/** Centre of the next tile on the shortest walk to (x, y), or null. */
	stepTowards(x, y) {
		const sim = this.sim;
		const { width, height } = sim.map;
		const dist = floodDistances(sim.grid.walk, width, height, Math.floor(x), Math.floor(y));
		const h = sim.hero;
		const cx = Math.floor(h.x);
		const cy = Math.floor(h.y);
		let best = dist[cy * width + cx] ?? -1;
		let out = null;
		for (const [nx, ny] of [
			[cx, cy - 1],
			[cx + 1, cy],
			[cx, cy + 1],
			[cx - 1, cy]
		]) {
			const d = dist[ny * width + nx] ?? -1;
			if (d >= 0 && (best < 0 || d < best)) {
				best = d;
				out = {
					x: nx + .5,
					y: ny + .5
				};
			}
		}
		return out;
	}
	/** A direction to step out of a telegraphed attack, or null. */
	dodge() {
		const sim = this.sim;
		const h = sim.hero;
		const boss = sim.boss;
		if (boss && boss.mode === "windup" && boss.pattern >= 0) {
			const b = MONSTERS[boss.type].behaviour;
			const p = b.kind === "boss" ? b.patterns[boss.pattern] : void 0;
			const dx = h.x - boss.x;
			const dy = h.y - boss.y;
			const d = Math.hypot(dx, dy) || 1;
			if (p && (p.kind === "quake" || p.kind === "slam") && d < p.radius + 1.2) return {
				x: dx / d,
				y: dy / d,
				dash: d < p.radius && boss.modeTicks < 6
			};
			if (p && p.kind === "charge") return {
				x: -boss.chargeY,
				y: boss.chargeX,
				dash: boss.modeTicks < 5
			};
		}
		for (const t of sim.traps) {
			if (t.mode !== "fuse") continue;
			const b = TRAPS[t.type].behaviour;
			const blast = b.kind === "barrel" ? b.blastRadius : 2;
			const dx = h.x - (t.tx + .5);
			const dy = h.y - (t.ty + .5);
			const d = Math.hypot(dx, dy);
			if (d < blast + .8) return d > .001 ? {
				x: dx / d,
				y: dy / d,
				dash: d < blast
			} : {
				x: 1,
				y: 0,
				dash: true
			};
		}
		for (const p of sim.projectiles) {
			if (p.kind !== "fireball") continue;
			const dx = h.x - p.tx;
			const dy = h.y - p.ty;
			const d = Math.hypot(dx, dy);
			if (d < p.blastRadius + .6) return d > .001 ? {
				x: dx / d,
				y: dy / d,
				dash: false
			} : {
				x: 1,
				y: 0,
				dash: false
			};
		}
		return null;
	}
};
var TICK_SECONDS = .05;
/** Seconds → whole simulation ticks. */
var ticks = (seconds) => Math.round(seconds * 20);
var RULES = {
	minTimeLimitSeconds: 60,
	/** The owner proving their own castle can be beaten. */
	validationTimeLimitSeconds: 300,
	/** Raiding the same player: at most this many tries… */
	raidsPerCooldown: 3,
	/** …per this many hours. */
	raidCooldownHours: 8,
	/** Time limit = max(min, factor × target time). Factor follows the attacker's profile. */
	timeLimitFactor: {
		junior: 2,
		standard: 1.5
	},
	respawnDelaySeconds: 3,
	/** Distance from the vault's centre that counts as reaching it. */
	treasureReach: 1.2,
	/** Invulnerability after respawning. */
	respawnInvulnerableSeconds: 1,
	/** Sleeping monsters only notice a hero this close (or when hit). */
	sleepingAggroRange: 1.5
};
function timeLimitSeconds(targetTimeMs, profile) {
	const factor = RULES.timeLimitFactor[profile];
	return Math.max(RULES.minTimeLimitSeconds, factor * targetTimeMs / 1e3);
}
/**
* ★1 reach the treasure within the time limit (otherwise the raid fails: 0 stars).
* ★2 beat the owner's target time.
* ★3 no deaths.
*/
function computeStars(reachedTreasure, timeMs, targetTimeMs, deaths) {
	const beatTarget = reachedTreasure && timeMs <= targetTimeMs;
	const noDeaths = reachedTreasure && deaths === 0;
	return {
		reachedTreasure,
		beatTarget,
		noDeaths,
		stars: (reachedTreasure ? 1 : 0) + (beatTarget ? 1 : 0) + (noDeaths ? 1 : 0)
	};
}
// src/core/sim/heroLogic.ts
function stepHero(sim, input, events) {
	const h = sim.hero;
	const cls = CLASSES[h.classId];
	if (h.attackCooldown > 0) h.attackCooldown--;
	if (h.swingTicks > 0) h.swingTicks--;
	if (h.skillCooldown > 0) h.skillCooldown--;
	if (h.dashCooldown > 0) h.dashCooldown--;
	if (h.invulnerableTicks > 0) h.invulnerableTicks--;
	if (h.potionCooldown > 0) h.potionCooldown--;
	if (h.slowTicks > 0) h.slowTicks--;
	if (h.rootTicks > 0) h.rootTicks--;
	if (h.dead) {
		if (--h.respawnTicks <= 0) {
			h.dead = false;
			h.hp = h.maxHp;
			h.x = h.checkpointX;
			h.y = h.checkpointY;
			h.slowTicks = 0;
			h.rootTicks = 0;
			h.invulnerableTicks = ticks(RULES.respawnInvulnerableSeconds);
			events.push({ type: "heroRespawned" });
		}
		return;
	}
	if (input.potion && h.potions > 0 && h.potionCooldown === 0 && h.hp < h.maxHp) {
		const amount = Math.min(h.maxHp - h.hp, Math.round(h.maxHp * POTIONS.heal));
		h.hp += amount;
		h.potions--;
		h.potionCooldown = ticks(POTIONS.cooldown);
		events.push({
			type: "potion",
			amount
		});
	}
	let mx = input.moveX / 127;
	let my = input.moveY / 127;
	const mlen = Math.sqrt(mx * mx + my * my);
	if (mlen > 1) {
		mx /= mlen;
		my /= mlen;
	}
	const alen = Math.sqrt(input.aimX * input.aimX + input.aimY * input.aimY);
	if (alen > 0) {
		h.fx = input.aimX / alen;
		h.fy = input.aimY / alen;
	} else if (mlen > .1) {
		const flen = Math.sqrt(mx * mx + my * my);
		h.fx = mx / flen;
		h.fy = my / flen;
	}
	if (input.dash && h.dashCooldown === 0 && h.dashTicks === 0 && h.rootTicks === 0) {
		const dx = mlen > .1 ? mx : h.fx;
		const dy = mlen > .1 ? my : h.fy;
		const dlen = Math.sqrt(dx * dx + dy * dy);
		h.dashX = dx / dlen;
		h.dashY = dy / dlen;
		h.dashTicks = ticks(DASH.duration);
		h.dashCooldown = ticks(DASH.cooldown);
		h.invulnerableTicks = Math.max(h.invulnerableTicks, ticks(DASH.duration));
		h.whirlTicks = 0;
		events.push({ type: "dash" });
	}
	if (h.dashTicks > 0) {
		h.dashTicks--;
		const step = DASH.distance / ticks(DASH.duration);
		moveBody(sim.grid, h, h.dashX * step, h.dashY * step, HERO_RADIUS);
	} else if (h.rootTicks === 0) {
		let speed = cls.speed;
		if (h.slowTicks > 0) speed *= .5;
		if (h.whirlTicks > 0 && cls.skill.kind === "whirl") speed *= cls.skill.moveFactor;
		const step = speed * TICK_SECONDS;
		moveBody(sim.grid, h, mx * step, my * step, HERO_RADIUS);
	}
	if (input.skill && h.skillCooldown === 0 && h.dashTicks === 0) {
		const skill = cls.skill;
		h.skillCooldown = ticks(skill.cooldown);
		events.push({ type: "skill" });
		if (skill.kind === "whirl") {
			h.whirlTicks = ticks(skill.duration);
			h.whirlHitsDone = 0;
		} else {
			for (const [c, s] of skill.fan) {
				const dx = h.fx * c - h.fy * s;
				const dy = h.fx * s + h.fy * c;
				sim.spawnProjectile({
					kind: "arrow",
					fromHero: true,
					x: h.x + dx * .4,
					y: h.y + dy * .4,
					vx: dx * skill.speed,
					vy: dy * skill.speed,
					damage: skill.damage,
					ticksLeft: ticks(skill.range / skill.speed),
					tx: 0,
					ty: 0,
					blastRadius: 0
				});
			}
			h.swingTicks = ticks(.2);
			events.push({
				type: "shot",
				from: "hero",
				id: -1
			});
		}
	}
	if (h.whirlTicks > 0 && cls.skill.kind === "whirl") {
		const skill = cls.skill;
		const total = ticks(skill.duration);
		h.whirlTicks--;
		const elapsed = total - h.whirlTicks;
		const due = Math.min(skill.hits, Math.floor(elapsed * skill.hits / total));
		while (h.whirlHitsDone < due) {
			h.whirlHitsDone++;
			for (const m of sim.monsters) {
				if (m.mode === "dead") continue;
				const r = skill.radius + MONSTERS[m.type].radius;
				if ((m.x - h.x) ** 2 + (m.y - h.y) ** 2 <= r * r) sim.damageMonster(m, skill.damagePerHit, h.x, h.y, events);
			}
			for (const t of sim.traps) {
				if (t.mode === "gone") continue;
				if ((t.tx + .5 - h.x) ** 2 + (t.ty + .5 - h.y) ** 2 <= (skill.radius + .45) ** 2) sim.damageTrap(t, skill.damagePerHit, events);
			}
		}
	}
	if (input.attack && h.attackCooldown === 0 && h.dashTicks === 0 && h.whirlTicks === 0) {
		const atk = cls.attack;
		h.attackCooldown = ticks(atk.cooldown);
		h.swingTicks = ticks(.2);
		if (atk.kind === "melee") {
			events.push({ type: "swing" });
			const inArc = (tx, ty, r) => {
				const dx = tx - h.x;
				const dy = ty - h.y;
				const d = Math.sqrt(dx * dx + dy * dy);
				if (d > atk.range + r) return false;
				return d < 1e-4 || (dx * h.fx + dy * h.fy) / d >= atk.arcCos;
			};
			for (const m of sim.monsters) {
				if (m.mode === "dead") continue;
				const def = MONSTERS[m.type];
				if (!inArc(m.x, m.y, def.radius)) continue;
				sim.damageMonster(m, atk.damage, h.x, h.y, events);
				const dx = m.x - h.x;
				const dy = m.y - h.y;
				const d = Math.sqrt(dx * dx + dy * dy);
				if (m.hp > 0 && d > 1e-4 && m.mode !== "dormant" && !m.boss && def.behaviour.kind !== "guard") sim.moveMonster(m, dx / d * atk.knockback, dy / d * atk.knockback);
			}
			for (const t of sim.traps) if (t.mode !== "gone" && inArc(t.tx + .5, t.ty + .5, .45)) sim.damageTrap(t, atk.damage, events);
		} else {
			sim.spawnProjectile({
				kind: "arrow",
				fromHero: true,
				x: h.x + h.fx * .4,
				y: h.y + h.fy * .4,
				vx: h.fx * atk.speed,
				vy: h.fy * atk.speed,
				damage: atk.damage,
				ticksLeft: ticks(atk.range / atk.speed),
				tx: 0,
				ty: 0,
				blastRadius: 0
			});
			events.push({
				type: "shot",
				from: "hero",
				id: -1
			});
		}
	}
	const room = sim.roomAt(h.x, h.y);
	if (room >= 0 && room !== h.room) {
		h.room = room;
		h.checkpointX = h.x;
		h.checkpointY = h.y;
		events.push({
			type: "roomEntered",
			room
		});
	}
}
// src/core/sim/bossLogic.ts
/** Eight unit directions, for blink and summon positions (no trigonometry in the sim). */
var DIRS = [
	[1, 0],
	[.7071067811865476, .7071067811865476],
	[0, 1],
	[-.7071067811865476, .7071067811865476],
	[-1, 0],
	[-.7071067811865476, -.7071067811865476],
	[0, -1],
	[.7071067811865476, -.7071067811865476]
];
function bossTick(sim, m, def, b, dist, events) {
	const h = sim.hero;
	for (let i = 0; i < m.cooldowns.length; i++) if (m.cooldowns[i] > 0) m.cooldowns[i] = m.cooldowns[i] - 1;
	if (m.chargeTicks > 0) {
		const p = b.patterns[m.pattern];
		const speed = p && p.kind === "charge" ? p.speed : 8;
		const ox = m.x;
		const oy = m.y;
		sim.moveMonster(m, m.chargeX * speed * TICK_SECONDS, m.chargeY * speed * TICK_SECONDS);
		m.chargeTicks--;
		const stopped = Math.abs(m.x - ox) + Math.abs(m.y - oy) < 1e-4;
		if (!m.chargeHit && !h.dead && p && p.kind === "charge") {
			const reach = def.radius + HERO_RADIUS + .2;
			if ((h.x - m.x) ** 2 + (h.y - m.y) ** 2 <= reach * reach) {
				m.chargeHit = true;
				if (sim.damageHero(p.damage, "monster", events)) sim.knockHero(m.x, m.y, p.knockback);
			}
		}
		if (stopped || m.chargeTicks <= 0) {
			m.chargeTicks = 0;
			m.mode = "recover";
			m.modeTicks = ticks(.7);
			m.pattern = -1;
		}
		return;
	}
	if (m.mode === "windup") {
		if (--m.modeTicks <= 0) {
			const p = b.patterns[m.pattern];
			if (p) strike(sim, m, def, p, events);
			if (m.chargeTicks === 0) {
				m.mode = "recover";
				m.modeTicks = ticks(.5);
				m.pattern = -1;
			} else m.mode = "chase";
		}
		return;
	}
	if (m.mode === "recover") {
		if (--m.modeTicks <= 0) m.mode = "chase";
		return;
	}
	if (h.dead) return;
	const gap = dist - def.radius - HERO_RADIUS;
	for (let i = 0; i < b.patterns.length; i++) {
		const p = b.patterns[i];
		if (m.cooldowns[i] > 0 || !ready(sim, m, p, dist, gap)) continue;
		m.pattern = i;
		m.cooldowns[i] = ticks(p.cooldown * (m.enraged ? b.enrageCooldownFactor : 1));
		m.aimX = h.x;
		m.aimY = h.y;
		if (dist > 1e-4) {
			m.chargeX = (h.x - m.x) / dist;
			m.chargeY = (h.y - m.y) / dist;
		}
		events.push({
			type: "bossPattern",
			id: m.id,
			pattern: i,
			name: p.name
		});
		if (p.kind === "blink") {
			strike(sim, m, def, p, events);
			m.pattern = -1;
			return;
		}
		m.mode = "windup";
		m.modeTicks = ticks(p.windup);
		events.push({
			type: "monsterWindup",
			id: m.id
		});
		return;
	}
	if (b.keepDistance > 0) {
		if (dist < b.keepDistance - .5) retreat(sim, m, def);
		else if (dist > b.keepDistance + 3 || !hasLineOfSight(sim.grid, m.x, m.y, h.x, h.y)) approach(sim, m, def);
	} else if (gap > .5) approach(sim, m, def);
}
function ready(sim, m, p, dist, gap) {
	const h = sim.hero;
	switch (p.kind) {
		case "slam": return gap <= p.maxGap;
		case "quake": return dist <= p.maxDistance;
		case "charge": return dist >= p.minDistance && dist <= p.maxDistance && hasWalkLine(sim.grid, m.x, m.y, h.x, h.y);
		case "summon": return reserveOf(sim, m).length > 0 && activeMinions(sim, m) < p.count;
		case "spray":
		case "volley": return dist <= p.maxDistance && hasLineOfSight(sim.grid, m.x, m.y, h.x, h.y);
		case "blink": return dist <= p.maxDistance;
	}
}
var minionPrefix = (m) => `${m.placementId}-minion-`;
function reserveOf(sim, m) {
	const prefix = minionPrefix(m);
	return sim.monsters.filter((o) => o.reserve && o.placementId.startsWith(prefix));
}
function activeMinions(sim, m) {
	const prefix = minionPrefix(m);
	return sim.monsters.filter((o) => !o.reserve && o.mode !== "dead" && o.placementId.startsWith(prefix)).length;
}
function strike(sim, m, def, p, events) {
	const h = sim.hero;
	const heroWithin = (x, y, r) => !h.dead && (h.x - x) ** 2 + (h.y - y) ** 2 <= (r + .35) ** 2;
	switch (p.kind) {
		case "slam":
		case "quake":
			events.push({
				type: "slam",
				x: m.x,
				y: m.y,
				radius: p.radius
			});
			if (heroWithin(m.x, m.y, p.radius) && sim.damageHero(p.damage, "monster", events)) sim.knockHero(m.x, m.y, p.knockback);
			break;
		case "charge":
			m.chargeTicks = Math.max(1, ticks(p.distance / p.speed));
			m.chargeHit = false;
			break;
		case "summon":
			reserveOf(sim, m).slice(0, p.count).forEach((minion, k) => {
				const [dx, dy] = DIRS[k * 3 % DIRS.length];
				const r = def.radius + .6;
				const x = m.x + dx * r;
				const y = m.y + dy * r;
				const ok = walkable(sim.grid, Math.floor(x), Math.floor(y)) && sim.roomAt(x, y) === m.homeRoom && !circleHitsWall(sim.grid, x, y, .3);
				minion.x = ok ? x : m.x;
				minion.y = ok ? y : m.y;
				minion.hp = minion.maxHp;
				minion.reserve = false;
				minion.mode = "chase";
				minion.aware = true;
				minion.asleep = false;
				events.push({
					type: "monsterSpawned",
					id: minion.id
				});
			});
			break;
		case "spray": {
			const fx = m.chargeX;
			const fy = m.chargeY;
			for (const [c, s] of FAN_60.slice(0, p.count)) {
				const dx = fx * c - fy * s;
				const dy = fx * s + fy * c;
				sim.spawnProjectile({
					kind: "snot",
					fromHero: false,
					x: m.x + dx * (def.radius + .2),
					y: m.y + dy * (def.radius + .2),
					vx: dx * p.speed,
					vy: dy * p.speed,
					damage: p.damage,
					ticksLeft: ticks(p.range / p.speed),
					tx: 0,
					ty: 0,
					blastRadius: 0,
					slowTicks: ticks(p.slowSeconds)
				});
			}
			events.push({
				type: "shot",
				from: "monster",
				id: m.id
			});
			break;
		}
		case "volley": {
			const ax = m.aimX - m.x;
			const ay = m.aimY - m.y;
			const ad = Math.sqrt(ax * ax + ay * ay) || 1;
			const px = -ay / ad;
			const py = ax / ad;
			for (let k = 0; k < p.count; k++) {
				const side = k === 0 ? 0 : k % 2 === 1 ? 1 : -1;
				const step = Math.ceil(k / 2);
				const tx = m.aimX + px * p.spread * side * step;
				const ty = m.aimY + py * p.spread * side * step;
				const dx = tx - m.x;
				const dy = ty - m.y;
				const d = Math.sqrt(dx * dx + dy * dy) || 1;
				sim.spawnProjectile({
					kind: "fireball",
					fromHero: false,
					x: m.x + dx / d * .5,
					y: m.y + dy / d * .5,
					vx: dx / d * p.speed,
					vy: dy / d * p.speed,
					damage: p.damage,
					ticksLeft: Math.max(1, Math.ceil(d / (p.speed * TICK_SECONDS))),
					tx,
					ty,
					blastRadius: p.blastRadius
				});
			}
			events.push({
				type: "shot",
				from: "monster",
				id: m.id
			});
			break;
		}
		case "blink": {
			let best = null;
			for (const [dx, dy] of DIRS) for (const r of [p.distance, p.distance * .6]) {
				const x = m.x + dx * r;
				const y = m.y + dy * r;
				if (!walkable(sim.grid, Math.floor(x), Math.floor(y)) || sim.roomAt(x, y) !== m.homeRoom || circleHitsWall(sim.grid, x, y, def.radius)) continue;
				const score = (x - h.x) ** 2 + (y - h.y) ** 2;
				if (!best || score > best.score) best = {
					x,
					y,
					score
				};
			}
			if (best) {
				events.push({
					type: "blink",
					id: m.id,
					fromX: m.x,
					fromY: m.y
				});
				m.x = best.x;
				m.y = best.y;
			}
			break;
		}
	}
}
// src/core/sim/monsterLogic.ts
function stepMonsters(sim, events) {
	const h = sim.hero;
	for (const m of sim.monsters) {
		if (m.mode === "dead") continue;
		const def = MONSTERS[m.type];
		const b = def.behaviour;
		if (m.attackCooldown > 0) m.attackCooldown--;
		if (m.slowTicks > 0) m.slowTicks--;
		if (m.rootTicks > 0) m.rootTicks--;
		const dx = h.x - m.x;
		const dy = h.y - m.y;
		const dist = Math.sqrt(dx * dx + dy * dy);
		if (m.mode === "dormant") {
			if (b.kind === "mimic" && !h.dead && dist <= b.revealRange) sim.revealMimic(m, events);
			continue;
		}
		if (!m.aware) {
			const range = m.asleep ? RULES.sleepingAggroRange : def.aggroRange;
			if (m.boss && !h.dead && h.room === m.homeRoom || !h.dead && dist <= range && hasLineOfSight(sim.grid, m.x, m.y, h.x, h.y)) sim.alert(m, events);
			continue;
		}
		if ((m.elite || m.boss) && h.room !== m.homeRoom && m.mode !== "windup" && m.mode !== "fuse" && m.chargeTicks === 0) {
			if (m.mode === "recover") m.mode = "chase";
			if (Math.sqrt((m.spawnX - m.x) * (m.spawnX - m.x) + (m.spawnY - m.y) * (m.spawnY - m.y)) > .2) stepTo(sim, m, def, m.spawnX, m.spawnY, speedOf(m, def) * TICK_SECONDS);
			if (m.attackCooldown > 0) m.attackCooldown--;
			continue;
		}
		if (!h.dead && dist > 1e-4 && m.mode !== "windup" && m.chargeTicks === 0) turnTowards(m, dx / dist, dy / dist, b.kind === "guard" ? b.turnRate : 1);
		switch (b.kind) {
			case "melee":
			case "guard":
			case "mimic":
				meleeTick(sim, m, def, b, dist, events);
				break;
			case "archer":
				rangedTick(sim, m, def, b, dist, events);
				break;
			case "lobber":
				rangedTick(sim, m, def, b, dist, events);
				break;
			case "healer":
				healerTick(sim, m, def, b, dist, events);
				break;
			case "bomber":
				bomberTick(sim, m, def, b, dist, events);
				break;
			case "boss": bossTick(sim, m, def, b, dist, events);
		}
	}
}
function turnTowards(m, tx, ty, rate) {
	if (rate >= 1) {
		m.fx = tx;
		m.fy = ty;
		return;
	}
	let fx = m.fx + (tx - m.fx) * rate;
	let fy = m.fy + (ty - m.fy) * rate;
	let len = Math.sqrt(fx * fx + fy * fy);
	if (len < 1e-4) {
		fx = -m.fy;
		fy = m.fx;
		len = 1;
	}
	m.fx = fx / len;
	m.fy = fy / len;
}
function speedOf(m, def) {
	if (m.rootTicks > 0) return 0;
	const enraged = m.enraged && m.elite ? ELITE.enrageSpeedFactor : 1;
	return def.speed * (m.slowTicks > 0 ? .5 : 1) * enraged;
}
/** Attack cooldown in ticks, shorter for enraged elites. */
function cooldownTicks(m, seconds) {
	return ticks(seconds * (m.enraged && m.elite ? ELITE.enrageCooldownFactor : 1));
}
/** Walks towards the hero: straight when the way is clear, otherwise along the flow field. */
function approach(sim, m, def) {
	const h = sim.hero;
	const step = speedOf(m, def) * TICK_SECONDS;
	if (step === 0) return;
	let tx = h.x;
	let ty = h.y;
	if (!hasWalkLine(sim.grid, m.x, m.y, h.x, h.y)) {
		const next = sim.nextFlowTile(m.x, m.y);
		if (!next) return;
		tx = next.x + .5;
		ty = next.y + .5;
	}
	stepTo(sim, m, def, tx, ty, step);
}
/** Moves away from the hero, preferring tiles that are further along the flow field. */
function retreat(sim, m, def) {
	const step = speedOf(m, def) * TICK_SECONDS;
	if (step === 0) return;
	const next = sim.nextFlowTile(m.x, m.y, true);
	if (next) stepTo(sim, m, def, next.x + .5, next.y + .5, step);
}
function stepTo(sim, m, _def, tx, ty, step) {
	const dx = tx - m.x;
	const dy = ty - m.y;
	const d = Math.sqrt(dx * dx + dy * dy);
	if (d < 1e-4) return;
	const s = Math.min(d, step);
	sim.moveMonster(m, dx / d * s, dy / d * s);
}
function meleeTick(sim, m, def, b, dist, events) {
	const h = sim.hero;
	const gap = dist - def.radius - HERO_RADIUS;
	if (m.mode === "windup") {
		if (--m.modeTicks <= 0) {
			const reach = m.elite ? ELITE.slamRadius + HERO_RADIUS : def.radius + HERO_RADIUS + b.attackRange + .3;
			if (m.elite) events.push({
				type: "slam",
				x: m.x,
				y: m.y,
				radius: ELITE.slamRadius
			});
			if (!h.dead && dist <= reach && sim.damageHero(sim.monsterDamage(m), "monster", events)) sim.knockHero(m.x, m.y, b.knockback + (m.elite ? .8 : 0));
			m.attackCooldown = cooldownTicks(m, b.attackCooldown) + sim.rng.int(0, 4);
			m.mode = "recover";
			m.modeTicks = b.kind === "guard" ? ticks(.6) : ticks(.15);
		}
		return;
	}
	if (m.mode === "recover") {
		if (--m.modeTicks <= 0) m.mode = "chase";
		return;
	}
	if (h.dead) return;
	if (gap <= b.attackRange + (m.elite ? .5 : 0)) {
		if (m.attackCooldown === 0) {
			m.mode = "windup";
			m.modeTicks = ticks(b.windup);
			events.push({
				type: "monsterWindup",
				id: m.id
			});
		}
		return;
	}
	approach(sim, m, def);
}
function rangedTick(sim, m, def, b, dist, events) {
	const h = sim.hero;
	if (m.mode === "windup") {
		if (--m.modeTicks <= 0) {
			fire(sim, m, b, 0);
			if (m.elite) {
				fire(sim, m, b, 1);
				fire(sim, m, b, -1);
			}
			events.push({
				type: "shot",
				from: "monster",
				id: m.id
			});
			m.attackCooldown = cooldownTicks(m, b.attackCooldown) + sim.rng.int(0, 6);
			m.mode = "chase";
		}
		return;
	}
	if (h.dead) return;
	const sees = hasLineOfSight(sim.grid, m.x, m.y, h.x, h.y);
	if (dist < (b.kind === "archer" ? b.fleeDistance : 2)) retreat(sim, m, def);
	else if (dist > b.range || !sees) approach(sim, m, def);
	else {
		if (dist < b.keepDistance) retreat(sim, m, def);
		if (m.attackCooldown === 0) {
			m.mode = "windup";
			m.modeTicks = ticks(b.windup);
			m.aimX = h.x;
			m.aimY = h.y;
			events.push({
				type: "monsterWindup",
				id: m.id
			});
		}
	}
}
/** Fires one shot. `side` offsets it sideways (elite spreads): −1, 0 or +1. */
function fire(sim, m, b, side) {
	const h = sim.hero;
	let tx = b.kind === "lobber" ? m.aimX : h.x;
	let ty = b.kind === "lobber" ? m.aimY : h.y;
	const bx = tx - m.x;
	const by = ty - m.y;
	const bd = Math.sqrt(bx * bx + by * by);
	if (bd < 1e-4) return;
	tx += -by / bd * side * (b.kind === "lobber" ? 1.4 : bd * .25);
	ty += bx / bd * side * (b.kind === "lobber" ? 1.4 : bd * .25);
	const dx = tx - m.x;
	const dy = ty - m.y;
	const d = Math.sqrt(dx * dx + dy * dy);
	const ux = dx / d;
	const uy = dy / d;
	const travel = b.kind === "lobber" ? d : b.range + 1;
	sim.spawnProjectile({
		kind: b.kind === "lobber" ? "fireball" : "bolt",
		fromHero: false,
		x: m.x + ux * .35,
		y: m.y + uy * .35,
		vx: ux * b.projectileSpeed,
		vy: uy * b.projectileSpeed,
		damage: sim.monsterDamage(m),
		ticksLeft: Math.max(1, Math.ceil(travel / (b.projectileSpeed * TICK_SECONDS))),
		tx,
		ty,
		blastRadius: b.kind === "lobber" ? b.blastRadius : 0
	});
}
function healerTick(sim, m, def, b, dist, events) {
	if (--m.pulseTicks <= 0) {
		m.pulseTicks = ticks(b.pulseEvery);
		const radius = b.healRadius * (m.elite ? ELITE.healRadiusFactor : 1);
		const amount = b.healPerPulse * (m.elite ? ELITE.healFactor : 1);
		for (const other of sim.monsters) {
			if (other.mode === "dead" || other.mode === "dormant") continue;
			if ((other.x - m.x) ** 2 + (other.y - m.y) ** 2 <= radius * radius) sim.heal(other, amount, events);
		}
	}
	if (sim.hero.dead) return;
	if (dist < b.keepDistance) {
		retreat(sim, m, def);
		return;
	}
	let target = null;
	let worst = 1;
	for (const other of sim.monsters) {
		if (other === m || other.mode === "dead" || other.mode === "dormant" || !other.aware) continue;
		const share = other.hp / other.maxHp;
		if (share < worst && (other.x - m.x) ** 2 + (other.y - m.y) ** 2 < 64) {
			worst = share;
			target = other;
		}
	}
	if (target && (target.x - m.x) ** 2 + (target.y - m.y) ** 2 > (b.healRadius * .6) ** 2 && hasWalkLine(sim.grid, m.x, m.y, target.x, target.y)) stepTo(sim, m, def, target.x, target.y, speedOf(m, def) * TICK_SECONDS);
}
function bomberTick(sim, m, def, b, dist, events) {
	if (m.mode === "fuse") {
		if (--m.modeTicks <= 0) {
			m.mode = "dead";
			m.hp = 0;
			events.push({
				type: "monsterDied",
				id: m.id,
				gold: 0
			});
			sim.explode(m.x, m.y, b.blastRadius * (m.elite ? ELITE.blastFactor : 1), sim.monsterDamage(m), events);
		}
		return;
	}
	if (sim.hero.dead) return;
	if (dist - def.radius - .35 <= b.triggerRange) {
		m.mode = "fuse";
		m.modeTicks = ticks(b.fuse);
		events.push({
			type: "monsterWindup",
			id: m.id
		});
		return;
	}
	approach(sim, m, def);
}
// src/core/sim/projectileLogic.ts
var PROJECTILE_RADIUS = .12;
function stepProjectiles(sim, events) {
	const keep = [];
	for (const p of sim.projectiles) if (fly(sim, p, events)) keep.push(p);
	sim.projectiles = keep;
}
/** Moves one projectile; returns false when it is used up. */
function fly(sim, p, events) {
	const h = sim.hero;
	const sx = p.vx * TICK_SECONDS;
	const sy = p.vy * TICK_SECONDS;
	const len = Math.sqrt(sx * sx + sy * sy);
	const steps = Math.max(1, Math.ceil(len / .2));
	for (let i = 0; i < steps; i++) {
		p.x += sx / steps;
		p.y += sy / steps;
		const tx = Math.floor(p.x);
		const ty = Math.floor(p.y);
		if (p.kind === "fireball" && (p.x - p.tx) * p.vx + (p.y - p.ty) * p.vy >= 0) {
			sim.explode(p.tx, p.ty, p.blastRadius, p.damage, events);
			return false;
		}
		const blocker = sim.blockerTrap(tx, ty);
		if (blocker) {
			if (p.kind === "fireball") sim.explode(p.x - sx / steps, p.y - sy / steps, p.blastRadius, p.damage, events);
			else sim.damageTrap(blocker, p.damage, events);
			return false;
		}
		if (!transparent(sim.grid, tx, ty)) {
			if (p.kind === "fireball") sim.explode(p.x - sx / steps, p.y - sy / steps, p.blastRadius, p.damage, events);
			return false;
		}
		if (p.fromHero) for (const m of sim.monsters) {
			if (m.mode === "dead") continue;
			const r = MONSTERS[m.type].radius + PROJECTILE_RADIUS;
			if ((m.x - p.x) ** 2 + (m.y - p.y) ** 2 <= r * r) {
				sim.damageMonster(m, p.damage, p.x - p.vx * .05, p.y - p.vy * .05, events);
				return false;
			}
		}
		else {
			if (p.kind !== "fireball" && !h.dead && h.dashTicks === 0) {
				const r = HERO_RADIUS + PROJECTILE_RADIUS;
				if ((h.x - p.x) ** 2 + (h.y - p.y) ** 2 <= r * r) {
					if (sim.damageHero(p.damage, p.kind === "trap_arrow" ? "trap" : "monster", events) && p.slowTicks > 0) h.slowTicks = Math.max(h.slowTicks, p.slowTicks);
					return false;
				}
			}
			if (p.kind === "trap_arrow") for (const m of sim.monsters) {
				if (m.mode === "dead" || m.mode === "dormant") continue;
				const r = MONSTERS[m.type].radius + PROJECTILE_RADIUS;
				if ((m.x - p.x) ** 2 + (m.y - p.y) ** 2 <= r * r) {
					sim.damageMonster(m, p.damage, p.x - p.vx * .05, p.y - p.vy * .05, events);
					return false;
				}
			}
		}
	}
	if (--p.ticksLeft <= 0) {
		if (p.kind === "fireball") sim.explode(p.x, p.y, p.blastRadius, p.damage, events);
		return false;
	}
	return true;
}
// src/core/sim/trapLogic.ts
function initTrap(sim, spawn, id) {
	const b = TRAPS[spawn.type].behaviour;
	const t = {
		id,
		placementId: spawn.placementId,
		type: spawn.type,
		tx: spawn.tile.x,
		ty: spawn.tile.y,
		dirX: spawn.dir.x,
		dirY: spawn.dir.y,
		phase: 0,
		hp: 0,
		mode: "armed",
		timer: 0,
		wheelPos: 0,
		wheelDir: 1,
		wheelMin: 0,
		wheelMax: 0,
		flameTiles: [],
		lastHit: new Int32Array(sim.monsters.length + 1).fill(-1e3)
	};
	const w = sim.map.width;
	switch (b.kind) {
		case "spikes":
			t.phase = (t.tx + t.ty) % 2 * ticks(b.upTime);
			break;
		case "flamethrower":
			t.phase = (t.tx * 7 + t.ty * 3) % 5 * ticks(.4);
			for (let i = 1; i <= b.length; i++) {
				const x = t.tx + t.dirX * i;
				const y = t.ty + t.dirY * i;
				if (!transparent(sim.grid, x, y)) break;
				t.flameTiles.push(y * w + x);
			}
			break;
		case "barricade":
			t.hp = b.hp;
			break;
		case "barrel":
			t.hp = 1;
			break;
		case "wheel": {
			const ax = Math.abs(t.dirX);
			const ay = Math.abs(t.dirY);
			let max = 0;
			while (max < b.reach && walkable(sim.grid, t.tx + ax * (max + 1), t.ty + ay * (max + 1))) max++;
			let min = 0;
			while (min < b.reach && walkable(sim.grid, t.tx - ax * (min + 1), t.ty - ay * (min + 1))) min++;
			t.wheelMin = -min;
			t.wheelMax = max;
			break;
		}
		case "arrow":
			t.phase = (t.tx + t.ty * 3) % 5 * ticks(.5);
			t.timer = ticks(b.every) - t.phase;
	}
	return t;
}
/** Index into TrapState.lastHit: 0 = hero, 1.. = monsters. */
var heroSlot = 0;
var monsterSlot = (m) => m.id + 1;
function insideTile(x, y, tx, ty, margin = .1) {
	return x > tx + margin && x < tx + 1 - margin && y > ty + margin && y < ty + 1 - margin;
}
function stepTraps(sim, events) {
	const h = sim.hero;
	const heroHere = !h.dead;
	const w = sim.map.width;
	for (const t of sim.traps) {
		if (t.mode === "gone") continue;
		const def = TRAPS[t.type];
		const b = def.behaviour;
		switch (b.kind) {
			case "spikes": {
				const up = ticks(b.upTime);
				const period = up + ticks(b.downTime);
				if ((sim.tick + t.phase) % period >= up) break;
				const cycle = Math.floor((sim.tick + t.phase) / period);
				if (heroHere && h.dashTicks === 0 && insideTile(h.x, h.y, t.tx, t.ty) && t.lastHit[heroSlot] !== cycle) {
					t.lastHit[heroSlot] = cycle;
					sim.damageHero(def.damage, "trap", events);
				}
				for (const m of sim.monsters) {
					if (m.mode === "dead" || !insideTile(m.x, m.y, t.tx, t.ty) || t.lastHit[monsterSlot(m)] === cycle) continue;
					t.lastHit[monsterSlot(m)] = cycle;
					sim.damageMonster(m, def.damage, m.x, m.y, events, true);
				}
				break;
			}
			case "flamethrower": {
				const period = ticks(b.onTime) + ticks(b.offTime);
				if ((sim.tick + t.phase) % period >= ticks(b.onTime)) break;
				if (sim.tick % ticks(b.pulseEvery) !== 0) break;
				const inFlame = (x, y) => t.flameTiles.includes(Math.floor(y) * w + Math.floor(x));
				if (heroHere && inFlame(h.x, h.y)) sim.damageHero(def.damage, "trap", events);
				for (const m of sim.monsters) if (m.mode !== "dead" && inFlame(m.x, m.y)) sim.damageMonster(m, def.damage, m.x, m.y, events, true);
				break;
			}
			case "slime": {
				const r = b.radius;
				const inSlime = (x, y) => x >= t.tx - r && x < t.tx + 1 + r && y >= t.ty - r && y < t.ty + 1 + r;
				if (heroHere && inSlime(h.x, h.y)) h.slowTicks = Math.max(h.slowTicks, 2);
				for (const m of sim.monsters) if (m.mode !== "dead" && inSlime(m.x, m.y)) m.slowTicks = Math.max(m.slowTicks, 2);
				break;
			}
			case "wheel": {
				const step = b.speed * TICK_SECONDS;
				t.wheelPos += t.wheelDir * step;
				if (t.wheelPos >= t.wheelMax) {
					t.wheelPos = t.wheelMax;
					t.wheelDir = -1;
				} else if (t.wheelPos <= t.wheelMin) {
					t.wheelPos = t.wheelMin;
					t.wheelDir = 1;
				}
				const wx = t.tx + .5 + Math.abs(t.dirX) * t.wheelPos;
				const wy = t.ty + .5 + Math.abs(t.dirY) * t.wheelPos;
				const cooldown = ticks(b.hitCooldown);
				if (heroHere && h.dashTicks === 0 && (h.x - wx) ** 2 + (h.y - wy) ** 2 <= (b.radius + .35) ** 2 && sim.tick - t.lastHit[heroSlot] >= cooldown) {
					t.lastHit[heroSlot] = sim.tick;
					if (sim.damageHero(def.damage, "trap", events)) sim.knockHero(wx, wy, b.knockback);
				}
				for (const m of sim.monsters) {
					if (m.mode === "dead" || m.mode === "dormant") continue;
					const r = b.radius + MONSTERS[m.type].radius;
					if ((m.x - wx) ** 2 + (m.y - wy) ** 2 <= r * r && sim.tick - t.lastHit[monsterSlot(m)] >= cooldown) {
						t.lastHit[monsterSlot(m)] = sim.tick;
						sim.damageMonster(m, def.damage, wx, wy, events, true);
					}
				}
				break;
			}
			case "arrow":
				if (--t.timer > 0) break;
				t.timer = ticks(b.every);
				sim.spawnProjectile({
					kind: "trap_arrow",
					fromHero: false,
					x: t.tx + .5 + t.dirX * .6,
					y: t.ty + .5 + t.dirY * .6,
					vx: t.dirX * b.projectileSpeed,
					vy: t.dirY * b.projectileSpeed,
					damage: def.damage,
					ticksLeft: ticks(b.range / b.projectileSpeed),
					tx: 0,
					ty: 0,
					blastRadius: 0
				});
				events.push({
					type: "shot",
					from: "trap",
					id: t.id
				});
				break;
			case "beartrap": {
				if (t.mode === "cooldown") {
					if (--t.timer <= 0) t.mode = "armed";
					break;
				}
				const snap = () => {
					t.mode = "cooldown";
					t.timer = ticks(b.rearm);
					events.push({
						type: "trapTriggered",
						id: t.id
					});
				};
				if (heroHere && h.dashTicks === 0 && insideTile(h.x, h.y, t.tx, t.ty, .15)) {
					snap();
					h.rootTicks = ticks(b.root);
					events.push({ type: "heroRooted" });
					sim.damageHero(def.damage, "trap", events);
					break;
				}
				for (const m of sim.monsters) {
					if (m.mode === "dead" || m.mode === "dormant" || !insideTile(m.x, m.y, t.tx, t.ty, .15)) continue;
					snap();
					m.rootTicks = ticks(b.root);
					sim.damageMonster(m, def.damage, m.x, m.y, events, true);
					break;
				}
				break;
			}
			case "barrel":
				if (t.mode !== "fuse") break;
				if (--t.timer <= 0) {
					sim.removeTrap(t, events);
					sim.explode(t.tx + .5, t.ty + .5, b.blastRadius, def.damage, events);
				}
				break;
			case "chest": {
				if (t.mode !== "armed" || !heroHere) break;
				const reach = b.reach + .5;
				if ((h.x - t.tx - .5) ** 2 + (h.y - t.ty - .5) ** 2 > reach * reach || sim.chestSealed(t)) break;
				t.mode = "open";
				sim.roomGold += b.gold;
				events.push({
					type: "chestOpened",
					id: t.id,
					gold: b.gold
				});
				break;
			}
		}
	}
}
// src/core/sim/raidSim.ts
var FLOW_REFRESH_TICKS = 5;
var RaidSim = class {
	castle;
	map;
	seed;
	targetTimeMs;
	timeLimitTicks;
	/** Walk/sight masks; walk changes when barricades and barrels are destroyed. */
	grid;
	baseWalk;
	tick = 0;
	status = "running";
	deaths = 0;
	roomGold = 0;
	hero;
	monsters;
	traps;
	projectiles = [];
	nextProjectileId = 1;
	/** Trap id + 1 per tile for traps that block movement, 0 = none. */
	blockerAt;
	rng;
	/** Steps from each tile to the hero, refreshed every few ticks. */
	flow;
	flowTick = -5;
	sealNoticeTick = -1e3;
	constructor(castle, options) {
		this.castle = castle;
		this.map = buildCastleMap(castle);
		if (this.map.errors.length > 0) throw new Error(`Slottet kan ikke spilles: ${this.map.errors.join(" ")}`);
		this.seed = options.seed;
		this.rng = createRng(options.seed);
		this.targetTimeMs = castle.validation?.targetTimeMs ?? 6e4;
		this.timeLimitTicks = ticks(options.timeLimitSeconds ?? timeLimitSeconds(this.targetTimeMs, options.profile));
		const { width, height } = this.map;
		this.baseWalk = walkMask(this.map.tiles);
		this.grid = {
			width,
			height,
			walk: this.baseWalk.slice(),
			sight: sightMask(this.map.tiles)
		};
		this.blockerAt = new Int16Array(width * height);
		const cls = CLASSES[options.classId ?? "knight"];
		const start = options.startRoom !== void 0 ? this.roomStart(options.startRoom) : this.map.heroStart;
		this.hero = {
			classId: cls.id,
			x: start.x,
			y: start.y,
			fx: 0,
			fy: -1,
			hp: cls.maxHp,
			maxHp: cls.maxHp,
			attackCooldown: 0,
			swingTicks: 0,
			skillCooldown: 0,
			whirlTicks: 0,
			whirlHitsDone: 0,
			dashCooldown: 0,
			dashTicks: 0,
			dashX: 0,
			dashY: 0,
			invulnerableTicks: 0,
			dead: false,
			respawnTicks: 0,
			room: this.roomAt(start.x, start.y),
			checkpointX: start.x,
			checkpointY: start.y,
			potions: POTIONS.perRaid,
			potionCooldown: 0,
			slowTicks: 0,
			rootTicks: 0
		};
		const sleeping = new Set(castle.validation?.sleepingPlacementIds ?? []);
		const newMonster = (id, placementId, type, x, y, elite, room) => {
			const def = MONSTERS[type];
			const maxHp = def.maxHp * (elite ? ELITE.hpFactor : 1);
			return {
				id,
				placementId,
				type,
				x,
				y,
				hp: maxHp,
				maxHp,
				mode: def.behaviour.kind === "mimic" ? "dormant" : "idle",
				aware: false,
				asleep: sleeping.has(placementId),
				modeTicks: 0,
				attackCooldown: 0,
				fx: 0,
				fy: 1,
				slowTicks: 0,
				rootTicks: 0,
				aimX: 0,
				aimY: 0,
				pulseTicks: 0,
				elite,
				boss: !!def.boss,
				enraged: false,
				homeRoom: room,
				spawnX: x,
				spawnY: y,
				pattern: -1,
				cooldowns: def.behaviour.kind === "boss" ? def.behaviour.patterns.map(() => 0) : [],
				chargeTicks: 0,
				chargeX: 0,
				chargeY: 0,
				chargeHit: false,
				reserve: false
			};
		};
		this.monsters = this.map.monsters.map((m, i) => newMonster(i, m.placementId, m.type, m.pos.x, m.pos.y, m.elite, m.room));
		for (const boss of [...this.monsters]) {
			const b = MONSTERS[boss.type].behaviour;
			if (b.kind !== "boss") continue;
			for (const p of b.patterns) {
				if (p.kind !== "summon") continue;
				for (let k = 0; k < p.reserve; k++) {
					const m = newMonster(this.monsters.length, `${boss.placementId}-minion-${k}`, p.monster, boss.x, boss.y, false, boss.homeRoom);
					m.mode = "dead";
					m.hp = 0;
					m.reserve = true;
					this.monsters.push(m);
				}
			}
		}
		this.traps = this.map.traps.map((t, i) => initTrap(this, t, i));
		for (const t of this.traps) if (TRAPS[t.type].blocks) this.setBlocker(t, true);
		this.flow = new Int32Array(width * height).fill(-1);
	}
	get elapsedMs() {
		return Math.round(this.tick * 1e3 / 20);
	}
	get timeLimitMs() {
		return Math.round(this.timeLimitTicks * 1e3 / 20);
	}
	/** Advances the raid by one tick. Returns what happened, for effects and sound. */
	step(input) {
		const events = [];
		if (this.status !== "running") return events;
		this.tick++;
		stepHero(this, input, events);
		this.refreshFlow();
		stepMonsters(this, events);
		this.separateBodies();
		stepTraps(this, events);
		stepProjectiles(this, events);
		this.checkEnd(events);
		return events;
	}
	outcome() {
		return {
			...computeStars(this.status === "won", this.elapsedMs, this.targetTimeMs, this.deaths),
			timeMs: this.elapsedMs,
			deaths: this.deaths,
			roomGold: this.roomGold,
			targetTimeMs: this.targetTimeMs,
			timeLimitMs: this.timeLimitMs,
			classId: this.hero.classId
		};
	}
	/** Hash of everything that matters, for determinism tests and server checks. */
	stateHash() {
		const h = this.hero;
		const parts = [
			this.tick,
			this.status,
			this.deaths,
			this.roomGold,
			this.rng.state()
		];
		parts.push(h.x, h.y, h.fx, h.fy, h.hp, h.attackCooldown, h.skillCooldown, h.dashCooldown, h.dashTicks, h.invulnerableTicks, h.dead, h.potions, h.slowTicks, h.rootTicks);
		for (const m of this.monsters) parts.push(m.x, m.y, m.hp, m.mode, m.aware, m.modeTicks, m.attackCooldown, m.fx, m.fy, m.pattern, m.chargeTicks, m.enraged, m.cooldowns.join(","));
		for (const t of this.traps) parts.push(t.hp, t.mode, t.timer, t.wheelPos);
		for (const p of this.projectiles) parts.push(p.id, p.x, p.y, p.ticksLeft);
		return hashString(parts.join("|"));
	}
	/** The vault stays sealed while a final boss lives. */
	get sealed() {
		return this.monsters.some((m) => m.boss && m.mode !== "dead");
	}
	/** The living final boss, if any. */
	get boss() {
		return this.monsters.find((m) => m.boss && m.mode !== "dead") ?? null;
	}
	/** A bonus chest stays sealed while an elite placed in the same room lives. */
	chestSealed(t) {
		const room = this.roomAt(t.tx + .5, t.ty + .5);
		return this.monsters.some((m) => m.elite && m.mode !== "dead" && m.homeRoom === room);
	}
	/** Damage a monster deals per attack, with elite bonus. */
	monsterDamage(m) {
		return Math.round(MONSTERS[m.type].damage * (m.elite ? ELITE.damageFactor : 1));
	}
	/**
	* Moves a monster. Elites and bosses are leashed: they never step outside
	* the room they were placed in, so the fight happens where the owner put them.
	*/
	moveMonster(m, dx, dy) {
		const r = MONSTERS[m.type].radius;
		if (!m.elite && !m.boss) {
			moveBody(this.grid, m, dx, dy, r);
			return;
		}
		const ox = m.x;
		const oy = m.y;
		moveBody(this.grid, m, dx, dy, r);
		if (this.roomAt(m.x, m.y) !== m.homeRoom) {
			m.x = ox;
			m.y = oy;
		}
	}
	/** The walkable tile closest to the middle of a room. */
	roomStart(room) {
		const { width, height, roomOf } = this.map;
		let sx = 0;
		let sy = 0;
		let n = 0;
		for (let i = 0; i < roomOf.length; i++) {
			if (roomOf[i] !== room) continue;
			sx += i % width;
			sy += Math.floor(i / width);
			n++;
		}
		if (n === 0) return this.map.heroStart;
		const occupied = new Set(this.map.traps.map((t) => t.tile.y * width + t.tile.x));
		for (const m of this.map.monsters) occupied.add(Math.floor(m.pos.y) * width + Math.floor(m.pos.x));
		const cx = sx / n;
		const cy = sy / n;
		let best = this.map.heroStart;
		let bestD = 1e400;
		for (let y = 0; y < height; y++) for (let x = 0; x < width; x++) {
			const i = y * width + x;
			if (roomOf[i] !== room || this.grid.walk[i] !== 1 || occupied.has(i)) continue;
			const d = (x + .5 - cx) ** 2 + (y + .5 - cy) ** 2;
			if (d < bestD) {
				bestD = d;
				best = {
					x: x + .5,
					y: y + .5
				};
			}
		}
		return best;
	}
	roomAt(x, y) {
		return this.map.roomOf[Math.floor(y) * this.map.width + Math.floor(x)] ?? -1;
	}
	damageHero(amount, source, events) {
		const h = this.hero;
		if (h.dead || h.invulnerableTicks > 0 || amount <= 0) return false;
		h.hp = Math.max(0, h.hp - amount);
		h.invulnerableTicks = ticks(HURT_INVULNERABLE);
		events.push({
			type: "heroHit",
			amount,
			source
		});
		if (h.hp === 0) {
			h.dead = true;
			h.respawnTicks = ticks(RULES.respawnDelaySeconds);
			h.dashTicks = 0;
			h.whirlTicks = 0;
			h.rootTicks = 0;
			this.deaths++;
			events.push({ type: "heroDied" });
		}
		return true;
	}
	knockHero(fromX, fromY, distance) {
		const h = this.hero;
		if (h.dead || distance <= 0) return;
		const dx = h.x - fromX;
		const dy = h.y - fromY;
		const d = Math.sqrt(dx * dx + dy * dy);
		if (d < 1e-6) return;
		moveBody(this.grid, h, dx / d * distance, dy / d * distance, HERO_RADIUS);
	}
	/**
	* Damages a monster. (fromX, fromY) is where the blow came from, for shields.
	* Blasts ignore shields. Returns the damage dealt.
	*/
	damageMonster(m, amount, fromX, fromY, events, ignoreShield = false) {
		if (m.mode === "dead" || amount <= 0) return 0;
		const def = MONSTERS[m.type];
		let dealt = amount;
		let blocked = false;
		const b = def.behaviour;
		if (b.kind === "guard" && !ignoreShield && m.mode !== "windup" && m.mode !== "recover") {
			const dx = fromX - m.x;
			const dy = fromY - m.y;
			const d = Math.sqrt(dx * dx + dy * dy);
			if (d > 1e-6 && (dx * m.fx + dy * m.fy) / d >= b.blockCos) {
				dealt = Math.max(1, Math.round(amount * b.blockFactor));
				blocked = true;
			}
		}
		m.hp = Math.max(0, m.hp - dealt);
		events.push({
			type: "monsterHit",
			id: m.id,
			amount: dealt,
			blocked
		});
		if (m.mode === "dormant") this.revealMimic(m, events);
		if (m.hp === 0) {
			m.mode = "dead";
			m.chargeTicks = 0;
			const gold = def.goldDrop * (m.elite ? ELITE.goldFactor : 1);
			this.roomGold += gold;
			events.push({
				type: "monsterDied",
				id: m.id,
				gold
			});
			if (m.boss && !this.sealed) events.push({ type: "vaultOpened" });
			return dealt;
		}
		const enrageAt = b.kind === "boss" ? b.enrageAt : m.elite ? ELITE.enrageAt : 0;
		if (!m.enraged && m.hp <= m.maxHp * enrageAt) {
			m.enraged = true;
			events.push({
				type: "enraged",
				id: m.id
			});
		}
		m.asleep = false;
		this.alert(m, events);
		return dealt;
	}
	revealMimic(m, events) {
		if (m.mode !== "dormant") return;
		m.mode = "chase";
		m.aware = true;
		events.push({
			type: "mimicRevealed",
			id: m.id
		});
	}
	/** A monster notices the hero and calls nearby friends that can see it. */
	alert(m, events) {
		if (m.aware || m.mode === "dead" || m.mode === "dormant") return;
		m.aware = true;
		m.asleep = false;
		if (m.mode === "idle") m.mode = "chase";
		events.push({
			type: "monsterAggro",
			id: m.id
		});
		const call = MONSTERS[m.type].callRange;
		for (const other of this.monsters) {
			if (other.aware || other.asleep || other.mode === "dead" || other.mode === "dormant") continue;
			const dx = other.x - m.x;
			const dy = other.y - m.y;
			if (dx * dx + dy * dy <= call * call && hasLineOfSight(this.grid, m.x, m.y, other.x, other.y)) this.alert(other, events);
		}
	}
	heal(m, amount, events) {
		if (m.mode === "dead" || m.hp >= m.maxHp) return;
		const healed = Math.min(amount, m.maxHp - m.hp);
		m.hp += healed;
		events.push({
			type: "monsterHealed",
			id: m.id,
			amount: healed
		});
	}
	/** Damages a barricade or sets off a barrel. */
	damageTrap(t, amount, events) {
		if (t.mode === "gone") return;
		const b = TRAPS[t.type].behaviour;
		if (b.kind === "barricade") {
			t.hp = Math.max(0, t.hp - amount);
			events.push({
				type: "trapHit",
				id: t.id
			});
			if (t.hp === 0) this.removeTrap(t, events);
		} else if (b.kind === "barrel" && t.mode === "armed") {
			t.mode = "fuse";
			t.timer = ticks(b.fuse);
			events.push({
				type: "trapTriggered",
				id: t.id
			});
		}
	}
	removeTrap(t, events) {
		t.mode = "gone";
		if (TRAPS[t.type].blocks) this.setBlocker(t, false);
		events.push({
			type: "trapDestroyed",
			id: t.id
		});
	}
	/** A blocking trap at this tile, if any. */
	blockerTrap(tx, ty) {
		if (tx < 0 || ty < 0 || tx >= this.map.width || ty >= this.map.height) return null;
		const v = this.blockerAt[ty * this.map.width + tx];
		return v > 0 ? this.traps[v - 1] ?? null : null;
	}
	setBlocker(t, on) {
		const i = t.ty * this.map.width + t.tx;
		this.blockerAt[i] = on ? t.id + 1 : 0;
		this.grid.walk[i] = on ? 0 : this.baseWalk[i];
		this.flowTick = -5;
	}
	/** Hurts everything in a circle: hero, monsters, barricades; sets off barrels. */
	explode(x, y, radius, damage, events) {
		events.push({
			type: "explosion",
			x,
			y,
			radius
		});
		const h = this.hero;
		const reach = (r) => (radius + r) * (radius + r);
		if (!h.dead && (h.x - x) ** 2 + (h.y - y) ** 2 <= reach(.35)) {
			if (this.damageHero(damage, "blast", events)) this.knockHero(x, y, .8);
		}
		for (const m of this.monsters) {
			if (m.mode === "dead") continue;
			if ((m.x - x) ** 2 + (m.y - y) ** 2 <= reach(MONSTERS[m.type].radius)) this.damageMonster(m, damage, x, y, events, true);
		}
		for (const t of this.traps) {
			if (t.mode === "gone") continue;
			if ((t.tx + .5 - x) ** 2 + (t.ty + .5 - y) ** 2 <= reach(.45)) this.damageTrap(t, damage, events);
		}
	}
	spawnProjectile(p) {
		const proj = {
			...p,
			slowTicks: p.slowTicks ?? 0,
			id: this.nextProjectileId++
		};
		this.projectiles.push(proj);
		return proj;
	}
	refreshFlow() {
		const h = this.hero;
		if (h.dead || this.tick - this.flowTick < FLOW_REFRESH_TICKS) return;
		this.flowTick = this.tick;
		this.flow = floodDistances(this.grid.walk, this.map.width, this.map.height, Math.floor(h.x), Math.floor(h.y));
	}
	/** The neighbouring tile one step closer to the hero, or null. */
	nextFlowTile(x, y, away = false) {
		const w = this.map.width;
		const cx = Math.floor(x);
		const cy = Math.floor(y);
		const here = this.flow[cy * w + cx] ?? -1;
		if (here < 0) return null;
		let best = null;
		let bestD = here;
		const options = [
			[cx, cy - 1],
			[cx + 1, cy],
			[cx, cy + 1],
			[cx - 1, cy]
		];
		for (const [nx, ny] of options) {
			const d = this.flow[ny * w + nx] ?? -1;
			if (d < 0) continue;
			if (away ? d > bestD : d < bestD) {
				bestD = d;
				best = {
					x: nx,
					y: ny
				};
			}
		}
		return best;
	}
	/** Pushes overlapping bodies apart so swarms spread out around the hero. */
	separateBodies() {
		const alive = this.monsters.filter((m) => m.mode !== "dead");
		const h = this.hero;
		for (let i = 0; i < alive.length; i++) {
			const a = alive[i];
			const ra = MONSTERS[a.type].radius;
			for (let j = i + 1; j < alive.length; j++) {
				const b = alive[j];
				const rb = MONSTERS[b.type].radius;
				const dx = b.x - a.x;
				const dy = b.y - a.y;
				const d2 = dx * dx + dy * dy;
				const min = ra + rb;
				if (d2 >= min * min || d2 < 1e-8) continue;
				const d = Math.sqrt(d2);
				const push = (min - d) / 2;
				if (a.mode !== "dormant") this.moveMonster(a, -dx / d * push, -dy / d * push);
				if (b.mode !== "dormant") this.moveMonster(b, dx / d * push, dy / d * push);
			}
			if (!h.dead) {
				const dx = a.x - h.x;
				const dy = a.y - h.y;
				const d2 = dx * dx + dy * dy;
				const min = ra + HERO_RADIUS;
				if (d2 < min * min && d2 > 1e-8) {
					const d = Math.sqrt(d2);
					if (a.mode === "dormant" || a.boss) moveBody(this.grid, h, -dx / d * (min - d), -dy / d * (min - d), HERO_RADIUS);
					else this.moveMonster(a, dx / d * (min - d), dy / d * (min - d));
				}
			}
		}
	}
	checkEnd(events) {
		const h = this.hero;
		if (!h.dead) {
			const dx = h.x - this.map.vault.x;
			const dy = h.y - this.map.vault.y;
			if (dx * dx + dy * dy <= RULES.treasureReach * RULES.treasureReach) {
				const boss = this.boss;
				if (!boss) {
					this.status = "won";
					events.push({ type: "won" });
					return;
				}
				if (this.tick - this.sealNoticeTick >= ticks(1)) {
					this.sealNoticeTick = this.tick;
					events.push({
						type: "vaultSealed",
						boss: boss.id
					});
				}
				this.alert(boss, events);
			}
		}
		if (this.tick >= this.timeLimitTicks) {
			this.status = "lost";
			events.push({ type: "lost" });
		}
	}
	/** True if the hero's circle overlaps a wall: should never happen. */
	heroInsideWall() {
		return circleHitsWall(this.grid, this.hero.x, this.hero.y, HERO_RADIUS - .01);
	}
};
// src/core/ai/personalities.ts
var m = (type, count = 1, where = "any", extra = {}) => ({
	kind: "monster",
	type,
	count,
	where,
	...extra
});
var t = (type, count = 1, where = "any", optional = false) => ({
	kind: "trap",
	type,
	count,
	where,
	optional
});
var chest = (count = 1) => t("bonus_chest", count, "back");
var FILLER = {
	name: "Småplukk",
	items: [m("snotling", 1, "any", { optional: true }), t("spikes", 1, "any", true)]
};
var PERSONALITIES = {
	snot: {
		id: "snot",
		title: "Snørrklanen",
		tagline: "Mange, små og klissete.",
		owners: [
			"Baron Snørr von Nese",
			"Tante Gørr",
			"Hertug Hakkebakke av Slimdalen",
			"Fyrst Atsjo III"
		],
		castleNames: [
			"Slimslottet",
			"Nysehuset",
			"Borgen Atsjo",
			"Lommetørkleets Siste Skanse"
		],
		bosses: [
			"snot_king",
			"snot_king",
			"troll_chieftain"
		],
		roomWeights: {
			hall: 2,
			cross: 2,
			maze: 1.5,
			tjunction: 1.5
		},
		encounters: [
			{
				name: "Flokken",
				items: [m("snotling", 3, "front"), m("shaman", 1, "back")],
				weight: 3
			},
			{
				name: "Piggløpet",
				items: [t("spikes", 2, "mid"), m("snotling", 2, "back")],
				weight: 2
			},
			{
				name: "Billeslipp",
				items: [m("bomb_beetle", 2, "back"), t("slime", 1, "mid")],
				weight: 1.5
			},
			{
				name: "Snørrstorm",
				items: [m("snotling", 4, "any")],
				weight: 2
			},
			{
				name: "Helbredergjengen",
				items: [m("shaman", 2, "back"), m("snotling", 2, "front")],
				weight: 1
			}
		],
		guards: [{
			name: "Livvakter",
			items: [m("snotling", 2, "front")]
		}],
		elites: [{
			name: "Den Mektige Snørrlingen",
			items: [
				m("snotling", 1, "mid", { elite: true }),
				m("snotling", 2, "front"),
				chest()
			]
		}, {
			name: "Overprest Slim",
			items: [m("shaman", 1, "mid", { elite: true }), chest()]
		}],
		filler: FILLER
	},
	archers: {
		id: "archers",
		title: "Skyttergildet",
		tagline: "Hold deg i bevegelse. De bommer sjelden.",
		owners: [
			"Grevinne Pilegrim",
			"Ridder Bom (pensjonert)",
			"Lady Langbue",
			"Sir Treff-av-og-til"
		],
		castleNames: [
			"Pilegrimstårnet",
			"Bom & Treff",
			"Skyteskiveslottet",
			"Kvasse Kvisters Borg"
		],
		bosses: ["fire_witch", "troll_chieftain"],
		roomWeights: {
			longhall: 3,
			pillarhall: 2,
			dining: 1.5,
			bridge: 1.2
		},
		encounters: [
			{
				name: "Skjoldmur",
				items: [m("shield_guard", 1, "front"), m("skeleton_archer", 2, "back")],
				weight: 3
			},
			{
				name: "Kryssild",
				items: [m("skeleton_archer", 1, "back"), t("arrow_trap", 1, "mid")],
				weight: 2
			},
			{
				name: "Skytebanen",
				items: [m("skeleton_archer", 3, "back"), t("bear_trap", 1, "front", true)],
				weight: 1.5
			},
			{
				name: "Vaktpost",
				items: [m("skeleton_archer", 1, "back"), m("snotling", 2, "front")],
				weight: 2
			}
		],
		guards: [{
			name: "Tårnskyttere",
			items: [m("skeleton_archer", 2, "front")]
		}],
		elites: [{
			name: "Mesterskytteren",
			items: [m("skeleton_archer", 1, "back", { elite: true }), chest()]
		}, {
			name: "Vaktkapteinen",
			items: [m("shield_guard", 1, "mid", { elite: true }), chest()]
		}],
		filler: FILLER
	},
	brutes: {
		id: "brutes",
		title: "Trollhula",
		tagline: "Store never, små hjerner.",
		owners: [
			"Storkar Knut Knuskeknoke",
			"Fru Trollheim",
			"Onkel Klubbe",
			"Bestemor Bauta"
		],
		castleNames: [
			"Knuseborgen",
			"Trollhula",
			"Klubbegården",
			"Det Ganske Store Huset"
		],
		bosses: ["troll_chieftain"],
		roomWeights: {
			arena: 2,
			hall: 2,
			bridge: 1.5,
			pillarhall: 1.2
		},
		encounters: [
			{
				name: "Trollvakt",
				items: [m("troll", 1, "mid"), t("barricade", 1, "front", true)],
				weight: 3
			},
			{
				name: "Skjoldvegg",
				items: [m("shield_guard", 2, "mid"), t("bear_trap", 1, "front")],
				weight: 2
			},
			{
				name: "Trolltreningen",
				items: [m("troll", 1, "back"), m("snotling", 3, "front")],
				weight: 2
			},
			{
				name: "Fella",
				items: [t("bear_trap", 2, "mid"), m("troll", 1, "back")],
				weight: 1
			}
		],
		guards: [{
			name: "Dørvakt",
			items: [m("shield_guard", 1, "front")]
		}],
		elites: [{
			name: "Den Mektige Skjoldvakta",
			items: [m("shield_guard", 1, "mid", { elite: true }), chest()]
		}, {
			name: "Kjempetrollet",
			items: [m("troll", 1, "mid", { elite: true }), chest(2)]
		}],
		filler: FILLER
	},
	trapper: {
		id: "trapper",
		title: "Fellemesteren",
		tagline: "Se deg for. Overalt.",
		owners: [
			"Professor Klikk-Klakk",
			"Mester Fjærkraft",
			"Frøken Fallem",
			"Ingeniør Oops"
		],
		castleNames: [
			"Klikk-Klakk-borgen",
			"Ingeniørens Mareritt",
			"Huset med Mange Knapper",
			"Ikke Tråkk Der"
		],
		bosses: [
			"troll_chieftain",
			"snot_king",
			"fire_witch"
		],
		roomWeights: {
			maze: 2,
			bridge: 2,
			corridor: 1.5,
			corner: 1.5
		},
		encounters: [
			{
				name: "Piggteppet",
				items: [t("spikes", 3, "mid"), t("flamethrower", 1, "back")],
				weight: 3
			},
			{
				name: "Hjulgalskap",
				items: [t("hamster_wheel", 1, "mid"), t("slime", 1, "front")],
				weight: 1.5
			},
			{
				name: "Kruttkjelleren",
				items: [t("powder_barrel", 2, "mid"), m("bomb_beetle", 1, "back")],
				weight: 2
			},
			{
				name: "Skattejakten",
				items: [m("mimic", 1, "back"), t("spikes", 2, "front")],
				weight: 1.5
			},
			{
				name: "Pilgangen",
				items: [t("arrow_trap", 2, "back"), t("bear_trap", 1, "mid")],
				weight: 2
			}
		],
		guards: [{
			name: "Siste felle",
			items: [t("spikes", 2, "front")]
		}],
		elites: [{
			name: "Den Mektige Mimiken",
			items: [m("mimic", 1, "back", { elite: true }), chest()]
		}, {
			name: "Superbillen",
			items: [
				m("bomb_beetle", 1, "mid", { elite: true }),
				t("powder_barrel", 1, "front"),
				chest()
			]
		}],
		filler: {
			name: "Pigger",
			items: [t("spikes", 1, "any", true)]
		}
	},
	fire: {
		id: "fire",
		title: "Ildkulten",
		tagline: "Varmt, varmere, svidd.",
		owners: [
			"Madam Svidd",
			"Brannmester Glød",
			"Biskop Bål",
			"Grillmester Gunnar"
		],
		castleNames: [
			"Glødeslottet",
			"Peisen",
			"Brente Mandlers Borg",
			"Grillfesten"
		],
		bosses: ["fire_witch"],
		roomWeights: {
			arena: 1.5,
			dining: 1.5,
			cross: 1.5,
			longhall: 1.2
		},
		encounters: [
			{
				name: "Kruttlageret",
				items: [m("fire_imp", 1, "back"), t("powder_barrel", 2, "mid")],
				weight: 2
			},
			{
				name: "Flammekorridoren",
				items: [t("flamethrower", 2, "mid"), m("snotling", 2, "back")],
				weight: 2
			},
			{
				name: "Imp og vakt",
				items: [m("fire_imp", 1, "back"), m("shield_guard", 1, "front")],
				weight: 2
			},
			{
				name: "Bålet",
				items: [m("fire_imp", 2, "back"), t("slime", 1, "front", true)],
				weight: 1
			}
		],
		guards: [{
			name: "Fakkelbærere",
			items: [m("fire_imp", 1, "front")]
		}],
		elites: [{
			name: "Overimpen",
			items: [m("fire_imp", 1, "back", { elite: true }), chest()]
		}, {
			name: "Den Mektige Billen",
			items: [m("bomb_beetle", 1, "mid", { elite: true }), chest()]
		}],
		filler: FILLER
	}
};
// src/core/ai/generator.ts
var ROTATIONS = [
	0,
	90,
	180,
	270
];
var OPPOSITE = {
	N: "S",
	S: "N",
	E: "W",
	W: "E"
};
/** Every template in every rotation, with its doors as (cell, side) ports. */
var SHAPES = [];
for (const t of Object.values(ROOM_TEMPLATES)) for (const rotation of ROTATIONS) {
	const size = rotatedCells(t, rotation);
	const ports = t.doors.map((door) => {
		return {
			cell: rotateLocal(door.side === "N" ? {
				x: door.seg,
				y: 0
			} : door.side === "S" ? {
				x: door.seg,
				y: t.cellsH - 1
			} : door.side === "W" ? {
				x: 0,
				y: door.seg
			} : {
				x: t.cellsW - 1,
				y: door.seg
			}, rotation, t.cellsW, t.cellsH),
			side: rotateSide(door.side, rotation),
			door
		};
	});
	SHAPES.push({
		template: t.id,
		rotation,
		w: size.w,
		h: size.h,
		ports
	});
}
function cellKey(x, y) {
	return `${x},${y}`;
}
function shapeCells(shape, anchor) {
	const out = [];
	for (let y = 0; y < shape.h; y++) for (let x = 0; x < shape.w; x++) out.push({
		x: anchor.x + x,
		y: anchor.y + y
	});
	return out;
}
function fits(shape, anchor, taken) {
	return shapeCells(shape, anchor).every((c) => c.x >= 0 && c.y >= 0 && c.x < 6 && c.y < 6 && !taken.has(cellKey(c.x, c.y)));
}
/** Cells next to a port, outside the room. */
function beyond(anchor, port) {
	const s = SIDE_STEP[port.side];
	return {
		x: anchor.x + port.cell.x + s.x,
		y: anchor.y + port.cell.y + s.y
	};
}
function inGrid(c) {
	return c.x >= 0 && c.y >= 0 && c.x < 6 && c.y < 6;
}
/** Shapes that can be entered at `cell` through `side`, with the anchor that makes it so. */
function candidates(cell, entrySide, taken, allowed) {
	const out = [];
	for (const shape of SHAPES) {
		if (!allowed(shape.template)) continue;
		for (const port of shape.ports) {
			if (port.side !== entrySide) continue;
			const anchor = {
				x: cell.x - port.cell.x,
				y: cell.y - port.cell.y
			};
			if (fits(shape, anchor, taken)) out.push({
				shape,
				anchor,
				entry: port
			});
		}
	}
	return out;
}
function pickWeighted(rng, items, weight) {
	let total = 0;
	for (const it of items) total += weight(it);
	if (total <= 0) return null;
	let r = rng.next() * total;
	for (const it of items) {
		r -= weight(it);
		if (r <= 0) return it;
	}
	return items[items.length - 1] ?? null;
}
function layout(rng, mainRooms, branches, personality) {
	const taken = /* @__PURE__ */ new Set();
	const placed = [];
	const weightOf = (t) => personality.roomWeights[t] ?? 1;
	const middle = (t) => t !== "entrance" && t !== "treasure";
	const entranceShape = SHAPES.find((s) => s.template === "entrance" && s.rotation === 0);
	const entranceAnchor = {
		x: 1 + Math.floor(rng.next() * 4),
		y: 5
	};
	placed.push({
		room: {
			id: "r0",
			template: "entrance",
			cell: entranceAnchor,
			rotation: 0,
			placements: []
		},
		shape: entranceShape,
		entry: null,
		main: true
	});
	for (const c of shapeCells(entranceShape, entranceAnchor)) taken.add(cellKey(c.x, c.y));
	let exitAnchor = entranceAnchor;
	let exit = entranceShape.ports[0];
	for (let i = 0; i < mainRooms; i++) {
		const last = i === mainRooms - 1;
		const target = beyond(exitAnchor, exit);
		if (!inGrid(target) || taken.has(cellKey(target.x, target.y))) return null;
		const pick = pickWeighted(rng, candidates(target, OPPOSITE[exit.side], taken, last ? (t) => t === "treasure" : middle).filter((o) => {
			if (last) return true;
			const nextTaken = new Set(taken);
			for (const c of shapeCells(o.shape, o.anchor)) nextTaken.add(cellKey(c.x, c.y));
			return o.shape.ports.some((p) => p !== o.entry && inGrid(beyond(o.anchor, p)) && !nextTaken.has(cellKey(beyond(o.anchor, p).x, beyond(o.anchor, p).y)));
		}), (o) => weightOf(o.shape.template) * (o.shape.ports.length > 2 ? .7 : 1));
		if (!pick) return null;
		const room = {
			id: `r${placed.length}`,
			template: pick.shape.template,
			cell: pick.anchor,
			rotation: pick.shape.rotation,
			placements: []
		};
		placed.push({
			room,
			shape: pick.shape,
			entry: pick.entry.door,
			main: true
		});
		for (const c of shapeCells(pick.shape, pick.anchor)) taken.add(cellKey(c.x, c.y));
		if (last) break;
		const next = pickWeighted(rng, pick.shape.ports.filter((p) => p !== pick.entry && inGrid(beyond(pick.anchor, p)) && !taken.has(cellKey(beyond(pick.anchor, p).x, beyond(pick.anchor, p).y))), (p) => p.side === "N" ? 3 : p.side === "S" ? .4 : 1);
		if (!next) return null;
		exitAnchor = pick.anchor;
		exit = next;
	}
	for (let b = 0; b < branches; b++) {
		const spots = [];
		for (const p of placed) {
			if (!p.main || p.room.template === "entrance" || p.room.template === "treasure") continue;
			for (const port of p.shape.ports) {
				if (port.door === p.entry) continue;
				const c = beyond(p.room.cell, port);
				if (inGrid(c) && !taken.has(cellKey(c.x, c.y))) spots.push({
					from: p,
					port
				});
			}
		}
		const spot = spots[Math.floor(rng.next() * spots.length)];
		if (!spot) break;
		const pick = pickWeighted(rng, candidates(beyond(spot.from.room.cell, spot.port), OPPOSITE[spot.port.side], taken, middle), (o) => weightOf(o.shape.template) * (o.shape.ports.length === 2 ? 1.5 : 1));
		if (!pick) continue;
		const room = {
			id: `r${placed.length}`,
			template: pick.shape.template,
			cell: pick.anchor,
			rotation: pick.shape.rotation,
			placements: []
		};
		placed.push({
			room,
			shape: pick.shape,
			entry: pick.entry.door,
			main: false
		});
		for (const c of shapeCells(pick.shape, pick.anchor)) taken.add(cellKey(c.x, c.y));
	}
	return placed;
}
/** Template-space centre of a door. */
function doorCentre(template, door) {
	const t = ROOM_TEMPLATES[template];
	const w = t.cellsW * 13;
	const h = t.cellsH * 13;
	const base = door.seg * 13 + 6;
	if (door.side === "N") return {
		x: base,
		y: 0
	};
	if (door.side === "S") return {
		x: base,
		y: h - 1
	};
	if (door.side === "W") return {
		x: 0,
		y: base
	};
	return {
		x: w - 1,
		y: base
	};
}
/** Free floor tiles of a room in template space, nearest the entry door first. */
function floorByDepth(p) {
	const t = ROOM_TEMPLATES[p.room.template];
	const w = t.cellsW * 13;
	const h = t.cellsH * 13;
	const lanes = doorLaneTiles(p.room);
	const from = p.entry ? doorCentre(p.room.template, p.entry) : {
		x: Math.floor(w / 2),
		y: h - 1
	};
	const out = [];
	for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
		if (templateChar(p.room, {
			x,
			y
		}) !== "." || lanes.has(`${x},${y}`)) continue;
		const d = Math.hypot(x - from.x, y - from.y);
		if (d < 3) continue;
		out.push({
			pos: {
				x,
				y
			},
			d
		});
	}
	out.sort((a, b) => a.d - b.d || a.pos.y - b.pos.y || a.pos.x - b.pos.x);
	return out.map((o) => o.pos);
}
/** Trap rotation (template space) that points it towards a tile. */
function faceTowards(from, to) {
	const dx = to.x - from.x;
	const dy = to.y - from.y;
	if (Math.abs(dx) >= Math.abs(dy)) return dx >= 0 ? 0 : 180;
	return dy >= 0 ? 90 : 270;
}
function itemCost(item) {
	const n = item.count ?? 1;
	if (item.kind === "monster") return placementCost({
		id: "",
		kind: "monster",
		type: item.type,
		tile: {
			x: 0,
			y: 0
		},
		...item.elite ? { elite: true } : {}
	}) * n;
	return placementCost({
		id: "",
		kind: "trap",
		type: item.type,
		tile: {
			x: 0,
			y: 0
		}
	}) * n;
}
function encounterCost(e) {
	return e.items.reduce((s, it) => s + itemCost(it), 0);
}
/** Tries to put an encounter in a room. Returns the placements, or null if it doesn't fit. */
function placeEncounter(rng, p, e, nextId) {
	const tiles = floorByDepth(p);
	if (tiles.length === 0) return null;
	const room = {
		...p.room,
		placements: [...p.room.placements]
	};
	const added = [];
	const entry = p.entry ? doorCentre(p.room.template, p.entry) : tiles[0];
	const third = Math.max(1, Math.floor(tiles.length / 3));
	for (const item of e.items) for (let k = 0; k < (item.count ?? 1); k++) {
		const band = item.where === "front" ? tiles.slice(0, third) : item.where === "back" ? tiles.slice(-third) : item.where === "mid" ? tiles.slice(third, -third) : tiles;
		const pool = band.length > 0 ? band : tiles;
		let placedOne = false;
		for (let attempt = 0; attempt < 24 && !placedOne; attempt++) {
			const tile = pool[Math.floor(rng.next() * pool.length)];
			if (placementProblem(room, tile, item.kind === "monster" ? {
				kind: "monster",
				type: item.type
			} : {
				kind: "trap",
				type: item.type
			})) continue;
			if (item.kind === "trap" && (item.type === "powder_barrel" || item.type === "bonus_chest") && room.placements.some((q) => Math.abs(q.tile.x - tile.x) <= 1 && Math.abs(q.tile.y - tile.y) <= 1)) continue;
			const pl = item.kind === "monster" ? {
				id: nextId(),
				kind: "monster",
				type: item.type,
				tile,
				...item.elite ? { elite: true } : {}
			} : {
				id: nextId(),
				kind: "trap",
				type: item.type,
				tile,
				...item.type === "flamethrower" || item.type === "arrow_trap" ? { rotation: faceTowards(tile, entry) } : item.type === "hamster_wheel" ? { rotation: ROTATIONS[Math.floor(rng.next() * 4)] } : {}
			};
			room.placements.push(pl);
			added.push(pl);
			placedOne = true;
		}
		if (!placedOne && !item.optional) return null;
	}
	return added;
}
function placeBoss(p, boss, id) {
	const tiles = floorByDepth(p);
	const centreX = ROOM_TEMPLATES[p.room.template].cellsW * 13 / 2;
	const sorted = tiles.slice(Math.floor(tiles.length * .4)).sort((a, b) => Math.abs(a.x + .5 - centreX) - Math.abs(b.x + .5 - centreX));
	for (const tile of sorted) if (!placementProblem(p.room, tile, {
		kind: "monster",
		type: boss
	})) return {
		id,
		kind: "monster",
		type: boss,
		tile
	};
	return {
		id,
		kind: "monster",
		type: boss,
		tile: tiles[Math.floor(tiles.length / 2)]
	};
}
var LEVEL_SHAPE = [
	{
		main: 3,
		branches: 0
	},
	{
		main: 3,
		branches: 1
	},
	{
		main: 4,
		branches: 1
	},
	{
		main: 5,
		branches: 2
	},
	{
		main: 6,
		branches: 3
	}
];
/** Builds the castle without measuring it. Deterministic for a seed. */
function generateLayout(opts, attemptSeed = 0) {
	const level = Math.max(1, Math.min(5, Math.round(opts.level)));
	const seedRng = createRng(hashString(`ai:${opts.seed}:${level}:${attemptSeed}`));
	const ids = Object.keys(PERSONALITIES);
	const personality = PERSONALITIES[opts.personality ?? ids[Math.floor(seedRng.next() * ids.length)]];
	const limits = heartLimits(level);
	const shape = LEVEL_SHAPE[level - 1];
	const mainRooms = Math.min(shape.main + 1, limits.maxRooms - 1);
	const branches = Math.min(shape.branches, limits.maxRooms - 1 - mainRooms);
	for (let attempt = 0; attempt < 60; attempt++) {
		const rng = createRng(hashString(`ai-layout:${opts.seed}:${level}:${attemptSeed}:${attempt}`));
		const placed = layout(rng, mainRooms, branches, personality);
		if (!placed) continue;
		let counter = 0;
		const nextId = () => `a${(counter++).toString(36)}`;
		const budget = Math.floor(limits.buildPoints * (.82 + rng.next() * .15));
		let spent = 0;
		const treasure = placed.find((p) => p.room.template === "treasure");
		const boss = personality.bosses[Math.floor(rng.next() * personality.bosses.length)];
		treasure.room.placements.push(placeBoss(treasure, boss, "boss"));
		if (level >= 2) {
			const branch = placed.find((p) => !p.main) ?? placed.filter((p) => p.main && p.room.template !== "entrance" && p.room.template !== "treasure").at(-1);
			const elites = personality.elites.filter((e) => encounterCost(e) <= budget * .45);
			const e = elites[Math.floor(rng.next() * elites.length)];
			if (branch && e) {
				const added = placeEncounter(rng, branch, e, nextId);
				if (added) {
					branch.room.placements.push(...added);
					spent += encounterCost(e);
				}
			}
		}
		const fillOrder = placed.filter((p) => p.main && p.room.template !== "entrance");
		fillOrder.forEach((p, i) => {
			const left = fillOrder.length - i;
			const share = left === 1 ? budget - spent : Math.floor((budget - spent) / left * (.8 + i / fillOrder.length * .5));
			let roomSpent = 0;
			for (let tries = 0; tries < 8; tries++) {
				const affordable = (p.room.template === "treasure" ? personality.guards : personality.encounters).filter((e) => spent + encounterCost(e) <= budget);
				const fitting = affordable.filter((e) => encounterCost(e) <= share - roomSpent + 2);
				const e = (roomSpent === 0 && fitting.length === 0 ? affordable.reduce((a, b) => !a || encounterCost(b) < encounterCost(a) ? b : a, null) : null) ?? pickWeighted(rng, fitting, (x) => x.weight ?? 1);
				if (!e) break;
				const added = placeEncounter(rng, p, e, nextId);
				if (!added) continue;
				p.room.placements.push(...added);
				const cost = added.reduce((s, pl) => s + placementCost(pl), 0);
				roomSpent += cost;
				spent += cost;
				if (p.room.template === "treasure") break;
			}
		});
		for (const p of placed.filter((x) => x.room.template !== "entrance")) {
			if (spent >= budget - 1) break;
			const added = placeEncounter(rng, p, personality.filler, nextId);
			if (added) {
				const cost = added.reduce((s, pl) => s + placementCost(pl), 0);
				if (spent + cost <= limits.buildPoints) {
					p.room.placements.push(...added);
					spent += cost;
				}
			}
		}
		const owner = personality.owners[Math.floor(rng.next() * personality.owners.length)];
		const castleName = personality.castleNames[Math.floor(rng.next() * personality.castleNames.length)];
		const castle = {
			schemaVersion: 1,
			id: `ai-${opts.seed}-${level}`,
			ownerId: null,
			name: castleName,
			version: 1,
			heartLevel: level,
			rooms: placed.map((p) => p.room),
			validation: null
		};
		if (castleProblems(castle).length === 0) return {
			castle,
			personality,
			owner
		};
	}
	throw new Error(`Fant ikke et gyldig AI-slott for frø ${opts.seed}`);
}
/** How much slower than the autopilot the target is: the bot plays well. */
var AI_TARGET_FACTOR = 1.15;
/**
* Builds and measures an AI castle: the autopilot raids it as knight and as
* hunter; the target is their average time × AI_TARGET_FACTOR.
* If the bot can't win, the castle is rebuilt with another attempt seed.
*/
function generateAiCastle(opts) {
	for (let attemptSeed = 0; attemptSeed < 12; attemptSeed++) {
		const ai = generateLayout(opts, attemptSeed);
		const runs = [];
		let ok = true;
		for (const classId of ["knight", "hunter"]) {
			const sim = new RaidSim(ai.castle, {
				seed: hashString(`${opts.seed}:${classId}`),
				profile: "standard",
				classId,
				timeLimitSeconds: 300
			});
			const bot = new Bot(sim);
			while (sim.status === "running") sim.step(bot.input());
			if (sim.status !== "won" || sim.deaths > 2) {
				ok = false;
				break;
			}
			runs.push(sim);
		}
		if (!ok) continue;
		const avgMs = runs.reduce((sum, r) => sum + r.outcome().timeMs, 0) / runs.length;
		const timeMs = Math.ceil(avgMs * AI_TARGET_FACTOR / 500) * 500;
		const validation = {
			...makeValidation(ai.castle, timeMs, /* @__PURE__ */ new Set()),
			sleepingPlacementIds: []
		};
		return {
			...ai,
			castle: {
				...ai.castle,
				validation
			}
		};
	}
	throw new Error(`Autopiloten klarte ikke AI-slott ${opts.seed}`);
}
/** Rebuilds a daily AI castle from its key (the server does this to check raids). */
function aiCastleFromKey(key) {
	const m = /^ai:(\d{4}-\d{2}-\d{2}):([1-5]):([0-3])$/.exec(key);
	if (!m) return null;
	const [, day, level, index] = m;
	return generateAiCastle({
		seed: hashString(`daily:${day}:${index}`),
		level: Number(level)
	});
}
// src/core/economy.ts
/** What it takes to use a monster, trap or elites in your own castle. */
var UNLOCKS = {
	snotling: {
		heart: 1,
		gold: 0
	},
	skeleton_archer: {
		heart: 1,
		gold: 150
	},
	shaman: {
		heart: 1,
		gold: 200
	},
	troll: {
		heart: 2,
		gold: 400
	},
	bomb_beetle: {
		heart: 2,
		gold: 300
	},
	shield_guard: {
		heart: 2,
		gold: 450
	},
	fire_imp: {
		heart: 3,
		gold: 600
	},
	mimic: {
		heart: 3,
		gold: 500
	},
	troll_chieftain: {
		heart: 1,
		gold: 0
	},
	snot_king: {
		heart: 2,
		gold: 500
	},
	fire_witch: {
		heart: 3,
		gold: 900
	},
	spikes: {
		heart: 1,
		gold: 0
	},
	barricade: {
		heart: 1,
		gold: 0
	},
	slime: {
		heart: 1,
		gold: 100
	},
	bear_trap: {
		heart: 1,
		gold: 150
	},
	arrow_trap: {
		heart: 2,
		gold: 250
	},
	powder_barrel: {
		heart: 2,
		gold: 250
	},
	flamethrower: {
		heart: 2,
		gold: 350
	},
	hamster_wheel: {
		heart: 3,
		gold: 500
	},
	bonus_chest: {
		heart: 2,
		gold: 200
	},
	elite: {
		heart: 2,
		gold: 300
	}
};
var STARTER_UNLOCKS = Object.keys(UNLOCKS).filter((id) => UNLOCKS[id].gold === 0);
/** Gold to go from `level` to `level + 1`. */
var HEART_UPGRADE_COST = [
	400,
	1200,
	3e3,
	7e3
];
function heartUpgradeCost(level) {
	return level >= MAX_HEART_LEVEL ? null : HEART_UPGRADE_COST[level - 1] ?? null;
}
/** The mine fills the vault slowly; collect it before it's full. */
var MINE = {
	perHour: [
		30,
		45,
		65,
		90,
		120
	],
	capHours: 8
};
function mineRate(heart) {
	return MINE.perHour[Math.max(1, Math.min(MAX_HEART_LEVEL, heart)) - 1] ?? 30;
}
function mineAmount(collectedAt, now, heart) {
	const hours = Math.max(0, Math.min(MINE.capHours, (now - collectedAt) / 36e5));
	return Math.floor(hours * mineRate(heart));
}
var PLUNDER = {
	/** This share of the owner's gold can never be taken. */
	protectedShare: .3,
	/** Share of the unprotected gold the raider takes, by stars. */
	shareByStars: [
		0,
		.08,
		.12,
		.16
	],
	/** The owner only loses half of what the raider gets (the rest is "found"). */
	ownerLossFactor: .5,
	/** Most a single raid can take, per raider heart level. */
	capPerHeart: 400,
	shieldHours: 4,
	crownsByStars: [
		0,
		8,
		12,
		16
	],
	/** Owner keeps the castle safe: crowns and gold. */
	defenseCrowns: 4,
	defenseGoldPerHeart: 15,
	/** Owner loses this many crowns per star the raider got. */
	ownerCrownLossPerStar: 2
};
/** AI castles: vault gold by level, paid by how much better than your best you did. */
var AI_VAULT = [
	120,
	220,
	360,
	540,
	760
];
var STAR_FRACTION = [
	0,
	.5,
	.75,
	1
];
function settlePlayerRaid(args) {
	const stars = Math.max(0, Math.min(3, args.stars));
	const unprotected = Math.max(0, args.ownerGold * (1 - PLUNDER.protectedShare));
	const plunder = Math.min(Math.floor(unprotected * (PLUNDER.shareByStars[stars] ?? 0)), PLUNDER.capPerHeart * Math.max(1, args.attackerHeart));
	const won = stars > 0;
	return {
		attackerGold: args.roomGold + plunder,
		plunder,
		ownerGoldLoss: Math.ceil(plunder * PLUNDER.ownerLossFactor),
		ownerGoldGain: won ? 0 : PLUNDER.defenseGoldPerHeart * Math.max(1, args.ownerHeart),
		attackerCrowns: PLUNDER.crownsByStars[stars] ?? 0,
		ownerCrowns: won ? -PLUNDER.ownerCrownLossPerStar * stars : PLUNDER.defenseCrowns,
		shield: won
	};
}
function settleAiRaid(args) {
	if (args.triesBefore >= 3) return {
		gold: 0,
		crowns: 0,
		practice: true
	};
	const lv = Math.max(1, Math.min(5, args.level));
	const gain = Math.max(0, (STAR_FRACTION[args.stars] ?? 0) - (STAR_FRACTION[args.prevBestStars] ?? 0));
	return {
		gold: args.roomGold + Math.floor((AI_VAULT[lv - 1] ?? 120) * gain),
		crowns: Math.max(0, args.stars - args.prevBestStars),
		practice: false
	};
}
/** Monster/trap types in a castle that the owner hasn't unlocked. */
function lockedInCastle(castle, unlocks) {
	const have = new Set(unlocks);
	const missing = /* @__PURE__ */ new Set();
	for (const r of castle.rooms) for (const p of r.placements) {
		if (!have.has(p.type)) missing.add(p.type);
		if (p.kind === "monster" && p.elite && !have.has("elite")) missing.add("elite");
	}
	return [...missing];
}
/** Everything a castle already uses, for saves made before unlocks existed. */
function grandfatheredUnlocks(castle) {
	return [.../* @__PURE__ */ new Set([...STARTER_UNLOCKS, ...lockedInCastle(castle, [])])];
}
function unlockProblem(id, heart, gold, unlocks) {
	if (unlocks.includes(id)) return "owned";
	const rule = UNLOCKS[id];
	if (heart < rule.heart) return "heart";
	if (gold < rule.gold) return "gold";
	return null;
}
// src/server/economy.ts
var EconomyError = class extends Error {
	code;
	constructor(code, message) {
		super(message);
		this.code = code;
	}
};
/** Offline progress may be brought along once, within reason. */
var IMPORT_LIMITS = {
	gold: 5e3,
	heartLevel: 3
};
async function economyAction(db, accountId, req, now) {
	if (await db.playerAccount(req.playerId) !== accountId) throw new EconomyError("forbidden", "Ikke din spiller.");
	const eco = await db.economy(req.playerId);
	if (!eco) throw new EconomyError("forbidden", "Ikke din spiller.");
	switch (req.action) {
		case "state": return eco;
		case "collect": {
			const amount = mineAmount(eco.mineCollectedAt, now, eco.heartLevel);
			return db.applyEconomy(req.playerId, {
				goldDelta: amount,
				mineCollectedAt: now
			});
		}
		case "upgrade-heart": {
			const cost = heartUpgradeCost(eco.heartLevel);
			if (cost === null) throw new EconomyError("invalid", "Hjertet er allerede på toppnivå.");
			if (eco.gold < cost) throw new EconomyError("not-enough", `Du trenger ${cost} gull.`);
			const mined = mineAmount(eco.mineCollectedAt, now, eco.heartLevel);
			return db.applyEconomy(req.playerId, {
				goldDelta: mined - cost,
				heartLevel: eco.heartLevel + 1,
				mineCollectedAt: now
			});
		}
		case "unlock": {
			if (!(req.id in UNLOCKS)) throw new EconomyError("invalid", "Ukjent.");
			const problem = unlockProblem(req.id, eco.heartLevel, eco.gold, eco.unlocks);
			if (problem === "owned") return eco;
			if (problem === "heart") throw new EconomyError("invalid", `Krever hjertenivå ${UNLOCKS[req.id].heart}.`);
			if (problem === "gold") throw new EconomyError("not-enough", `Du trenger ${UNLOCKS[req.id].gold} gull.`);
			return db.applyEconomy(req.playerId, {
				goldDelta: -UNLOCKS[req.id].gold,
				addUnlock: req.id
			});
		}
		case "import": {
			if (eco.imported) return eco;
			const gold = Math.max(0, Math.min(IMPORT_LIMITS.gold, Math.floor(req.gold)));
			const heart = Math.max(eco.heartLevel, Math.min(IMPORT_LIMITS.heartLevel, MAX_HEART_LEVEL, Math.floor(req.heartLevel)));
			let row = await db.applyEconomy(req.playerId, {
				goldDelta: gold,
				heartLevel: heart,
				imported: true
			});
			for (const id of grandfatheredUnlocks(req.castle)) if (!row.unlocks.includes(id) && UNLOCKS[id].heart <= heart) row = await db.applyEconomy(req.playerId, { addUnlock: id });
			return row;
		}
	}
}
/** Pays out a finished raid. Validation runs pay nothing. */
async function settleRaid(db, raid, outcome, now) {
	if (raid.mode !== "raid") return {
		gold: 0,
		plunder: 0,
		crowns: 0,
		practice: false
	};
	const attacker = await db.economy(raid.attackerId);
	if (!attacker) return {
		gold: 0,
		plunder: 0,
		crowns: 0,
		practice: false
	};
	if (raid.aiKey) {
		const level = Number(raid.aiKey.split(":")[2] ?? 1);
		const hist = await db.aiHistory(raid.attackerId, raid.aiKey, raid.id);
		const s = settleAiRaid({
			level,
			stars: outcome.stars,
			prevBestStars: hist.bestStars,
			roomGold: outcome.roomGold,
			triesBefore: hist.tries
		});
		if (s.gold || s.crowns) await db.applyEconomy(raid.attackerId, {
			goldDelta: s.gold,
			crownsDelta: s.crowns
		});
		return {
			gold: s.gold,
			plunder: 0,
			crowns: s.crowns,
			practice: s.practice
		};
	}
	if (raid.ownerId && raid.ownerId !== raid.attackerId) {
		const owner = await db.economy(raid.ownerId);
		if (!owner) return {
			gold: 0,
			plunder: 0,
			crowns: 0,
			practice: false
		};
		const s = settlePlayerRaid({
			stars: outcome.stars,
			roomGold: outcome.roomGold,
			ownerGold: owner.gold,
			attackerHeart: attacker.heartLevel,
			ownerHeart: owner.heartLevel
		});
		await db.applyEconomy(raid.attackerId, {
			goldDelta: s.attackerGold,
			crownsDelta: s.attackerCrowns
		});
		await db.applyEconomy(raid.ownerId, {
			goldDelta: s.ownerGoldGain - Math.min(owner.gold, s.ownerGoldLoss),
			crownsDelta: s.ownerCrowns,
			...s.shield ? { shieldUntil: now + PLUNDER.shieldHours * 36e5 } : {}
		});
		return {
			gold: s.attackerGold,
			plunder: s.plunder,
			crowns: s.attackerCrowns,
			practice: false
		};
	}
	return {
		gold: 0,
		plunder: 0,
		crowns: 0,
		practice: false
	};
}
// src/server/raids.ts
var RaidError = class extends Error {
	code;
	constructor(code, message) {
		super(message);
		this.code = code;
	}
};
async function startRaid(db, accountId, req, now, randomSeed) {
	const me = await db.player(req.playerId);
	if (!me || me.accountId !== accountId) throw new RaidError("forbidden", "Ikke din spiller.");
	let castle;
	let mode = "raid";
	let ownerId = null;
	let aiKey = null;
	if (req.validate) {
		const own = await db.castle(me.id);
		if (!own) throw new RaidError("not-found", "Du har ikke noe slott ennå.");
		if (castleProblems(own.data).length > 0) throw new RaidError("invalid", "Slottet har problemer som må rettes først.");
		const eco = await db.economy(me.id);
		castle = {
			...own.data,
			version: own.version,
			validation: null,
			heartLevel: eco?.heartLevel ?? 1
		};
		if (castleProblems(castle).length > 0) throw new RaidError("invalid", "Slottet bruker mer enn hjertenivået tillater.");
		const locked = lockedInCastle(castle, eco?.unlocks ?? []);
		if (locked.length > 0) throw new RaidError("invalid", `Slottet bruker ting du ikke har låst opp: ${locked.join(", ")}.`);
		mode = "validate";
		ownerId = me.id;
	} else if (req.ownerId) {
		if (req.ownerId === me.id) throw new RaidError("invalid", "Bruk validering for ditt eget slott.");
		if (!await db.mayRaid(me.id, req.ownerId)) throw new RaidError("forbidden", "Dere er ikke venner.");
		const target = await db.castle(req.ownerId);
		if (!target) throw new RaidError("not-found", "Slottet finnes ikke.");
		const ownerEco = await db.economy(req.ownerId);
		castle = {
			...target.data,
			version: target.version,
			validation: target.validation,
			heartLevel: ownerEco?.heartLevel ?? 1
		};
		if (validationState(castle).kind === "needs-validation" || castleProblems(castle).length > 0 || lockedInCastle(castle, ownerEco?.unlocks ?? []).length > 0) throw new RaidError("not-live", "Slottet er ikke live.");
		if (ownerEco?.shieldUntil && ownerEco.shieldUntil > now) throw new RaidError("shielded", "Slottet har skjold etter et raid. Prøv igjen senere.");
		ownerId = req.ownerId;
		if (await db.raidsSince(me.id, ownerId, null, now - RULES.raidCooldownHours * 36e5) >= RULES.raidsPerCooldown) throw new RaidError("too-many", `Du har raidet dette slottet ${RULES.raidsPerCooldown} ganger nylig. Prøv igjen senere.`);
	} else if (req.aiKey) {
		const day = req.aiKey.slice(3, 13);
		const age = now - Date.parse(`${day}T12:00:00Z`);
		if (!(age > -1296e5 && age < 1296e5)) throw new RaidError("invalid", "Det AI-slottet er ikke tilgjengelig lenger.");
		const ai = aiCastleFromKey(req.aiKey);
		if (!ai) throw new RaidError("not-found", "Ukjent AI-slott.");
		castle = ai.castle;
		aiKey = req.aiKey;
	} else throw new RaidError("invalid", "Mangler mål for raidet.");
	const seed = randomSeed() >>> 0;
	return {
		raidId: (await db.insertRaid({
			attackerId: me.id,
			ownerId,
			aiKey,
			mode,
			castleSnapshot: castle,
			seed,
			profileType: me.profileType,
			classId: me.classId
		})).id,
		seed,
		castle,
		mode,
		timeLimitSeconds: mode === "validate" ? RULES.validationTimeLimitSeconds : null
	};
}
/** Replays a raid. Exported for tests and for the client to double-check itself. */
function replay(raid, inputs) {
	const decoded = decodeInputs(inputs);
	const sim = new RaidSim(raid.castleSnapshot, {
		seed: raid.seed,
		profile: raid.profileType,
		classId: raid.classId,
		...raid.mode === "validate" ? { timeLimitSeconds: RULES.validationTimeLimitSeconds } : {}
	});
	if (decoded.length > sim.timeLimitTicks + 1) throw new RaidError("bad-replay", "Opptaket er lengre enn tidsgrensen.");
	for (const input of decoded) {
		if (sim.status !== "running") break;
		sim.step(input);
	}
	return sim;
}
async function finishRaid(db, accountId, req, now) {
	const raid = await db.raid(req.raidId);
	if (!raid) throw new RaidError("not-found", "Raidet finnes ikke.");
	const me = await db.player(raid.attackerId);
	if (!me || me.accountId !== accountId) throw new RaidError("forbidden", "Ikke ditt raid.");
	if (raid.status !== "started") throw new RaidError("invalid", "Raidet er allerede avsluttet.");
	let sim;
	try {
		sim = replay(raid, req.inputs);
	} catch (e) {
		await db.finishRaid(raid.id, {
			status: "rejected",
			outcome: null,
			stars: null,
			gold: 0,
			finishedAt: now
		});
		throw e instanceof RaidError ? e : new RaidError("bad-replay", "Opptaket kunne ikke spilles av.");
	}
	const playedMs = sim.tick * 1e3 / 20;
	const wallMs = now - raid.startedAt;
	if (sim.status !== "running" && wallMs < playedMs * .8 - 2e3) {
		await db.finishRaid(raid.id, {
			status: "rejected",
			outcome: null,
			stars: null,
			gold: 0,
			finishedAt: now
		});
		throw new RaidError("bad-replay", "Raidet ble levert for fort.");
	}
	if (sim.status === "running") {
		await db.finishRaid(raid.id, {
			status: "abandoned",
			outcome: null,
			stars: null,
			gold: 0,
			finishedAt: now
		});
		return {
			outcome: null,
			status: "abandoned",
			gold: 0,
			validation: null,
			settlement: null
		};
	}
	const outcome = sim.outcome();
	let validation = null;
	if (raid.mode === "validate" && outcome.reachedTreasure) {
		const killed = new Set(sim.monsters.filter((m) => m.mode === "dead" && !m.reserve).map((m) => m.placementId));
		validation = makeValidation(raid.castleSnapshot, outcome.timeMs, killed);
		if (!await db.setValidation(raid.attackerId, raid.castleSnapshot.version, validation)) validation = null;
	}
	await db.finishRaid(raid.id, {
		status: "finished",
		outcome,
		stars: outcome.stars,
		gold: 0,
		finishedAt: now
	});
	const settlement = await settleRaid(db, raid, outcome, now);
	if (settlement.gold) await db.setRaidGold(raid.id, settlement.gold);
	return {
		outcome,
		status: "finished",
		gold: settlement.gold,
		validation,
		settlement
	};
}
export { EconomyError, RaidError, castleProblems, economyAction, finishRaid, replay, settleRaid, startRaid, validationState };
