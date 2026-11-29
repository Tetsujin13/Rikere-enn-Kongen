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
var CLASS_IDS = [
	"knight",
	"hunter",
	"barbarian",
	"mage"
];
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
/** cos/sin of −15°, 0°, 15°: a 30° fan of three directions. */
var FAN_30 = [
	[.9659258262890683, -.25881904510252074],
	[1, 0],
	[.9659258262890683, .25881904510252074]
];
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
		defaultAbility: "whirl",
		description: "Tåler mye, slår bredt. Står igjen når støvet legger seg."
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
			range: 9,
			projectile: "arrow",
			blast: 0
		},
		defaultAbility: "multishot",
		description: "Treffer langt unna og liker det slik. Hater nærkontakt."
	},
	barbarian: {
		id: "barbarian",
		name: "Barbar",
		weapon: "Tohåndsøks",
		maxHp: 115,
		speed: 4.4,
		attack: {
			kind: "melee",
			name: "Økseslag",
			damage: 20,
			cooldown: .75,
			arcDegrees: 140,
			arcCos: .3420201433256687,
			range: 1.4,
			knockback: .6
		},
		defaultAbility: "quake",
		description: "Tregt, tungt og høylytt. Dørene i slottet har lært å frykte ham."
	},
	mage: {
		id: "mage",
		name: "Magiker",
		weapon: "Stav",
		maxHp: 75,
		speed: 4.6,
		attack: {
			kind: "shot",
			name: "Magisk prosjektil",
			damage: 9,
			cooldown: .5,
			speed: 11,
			range: 8,
			projectile: "bolt",
			blast: .9
		},
		defaultAbility: "fireball",
		description: "Skjør, men alt hun treffer brenner litt. Leser bruksanvisninger."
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
	potion: false,
	ability: 0,
	swap: false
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
		ability: Math.max(0, Math.min(7, Math.floor(flags.ability ?? 0))),
		swap: flags.swap ?? false,
		dash: flags.dash ?? false,
		potion: flags.potion ?? false
	};
}
var FLAG_ATTACK = 1;
var FLAG_SKILL = 2;
var FLAG_DASH = 4;
var FLAG_POTION = 8;
var FLAG_SWAP = 16;
var ABILITY_SHIFT = 5;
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
			potion: (flags & FLAG_POTION) !== 0,
			swap: (flags & FLAG_SWAP) !== 0,
			ability: flags >> ABILITY_SHIFT & 7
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
	/**
	* Plays fair in guarded rooms: once inside a boss's or elite's room in a
	* fight, it doesn't step back out (that would reset the fight anyway).
	*/
	input() {
		this.dodging = false;
		const raw = this.decide();
		const sim = this.sim;
		const h = sim.hero;
		if (this.dodging || raw.moveX === 0 && raw.moveY === 0) return raw;
		if (!sim.monsters.find((m) => (m.boss || m.elite) && m.mode !== "dead" && m.aware && m.homeRoom === h.room)) return raw;
		const len = Math.hypot(raw.moveX, raw.moveY);
		const look = .8;
		if (sim.roomAt(h.x + raw.moveX / len * look, h.y + raw.moveY / len * look) === h.room) return raw;
		const c = this.roomCentre(h.room);
		return {
			...raw,
			...this.towards(c.x - h.x, c.y - h.y)
		};
	}
	dodging = false;
	centres = /* @__PURE__ */ new Map();
	roomCentre(room) {
		let c = this.centres.get(room);
		if (!c) {
			const { roomOf, width } = this.sim.map;
			let sx = 0;
			let sy = 0;
			let n = 0;
			for (let i = 0; i < roomOf.length; i++) {
				if (roomOf[i] !== room) continue;
				sx += i % width + .5;
				sy += Math.floor(i / width) + .5;
				n++;
			}
			c = n > 0 ? {
				x: sx / n,
				y: sy / n
			} : {
				x: this.sim.hero.x,
				y: this.sim.hero.y
			};
			this.centres.set(room, c);
		}
		return c;
	}
	towards(dx, dy) {
		const i = makeInput(dx, dy, 0, 0);
		return {
			moveX: i.moveX,
			moveY: i.moveY
		};
	}
	decide() {
		const sim = this.sim;
		const h = sim.hero;
		if (h.dead || sim.status !== "running") return NO_INPUT;
		const cls = CLASSES[h.classId];
		this.trackProgress();
		const pushing = sim.tick < this.pushUntil;
		const ranged = cls.attack.kind === "shot";
		const potion = h.hp < h.maxHp * .35 && h.potions > 0;
		const dodge = this.dodge();
		if (dodge) {
			this.dodging = true;
			return makeInput(dodge.x, dodge.y, 0, 0, {
				potion,
				dash: dodge.dash
			});
		}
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
				reach,
				boss: true
			};
		}
		if (target) {
			const ax = target.x - h.x;
			const ay = target.y - h.y;
			const guard = sim.monsters.find((m) => (m.boss || m.elite) && m.mode !== "dead" && Math.abs(m.x - target.x) < 1e-9 && Math.abs(m.y - target.y) < 1e-9);
			const inReach = !(!!guard && h.room !== guard.homeRoom) && target.dist <= target.reach * .9;
			const actives = sim.loadout.actives;
			let ability = 0;
			for (let i = 0; i < actives.length && ability === 0; i++) {
				const a = actives[i];
				if ((h.abilityCooldowns[i] ?? 0) > 0 || h.kraft < a.cost) continue;
				const k = a.effect.kind;
				if (k === "whirl" || k === "nova" ? near >= 2 || target.boss && target.dist < 2.2 : k === "heal" ? h.hp < h.maxHp * .5 : k === "blink" ? false : k === "buff" ? inReach : inReach) ability = i + 1;
			}
			const skill = false;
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
				ability,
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
// src/core/hero/abilities.ts
var ABILITY_SLOTS = {
	attack: 2,
	spell: 3,
	skill: 3,
	trait: 3
};
var isActive = (a) => a.kind === "attack" || a.kind === "spell";
var ABILITIES = Object.fromEntries([
	{
		id: "whirl",
		name: "Virvel",
		kind: "attack",
		classes: ["knight"],
		cost: 0,
		cooldown: 8,
		effect: {
			kind: "whirl",
			hits: 3,
			damage: 8,
			radius: 1.8,
			duration: .6,
			moveFactor: .6
		},
		ap: 0,
		description: "Snurr rundt med sverdet og treff alle rundt deg tre ganger."
	},
	{
		id: "shield_bash",
		name: "Skjoldsmell",
		kind: "attack",
		classes: ["knight"],
		cost: 20,
		cooldown: 7,
		effect: {
			kind: "nova",
			radius: 1.6,
			damage: 10,
			knockback: 1.2,
			slowSeconds: 0,
			rootSeconds: 1
		},
		ap: 60,
		description: "Dunk skjoldet i bakken. Fiender rundt deg blir stående og lure på hva som skjedde."
	},
	{
		id: "lunge",
		name: "Utfall",
		kind: "attack",
		classes: ["knight"],
		cost: 15,
		cooldown: 6,
		effect: {
			kind: "charge",
			distance: 4,
			seconds: .25,
			damage: 16,
			radius: 1.3
		},
		ap: 80,
		description: "Et langt steg fram og et stikk som merkes."
	},
	{
		id: "multishot",
		name: "Flerskudd",
		kind: "attack",
		classes: ["hunter"],
		cost: 0,
		cooldown: 6,
		effect: {
			kind: "fan",
			fan: 5,
			damage: 8,
			speed: 14,
			range: 8,
			projectile: "arrow"
		},
		ap: 0,
		description: "Fem piler i vifte. Noen av dem treffer nok noe."
	},
	{
		id: "piercing_shot",
		name: "Gjennomboring",
		kind: "attack",
		classes: ["hunter"],
		cost: 15,
		cooldown: 5,
		effect: {
			kind: "pierce",
			damage: 22,
			speed: 18,
			range: 11
		},
		ap: 60,
		description: "En pil som ikke stopper for noen. Perfekt for køer."
	},
	{
		id: "snare_shot",
		name: "Snarepil",
		kind: "attack",
		classes: ["hunter"],
		cost: 15,
		cooldown: 8,
		effect: {
			kind: "rootShot",
			damage: 8,
			speed: 14,
			range: 9,
			rootSeconds: 2.5
		},
		ap: 70,
		description: "Lim på pilspissen. Fienden står fast og tenker over livet sitt."
	},
	{
		id: "quake",
		name: "Jordskjelv",
		kind: "attack",
		classes: ["barbarian"],
		cost: 0,
		cooldown: 8,
		effect: {
			kind: "nova",
			radius: 2.2,
			damage: 18,
			knockback: .8,
			slowSeconds: 1.5,
			rootSeconds: 0
		},
		ap: 0,
		description: "Hopp opp og land tungt. Gulvet og fiendene rister."
	},
	{
		id: "charge",
		name: "Stormløp",
		kind: "attack",
		classes: ["barbarian"],
		cost: 15,
		cooldown: 7,
		effect: {
			kind: "charge",
			distance: 6,
			seconds: .4,
			damage: 20,
			radius: 1.6
		},
		ap: 60,
		description: "Løp rett fram og ikke stopp før noe gir etter."
	},
	{
		id: "blood_rage",
		name: "Blodrus",
		kind: "attack",
		classes: ["barbarian"],
		cost: 25,
		cooldown: 16,
		effect: {
			kind: "buff",
			seconds: 6,
			mods: {
				damage: .35,
				attackSpeed: .25,
				speed: .1
			}
		},
		ap: 80,
		description: "Seks sekunder der alt er en god idé."
	},
	{
		id: "fireball",
		name: "Ildkule",
		kind: "attack",
		classes: ["mage"],
		cost: 0,
		cooldown: 5,
		effect: {
			kind: "bolt",
			damage: 22,
			speed: 10,
			range: 9,
			blast: 1.8
		},
		ap: 0,
		description: "En kule av ild som sprekker der den treffer."
	},
	{
		id: "frost_ring",
		name: "Frostring",
		kind: "attack",
		classes: ["mage"],
		cost: 20,
		cooldown: 9,
		effect: {
			kind: "nova",
			radius: 2.4,
			damage: 8,
			knockback: 0,
			slowSeconds: 3,
			rootSeconds: 1
		},
		ap: 60,
		description: "Is rundt føttene. Fiendene fryser fast, og det er ikke deg sin feil."
	},
	{
		id: "arcane_fan",
		name: "Stjerneskudd",
		kind: "attack",
		classes: ["mage"],
		cost: 15,
		cooldown: 6,
		effect: {
			kind: "fan",
			fan: 3,
			damage: 11,
			speed: 11,
			range: 8,
			projectile: "bolt"
		},
		ap: 70,
		description: "Tre glitrende prosjektiler. Glitteret er gratis."
	},
	{
		id: "heal",
		name: "Helbred",
		kind: "spell",
		cost: 35,
		cooldown: 14,
		effect: {
			kind: "heal",
			fraction: .3
		},
		ap: 80,
		description: "Gir tilbake en tredjedel av livet. Smaker vagt av mynte."
	},
	{
		id: "stoneskin",
		name: "Steinhud",
		kind: "spell",
		cost: 25,
		cooldown: 18,
		effect: {
			kind: "buff",
			seconds: 6,
			mods: { armor: .35 }
		},
		ap: 70,
		description: "Huden blir hard som stein i seks sekunder. Ikke klø deg."
	},
	{
		id: "haste",
		name: "Hastverk",
		kind: "spell",
		cost: 20,
		cooldown: 15,
		effect: {
			kind: "buff",
			seconds: 5,
			mods: {
				speed: .35,
				attackSpeed: .2
			}
		},
		ap: 60,
		description: "Alt går fortere. Til og med pratingen."
	},
	{
		id: "blink",
		name: "Blink",
		kind: "spell",
		cost: 20,
		cooldown: 9,
		effect: {
			kind: "blink",
			distance: 5
		},
		ap: 90,
		description: "Forsvinn og dukk opp litt lenger fram. Ingen vet hvordan."
	},
	{
		id: "meteor",
		name: "Meteor",
		kind: "spell",
		cost: 45,
		cooldown: 16,
		effect: {
			kind: "meteor",
			range: 6,
			radius: 2.2,
			damage: 45,
			delay: 1
		},
		ap: 140,
		description: "Bestill en stein fra himmelen. Leveres om ett sekund."
	},
	{
		id: "thick_skin",
		name: "Tykk hud",
		kind: "skill",
		mods: { armor: .08 },
		ap: 50,
		description: "8 % mindre skade."
	},
	{
		id: "lifesteal",
		name: "Livstyv",
		kind: "skill",
		mods: { lifesteal: .05 },
		ap: 70,
		description: "5 % av skaden du gjør blir til liv."
	},
	{
		id: "sharp_edges",
		name: "Skarpe kanter",
		kind: "skill",
		mods: { crit: .08 },
		ap: 60,
		description: "8 % sjanse for kritisk treff."
	},
	{
		id: "quick_hands",
		name: "Raske hender",
		kind: "skill",
		mods: { attackSpeed: .12 },
		ap: 60,
		description: "12 % raskere angrep."
	},
	{
		id: "kraft_well",
		name: "Kraftkilde",
		kind: "skill",
		mods: {
			kraftRegen: 3,
			kraftMax: 20
		},
		ap: 60,
		description: "Mer Kraft, og den kommer fortere tilbake."
	},
	{
		id: "brute",
		name: "Rå styrke",
		kind: "skill",
		mods: { damage: .1 },
		ap: 80,
		description: "10 % mer skade."
	},
	{
		id: "gold_nose",
		name: "Gullnese",
		kind: "trait",
		mods: { goldFind: .15 },
		ap: 60,
		description: "Finner 15 % mer gull i rommene."
	},
	{
		id: "extra_potion",
		name: "Ekstra flaske",
		kind: "trait",
		mods: { potions: 1 },
		ap: 70,
		description: "En drikk til i sekken."
	},
	{
		id: "light_feet",
		name: "Lett på foten",
		kind: "trait",
		mods: {
			dashCooldown: -1,
			speed: .05
		},
		ap: 50,
		description: "Kortere ventetid på dash og litt raskere gange."
	},
	{
		id: "fast_learner",
		name: "Lærenem",
		kind: "trait",
		mods: { xpBonus: .15 },
		ap: 50,
		description: "15 % mer erfaring."
	},
	{
		id: "eager_student",
		name: "Skoleflink",
		kind: "trait",
		mods: { apBonus: .25 },
		ap: 50,
		description: "Lærer evner 25 % fortere."
	},
	{
		id: "potion_master",
		name: "Bryggemester",
		kind: "trait",
		mods: { potionHeal: .15 },
		ap: 60,
		description: "Drikkene gir 15 % mer liv."
	}
].map((a) => [a.id, a]));
/** Can this class use the ability (attacks are weapon moves)? */
function usableBy(a, classId) {
	return a.kind !== "attack" || !a.classes || a.classes.includes(classId);
}
// src/core/hero/stats.ts
function addMods(into, mods, times = 1) {
	for (const k of Object.keys(mods)) into[k] = (into[k] ?? 0) + (mods[k] ?? 0) * times;
	return into;
}
var CLASS_MAIN = {
	knight: "str",
	barbarian: "str",
	hunter: "agi",
	mage: "int"
};
/** Attribute points gained per level after the first. */
var GROWTH = {
	main: 2,
	sta: 2,
	other: 1
};
var BASE_KRAFT = {
	max: 100,
	regen: 4
};
/** Final stats for a class, from summed modifiers (level, talents, gear, passives). */
function resolveStats(classId, mods) {
	const cls = CLASSES[classId];
	const main = CLASS_MAIN[classId];
	const str = mods.str ?? 0;
	const agi = mods.agi ?? 0;
	const int = mods.int ?? 0;
	const sta = mods.sta ?? 0;
	const mainValue = main === "str" ? str : main === "agi" ? agi : int;
	return {
		maxHp: Math.round(cls.maxHp + sta * 3 + str * .5 + (mods.maxHp ?? 0)),
		damageMult: 1 + mainValue * .01 + (mods.damage ?? 0),
		attackSpeedMult: 1 + agi * .003 + (mods.attackSpeed ?? 0),
		speed: cls.speed * (1 + Math.min(.5, mods.speed ?? 0)),
		armor: Math.min(.6, Math.max(0, mods.armor ?? 0)),
		crit: Math.min(.5, agi * .002 + (mods.crit ?? 0)),
		critMult: 1.5 + (mods.critDamage ?? 0),
		kraftMax: Math.round(BASE_KRAFT.max + int + (mods.kraftMax ?? 0)),
		kraftRegen: BASE_KRAFT.regen + (mods.kraftRegen ?? 0),
		cooldownMult: 1 - Math.min(.4, mods.cooldown ?? 0),
		lifesteal: Math.min(.3, mods.lifesteal ?? 0),
		potions: POTIONS.perRaid + Math.floor(mods.potions ?? 0),
		potionHeal: POTIONS.heal + (mods.potionHeal ?? 0),
		dashCooldown: Math.max(1.5, DASH.cooldown + (mods.dashCooldown ?? 0)),
		goldFind: 1 + (mods.goldFind ?? 0),
		spellPower: 1 + int * .01 + (mods.spellPower ?? 0),
		xpBonus: 1 + (mods.xpBonus ?? 0),
		apBonus: 1 + (mods.apBonus ?? 0)
	};
}
function levelMods(classId, level) {
	const n = Math.max(0, level - 1);
	const main = CLASS_MAIN[classId];
	const mods = {
		str: n * GROWTH.other,
		agi: n * GROWTH.other,
		int: n * GROWTH.other,
		sta: n * GROWTH.sta
	};
	mods[main] = n * GROWTH.main;
	return mods;
}
// src/core/hero/items.ts
var EQUIP_SLOTS = [
	"weapon",
	"head",
	"neck",
	"chest",
	"arms",
	"wrist",
	"waist",
	"legs",
	"feet",
	"ring1",
	"ring2",
	"trinket1",
	"trinket2"
];
function itemSlotOf(slot) {
	return slot === "ring1" || slot === "ring2" ? "ring" : slot === "trinket1" || slot === "trinket2" ? "trinket" : slot;
}
var RARITY_BUDGET = {
	common: 1,
	uncommon: 1.4,
	rare: 1.9,
	epic: 2.5,
	legendary: 3.2
};
/** What one unit of a stat "costs" in the item budget. */
var STAT_COST$1 = {
	str: 1,
	agi: 1,
	int: 1,
	sta: 1,
	maxHp: .25,
	damage: 100,
	attackSpeed: 120,
	speed: 150,
	armor: 150,
	crit: 150,
	critDamage: 60,
	kraftMax: .3,
	kraftRegen: 4,
	cooldown: 150,
	lifesteal: 200,
	potions: 15,
	potionHeal: 80,
	dashCooldown: -10,
	goldFind: 60,
	xpBonus: 60,
	apBonus: 50,
	spellPower: 100
};
function statBudget(level, rarity) {
	return (4 + level * 1.5) * RARITY_BUDGET[rarity];
}
function budgetUsed(mods) {
	let sum = 0;
	for (const k of Object.keys(mods)) sum += Math.abs((mods[k] ?? 0) * STAT_COST$1[k]);
	return sum;
}
var BASES = [
	{
		id: "helm",
		slot: "head",
		name: "Hjelm",
		stats: {
			sta: 3,
			str: 2,
			armor: 1
		}
	},
	{
		id: "hood",
		slot: "head",
		name: "Hette",
		stats: {
			agi: 3,
			crit: 1,
			sta: 1
		}
	},
	{
		id: "hat",
		slot: "head",
		name: "Spiss hatt",
		stats: {
			int: 3,
			kraftMax: 2,
			spellPower: 1
		},
		teaches: ["stoneskin"]
	},
	{
		id: "amulet",
		slot: "neck",
		name: "Amulett",
		stats: {
			int: 2,
			kraftRegen: 1,
			sta: 1
		},
		teaches: ["heal", "kraft_well"]
	},
	{
		id: "chain",
		slot: "neck",
		name: "Kjede",
		stats: {
			str: 2,
			agi: 2,
			goldFind: 1
		},
		teaches: ["gold_nose"]
	},
	{
		id: "plate",
		slot: "chest",
		name: "Brynje",
		stats: {
			sta: 3,
			armor: 2,
			maxHp: 1
		},
		teaches: ["thick_skin"]
	},
	{
		id: "jerkin",
		slot: "chest",
		name: "Lærvest",
		stats: {
			agi: 3,
			sta: 2,
			speed: 1
		}
	},
	{
		id: "robe",
		slot: "chest",
		name: "Kappe",
		stats: {
			int: 3,
			sta: 1,
			kraftMax: 1
		}
	},
	{
		id: "pauldrons",
		slot: "arms",
		name: "Skulderplater",
		stats: {
			str: 3,
			sta: 2
		}
	},
	{
		id: "sleeves",
		slot: "arms",
		name: "Ermer",
		stats: {
			agi: 2,
			int: 2,
			attackSpeed: 1
		},
		teaches: ["quick_hands"]
	},
	{
		id: "bracers",
		slot: "wrist",
		name: "Armbånd",
		stats: {
			str: 2,
			agi: 2,
			crit: 1
		},
		teaches: ["sharp_edges"]
	},
	{
		id: "cuffs",
		slot: "wrist",
		name: "Mansjetter",
		stats: {
			int: 3,
			cooldown: 1
		}
	},
	{
		id: "belt",
		slot: "waist",
		name: "Belte",
		stats: {
			sta: 3,
			potionHeal: 1
		},
		teaches: ["extra_potion", "potion_master"]
	},
	{
		id: "sash",
		slot: "waist",
		name: "Skjerf",
		stats: {
			agi: 2,
			int: 2,
			speed: 1
		}
	},
	{
		id: "greaves",
		slot: "legs",
		name: "Benskinner",
		stats: {
			sta: 3,
			str: 2,
			armor: 1
		}
	},
	{
		id: "trousers",
		slot: "legs",
		name: "Bukser",
		stats: {
			agi: 3,
			sta: 2
		}
	},
	{
		id: "boots",
		slot: "feet",
		name: "Støvler",
		stats: {
			sta: 2,
			speed: 2
		},
		teaches: ["light_feet", "haste"]
	},
	{
		id: "slippers",
		slot: "feet",
		name: "Tøfler",
		stats: {
			int: 2,
			speed: 1,
			kraftRegen: 1
		},
		teaches: ["blink"]
	},
	{
		id: "ring",
		slot: "ring",
		name: "Ring",
		stats: {
			str: 1,
			agi: 1,
			int: 1,
			crit: 1,
			damage: 1
		},
		teaches: ["brute", "lifesteal"]
	},
	{
		id: "signet",
		slot: "ring",
		name: "Seglring",
		stats: {
			goldFind: 1,
			xpBonus: 1,
			sta: 1
		},
		teaches: ["fast_learner"]
	},
	{
		id: "charm",
		slot: "trinket",
		name: "Lykkeamulett",
		stats: {
			crit: 1,
			goldFind: 1,
			apBonus: 1
		},
		teaches: ["eager_student", "meteor"]
	},
	{
		id: "idol",
		slot: "trinket",
		name: "Avgudsfigur",
		stats: {
			spellPower: 2,
			int: 1
		},
		teaches: ["meteor", "heal"]
	},
	{
		id: "whetstone",
		slot: "trinket",
		name: "Slipestein",
		stats: {
			damage: 2,
			str: 1
		},
		teaches: ["brute"]
	}
];
var BASE_BY_ID = Object.fromEntries(BASES.map((b) => [b.id, b]));
var SUFFIXES = {
	common: [
		"",
		"med hull",
		"fra loppemarkedet"
	],
	uncommon: [
		"av styrke",
		"av list",
		"av omtanke"
	],
	rare: [
		"av Snørrklanen",
		"fra Trollhula",
		"til Grevinne Pilegrim"
	],
	epic: [
		"av Det Store Gjespet",
		"fra Kongens skap",
		"av evig flaks"
	],
	legendary: [
		"som Kongen savner",
		"av Den Første Plyndrer",
		"av ubeskrivelig gull"
	]
};
function pick(rng, items) {
	return items[Math.floor(rng.next() * items.length)];
}
/** Unit size per stat for rolling (so a roll lands on readable numbers). */
var STEP = {
	maxHp: 4,
	kraftMax: 5,
	kraftRegen: .5,
	potions: 1,
	dashCooldown: -.5
};
var PCT_STEP = .01;
/** Rolls an armour or jewellery piece from a base, spending the budget on its stats. */
function rollItem(rng, level, rarity, baseId) {
	const base = baseId ? BASE_BY_ID[baseId] : pick(rng, BASES);
	const budget = statBudget(level, rarity) * (.85 + rng.next() * .15);
	const keys = Object.keys(base.stats);
	const weights = keys.map((k) => base.stats[k] ?? 0);
	const total = weights.reduce((a, b) => a + b, 0);
	const mods = {};
	let spent = 0;
	for (let guard = 0; guard < 400 && spent < budget; guard++) {
		let r = rng.next() * total;
		let key = keys[0];
		for (let i = 0; i < keys.length; i++) {
			r -= weights[i];
			if (r <= 0) {
				key = keys[i];
				break;
			}
		}
		const step = STEP[key] ?? ([
			"str",
			"agi",
			"int",
			"sta"
		].includes(key) ? 1 : PCT_STEP);
		const cost = Math.abs(step * STAT_COST$1[key]);
		if (spent + cost > budget) break;
		mods[key] = Math.round(((mods[key] ?? 0) + step) * 1e3) / 1e3;
		spent += cost;
	}
	const teaches = base.teaches && rarity !== "common" && rng.next() < .75 ? [pick(rng, base.teaches)] : [];
	const suffix = pick(rng, SUFFIXES[rarity]);
	return {
		base: base.id,
		name: suffix ? `${base.name} ${suffix}` : base.name,
		slot: base.slot,
		level,
		rarity,
		mods,
		teaches
	};
}
/** Final bosses' own loot: named pieces with fixed flavour (stats still roll). */
var BOSS_LOOT = {
	troll_chieftain: [
		{
			base: "helm",
			name: "Trollhøvdingens Krone",
			teaches: ["stoneskin"]
		},
		{
			base: "pauldrons",
			name: "Skuldrene til en Høvding",
			teaches: ["brute"]
		},
		{
			base: "belt",
			name: "Høvdingens Bukseseler",
			teaches: ["extra_potion"]
		}
	],
	snot_king: [
		{
			base: "robe",
			name: "Snørrkongens Kappe",
			teaches: ["heal"]
		},
		{
			base: "signet",
			name: "Den Klissete Seglringen",
			teaches: ["gold_nose"]
		},
		{
			base: "slippers",
			name: "Kongelige Slimtøfler",
			teaches: ["blink"]
		}
	],
	fire_witch: [
		{
			base: "hat",
			name: "Ildheksas Spisse Hatt",
			teaches: ["meteor"]
		},
		{
			base: "idol",
			name: "Askedukken",
			teaches: ["meteor"]
		},
		{
			base: "cuffs",
			name: "Glødende Mansjetter",
			teaches: ["haste"]
		}
	]
};
/** A boss's own piece: epic, at the given level. */
function rollBossItem(rng, boss, level) {
	const table = BOSS_LOOT[boss];
	if (!table) return null;
	const pickOne = table[Math.floor(rng.next() * table.length)];
	return {
		...rollItem(rng, level, "epic", pickOne.base),
		name: pickOne.name,
		teaches: pickOne.teaches,
		tags: ["boss"]
	};
}
function rollRarity(rng, luck) {
	const r = rng.next() / Math.max(.2, luck);
	if (r < .01) return "legendary";
	if (r < .05) return "epic";
	if (r < .17) return "rare";
	if (r < .45) return "uncommon";
	return "common";
}
function itemMods(items) {
	const out = {};
	for (const it of items) addMods(out, it.mods);
	return out;
}
/** Plausibility for the server: no item stronger than its level and rarity allow. */
function itemProblem(item, heroLevel) {
	if (item.level > heroLevel + 2) return `${item.name} har for høyt nivå.`;
	if (budgetUsed(item.mods) > statBudget(item.level, item.rarity) * 1.05 + .5) return `${item.name} er for sterk.`;
	return null;
}
function newUid(rng) {
	const r = rng ?? createRng((Date.now() ^ Math.random() * 1e9) >>> 0);
	return `i${Math.floor(r.next() * 2 ** 31).toString(36)}${Math.floor(r.next() * 2 ** 31).toString(36)}`;
}
// src/core/hero/weapons.ts
var MATERIALS = {
	snot: {
		id: "snot",
		name: "Snørrklump",
		rarity: "common",
		description: "Seig, grønn og overraskende nyttig."
	},
	bone: {
		id: "bone",
		name: "Skjelettbein",
		rarity: "common",
		description: "Fra en bueskytter som ikke trenger det lenger."
	},
	scrap: {
		id: "scrap",
		name: "Jernskrap",
		rarity: "common",
		description: "Biter av skjold og vakter."
	},
	hair: {
		id: "hair",
		name: "Trollhår",
		rarity: "uncommon",
		description: "Lukter som det ser ut."
	},
	ember: {
		id: "ember",
		name: "Glør",
		rarity: "uncommon",
		description: "Fortsatt varme. Ikke ha dem i lomma."
	},
	powder: {
		id: "powder",
		name: "Krutt",
		rarity: "uncommon",
		description: "Fra biller og tønner. Smell inkludert."
	},
	herb: {
		id: "herb",
		name: "Sjamanurt",
		rarity: "uncommon",
		description: "Lukter av mynte og dårlige beslutninger."
	},
	crystal: {
		id: "crystal",
		name: "Krystallsplint",
		rarity: "rare",
		description: "Glitrer når ingen ser på."
	},
	crown_shard: {
		id: "crown_shard",
		name: "Trollkronesplint",
		rarity: "epic",
		description: "Fra Trollhøvdingens krone. Han savner den."
	},
	slime_core: {
		id: "slime_core",
		name: "Slimkjerne",
		rarity: "epic",
		description: "Hjertet til Snørrkongen. Det banker fortsatt."
	},
	ash_heart: {
		id: "ash_heart",
		name: "Askehjerte",
		rarity: "epic",
		description: "Det Ildheksa hadde der hjertet skulle vært."
	},
	kings_gold: {
		id: "kings_gold",
		name: "Kongegull",
		rarity: "legendary",
		description: "Stjålet fra Kongen. Han vet ikke om det ennå."
	}
};
/** What each monster may leave behind. */
var MONSTER_MATERIAL = {
	snotling: "snot",
	skeleton_archer: "bone",
	shield_guard: "scrap",
	troll: "hair",
	fire_imp: "ember",
	bomb_beetle: "powder",
	shaman: "herb",
	mimic: "crystal",
	troll_chieftain: "crown_shard",
	snot_king: "slime_core",
	fire_witch: "ash_heart"
};
var TIER_RARITY = {
	1: "common",
	2: "uncommon",
	3: "rare",
	4: "epic",
	5: "legendary"
};
/** Weapon level when forged, by tier. */
var TIER_LEVEL = {
	1: 1,
	2: 4,
	3: 8,
	4: 13,
	5: 18
};
/** Smithy level needed per tier. */
var TIER_SMITHY = {
	1: 1,
	2: 1,
	3: 2,
	4: 3,
	5: 4
};
var SMITHY_UPGRADE_COST = [
	600,
	1800,
	4500,
	9e3
];
var n = (node) => ({
	plan: node.tier >= 3,
	...node
});
var NODES = [
	n({
		id: "w_sword",
		classId: "knight",
		name: "Treningssverd og skjold",
		tier: 1,
		from: [],
		materials: {},
		gold: 0,
		teaches: [
			"whirl",
			"shield_bash",
			"lunge"
		],
		stats: {},
		description: "Litt sløvt. Skjoldet har en bulk."
	}),
	n({
		id: "k_iron",
		classId: "knight",
		name: "Jernsverd",
		tier: 2,
		from: ["w_sword"],
		materials: {
			scrap: 6,
			bone: 3
		},
		gold: 150,
		teaches: [
			"whirl",
			"shield_bash",
			"lunge",
			"thick_skin"
		],
		stats: {
			str: 3,
			sta: 2,
			damage: 1
		},
		description: "Et ordentlig sverd. Endelig."
	}),
	n({
		id: "k_flame",
		classId: "knight",
		name: "Flammeegg",
		tier: 3,
		from: ["k_iron"],
		materials: {
			ember: 6,
			scrap: 4
		},
		gold: 600,
		teaches: [
			"whirl",
			"lunge",
			"brute"
		],
		stats: {
			str: 3,
			damage: 2,
			crit: 1
		},
		description: "Varm i hånda, varmere i andre enden."
	}),
	n({
		id: "k_guard",
		classId: "knight",
		name: "Vokterens skjold",
		tier: 3,
		from: ["k_iron"],
		materials: {
			scrap: 10,
			hair: 3
		},
		gold: 600,
		teaches: [
			"shield_bash",
			"stoneskin",
			"thick_skin"
		],
		stats: {
			sta: 4,
			armor: 2,
			maxHp: 1
		},
		description: "Stort nok til å gjemme en liten bror bak."
	}),
	n({
		id: "k_swift",
		classId: "knight",
		name: "Snartsverd",
		tier: 3,
		from: ["k_iron"],
		materials: {
			bone: 8,
			herb: 3
		},
		gold: 600,
		teaches: [
			"lunge",
			"quick_hands",
			"haste"
		],
		stats: {
			str: 2,
			agi: 2,
			attackSpeed: 2
		},
		description: "Lett og kvikt. Slår før du har bestemt deg."
	}),
	n({
		id: "k_dragon",
		classId: "knight",
		name: "Dragetann",
		tier: 4,
		from: ["k_flame", "k_swift"],
		materials: {
			ember: 10,
			crystal: 2,
			ash_heart: 1
		},
		gold: 2e3,
		teaches: [
			"whirl",
			"lunge",
			"lifesteal"
		],
		stats: {
			str: 4,
			damage: 3,
			critDamage: 1
		},
		description: "Smidd av en ekte drage. Sier smeden."
	}),
	n({
		id: "k_bulwark",
		classId: "knight",
		name: "Bastionen",
		tier: 4,
		from: ["k_guard"],
		materials: {
			scrap: 15,
			crystal: 2,
			crown_shard: 1
		},
		gold: 2e3,
		teaches: [
			"shield_bash",
			"stoneskin",
			"heal"
		],
		stats: {
			sta: 5,
			armor: 2,
			maxHp: 2
		},
		description: "Et skjold med eget postnummer."
	}),
	n({
		id: "k_kings",
		classId: "knight",
		name: "Kongens Glemte Sverd",
		tier: 5,
		from: ["k_dragon", "k_bulwark"],
		materials: {
			crystal: 5,
			kings_gold: 1
		},
		gold: 6e3,
		teaches: [
			"whirl",
			"shield_bash",
			"lunge",
			"meteor"
		],
		stats: {
			str: 4,
			sta: 3,
			damage: 3,
			crit: 1
		},
		description: "Kongen la det fra seg et sted. Nå er det ditt."
	}),
	n({
		id: "w_bow",
		classId: "hunter",
		name: "Jaktbue",
		tier: 1,
		from: [],
		materials: {},
		gold: 0,
		teaches: [
			"multishot",
			"piercing_shot",
			"snare_shot"
		],
		stats: {},
		description: "Laget av en gren. Ganske rett gren."
	}),
	n({
		id: "h_long",
		classId: "hunter",
		name: "Langbue",
		tier: 2,
		from: ["w_bow"],
		materials: {
			bone: 6,
			snot: 3
		},
		gold: 150,
		teaches: [
			"multishot",
			"piercing_shot",
			"snare_shot",
			"sharp_edges"
		],
		stats: {
			agi: 3,
			crit: 1,
			damage: 1
		},
		description: "Lengre bue, lengre skudd. Logisk."
	}),
	n({
		id: "h_storm",
		classId: "hunter",
		name: "Stormbue",
		tier: 3,
		from: ["h_long"],
		materials: {
			bone: 8,
			crystal: 1
		},
		gold: 600,
		teaches: [
			"multishot",
			"quick_hands",
			"haste"
		],
		stats: {
			agi: 3,
			attackSpeed: 2,
			speed: 1
		},
		description: "Pilene går så fort at de glemmer å stoppe."
	}),
	n({
		id: "h_venom",
		classId: "hunter",
		name: "Klisterbue",
		tier: 3,
		from: ["h_long"],
		materials: {
			snot: 10,
			herb: 3
		},
		gold: 600,
		teaches: [
			"snare_shot",
			"lifesteal",
			"gold_nose"
		],
		stats: {
			agi: 3,
			lifesteal: 1,
			goldFind: 1
		},
		description: "Strengen er laget av snørr. Ikke spør."
	}),
	n({
		id: "h_eagle",
		classId: "hunter",
		name: "Ørnebue",
		tier: 3,
		from: ["h_long"],
		materials: {
			bone: 6,
			hair: 3
		},
		gold: 600,
		teaches: [
			"piercing_shot",
			"sharp_edges",
			"blink"
		],
		stats: {
			agi: 4,
			crit: 2
		},
		description: "Ser lenger enn du gjør."
	}),
	n({
		id: "h_thunder",
		classId: "hunter",
		name: "Tordenbue",
		tier: 4,
		from: ["h_storm", "h_eagle"],
		materials: {
			crystal: 3,
			powder: 6,
			crown_shard: 1
		},
		gold: 2e3,
		teaches: [
			"multishot",
			"piercing_shot",
			"meteor"
		],
		stats: {
			agi: 4,
			damage: 3,
			crit: 1
		},
		description: "Hvert skudd smeller. Naboene klager."
	}),
	n({
		id: "h_wild",
		classId: "hunter",
		name: "Villmarksbue",
		tier: 4,
		from: ["h_venom"],
		materials: {
			herb: 8,
			crystal: 2,
			slime_core: 1
		},
		gold: 2e3,
		teaches: [
			"snare_shot",
			"heal",
			"extra_potion"
		],
		stats: {
			agi: 3,
			sta: 3,
			lifesteal: 1
		},
		description: "Skogen selv lånte deg den."
	}),
	n({
		id: "h_kings",
		classId: "hunter",
		name: "Kongens Jaktbue",
		tier: 5,
		from: ["h_thunder", "h_wild"],
		materials: {
			crystal: 5,
			kings_gold: 1
		},
		gold: 6e3,
		teaches: [
			"multishot",
			"piercing_shot",
			"snare_shot",
			"blink"
		],
		stats: {
			agi: 5,
			damage: 3,
			crit: 2
		},
		description: "Kongen jaktet en gang. På sofaen."
	}),
	n({
		id: "w_axe",
		classId: "barbarian",
		name: "Vedøks",
		tier: 1,
		from: [],
		materials: {},
		gold: 0,
		teaches: [
			"quake",
			"charge",
			"blood_rage"
		],
		stats: {},
		description: "Har kløyvd mye ved. Og et bord."
	}),
	n({
		id: "b_war",
		classId: "barbarian",
		name: "Stridsøks",
		tier: 2,
		from: ["w_axe"],
		materials: {
			scrap: 5,
			hair: 2
		},
		gold: 150,
		teaches: [
			"quake",
			"charge",
			"blood_rage",
			"brute"
		],
		stats: {
			str: 3,
			sta: 2,
			damage: 1
		},
		description: "Til strid, ikke ved. Men ved går også."
	}),
	n({
		id: "b_skull",
		classId: "barbarian",
		name: "Hodeskalleknuser",
		tier: 3,
		from: ["b_war"],
		materials: {
			bone: 10,
			hair: 3
		},
		gold: 600,
		teaches: [
			"quake",
			"brute",
			"lifesteal"
		],
		stats: {
			str: 4,
			damage: 2
		},
		description: "Navnet sier det meste."
	}),
	n({
		id: "b_boom",
		classId: "barbarian",
		name: "Kruttøksa",
		tier: 3,
		from: ["b_war"],
		materials: {
			powder: 8,
			ember: 2
		},
		gold: 600,
		teaches: [
			"charge",
			"gold_nose",
			"haste"
		],
		stats: {
			str: 3,
			critDamage: 2,
			crit: 1
		},
		description: "Smeller når den treffer. Og av og til ellers."
	}),
	n({
		id: "b_hide",
		classId: "barbarian",
		name: "Bjørneøksa",
		tier: 3,
		from: ["b_war"],
		materials: {
			hair: 8,
			scrap: 4
		},
		gold: 600,
		teaches: [
			"blood_rage",
			"thick_skin",
			"extra_potion"
		],
		stats: {
			sta: 4,
			str: 2,
			maxHp: 1
		},
		description: "Skaftet er pakket i bjørneskinn. Bjørnen var enig."
	}),
	n({
		id: "b_quake",
		classId: "barbarian",
		name: "Fjellkløyver",
		tier: 4,
		from: ["b_skull", "b_hide"],
		materials: {
			crystal: 3,
			hair: 10,
			crown_shard: 1
		},
		gold: 2e3,
		teaches: [
			"quake",
			"charge",
			"stoneskin"
		],
		stats: {
			str: 5,
			damage: 3
		},
		description: "Fjellet gikk i to. Det var et lite fjell."
	}),
	n({
		id: "b_blaze",
		classId: "barbarian",
		name: "Brannøks",
		tier: 4,
		from: ["b_boom"],
		materials: {
			ember: 10,
			powder: 6,
			ash_heart: 1
		},
		gold: 2e3,
		teaches: [
			"blood_rage",
			"meteor",
			"brute"
		],
		stats: {
			str: 4,
			critDamage: 2,
			crit: 1
		},
		description: "Ikke bruk den innendørs."
	}),
	n({
		id: "b_kings",
		classId: "barbarian",
		name: "Kongens Vedøks",
		tier: 5,
		from: ["b_quake", "b_blaze"],
		materials: {
			crystal: 5,
			kings_gold: 1
		},
		gold: 6e3,
		teaches: [
			"quake",
			"charge",
			"blood_rage",
			"lifesteal"
		],
		stats: {
			str: 5,
			sta: 3,
			damage: 3
		},
		description: "Kongen hogget ved én gang. Det står i historiebøkene."
	}),
	n({
		id: "w_staff",
		classId: "mage",
		name: "Bjørkestav",
		tier: 1,
		from: [],
		materials: {},
		gold: 0,
		teaches: [
			"fireball",
			"frost_ring",
			"arcane_fan"
		],
		stats: {},
		description: "En pinne med ambisjoner."
	}),
	n({
		id: "m_oak",
		classId: "mage",
		name: "Eikestav",
		tier: 2,
		from: ["w_staff"],
		materials: {
			herb: 4,
			snot: 4
		},
		gold: 150,
		teaches: [
			"fireball",
			"frost_ring",
			"arcane_fan",
			"kraft_well"
		],
		stats: {
			int: 3,
			kraftMax: 2,
			spellPower: 1
		},
		description: "Tyngre pinne, større ambisjoner."
	}),
	n({
		id: "m_ember",
		classId: "mage",
		name: "Glørstav",
		tier: 3,
		from: ["m_oak"],
		materials: {
			ember: 8,
			herb: 2
		},
		gold: 600,
		teaches: [
			"fireball",
			"meteor",
			"brute"
		],
		stats: {
			int: 3,
			spellPower: 2,
			damage: 1
		},
		description: "Lukter grillkveld."
	}),
	n({
		id: "m_frost",
		classId: "mage",
		name: "Isstav",
		tier: 3,
		from: ["m_oak"],
		materials: {
			crystal: 2,
			snot: 6
		},
		gold: 600,
		teaches: [
			"frost_ring",
			"stoneskin",
			"thick_skin"
		],
		stats: {
			int: 3,
			sta: 2,
			armor: 1
		},
		description: "Kald å holde. Ta på votter."
	}),
	n({
		id: "m_star",
		classId: "mage",
		name: "Stjernestav",
		tier: 3,
		from: ["m_oak"],
		materials: {
			crystal: 2,
			herb: 5
		},
		gold: 600,
		teaches: [
			"arcane_fan",
			"blink",
			"eager_student"
		],
		stats: {
			int: 4,
			cooldown: 1
		},
		description: "Glitrer. Selvfølgelig glitrer den."
	}),
	n({
		id: "m_phoenix",
		classId: "mage",
		name: "Føniksstav",
		tier: 4,
		from: ["m_ember", "m_star"],
		materials: {
			ember: 10,
			crystal: 3,
			ash_heart: 1
		},
		gold: 2e3,
		teaches: [
			"fireball",
			"meteor",
			"heal"
		],
		stats: {
			int: 5,
			spellPower: 3
		},
		description: "Brenner opp og kommer tilbake. Som en dårlig vits."
	}),
	n({
		id: "m_glacier",
		classId: "mage",
		name: "Brestav",
		tier: 4,
		from: ["m_frost"],
		materials: {
			crystal: 4,
			snot: 10,
			slime_core: 1
		},
		gold: 2e3,
		teaches: [
			"frost_ring",
			"blink",
			"stoneskin"
		],
		stats: {
			int: 4,
			sta: 3,
			armor: 1
		},
		description: "Rundt staven er det alltid vinter."
	}),
	n({
		id: "m_kings",
		classId: "mage",
		name: "Kongens Septer",
		tier: 5,
		from: ["m_phoenix", "m_glacier"],
		materials: {
			crystal: 5,
			kings_gold: 1
		},
		gold: 6e3,
		teaches: [
			"fireball",
			"frost_ring",
			"arcane_fan",
			"meteor"
		],
		stats: {
			int: 5,
			spellPower: 3,
			cooldown: 1
		},
		description: "Kongen bruker det til å peke på ting han vil ha."
	})
];
var WEAPON_NODES = Object.fromEntries(NODES.map((x) => [x.id, x]));
var WEAPON_NODE_LIST = NODES;
/** Weapons are stronger than other items: they carry the class. */
var WEAPON_BUDGET_FACTOR = 1.6;
function weaponBudget(level, rarity) {
	return statBudget(level, rarity) * WEAPON_BUDGET_FACTOR;
}
var STAT_STEP = {
	maxHp: 4,
	kraftMax: 5,
	kraftRegen: .5
};
var STAT_COST = {
	str: 1,
	agi: 1,
	int: 1,
	sta: 1,
	maxHp: .25,
	damage: 100,
	attackSpeed: 120,
	speed: 150,
	armor: 150,
	crit: 150,
	critDamage: 60,
	kraftMax: .3,
	kraftRegen: 4,
	cooldown: 150,
	lifesteal: 200,
	goldFind: 60,
	spellPower: 100
};
/** Rolls a weapon item for a tree node. */
function makeWeapon(rng, node, opts = {}) {
	const rarity = opts.rarity ?? TIER_RARITY[node.tier];
	const level = opts.level ?? TIER_LEVEL[node.tier];
	const mods = {};
	const keys = Object.keys(node.stats);
	if (keys.length > 0) {
		const budget = weaponBudget(level, rarity) * (.9 + rng.next() * .1);
		const weights = keys.map((k) => node.stats[k] ?? 0);
		const total = weights.reduce((a, b) => a + b, 0);
		let spent = 0;
		for (let guard = 0; guard < 500 && spent < budget; guard++) {
			let r = rng.next() * total;
			let key = keys[0];
			for (let i = 0; i < keys.length; i++) {
				r -= weights[i];
				if (r <= 0) {
					key = keys[i];
					break;
				}
			}
			const step = STAT_STEP[key] ?? ([
				"str",
				"agi",
				"int",
				"sta"
			].includes(key) ? 1 : .01);
			const cost = step * (STAT_COST[key] ?? 100);
			if (spent + cost > budget) break;
			mods[key] = Math.round(((mods[key] ?? 0) + step) * 1e3) / 1e3;
			spent += cost;
		}
	}
	return {
		uid: newUid(rng),
		base: node.id,
		name: opts.prefix ? `${opts.prefix} ${node.name.toLowerCase()}` : node.name,
		slot: "weapon",
		level,
		rarity,
		mods,
		teaches: [...node.teaches],
		classId: node.classId,
		tags: [`tier${node.tier}`]
	};
}
/** Plausibility for weapons (the server checks this). */
function weaponProblem(item) {
	const node = WEAPON_NODES[item.base];
	if (!node) return `${item.name}: ukjent våpen.`;
	if (item.classId !== node.classId) return `${item.name}: feil klasse.`;
	if (item.teaches.some((t) => !node.teaches.includes(t))) return `${item.name}: lærer noe det ikke skal.`;
	let used = 0;
	for (const k of Object.keys(item.mods)) used += Math.abs((item.mods[k] ?? 0) * (STAT_COST[k] ?? 100));
	if (used > weaponBudget(item.level, item.rarity) * 1.05 + .5) return `${item.name} er for sterkt.`;
	return null;
}
var PREFIXES = {
	common: "Rusten",
	uncommon: "Solid",
	rare: "Sjelden",
	epic: "Strålende",
	legendary: "Legendarisk"
};
/** Materials, weapons and plans from a raid. Deterministic from the seed. */
function rollWeaponDrops(seed, f, level, knownPlans) {
	let s = (seed ^ 625341585) >>> 0;
	const rng = {
		next() {
			s = s + 0x6d2b79f5 >>> 0;
			let t = s;
			t = Math.imul(t ^ t >>> 15, t | 1);
			t ^= t + Math.imul(t ^ t >>> 7, t | 61);
			return ((t ^ t >>> 14) >>> 0) / 4294967296;
		},
		int(min, max) {
			return min + Math.floor(this.next() * (max - min + 1));
		},
		state() {
			return s;
		}
	};
	const materials = {};
	const add = (id, k) => materials[id] = (materials[id] ?? 0) + k;
	for (const [type, count] of Object.entries(f.killedTypes)) {
		const mat = MONSTER_MATERIAL[type];
		if (!mat) continue;
		const boss = type === "troll_chieftain" || type === "snot_king" || type === "fire_witch";
		for (let i = 0; i < count; i++) if (boss) add(mat, rng.next() < .35 ? 1 : 0);
		else if (rng.next() < .55) add(mat, 1);
	}
	if (f.reachedTreasure && rng.next() < .08) add("crystal", 1);
	if (f.bossKilled && rng.next() < .015) add("kings_gold", 1);
	for (const k of Object.keys(materials)) if (materials[k] === 0) delete materials[k];
	const weapons = [];
	const kills = Object.values(f.killedTypes).reduce((a, b) => a + (b ?? 0), 0);
	const classes = [
		"knight",
		"hunter",
		"barbarian",
		"mage"
	];
	if (rng.next() < Math.min(.35, kills * .02)) {
		const cls = classes[Math.floor(rng.next() * 4)];
		const tier2 = NODES.find((x) => x.classId === cls && x.tier === 2);
		const rarity = rng.next() < .2 ? "rare" : rng.next() < .6 ? "uncommon" : "common";
		weapons.push(makeWeapon(rng, tier2, {
			level: Math.max(1, Math.min(20, level)),
			rarity,
			prefix: PREFIXES[rarity]
		}));
	}
	if (f.bossKilled && rng.next() < .06) {
		const cls = classes[Math.floor(rng.next() * 4)];
		const options = NODES.filter((x) => x.classId === cls && x.tier === 3);
		const node = options[Math.floor(rng.next() * options.length)];
		weapons.push(makeWeapon(rng, node, {
			level: Math.max(1, Math.min(20, level)),
			rarity: "epic",
			prefix: PREFIXES.epic
		}));
	}
	const plans = [];
	if (rng.next() < (f.bossKilled ? .03 : .005)) {
		const unknown = NODES.filter((x) => x.plan && x.tier <= 4 && !knownPlans.includes(x.id));
		if (unknown.length > 0) plans.push(unknown[Math.floor(rng.next() * unknown.length)].id);
	}
	return {
		materials,
		weapons,
		plans
	};
}
/** Why a node can't be forged from this weapon now, or null. */
function forgeProblem(node, from, st) {
	if (node.tier === 1) return "Startvåpen kan ikke smies.";
	if (st.smithyLevel < TIER_SMITHY[node.tier]) return `Smia må være nivå ${TIER_SMITHY[node.tier]}.`;
	if (node.plan && !st.plans.includes(node.id)) return "Du har ikke tegningen.";
	if (!from || !node.from.includes(from.base)) return `Trenger ${node.from.map((id) => WEAPON_NODES[id]?.name).join(" eller ")}.`;
	if (st.gold < node.gold) return `Trenger ${node.gold} gull.`;
	for (const [m, k] of Object.entries(node.materials)) if ((st.materials[m] ?? 0) < k) return `Trenger ${k} × ${MATERIALS[m]?.name}.`;
	return null;
}
function smithyUpgradeCost(level) {
	return level >= 5 ? null : SMITHY_UPGRADE_COST[level - 1] ?? null;
}
var MATERIAL_PRICE = {
	common: 25,
	uncommon: 60,
	rare: 250,
	epic: 900,
	legendary: 5e3
};
var PLAN_PRICE = {
	3: 2500,
	4: 6e3,
	5: 15e3
};
function streamRng(seedText) {
	let h = 0x811c9dc5;
	for (let i = 0; i < seedText.length; i++) {
		h ^= seedText.charCodeAt(i);
		h = Math.imul(h, 16777619);
	}
	let s = h >>> 0;
	return {
		next() {
			s = s + 0x6d2b79f5 >>> 0;
			let t = s;
			t = Math.imul(t ^ t >>> 15, t | 1);
			t ^= t + Math.imul(t ^ t >>> 7, t | 61);
			return ((t ^ t >>> 14) >>> 0) / 4294967296;
		},
		int(min, max) {
			return min + Math.floor(this.next() * (max - min + 1));
		},
		state() {
			return s;
		}
	};
}
/** The shopkeeper's stock: rare, extremely expensive weapons, plans, and everyday materials. Same for everyone per day and level. */
function shopStock(day, level) {
	const rng = streamRng(`shop:${day}:${level}`);
	const offers = [];
	const lv = Math.max(1, Math.min(20, level));
	for (let i = 0; i < 2; i++) {
		const tier = rng.next() < .7 ? 3 : 4;
		const options = NODES.filter((x) => x.tier === tier);
		const item = makeWeapon(rng, options[Math.floor(rng.next() * options.length)], { level: Math.max(lv, TIER_LEVEL[tier] - 2) });
		offers.push({
			id: `w${i}`,
			kind: "weapon",
			price: tier === 3 ? 4e3 + lv * 150 : 9e3 + lv * 300,
			item
		});
	}
	const planNodes = NODES.filter((x) => x.plan && x.tier <= 5);
	for (let i = 0; i < 2; i++) {
		const node = planNodes[Math.floor(rng.next() * planNodes.length)];
		if (offers.some((o) => o.plan === node.id)) continue;
		offers.push({
			id: `p${i}`,
			kind: "plan",
			price: PLAN_PRICE[node.tier],
			plan: node.id
		});
	}
	for (const id of [
		"snot",
		"bone",
		"scrap",
		"hair",
		"ember",
		"powder",
		"herb"
	]) {
		if (rng.next() < .5) continue;
		const m = MATERIALS[id];
		offers.push({
			id: `m_${id}`,
			kind: "material",
			price: MATERIAL_PRICE[m.rarity] * 3,
			material: {
				id,
				count: 3
			}
		});
	}
	return offers;
}
/** The wandering merchant's stock in a raid where you met him: cheaper plans, rare materials. */
function merchantStock(seed, level, knownPlans) {
	const rng = streamRng(`merchant:${seed}`);
	const offers = [];
	const planNodes = NODES.filter((x) => x.plan && x.tier <= 4 && !knownPlans.includes(x.id));
	if (planNodes.length > 0) {
		const node = planNodes[Math.floor(rng.next() * planNodes.length)];
		offers.push({
			id: "plan",
			kind: "plan",
			price: Math.round(PLAN_PRICE[node.tier] * .45),
			plan: node.id
		});
	}
	const rare = [
		"crystal",
		"crystal",
		"crown_shard",
		"slime_core",
		"ash_heart"
	];
	const pick = rare[Math.floor(rng.next() * rare.length)];
	offers.push({
		id: "mat",
		kind: "material",
		price: MATERIAL_PRICE[MATERIALS[pick].rarity],
		material: {
			id: pick,
			count: 1
		}
	});
	if (rng.next() < .4) {
		const item = makeWeapon(rng, NODES.filter((x) => x.tier === 3)[Math.floor(rng.next() * 12)], {
			level: Math.max(1, Math.min(20, level)),
			rarity: "rare",
			prefix: "Brukt"
		});
		offers.push({
			id: "weapon",
			kind: "weapon",
			price: 1500 + level * 80,
			item
		});
	}
	return offers;
}
/** What the shopkeeper pays for an item. */
function sellValue(item) {
	const r = {
		common: 1,
		uncommon: 2,
		rare: 5,
		epic: 12,
		legendary: 30
	}[item.rarity];
	return Math.round((5 + item.level * 3) * r * (item.slot === "weapon" ? 1.5 : 1));
}
/** Crafted items get their uid from the player and a counter, so the server can make the same. */
function forgeRng(playerKey, counter) {
	return streamRng(`forge:${playerKey}:${counter}`);
}
var t$1 = (id, name, tier, maxRank, description, mods, abilityMods) => ({
	id,
	name,
	tier,
	maxRank,
	description,
	...mods ? { mods } : {},
	...abilityMods ? { abilityMods } : {}
});
var TALENT_TREES = {
	knight: [
		{
			id: "knight_guard",
			name: "Vern",
			talents: [
				t$1("k_plate", "Ekstra plater", 1, 3, "+12 liv per poeng.", { maxHp: 12 }),
				t$1("k_shield", "Skjoldvant", 2, 3, "3 % mindre skade per poeng.", { armor: .03 }),
				t$1("k_bandage", "Plaster på såret", 3, 2, "Drikkene gir 8 % mer liv per poeng.", { potionHeal: .08 }),
				t$1("k_bash", "Tyngre smell", 4, 3, "Skjoldsmell gjør 25 % mer skade per poeng.", void 0, { shield_bash: {
					damage: .25,
					cooldown: .08
				} }),
				t$1("k_wall", "Den levende muren", 5, 1, "+40 liv og 8 % mindre skade. Mamma er stolt.", {
					maxHp: 40,
					armor: .08
				})
			]
		},
		{
			id: "knight_blade",
			name: "Sverd",
			talents: [
				t$1("k_edge", "Slipt egg", 1, 3, "4 % mer skade per poeng.", { damage: .04 }),
				t$1("k_whirl", "Svimmel virvel", 2, 3, "Virvel gjør 15 % mer skade per poeng.", void 0, { whirl: { damage: .15 } }),
				t$1("k_quick", "Raske håndledd", 3, 2, "6 % raskere angrep per poeng.", { attackSpeed: .06 }),
				t$1("k_lunge", "Langt utfall", 4, 3, "Utfall gjør 20 % mer skade og kommer 10 % oftere per poeng.", void 0, { lunge: {
					damage: .2,
					cooldown: .1
				} }),
				t$1("k_master", "Sverdmester", 5, 1, "+8 % kritisk sjanse og +25 % kritisk skade.", {
					crit: .08,
					critDamage: .25
				})
			]
		},
		{
			id: "knight_honor",
			name: "Ære",
			talents: [
				t$1("k_oath", "Ed og plikt", 1, 3, "+1 Kraft per sekund per poeng.", { kraftRegen: 1 }),
				t$1("k_pride", "Rak rygg", 2, 3, "+3 % fart per poeng.", { speed: .03 }),
				t$1("k_tithe", "Tiende", 3, 2, "8 % mer gull per poeng. Kongen tar sin del, men ikke denne.", { goldFind: .08 }),
				t$1("k_vigor", "Ridderlig helse", 4, 3, "2 % livstyveri per poeng.", { lifesteal: .02 }),
				t$1("k_legend", "Levende legende", 5, 1, "10 % kortere ventetid på evner og +10 % erfaring.", {
					cooldown: .1,
					xpBonus: .1
				})
			]
		}
	],
	hunter: [
		{
			id: "hunter_marks",
			name: "Skarpskytter",
			talents: [
				t$1("h_aim", "Stødig hånd", 1, 3, "3 % kritisk sjanse per poeng.", { crit: .03 }),
				t$1("h_draw", "Hard strenge", 2, 3, "4 % mer skade per poeng.", { damage: .04 }),
				t$1("h_pierce", "Gjennom alt", 3, 2, "Gjennomboring gjør 25 % mer skade per poeng.", void 0, { piercing_shot: { damage: .25 } }),
				t$1("h_deadly", "Dødelig presisjon", 4, 3, "+15 % kritisk skade per poeng.", { critDamage: .15 }),
				t$1("h_eagle", "Ørneøye", 5, 1, "+10 % skade og 10 % raskere angrep.", {
					damage: .1,
					attackSpeed: .1
				})
			]
		},
		{
			id: "hunter_wild",
			name: "Villmark",
			talents: [
				t$1("h_feet", "Mosesko", 1, 3, "+3 % fart per poeng.", { speed: .03 }),
				t$1("h_hide", "Skinnjakke", 2, 3, "+10 liv per poeng.", { maxHp: 10 }),
				t$1("h_volley", "Pilregn", 3, 2, "Flerskudd gjør 20 % mer skade og kommer 10 % oftere per poeng.", void 0, { multishot: {
					damage: .2,
					cooldown: .1
				} }),
				t$1("h_dodge", "Unnamanøver", 4, 3, "−0,5 s dash-ventetid per poeng.", { dashCooldown: -.5 }),
				t$1("h_ranger", "Skogens venn", 5, 1, "+5 % livstyveri og +2 Kraft per sekund. Fuglene synger for deg.", {
					lifesteal: .05,
					kraftRegen: 2
				})
			]
		},
		{
			id: "hunter_traps",
			name: "Fallemaker",
			talents: [
				t$1("h_glue", "Ekstra lim", 1, 3, "Snarepil kommer 10 % oftere per poeng.", void 0, { snare_shot: { cooldown: .1 } }),
				t$1("h_quick", "Lett på avtrekkeren", 2, 3, "5 % raskere angrep per poeng.", { attackSpeed: .05 }),
				t$1("h_loot", "Lommedyp", 3, 2, "10 % mer gull per poeng.", { goldFind: .1 }),
				t$1("h_snare", "Klissete situasjon", 4, 3, "Snarepil gjør 40 % mer skade per poeng.", void 0, { snare_shot: { damage: .4 } }),
				t$1("h_hunter", "Mesterjeger", 5, 1, "15 % kortere ventetid på evner.", { cooldown: .15 })
			]
		}
	],
	barbarian: [
		{
			id: "barb_rage",
			name: "Raseri",
			talents: [
				t$1("b_angry", "Sur fra fødselen", 1, 3, "5 % mer skade per poeng.", { damage: .05 }),
				t$1("b_frenzy", "Vill i blikket", 2, 3, "5 % raskere angrep per poeng.", { attackSpeed: .05 }),
				t$1("b_rage", "Lengre blodrus", 3, 2, "Blodrus kommer 15 % oftere per poeng.", void 0, { blood_rage: { cooldown: .15 } }),
				t$1("b_thirst", "Blodtørst", 4, 3, "2 % livstyveri per poeng.", { lifesteal: .02 }),
				t$1("b_berserk", "Bersærk", 5, 1, "+12 % skade og +10 % kritisk sjanse. Ikke snakk til ham før frokost.", {
					damage: .12,
					crit: .1
				})
			]
		},
		{
			id: "barb_heavy",
			name: "Tungvekt",
			talents: [
				t$1("b_belly", "Solid mage", 1, 3, "+15 liv per poeng.", { maxHp: 15 }),
				t$1("b_quake", "Større jordskjelv", 2, 3, "Jordskjelv gjør 20 % mer skade per poeng.", void 0, { quake: { damage: .2 } }),
				t$1("b_hide", "Tykk skalle", 3, 2, "4 % mindre skade per poeng.", { armor: .04 }),
				t$1("b_charge", "Ustoppelig", 4, 3, "Stormløp gjør 25 % mer skade per poeng.", void 0, { charge: {
					damage: .25,
					cooldown: .05
				} }),
				t$1("b_mountain", "Fjellet", 5, 1, "+50 liv og 6 % mindre skade.", {
					maxHp: 50,
					armor: .06
				})
			]
		},
		{
			id: "barb_reckless",
			name: "Uvøren",
			talents: [
				t$1("b_run", "Kort lunte", 1, 3, "+3 % fart per poeng.", { speed: .03 }),
				t$1("b_crit", "Treffer der det gjør vondt", 2, 3, "3 % kritisk sjanse per poeng.", { crit: .03 }),
				t$1("b_loot", "Plyndrer", 3, 2, "10 % mer gull per poeng.", { goldFind: .1 }),
				t$1("b_smash", "Knus alt", 4, 3, "+15 % kritisk skade per poeng.", { critDamage: .15 }),
				t$1("b_chaos", "Rent kaos", 5, 1, "15 % kortere ventetid på evner og +3 Kraft per sekund.", {
					cooldown: .15,
					kraftRegen: 3
				})
			]
		}
	],
	mage: [
		{
			id: "mage_fire",
			name: "Ild",
			talents: [
				t$1("m_spark", "Gnist", 1, 3, "4 % mer skade per poeng.", { damage: .04 }),
				t$1("m_fireball", "Større kule", 2, 3, "Ildkule gjør 20 % mer skade per poeng.", void 0, { fireball: { damage: .2 } }),
				t$1("m_burn", "Brannfarlig", 3, 2, "4 % kritisk sjanse per poeng.", { crit: .04 }),
				t$1("m_meteor", "Stjerneskudd", 4, 3, "Meteor gjør 20 % mer skade og kommer 10 % oftere per poeng.", void 0, { meteor: {
					damage: .2,
					cooldown: .1
				} }),
				t$1("m_inferno", "Inferno", 5, 1, "+15 % trolldomskraft og +25 % kritisk skade. Røykvarsleren gir opp.", {
					spellPower: .15,
					critDamage: .25
				})
			]
		},
		{
			id: "mage_frost",
			name: "Frost",
			talents: [
				t$1("m_chill", "Kjølig hode", 1, 3, "+10 liv per poeng.", { maxHp: 10 }),
				t$1("m_ice", "Isrustning", 2, 3, "3 % mindre skade per poeng.", { armor: .03 }),
				t$1("m_ring", "Bredere frost", 3, 2, "Frostring gjør 40 % mer skade og kommer 10 % oftere per poeng.", void 0, { frost_ring: {
					damage: .4,
					cooldown: .1
				} }),
				t$1("m_slide", "Skøyteløper", 4, 3, "+3 % fart per poeng.", { speed: .03 }),
				t$1("m_glacier", "Isbre", 5, 1, "+40 liv og 8 % mindre skade.", {
					maxHp: 40,
					armor: .08
				})
			]
		},
		{
			id: "mage_arcane",
			name: "Arkan",
			talents: [
				t$1("m_focus", "Fokus", 1, 3, "+20 Kraft per poeng.", { kraftMax: 20 }),
				t$1("m_flow", "Kraftflyt", 2, 3, "+1,5 Kraft per sekund per poeng.", { kraftRegen: 1.5 }),
				t$1("m_stars", "Flere stjerner", 3, 2, "Stjerneskudd gjør 25 % mer skade per poeng.", void 0, { arcane_fan: { damage: .25 } }),
				t$1("m_haste", "Tidsbøyer", 4, 3, "5 % kortere ventetid på evner per poeng.", { cooldown: .05 }),
				t$1("m_sage", "Vismann", 5, 1, "+10 % trolldomskraft, +15 % erfaring og +20 % læring.", {
					spellPower: .1,
					xpBonus: .15,
					apBonus: .2
				})
			]
		}
	]
};
function talentById(classId, id) {
	for (const tree of TALENT_TREES[classId]) {
		const talent = tree.talents.find((x) => x.id === id);
		if (talent) return {
			tree,
			talent
		};
	}
	return null;
}
function pointsAvailable(level) {
	return Math.max(0, Math.min(20, level) - 1);
}
function pointsSpent(points) {
	return Object.values(points).reduce((a, b) => a + b, 0);
}
/** Problems with a whole allocation (the server checks this). */
function talentProblems(classId, level, points) {
	const out = [];
	if (pointsSpent(points) > pointsAvailable(level)) out.push("For mange talentpoeng.");
	for (const [id, n] of Object.entries(points)) {
		const hit = talentById(classId, id);
		if (!hit) {
			out.push(`Ukjent talent ${id}.`);
			continue;
		}
		if (n < 0 || n > hit.talent.maxRank || !Number.isInteger(n)) out.push(`Ugyldig rang på ${hit.talent.name}.`);
		if (n > 0) {
			if (hit.tree.talents.filter((x) => x.tier < hit.talent.tier).reduce((s, x) => s + (points[x.id] ?? 0), 0) < (hit.talent.tier - 1) * 3) out.push(`${hit.talent.name} mangler poeng under seg.`);
		}
	}
	return out;
}
function talentMods(classId, points) {
	const mods = {};
	const abilityMods = {};
	for (const tree of TALENT_TREES[classId]) for (const talent of tree.talents) {
		const n = points[talent.id] ?? 0;
		if (n <= 0) continue;
		if (talent.mods) addMods(mods, talent.mods, n);
		for (const [aid, m] of Object.entries(talent.abilityMods ?? {})) {
			const cur = abilityMods[aid] ??= {};
			cur.damage = (cur.damage ?? 0) + (m.damage ?? 0) * n;
			cur.cooldown = (cur.cooldown ?? 0) + (m.cooldown ?? 0) * n;
		}
	}
	return {
		mods,
		abilityMods
	};
}
ABILITY_SLOTS.attack + ABILITY_SLOTS.spell;
var DUAL_SPEC_COST = 1e3;
/** Total XP needed to reach a level. */
function xpForLevel(level) {
	return Math.round(120 * Math.pow(Math.max(0, level - 1), 1.7));
}
function levelForXp(xp) {
	let level = 1;
	while (level < 20 && xp >= xpForLevel(level + 1)) level++;
	return level;
}
function heroLevel(h) {
	return levelForXp(h.xp);
}
function itemByUid(h, uid) {
	return uid ? h.items.find((i) => i.uid === uid) : void 0;
}
function specClass(h, spec) {
	return itemByUid(h, spec.equipment.weapon)?.classId ?? "knight";
}
function equippedItems(h, spec) {
	return EQUIP_SLOTS.map((s) => itemByUid(h, spec.equipment[s])).filter((i) => !!i);
}
/** Learned for good, or taught by something you wear. */
function availableAbilities(h, spec) {
	const out = new Set(h.learned);
	for (const it of equippedItems(h, spec)) for (const a of it.teaches) out.add(a);
	return out;
}
function scaleEffect(e, mult) {
	return "damage" in e ? {
		...e,
		damage: Math.round(e.damage * mult * 100) / 100
	} : e;
}
function buildLoadout(h, specIndex = h.activeSpec) {
	const spec = h.specs[specIndex] ?? h.specs[0];
	const classId = specClass(h, spec);
	const level = heroLevel(h);
	const available = availableAbilities(h, spec);
	const talents = talentMods(classId, h.talents[classId] ?? {});
	const mods = {};
	addMods(mods, levelMods(classId, level));
	addMods(mods, talents.mods);
	addMods(mods, itemMods(equippedItems(h, spec)));
	const passives = [];
	for (const kind of ["skill", "trait"]) for (const id of spec.abilities[kind].slice(0, ABILITY_SLOTS[kind])) {
		const a = ABILITIES[id];
		if (!a || isActive(a) || !available.has(id)) continue;
		addMods(mods, a.mods);
		passives.push(id);
	}
	const stats = resolveStats(classId, mods);
	const actives = [];
	for (const kind of ["attack", "spell"]) for (const id of spec.abilities[kind].slice(0, ABILITY_SLOTS[kind])) {
		const a = ABILITIES[id];
		if (!a || !isActive(a) || !available.has(id) || !usableBy(a, classId)) continue;
		const am = talents.abilityMods[id] ?? {};
		const mult = (1 + (am.damage ?? 0)) * (a.kind === "spell" ? stats.spellPower : 1);
		actives.push({
			id: a.id,
			name: a.name,
			kind: a.kind,
			cost: a.cost,
			cooldown: Math.max(.5, a.cooldown * stats.cooldownMult * (1 - Math.min(.5, am.cooldown ?? 0))),
			effect: scaleEffect(a.effect, mult)
		});
	}
	return {
		classId,
		stats,
		actives,
		passives
	};
}
/** The class's plain loadout (no hero data): what raids used before heroes. */
function defaultLoadout(classId) {
	const a = ABILITIES[CLASSES[classId].defaultAbility];
	return {
		classId,
		stats: resolveStats(classId, {}),
		actives: [{
			id: a.id,
			name: a.name,
			kind: a.kind,
			cost: a.cost,
			cooldown: a.cooldown,
			effect: a.effect
		}],
		passives: []
	};
}
/** Loadouts for a raid: the active spec, plus the other one with dual spec. */
function raidLoadouts(h) {
	const main = buildLoadout(h, h.activeSpec);
	if (!h.dualSpec || h.specs.length < 2) return [main];
	return [main, buildLoadout(h, h.activeSpec === 0 ? 1 : 0)];
}
/** What the server checks before trusting a hero. */
function heroProblems(h, level) {
	const out = [];
	if (h.version !== 1 || !Array.isArray(h.items) || !Array.isArray(h.specs) || h.specs.length < 1 || h.specs.length > 2) return ["Ugyldig helt."];
	if (h.dualSpec === false && h.activeSpec !== 0) out.push("Ugyldig spesialisering.");
	for (const it of h.items) {
		if (it.base.startsWith("w_") && it.uid.startsWith("w-")) continue;
		if (it.slot === "weapon") {
			const wp = weaponProblem(it);
			if (wp) out.push(wp);
			if (it.level > level + 2) out.push(`${it.name} har for høyt nivå.`);
			continue;
		}
		const p = itemProblem(it, level);
		if (p) out.push(p);
	}
	for (const [ci, pts] of Object.entries(h.talents)) out.push(...talentProblems(ci, level, pts ?? {}));
	for (const spec of h.specs) {
		for (const slot of EQUIP_SLOTS) {
			const uid = spec.equipment[slot];
			if (!uid) continue;
			const it = itemByUid(h, uid);
			if (!it) out.push("Utstyr som ikke finnes.");
			else if (itemSlotOf(slot) !== it.slot) out.push(`${it.name} passer ikke i den plassen.`);
		}
		if (spec.equipment.ring1 && spec.equipment.ring1 === spec.equipment.ring2 || spec.equipment.trinket1 && spec.equipment.trinket1 === spec.equipment.trinket2) out.push("Samme ting brukt to ganger.");
		for (const kind of Object.keys(ABILITY_SLOTS)) if ((spec.abilities[kind]?.length ?? 0) > ABILITY_SLOTS[kind]) out.push("For mange evner.");
	}
	if (h.learned.some((id) => !ABILITIES[id])) out.push("Ukjent evne.");
	return out;
}
var BOSSES = [
	"troll_chieftain",
	"snot_king",
	"fire_witch"
];
function raidXp(f, xpBonus, practice) {
	const base = f.killedBp * 4 + f.stars * 25 + (f.bossKilled ? 40 : 0) + f.chestsOpened * 10;
	return Math.round(base * xpBonus * (practice ? .25 : 1));
}
/** Loot: deterministic from the raid seed, so the server rolls the same items. */
function rollDrops(seed, f, level) {
	const rng = createRng((seed ^ 0x5bd1e995) >>> 0);
	let count = f.chestsOpened + (f.bossKilled ? 1 : 0);
	if (rng.next() < (f.reachedTreasure ? .3 : .15)) count++;
	count = Math.min(4, count);
	const luck = 1 + f.stars * .15 + (f.bossKilled ? .3 : 0);
	const items = [];
	const boss = f.bossKilled ? BOSSES.find((b) => (f.killedTypes?.[b] ?? 0) > 0) : void 0;
	if (boss && rng.next() < .25) {
		const unique = rollBossItem(rng, boss, Math.max(1, Math.min(20, level + 1)));
		if (unique) {
			items.push({
				...unique,
				uid: newUid(rng)
			});
			count--;
		}
	}
	for (let i = 0; i < count; i++) {
		const itemLevel = Math.max(1, Math.min(20, level + (rng.next() < .3 ? 1 : 0)));
		items.push({
			...rollItem(rng, itemLevel, rollRarity(rng, luck)),
			uid: newUid(rng)
		});
	}
	return items;
}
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
// src/core/sim/abilityLogic.ts
/** Seconds without taking damage or a monster on you before a swap is allowed. */
var SWAP = {
	castSeconds: 3,
	calmSeconds: 3,
	threatRange: 7
};
function stepHeroResources(sim, events) {
	const h = sim.hero;
	const st = sim.loadout.stats;
	for (let i = 0; i < h.abilityCooldowns.length; i++) if ((h.abilityCooldowns[i] ?? 0) > 0) h.abilityCooldowns[i]--;
	if (h.kraft < st.kraftMax) h.kraft = Math.min(st.kraftMax, h.kraft + st.kraftRegen * TICK_SECONDS);
	if (h.buffs.length > 0) {
		for (const b of h.buffs) b.ticks--;
		h.buffs = h.buffs.filter((b) => b.ticks > 0);
	}
	if (h.swapTicks > 0 && --h.swapTicks === 0) finishSwap(sim, events);
}
function forEachMonsterIn(sim, x, y, radius, fn) {
	for (const m of sim.monsters) {
		if (m.mode === "dead") continue;
		const r = radius + MONSTERS[m.type].radius;
		if ((m.x - x) ** 2 + (m.y - y) ** 2 <= r * r) fn(m);
	}
}
function hitTrapsIn(sim, x, y, radius, damage, events) {
	for (const t of sim.traps) {
		if (t.mode === "gone") continue;
		if ((t.tx + .5 - x) ** 2 + (t.ty + .5 - y) ** 2 <= (radius + .45) ** 2) sim.damageTrap(t, damage, events);
	}
}
/** Area damage centred on (x, y). */
function areaHit(sim, x, y, radius, base, spell, events, extra) {
	forEachMonsterIn(sim, x, y, radius, (m) => {
		const p = sim.heroPower(base, spell);
		sim.heroDamageMonster(m, p.amount, x, y, events, p.crit, true);
		if (m.mode !== "dead" && extra) extra(m);
	});
	hitTrapsIn(sim, x, y, radius, base, events);
}
/** Uses the ability in a slot if it's ready and paid for. */
function useAbility(sim, slot, events) {
	const h = sim.hero;
	const a = sim.loadout.actives[slot];
	if (!a || (h.abilityCooldowns[slot] ?? 0) > 0 || h.dashTicks > 0 || h.charge || h.swapTicks > 0) return;
	if (h.kraft < a.cost) {
		events.push({ type: "noKraft" });
		return;
	}
	h.kraft -= a.cost;
	h.abilityCooldowns[slot] = ticks(a.cooldown);
	events.push({ type: "skill" });
	events.push({
		type: "ability",
		id: a.id,
		slot
	});
	const spell = a.kind === "spell";
	const e = a.effect;
	switch (e.kind) {
		case "whirl":
			h.whirl = {
				total: ticks(e.duration),
				hits: e.hits,
				damage: e.damage,
				radius: e.radius,
				moveFactor: e.moveFactor
			};
			h.whirlTicks = ticks(e.duration);
			h.whirlHitsDone = 0;
			break;
		case "fan": {
			const fan = e.fan === 5 ? FAN_60 : FAN_30;
			for (const [c, s] of fan) {
				const dx = h.fx * c - h.fy * s;
				const dy = h.fx * s + h.fy * c;
				const p = sim.heroPower(e.damage, spell);
				sim.spawnProjectile({
					kind: e.projectile,
					fromHero: true,
					x: h.x + dx * .4,
					y: h.y + dy * .4,
					vx: dx * e.speed,
					vy: dy * e.speed,
					damage: p.amount,
					ticksLeft: ticks(e.range / e.speed),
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
			break;
		}
		case "pierce":
		case "rootShot":
		case "bolt": {
			const p = sim.heroPower(e.damage, spell);
			sim.spawnProjectile({
				kind: e.kind === "bolt" ? "bolt" : "arrow",
				fromHero: true,
				x: h.x + h.fx * .4,
				y: h.y + h.fy * .4,
				vx: h.fx * e.speed,
				vy: h.fy * e.speed,
				damage: p.amount,
				ticksLeft: ticks(e.range / e.speed),
				tx: 0,
				ty: 0,
				blastRadius: e.kind === "bolt" ? e.blast : 0,
				...e.kind === "pierce" ? { pierce: [] } : {},
				...e.kind === "rootShot" ? { rootTicks: ticks(e.rootSeconds) } : {}
			});
			h.swingTicks = ticks(.2);
			events.push({
				type: "shot",
				from: "hero",
				id: -1
			});
			break;
		}
		case "nova":
			events.push({
				type: "nova",
				x: h.x,
				y: h.y,
				radius: e.radius,
				frost: e.slowSeconds > 0 && e.knockback === 0
			});
			areaHit(sim, h.x, h.y, e.radius, e.damage, spell, events, (m) => {
				if (e.slowSeconds > 0) m.slowTicks = Math.max(m.slowTicks, ticks(m.boss ? e.slowSeconds / 2 : e.slowSeconds));
				if (e.rootSeconds > 0 && !m.boss) m.rootTicks = Math.max(m.rootTicks, ticks(e.rootSeconds));
				if (e.knockback > 0 && !m.boss && m.mode !== "dormant" && MONSTERS[m.type].behaviour.kind !== "guard") {
					const dx = m.x - h.x;
					const dy = m.y - h.y;
					const d = Math.sqrt(dx * dx + dy * dy);
					if (d > 1e-4) sim.moveMonster(m, dx / d * e.knockback, dy / d * e.knockback);
				}
			});
			h.swingTicks = ticks(.3);
			break;
		case "charge": {
			const n = Math.max(1, ticks(e.seconds));
			h.charge = {
				ticks: n,
				stepX: h.fx * e.distance / n,
				stepY: h.fy * e.distance / n,
				damage: e.damage,
				radius: e.radius
			};
			h.invulnerableTicks = Math.max(h.invulnerableTicks, n);
			h.whirlTicks = 0;
			h.whirl = null;
			break;
		}
		case "blink": {
			const fromX = h.x;
			const fromY = h.y;
			const n = Math.ceil(e.distance / .25);
			for (let i = 0; i < n; i++) {
				const nx = h.x + h.fx * e.distance / n;
				const ny = h.y + h.fy * e.distance / n;
				if (circleHitsWall(sim.grid, nx, ny, .35)) break;
				h.x = nx;
				h.y = ny;
			}
			h.invulnerableTicks = Math.max(h.invulnerableTicks, ticks(.2));
			events.push({
				type: "heroBlink",
				fromX,
				fromY
			});
			break;
		}
		case "meteor": {
			let tx = h.x;
			let ty = h.y;
			const n = Math.ceil(e.range / .25);
			for (let i = 0; i < n; i++) {
				const nx = tx + h.fx * e.range / n;
				const ny = ty + h.fy * e.range / n;
				if (circleHitsWall(sim.grid, nx, ny, .1)) break;
				tx = nx;
				ty = ny;
			}
			const p = sim.heroPower(e.damage, spell);
			const total = ticks(e.delay);
			sim.strikes.push({
				x: tx,
				y: ty,
				radius: e.radius,
				damage: p.amount,
				ticks: total,
				total
			});
			events.push({
				type: "strikeIncoming",
				x: tx,
				y: ty,
				radius: e.radius,
				delay: e.delay
			});
			break;
		}
		case "heal": {
			const amount = Math.min(h.maxHp - h.hp, Math.round(h.maxHp * e.fraction));
			h.hp += amount;
			events.push({
				type: "heroHeal",
				amount
			});
			break;
		}
		case "buff":
			h.buffs = h.buffs.filter((b) => b.id !== a.id);
			h.buffs.push({
				id: a.id,
				ticks: ticks(e.seconds),
				mods: e.mods
			});
	}
}
/** Whirl hits and charges, every tick. */
function stepAbilityMotion(sim, events) {
	const h = sim.hero;
	if (h.charge) {
		const c = h.charge;
		moveBody(sim.grid, h, c.stepX, c.stepY, HERO_RADIUS);
		if (--c.ticks <= 0) {
			h.charge = null;
			events.push({
				type: "slam",
				x: h.x,
				y: h.y,
				radius: c.radius
			});
			areaHit(sim, h.x, h.y, c.radius, c.damage, false, events);
			h.swingTicks = ticks(.2);
		}
	}
	if (h.whirlTicks > 0 && h.whirl) {
		const w = h.whirl;
		h.whirlTicks--;
		const elapsed = w.total - h.whirlTicks;
		const due = Math.min(w.hits, Math.floor(elapsed * w.hits / w.total));
		while (h.whirlHitsDone < due) {
			h.whirlHitsDone++;
			for (const m of sim.monsters) {
				if (m.mode === "dead") continue;
				const r = w.radius + MONSTERS[m.type].radius;
				if ((m.x - h.x) ** 2 + (m.y - h.y) ** 2 <= r * r) {
					const p = sim.heroPower(w.damage, false);
					sim.heroDamageMonster(m, p.amount, h.x, h.y, events, p.crit);
				}
			}
			hitTrapsIn(sim, h.x, h.y, w.radius, w.damage, events);
		}
		if (h.whirlTicks === 0) h.whirl = null;
	}
}
/** Meteors falling. */
function stepStrikes(sim, events) {
	if (sim.strikes.length === 0) return;
	const keep = [];
	for (const s of sim.strikes) {
		if (--s.ticks > 0) {
			keep.push(s);
			continue;
		}
		events.push({
			type: "explosion",
			x: s.x,
			y: s.y,
			radius: s.radius
		});
		forEachMonsterIn(sim, s.x, s.y, s.radius, (m) => sim.heroDamageMonster(m, s.damage, s.x, s.y, events, false, true));
		hitTrapsIn(sim, s.x, s.y, s.radius, s.damage, events);
	}
	sim.strikes = keep;
}
/** Why the hero can't swap right now, or null. */
function swapBlocked(sim) {
	const h = sim.hero;
	if (h.loadouts.length < 2) return "Ingen ekstra spesialisering.";
	if (h.dead || h.swapTicks > 0) return "Ikke nå.";
	if (sim.tick - h.lastHurtTick < ticks(SWAP.calmSeconds)) return "Du er i kamp.";
	for (const m of sim.monsters) {
		if (m.mode === "dead" || m.mode === "dormant" || !m.aware) continue;
		if ((m.x - h.x) ** 2 + (m.y - h.y) ** 2 <= SWAP.threatRange * SWAP.threatRange) return "Du er i kamp.";
	}
	return null;
}
function startSwap(sim, events) {
	if (swapBlocked(sim)) return;
	const h = sim.hero;
	h.swapTicks = ticks(SWAP.castSeconds);
	h.whirlTicks = 0;
	h.whirl = null;
	events.push({ type: "swapStarted" });
}
function finishSwap(sim, events) {
	const h = sim.hero;
	const frac = h.maxHp > 0 ? h.hp / h.maxHp : 1;
	h.spec = h.spec === 0 ? 1 : 0;
	sim.markSpecUsed(h.spec);
	const lo = sim.loadout;
	h.classId = lo.classId;
	h.maxHp = lo.stats.maxHp;
	h.hp = Math.max(1, Math.round(h.maxHp * frac));
	h.kraft = Math.min(h.kraft, lo.stats.kraftMax);
	h.abilityCooldowns = lo.actives.map(() => 0);
	h.attackCooldown = 0;
	h.buffs = [];
	events.push({
		type: "swapped",
		classId: lo.classId
	});
}
// src/core/sim/heroLogic.ts
function stepHero(sim, input, events) {
	const h = sim.hero;
	const cls = CLASSES[h.classId];
	const stats = sim.loadout.stats;
	if (h.attackCooldown > 0) h.attackCooldown--;
	if (h.swingTicks > 0) h.swingTicks--;
	stepHeroResources(sim, events);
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
		const amount = Math.min(h.maxHp - h.hp, Math.round(h.maxHp * stats.potionHeal));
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
	if (input.swap && h.swapTicks === 0) startSwap(sim, events);
	const swapping = h.swapTicks > 0;
	if (input.dash && !swapping && !h.charge && h.dashCooldown === 0 && h.dashTicks === 0 && h.rootTicks === 0) {
		const dx = mlen > .1 ? mx : h.fx;
		const dy = mlen > .1 ? my : h.fy;
		const dlen = Math.sqrt(dx * dx + dy * dy);
		h.dashX = dx / dlen;
		h.dashY = dy / dlen;
		h.dashTicks = ticks(DASH.duration);
		h.dashCooldown = ticks(stats.dashCooldown);
		h.invulnerableTicks = Math.max(h.invulnerableTicks, ticks(DASH.duration));
		h.whirlTicks = 0;
		h.whirl = null;
		events.push({ type: "dash" });
	}
	if (h.dashTicks > 0) {
		h.dashTicks--;
		const step = DASH.distance / ticks(DASH.duration);
		moveBody(sim.grid, h, h.dashX * step, h.dashY * step, HERO_RADIUS);
	} else if (h.rootTicks === 0 && !swapping && !h.charge) {
		let speed = sim.heroSpeed();
		if (h.slowTicks > 0) speed *= .5;
		if (h.whirlTicks > 0 && h.whirl) speed *= h.whirl.moveFactor;
		const step = speed * TICK_SECONDS;
		moveBody(sim.grid, h, mx * step, my * step, HERO_RADIUS);
	}
	const slot = input.ability > 0 ? input.ability - 1 : input.skill ? 0 : -1;
	if (slot >= 0 && !swapping) useAbility(sim, slot, events);
	stepAbilityMotion(sim, events);
	if (input.attack && !swapping && !h.charge && h.attackCooldown === 0 && h.dashTicks === 0 && h.whirlTicks === 0) {
		const atk = cls.attack;
		h.attackCooldown = ticks(atk.cooldown / sim.heroAttackSpeed());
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
				const p = sim.heroPower(atk.damage, false);
				sim.heroDamageMonster(m, p.amount, h.x, h.y, events, p.crit);
				const dx = m.x - h.x;
				const dy = m.y - h.y;
				const d = Math.sqrt(dx * dx + dy * dy);
				if (m.hp > 0 && d > 1e-4 && m.mode !== "dormant" && !m.boss && def.behaviour.kind !== "guard") sim.moveMonster(m, dx / d * atk.knockback, dy / d * atk.knockback);
			}
			for (const t of sim.traps) if (t.mode !== "gone" && inArc(t.tx + .5, t.ty + .5, .45)) sim.damageTrap(t, atk.damage, events);
		} else {
			const p = sim.heroPower(atk.damage, false);
			sim.spawnProjectile({
				kind: atk.projectile,
				fromHero: true,
				x: h.x + h.fx * .4,
				y: h.y + h.fy * .4,
				vx: h.fx * atk.speed,
				vy: h.fy * atk.speed,
				damage: p.amount,
				ticksLeft: ticks(atk.range / atk.speed),
				tx: 0,
				ty: 0,
				blastRadius: atk.blast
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
		sim.noteRoomChange(h.room);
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
		const guarding = m.elite || m.boss;
		const away = guarding && h.room !== m.homeRoom && sim.tick - sim.heroLeftRoomTick(m.homeRoom) >= ticks(2);
		if (guarding && h.room !== m.homeRoom && m.mode !== "windup" && m.mode !== "fuse" && m.chargeTicks === 0) {
			if (m.mode === "recover") m.mode = "chase";
			if (Math.sqrt((m.spawnX - m.x) * (m.spawnX - m.x) + (m.spawnY - m.y) * (m.spawnY - m.y)) > .2) stepTo(sim, m, def, m.spawnX, m.spawnY, speedOf(m, def) * TICK_SECONDS);
			if (m.attackCooldown > 0) m.attackCooldown--;
			if (away && m.hp < m.maxHp) {
				if (m.hp > 0 && !m.resetting) events.push({
					type: "monsterReset",
					id: m.id
				});
				m.resetting = true;
				m.hp = Math.min(m.maxHp, m.hp + m.maxHp * 10 * TICK_SECONDS);
			}
			if (m.hp >= m.maxHp && m.resetting) {
				m.resetting = false;
				m.enraged = false;
				m.cooldowns = m.cooldowns.map(() => 0);
				m.pattern = -1;
			}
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
		const heroBlast = p.fromHero && p.blastRadius > 0;
		if (p.kind === "fireball" && (p.x - p.tx) * p.vx + (p.y - p.ty) * p.vy >= 0) {
			sim.explode(p.tx, p.ty, p.blastRadius, p.damage, events);
			return false;
		}
		const blocker = sim.blockerTrap(tx, ty);
		if (blocker) {
			if (p.kind === "fireball") sim.explode(p.x - sx / steps, p.y - sy / steps, p.blastRadius, p.damage, events);
			else sim.damageTrap(blocker, p.damage, events);
			if (heroBlast) heroBurst(sim, p, p.x - sx / steps, p.y - sy / steps, -1, events);
			return false;
		}
		if (!transparent(sim.grid, tx, ty)) {
			if (p.kind === "fireball") sim.explode(p.x - sx / steps, p.y - sy / steps, p.blastRadius, p.damage, events);
			if (heroBlast) heroBurst(sim, p, p.x - sx / steps, p.y - sy / steps, -1, events);
			return false;
		}
		if (p.fromHero) for (const m of sim.monsters) {
			if (m.mode === "dead") continue;
			const r = MONSTERS[m.type].radius + PROJECTILE_RADIUS;
			if ((m.x - p.x) ** 2 + (m.y - p.y) ** 2 <= r * r) {
				if (p.pierce) {
					if (p.pierce.includes(m.id)) continue;
					p.pierce.push(m.id);
				}
				sim.heroDamageMonster(m, p.damage, p.x - p.vx * .05, p.y - p.vy * .05, events);
				if (p.rootTicks && m.hp > 0 && !m.boss) m.rootTicks = Math.max(m.rootTicks, p.rootTicks);
				if (heroBlast) {
					heroBurst(sim, p, p.x, p.y, m.id, events);
					return false;
				}
				if (!p.pierce) return false;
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
		if (p.fromHero && p.blastRadius > 0) heroBurst(sim, p, p.x, p.y, -1, events);
		return false;
	}
	return true;
}
/** A hero bolt bursting: half damage to everything else nearby (never the hero). */
function heroBurst(sim, p, x, y, skipId, events) {
	events.push({
		type: "explosion",
		x,
		y,
		radius: p.blastRadius
	});
	for (const m of sim.monsters) {
		if (m.mode === "dead" || m.id === skipId) continue;
		const r = p.blastRadius + MONSTERS[m.type].radius;
		if ((m.x - x) ** 2 + (m.y - y) ** 2 <= r * r) sim.heroDamageMonster(m, p.damage * .5, x, y, events, false, true);
	}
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
	chestsOpened = 0;
	specsUsed = /* @__PURE__ */ new Set([0]);
	leftRoomAt = /* @__PURE__ */ new Map();
	strikes = [];
	/** The wandering merchant, if he's visiting this castle. */
	merchant = null;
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
		const loadouts = options.loadouts && options.loadouts.length > 0 ? options.loadouts.slice(0, 2) : [defaultLoadout(options.classId ?? "knight")];
		const lo = loadouts[0];
		const start = options.startRoom !== void 0 ? this.roomStart(options.startRoom) : this.map.heroStart;
		this.hero = {
			classId: lo.classId,
			x: start.x,
			y: start.y,
			fx: 0,
			fy: -1,
			hp: lo.stats.maxHp,
			maxHp: lo.stats.maxHp,
			attackCooldown: 0,
			swingTicks: 0,
			whirlTicks: 0,
			whirlHitsDone: 0,
			whirl: null,
			charge: null,
			loadouts,
			spec: 0,
			kraft: lo.stats.kraftMax,
			abilityCooldowns: lo.actives.map(() => 0),
			buffs: [],
			swapTicks: 0,
			lastHurtTick: -1e3,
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
			potions: lo.stats.potions,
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
				reserve: false,
				resetting: false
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
		const mrng = createRng(hashString(`merchant:${options.seed}`));
		const rooms = castle.rooms.map((r, i) => ({
			r,
			i
		})).filter((x) => x.r.template !== "entrance" && x.r.template !== "treasure");
		if (rooms.length > 0 && mrng.next() < .12) {
			const pick = rooms[Math.floor(mrng.next() * rooms.length)];
			const at = this.roomStart(pick.i);
			this.merchant = {
				x: at.x,
				y: at.y,
				met: false
			};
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
		stepStrikes(this, events);
		const mer = this.merchant;
		if (mer && !mer.met && !this.hero.dead && (mer.x - this.hero.x) ** 2 + (mer.y - this.hero.y) ** 2 < 1.6 * 1.6) {
			mer.met = true;
			events.push({ type: "merchantMet" });
		}
		for (const e of events) if (e.type === "chestOpened") this.chestsOpened++;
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
			classId: this.hero.classId,
			killedBp: this.monsters.reduce((sum, m) => sum + (m.mode === "dead" && !m.reserve ? MONSTERS[m.type].buildPoints * (m.elite ? ELITE.buildPointFactor : 1) : 0), 0),
			bossKilled: this.monsters.some((m) => m.boss && m.mode === "dead"),
			chestsOpened: this.chestsOpened,
			specsUsed: [...this.specsUsed].sort(),
			killedTypes: this.monsters.reduce((acc, m) => {
				if (m.mode === "dead" && !m.reserve) acc[m.type] = (acc[m.type] ?? 0) + 1;
				return acc;
			}, {}),
			merchantMet: !!this.merchant?.met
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
		parts.push(h.x, h.y, h.fx, h.fy, h.hp, h.attackCooldown, h.abilityCooldowns.join(","), h.kraft, h.spec, h.swapTicks, h.dashCooldown, h.dashTicks, h.invulnerableTicks, h.dead, h.potions, h.slowTicks, h.rootTicks);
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
		const armor = this.heroArmor();
		if (armor > 0) amount = Math.max(1, Math.round(amount * (1 - armor)));
		h.lastHurtTick = this.tick;
		if (h.swapTicks > 0) {
			h.swapTicks = 0;
			events.push({ type: "swapInterrupted" });
		}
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
			h.whirl = null;
			h.charge = null;
			h.rootTicks = 0;
			h.buffs = [];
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
			const gold = Math.floor(def.goldDrop * (m.elite ? ELITE.goldFactor : 1) * this.loadout.stats.goldFind);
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
	get loadout() {
		return this.hero.loadouts[this.hero.spec];
	}
	/** Sum of a stat over active buffs. */
	buffSum(key) {
		let s = 0;
		for (const b of this.hero.buffs) s += b.mods[key] ?? 0;
		return s;
	}
	heroArmor() {
		return Math.min(.75, this.loadout.stats.armor + this.buffSum("armor"));
	}
	heroSpeed() {
		return this.loadout.stats.speed * (1 + this.buffSum("speed"));
	}
	heroAttackSpeed() {
		return this.loadout.stats.attackSpeedMult + this.buffSum("attackSpeed");
	}
	/** Damage for a hero blow: power, buffs and maybe a critical hit. */
	heroPower(base, spell) {
		const st = this.loadout.stats;
		let amount = base * (spell ? st.spellPower + this.buffSum("damage") : st.damageMult + this.buffSum("damage"));
		let crit = false;
		if (st.crit > 0 && this.rng.next() < st.crit) {
			amount *= st.critMult;
			crit = true;
		}
		return {
			amount: Math.round(amount * 10) / 10,
			crit
		};
	}
	/** A hero blow landing (final amount): lifesteal and crit marks. */
	heroDamageMonster(m, amount, fromX, fromY, events, crit = false, ignoreShield = false) {
		const dealt = this.damageMonster(m, amount, fromX, fromY, events, ignoreShield);
		if (crit && dealt > 0) events.push({
			type: "crit",
			id: m.id
		});
		const ls = this.loadout.stats.lifesteal;
		const h = this.hero;
		if (ls > 0 && dealt > 0 && !h.dead && h.hp < h.maxHp) h.hp = Math.min(h.maxHp, h.hp + dealt * ls);
		return dealt;
	}
	/** Tick the hero last left this room (or never was in it: 0 counts as long ago). */
	heroLeftRoomTick(room) {
		return this.leftRoomAt.get(room) ?? -1e5;
	}
	/** Called by the hero logic on every room change. */
	noteRoomChange(from) {
		this.leftRoomAt.set(from, this.tick);
	}
	markSpecUsed(spec) {
		this.specsUsed.add(spec);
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
	heartLevel: 3,
	xp: xpForLevel(8)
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
		case "buy-dual-spec":
			if (eco.dualSpec) return eco;
			if (eco.gold < 1e3) throw new EconomyError("not-enough", `Du trenger ${DUAL_SPEC_COST} gull.`);
			return db.applyEconomy(req.playerId, {
				goldDelta: -DUAL_SPEC_COST,
				dualSpec: true
			});
		case "reset-talents":
			if (eco.gold < 100) throw new EconomyError("not-enough", `Du trenger 100 gull.`);
			return db.applyEconomy(req.playerId, { goldDelta: -100 });
		case "import": {
			if (eco.imported) return eco;
			const gold = Math.max(0, Math.min(IMPORT_LIMITS.gold, Math.floor(req.gold)));
			const heart = Math.max(eco.heartLevel, Math.min(IMPORT_LIMITS.heartLevel, MAX_HEART_LEVEL, Math.floor(req.heartLevel)));
			const xp = Math.max(0, Math.min(IMPORT_LIMITS.xp, Math.floor(req.xp ?? 0)));
			let row = await db.applyEconomy(req.playerId, {
				goldDelta: gold,
				heartLevel: heart,
				imported: true,
				xpDelta: xp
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
	let loadouts = [defaultLoadout(me.classId)];
	if (req.hero) {
		const eco = await db.economy(me.id);
		const hero = {
			...req.hero,
			xp: eco?.xp ?? 0,
			dualSpec: !!req.hero.dualSpec && !!eco?.dualSpec
		};
		if (!hero.dualSpec) hero.activeSpec = 0;
		const problems = heroProblems(hero, levelForXp(hero.xp));
		if (problems.length > 0) throw new RaidError("invalid", `Helten ser ikke riktig ut: ${problems[0]}`);
		loadouts = raidLoadouts(hero);
	}
	const seed = randomSeed() >>> 0;
	const classId = loadouts[0].classId;
	return {
		raidId: (await db.insertRaid({
			attackerId: me.id,
			ownerId,
			aiKey,
			mode,
			castleSnapshot: castle,
			seed,
			profileType: me.profileType,
			classId,
			loadouts
		})).id,
		seed,
		castle,
		mode,
		timeLimitSeconds: mode === "validate" ? RULES.validationTimeLimitSeconds : null,
		loadouts
	};
}
/** Replays a raid. Exported for tests and for the client to double-check itself. */
function replay(raid, inputs) {
	const decoded = decodeInputs(inputs);
	const sim = new RaidSim(raid.castleSnapshot, {
		seed: raid.seed,
		profile: raid.profileType,
		classId: raid.classId,
		...raid.loadouts && raid.loadouts.length > 0 ? { loadouts: raid.loadouts } : {},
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
			settlement: null,
			xp: 0,
			loot: null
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
	let xp = 0;
	let loot = null;
	if (raid.mode === "raid") {
		const eco = await db.economy(raid.attackerId);
		const town = await db.town(raid.attackerId);
		const level = levelForXp(eco?.xp ?? 0);
		const armour = rollDrops(raid.seed, outcome, level);
		const wd = rollWeaponDrops(raid.seed, outcome, level, town?.plans ?? []);
		const items = [...armour, ...wd.weapons];
		if (items.length > 0) await db.ledgerAdd(raid.attackerId, items);
		if (Object.keys(wd.materials).length > 0) await db.applyTown(raid.attackerId, { materialsDelta: wd.materials });
		for (const plan of wd.plans) await db.applyTown(raid.attackerId, { addPlan: plan });
		loot = {
			items,
			materials: wd.materials,
			plans: wd.plans
		};
		const practice = settlement.practice || !raid.aiKey && !raid.ownerId;
		xp = raidXp(outcome, raid.loadouts?.[0]?.stats.xpBonus ?? 1, practice);
		if (xp > 0) await db.applyEconomy(raid.attackerId, { xpDelta: xp });
	}
	return {
		outcome,
		status: "finished",
		gold: settlement.gold,
		validation,
		settlement,
		xp,
		loot
	};
}
// src/core/quests.ts
var DAILY = [
	{
		id: "d_wins",
		title: "Plyndrerens frokost",
		goal: { kind: "wins" },
		target: 3,
		reward: {
			gold: 150,
			xp: 60
		},
		text: "Vinn tre raid i dag."
	},
	{
		id: "d_stars",
		title: "Stjernestøv",
		goal: { kind: "stars" },
		target: 6,
		reward: {
			gold: 120,
			xp: 60
		},
		text: "Samle seks stjerner."
	},
	{
		id: "d_snot",
		title: "Lommetørkle-tjeneste",
		goal: {
			kind: "kills",
			monster: "snotling"
		},
		target: 15,
		reward: {
			gold: 80,
			materials: { snot: 4 }
		},
		text: "Rydd opp 15 snørrlinger."
	},
	{
		id: "d_bones",
		title: "Knokkelkvote",
		goal: {
			kind: "kills",
			monster: "skeleton_archer"
		},
		target: 6,
		reward: {
			gold: 100,
			materials: { bone: 4 }
		},
		text: "Pensjoner seks skjelettskyttere."
	},
	{
		id: "d_trolls",
		title: "Trollfelling",
		goal: {
			kind: "kills",
			monster: "troll"
		},
		target: 3,
		reward: {
			gold: 120,
			materials: { hair: 3 }
		},
		text: "Felle tre troll. De er store, men treige."
	},
	{
		id: "d_boss",
		title: "Hodejakt",
		goal: { kind: "bossKills" },
		target: 2,
		reward: {
			gold: 150,
			xp: 80
		},
		text: "Beseir to sluttbosser."
	},
	{
		id: "d_chests",
		title: "Kistetyv",
		goal: { kind: "chests" },
		target: 2,
		reward: {
			gold: 120,
			materials: { crystal: 1 }
		},
		text: "Åpne to bonuskister."
	},
	{
		id: "d_nodeath",
		title: "Uten en skramme",
		goal: { kind: "noDeathWins" },
		target: 2,
		reward: {
			gold: 150,
			xp: 70
		},
		text: "Vinn to raid uten å dø."
	},
	{
		id: "d_mine",
		title: "Gruvearbeider",
		goal: { kind: "mine" },
		target: 2,
		reward: {
			gold: 60,
			xp: 40
		},
		text: "Samle fra gruva to ganger."
	},
	{
		id: "d_three",
		title: "Perfeksjonist",
		goal: { kind: "threeStars" },
		target: 1,
		reward: {
			gold: 150,
			xp: 60
		},
		text: "Få tre stjerner i ett raid."
	},
	{
		id: "d_ai",
		title: "Adelsbesøk",
		goal: { kind: "aiWins" },
		target: 2,
		reward: {
			gold: 130,
			xp: 60
		},
		text: "Vinn mot to av dagens AI-slott."
	},
	{
		id: "d_gold",
		title: "Lommepenger",
		goal: { kind: "raidGold" },
		target: 150,
		reward: {
			gold: 100,
			xp: 50
		},
		text: "Plukk opp 150 gull i rommene."
	}
];
var WEEKLY = [
	{
		id: "w_wins",
		title: "Ukens plyndrer",
		goal: { kind: "wins" },
		target: 15,
		reward: {
			gold: 800,
			xp: 300,
			gear: "rare"
		},
		text: "Vinn 15 raid denne uken."
	},
	{
		id: "w_friends",
		title: "Vennskapelig besøk",
		goal: { kind: "friendRaids" },
		target: 5,
		reward: {
			gold: 700,
			xp: 250
		},
		text: "Raid venner eller familie fem ganger."
	},
	{
		id: "w_bosses",
		title: "Bosskverna",
		goal: { kind: "bossKills" },
		target: 10,
		reward: {
			gold: 900,
			xp: 350,
			materials: { crystal: 2 }
		},
		text: "Beseir ti sluttbosser."
	},
	{
		id: "w_stars",
		title: "Stjernehimmel",
		goal: { kind: "stars" },
		target: 30,
		reward: {
			gold: 800,
			xp: 300,
			gear: "rare"
		},
		text: "Samle 30 stjerner."
	},
	{
		id: "w_forge",
		title: "Smedens lærling",
		goal: { kind: "forge" },
		target: 1,
		reward: {
			gold: 500,
			materials: {
				scrap: 6,
				ember: 4
			}
		},
		text: "Smi et våpen i Smia."
	},
	{
		id: "w_kills",
		title: "Masseutryddelse",
		goal: { kind: "kills" },
		target: 120,
		reward: {
			gold: 700,
			xp: 300
		},
		text: "Beseir 120 monstre."
	}
];
/** The story: Hubert, the King's jester, has had enough of the King's money. */
var STORY = [
	{
		id: "s1",
		title: "Narren har en plan",
		goal: { kind: "wins" },
		target: 1,
		reward: {
			gold: 200,
			xp: 100
		},
		text: "Pssst! Jeg er Hubert, Kongens hoffnarr. Kongen er rikest i landet, og han nevner det. Hver. Eneste. Middag. Hjelp meg å finne noen som kan bli rikere. Start med å vinne et raid.",
		done: "Ikke verst! Kongen hostet i suppa da jeg fortalte det. Jeg tar det som et godt tegn."
	},
	{
		id: "s2",
		title: "Et ordentlig slott",
		goal: { kind: "validate" },
		target: 1,
		reward: {
			gold: 250,
			xp: 120,
			materials: { scrap: 4 }
		},
		text: "Den som vil bli rik, må ha et sted å gjemme pengene. Bygg et slott og klar det selv – det kalles validering. Kongen gjorde aldri det. Han har folk til sånt.",
		done: "Et slott! Med feller! Kongens slott har bare en vaktmester som heter Ole."
	},
	{
		id: "s3",
		title: "Gull fra fjellet",
		goal: { kind: "mine" },
		target: 3,
		reward: {
			gold: 300,
			xp: 120
		},
		text: "Gruva di graver gull mens du sover. Samle fra den tre ganger. Kongen har tolv gruver, men han vet ikke hvor de er.",
		done: "Lyden av mynter! Det minner meg om lønningsdag. Den hadde jeg en gang."
	},
	{
		id: "s4",
		title: "Trollhøvdingens skjegg",
		goal: {
			kind: "bossKills",
			boss: "troll_chieftain"
		},
		target: 1,
		reward: {
			gold: 400,
			xp: 200,
			weaponTier: 2
		},
		text: "Trollhøvdingen skylder Kongen penger. Kongen skylder meg penger. Hvis du beseirer høvdingen, kansellerer vi liksom hverandre ut. Matematikk!",
		done: "Her, et våpen fra Kongens våpenkammer. Han merker det ikke. Han teller bare gull, ikke sverd."
	},
	{
		id: "s5",
		title: "Smedens tjeneste",
		goal: { kind: "forge" },
		target: 1,
		reward: {
			gold: 400,
			xp: 200,
			materials: {
				ember: 4,
				hair: 3
			}
		},
		text: "Smeden i byen smir bedre våpen enn Kongens egne. Ikke si det til Kongen. Smi noe der.",
		done: "Fint! Smeden sier du er hans nest beste kunde. Den beste er Kongen. Han betaler aldri."
	},
	{
		id: "s6",
		title: "Snørrkongens nese",
		goal: {
			kind: "bossKills",
			boss: "snot_king"
		},
		target: 1,
		reward: {
			gold: 600,
			xp: 250,
			materials: { crystal: 2 }
		},
		text: "Det finnes en annen konge – Snørrkongen. Han er ikke rikere enn Kongen, men han er klissete. Beseir ham, for moralen.",
		done: "Æsj. Men godt gjort. Vask hendene før du tar i gullet."
	},
	{
		id: "s7",
		title: "Venner og fiender",
		goal: { kind: "friendRaids" },
		target: 3,
		reward: {
			gold: 700,
			xp: 300
		},
		text: "Ingen blir rik alene. Man blir rik av andre! Raid slottene til venner eller familie tre ganger. Det er tradisjon. Kongen kaller det skatt.",
		done: "Hører jeg tenners gnissel fra vennene dine? Det er lyden av fremgang."
	},
	{
		id: "s8",
		title: "Ildheksas regnskap",
		goal: {
			kind: "bossKills",
			boss: "fire_witch"
		},
		target: 1,
		reward: {
			gold: 900,
			xp: 400,
			weaponTier: 3
		},
		text: "Ildheksa fører Kongens regnskap. Det brenner hver gang revisoren kommer. Beseir henne, så ser vi hva som egentlig står i bøkene.",
		done: "Bøkene sier … Kongen har lånt penger av sin egen mor. Jeg visste det! Ta dette våpenet. Det var hans."
	},
	{
		id: "s9",
		title: "Stjerneglans",
		goal: { kind: "threeStars" },
		target: 5,
		reward: {
			gold: 1200,
			xp: 500,
			gear: "epic"
		},
		text: "Kongen har aldri fått tre stjerner på noe som helst. Ikke engang på svømmekurs. Få tre stjerner fem ganger.",
		done: "Fem ganger! Kongen fikk hikke. Han sier det er allergi. Det er misunnelse."
	},
	{
		id: "s10",
		title: "Rikere enn Kongen",
		goal: { kind: "level" },
		target: 15,
		reward: {
			gold: 3e3,
			xp: 1e3,
			materials: { kings_gold: 1 }
		},
		text: "Siste oppgave. Bli så sterk at Kongen hører om deg i sengen om natta. Nå nivå 15.",
		done: "Det er gjort. Kongen gikk og la seg klokka sju og sa han hadde vondt i lommeboka. Du er offisielt rikere enn Kongen. Her, litt av gullet hans. Han savner det ikke. (Han savner det.)"
	}
];
Object.fromEntries([
	...DAILY,
	...WEEKLY,
	...STORY
].map((q) => [q.id, q]));
/** ISO-ish week key: the Monday of the week. */
function weekKey(day) {
	const d = /* @__PURE__ */ new Date(`${day}T12:00:00Z`);
	const dow = (d.getUTCDay() + 6) % 7;
	d.setUTCDate(d.getUTCDate() - dow);
	return d.toISOString().slice(0, 10);
}
function pickN(items, n, seed) {
	const rng = createRng(hashString(seed));
	const pool = [...items];
	const out = [];
	while (out.length < n && pool.length > 0) out.push(pool.splice(Math.floor(rng.next() * pool.length), 1)[0]);
	return out;
}
function dailyQuests(day) {
	return pickN(DAILY, 3, `daily-quests:${day}`).map((def) => ({
		key: `d:${day}:${def.id}`,
		def,
		kind: "daily"
	}));
}
function weeklyQuests(day) {
	const w = weekKey(day);
	return pickN(WEEKLY, 2, `weekly-quests:${w}`).map((def) => ({
		key: `w:${w}:${def.id}`,
		def,
		kind: "weekly"
	}));
}
/** The next story chapter not yet claimed. */
function storyQuest(claimed) {
	const i = STORY.findIndex((q) => !claimed.includes(`s:${q.id}`));
	return i < 0 ? null : {
		key: `s:${STORY[i].id}`,
		def: STORY[i],
		kind: "story"
	};
}
function activeQuests(day, claimed) {
	const story = storyQuest(claimed);
	return [
		...story ? [story] : [],
		...dailyQuests(day),
		...weeklyQuests(day)
	];
}
/** Items a reward gives, made the same way on the server (uid from the quest key). */
function rewardItems(r, questKey, classId, level) {
	const rng = createRng(hashString(`reward:${questKey}`));
	const out = [];
	if (r.weaponTier) {
		const options = WEAPON_NODE_LIST.filter((n) => n.classId === classId && n.tier === r.weaponTier);
		const node = options[Math.floor(rng.next() * options.length)] ?? WEAPON_NODES.k_iron;
		out.push({
			...makeWeapon(rng, node, { level: Math.max(1, Math.min(20, level)) }),
			uid: `q-${questKey}-w`
		});
	}
	if (r.gear) out.push({
		...rollItem(rng, Math.max(1, Math.min(20, level)), r.gear),
		uid: `q-${questKey}-g`
	});
	return out;
}
// src/server/town.ts
function negate(m) {
	return Object.fromEntries(Object.entries(m).map(([k, v]) => [k, -v]));
}
async function buyOffer(db, playerId, offer, eco, town) {
	if (eco.gold < offer.price) throw new EconomyError("not-enough", `Du trenger ${offer.price} gull.`);
	if (offer.kind === "plan" && offer.plan && town.plans.includes(offer.plan)) throw new EconomyError("invalid", "Du har allerede den tegningen.");
	await db.applyTown(playerId, {
		goldDelta: -offer.price,
		...offer.kind === "material" && offer.material ? { materialsDelta: { [offer.material.id]: offer.material.count } } : {},
		...offer.kind === "plan" && offer.plan ? { addPlan: offer.plan } : {}
	});
	if (offer.kind === "weapon" && offer.item) {
		const item = {
			...offer.item,
			uid: `${offer.item.uid}-${playerId.slice(0, 6)}-${eco.gold}`
		};
		await db.ledgerAdd(playerId, [item]);
		return { item };
	}
	return offer.plan ? { plan: offer.plan } : {};
}
async function townAction(db, accountId, req, now) {
	if (await db.playerAccount(req.playerId) !== accountId) throw new EconomyError("forbidden", "Ikke din spiller.");
	const eco = await db.economy(req.playerId);
	const town = await db.town(req.playerId);
	if (!eco || !town) throw new EconomyError("forbidden", "Ikke din spiller.");
	const done = async (extra = {}) => ({
		economy: await db.economy(req.playerId),
		town: await db.town(req.playerId),
		...extra
	});
	switch (req.action) {
		case "state": return done();
		case "upgrade-smithy": {
			const cost = smithyUpgradeCost(town.smithyLevel);
			if (cost === null) throw new EconomyError("invalid", "Smia er allerede på toppnivå.");
			if (eco.gold < cost) throw new EconomyError("not-enough", `Du trenger ${cost} gull.`);
			await db.applyTown(req.playerId, {
				goldDelta: -cost,
				smithyLevel: town.smithyLevel + 1
			});
			return done();
		}
		case "forge": {
			const node = WEAPON_NODES[req.nodeId];
			if (!node) throw new EconomyError("invalid", "Ukjent våpen.");
			const starter = req.fromUid.startsWith("w-");
			const from = starter ? {
				uid: req.fromUid,
				base: `w_${{
					knight: "sword",
					hunter: "bow",
					barbarian: "axe",
					mage: "staff"
				}[req.fromUid.slice(2)]}`
			} : await db.ledgerItem(req.playerId, req.fromUid);
			if (!from) throw new EconomyError("invalid", "Finner ikke våpenet du vil smi fra.");
			const why = forgeProblem(node, from, {
				gold: eco.gold,
				smithyLevel: town.smithyLevel,
				materials: town.materials,
				plans: town.plans
			});
			if (why) throw new EconomyError(why.startsWith("Trenger") && why.includes("gull") ? "not-enough" : "invalid", why);
			const item = makeWeapon(forgeRng(req.playerId, town.forgeCounter), node, { level: Math.max(1, Math.min(20, levelForXp(eco.xp) + 1)) });
			await db.applyTown(req.playerId, {
				goldDelta: -node.gold,
				materialsDelta: negate(node.materials),
				bumpForge: true
			});
			if (!starter) await db.ledgerRemove(req.playerId, req.fromUid);
			await db.ledgerAdd(req.playerId, [item]);
			return done({
				item,
				...starter ? {} : { removed: req.fromUid }
			});
		}
		case "buy": {
			if (!(Math.abs(now - Date.parse(`${req.day}T12:00:00Z`)) < 1296e5)) throw new EconomyError("invalid", "Den varen er utsolgt.");
			const offer = shopStock(req.day, levelForXp(eco.xp)).find((o) => o.id === req.offerId);
			if (!offer) throw new EconomyError("invalid", "Den varen finnes ikke.");
			return done(await buyOffer(db, req.playerId, offer, eco, town));
		}
		case "buy-merchant": {
			const raid = await db.merchantRaid(req.raidId);
			if (!raid || raid.attackerId !== req.playerId || !raid.met) throw new EconomyError("invalid", "Du møtte ikke Gubben Gnom i det raidet.");
			if (raid.bought.includes(req.offerId)) throw new EconomyError("invalid", "Allerede kjøpt.");
			const offer = merchantStock(raid.seed, levelForXp(eco.xp), town.plans).find((o) => o.id === req.offerId);
			if (!offer) throw new EconomyError("invalid", "Den varen finnes ikke.");
			if (!await db.markMerchantBought(req.raidId, req.offerId)) throw new EconomyError("invalid", "Allerede kjøpt.");
			return done(await buyOffer(db, req.playerId, offer, eco, town));
		}
		case "claim-quest": {
			const claims = await db.questClaims(req.playerId);
			const quest = [
				-1,
				0,
				1
			].map((d) => new Date(now + d * 864e5).toISOString().slice(0, 10)).flatMap((d) => activeQuests(d, claims)).find((q) => q.key === req.key);
			if (!quest) throw new EconomyError("invalid", "Det oppdraget er ikke aktivt.");
			if (!CLASS_IDS.includes(req.classId)) throw new EconomyError("invalid", "Ukjent klasse.");
			if (!await db.claimQuest(req.playerId, req.key)) throw new EconomyError("invalid", "Allerede hentet.");
			const r = quest.def.reward;
			await db.applyTown(req.playerId, {
				goldDelta: r.gold ?? 0,
				...r.materials ? { materialsDelta: r.materials } : {},
				...r.plan ? { addPlan: r.plan } : {}
			});
			if (r.xp) await db.applyEconomy(req.playerId, { xpDelta: r.xp });
			const items = rewardItems(r, req.key, req.classId, levelForXp(eco.xp));
			if (items.length > 0) await db.ledgerAdd(req.playerId, items);
			return done({ items });
		}
		case "sell": {
			const item = await db.ledgerItem(req.playerId, req.uid);
			if (!item) throw new EconomyError("invalid", "Den tingen kan ikke selges.");
			if (!await db.ledgerRemove(req.playerId, req.uid)) throw new EconomyError("invalid", "Allerede solgt.");
			await db.applyTown(req.playerId, { goldDelta: sellValue(item) });
			return done({ removed: req.uid });
		}
	}
}
export { EconomyError, RaidError, castleProblems, economyAction, finishRaid, replay, settleRaid, startRaid, townAction, validationState };
