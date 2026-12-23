/** Door tiles along a cell edge, and how deep the doorway goes into the room. */
var DOOR_OFFSETS = [12, 13];
function blank(cellsW, cellsH) {
	return Array.from({ length: cellsH * 13 }, () => Array.from({ length: cellsW * 13 }, () => "#"));
}
/** Design grid → game grid. The start and the vault stay single tiles (top-left of their block). */
function upscale(g) {
	const out = [];
	g.forEach((row) => {
		for (let dy = 0; dy < 2; dy++) {
			let line = "";
			for (const ch of row) for (let dx = 0; dx < 2; dx++) line += (ch === "S" || ch === "T" || ch === "A") && (dx > 0 || dy > 0) ? "." : ch;
			out.push(line);
		}
	});
	return out;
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
function template(id, name, description, cellsW, cellsH, doors, draw, boss) {
	const g = blank(cellsW, cellsH);
	draw(g);
	const scaledBoss = boss ? {
		...boss,
		bossAt: {
			x: boss.bossAt.x * 2,
			y: boss.bossAt.y * 2
		},
		aggroDepth: boss.aggroDepth * 2
	} : void 0;
	return {
		id,
		name,
		description,
		cellsW,
		cellsH,
		rows: upscale(g),
		doors,
		...scaledBoss ? { boss: scaledBoss } : {}
	};
}
/** A room that spans two floors: `draw` is this floor, `other` the same cell one floor up or down. */
function stairTemplate(id, name, description, doors, draw, stairs) {
	const base = template(id, name, description, 1, 1, doors, draw);
	const g = blank(1, 1);
	stairs.draw(g);
	return {
		...base,
		stairs: {
			dir: stairs.dir,
			kind: stairs.kind,
			rows: upscale(g),
			doors: stairs.doors
		}
	};
}
/** A round stair tower: the steps wind round a central post; four ways out on both floors. */
function spiralTower(g) {
	circle(g, 6, 6, 4.6, ".");
	path(g, 6, 0, 6, 2);
	path(g, 6, 10, 6, 12);
	path(g, 0, 6, 2, 6);
	path(g, 10, 6, 12, 6);
	fill(g, 5, 5, 7, 7, "=");
	put(g, [[6, 6]], "o");
	put(g, [[6, 7]], "P");
	put(g, [[6, 9]], "A");
}
function circle(g, cx, cy, r, ch) {
	for (let y = Math.floor(cy - r); y <= Math.ceil(cy + r); y++) for (let x = Math.floor(cx - r); x <= Math.ceil(cx + r); x++) if ((x - cx) ** 2 + (y - cy) ** 2 <= r * r) put(g, [[x, y]], ch);
}
var d = (side, seg = 0) => ({
	side,
	seg
});
/** A 1-wide (design) corridor from (x0, y0) to (x1, y1), straight or L-shaped (horizontal first). */
function path(g, x0, y0, x1, y1) {
	fill(g, Math.min(x0, x1), y0, Math.max(x0, x1), y0, ".");
	fill(g, x1, Math.min(y0, y1), x1, Math.max(y0, y1), ".");
}
var LIST = [
	template("entrance", "Inngang", "Her starter raidet: et lite forkammer med en smal gang ut.", 1, 1, [d("N")], (g) => {
		fill(g, 3, 5, 9, 10, ".");
		path(g, 6, 1, 6, 5);
		put(g, [[3, 5], [9, 5]], "o");
		put(g, [[6, 8]], "S");
	}),
	template("treasure", "Skattkammer", "Et lite, trangt kammer. Bossen våkner når du er halvveis inne.", 1, 1, [d("S")], (g) => {
		fill(g, 1, 1, 11, 9, ".");
		path(g, 6, 9, 6, 11);
		put(g, [[2, 2], [10, 2]], "o");
		put(g, [[6, 2]], "T");
	}, {
		bossAt: {
			x: 6,
			y: 4
		},
		aggroDepth: 3,
		size: "liten"
	}),
	template("throne", "Tronsal", "En lang, smal sal med søyler på rad. Tronen står helt innerst.", 1, 2, [d("S")], (g) => {
		fill(g, 2, 1, 10, 19, ".");
		path(g, 6, 19, 6, 24);
		for (let y = 4; y <= 16; y += 4) put(g, [[3, y], [9, y]], "o");
		put(g, [[6, 2]], "T");
	}, {
		bossAt: {
			x: 6,
			y: 5
		},
		aggroDepth: 9,
		size: "middels"
	}),
	template("crypt", "Krypten", "En trang gang med gravnisjer på sidene, og et gravkammer innerst.", 1, 2, [d("S")], (g) => {
		path(g, 6, 10, 6, 24);
		for (let y = 13; y <= 22; y += 3) put(g, [[5, y], [7, y]], ".");
		fill(g, 2, 1, 10, 10, ".");
		put(g, [
			[3, 3],
			[9, 3],
			[3, 8],
			[9, 8]
		], "o");
		put(g, [[6, 2]], "T");
	}, {
		bossAt: {
			x: 6,
			y: 5
		},
		aggroDepth: 12,
		size: "middels"
	}),
	template("lava_court", "Glødende gård", "En gård med lavagroper og smale stier mellom dem.", 2, 1, [d("S", 0)], (g) => {
		fill(g, 2, 2, 23, 9, ".");
		path(g, 6, 9, 6, 11);
		fill(g, 9, 2, 11, 5, "~");
		fill(g, 9, 7, 11, 9, "~");
		fill(g, 15, 2, 16, 4, "~");
		fill(g, 15, 6, 17, 9, "~");
		put(g, [[22, 5]], "T");
	}, {
		bossAt: {
			x: 19,
			y: 5
		},
		aggroDepth: 9,
		size: "middels"
	}),
	template("great_hall", "Stor slottsal", "Slottets største sal, med en ring av søyler. Bossen holder hoff her.", 2, 2, [d("S", 0)], (g) => {
		fill(g, 4, 3, 21, 20, ".");
		path(g, 6, 20, 6, 24);
		for (let i = 0; i < 10; i++) {
			const a = i / 10 * Math.PI * 2;
			put(g, [[Math.round(13 + Math.cos(a) * 6), Math.round(12 + Math.sin(a) * 6)]], "o");
		}
		fill(g, 5, 4, 6, 5, "t");
		fill(g, 19, 4, 20, 5, "t");
		put(g, [[13, 4]], "T");
	}, {
		bossAt: {
			x: 13,
			y: 9
		},
		aggroDepth: 8,
		size: "stor"
	}),
	template("pit_arena", "Kampgropa", "En rund plattform omgitt av et stup, med fire smale broer inn. Bossen venter i midten.", 2, 2, [d("S", 0)], (g) => {
		fill(g, 2, 2, 23, 23, "~");
		circle(g, 12.5, 12.5, 5.5, ".");
		fill(g, 12, 2, 13, 23, ".");
		fill(g, 2, 12, 23, 13, ".");
		fill(g, 2, 2, 23, 3, ".");
		fill(g, 2, 22, 23, 23, ".");
		fill(g, 2, 2, 3, 23, ".");
		fill(g, 22, 2, 23, 23, ".");
		path(g, 6, 23, 6, 24);
		put(g, [[12, 3]], "T");
	}, {
		bossAt: {
			x: 12,
			y: 12
		},
		aggroDepth: 9,
		size: "stor"
	}),
	template("cathedral", "Katedralen", "Et høyt kirkeskip formet som et kors. Lang vei til alteret.", 2, 2, [d("S", 0)], (g) => {
		fill(g, 9, 1, 16, 21, ".");
		fill(g, 4, 6, 21, 10, ".");
		path(g, 6, 24, 6, 21);
		fill(g, 6, 21, 9, 21, ".");
		for (let y = 13; y <= 19; y += 3) put(g, [[10, y], [15, y]], "o");
		fill(g, 11, 14, 12, 15, "t");
		fill(g, 13, 17, 14, 18, "t");
		put(g, [[12, 2]], "T");
	}, {
		bossAt: {
			x: 12,
			y: 5
		},
		aggroDepth: 11,
		size: "stor"
	}),
	template("corridor", "Korridor", "En lang, smal gang med en liten nisje på midten.", 1, 1, [d("N"), d("S")], (g) => {
		path(g, 6, 1, 6, 11);
		fill(g, 5, 5, 7, 7, ".");
	}),
	template("corner", "Hjørne", "En trang sving: du ser ikke hva som venter.", 1, 1, [d("S"), d("E")], (g) => {
		path(g, 11, 6, 6, 11);
		put(g, [[5, 6], [6, 5]], ".");
	}),
	template("hall", "Hall", "Et lite rom med fire søyler og ganger ut til alle kanter.", 1, 1, [
		d("N"),
		d("E"),
		d("S"),
		d("W")
	], (g) => {
		fill(g, 3, 3, 9, 9, ".");
		path(g, 6, 1, 6, 3);
		path(g, 6, 9, 6, 11);
		fill(g, 1, 6, 3, 6, ".");
		fill(g, 9, 6, 11, 6, ".");
		put(g, [
			[4, 4],
			[8, 4],
			[4, 8],
			[8, 8]
		], "o");
	}),
	template("tjunction", "T-kryss", "Tre smale ganger møtes.", 1, 1, [
		d("W"),
		d("E"),
		d("S")
	], (g) => {
		fill(g, 1, 6, 11, 6, ".");
		path(g, 6, 6, 6, 11);
		fill(g, 5, 5, 7, 7, ".");
	}),
	template("cross", "Kors", "Fire smale ganger og en liten plass i midten.", 1, 1, [
		d("N"),
		d("E"),
		d("S"),
		d("W")
	], (g) => {
		fill(g, 1, 6, 11, 6, ".");
		fill(g, 6, 1, 6, 11, ".");
		fill(g, 5, 5, 7, 7, ".");
	}),
	template("pillarhall", "Søylesal", "Et rom fullt av søyler å gjemme seg bak.", 1, 1, [d("N"), d("S")], (g) => {
		fill(g, 2, 3, 10, 9, ".");
		path(g, 6, 1, 6, 3);
		path(g, 6, 9, 6, 11);
		for (const x of [
			3,
			5,
			7,
			9
		]) for (const y of [4, 8]) put(g, [[x, y]], "o");
	}),
	template("bridge", "Bro", "En smal bro over et stup. Ikke bli dyttet.", 1, 1, [d("N"), d("S")], (g) => {
		fill(g, 2, 2, 10, 10, "~");
		path(g, 6, 1, 6, 11);
		fill(g, 5, 5, 7, 7, ".");
	}),
	template("maze", "Irrgang", "Den smale gangen går i sikksakk.", 1, 1, [d("N"), d("S")], (g) => {
		path(g, 6, 1, 6, 3);
		fill(g, 2, 3, 6, 3, ".");
		path(g, 2, 3, 2, 6);
		fill(g, 2, 6, 10, 6, ".");
		path(g, 10, 6, 10, 9);
		fill(g, 6, 9, 10, 9, ".");
		path(g, 6, 9, 6, 11);
	}),
	template("arena", "Arena", "Et lite, rundt rom uten steder å gjemme seg.", 1, 1, [d("W"), d("E")], (g) => {
		circle(g, 6, 6, 3.6, ".");
		fill(g, 1, 6, 11, 6, ".");
	}),
	template("dining", "Spisesal", "Lange bord, og en trang midtgang mellom dem.", 1, 1, [d("N"), d("S")], (g) => {
		fill(g, 2, 3, 10, 9, ".");
		path(g, 6, 1, 6, 3);
		path(g, 6, 9, 6, 11);
		fill(g, 3, 4, 4, 5, "t");
		fill(g, 8, 4, 9, 5, "t");
		fill(g, 3, 7, 4, 8, "t");
		fill(g, 8, 7, 9, 8, "t");
	}),
	template("longhall", "Langhall", "En lang, smal hall. Perfekt for skyttere.", 2, 1, [
		d("W"),
		d("E"),
		d("N", 1),
		d("S", 0)
	], (g) => {
		fill(g, 3, 4, 22, 8, ".");
		fill(g, 1, 6, 3, 6, ".");
		fill(g, 22, 6, 24, 6, ".");
		path(g, 19, 1, 19, 4);
		path(g, 6, 8, 6, 11);
		put(g, [
			[8, 4],
			[8, 8],
			[13, 4],
			[13, 8],
			[17, 4],
			[17, 8]
		], "o");
	}),
	stairTemplate("spiral_down", "Spiraltrapp ned", "En smal vindeltrapp ned i kjelleren. Kommer ut i samme rute én etasje ned.", [
		d("N"),
		d("E"),
		d("S"),
		d("W")
	], spiralTower, {
		dir: -1,
		kind: "spiral",
		doors: [
			d("N"),
			d("E"),
			d("S"),
			d("W")
		],
		draw: spiralTower
	}),
	stairTemplate("spiral_up", "Tårntrapp", "En vindeltrapp opp i tårnet. Kommer ut i samme rute én etasje opp.", [
		d("N"),
		d("E"),
		d("S"),
		d("W")
	], spiralTower, {
		dir: 1,
		kind: "spiral",
		doors: [
			d("N"),
			d("E"),
			d("S"),
			d("W")
		],
		draw: spiralTower
	}),
	stairTemplate("cellar_stairs", "Kjellertrapp", "En bratt, smal trapp rett ned i en fuktig kjeller.", [
		d("N"),
		d("W"),
		d("E")
	], (g) => {
		fill(g, 3, 2, 9, 4, ".");
		path(g, 6, 0, 6, 2);
		path(g, 0, 3, 3, 3);
		path(g, 9, 3, 12, 3);
		fill(g, 6, 6, 6, 10, "=");
		put(g, [[6, 5]], "P");
		put(g, [[6, 3]], "A");
	}, {
		dir: -1,
		kind: "straight",
		doors: [
			d("S"),
			d("W"),
			d("E")
		],
		draw: (g) => {
			fill(g, 2, 7, 10, 10, ".");
			path(g, 6, 10, 6, 12);
			path(g, 0, 9, 2, 9);
			path(g, 10, 9, 12, 9);
			fill(g, 6, 1, 6, 5, "=");
			put(g, [[6, 6]], "P");
			put(g, [[6, 8]], "A");
			put(g, [[2, 7], [10, 7]], "o");
		}
	}),
	{
		...template("secret_room", "Hemmelig kammer", "Et skjult kammer bak en sprukken vegg. Bare de som leter, finner det. Fint for en bonuskiste.", 1, 1, [
			d("N"),
			d("E"),
			d("S"),
			d("W")
		], (g) => {
			fill(g, 4, 4, 8, 8, ".");
			path(g, 6, 0, 6, 4);
			path(g, 6, 8, 6, 12);
			path(g, 0, 6, 4, 6);
			path(g, 8, 6, 12, 6);
			put(g, [
				[4, 4],
				[8, 4],
				[4, 8],
				[8, 8]
			], "o");
		}),
		secret: true
	}
];
LIST.filter((t) => t.boss).map((t) => t.id);
function isBossRoom(id) {
	return !!ROOM_TEMPLATES[id]?.boss;
}
var ROOM_TEMPLATES = Object.fromEntries(LIST.map((t) => [t.id, t]));
// src/core/dungeon/height.ts
/** Height of an area's floor at a point (its slope carried on past the ends is cut off). */
function areaHeight(a, x, y) {
	const base = a.floor ?? 0;
	if (!a.rise) return base;
	const t = a.up === "E" ? (x - a.x) / a.w : a.up === "W" ? 1 - (x - a.x) / a.w : a.up === "S" ? (y - a.y) / a.h : 1 - (y - a.y) / a.h;
	return base + a.rise * Math.max(0, Math.min(1, t));
}
/** Which area owns each tile (later areas lie on top), -1 for rock. */
function areaGrid(layout, width, height) {
	const own = new Int16Array(width * height).fill(-1);
	layout.areas.forEach((a, i) => {
		for (let y = Math.max(0, a.y); y < Math.min(height, a.y + a.h); y++) for (let x = Math.max(0, a.x); x < Math.min(width, a.x + a.w); x++) own[y * width + x] = i;
	});
	return own;
}
var NEIGHBOURS = [
	{
		dx: 1,
		dy: 0
	},
	{
		dx: -1,
		dy: 0
	},
	{
		dx: 0,
		dy: 1
	},
	{
		dx: 0,
		dy: -1
	}
];
/** Tiles that get a railing: the high side of every drop. */
function railingTiles(layout, width, height) {
	if (!layout.areas.some((a) => a.floor || a.rise)) return [];
	const own = areaGrid(layout, width, height);
	const out = [];
	for (let y = 1; y < height - 1; y++) for (let x = 1; x < width - 1; x++) {
		const a = own[y * width + x];
		if (a < 0) continue;
		for (const { dx, dy } of NEIGHBOURS) {
			const b = own[(y + dy) * width + x + dx];
			if (b < 0 || b === a) continue;
			const ex = x + .5 + dx * .5;
			const ey = y + .5 + dy * .5;
			if (areaHeight(layout.areas[a], ex, ey) - areaHeight(layout.areas[b], ex, ey) > .7) {
				out.push(y * width + x);
				break;
			}
		}
	}
	return out;
}
// src/core/dungeon/dressing.ts
var f = (part, size = 1, lamp, power) => [
	"felles",
	part,
	size,
	lamp,
	power
];
var DRESS = {
	solkloster: {
		tre: [[
			"skog",
			"host",
			.8
		]],
		busk: [[
			"skog",
			"busk",
			.8
		]],
		stein: [[
			"solkloster",
			"ruin",
			.8
		]],
		ruin: [[
			"solkloster",
			"ruin",
			1.1
		]],
		statue: [[
			"solkloster",
			"statue",
			1
		]],
		merke: [[
			"solkloster",
			"klokke",
			1
		]],
		merke2: [[
			"solkloster",
			"pult",
			1
		]],
		lykt: [[
			"solkloster",
			"lysestake",
			1,
			0xffc48a,
			.9
		]]
	},
	gruve: {
		tre: [[
			"gruve",
			"dryppstein",
			1.2
		]],
		busk: [[
			"gruve",
			"stein0",
			.5
		]],
		stein: [[
			"gruve",
			"stein0",
			1
		], [
			"gruve",
			"stein1",
			1
		]],
		ruin: [[
			"gruve",
			"stein1",
			1.4
		]],
		statue: [[
			"gruve",
			"statue",
			1
		]],
		merke: [[
			"gruve",
			"vogn",
			1,
			4633855,
			.6
		]],
		merke2: [[
			"gruve",
			"hakke",
			1,
			0xffa860,
			.8
		]],
		lykt: [[
			"gruve",
			"hakke",
			1,
			0xffa860,
			.9
		]]
	},
	krypt: {
		tre: [[
			"krypt",
			"skallepilar",
			1,
			5234848,
			.9
		]],
		busk: [f("hodeskaller", .8)],
		stein: [[
			"krypt",
			"gravstein",
			1
		]],
		ruin: [[
			"krypt",
			"gravstein",
			1.2
		]],
		statue: [[
			"krypt",
			"statue",
			1,
			5234848,
			.8
		]],
		merke: [[
			"krypt",
			"gargoyle",
			1
		]],
		merke2: [[
			"krypt",
			"skallepilar",
			1,
			5234848,
			.9
		]],
		lykt: [[
			"krypt",
			"skallepilar",
			.8,
			5234848,
			.9
		]],
		kiste: [[
			"krypt",
			"gravkiste",
			1
		]],
		krukke: [[
			"krypt",
			"urne",
			.8
		]]
	},
	grotte: {
		tre: [[
			"grotte",
			"storsopp",
			1,
			4239615,
			.9
		]],
		busk: [[
			"grotte",
			"bregne",
			1
		], [
			"grotte",
			"sopper",
			.7,
			0xb070ff,
			.4
		]],
		stein: [[
			"grotte",
			"stein0",
			1
		], [
			"grotte",
			"stein1",
			1
		]],
		ruin: [[
			"grotte",
			"dryppstein",
			1.1
		]],
		statue: [[
			"grotte",
			"statue",
			1,
			3856592,
			.8
		]],
		merke: [[
			"grotte",
			"storsopp",
			1.3,
			4239615,
			1
		]],
		merke2: [[
			"grotte",
			"rot",
			1.3
		]],
		lykt: [[
			"grotte",
			"sopper",
			1,
			0xff8ad8,
			1
		]],
		krystall: [[
			"grotte",
			"krystall",
			1,
			3866592,
			1
		]]
	},
	skog: {
		tre: [
			[
				"skog",
				"eik",
				1
			],
			[
				"skog",
				"host",
				1
			],
			[
				"skog",
				"gran",
				1.1
			]
		],
		busk: [
			[
				"skog",
				"busk",
				1
			],
			[
				"skog",
				"hostbusk",
				1
			],
			[
				"skog",
				"bregne",
				1.1
			]
		],
		stein: [[
			"skog",
			"stein0",
			1
		], [
			"skog",
			"stein1",
			1
		]],
		ruin: [[
			"skog",
			"ruin",
			1
		]],
		statue: [[
			"skog",
			"statue",
			1
		]],
		merke: [[
			"skog",
			"runestein",
			1.1,
			0x9affc0,
			.7
		]],
		merke2: [[
			"skog",
			"stubbe",
			1.1
		]],
		lykt: [[
			"skog",
			"lyktestolpe",
			1,
			0xffc070,
			1.1
		]],
		krukke: [[
			"skog",
			"stokk",
			.9
		]]
	},
	pyramide: {
		tre: [[
			"pyramide",
			"palme",
			1
		]],
		busk: [[
			"pyramide",
			"sandhaug",
			.8
		]],
		stein: [[
			"pyramide",
			"blokker",
			.8
		]],
		ruin: [[
			"pyramide",
			"blokker",
			1.1
		]],
		statue: [[
			"pyramide",
			"statue",
			1.1,
			0xffb468,
			.4
		]],
		merke: [[
			"pyramide",
			"obelisk",
			1,
			4251864,
			.5
		]],
		merke2: [[
			"pyramide",
			"sarkofag",
			1.1
		]],
		fakkel: [[
			"pyramide",
			"fat",
			1.1,
			0xffb468,
			.9
		]],
		lykt: [[
			"pyramide",
			"fat",
			.8,
			0xffb468,
			.5
		]],
		kiste: [[
			"pyramide",
			"sarkofag",
			1
		]],
		krukke: [[
			"pyramide",
			"krukke",
			1
		]]
	},
	hav: {
		tre: [[
			"hav",
			"tang",
			1.5
		]],
		busk: [
			[
				"hav",
				"korall1",
				1
			],
			[
				"hav",
				"korall0",
				.8
			],
			[
				"hav",
				"tang",
				.7
			]
		],
		stein: [[
			"hav",
			"stein0",
			1
		], [
			"hav",
			"stein1",
			1
		]],
		ruin: [[
			"hav",
			"ribbein",
			1
		]],
		statue: [[
			"hav",
			"statue",
			1.1
		]],
		merke: [[
			"hav",
			"anker",
			1
		]],
		merke2: [[
			"hav",
			"ribbein",
			1.2
		]],
		fakkel: [[
			"hav",
			"musling",
			1.3,
			6998236,
			.8
		]],
		lykt: [[
			"hav",
			"musling",
			1,
			6998236,
			.55
		]],
		krukke: [[
			"hav",
			"amfora",
			1
		]],
		krystall: [[
			"hav",
			"korall0",
			1.2
		]]
	},
	isen: {
		tre: [[
			"isen",
			"snogran",
			1.1
		]],
		busk: [[
			"isen",
			"snohaug",
			1
		]],
		stein: [[
			"isen",
			"stein0",
			1
		], [
			"isen",
			"stein1",
			1
		]],
		ruin: [[
			"isen",
			"istapp",
			.9
		]],
		statue: [[
			"isen",
			"statue",
			1.1,
			8046847,
			.5
		]],
		merke: [[
			"isen",
			"runestein",
			1.1,
			0x9af0ff,
			.7
		]],
		merke2: [[
			"isen",
			"istapp",
			1.2
		]],
		lykt: [[
			"isen",
			"iskrystall",
			.8,
			8046847,
			.5
		]],
		krystall: [[
			"isen",
			"iskrystall",
			1.1,
			0x9a8aff,
			.55
		]]
	},
	slagg: {
		tre: [[
			"slagg",
			"pigg",
			1.2
		]],
		busk: [[
			"slagg",
			"stein0",
			.5
		]],
		stein: [[
			"slagg",
			"stein0",
			1,
			0xff6a20,
			.4
		], [
			"slagg",
			"stein1",
			1,
			0xff6a20,
			.4
		]],
		ruin: [[
			"slagg",
			"pigg",
			.9
		]],
		statue: [[
			"slagg",
			"statue",
			1.1
		]],
		merke: [[
			"slagg",
			"ovn",
			1,
			0xff8a40,
			1.5
		]],
		merke2: [[
			"slagg",
			"ambolt",
			1.1,
			0xff8a40,
			.4
		]],
		lykt: [[
			"slagg",
			"digel",
			.9,
			0xff8a40,
			1.1
		]],
		krukke: [[
			"slagg",
			"barrer",
			1
		]],
		vaapen: [f("vaapen")]
	}
};
var COMMON = {
	krystall: [[
		"gruve",
		"krystall",
		1,
		4633855,
		.9
	]],
	kiste: [[
		"krypt",
		"gravkiste",
		1
	]],
	krukke: [f("krukke")],
	vaapen: [f("vaapen")],
	benk: [f("benk")],
	bord: [f("bord", 1, 0xffc070, .4)],
	bein: [f("bein")]
};
/** What gathers along the walls: weight, then the piece. */
var EDGES = {
	solkloster: [
		[3, [
			"solkloster",
			"lysestake",
			.8,
			0xffc48a,
			.5
		]],
		[2, f("krukke", .9)],
		[2, f("kasse", .7)],
		[1, f("toenne", .9)],
		[1, [
			"solkloster",
			"ruin",
			.5
		]]
	],
	gruve: [
		[4, [
			"gruve",
			"stein0",
			.55
		]],
		[4, [
			"gruve",
			"stein1",
			.5
		]],
		[2, [
			"gruve",
			"krystall",
			.5,
			4633855,
			.5
		]],
		[2, [
			"gruve",
			"dryppstein",
			.45
		]],
		[2, f("kasse", .8)],
		[2, f("toenne")],
		[1, [
			"gruve",
			"hakke",
			.8,
			0xffa860,
			.5
		]]
	],
	krypt: [
		[3, f("hodeskaller", .8)],
		[3, f("bein")],
		[2, [
			"krypt",
			"urne",
			.8
		]],
		[2, [
			"krypt",
			"gravstein",
			.8
		]]
	],
	grotte: [
		[4, [
			"grotte",
			"stein0",
			.5
		]],
		[4, [
			"grotte",
			"sopper",
			.6,
			0xff8ad8,
			.5
		]],
		[4, [
			"grotte",
			"bregne",
			.8
		]],
		[3, [
			"grotte",
			"dryppstein",
			.5
		]],
		[2, [
			"grotte",
			"krystall",
			.5,
			3866592,
			.5
		]],
		[1, [
			"grotte",
			"storsopp",
			.45,
			4239615,
			.4
		]]
	],
	skog: [
		[4, [
			"skog",
			"busk",
			.8
		]],
		[4, [
			"skog",
			"bregne",
			.9
		]],
		[3, [
			"skog",
			"hostbusk",
			.7
		]],
		[3, [
			"skog",
			"stein0",
			.6
		]],
		[2, [
			"skog",
			"stein1",
			.6
		]],
		[1, [
			"skog",
			"stubbe",
			.7
		]],
		[1, [
			"skog",
			"stokk",
			.7
		]]
	],
	pyramide: [
		[5, [
			"pyramide",
			"sandhaug",
			.8
		]],
		[3, [
			"pyramide",
			"krukke",
			.8
		]],
		[2, [
			"pyramide",
			"blokker",
			.55
		]],
		[2, [
			"pyramide",
			"fat",
			.8,
			0xffb468,
			.7
		]]
	],
	hav: [
		[4, [
			"hav",
			"tang",
			.8
		]],
		[4, [
			"hav",
			"korall1",
			.8
		]],
		[4, [
			"hav",
			"korall0",
			.7
		]],
		[2, [
			"hav",
			"amfora",
			.9
		]],
		[2, [
			"hav",
			"stein0",
			.6
		]],
		[1, [
			"hav",
			"musling",
			.8,
			6998236,
			.35
		]]
	],
	isen: [
		[5, [
			"isen",
			"snohaug",
			.8
		]],
		[3, [
			"isen",
			"stein1",
			.6
		]],
		[3, [
			"isen",
			"istapp",
			.45
		]],
		[2, [
			"isen",
			"iskrystall",
			.5,
			8046847,
			.45
		]]
	],
	slagg: [
		[4, [
			"slagg",
			"stein0",
			.5,
			0xff6a20,
			.3
		]],
		[3, [
			"slagg",
			"pigg",
			.5
		]],
		[2, [
			"slagg",
			"barrer",
			.8
		]],
		[1, [
			"slagg",
			"digel",
			.7,
			0xff8a40,
			.7
		]],
		[1, f("toenne")]
	]
};
/** What a piece of decoration is made of. (Carpets and the frame of a stall are drawn by hand: see SOLID_DECOR.) */
function partsOf(set, piece, seed) {
	const at = (p, dx, dy, dz, yaw, size) => ({
		p,
		dx,
		dy,
		dz,
		yaw,
		size
	});
	switch (piece) {
		case "kasser": return [
			at(f("kasse"), -.3, 0, .05, .12, .95),
			at(f("kasse"), .62, 0, .12, -.3, .66),
			at(f("kasse"), -.24, .93, .02, .5, .6)
		];
		case "toenner": return [
			at(f("toenne"), -.45, 0, 0, 0, .95),
			at(f("toenne"), .5, 0, .18, 1, .88),
			at(f("toenne"), .05, 0, -.75, 2, 1)
		];
		case "teppe": return [];
		case "bod": return [at(f("kasse"), -1.1, 0, -.5, .2, .7), at(f("toenne"), 1.2, 0, -.5, .2, .75)];
		case "esse": return [
			at([
				"slagg",
				"ovn",
				1
			], 0, 0, 0, 0, .95),
			at([
				"slagg",
				"ambolt",
				1
			], 2.7, 0, 2.7, .1, .78),
			at(f("toenne"), -1.9, 0, .7, .4, .8)
		];
	}
	const list = DRESS[set][piece] ?? COMMON[piece] ?? (piece === "fakkel" ? [f("fyrfat", 1.05)] : null);
	if (!list) return [];
	const p = list[seed % list.length];
	if (piece === "krukke" && p[1] !== "stokk" && p[1] !== "barrer") return [
		at(p, -.35, 0, .1, 0, 1),
		at(p, .45, 0, -.05, 1.3, .8),
		at(p, .1, 0, .62, 2.4, .62)
	];
	return [at(p, 0, 0, 0, 0, 1)];
}
/** Boxes of what is built from boards rather than sculpted: x, z, half width, half depth, from, to. */
var SOLID_DECOR = { bod: [
	[
		0,
		.78,
		1.75,
		.45,
		0,
		1.02
	],
	[
		-1.7,
		-.9,
		.09,
		.09,
		0,
		2.9
	],
	[
		1.7,
		-.9,
		.09,
		.09,
		0,
		2.9
	],
	[
		0,
		.1,
		2,
		1.3,
		2.35,
		2.68
	]
] };
/** Plants and drifts you walk straight through. */
var SOFT = /* @__PURE__ */ new Set([
	"busk",
	"hostbusk",
	"bregne",
	"tang",
	"sandhaug",
	"snohaug",
	"rot"
]);
/** Wood and clay: one blow and it is in pieces. */
var BRITTLE = /* @__PURE__ */ new Set([
	"kasse",
	"toenne",
	"krukke",
	"urne",
	"amfora"
]);
// src/core/dungeon/outline.ts
/** Grown, not built. */
var NATURAL = /* @__PURE__ */ new Set([
	"gruve",
	"grotte",
	"skog",
	"isen",
	"slagg"
]);
/** A number 0–1 that only depends on the whole numbers given. */
function dice(a, b = 0, c = 0) {
	let h = Math.imul(a | 0, 374761393) + Math.imul(b | 0, 668265263) + Math.imul(c | 0, 0x4bf19f61) | 0;
	h = Math.imul(h ^ h >>> 13, 0x41c64e6d);
	h = Math.imul(h ^ h >>> 16, 0x85ebca77);
	return ((h ^ h >>> 15) >>> 0) / 4294967296;
}
/** Soft noise, 0–1. */
function noise(x, y, seed) {
	const i = Math.floor(x), j = Math.floor(y), u = x - i, v = y - j;
	const a = u * u * (3 - 2 * u), b = v * v * (3 - 2 * v);
	const p = dice(i, j, seed), q = dice(i + 1, j, seed), r = dice(i, j + 1, seed), s = dice(i + 1, j + 1, seed);
	return (p + (q - p) * a) * (1 - b) + (r + (s - r) * a) * b;
}
var PI = 3.141592653589793;
/** Sine without the engine's own (which may differ in the last digit). */
function sine(a) {
	let x = a - 2 * PI * Math.floor((a + PI) / (2 * PI));
	if (x > PI / 2) x = PI - x;
	if (x < -1.5707963267948966) x = -3.141592653589793 - x;
	const q = x * x;
	return x * (1 - q / 6 * (1 - q / 20 * (1 - q / 42 * (1 - q / 72 * (1 - q / 110)))));
}
var cosine = (a) => sine(a + PI / 2);
var flip = {
	N: "S",
	S: "N",
	E: "W",
	W: "E"
};
var passage = (a) => !!a.rise || a.kind === "gang";
/** Where rooms open into each other: once per pair and side. */
function portalsOf(areas) {
	const out = [];
	for (let i = 0; i < areas.length; i++) for (let j = i + 1; j < areas.length; j++) {
		const a = areas[i], b = areas[j];
		const x0 = Math.max(a.x, b.x), x1 = Math.min(a.x + a.w, b.x + b.w), y0 = Math.max(a.y, b.y), y1 = Math.min(a.y + a.h, b.y + b.h);
		let side = null;
		if (x1 - x0 >= 2.5) side = a.y + a.h === b.y ? "S" : b.y + b.h === a.y ? "N" : null;
		if (!side && y1 - y0 >= 2.5) side = a.x + a.w === b.x ? "E" : b.x + b.w === a.x ? "W" : null;
		if (!side) continue;
		const flat = side === "N" || side === "S";
		const shut = (r, s) => !!r.rise && s !== r.up && s !== flip[r.up ?? "N"];
		if (shut(a, side) || shut(b, flip[side])) continue;
		let lo = flat ? x0 : y0, hi = flat ? x1 : y1;
		const seed = (a.seed ?? i) * 31 + (b.seed ?? j) * 17;
		const built = a.steps && !!a.rise || b.steps && !!b.rise;
		const most = built ? 99 : passage(a) || passage(b) ? 6.2 + dice(seed, 1) * 1.6 : 11;
		const len = hi - lo, want = Math.min(built ? len : Math.max(3, len - 1), most);
		const slack = len - want, at = lo + slack * (.5 + (dice(seed, 2) - .5) * .85);
		lo = Math.round(at * 4) / 4;
		hi = Math.round((at + want) * 4) / 4;
		const line = side === "S" ? b.y : side === "N" ? a.y : side === "E" ? b.x : a.x;
		out.push(flat ? {
			a: i,
			b: j,
			side,
			x0: lo,
			y0: line,
			x1: hi,
			y1: line
		} : {
			a: i,
			b: j,
			side,
			x0: line,
			y0: lo,
			x1: line,
			y1: hi
		});
	}
	return out;
}
/** Value of a chain at t (from the left, or the right, where it jumps). */
function evalAt(c, t, after) {
	let i = 0;
	while (i < c.length - 1 && (after ? c[i + 1][0] <= t : c[i + 1][0] < t)) i++;
	const p = c[i], q = c[Math.min(c.length - 1, i + 1)];
	if (q[0] - p[0] < 1e-6) return q[1];
	const k = Math.max(0, Math.min(1, (t - p[0]) / (q[0] - p[0])));
	return p[1] + (q[1] - p[1]) * k;
}
/** Widens the room between t = a and b so that the wall is no further in than v. */
function open(c, a, b, v, flank, L) {
	const out = [];
	const a0 = Math.max(0, a - flank), b0 = Math.min(L, b + flank);
	for (const p of c) if (p[0] < a0 - 1e-6) out.push(p);
	if (a > 1e-6) out.push([a0, evalAt(c, a0, false)]);
	out.push([a, Math.min(v, evalAt(c, a, true))]);
	for (const p of c) if (p[0] > a + 1e-6 && p[0] < b - 1e-6 && p[1] < v) out.push(p);
	out.push([b, Math.min(v, evalAt(c, b, false))]);
	if (b < L - 1e-6) out.push([b0, evalAt(c, b0, true)]);
	for (const p of c) if (p[0] > b0 + 1e-6) out.push(p);
	return out;
}
/** Which form a room gets when nobody chose one. */
function formOf(a, natural) {
	if (a.form && a.form !== "auto") return a.form;
	if (a.rise && a.steps) return "rekt";
	const r = dice(a.seed ?? a.x * 7 + a.y * 13, 5), long = Math.max(a.w, a.h), short = Math.min(a.w, a.h);
	if (passage(a)) return natural ? "sving" : long > 13 && short >= 7 && r < .4 ? "rotunde" : r < .75 ? "knekk" : "nisjer";
	if (natural) return short < 15 ? "hule" : [
		"bukter",
		"hule",
		"kloeft",
		"bukter"
	][Math.floor(r * 4)];
	if (a.pillars) return [
		"kors",
		"aatte",
		"apsis",
		"nisjer"
	][Math.floor(r * 4)];
	if (short < 14) return [
		"aatte",
		"apsis",
		"rund",
		"spiss"
	][Math.floor(r * 4)];
	return long / short > 1.5 ? [
		"timeglass",
		"spiss",
		"apsis",
		"nisjer",
		"vinkel"
	][Math.floor(r * 5)] : [
		"rund",
		"kors",
		"aatte",
		"timeglass",
		"vinkel",
		"apsis"
	][Math.floor(r * 6)];
}
/** Walls of a form as insets from the two long sides: t along the room, then how far in. */
function sides(form, L, B, seed, mouths) {
	const same = (c) => [c, c.map((p) => [...p])];
	const m = Math.min(L, B);
	switch (form) {
		case "aatte":
		case "spiss": {
			const c = m * (form === "aatte" ? .28 : .24), d = form === "aatte" ? c : Math.min(L * .3, c * 1.7);
			return same([
				[0, c],
				[d, 0],
				[L - d, 0],
				[L, c]
			]);
		}
		case "rund": {
			const c = [], n = m > 20 ? 10 : 8;
			for (let i = 0; i <= n; i++) {
				const a = (i + .5) / (n + 1) * PI;
				c.push([L / 2 * (1 - cosine(a) / cosine(PI / 2 / (n + 1))), B / 2 * (1 - sine(a))]);
			}
			return same(c);
		}
		case "kors": {
			const a = L * .27, d = B * .22;
			return same([
				[0, d],
				[a, d],
				[a, 0],
				[L - a, 0],
				[L - a, d],
				[L, d]
			]);
		}
		case "timeglass": {
			const d = B * .2;
			return same([
				[0, 0],
				[L * .3, 0],
				[L * .42, d],
				[L * .58, d],
				[L * .7, 0],
				[L, 0]
			]);
		}
		case "apsis": {
			const r = Math.min(B / 2, L * .45), turn = dice(seed, 8) < .5, c = [[0, 0]];
			for (let i = 0; i <= 4; i++) {
				const a = i / 4.6 * (PI / 2);
				c.push([L - r + r * sine(a) / sine(4 / 4.6 * (PI / 2)), B / 2 * (1 - cosine(a))]);
			}
			return same(turn ? c.map(([t, s]) => [L - t, s]).reverse() : c);
		}
		case "nisjer": {
			const d = Math.min(1.7, B * .16), n = Math.max(1, Math.floor(L / 8.5)), c = [[0, d]];
			for (let i = 0; i < n; i++) {
				const t = (i + .5) * L / n, w = Math.min(2.2, L / n / 4);
				c.push([t - w, d], [t - w, 0], [t + w, 0], [t + w, d]);
			}
			c.push([L, d]);
			return same(c);
		}
		case "vinkel": {
			const a = L * .46, d = B * .42, cut = [
				[0, d],
				[a - 2, d],
				[a + 1, 0],
				[L, 0]
			], full = [[0, 0], [L, 0]];
			const back = dice(seed, 9) < .5 ? cut : cut.map(([t, s]) => [L - t, s]).reverse();
			return dice(seed, 10) < .5 ? [back, full] : [full, back];
		}
		case "hule":
		case "bukter":
		case "kloeft": {
			const deep = form === "hule" ? .2 : form === "bukter" ? .34 : .3, wave = form === "bukter" ? 11 : form === "kloeft" ? 15 : 17;
			const one = (k) => {
				const c = [], n = Math.max(3, Math.round(L / 3.4));
				for (let i = 0; i <= n; i++) {
					const t = i / n * L, e = Math.min(t, L - t) / Math.max(4, L * .22);
					const end = e < 1 ? (1 - Math.sqrt(1 - (1 - e) * (1 - e))) * .62 : 0;
					const w = noise(t / wave + 3, .5, seed * 3 + k), f = noise(t / 4.2, .5, seed * 3 + k + 50);
					let d = Math.max(0, w - .3) * 1.43 * deep + (f - .4) * .05;
					if (form === "kloeft") d = Math.max(0, .16 + (k ? -1 : 1) * (noise(t / wave, 2.5, seed) - .5) * .75);
					c.push([t, Math.max(0, Math.min(.72, end + d)) * (B / 2)]);
				}
				return c;
			};
			return [one(0), one(1)];
		}
		case "sving":
		case "knekk":
		case "rotunde": {
			const [p, q] = mouths;
			const c0 = (p[0] + p[1]) / 2, c1 = (q[0] + q[1]) / 2, w0 = p[1] - p[0], w1 = q[1] - q[0];
			const l = [], r = [];
			const put = (t, mid, wide) => {
				const h = Math.min(wide, B) / 2, x = Math.max(h, Math.min(B - h, mid));
				l.push([t, x - h]);
				r.push([t, B - x - h]);
			};
			put(0, c0, w0);
			if (form === "sving") {
				const n = Math.max(3, Math.round(L / 3.2)), amp = Math.max(0, B / 2 - 2.6), ph = dice(seed, 3) < .5 ? 1 : -1, turns = Math.max(.5, L / 26);
				for (let i = 1; i < n; i++) {
					const u = i / n, fade = Math.min(1, Math.min(u, 1 - u) * 4);
					const mid = c0 + (c1 - c0) * u + (B / 2 - (c0 + (c1 - c0) * u)) * .5 * fade + ph * sine(u * turns * 2 * PI) * amp * .95 * fade;
					put(u * L, mid, 4.6 + noise(u * L / 5, 1.5, seed) * 4.6);
				}
			} else if (form === "knekk") {
				const ph = dice(seed, 3) < .5 ? 1 : -1, w = Math.min(6.4, B * .7), side = ph > 0 ? B - w / 2 : w / 2;
				if (L > 9) {
					put(Math.min(3.2, L * .24), c0, w0);
					put(L * .42, side, w);
					put(L * .62, side, w);
					put(L - Math.min(3.2, L * .24), c1, w1);
				}
			} else {
				const R = Math.min(B / 2, L * .34), n = 4;
				put(L / 2 - R, c0 + (c1 - c0) * .3, Math.min(w0, w1));
				for (let i = 0; i <= n; i++) {
					const a = (i + .5) / 5 * PI;
					put(L / 2 - R * cosine(a), B / 2, Math.max(5, 2 * R * sine(a)));
				}
				put(L / 2 + R, c0 + (c1 - c0) * .7, Math.min(w0, w1));
			}
			put(L, c1, w1);
			return [l, r];
		}
		default: {
			const c = B > 9 && L > 9 ? Math.min(1.6, m * .08) : 0;
			return same(c ? [
				[0, c],
				[c, 0],
				[L - c, 0],
				[L, c]
			] : [[0, 0], [L, 0]]);
		}
	}
}
/** Outlines of all rooms, with the openings between them. */
function outlinesOf(areas, natural) {
	const portals = portalsOf(areas);
	const taken = (x, y, self, m) => areas.some((a, i) => i !== self && x > a.x - m && x < a.x + a.w + m && y > a.y - m && y < a.y + a.h + m);
	return {
		outlines: areas.map((a, i) => {
			const wild = natural && !a.open && !(a.rise && a.steps);
			const mine = portals.filter((p) => p.a === i || p.b === i).map((p) => ({
				p,
				side: p.a === i ? p.side : flip[p.side],
				other: p.a === i ? p.b : p.a
			}));
			let alongX = a.w > a.h;
			if (a.rise) alongX = a.up === "E" || a.up === "W";
			else if (passage(a)) {
				const ends = (x) => mine.filter((m) => (m.side === "E" || m.side === "W") === x).length;
				if (ends(true) !== ends(false)) alongX = ends(true) > ends(false);
			}
			const L = alongX ? a.w : a.h, B = alongX ? a.h : a.w;
			const range = (p) => p.side === "E" || p.side === "W" ? [p.y0 - a.y, p.y1 - a.y] : [p.x0 - a.x, p.x1 - a.x];
			const endOf = (s) => alongX ? s === "W" ? 0 : s === "E" ? 1 : -1 : s === "N" ? 0 : s === "S" ? 1 : -1;
			const mouth = (e) => {
				const all = mine.filter((m) => endOf(m.side) === e).map((m) => range(m.p));
				return all.length ? [Math.min(...all.map((r) => r[0])), Math.max(...all.map((r) => r[1]))] : [B / 2 - Math.min(2.5, B / 2), B / 2 + Math.min(2.5, B / 2)];
			};
			const seed = a.seed ?? i;
			let form = formOf(a, natural);
			if (L < 6 || B < 6) form = passage(a) && natural && L >= 6 ? "sving" : "rekt";
			const mouths = [mouth(0), mouth(1)];
			let [l, r] = sides(form, L, B, seed, mouths);
			const flank = wild ? 1.6 : 0;
			for (const m of mine) {
				const e = endOf(m.side), [lo, hi] = range(m.p);
				if (e >= 0) {
					const d = Math.min(2.4, L / 3), t0 = e ? L - d : 0, t1 = e ? L : d;
					l = open(l, t0, t1, lo, wild ? 2 : 0, L);
					r = open(r, t0, t1, B - hi, wild ? 2 : 0, L);
				} else if (m.side === "N" || m.side === "W") l = open(l, lo, hi, 0, flank, L);
				else r = open(r, lo, hi, 0, flank, L);
			}
			const least = Math.min(B, 4.2);
			for (const c of [l, r]) for (const p of c) {
				const o = evalAt(c === l ? r : l, p[0], true), over = p[1] + o - (B - least);
				if (over > 0) p[1] = Math.max(0, p[1] - over);
			}
			const world = [...l.map(([t, s]) => [t, s]), ...r.slice().reverse().map(([t, s]) => [t, B - s])].map(([t, s]) => alongX ? [a.x + t, a.y + s] : [a.x + s, a.y + t]);
			const round = (v) => Math.round(v * 100) / 100;
			let pts = [];
			for (const p of world) {
				const q = [round(p[0]), round(p[1])], last = pts[pts.length - 1];
				if (!last || Math.abs(last[0] - q[0]) + Math.abs(last[1] - q[1]) > .05) pts.push(q);
			}
			if (pts.length > 1) {
				const f = pts[0], e = pts[pts.length - 1];
				if (Math.abs(f[0] - e[0]) + Math.abs(f[1] - e[1]) <= .05) pts.pop();
			}
			if (pts.reduce((n, p, k) => {
				const q = pts[(k + 1) % pts.length];
				return n + p[0] * q[1] - q[0] * p[1];
			}, 0) < 0) pts = pts.reverse();
			const edges = [];
			const add = (x0, y0, x1, y1, other, cleft) => {
				const len = Math.sqrt((x1 - x0) * (x1 - x0) + (y1 - y0) * (y1 - y0));
				if (len < .02) return;
				edges.push({
					x0,
					y0,
					x1,
					y1,
					nx: -(y1 - y0) / len,
					ny: (x1 - x0) / len,
					area: i,
					other,
					...cleft ? { cleft } : {}
				});
			};
			pts.forEach((p, k) => {
				const q = pts[(k + 1) % pts.length];
				const onX = Math.abs(p[0] - q[0]) < .011, onY = Math.abs(p[1] - q[1]) < .011;
				const cuts = mine.filter(({ p: o }) => o.side === "E" || o.side === "W" ? onX && Math.abs(p[0] - o.x0) < .011 && Math.min(p[1], q[1]) <= o.y0 + .02 && Math.max(p[1], q[1]) >= o.y1 - .02 : onY && Math.abs(p[1] - o.y0) < .011 && Math.min(p[0], q[0]) <= o.x0 + .02 && Math.max(p[0], q[0]) >= o.x1 - .02);
				const s = onX ? Math.sign(q[1] - p[1]) : Math.sign(q[0] - p[0]);
				cuts.sort((u, v) => ((onX ? u.p.y0 : u.p.x0) - (onX ? v.p.y0 : v.p.x0)) * s);
				let [cx, cy] = p;
				for (const { p: o, other } of cuts) {
					const f = s > 0 ? [o.x0, o.y0] : [o.x1, o.y1], e = s > 0 ? [o.x1, o.y1] : [o.x0, o.y0];
					add(cx, cy, f[0], f[1], -1);
					add(f[0], f[1], e[0], e[1], other);
					[cx, cy] = e;
				}
				if (cuts.length || !wild) {
					wallPiece(cx, cy, q[0], q[1]);
					return;
				}
				const len = Math.sqrt((q[0] - p[0]) ** 2 + (q[1] - p[1]) ** 2), n = Math.max(1, Math.round(len / 3.6));
				let px = cx, py = cy;
				for (let j = 1; j <= n; j++) {
					const u = j / n, out = j === n ? 0 : dice(seed, k, j) * .75, nx = -(q[1] - p[1]) / len, ny = (q[0] - p[0]) / len;
					const x = p[0] + (q[0] - p[0]) * u + nx * out, y = p[1] + (q[1] - p[1]) * u + ny * out;
					wallPiece(px, py, round(x), round(y));
					px = round(x);
					py = round(y);
				}
			});
			/** A length of wall; now and then a cleft runs into it, too narrow for anyone. */
			function wallPiece(x0, y0, x1, y1) {
				const dx = x1 - x0, dy = y1 - y0, len = Math.sqrt(dx * dx + dy * dy);
				const key = dice(Math.round(x0 * 7 + x1 * 3), Math.round(y0 * 7 + y1 * 3), 77);
				if (len < (wild ? 2.6 : 4.5) || a.open || a.rise && a.steps || key > (wild ? .2 : .13)) {
					add(x0, y0, x1, y1, -1);
					return;
				}
				const ux = dx / len, uy = dy / len, at = len * (.35 + .3 * dice(Math.round(x0 * 5), Math.round(y1 * 5), 78));
				const half = .27, deep = wild ? 1.5 + key * 7 : 1.1;
				const bx = x0 + ux * at + uy * (deep + 1.2), by = y0 + uy * at - ux * (deep + 1.2);
				if (taken(bx, by, i, 1.5)) {
					add(x0, y0, x1, y1, -1);
					return;
				}
				const f = (s, d) => [round(x0 + ux * (at + s) + uy * d), round(y0 + uy * (at + s) - ux * d)];
				const lean = wild ? (key * 5 - .5) * 1.4 : 0;
				const path = wild ? [
					f(-.27, 0),
					f(-.27 * .8 + lean * .5, deep * .55),
					f(lean, deep),
					f(half * .9 + lean * .5, deep * .5),
					f(half, 0)
				] : [
					f(-.27, 0),
					f(-.27, deep),
					f(half, deep),
					f(half, 0)
				];
				let from = [x0, y0];
				path.forEach((p, n) => {
					add(from[0], from[1], p[0], p[1], -1, n > 0 ? [-uy, ux] : void 0);
					from = p;
				});
				add(from[0], from[1], x1, y1, -1);
			}
			return {
				form,
				edges,
				pts: edges.map((e) => [e.x0, e.y0])
			};
		}),
		portals
	};
}
/** Is a point inside a loop? */
function insideLoop(pts, x, y) {
	let on = false;
	for (let i = 0, j = pts.length - 1; i < pts.length; j = i++) {
		const a = pts[i], b = pts[j];
		if (a[1] > y !== b[1] > y && x < (b[0] - a[0]) * (y - a[1]) / (b[1] - a[1]) + a[0]) on = !on;
	}
	return on;
}
// src/core/dungeon/solids.ts
var SOLIDS = {
	"felles/barrikade": [[
		0,
		.06,
		.54,
		.12,
		0,
		0,
		1.15
	]],
	"felles/benk": [[
		0,
		-.06,
		.84,
		.18,
		0,
		0,
		.46
	]],
	"felles/bord": [[
		0,
		0,
		1.02,
		.48,
		0,
		0,
		.84
	]],
	"felles/flammehode": [[
		0,
		.06,
		.36,
		.48,
		0,
		0,
		.79
	]],
	"felles/fyrfat": [[
		0,
		0,
		.52,
		0,
		0,
		0,
		1.01
	]],
	"felles/gullhaug": [[
		.42,
		0,
		.1,
		0,
		0,
		0,
		.39
	]],
	"felles/hamster": [[
		-.02,
		.08,
		.16,
		.15,
		66,
		0,
		.35
	]],
	"felles/hjul": [[
		.03,
		0,
		.45,
		.24,
		0,
		0,
		.49
	]],
	"felles/hodeskaller": [[
		.01,
		-.04,
		.27,
		.21,
		30,
		0,
		.52
	]],
	"felles/kasse": [[
		0,
		0,
		.54,
		.54,
		0,
		0,
		.95
	]],
	"felles/kiste": [[
		0,
		.03,
		.84,
		.57,
		0,
		0,
		.58
	]],
	"felles/krukke": [[
		0,
		0,
		.34,
		0,
		0,
		0,
		.77
	]],
	"felles/krutt": [[
		0,
		0,
		.49,
		0,
		0,
		0,
		1.02
	]],
	"felles/lokk": [[
		0,
		.48,
		.78,
		.42,
		0,
		0,
		.41
	]],
	"felles/lykt": [[
		.02,
		.11,
		.18,
		.12,
		78,
		0,
		.4
	]],
	"felles/pigger": [[
		0,
		0,
		.27,
		0,
		0,
		0,
		.62
	]],
	"felles/pilhode": [[
		0,
		0,
		.36,
		.36,
		0,
		0,
		1.06
	]],
	"felles/toenne": [[
		.03,
		0,
		.49,
		0,
		0,
		0,
		1.08
	]],
	"felles/vaapen": [[
		0,
		.07,
		.66,
		.17,
		0,
		0,
		1.1
	]],
	"grotte/bregne": [[
		.03,
		-.06,
		.69,
		0,
		0,
		0,
		.42
	]],
	"grotte/dryppstein": [
		[
			-.12,
			.09,
			.57,
			.52,
			66,
			0,
			.53
		],
		[
			.05,
			.06,
			.51,
			.24,
			36,
			.53,
			1.2
		],
		[
			-.45,
			.39,
			.09,
			0,
			0,
			.53,
			1.11
		],
		[
			-.03,
			-.6,
			.11,
			0,
			0,
			.53,
			1.2
		],
		[
			.03,
			.03,
			.13,
			0,
			0,
			1.2,
			2.1
		]
	],
	"grotte/krystall": [[
		.05,
		-.05,
		.51,
		.61,
		12,
		0,
		.52
	], [
		.06,
		0,
		.28,
		0,
		0,
		.52,
		1.64
	]],
	"grotte/rot": [[
		-.28,
		.01,
		.42,
		1.2,
		84,
		0,
		.57
	], [
		-.33,
		.13,
		.13,
		.31,
		66,
		.57,
		1.05
	]],
	"grotte/sopper": [[
		.03,
		0,
		.68,
		0,
		0,
		0,
		1.24
	]],
	"grotte/statue": [
		[
			0,
			0,
			.78,
			.78,
			0,
			0,
			.49
		],
		[
			0,
			.12,
			.54,
			0,
			0,
			.49,
			1.33
		],
		[
			.01,
			.01,
			.59,
			.33,
			12,
			1.33,
			2.99
		]
	],
	"grotte/stein0": [[
		.03,
		.17,
		.8,
		.89,
		54,
		0,
		1.03
	]],
	"grotte/stein1": [[
		.03,
		.03,
		.92,
		0,
		0,
		0,
		.64
	], [
		.12,
		.15,
		.25,
		.27,
		18,
		.64,
		1.17
	]],
	"grotte/storsopp": [
		[
			-.24,
			-.25,
			1,
			1.67,
			18,
			0,
			1.64
		],
		[
			-.06,
			-.81,
			1.1,
			0,
			0,
			1.64,
			2.53
		],
		[
			.03,
			-1.47,
			1.01,
			.26,
			6,
			2.53,
			3.34
		]
	],
	"grotte/storsopp_": [
		[
			-.38,
			-.26,
			.75,
			1.51,
			18,
			0,
			1.62
		],
		[
			-.06,
			-.78,
			1.07,
			0,
			0,
			1.62,
			2.52
		],
		[
			.01,
			-1.49,
			.84,
			.2,
			6,
			2.52,
			3.34
		]
	],
	"gruve/dryppstein": [
		[
			.14,
			.1,
			.53,
			.54,
			24,
			0,
			.52
		],
		[
			-.06,
			.06,
			.23,
			0,
			0,
			.52,
			1.15
		],
		[
			.39,
			.51,
			.13,
			0,
			0,
			.52,
			1.15
		],
		[
			-.09,
			.09,
			.13,
			0,
			0,
			1.15,
			2.04
		]
	],
	"gruve/hakke": [[
		.09,
		0,
		.57,
		.43,
		6,
		0,
		.43
	], [
		.51,
		-.06,
		.1,
		.33,
		48,
		.43,
		1.33
	]],
	"gruve/krystall": [
		[
			-.1,
			.09,
			.59,
			.62,
			60,
			0,
			.53
		],
		[
			-.22,
			.89,
			.08,
			.11,
			0,
			.53,
			1.09
		],
		[
			.16,
			-.03,
			.24,
			.34,
			84,
			.53,
			1.09
		],
		[
			.39,
			.49,
			.09,
			.11,
			0,
			.53,
			1.09
		],
		[
			.09,
			0,
			.13,
			0,
			0,
			1.09,
			1.71
		]
	],
	"gruve/statue": [
		[
			0,
			0,
			.78,
			.78,
			0,
			0,
			.47
		],
		[
			0,
			.14,
			.78,
			.52,
			18,
			.47,
			1.4
		],
		[
			0,
			.15,
			.52,
			0,
			0,
			1.4,
			2.33
		]
	],
	"gruve/stein0": [[
		-.03,
		0,
		.93,
		0,
		0,
		0,
		.7
	], [
		.22,
		.17,
		.22,
		.38,
		54,
		.7,
		1.28
	]],
	"gruve/stein1": [[
		.12,
		-.1,
		.83,
		.82,
		6,
		0,
		.98
	]],
	"gruve/vogn": [[
		0,
		0,
		.84,
		.54,
		0,
		0,
		1.11
	]],
	"hav/amfora": [[
		.16,
		.38,
		.32,
		.37,
		12,
		0,
		.73
	]],
	"hav/anker": [
		[
			-.04,
			.21,
			.27,
			.87,
			84,
			0,
			.55
		],
		[
			-.33,
			.4,
			.19,
			.39,
			72,
			.55,
			1.29
		],
		[
			.81,
			.28,
			.15,
			.1,
			0,
			.55,
			1.24
		],
		[
			-.24,
			.43,
			.33,
			.11,
			0,
			1.29,
			2.02
		]
	],
	"hav/korall0": [[
		-.31,
		.02,
		.58,
		.4,
		42,
		0,
		1.54
	]],
	"hav/korall1": [[
		.04,
		.1,
		.63,
		.41,
		24,
		0,
		.62
	]],
	"hav/musling": [[
		0,
		-.06,
		.66,
		.6,
		0,
		0,
		.32
	], [
		0,
		-.34,
		.54,
		.16,
		0,
		.32,
		1
	]],
	"hav/ribbein": [
		[
			-.09,
			0,
			1.59,
			1.08,
			0,
			0,
			.5
		],
		[
			-1.35,
			-.99,
			.13,
			0,
			0,
			.5,
			1.31
		],
		[
			-1.35,
			.96,
			.16,
			0,
			0,
			.5,
			1.31
		],
		[
			-.71,
			-.95,
			.15,
			.19,
			18,
			.5,
			1.31
		],
		[
			-.69,
			.96,
			.15,
			.18,
			0,
			.5,
			1.31
		],
		[
			-.04,
			-.87,
			.15,
			.25,
			12,
			.5,
			1.31
		],
		[
			-.05,
			.88,
			.25,
			.15,
			78,
			.5,
			1.31
		]
	],
	"hav/soyle": [[
		0,
		0,
		.4,
		0,
		0,
		0,
		.99
	]],
	"hav/statue": [
		[
			0,
			0,
			.9,
			.9,
			0,
			0,
			.54
		],
		[
			.13,
			-.01,
			.47,
			.64,
			78,
			.54,
			1.25
		],
		[
			-.09,
			0,
			.52,
			0,
			0,
			1.25,
			1.98
		],
		[
			.9,
			.45,
			.07,
			0,
			0,
			1.25,
			1.98
		],
		[
			-.5,
			.01,
			.1,
			.19,
			0,
			1.98,
			2.95
		],
		[
			.32,
			.03,
			.1,
			.28,
			0,
			1.98,
			2.94
		],
		[
			.9,
			.45,
			.07,
			0,
			0,
			1.98,
			2.95
		]
	],
	"hav/stein0": [[
		-.08,
		-.01,
		.94,
		.8,
		84,
		0,
		.67
	], [
		.01,
		.11,
		.22,
		.55,
		78,
		.67,
		1.23
	]],
	"hav/stein1": [[
		-.09,
		-.09,
		.9,
		0,
		0,
		0,
		.7
	], [
		-.02,
		-.18,
		.2,
		.61,
		78,
		.7,
		1.25
	]],
	"hav/tang": [
		[
			-.05,
			.03,
			.76,
			.71,
			36,
			0,
			1.14
		],
		[
			.01,
			.11,
			.69,
			.53,
			18,
			1.14,
			1.81
		],
		[
			-.53,
			.3,
			.12,
			.26,
			48,
			1.81,
			2.42
		],
		[
			-.12,
			-.38,
			.17,
			.06,
			18,
			1.81,
			2.42
		],
		[
			.53,
			-.15,
			.17,
			.09,
			0,
			1.81,
			2.42
		],
		[
			-.5,
			.32,
			.09,
			.24,
			36,
			2.42,
			3.22
		]
	],
	"isen/iskrystall": [
		[
			-.03,
			-.01,
			.69,
			.68,
			54,
			0,
			.52
		],
		[
			-.99,
			-.18,
			.07,
			0,
			0,
			.52,
			1.03
		],
		[
			0,
			.24,
			.25,
			.51,
			18,
			.52,
			1.19
		],
		[
			.09,
			-.93,
			.06,
			0,
			0,
			.52,
			1.03
		],
		[
			.09,
			0,
			.21,
			0,
			0,
			1.19,
			1.81
		]
	],
	"isen/istapp": [
		[
			-.08,
			-.02,
			.62,
			.67,
			60,
			0,
			.45
		],
		[
			-.63,
			-.18,
			.13,
			0,
			0,
			.45,
			1.07
		],
		[
			0,
			.15,
			.37,
			.22,
			66,
			.45,
			1.07
		],
		[
			.09,
			-.72,
			.13,
			0,
			0,
			.45,
			1.07
		],
		[
			-.09,
			.03,
			.13,
			0,
			0,
			1.07,
			2.07
		]
	],
	"isen/runestein": [
		[
			.03,
			-.03,
			.57,
			.33,
			0,
			0,
			1.53
		],
		[
			.14,
			-.3,
			.32,
			.06,
			0,
			1.53,
			2.18
		],
		[
			.18,
			.14,
			.05,
			.29,
			84,
			1.53,
			2.14
		]
	],
	"isen/snogran": [
		[
			-.03,
			.03,
			.51,
			0,
			0,
			0,
			1.68
		],
		[
			.03,
			0,
			.43,
			0,
			0,
			1.68,
			2.78
		],
		[
			.03,
			0,
			.43,
			0,
			0,
			2.78,
			6
		]
	],
	"isen/snogran_": [[
		0,
		-.01,
		.49,
		.47,
		54,
		0,
		1.56
	], [
		.01,
		-.08,
		.4,
		.4,
		78,
		1.56,
		6
	]],
	"isen/snohaug": [[
		0,
		.03,
		1.02,
		.69,
		0,
		0,
		.44
	]],
	"isen/soyle": [[
		0,
		0,
		.36,
		.36,
		0,
		0,
		.98
	]],
	"isen/statue": [
		[
			0,
			.18,
			.95,
			0,
			0,
			0,
			.53
		],
		[
			0,
			.18,
			.91,
			0,
			0,
			.53,
			1.44
		],
		[
			0,
			0,
			.89,
			0,
			0,
			1.44,
			2.14
		]
	],
	"isen/stein0": [[
		-.06,
		-.15,
		.92,
		0,
		0,
		0,
		.71
	], [
		.17,
		.03,
		.28,
		.55,
		36,
		.71,
		1.31
	]],
	"isen/stein1": [[
		-.06,
		.06,
		1.04,
		0,
		0,
		0,
		.75
	], [
		-.28,
		-.27,
		.25,
		.46,
		54,
		.75,
		1.31
	]],
	"krypt/gargoyle": [[
		0,
		0,
		.54,
		.54,
		0,
		0,
		.6
	], [
		0,
		0,
		.64,
		0,
		0,
		.6,
		1.54
	]],
	"krypt/gravkiste": [[
		.05,
		.04,
		1.17,
		.62,
		84,
		0,
		.88
	]],
	"krypt/gravstein": [[
		-.03,
		-.03,
		.42,
		.21,
		0,
		0,
		1.23
	]],
	"krypt/skallepilar": [[
		0,
		0,
		.48,
		.48,
		0,
		0,
		2.45
	]],
	"krypt/statue": [
		[
			0,
			0,
			.84,
			.84,
			0,
			0,
			.51
		],
		[
			0,
			0,
			.48,
			0,
			0,
			.51,
			2.23
		],
		[
			0,
			-.12,
			.48,
			.36,
			0,
			2.23,
			2.83
		],
		[
			-.01,
			-.28,
			.23,
			.08,
			0,
			2.83,
			3.52
		]
	],
	"krypt/urne": [[
		0,
		0,
		.4,
		0,
		0,
		0,
		.98
	]],
	"pyramide/blokker": [[
		.08,
		.15,
		1.03,
		.55,
		6,
		0,
		.52
	], [
		-.11,
		-.04,
		.41,
		.35,
		18,
		.52,
		1.21
	]],
	"pyramide/fat": [[
		-.03,
		.03,
		.55,
		0,
		0,
		0,
		1.17
	]],
	"pyramide/krukke": [[
		0,
		0,
		.4,
		0,
		0,
		0,
		.63
	], [
		0,
		0,
		.18,
		0,
		0,
		.63,
		1.18
	]],
	"pyramide/obelisk": [
		[
			0,
			0,
			.96,
			.96,
			0,
			0,
			.74
		],
		[
			0,
			0,
			.54,
			.54,
			0,
			.74,
			1.6
		],
		[
			0,
			0,
			.48,
			.48,
			0,
			1.6,
			2.83
		],
		[
			0,
			.45,
			.17,
			.03,
			0,
			2.83,
			4.3
		]
	],
	"pyramide/palme": [[
		.15,
		0,
		.5,
		0,
		0,
		0,
		1.13
	], [
		.27,
		0,
		.38,
		0,
		0,
		1.13,
		6
	]],
	"pyramide/palme_": [[
		.21,
		-.03,
		.43,
		0,
		0,
		0,
		1.01
	], [
		.27,
		.03,
		.38,
		0,
		0,
		1.01,
		6
	]],
	"pyramide/sandhaug": [[
		.05,
		.02,
		.7,
		.99,
		84,
		0,
		.44
	]],
	"pyramide/sarkofag": [[
		0,
		0,
		.48,
		1.2,
		0,
		0,
		.93
	]],
	"pyramide/soyle": [[
		0,
		0,
		.4,
		0,
		0,
		0,
		.99
	]],
	"pyramide/statue": [
		[
			0,
			0,
			.84,
			.96,
			0,
			0,
			.48
		],
		[
			0,
			-.12,
			.66,
			.78,
			0,
			.48,
			1.7
		],
		[
			0,
			-.48,
			.66,
			.42,
			0,
			1.7,
			2.53
		],
		[
			.24,
			.27,
			.07,
			0,
			0,
			1.7,
			2.42
		],
		[
			0,
			-.51,
			.27,
			.09,
			0,
			2.53,
			3.14
		]
	],
	"skog/bregne": [[
		-.03,
		-.06,
		.75,
		.72,
		0,
		0,
		.52
	]],
	"skog/busk": [[
		0,
		0,
		.83,
		0,
		0,
		0,
		.75
	]],
	"skog/eik": [
		[
			.15,
			.03,
			1.21,
			0,
			0,
			0,
			.5
		],
		[
			.24,
			.12,
			.89,
			0,
			0,
			.5,
			1.19
		],
		[
			.24,
			.15,
			.79,
			0,
			0,
			1.19,
			6
		]
	],
	"skog/eik_": [
		[
			.09,
			.06,
			1.17,
			0,
			0,
			0,
			.52
		],
		[
			.21,
			.06,
			.88,
			0,
			0,
			.52,
			1.2
		],
		[
			.24,
			.18,
			.71,
			0,
			0,
			1.2,
			6
		]
	],
	"skog/gran": [
		[
			.03,
			0,
			.5,
			0,
			0,
			0,
			1.74
		],
		[
			.03,
			0,
			.44,
			0,
			0,
			1.74,
			3.78
		],
		[
			.1,
			-.33,
			.35,
			.11,
			18,
			3.78,
			6
		]
	],
	"skog/gran_": [
		[
			0,
			.03,
			.52,
			0,
			0,
			0,
			1.02
		],
		[
			.03,
			0,
			.43,
			0,
			0,
			1.02,
			1.69
		],
		[
			.03,
			.02,
			.39,
			.41,
			0,
			1.69,
			6
		]
	],
	"skog/host": [
		[
			-.06,
			.03,
			1.08,
			0,
			0,
			0,
			.49
		],
		[
			-.3,
			.09,
			.79,
			0,
			0,
			.49,
			1.34
		],
		[
			-.24,
			.18,
			.72,
			0,
			0,
			1.34,
			6
		]
	],
	"skog/host_": [
		[
			-.15,
			0,
			1.01,
			0,
			0,
			0,
			.48
		],
		[
			-.3,
			.09,
			.73,
			0,
			0,
			.48,
			1.35
		],
		[
			-.24,
			.18,
			.66,
			0,
			0,
			1.35,
			6
		]
	],
	"skog/hostbusk": [[
		0,
		0,
		.73,
		0,
		0,
		0,
		.67
	]],
	"skog/lyktestolpe": [[
		.06,
		0,
		.18,
		0,
		0,
		0,
		1.66
	], [
		0,
		0,
		.13,
		0,
		0,
		1.66,
		2.83
	]],
	"skog/ruin": [
		[
			.66,
			.03,
			1.26,
			.57,
			0,
			0,
			.52
		],
		[
			-.03,
			.03,
			.57,
			.57,
			0,
			.52,
			1.6
		],
		[
			-.03,
			.03,
			.57,
			.57,
			0,
			1.6,
			2.12
		],
		[
			-.03,
			0,
			.57,
			.54,
			0,
			2.12,
			3.12
		]
	],
	"skog/runestein": [
		[
			0,
			-.03,
			.54,
			.33,
			0,
			0,
			1.55
		],
		[
			-.06,
			-.3,
			.28,
			.06,
			0,
			1.55,
			2.23
		],
		[
			-.06,
			.21,
			.28,
			.09,
			0,
			1.55,
			2.22
		]
	],
	"skog/statue": [[
		0,
		-.03,
		.84,
		.87,
		0,
		0,
		.52
	], [
		.01,
		-.16,
		.78,
		.41,
		84,
		.52,
		1.69
	]],
	"skog/stein0": [[
		.06,
		.12,
		.8,
		0,
		0,
		0,
		.94
	]],
	"skog/stein1": [[
		-.11,
		.03,
		.68,
		.78,
		48,
		0,
		.56
	], [
		-.15,
		-.08,
		.22,
		.22,
		72,
		.56,
		1.08
	]],
	"skog/stokk": [[
		-.06,
		.06,
		1.8,
		.48,
		0,
		0,
		.78
	]],
	"skog/stubbe": [[
		0,
		0,
		.42,
		0,
		0,
		0,
		.66
	]],
	"slagg/ambolt": [[
		-.04,
		-.01,
		.41,
		.39,
		36,
		0,
		.51
	], [
		-.03,
		-.02,
		.38,
		.16,
		6,
		.51,
		1.09
	]],
	"slagg/digel": [[
		0,
		0,
		.61,
		0,
		0,
		0,
		2.14
	]],
	"slagg/kjetting": [[
		0,
		0,
		.16,
		0,
		0,
		0,
		2.54
	]],
	"slagg/ovn": [[
		0,
		.03,
		1.3,
		0,
		0,
		0,
		.99
	], [
		0,
		0,
		1.13,
		0,
		0,
		.99,
		1.84
	]],
	"slagg/pigg": [
		[
			-.14,
			.01,
			.62,
			.59,
			66,
			0,
			.51
		],
		[
			-.09,
			-.24,
			.27,
			.48,
			0,
			.51,
			1.13
		],
		[
			.33,
			.39,
			.06,
			0,
			0,
			.51,
			1.12
		],
		[
			-.12,
			-.06,
			.18,
			0,
			0,
			1.13,
			1.7
		],
		[
			.03,
			-.63,
			.09,
			0,
			0,
			1.13,
			1.7
		],
		[
			-.23,
			-.1,
			.08,
			.14,
			12,
			1.7,
			2.39
		]
	],
	"slagg/soyle": [[
		0,
		0,
		.36,
		.36,
		0,
		0,
		.98
	]],
	"slagg/statue": [
		[
			0,
			0,
			.9,
			.9,
			0,
			0,
			.54
		],
		[
			-.03,
			.08,
			.43,
			.43,
			36,
			.54,
			1.42
		],
		[
			-.01,
			.05,
			.41,
			.41,
			42,
			1.42,
			2.67
		]
	],
	"slagg/stein0": [[
		-.04,
		.07,
		.78,
		.87,
		78,
		0,
		.65
	], [
		.25,
		.25,
		.16,
		.38,
		72,
		.65,
		1.14
	]],
	"slagg/stein1": [[
		-.05,
		.03,
		.95,
		.74,
		6,
		0,
		1.04
	]],
	"solkloster/klokke": [
		[
			0,
			0,
			.77,
			0,
			0,
			0,
			1.08
		],
		[
			-1.01,
			-0,
			.23,
			.18,
			78,
			1.08,
			1.95
		],
		[
			.03,
			0,
			.44,
			0,
			0,
			1.08,
			1.95
		],
		[
			1.01,
			-.01,
			.23,
			.19,
			78,
			1.08,
			1.95
		],
		[
			-1.01,
			-0,
			.23,
			.18,
			78,
			1.95,
			2.64
		],
		[
			-.31,
			0,
			.11,
			.24,
			0,
			1.95,
			2.64
		],
		[
			.34,
			0,
			.14,
			.24,
			0,
			1.95,
			2.64
		]
	],
	"solkloster/lysestake": [[
		.01,
		-.02,
		.41,
		.38,
		0,
		0,
		1.04
	]],
	"solkloster/pult": [[
		0,
		.03,
		.48,
		.33,
		0,
		0,
		1.31
	]],
	"solkloster/ruin": [[
		.57,
		.31,
		1.18,
		.57,
		30,
		0,
		.66
	], [
		.03,
		0,
		.53,
		0,
		0,
		.66,
		1.79
	]],
	"solkloster/statue": [
		[
			0,
			0,
			.78,
			.78,
			0,
			0,
			.49
		],
		[
			0,
			.21,
			.42,
			.57,
			0,
			.49,
			1.85
		],
		[
			-.01,
			.01,
			.3,
			.41,
			84,
			1.85,
			2.68
		],
		[
			.04,
			-.25,
			.26,
			.11,
			6,
			2.68,
			3.76
		]
	]
};
// src/core/dungeon/relief.ts
var POOL = {
	grotte: "water",
	skog: "water",
	isen: "ice",
	slagg: "lava"
};
var POOL_BED = .8;
/** Trees: how thick the trunk is where you walk into it. */
var TRUNK = {
	eik: .42,
	host: .42,
	gran: .34,
	snogran: .34
};
var cache = /* @__PURE__ */ new WeakMap();
function reliefOf(L, W, H) {
	const known = cache.get(L);
	if (known && known.width === W && known.height === H) return known;
	const r = build(L, W, H);
	cache.set(L, r);
	return r;
}
/** Metres from a point to a stretch of wall. */
function toEdge(e, x, y) {
	const dx = e.x1 - e.x0, dy = e.y1 - e.y0, q = dx * dx + dy * dy;
	const t = q > 0 ? Math.max(0, Math.min(1, ((x - e.x0) * dx + (y - e.y0) * dy) / q)) : 0;
	const ax = x - e.x0 - dx * t, ay = y - e.y0 - dy * t;
	return Math.sqrt(ax * ax + ay * ay);
}
function build(L, W, H) {
	const areas = L.areas, set = L.look ?? "solkloster", natural = NATURAL.has(set);
	const { outlines, portals } = outlinesOf(areas, natural);
	const own = new Int16Array(W * H).fill(-1), pool = new Int16Array(W * H).fill(-1);
	areas.forEach((a, i) => {
		const pts = outlines[i].pts;
		for (let y = Math.max(0, a.y - 1); y < Math.min(H, a.y + a.h + 1); y++) for (let x = Math.max(0, a.x - 1); x < Math.min(W, a.x + a.w + 1); x++) if (insideLoop(pts, x + .5, y + .5)) own[y * W + x] = i;
	});
	const CELL = 2, CW = Math.ceil(W / CELL) + 1;
	const wallBin = /* @__PURE__ */ new Map();
	const cells = (x0, y0, x1, y1, m, fn) => {
		for (let j = Math.floor((Math.min(y0, y1) - m) / CELL); j <= Math.floor((Math.max(y0, y1) + m) / CELL); j++) for (let i = Math.floor((Math.min(x0, x1) - m) / CELL); i <= Math.floor((Math.max(x0, x1) + m) / CELL); i++) fn(j * CW + i);
	};
	for (const o of outlines) for (const e of o.edges) if (e.other < 0) cells(e.x0, e.y0, e.x1, e.y1, 1.6, (k) => {
		const l = wallBin.get(k);
		if (l) l.push(e);
		else wallBin.set(k, [e]);
	});
	const NOTHING = [];
	const wallsAt = (tx, ty) => wallBin.get(Math.floor(ty / CELL) * CW + Math.floor(tx / CELL)) ?? NOTHING;
	const far = new Float32Array((W + 1) * (H + 1)).fill(0), FAR = 9;
	areas.forEach((a, i) => {
		const o = outlines[i], w = o.edges.filter((e) => e.other < 0);
		for (let y = a.y; y <= a.y + a.h; y++) for (let x = a.x; x <= a.x + a.w; x++) {
			if (x < 0 || y < 0 || x > W || y > H) continue;
			if (!insideLoop(o.pts, x + .001, y + .001)) continue;
			let d = FAR;
			for (const e of w) {
				const q = toEdge(e, x, y);
				if (q < d) d = q;
			}
			const k = y * (W + 1) + x;
			if (d > far[k]) far[k] = d;
		}
	});
	const farAt = (x, y) => {
		const i = Math.max(0, Math.min(W - 1, Math.floor(x))), j = Math.max(0, Math.min(H - 1, Math.floor(y))), u = x - i, v = y - j;
		const a = far[j * (W + 1) + i], b = far[j * (W + 1) + i + 1], c = far[(j + 1) * (W + 1) + i], d = far[(j + 1) * (W + 1) + i + 1];
		return (a + (b - a) * u) * (1 - v) + (c + (d - c) * u) * v;
	};
	const spots = [[
		L.start.x,
		L.start.y,
		5
	], [
		L.vault.x,
		L.vault.y,
		4.5
	]];
	for (const p of L.placements) spots.push([
		p.tile.x,
		p.tile.y,
		p.kind === "trap" ? 2.6 : 2.4
	]);
	for (const p of L.decor ?? []) spots.push([
		p.tile.x,
		p.tile.y,
		2.2
	]);
	for (const p of L.pillars ?? []) spots.push([
		p.x + .5,
		p.y + .5,
		3
	]);
	for (const f of L.folk ?? []) spots.push([
		f.x - .5,
		f.y - .5,
		2.6
	]);
	const doors = portals.map((p) => [
		(p.x0 + p.x1) / 2,
		(p.y0 + p.y1) / 2,
		Math.max(p.x1 - p.x0, p.y1 - p.y0) / 2 + 2.6
	]);
	const clearOf = (x, y, m, withDoors = true) => {
		for (const [sx, sy, r] of spots) if ((sx + .5 - x) * (sx + .5 - x) + (sy + .5 - y) * (sy + .5 - y) < (r + m) * (r + m)) return false;
		if (withDoors) {
			for (const [sx, sy, r] of doors) if ((sx - x) * (sx - x) + (sy - y) * (sy - y) < (r + m) * (r + m)) return false;
		}
		return true;
	};
	const poolKind = POOL[set] ?? null;
	if (poolKind) areas.forEach((a, i) => {
		if (a.rise || a.open || a.kind === "gang" || Math.min(a.w, a.h) < 16) return;
		const seed = a.seed ?? i, tiles = [];
		const most = a.kind === "bossrom" ? .62 : .55;
		for (let y = a.y; y < a.y + a.h; y++) for (let x = a.x; x < a.x + a.w; x++) {
			if (own[y * W + x] !== i || !clearOf(x + .5, y + .5, .4)) continue;
			const n = noise(x / 7.5 + 11, y / 7.5, seed + 900) * .8 + noise(x / 3.1, y / 3.1, seed + 901) * .2, near = Math.max(0, 1 - farAt(x + .5, y + .5) / 7);
			const mid = a.kind === "bossrom" ? Math.max(0, 1 - (((x - a.x - a.w / 2) / (a.w / 2)) ** 2 + ((y - a.y - a.h / 2) / (a.h / 2)) ** 2) * 1.6) : 0;
			if (n + near * .13 - mid * .5 > most + .08) tiles.push(y * W + x);
		}
		for (const t of tiles) {
			own[t] = -1;
			pool[t] = i;
		}
		for (let r = 0; r < 2; r++) for (let y = a.y; y < a.y + a.h; y++) for (let x = a.x; x < a.x + a.w; x++) {
			const t = y * W + x, wet = pool[t] === i;
			if (!wet && own[t] !== i) continue;
			let n = 0;
			for (const d of [
				1,
				-1,
				W,
				-W
			]) if (pool[t + d] === i) n++;
			if (wet && n < 2) {
				pool[t] = -1;
				own[t] = i;
			} else if (!wet && n >= 3 && clearOf(x + .5, y + .5, .4)) {
				own[t] = -1;
				pool[t] = i;
			}
		}
		const seeds = portals.filter((p) => p.a === i || p.b === i).map((p) => {
			const inX = p.side === "E" || p.side === "W" ? p.a === i === (p.side === "E") ? -1 : 0 : 0, inY = p.side === "N" || p.side === "S" ? p.a === i === (p.side === "S") ? -1 : 0 : 0;
			return (Math.floor((p.y0 + p.y1) / 2) + inY) * W + Math.floor((p.x0 + p.x1) / 2) + inX;
		});
		for (const [sx, sy] of spots) if (own[sy * W + sx] === i) seeds.push(sy * W + sx);
		if (seeds.length) {
			const seen = new Uint8Array(W * H), wide = (t) => own[t] === i && [
				1,
				-1,
				W,
				-W
			].every((d) => pool[t + d] !== i);
			const q = [seeds[0]];
			seen[seeds[0]] = 1;
			while (q.length) {
				const t = q.pop();
				for (const d of [
					1,
					-1,
					W,
					-W
				]) if (!seen[t + d] && (wide(t + d) || own[t + d] === i && seeds.includes(t + d))) {
					seen[t + d] = 1;
					q.push(t + d);
				}
			}
			if (seeds.some((s) => own[s] === i && !seen[s] && ![
				1,
				-1,
				W,
				-W
			].some((d) => seen[s + d]))) {
				for (let t = 0; t < pool.length; t++) if (pool[t] === i) {
					pool[t] = -1;
					own[t] = i;
				}
			}
		}
	});
	const calm = new Float32Array((W + 1) * (H + 1)).fill(1);
	const hush = (x, y, r) => {
		const R = Math.ceil(r);
		for (let j = -R; j <= R; j++) for (let i = -R; i <= R; i++) {
			const X = x + i, Y = y + j;
			if (X < 0 || Y < 0 || X > W || Y > H) continue;
			const v = Math.sqrt(i * i + j * j) / r, k = Y * (W + 1) + X;
			if (v < calm[k]) calm[k] = v < .34 ? 0 : (v - .34) / .66;
		}
	};
	for (let t = 0; t < pool.length; t++) if (pool[t] >= 0 && [
		1,
		-1,
		W,
		-W
	].some((d) => own[t + d] >= 0)) for (const [i, j] of [
		[0, 0],
		[1, 0],
		[0, 1],
		[1, 1]
	]) hush(t % W + i, Math.floor(t / W) + j, 2.4);
	areas.forEach((a) => {
		if (a.rise && a.steps) {
			for (let x = a.x - 1; x <= a.x + a.w + 1; x++) for (let y = a.y - 1; y <= a.y + a.h + 1; y++) calm[y * (W + 1) + x] = 0;
			for (let x = a.x; x <= a.x + a.w; x += 2) {
				hush(x, a.y, 4);
				hush(x, a.y + a.h, 4);
			}
			for (let y = a.y; y <= a.y + a.h; y += 2) {
				hush(a.x, y, 4);
				hush(a.x + a.w, y, 4);
			}
		}
	});
	hush(L.vault.x, L.vault.y, 4);
	hush(L.vault.x + 1, L.vault.y + 1, 4);
	for (const p of L.pillars ?? []) hush(p.x + 1, p.y + 1, 3);
	for (const p of L.placements) if (p.kind === "trap") hush(p.tile.x, p.tile.y, 3);
	const yard = areas.some((a) => a.open);
	const big = natural ? .85 : yard ? .2 : .13, small = natural ? .24 : yard ? .05 : .04;
	const wave = (x, y) => {
		const n = noise(x / 6.3, y / 6.3, 4001) - .5, m = noise(x / 2.4, y / 2.4, 4002) - .5;
		const near = natural ? Math.max(0, 1 - farAt(x, y) / 2.6) : 0;
		return n * 2 * big + m * 2 * small + near * near * .5;
	};
	const bump = (x, y) => {
		const i = Math.max(0, Math.min(W - 1, Math.floor(x))), j = Math.max(0, Math.min(H - 1, Math.floor(y))), u = x - i, v = y - j;
		const p = j * (W + 1) + i, q = p + W + 1;
		const c = (calm[p] + (calm[p + 1] - calm[p]) * u) * (1 - v) + (calm[q] + (calm[q + 1] - calm[q]) * u) * v;
		return c > 0 ? wave(x, y) * c : 0;
	};
	/** The area a point belongs to; just outside the outline, the nearest one. */
	const areaAt = (x, y) => {
		const tx = Math.floor(x), ty = Math.floor(y);
		if (tx < 0 || ty < 0 || tx >= W || ty >= H) return -1;
		const t = ty * W + tx, a = own[t] >= 0 ? own[t] : pool[t];
		if (a >= 0) return a;
		let best = -1, bd = 9;
		for (let j = -1; j <= 1; j++) for (let i = -1; i <= 1; i++) {
			const X = tx + i, Y = ty + j;
			if (X < 0 || Y < 0 || X >= W || Y >= H) continue;
			const o = own[Y * W + X] >= 0 ? own[Y * W + X] : pool[Y * W + X];
			const d = (X + .5 - x) * (X + .5 - x) + (Y + .5 - y) * (Y + .5 - y);
			if (o >= 0 && d < bd) {
				bd = d;
				best = o;
			}
		}
		return best;
	};
	const lie = (i, x, y) => areaHeight(areas[i], x, y) + bump(x, y);
	const ground = (x, y) => {
		const i = areaAt(x, y);
		if (i < 0) return 0;
		const a = areas[i], t = Math.floor(y) * W + Math.floor(x);
		if (pool[t] === i) return (a.floor ?? 0) - POOL_BED;
		return areaHeight(a, x, y) + bump(x, y);
	};
	const daises = [];
	if (!natural && !yard) areas.forEach((a, i) => {
		if (a.rise || a.kind === "gang" || Math.min(a.w, a.h) < 20) return;
		const cx = a.x + a.w / 2, cy = a.y + a.h / 2, seed = a.seed ?? i;
		if (a.kind !== "bossrom" && dice(seed, 31) < .45) return;
		const R = a.kind === "bossrom" ? Math.min(a.w, a.h) * .2 : 4.4 + dice(seed, 32) * 1.6;
		if (farAt(cx, cy) < Math.min(8.9, R + 2.5) || (L.pillars ?? []).some((p) => (p.x + 1 - cx) ** 2 + (p.y + 1 - cy) ** 2 < (R + 2) ** 2)) return;
		daises.push({
			x: cx,
			y: cy,
			r: R,
			h: .34
		});
		if (a.kind === "bossrom" || dice(seed, 33) < .6) daises.push({
			x: cx,
			y: cy,
			r: R - 1,
			h: .34
		});
	});
	const rise = (x, y) => {
		let h = 0;
		for (const d of daises) if ((x - d.x) * (x - d.x) + (y - d.y) * (y - d.y) < d.r * d.r) h += d.h;
		return h;
	};
	const height_ = (x, y) => ground(x, y) + (daises.length ? rise(x, y) : 0);
	const solids = [], solidBin = /* @__PURE__ */ new Map(), brittle = [], pieces = [], ledges = [];
	const addSolid = (s) => {
		solids.push(s);
		const r = s.hy ? Math.sqrt(s.hx * s.hx + s.hy * s.hy) : s.hx;
		cells(s.x - r, s.y - r, s.x + r, s.y + r, 1.4, (k) => {
			const l = solidBin.get(k);
			if (l) l.push(s);
			else solidBin.set(k, [s]);
		});
	};
	/** The solid parts of a sculpted piece where it stands. */
	const place = (p, x, y, z, yaw, size, of) => {
		const [kit, part, k0] = p, k = k0 * size;
		if (SOFT.has(part)) return;
		const trunk = TRUNK[part];
		if (trunk) {
			addSolid({
				x,
				y,
				ux: 1,
				uy: 0,
				hx: trunk * k,
				hy: 0,
				lo: z - 1,
				hi: z + 7 * k,
				of
			});
			return;
		}
		const C = cosine(yaw), S = sine(yaw);
		for (const [lx, lz, hx, hy, deg, lo, hi] of SOLIDS[`${kit}/${part}`] ?? []) {
			if (hi * k < .3) continue;
			const c = cosine(deg * 3.141592653589793 / 180), s = sine(deg * 3.141592653589793 / 180);
			addSolid({
				x: x + (lx * C + lz * S) * k,
				y: y + (-lx * S + lz * C) * k,
				ux: c * C + s * S,
				uy: -c * S + s * C,
				hx: hx * k,
				hy: hy * k,
				lo: z + lo * k,
				hi: z + hi * k,
				of
			});
		}
	};
	const breakable = (part, x, y, z, r, prize = false) => {
		brittle.push({
			id: brittle.length,
			x,
			y,
			z,
			r,
			part,
			prize
		});
		return brittle.length - 1;
	};
	for (const p of L.pillars ?? []) {
		const x = p.x + 1, y = p.y + 1, z = ground(x, y);
		if (own[p.y * W + p.x] < 0) continue;
		addSolid({
			x,
			y,
			ux: 1,
			uy: 0,
			hx: natural ? 1.05 : .98,
			hy: 0,
			lo: z - 1,
			hi: z + 60,
			of: -1
		});
	}
	{
		const x = L.vault.x + .5, y = L.vault.y + .5;
		place([
			"felles",
			"kiste",
			1
		], x, y, ground(x, y), 0, 1.35, -1);
	}
	for (const f of L.folk ?? []) {
		const z = height_(f.x, f.y);
		addSolid({
			x: f.x,
			y: f.y,
			ux: 1,
			uy: 0,
			hx: .42,
			hy: 0,
			lo: z,
			hi: z + 1.9,
			of: -1
		});
	}
	const decor = (L.decor ?? []).map((d, index) => {
		const x = d.tile.x + .5, y = d.tile.y + .5;
		if (own[d.tile.y * W + d.tile.x] < 0) return {
			index,
			brittle: -1
		};
		const z = height_(x, y), yaw = -d.rotation * 3.141592653589793 / 180, C = cosine(yaw), S = sine(yaw);
		let last = -1;
		for (const q of partsOf(set, d.piece, index * 37 + 5)) {
			const px = x + q.dx * C + q.dz * S, py = y - q.dx * S + q.dz * C;
			const of = BRITTLE.has(q.p[1]) && d.piece !== "esse" ? q.dy > .3 && last >= 0 ? last : last = breakable(q.p[1], px, py, z, .5 * q.p[2] * q.size) : -1;
			pieces.push({
				p: q.p,
				x: px,
				y: py,
				z: z + q.dy,
				yaw: yaw + q.yaw,
				size: q.size,
				of
			});
			place(q.p, px, py, z + q.dy, yaw + q.yaw, q.size, of);
		}
		for (const [lx, lz, hx, hy, lo, hi] of SOLID_DECOR[d.piece] ?? []) addSolid({
			x: x + lx * C + lz * S,
			y: y - lx * S + lz * C,
			ux: C,
			uy: -S,
			hx,
			hy,
			lo: z + lo,
			hi: z + hi,
			of: -1
		});
		return {
			index,
			brittle: last
		};
	});
	for (const p of portals) {
		const flat = p.side === "N" || p.side === "S", s = p.side === "S" || p.side === "E" ? 1 : -1, mx = (p.x0 + p.x1) / 2, my = (p.y0 + p.y1) / 2;
		const ha = areaHeight(areas[p.a], mx, my), hb = areaHeight(areas[p.b], mx, my);
		if (Math.abs(ha - hb) < .7) continue;
		const back = (ha > hb ? -s : s) * .35, len = Math.max(p.x1 - p.x0, p.y1 - p.y0), z = Math.max(ha, hb);
		addSolid({
			x: mx + (flat ? 0 : back),
			y: my + (flat ? back : 0),
			ux: flat ? 1 : 0,
			uy: flat ? 0 : 1,
			hx: len / 2,
			hy: .2,
			lo: z,
			hi: z + .95,
			of: -1
		});
	}
	const busy = (x, y, r) => solids.some((s) => (s.x - x) * (s.x - x) + (s.y - y) * (s.y - y) < (r + Math.max(s.hx, s.hy)) * (r + Math.max(s.hx, s.hy)));
	areas.forEach((a, i) => {
		if (a.rise || a.kind === "gang" || Math.min(a.w, a.h) < 18) return;
		const seed = a.seed ?? i, o = outlines[i], c = a.ceiling ?? 5;
		const room = a.open ? 5.5 : natural ? c - 3.4 : c * .62 - 2.2, steps = Math.max(0, Math.min(5, Math.floor(room / 1.05)));
		if (steps < 2) return;
		const walls = o.edges.filter((e) => e.other < 0);
		const count = a.w * a.h > 1500 ? 2 : 1;
		let made = 0;
		for (let t = 0; t < 26 && made < count; t++) {
			let k = Math.floor(dice(seed, t, 41) * walls.length), at = dice(seed, t, 42);
			const way = [];
			let good = true;
			for (let s = 0; s <= steps && good; s++) {
				const top = s === steps, w = top ? 3.4 : 1.7 - s * .05, d = top ? 2.3 : 1.55;
				const e = walls[k];
				if (!e) {
					good = false;
					break;
				}
				const len = Math.sqrt((e.x1 - e.x0) ** 2 + (e.y1 - e.y0) ** 2);
				const px = e.x0 + (e.x1 - e.x0) * at, py = e.y0 + (e.y1 - e.y0) * at, back = d / 2 - (natural ? .5 : .12);
				const x = px + e.nx * back, y = py + e.ny * back;
				const q = own[Math.floor(py + e.ny * d) * W + Math.floor(px + e.nx * d)];
				if (len < .6 || q !== i || !clearOf(x, y, top ? 1.8 : .9) || busy(x, y, w / 2 + .2) || way.some((v) => (v.x - x) ** 2 + (v.y - y) ** 2 < 4)) {
					good = false;
					break;
				}
				way.push({
					x,
					y,
					yaw: 0,
					w,
					d
				});
				const v = way[way.length - 1];
				v.nx = e.nx;
				v.ny = e.ny;
				let go = s === steps - 1 ? 3.5 : 2.55 + s * .1, u = at * len;
				for (let n = 0; n < 8 && go > 0; n++) {
					const f = walls[k], l = Math.sqrt((f.x1 - f.x0) ** 2 + (f.y1 - f.y0) ** 2);
					if (u + go <= l) {
						at = (u + go) / l;
						go = 0;
						break;
					}
					go -= l - u;
					u = 0;
					const next = walls[(k + 1) % walls.length];
					if (Math.abs(next.x0 - f.x1) + Math.abs(next.y0 - f.y1) > .1) {
						good = false;
						break;
					}
					k = (k + 1) % walls.length;
					at = 0;
				}
			}
			if (!good || way.length !== steps + 1) continue;
			const base = Math.min(...way.map((v) => ground(v.x, v.y)));
			way.forEach((v, s) => {
				const n = v, top = s === steps;
				const hi = base + (s + 1) * 1.05, lo = top && steps > 2 ? hi - .55 : ground(v.x, v.y) - .6;
				ledges.push({
					x: v.x,
					y: v.y,
					yaw: angle(n.nx, n.ny),
					w: v.w,
					d: v.d,
					lo,
					hi,
					kind: top ? "hylle" : "blokk"
				});
				addSolid({
					x: v.x,
					y: v.y,
					ux: n.ny,
					uy: -n.nx,
					hx: v.w / 2,
					hy: v.d / 2,
					lo,
					hi,
					of: -1
				});
				if (top) for (const [q, part, size] of [
					[
						-.95,
						"kiste",
						.62
					],
					[
						.35,
						"krukke",
						.8
					],
					[
						1.15,
						"krukke",
						.62
					]
				]) {
					const x = v.x + n.ny * q - n.nx * .35, y = v.y - n.nx * q - n.ny * .35, id = breakable(part, x, y, hi, .5, part === "kiste");
					pieces.push({
						p: [
							"felles",
							part,
							1
						],
						x,
						y,
						z: hi,
						yaw: angle(n.nx, n.ny) + (part === "kiste" ? 0 : q),
						size,
						of: id
					});
					place([
						"felles",
						part,
						1
					], x, y, hi, angle(n.nx, n.ny) + (part === "kiste" ? 0 : q), size, id);
				}
			});
			made++;
		}
	});
	for (const o of outlines) for (const e of o.edges) {
		const a = areas[e.area];
		if (e.other >= 0 || a.rise && a.steps) continue;
		const len = Math.sqrt((e.x1 - e.x0) ** 2 + (e.y1 - e.y0) ** 2), n = e.cleft ? 0 : Math.round(len / 2.7);
		for (let j = 0; j < n; j++) {
			const t = (j + .5) / n, wx = e.x0 + (e.x1 - e.x0) * t, wy = e.y0 + (e.y1 - e.y0) * t, s = dice(Math.round(wx * 9), Math.round(wy * 9), 7);
			if (s > (a.kind === "gang" || a.rise ? .34 : .5)) continue;
			const list = EDGES[set], sum = list.reduce((q, l) => q + l[0], 0);
			let pick = dice(Math.round(wx * 9), Math.round(wy * 9), 8) * sum;
			const p = (list.find((l) => (pick -= l[0]) < 0) ?? list[0])[1], size = .8 + dice(Math.round(wx * 9), Math.round(wy * 9), 9) * .4;
			const wood = BRITTLE.has(p[1]), many = wood && s < .24 ? 3 : 1;
			for (let m = 0; m < many; m++) {
				const off = .62 + (m === 2 ? .75 : 0), slide = m === 1 ? .95 : m === 2 ? .45 : 0, k = size * (m ? .82 : 1);
				const x = wx + e.nx * off + (e.x1 - e.x0) / len * slide, y = wy + e.ny * off + (e.y1 - e.y0) / len * slide;
				if (own[Math.floor(y) * W + Math.floor(x)] !== e.area || !clearOf(x, y, .2, true) || busy(x, y, .35)) continue;
				const z = height_(x, y), yaw = dice(Math.round(x * 9), Math.round(y * 9), 10) * 6.28;
				const id = wood ? breakable(p[1], x, y, z, .5 * p[2] * k) : -1;
				pieces.push({
					p,
					x,
					y,
					z,
					yaw,
					size: k,
					of: id
				});
				place(p, x, y, z, yaw, k, id);
			}
		}
	}
	const solidsAt = (tx, ty) => solidBin.get(Math.floor(ty / CELL) * CW + Math.floor(tx / CELL)) ?? NOTHING;
	return {
		width: W,
		height: H,
		natural,
		outlines,
		portals,
		own,
		pool,
		poolKind,
		far,
		solids,
		pieces,
		decor,
		ledges,
		daises,
		brittle,
		lie,
		ground,
		height_,
		wallsAt,
		solidsAt
	};
}
/** The yaw that looks along (x, y): atan2(x, y), worked out by hand so every machine gets the same. */
function angle(x, y) {
	const ax = Math.abs(x), ay = Math.abs(y), q = Math.max(ax, ay) > 0 ? Math.min(ax, ay) / Math.max(ax, ay) : 0, s = q * q;
	let r = ((-.0464964749 * s + .15931422) * s - .327622764) * s * q + q;
	if (ax > ay) r = 1.57079637 - r;
	if (y < 0) r = 3.14159274 - r;
	return x < 0 ? -r : r;
}
/** Room for a body of this size, clear of the walls. */
function roomFor(outline, x, y, r) {
	if (!insideLoop(outline.pts, x, y)) return false;
	for (const e of outline.edges) if (e.other < 0 && toEdge(e, x, y) < r) return false;
	return true;
}
/** The tile nearest (x, y) with that much room round it (which is not taken), or null. */
function nearestRoom(outline, at, r, taken) {
	for (let ring = 0; ring < 26; ring++) {
		let best = null, bd = 1e9;
		for (let j = -ring; j <= ring; j++) for (let i = -ring; i <= ring; i++) {
			if (Math.max(Math.abs(i), Math.abs(j)) !== ring) continue;
			const x = at.x + i, y = at.y + j, d = i * i + j * j;
			if (d < bd && !taken(x, y) && roomFor(outline, x + .5, y + .5, r)) {
				bd = d;
				best = {
					x,
					y
				};
			}
		}
		if (best) return best;
	}
	return null;
}
// src/core/types.ts
/** Floors of a castle: the cellar, the castle floor and the tower. */
var FLOORS = [
	-1,
	0,
	1
];
var BOSS_IDS = [
	"troll_chieftain",
	"snot_king",
	"fire_witch"
];
var isBossId = (id) => BOSS_IDS.includes(id);
var CLASS_IDS = [
	"warrior",
	"paladin",
	"deathknight",
	"shaman",
	"hunter",
	"rogue",
	"druid",
	"priest",
	"mage",
	"warlock"
];
/** Old class ids (before ten classes) and what they became. */
var LEGACY_CLASSES = {
	knight: "warrior",
	barbarian: "warrior"
};
function toClassId(v) {
	const s = typeof v === "string" ? v : "";
	return CLASS_IDS.includes(s) ? s : LEGACY_CLASSES[s] ?? "warrior";
}
var MAP_TILES = 156;
var FLOOR_STRIDE = 286;
var Tile = /* @__PURE__ */ function(Tile) {
	Tile[Tile["Floor"] = 0] = "Floor";
	Tile[Tile["Wall"] = 1] = "Wall";
	Tile[Tile["Pillar"] = 2] = "Pillar";
	Tile[Tile["Vault"] = 3] = "Vault";
	Tile[Tile["Pit"] = 4] = "Pit";
	Tile[Tile["Table"] = 5] = "Table";
	/** Stair steps: you can't walk on them (take the top step), but you can see over them. */
	Tile[Tile["Stair"] = 6] = "Stair";
	/** A secret door: looks like a cracked wall until someone pushes on it. */
	Tile[Tile["Secret"] = 7] = "Secret";
	return Tile;
}({});
/** Tiles you can walk on. */
function tileWalkable(t) {
	return t === 0;
}
/** Tiles you can see and shoot across. */
function tileTransparent(t) {
	return t === 0 || t === 4 || t === 5 || t === 6;
}
/** The floor a tile x lies on (or the nearest one). */
function floorAt(map, x) {
	let best = map.floors[0] ?? {
		floor: 0,
		x0: 0
	};
	for (const f of map.floors) if (x >= f.x0) best = f;
	return best;
}
/** Where a floor starts in the map (tile x), or null if the map has no such floor. */
function floorOrigin(map, floor) {
	return map.floors.find((f) => f.floor === floor)?.x0 ?? null;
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
function rotateLocal(pos, rotation, w = 26, h = 26) {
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
		case "=": return 6;
		default: return 0;
	}
}
/** Local tiles of a doorway, before rotation: the edge row first, then the rows behind it. */
function doorTiles(t, door) {
	const w = t.cellsW * 26;
	const h = t.cellsH * 26;
	const base = door.seg * 26;
	const out = [];
	for (let k = 0; k < 2; k++) for (const o of DOOR_OFFSETS) switch (door.side) {
		case "N":
			out.push({
				x: base + o,
				y: k
			});
			break;
		case "S":
			out.push({
				x: base + o,
				y: h - 1 - k
			});
			break;
		case "W":
			out.push({
				x: k,
				y: base + o
			});
			break;
		case "E": out.push({
			x: w - 1 - k,
			y: base + o
		});
	}
	return out;
}
/** Index of the middle edge tile in a doorway's tile list. */
var DOOR_MID_INDEX = Math.floor(DOOR_OFFSETS.length / 2);
/**
* Castles saved before rooms grew (schema 1) have placements on the 13-tile
* design grid: move them to the game grid. Validations from then are stale
* (see validationState), but kept so ids and history survive.
*/
function migrateCastle(c) {
	if (c.schemaVersion === 3) return c;
	const v2 = c.schemaVersion === 2 ? c : {
		...c,
		rooms: c.rooms.map((r) => ({
			...r,
			placements: r.placements.map((p) => ({
				...p,
				tile: {
					x: p.tile.x * 2,
					y: p.tile.y * 2
				}
			}))
		}))
	};
	return {
		...v2,
		schemaVersion: 3,
		rooms: v2.rooms.map((r) => ({
			...r,
			placements: settlePlacements(r.template, r.placements)
		}))
	};
}
/** Moves placements off walls onto the nearest free floor tile of the template. */
function settlePlacements(templateId, placements) {
	const t = ROOM_TEMPLATES[templateId];
	if (!t) return [...placements];
	const floor = (x, y) => (t.rows[y]?.[x] ?? "#") === ".";
	const used = /* @__PURE__ */ new Set();
	const out = [];
	for (const p of placements) {
		let best = null;
		for (let r = 0; r <= 12 && !best; r++) {
			let bestD = 1e400;
			for (let dy = -r; dy <= r; dy++) for (let dx = -r; dx <= r; dx++) {
				if (Math.max(Math.abs(dx), Math.abs(dy)) !== r) continue;
				const x = p.tile.x + dx;
				const y = p.tile.y + dy;
				if (!floor(x, y) || used.has(`${x},${y}`)) continue;
				const d2 = dx * dx + dy * dy;
				if (d2 < bestD) {
					bestD = d2;
					best = {
						x,
						y
					};
				}
			}
		}
		if (!best) continue;
		used.add(`${best.x},${best.y}`);
		out.push({
			...p,
			tile: best
		});
	}
	return out;
}
function roomLabel(template) {
	return ROOM_TEMPLATES[template]?.name ?? "Et rom";
}
function buildCastleMap(input, opts = {}) {
	const castle = migrateCastle(input);
	const errors = [];
	const floorOfRoom = (r) => r.floor ?? 0;
	const used = /* @__PURE__ */ new Set([0, ...opts.floors ?? []]);
	for (const room of castle.rooms) {
		const t = ROOM_TEMPLATES[room.template];
		used.add(floorOfRoom(room));
		if (t?.stairs) used.add(floorOfRoom(room) + t.stairs.dir);
	}
	const floorList = [...used].filter((f) => FLOORS.includes(f)).sort((a, b) => a - b);
	const minFloor = floorList[0];
	const floors = floorList.map((f) => ({
		floor: f,
		x0: (f - minFloor) * FLOOR_STRIDE
	}));
	const origin = (f) => (f - minFloor) * FLOOR_STRIDE;
	const width = (floorList[floorList.length - 1] - minFloor) * FLOOR_STRIDE + MAP_TILES;
	const height = MAP_TILES;
	const tiles = new Uint8Array(width * height).fill(1);
	const roomOf = new Int16Array(width * height).fill(-1);
	const monsters = [];
	const traps = [];
	const links = [];
	const portals = [];
	const stairs = [];
	const secretDoors = [];
	let heroStart = null;
	let vault = null;
	const idx = (x, y) => y * width + x;
	const occupied = /* @__PURE__ */ new Map();
	const validRoom = [];
	const doors = [];
	const doorAt = /* @__PURE__ */ new Map();
	const bossGate = [];
	/** Per stair room: its two parts' mouths and arrival tiles. */
	const stairParts = /* @__PURE__ */ new Map();
	/** Stamps one floor's part of a room: tiles, doors, stair mouths. */
	const stamp = (r, room, t, rows, doorDefs, floor, main) => {
		const tw = t.cellsW * 26;
		const th = t.cellsH * 26;
		const ox = origin(floor) + room.cell.x * 26;
		const oy = room.cell.y * 26;
		const mouth = [];
		const steps = [];
		let arrive = null;
		for (let ly = 0; ly < th; ly++) {
			const row = rows[ly] ?? "";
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
				if (ch === "P") mouth.push({
					x: wx,
					y: wy
				});
				if (ch === "A") arrive = {
					x: wx,
					y: wy
				};
				if (ch === "=") steps.push({
					x: wx,
					y: wy
				});
			}
		}
		for (const door of doorDefs) {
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
		if (t.stairs && mouth.length > 0) {
			const list = stairParts.get(r) ?? [];
			list.push({
				floor,
				mouth,
				arrive
			});
			stairParts.set(r, list);
			const mx = mouth.reduce((a, p) => a + p.x + .5, 0) / mouth.length;
			const my = mouth.reduce((a, p) => a + p.y + .5, 0) / mouth.length;
			stairs.push({
				room: r,
				floor,
				kind: t.stairs.kind,
				descends: main === t.stairs.dir < 0,
				mouth: {
					x: mx,
					y: my
				},
				steps
			});
		}
	};
	castle.rooms.forEach((room, r) => {
		const t = ROOM_TEMPLATES[room.template];
		if (!t) {
			errors.push(`Rom ${room.id} har en ukjent mal.`);
			validRoom.push(false);
			return;
		}
		const floor = floorOfRoom(room);
		const other = t.stairs ? floor + t.stairs.dir : null;
		if (!FLOORS.includes(floor) || other !== null && !FLOORS.includes(other)) {
			errors.push(other !== null ? `${roomLabel(room.template)} fører ut av slottet: det finnes ingen etasje der.` : `${roomLabel(room.template)} ligger på en etasje som ikke finnes.`);
			validRoom.push(false);
			return;
		}
		const size = rotatedCells(t, room.rotation);
		const cells = [];
		for (const f of other === null ? [floor] : [floor, other]) for (let cy = room.cell.y; cy < room.cell.y + size.h; cy++) for (let cx = room.cell.x; cx < room.cell.x + size.w; cx++) cells.push(`${f}:${cx},${cy}`);
		if (room.cell.x < 0 || room.cell.y < 0 || room.cell.x + size.w > 6 || room.cell.y + size.h > 6) {
			errors.push(`${roomLabel(room.template)} ligger utenfor rutenettet.`);
			validRoom.push(false);
			return;
		}
		if (cells.some((c) => occupied.has(c))) {
			errors.push(`${roomLabel(room.template)} overlapper et annet rom${other !== null ? " (trapper tar samme rute i etasjen " + (other < floor ? "under" : "over") + ")" : ""}.`);
			validRoom.push(false);
			return;
		}
		for (const c of cells) occupied.set(c, r);
		validRoom.push(true);
		stamp(r, room, t, t.rows, t.doors, floor, true);
		if (t.stairs && other !== null) stamp(r, room, t, t.stairs.rows, t.stairs.doors, other, false);
	});
	if (castle.layout) {
		const L = castle.layout;
		const x0 = origin(0);
		const inside = (x, y) => x >= 0 && y >= 0 && x < MAP_TILES && y < MAP_TILES;
		const relief = reliefOf(L, MAP_TILES, MAP_TILES);
		for (let y = 0; y < MAP_TILES; y++) for (let x = 0; x < MAP_TILES; x++) {
			const t = y * MAP_TILES + x, o = relief.own[t], wet = relief.pool[t];
			if (o < 0 && wet < 0) continue;
			tiles[idx(x0 + x, y)] = o >= 0 ? 0 : 4;
			roomOf[idx(x0 + x, y)] = L.areas[o >= 0 ? o : wet].room;
			if (o < 0) continue;
			const z = relief.height_(x + .5, y + .5);
			if (relief.wallsAt(x, y).some((e) => toEdge(e, x + .5, y + .5) < .4)) {
				tiles[idx(x0 + x, y)] = 5;
				continue;
			}
			for (const s of relief.solidsAt(x, y)) {
				if (s.of >= 0 || s.hi <= z + .44 || s.lo >= z + 1.75) continue;
				const dx = x + .5 - s.x, dy = y + .5 - s.y;
				if (s.hy === 0 ? dx * dx + dy * dy < (s.hx + .28) ** 2 : Math.abs(dx * s.ux + dy * s.uy) < s.hx + .28 && Math.abs(-dx * s.uy + dy * s.ux) < s.hy + .28) {
					tiles[idx(x0 + x, y)] = 5;
					break;
				}
			}
		}
		for (const p of L.pillars ?? []) for (const [dx, dy] of [
			[0, 0],
			[1, 0],
			[0, 1],
			[1, 1]
		]) if (inside(p.x + dx, p.y + dy)) tiles[idx(x0 + p.x + dx, p.y + dy)] = 2;
		if (heroStart) errors.push("Slottet har mer enn én inngang.");
		heroStart = {
			x: x0 + L.start.x + .5,
			y: L.start.y + .5
		};
		if (vault) errors.push("Slottet har mer enn ett skattkammer.");
		vault = {
			x: x0 + L.vault.x + .5,
			y: L.vault.y + .5
		};
		tiles[idx(x0 + L.vault.x, L.vault.y)] = 3;
		for (const i of railingTiles(L, MAP_TILES, MAP_TILES)) {
			const t = idx(x0 + i % MAP_TILES, Math.floor(i / MAP_TILES));
			if (tiles[t] === 0) tiles[t] = 5;
		}
		for (const pl of L.placements) {
			const wx = x0 + pl.tile.x;
			const wy = pl.tile.y;
			if (tiles[idx(wx, wy)] !== 0 && tiles[idx(wx, wy)] !== 5) {
				errors.push(`${pl.id} står ikke på gulvet.`);
				continue;
			}
			if (pl.kind === "monster") monsters.push({
				placementId: pl.id,
				type: pl.type,
				elite: !!pl.elite && !isBossId(pl.type),
				room: pl.room,
				pos: {
					x: wx + .5,
					y: wy + .5
				},
				...pl.skin ? { skin: pl.skin } : {},
				...pl.aggro !== void 0 ? { aggro: pl.aggro } : {},
				...pl.group ? { group: pl.group } : {}
			});
			else traps.push({
				placementId: pl.id,
				type: pl.type,
				tile: {
					x: wx,
					y: wy
				},
				dir: SIDE_STEP[rotateSide("E", pl.rotation ?? 0)],
				...pl.hidden ? { hidden: true } : {}
			});
		}
	}
	for (const parts of stairParts.values()) {
		if (parts.length !== 2) continue;
		for (const [a, b] of [[parts[0], parts[1]], [parts[1], parts[0]]]) {
			if (!b.arrive) continue;
			for (const m of a.mouth) portals.push({
				tile: idx(m.x, m.y),
				to: {
					x: b.arrive.x + .5,
					y: b.arrive.y + .5
				},
				from: a.floor,
				toFloor: b.floor
			});
		}
	}
	const jumps = /* @__PURE__ */ new Map();
	const jumpsBack = /* @__PURE__ */ new Map();
	for (const p of portals) {
		const to = idx(Math.floor(p.to.x), Math.floor(p.to.y));
		jumps.set(p.tile, [...jumps.get(p.tile) ?? [], to]);
		jumpsBack.set(to, [...jumpsBack.get(to) ?? [], p.tile]);
	}
	const isSecret = (r) => !!ROOM_TEMPLATES[castle.rooms[r].template]?.secret;
	for (const door of doors) {
		const step = SIDE_STEP[door.side];
		const mid = door.tiles[DOOR_MID_INDEX];
		const otherIndex = doorAt.get(`${mid.x + step.x},${mid.y + step.y}`);
		if (otherIndex === void 0) continue;
		const other = doors[otherIndex];
		if (other.room === door.room || other.side !== OPPOSITE$1[door.side]) continue;
		door.open = true;
		const secret = isSecret(door.room) || isSecret(other.room);
		if (door.room < other.room) {
			links.push([door.room, other.room]);
			if (secret) secretDoors.push({
				tiles: [...door.tiles.slice(0, DOOR_OFFSETS.length), ...other.tiles.slice(0, DOOR_OFFSETS.length)],
				rooms: [door.room, other.room],
				alongX: door.side === "N" || door.side === "S"
			});
		}
		door.tiles.forEach((p, k) => tiles[idx(p.x, p.y)] = secret && k < DOOR_OFFSETS.length ? 7 : 0);
		if (ROOM_TEMPLATES[castle.rooms[door.room].template]?.boss) bossGate.push(...door.tiles);
	}
	castle.rooms.forEach((room, r) => {
		if (!validRoom[r]) return;
		const t = ROOM_TEMPLATES[room.template];
		const tw = t.cellsW * 26;
		const th = t.cellsH * 26;
		for (const pl of room.placements) {
			const p = rotateLocal(pl.tile, room.rotation, tw, th);
			const wx = origin(floorOfRoom(room)) + room.cell.x * 26 + p.x;
			const wy = room.cell.y * 26 + p.y;
			if (tiles[idx(wx, wy)] !== 0) {
				errors.push(`Noe står ikke på gulvet i ${roomLabel(room.template).toLowerCase()}.`);
				continue;
			}
			if (pl.kind === "monster") {
				if (isBossId(pl.type) && !ROOM_TEMPLATES[room.template]?.boss) errors.push(`Sluttbossen ${pl.id} må stå i bossrommet.`);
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
			if (validRoom[i] && !seen.has(i)) errors.push(`${roomLabel(rm.template)} er ikke koblet til inngangen. Snu eller flytt det så dørene møtes.`);
		});
	}
	const start = heroStart;
	const goal = vault;
	if (start && goal) {
		const dist = floodDistances(walkMask(tiles), width, height, Math.floor(start.x), Math.floor(start.y), jumps);
		const gx = Math.floor(goal.x);
		const gy = Math.floor(goal.y);
		const near = [
			[gx + 1, gy],
			[gx - 1, gy],
			[gx, gy + 1],
			[gx, gy - 1]
		];
		if (castle.layout) near.push([gx + 2, gy], [gx - 2, gy], [gx, gy + 2], [gx, gy - 2]);
		if (!near.some(([x, y]) => (dist[idx(x, y)] ?? -1) >= 0)) errors.push(secretDoors.length > 0 ? "Det finnes ingen vei fra inngangen til skattkammeret (hemmelige dører teller ikke)." : "Det finnes ingen vei fra inngangen til skattkammeret.");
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
		bossRoom: castle.rooms.findIndex((rm, i) => validRoom[i] && !!ROOM_TEMPLATES[rm.template]?.boss),
		bossGate,
		bossAggroDepth: ROOM_TEMPLATES[castle.rooms.find((rm) => !!ROOM_TEMPLATES[rm.template]?.boss)?.template ?? "treasure"]?.boss?.aggroDepth ?? 4,
		doors: doors.map((d) => ({
			room: d.room,
			side: d.side,
			tiles: d.tiles,
			open: !!d.open
		})),
		floors,
		portals,
		jumps,
		jumpsBack,
		stairs,
		secretDoors,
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
function floodDistances(walk, width, height, sx, sy, jumps) {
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
		const via = jumps?.get(cur);
		if (via) for (const n of via) {
			if (dist[n] !== -1 || walk[n] !== 1) continue;
			dist[n] = nd;
			queue[tail++] = n;
		}
	}
	return dist;
}
// src/core/content.ts
/** Shared by all classes in M2. Moves to the ability system in M7. */
/** Getting out of the way: rolling and sprinting share one store of breath. */
var STAMINA = {
	max: 100,
	/** Light feet have more of it, robes a little less. */
	byClass: {
		rogue: 130,
		hunter: 115,
		druid: 115,
		warrior: 110,
		shaman: 105,
		priest: 90,
		mage: 90,
		warlock: 90
	},
	roll: 30,
	/** Seconds between two rolls. */
	rollEvery: .75,
	/** Of the roll itself, so long nothing can touch you. */
	rollSafe: .42,
	sprintSpeed: 1.4,
	/** Per second, in a fight and out of one. */
	sprint: {
		fight: 20,
		calm: 8
	},
	refill: {
		fight: 17,
		calm: 34
	},
	/** Seconds of rest before it comes back. */
	rest: .6,
	/** Run dry, and you have to catch your breath up to here before you can sprint again. */
	winded: 25
};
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
/** The plain facts about each class; the combat kit lives in classes/. */
var CLASSES = {
	warrior: {
		id: "warrior",
		name: "Kriger",
		weapon: "Sverd",
		maxHp: 110,
		speed: 4.5,
		ranged: false,
		description: "Bygger raseri ved å slå og bli slått. Jo surere, jo farligere."
	},
	paladin: {
		id: "paladin",
		name: "Paladin",
		weapon: "Hammer",
		maxHp: 105,
		speed: 4.5,
		ranged: false,
		description: "Hellig hammer, tykk rustning, og alltid et lys å helbrede seg med."
	},
	deathknight: {
		id: "deathknight",
		name: "Dødsridder",
		weapon: "Runeblad",
		maxHp: 110,
		speed: 4.5,
		ranged: false,
		description: "Seks runer og et sverd som hvisker."
	},
	shaman: {
		id: "shaman",
		name: "Sjaman",
		weapon: "Øks",
		maxHp: 100,
		speed: 4.5,
		ranged: true,
		description: "Lyn, lava og totemer."
	},
	hunter: {
		id: "hunter",
		name: "Jeger",
		weapon: "Bue",
		maxHp: 85,
		speed: 4.7,
		ranged: true,
		description: "Skyter på avstand mens ulven tar seg av det nære."
	},
	rogue: {
		id: "rogue",
		name: "Tyv",
		weapon: "Dolker",
		maxHp: 85,
		speed: 4.8,
		ranged: false,
		description: "Bygger kombopoeng og bruker dem på én stor finale."
	},
	druid: {
		id: "druid",
		name: "Druide",
		weapon: "Naturstav",
		maxHp: 95,
		speed: 4.5,
		ranged: true,
		description: "Katt, bjørn eller trehugger med stjerner."
	},
	priest: {
		id: "priest",
		name: "Prest",
		weapon: "Septer",
		maxHp: 85,
		speed: 4.5,
		ranged: true,
		description: "Lys eller skygge, du velger."
	},
	mage: {
		id: "mage",
		name: "Magiker",
		weapon: "Tryllestav",
		maxHp: 85,
		speed: 4.6,
		ranged: true,
		description: "Ild, is eller lilla greier."
	},
	warlock: {
		id: "warlock",
		name: "Heksemester",
		weapon: "Svartebok",
		maxHp: 88,
		speed: 4.5,
		ranged: true,
		description: "Plager, demoner og sjelesplinter."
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
	trapdoor: {
		name: "Fanghull",
		description: "En lumsk luke i gulvet. Den som tråkker på den, faller ned til etasjen under (eller ned i et hull).",
		damage: 6,
		blocks: false,
		buildPoints: 2,
		unlockGold: 250,
		behaviour: {
			kind: "trapdoor",
			fallDamage: .12,
			rearm: 5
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
/** Each group member's own loot stream (the leader keeps the raid's seed). */
function memberSeed(seed, slot) {
	return slot === 0 ? seed >>> 0 : (seed ^ Math.imul(slot, 0x9e3779b1)) >>> 0;
}
// src/core/building.ts
/**
* Slottshjerte levels: limits for building. Gold costs live in economy.ts.
* `hero` is the hero level needed to upgrade the heart to this level.
*/
var HEART_LEVELS = [
	{
		level: 1,
		maxRooms: 5,
		buildPoints: 40,
		hero: 1
	},
	{
		level: 2,
		maxRooms: 6,
		buildPoints: 55,
		hero: 1
	},
	{
		level: 3,
		maxRooms: 7,
		buildPoints: 75,
		hero: 1
	},
	{
		level: 4,
		maxRooms: 8,
		buildPoints: 95,
		hero: 5
	},
	{
		level: 5,
		maxRooms: 10,
		buildPoints: 120,
		hero: 10
	},
	{
		level: 6,
		maxRooms: 11,
		buildPoints: 145,
		hero: 18
	},
	{
		level: 7,
		maxRooms: 12,
		buildPoints: 170,
		hero: 28
	},
	{
		level: 8,
		maxRooms: 13,
		buildPoints: 200,
		hero: 42
	},
	{
		level: 9,
		maxRooms: 14,
		buildPoints: 230,
		hero: 60
	},
	{
		level: 10,
		maxRooms: 16,
		buildPoints: 260,
		hero: 80
	}
];
var MAX_HEART_LEVEL = HEART_LEVELS.length;
/** Extra build points from the owner's hero: one per level above 1. */
function heroBuildPoints(heroLevel) {
	return Math.max(0, Math.min(99, Math.floor(heroLevel) - 1));
}
function heartLimits(level, heroLevel = 1) {
	const row = HEART_LEVELS[Math.max(1, Math.min(MAX_HEART_LEVEL, level)) - 1] ?? HEART_LEVELS[0];
	const heroPoints = heroBuildPoints(heroLevel);
	return {
		maxRooms: row.maxRooms,
		buildPoints: row.buildPoints + heroPoints,
		heartPoints: row.buildPoints,
		heroPoints
	};
}
/** Hero level needed to upgrade the heart from `level` to `level + 1` (null at the top). */
function heartHeroRequirement(level) {
	return HEART_LEVELS[level]?.hero ?? null;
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
	return hashString([...c.rooms].sort((a, b) => (a.floor ?? 0) - (b.floor ?? 0) || a.cell.y - b.cell.y || a.cell.x - b.cell.x).map((r) => `${r.template}@${r.cell.x},${r.cell.y}/${r.rotation}${r.floor ? `^${r.floor}` : ""}`).join(";")).toString(36);
}
/** Soft change = monsters and traps only, and at most 10 % more build points. */
function validationState(c) {
	const v = c.validation;
	if (!v) return {
		kind: "needs-validation",
		reason: "Slottet er ikke validert ennå."
	};
	if ((v.schema ?? 1) < 3) return {
		kind: "needs-validation",
		reason: "Rommene er bygget om til trange kamre og ganger. Valider slottet på nytt."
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
		sleepingPlacementIds: sleeping,
		schema: 3
	};
}
/**
* Everything wrong with a castle for its owner's heart level, in plain Norwegian.
* AI castles (no owner) get the heart's points only; player castles add the owner's hero points.
*/
function castleProblems(input, ownerHeroLevel = 1) {
	const c = migrateCastle(input);
	const map = buildCastleMap(c);
	const problems = [...map.errors];
	if (problems.length === 0 && trapsBlockVault(map)) problems.push("Feller som ikke kan ødelegges (flammekastere, pilfeller, kister) sperrer veien til skattkammeret.");
	const limits = heartLimits(c.heartLevel, c.ownerId === null ? 1 : ownerHeroLevel);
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
	const dist = floodDistances(walk, map.width, map.height, Math.floor(map.heroStart.x), Math.floor(map.heroStart.y), map.jumps);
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
/** Local tiles of the door lanes: the two middle columns, four tiles in past each doorway. Only barricades may stand there. */
function doorLaneTiles(room) {
	const t = ROOM_TEMPLATES[room.template];
	const w = t.cellsW * 26;
	const h = t.cellsH * 26;
	const out = /* @__PURE__ */ new Set();
	for (const d of t.doors) {
		const base = d.seg * 26 + 12;
		for (const across of [base, base + 1]) for (let k = 2; k < 6; k++) {
			if (d.side === "N") out.add(`${across},${k}`);
			if (d.side === "S") out.add(`${across},${h - 1 - k}`);
			if (d.side === "W") out.add(`${k},${across}`);
			if (d.side === "E") out.add(`${w - 1 - k},${across}`);
		}
	}
	return out;
}
function placementProblem(room, tile, p) {
	const ch = templateChar(room, tile);
	if (ch !== ".") return ch === "S" ? "helten starter her" : "ikke gulv";
	if (p.kind === "monster" && isBossId(p.type) && !isBossRoom(room.template)) return "sluttbossen må stå i bossrommet";
	if (!(p.kind === "trap" && p.type === "barricade") && doorLaneTiles(room).has(`${tile.x},${tile.y}`)) return "døråpningen må være fri (bare barrikader)";
	if (room.placements.find((q) => q.id !== p.id && q.tile.x === tile.x && q.tile.y === tile.y)) return "ruten er opptatt";
	return null;
}
// src/core/combat/table.ts
/** Share of damage a block stops, and glancing blows' damage. */
var BLOCK_REDUCTION = .4;
var GLANCING_DAMAGE = .7;
function missChance(r) {
	const diff = r.defenderLevel - r.attackerLevel;
	const base = r.spell ? .04 : .05;
	const extra = diff <= 0 ? diff * .005 : r.spell && diff > 2 ? .02 + (diff - 2) * .02 : diff * .01;
	return Math.max(.01, Math.min(r.spell ? .3 : .25, base + extra));
}
function rollAttack(rng, r) {
	const roll = rng.next();
	let edge = missChance(r);
	if (roll < edge) return "miss";
	if (r.spell) return rng.next() < r.crit ? "crit" : "hit";
	const front = !r.behind;
	const diff = Math.max(0, r.defenderLevel - r.attackerLevel);
	if (front) {
		edge += r.defense.dodge + diff * .002;
		if (roll < edge) return "dodge";
		edge += r.defense.parry + (r.defense.parry > 0 ? diff * .002 : 0);
		if (roll < edge) return "parry";
	}
	if (r.auto && diff > 0) {
		edge += Math.min(.3, .1 * diff);
		if (roll < edge) return "glancing";
	}
	if (front && r.defense.block > 0) {
		edge += r.defense.block;
		if (roll < edge) return "block";
	}
	edge += Math.max(0, r.crit - diff * .002);
	if (roll < edge) return "crit";
	return "hit";
}
/** Is (ax, ay) behind something at (x, y) facing (fx, fy)? */
function isBehind(x, y, fx, fy, ax, ay) {
	const dx = ax - x;
	const dy = ay - y;
	const d = Math.hypot(dx, dy);
	if (d < 1e-4) return false;
	return (dx * fx + dy * fy) / d < -.35;
}
/** How monsters defend. Weapon fighters parry; shield guards block; little things dodge. */
function monsterDefense(type, boss) {
	switch (type) {
		case "shield_guard": return {
			dodge: .04,
			parry: .06,
			block: .2
		};
		case "troll":
		case "troll_chieftain": return {
			dodge: .03,
			parry: .06,
			block: 0
		};
		case "snotling":
		case "fire_imp":
		case "bomb_beetle": return {
			dodge: .08,
			parry: 0,
			block: 0
		};
		case "skeleton_archer": return {
			dodge: .06,
			parry: .04,
			block: 0
		};
		case "mimic": return {
			dodge: 0,
			parry: 0,
			block: .1
		};
		default: return boss ? {
			dodge: .04,
			parry: .05,
			block: 0
		} : {
			dodge: .05,
			parry: 0,
			block: 0
		};
	}
}
/** How the hero defends: plate classes parry, agile ones dodge, a shield blocks. */
function heroDefense(classId, shield) {
	return {
		dodge: classId === "rogue" || classId === "hunter" || classId === "druid" ? .09 : classId === "warrior" || classId === "paladin" || classId === "deathknight" || classId === "shaman" ? .05 : .04,
		parry: classId === "warrior" || classId === "paladin" || classId === "deathknight" ? .06 : classId === "rogue" ? .05 : 0,
		block: shield ? .14 : 0
	};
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
/** AI castles follow the raider's level: the day's four castles go from a little easier to harder. */
var AI_LEVEL_OFFSETS = [
	-1,
	0,
	1,
	3
];
function aiMonsterLevel(heroLevel, index) {
	return Math.max(1, Math.min(100, heroLevel + (AI_LEVEL_OFFSETS[index] ?? 0)));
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
function circleHitsWall(g, x, y, r, z) {
	if (g.world) return overlaps(g, g.world, x, y, r, z);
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
	if (g.world) {
		slide(g, g.world, body, dx, dy, r);
		return;
	}
	if (g.smooth) {
		glideBody(g, body, dx, dy, r);
		return;
	}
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
/**
* Moves a round body and pushes it out of whatever it overlaps, along the
* shortest way out. Walls let it slide at full sideways speed, and corners
* roll it around them: it never catches on an edge.
*/
function glideBody(g, body, dx, dy, r) {
	const len = Math.sqrt(dx * dx + dy * dy);
	if (len === 0) return;
	const steps = Math.max(1, Math.ceil(len / .2));
	for (let i = 0; i < steps; i++) {
		const ox = body.x;
		const oy = body.y;
		body.x += dx / steps;
		body.y += dy / steps;
		for (let k = 0; k < 4; k++) {
			let depth = 1e-9;
			let px = 0;
			let py = 0;
			for (let ty = Math.floor(body.y - r); ty <= Math.floor(body.y + r); ty++) for (let tx = Math.floor(body.x - r); tx <= Math.floor(body.x + r); tx++) {
				if (walkable(g, tx, ty)) continue;
				const cx = body.x < tx ? tx : body.x > tx + 1 ? tx + 1 : body.x;
				const cy = body.y < ty ? ty : body.y > ty + 1 ? ty + 1 : body.y;
				const ex = body.x - cx;
				const ey = body.y - cy;
				const d = Math.sqrt(ex * ex + ey * ey);
				if (d < 1e-9 || r - d <= depth) continue;
				depth = r - d;
				px = ex / d;
				py = ey / d;
			}
			if (px === 0 && py === 0) break;
			body.x += px * (depth + 1e-6);
			body.y += py * (depth + 1e-6);
		}
		if (!walkable(g, Math.floor(body.x), Math.floor(body.y))) {
			body.x = ox;
			body.y = oy;
			return;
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
/** How tall a hero is, for walking in under things. */
var TALL = 1.75;
/** The deepest overlap of a circle with anything solid, as a push out of it: written into `out`, 0 when clear. */
var out = {
	depth: 0,
	x: 0,
	y: 0,
	of: -1
};
function deepest(g, w, x, y, r, z, bold) {
	const R = w.relief, tx = Math.floor(x), ty = Math.floor(y);
	out.depth = 1e-9;
	out.of = -1;
	const hit = (depth, nx, ny, of = -1) => {
		if (depth <= out.depth) return;
		out.depth = depth;
		out.x = nx;
		out.y = ny;
		out.of = of;
	};
	for (const e of R.wallsAt(tx, ty)) {
		const ex = e.x1 - e.x0, ey = e.y1 - e.y0, q = ex * ex + ey * ey;
		const t = ((x - e.x0) * ex + (y - e.y0) * ey) / q, k = t < 0 ? 0 : t > 1 ? 1 : t;
		const ax = x - e.x0 - ex * k, ay = y - e.y0 - ey * k, d = Math.sqrt(ax * ax + ay * ay);
		if (d >= r) continue;
		const side = ax * e.nx + ay * e.ny;
		if (t > 0 && t < 1) hit(side >= 0 ? r - d : r + d, e.nx, e.ny);
		else if (d > 1e-6) hit(r - d, ax / d, ay / d);
	}
	for (const s of R.solidsAt(tx, ty)) {
		if (s.hi <= z + .5 || s.lo >= z + 1.75 || s.of >= 0 && w.gone[s.of] === 1) continue;
		solidPush(s, x, y, r, hit);
	}
	const own = R.own, W = R.width, here = own[ty * W + tx];
	for (let j = Math.floor(y - r); j <= Math.floor(y + r); j++) for (let i = Math.floor(x - r); i <= Math.floor(x + r); i++) {
		if (i < 0 || j < 0 || i >= W || j >= R.height) continue;
		const t = j * W + i, o = own[t];
		let shut = g.walk[t] === 0 && w.open[t] === 1;
		if (!shut && !bold && R.pool[t] >= 0) shut = true;
		if (!shut && o >= 0 && o !== here && here >= 0) {
			const px = x < i ? i + .02 : x > i + 1 ? i + .98 : x, py = y < j ? j + .02 : y > j + 1 ? j + .98 : y, h = R.height_(px, py);
			if (h > z + .5 || !bold && h < z - .7) shut = true;
		}
		if (!shut) continue;
		const cx = x < i ? i : x > i + 1 ? i + 1 : x, cy = y < j ? j : y > j + 1 ? j + 1 : y, ex = x - cx, ey = y - cy, d = Math.sqrt(ex * ex + ey * ey);
		if (d > 1e-9 && d < r) hit(r - d, ex / d, ey / d);
	}
	return out.depth > 1e-9;
}
function solidPush(s, x, y, r, hit) {
	const dx = x - s.x, dy = y - s.y;
	if (s.hy === 0) {
		const d = Math.sqrt(dx * dx + dy * dy);
		if (d >= r + s.hx) return;
		if (d > 1e-6) hit(r + s.hx - d, dx / d, dy / d, s.of);
		else hit(r + s.hx, 1, 0, s.of);
		return;
	}
	const a = dx * s.ux + dy * s.uy, b = -dx * s.uy + dy * s.ux;
	const ca = a < -s.hx ? -s.hx : a > s.hx ? s.hx : a, cb = b < -s.hy ? -s.hy : b > s.hy ? s.hy : b;
	const ea = a - ca, eb = b - cb, d = Math.sqrt(ea * ea + eb * eb);
	if (d >= r) return;
	if (d > 1e-6) {
		const na = ea / d, nb = eb / d;
		hit(r - d, na * s.ux - nb * s.uy, na * s.uy + nb * s.ux, s.of);
		return;
	}
	const pa = s.hx - Math.abs(a), pb = s.hy - Math.abs(b);
	if (pa < pb) {
		const q = a < 0 ? -1 : 1;
		hit(r + pa, q * s.ux, q * s.uy, s.of);
	} else {
		const q = b < 0 ? -1 : 1;
		hit(r + pb, -q * s.uy, q * s.ux, s.of);
	}
}
function overlaps(g, w, x, y, r, z) {
	const t = Math.floor(y) * g.width + Math.floor(x);
	if ((w.relief.own[t] ?? -1) < 0 && (z === void 0 || (w.relief.pool[t] ?? -1) < 0) && !insideAny(w.relief, x, y)) return true;
	return deepest(g, w, x, y, r, z ?? w.relief.height_(x, y), z !== void 0);
}
/** Inside some room's outline (tiles only know about their middles). */
function insideAny(R, x, y) {
	const tx = Math.floor(x), ty = Math.floor(y);
	for (let j = -1; j <= 1; j++) for (let i = -1; i <= 1; i++) {
		const t = (ty + j) * R.width + tx + i, o = R.own[t] ?? -1;
		if (o >= 0 && insideLoop(R.outlines[o].pts, x, y)) return true;
	}
	return false;
}
/** The breakable a body ran into on its last move, −1 = none. */
var touched = -1;
function slide(g, w, body, dx, dy, r) {
	touched = -1;
	const len = Math.sqrt(dx * dx + dy * dy);
	if (len === 0) return;
	const bold = body.z !== void 0, steps = Math.max(1, Math.ceil(len / .2));
	const reach = bold ? r : Math.min(r, .75);
	for (let i = 0; i < steps; i++) {
		const ox = body.x, oy = body.y;
		body.x += dx / steps;
		body.y += dy / steps;
		let clear = false;
		for (let k = 0; k < 6; k++) {
			const z = bold ? body.z : w.relief.height_(body.x, body.y);
			if (!deepest(g, w, body.x, body.y, reach, z, bold)) {
				clear = true;
				break;
			}
			if (out.of >= 0) touched = out.of;
			body.x += out.x * (out.depth + 1e-6);
			body.y += out.y * (out.depth + 1e-6);
		}
		if (!clear || !fine(w.relief, body.x, body.y, bold)) {
			if (!fine(w.relief, body.x, body.y, bold) || out.depth > .12) {
				body.x = ox;
				body.y = oy;
				return;
			}
		}
	}
}
function fine(R, x, y, bold) {
	const t = Math.floor(y) * R.width + Math.floor(x);
	return (R.own[t] ?? -1) >= 0 || bold && (R.pool[t] ?? -1) >= 0 || insideAny(R, x, y);
}
/** What is under the feet at (x, y) for someone at height z: the ground, or the highest top they stand over. */
function floorUnder(w, x, y, z) {
	let h = w.relief.height_(x, y);
	for (const s of w.relief.solidsAt(Math.floor(x), Math.floor(y))) {
		if (s.hi <= h || s.hi > z + .5 || s.of >= 0 && w.gone[s.of] === 1) continue;
		const dx = x - s.x, dy = y - s.y;
		if (s.hy === 0) {
			if (dx * dx + dy * dy > (s.hx + .16) * (s.hx + .16)) continue;
		} else if (Math.abs(dx * s.ux + dy * s.uy) > s.hx + .16 || Math.abs(-dx * s.uy + dy * s.ux) > s.hy + .16) continue;
		h = s.hi;
	}
	return h;
}
/** Is there room over someone's head to rise to z? The lowest underside above them, or Infinity. */
function roofOver(w, x, y, z) {
	let h = 1e400;
	for (const s of w.relief.solidsAt(Math.floor(x), Math.floor(y))) {
		if (s.lo < z + 1.75 - .3 || s.lo >= h || s.of >= 0 && w.gone[s.of] === 1) continue;
		const dx = x - s.x, dy = y - s.y;
		if (s.hy === 0 ? dx * dx + dy * dy < s.hx * s.hx : Math.abs(dx * s.ux + dy * s.uy) < s.hx && Math.abs(-dx * s.uy + dy * s.ux) < s.hy) h = s.lo;
	}
	return h;
}
var JUMP = 8.35;
function fall(w, b, dt) {
	const floor = floorUnder(w, b.x, b.y, b.z);
	if (b.vz <= 0 && b.z - floor < .5700000000000001 && b.vz > -.001) {
		b.z = floor;
		b.vz = 0;
		return true;
	}
	b.vz -= 21 * dt;
	let z = b.z + b.vz * dt;
	if (b.vz > 0) {
		const roof = roofOver(w, b.x, b.y, b.z);
		if (z + 1.75 > roof) {
			z = Math.max(b.z, roof - TALL);
			b.vz = 0;
		}
	}
	if (b.vz <= 0 && z <= floor) {
		b.z = floor;
		b.vz = 0;
		return true;
	}
	b.z = z;
	return false;
}
// src/core/combat/loadout.ts
/** Multiplies every amount in a list of effects. */
/**
* Multiplies the damage numbers in a list of effects. `weapon` also scales
* weapon strikes (talents do; levels don't, since the weapon itself grows).
*/
function scaleFx$1(list, mult, weapon = false) {
	return list.map((fx) => {
		switch (fx.k) {
			case "strike": return {
				...fx,
				...weapon ? { weapon: fx.weapon * mult } : {},
				...fx.flat ? { flat: fx.flat * mult } : {}
			};
			case "damage":
			case "dot":
			case "meteor": return {
				...fx,
				amount: fx.amount * mult
			};
			case "aoe": return {
				...fx,
				...fx.amount ? { amount: fx.amount * mult } : {},
				...weapon && fx.weapon ? { weapon: fx.weapon * mult } : {}
			};
			case "missile": return {
				...fx,
				then: scaleFx$1(fx.then, mult, weapon)
			};
			case "summon": return {
				...fx,
				ally: {
					...fx.ally,
					damage: fx.ally.damage * mult,
					...fx.ally.pulse?.damage ? { pulse: {
						...fx.ally.pulse,
						damage: fx.ally.pulse.damage * mult
					} } : {}
				}
			};
			default: return fx;
		}
	});
}
// src/core/hero/stats.ts
function addMods(into, mods, times = 1) {
	for (const k of Object.keys(mods)) into[k] = (into[k] ?? 0) + (mods[k] ?? 0) * times;
	return into;
}
var CLASS_MAIN = {
	warrior: "str",
	paladin: "str",
	deathknight: "str",
	shaman: "int",
	hunter: "agi",
	rogue: "agi",
	druid: "int",
	priest: "int",
	mage: "int",
	warlock: "int"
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
/**
* How much of an attribute (or flat health/mana) it takes for the same effect
* at a level: like WoW's ratings, numbers grow with level but don't run away.
* Level 1 = 1, level 100 ≈ 16.
*/
function attributeDivisor(level) {
	return 1 + (Math.max(1, level) - 1) * .15;
}
/** Base health and damage grow 4 % per level (level 100 ≈ 49×); monsters grow the same way. */
function levelScale(level) {
	return Math.pow(1.04, Math.max(1, Math.min(100, level)) - 1);
}
/** Final stats for a class, from summed modifiers (level, talents, gear, passives). */
function resolveStats(classId, mods, level = 1) {
	const cls = CLASSES[classId];
	const k = attributeDivisor(level);
	const main = CLASS_MAIN[classId];
	const str = (mods.str ?? 0) / k;
	const agi = (mods.agi ?? 0) / k;
	const int = (mods.int ?? 0) / k;
	const sta = (mods.sta ?? 0) / k;
	const mainValue = main === "str" ? str : main === "agi" ? agi : int;
	return {
		maxHp: Math.round((cls.maxHp + sta * 3 + str * .5 + (mods.maxHp ?? 0) / k) * levelScale(level) * (1 + (mods.health ?? 0))),
		damageMult: 1 + mainValue * .01 + (mods.damage ?? 0),
		attackSpeedMult: 1 + agi * .003 + (mods.attackSpeed ?? 0),
		speed: cls.speed * (1 + Math.min(.5, mods.speed ?? 0)),
		armor: Math.min(.6, Math.max(0, mods.armor ?? 0)),
		crit: Math.min(.6, agi * .001 + mainValue * .001 + (mods.crit ?? 0)),
		critMult: 1.5 + (mods.critDamage ?? 0),
		kraftMax: Math.round(BASE_KRAFT.max + int * 2 + (mods.kraftMax ?? 0) / k),
		kraftRegen: BASE_KRAFT.regen + (mods.kraftRegen ?? 0),
		cooldownMult: 1 - Math.min(.4, mods.cooldown ?? 0),
		lifesteal: Math.min(.3, mods.lifesteal ?? 0),
		potions: POTIONS.perRaid + Math.floor(mods.potions ?? 0),
		potionHeal: POTIONS.heal + (mods.potionHeal ?? 0),
		dashCooldown: Math.max(1.5, DASH.cooldown + (mods.dashCooldown ?? 0)),
		goldFind: 1 + (mods.goldFind ?? 0),
		spellPower: 1 + mainValue * .01 + (mods.spellPower ?? 0),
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
// src/core/run/cards.ts
var TIERS = [
	{
		id: "vanlig",
		name: "Vanlig",
		weight: 52,
		mult: 1,
		rolls: 1
	},
	{
		id: "uvanlig",
		name: "Uvanlig",
		weight: 27,
		mult: 1.5,
		rolls: 1
	},
	{
		id: "sjelden",
		name: "Sjelden",
		weight: 13,
		mult: 1.5,
		rolls: 2
	},
	{
		id: "episk",
		name: "Episk",
		weight: 6,
		mult: 1.8,
		rolls: 2
	},
	{
		id: "legendarisk",
		name: "Legendarisk",
		weight: 2.2,
		mult: 2.2,
		rolls: 3
	}
];
var pct = (v) => `${Math.round(v * 100)} %`;
var LIFTS = {
	styrke: {
		name: "Rå styrke",
		mods: {
			damage: .12,
			spellPower: .12
		},
		text: (k) => `+${pct(.12 * k)} skade med alt`
	},
	hurtighet: {
		name: "Raske hender",
		mods: { attackSpeed: .1 },
		text: (k) => `+${pct(.1 * k)} angreps- og kastefart`
	},
	blikk: {
		name: "Falkeblikk",
		mods: { crit: .07 },
		text: (k) => `+${pct(.07 * k)} sjanse for kritisk treff`
	},
	hud: {
		name: "Jernhud",
		mods: { armor: .07 },
		text: (k) => `${pct(.07 * k)} mindre skade`
	},
	hjerte: {
		name: "Stort hjerte",
		mods: { health: .13 },
		text: (k) => `+${pct(.13 * k)} liv, og fyller på like mye`
	},
	fot: {
		name: "Lette føtter",
		mods: { speed: .06 },
		text: (k) => `+${pct(.06 * k)} løpefart`
	},
	torst: {
		name: "Blodtørst",
		mods: { lifesteal: .035 },
		text: (k) => `${(3.5 * k).toFixed(1).replace(".0", "").replace(".", ",")} % av skaden blir til liv`
	},
	flyt: {
		name: "Klart hode",
		mods: { cooldown: .08 },
		text: (k) => `Evnene er klare ${pct(.08 * k)} fortere`
	}
};
var LIFT_IDS = Object.keys(LIFTS);
var w = (classId, engine, school, partner, name, text, evoName, evoText) => ({
	classId,
	engine,
	school,
	partner,
	name,
	text,
	evo: {
		name: evoName,
		text: evoText
	}
});
var POWERS = {
	oksevirvel: w("warrior", "kniver", "physical", "styrke", "Øksevirvel", "Kasteøkser går i ring rundt deg", "Øksestormen", "Dobbelt så mange, i to ringer"),
	jordskjelv: w("warrior", "hammer", "physical", "hud", "Jordskjelv", "Bakken sprekker foran deg og slår dem over ende", "Landskredet", "Tre sprekker i vifte"),
	stridsnag: w("warrior", "torner", "physical", "hjerte", "Stridsnag", "Den som slår deg, får igjen med renter", "Berserkens nag", "Slår ut av seg selv hvert andre sekund"),
	dommens: w("paladin", "hammer", "holy", "hud", "Dommens hammer", "En hammer av lys faller og bedøver", "Den siste dom", "Tre hammere i vifte"),
	vigslet: w("paladin", "lysbronn", "holy", "hjerte", "Vigslet grunn", "Jorda under deg legger deg og svir de andre", "Hellig mark", "Dobbelt så stor, dobbelt så sterk"),
	lysskjold: w("paladin", "kniver", "holy", "hurtighet", "Vernende skjold", "Skjold av lys kretser rundt deg", "Skjoldborgen", "Dobbelt så mange, i to ringer"),
	rimstorm: w("deathknight", "frostpuls", "frost", "hud", "Rimstorm", "En ring av rim skader og sinker alle nær deg", "Fimbulvinter", "Ringen fryser dem fast"),
	pestsky: w("deathknight", "giftsky", "shadow", "torst", "Pestsky", "Alle nær deg råtner på rot", "Svartedauden", "Skyen er dobbelt så stor"),
	runeblad: w("deathknight", "kniver", "frost", "styrke", "Dansende runeblad", "Runesverd slåss ved siden av deg", "De dødes dans", "Dobbelt så mange, i to ringer"),
	kjedelyn: w("shaman", "lyn", "nature", "blikk", "Kjedelyn", "Slår ned i en fiende og hopper videre", "Uvær", "Tre lyn om gangen"),
	jordstoet: w("shaman", "hammer", "nature", "hjerte", "Jordstøt", "Et totem slår i bakken og bedøver", "Jordens vrede", "Tre støt i vifte"),
	lavautbrudd: w("shaman", "ildregn", "fire", "styrke", "Lavautbrudd", "Glødende stein faller på fiendene", "Vulkanen", "Dobbelt så mange, dobbelt så store"),
	haukeflokk: w("hunter", "aander", "physical", "hurtighet", "Haukeflokk", "Hauker stuper på fiendene helt selv", "Ørnenes konge", "De stuper dobbelt så ofte"),
	pilregn: w("hunter", "ildregn", "physical", "blikk", "Pilregn", "Piler hagler ned over dem", "Himmelen formørkes", "Dobbelt så mange, dobbelt så tett"),
	snarespor: w("hunter", "glodspor", "nature", "fot", "Snarespor", "Tornefeller blir liggende der du har løpt", "Tornekrattet", "Sporet er dobbelt så bredt"),
	knivvifte: w("rogue", "kniver", "physical", "fot", "Knivvifte", "Kniver virvler rundt deg", "Knivstormen", "Dobbelt så mange, i to ringer"),
	giftdunst: w("rogue", "giftsky", "nature", "torst", "Giftdunst", "Alle nær deg puster inn noe de burde latt være", "Dødens pust", "Skyen er dobbelt så stor"),
	skyggesteg: w("rogue", "glodspor", "shadow", "flyt", "Skyggesteg", "Skyggen din skjærer i dem som følger etter", "Nattens kappe", "Skyggen er dobbelt så bred"),
	tornekaape: w("druid", "torner", "nature", "hjerte", "Tornekåpe", "Den som slår deg, stikker seg", "Villrosen", "Tornene skyter ut hvert andre sekund"),
	skogsaander: w("druid", "aander", "nature", "hurtighet", "Skogsånder", "Små lys fra skogen finner fiendene selv", "Skogens hær", "De kommer dobbelt så ofte"),
	stjernefall: w("druid", "ildregn", "arcane", "styrke", "Stjernefall", "Stjerner faller på fiendene", "Stjernenatt", "Dobbelt så mange, dobbelt så store"),
	boennboelge: w("priest", "lysbronn", "holy", "torst", "Bønnens bølge", "En bølge av lys leger deg og svir de andre", "Soloppgang", "Dobbelt så stor, dobbelt så sterk"),
	skyggevesen: w("priest", "aander", "shadow", "hurtighet", "Skyggevesener", "Skygger flyr ut og finner fiendene selv", "Skyggetoget", "De kommer dobbelt så ofte"),
	lysnova: w("priest", "frostpuls", "holy", "flyt", "Blendende lys", "En ring av lys skader og sinker alle nær deg", "Åpenbaringen", "Ringen holder dem fast"),
	frostnova: w("mage", "frostpuls", "frost", "hud", "Frostnova", "En kald ring som skader og sinker alle nær deg", "Istiden", "Ringen fryser dem fast"),
	meteorregn: w("mage", "ildregn", "fire", "styrke", "Meteorregn", "Brennende stein faller på fiendene", "Dommedag", "Dobbelt så mange, dobbelt så store"),
	arkane: w("mage", "aander", "arcane", "flyt", "Arkane gnister", "Gnister flyr ut og finner fiendene selv", "Arkant fyrverkeri", "De kommer dobbelt så ofte"),
	sjelejegere: w("warlock", "aander", "shadow", "hurtighet", "Sjelejegere", "Bundne sjeler jager fiendene for deg", "Den ville jakt", "De kommer dobbelt så ofte"),
	felild: w("warlock", "glodspor", "fire", "fot", "Felild", "Det brenner grønt der du har løpt", "Helvetesveien", "Sporet er dobbelt så bredt"),
	forbannelse: w("warlock", "giftsky", "shadow", "torst", "Forbannelsen", "Alle nær deg visner", "Undergangen", "Skyen er dobbelt så stor")
};
var POWER_IDS = Object.keys(POWERS);
/** One point; the text for so many. */
var BUFFS = {
	kraft: {
		step: .2,
		text: (v) => `+${pct(v)} virkning`
	},
	krit: {
		step: .1,
		text: (v) => `+${pct(v)} sjanse for kritisk`
	},
	fart: {
		step: .1,
		text: (v) => `Klar ${pct(v)} fortere`
	},
	bredde: {
		step: .16,
		text: (v) => `+${pct(v)} større område`
	},
	ekko: {
		step: .14,
		text: (v) => `${pct(v)} sjanse for at den går av to ganger`
	},
	flere: {
		step: 1,
		text: (v) => v < 1.5 ? "Treffer én fiende til" : `Treffer ${Math.round(v)} fiender til`
	},
	etter: {
		step: .25,
		text: (v) => `Skader ${pct(v)} til over fire sekunder`
	},
	liv: {
		step: .06,
		text: (v) => `${pct(v)} av skaden blir til liv`
	},
	smell: {
		step: 1,
		special: true,
		text: () => "Hvert treff smeller i alle innen fire meter"
	},
	dobbel: {
		step: 1,
		special: true,
		text: () => "Går alltid av en gang til, med halv kraft"
	},
	frys: {
		step: 1,
		special: true,
		text: () => "Lammer den som blir truffet i et sekund"
	},
	gratis: {
		step: 1,
		special: true,
		text: () => "Koster ingenting"
	}
};
/** Most of it a spell can have. */
var CAP = {
	fart: .5,
	ekko: .8,
	krit: .6,
	bredde: 1.2,
	flere: 5,
	liv: .3
};
var flat = (s) => s.effects.flatMap((f) => f.k === "missile" ? [f, ...f.then] : [f]);
var HURTS = /* @__PURE__ */ new Set([
	"strike",
	"damage",
	"dot",
	"meteor"
]);
var schoolOfSpell = (s) => flat(s).find((f) => "school" in f && !!f.school)?.school ?? "physical";
/** What can be made better about a spell: [plain, special]. */
function buffsFor(s) {
	const fx = flat(s);
	const hurts = fx.some((f) => HURTS.has(f.k) || f.k === "aoe" && !!(f.amount || f.weapon));
	const heals = fx.some((f) => f.k === "heal" || f.k === "hot" || f.k === "absorb");
	const single = s.range !== "self" && fx.some((f) => HURTS.has(f.k)), wide = fx.some((f) => f.k === "aoe" || f.k === "meteor");
	const plain = [], special = [];
	if (hurts || heals) plain.push("kraft");
	if (hurts) plain.push("krit", "ekko", "liv");
	if (hurts && single) plain.push("etter", "flere");
	if (wide) plain.push("bredde");
	if (s.cooldown >= 4 || s.cast > 0) plain.push("fart");
	if (hurts) special.push("dobbel");
	if (hurts && single) special.push("smell", "frys");
	if (Object.values(s.cost).some((v) => typeof v === "number" && v > 0)) special.push("gratis");
	return [plain, special];
}
var RELICS = {
	blodring: {
		slot: "ring",
		name: "Blodring",
		icon: "🩸",
		mods: { lifesteal: .05 },
		text: (k) => `${pct(.05 * k)} av skaden blir til liv`
	},
	gnistring: {
		slot: "ring",
		name: "Gnistring",
		icon: "⚡",
		mods: { attackSpeed: .12 },
		text: (k) => `+${pct(.12 * k)} angreps- og kastefart`
	},
	steinring: {
		slot: "ring",
		name: "Steinring",
		icon: "🔰",
		mods: { armor: .1 },
		text: (k) => `${pct(.1 * k)} mindre skade`
	},
	rovring: {
		slot: "ring",
		name: "Rovdyrets ring",
		icon: "👁️",
		mods: {
			crit: .09,
			critDamage: .2
		},
		text: (k) => `+${pct(.09 * k)} kritisk, og kritiske treff slår hardere`
	},
	hjertestein: {
		slot: "amulett",
		name: "Hjertestein",
		icon: "❤️",
		mods: { health: .2 },
		text: (k) => `+${pct(.2 * k)} liv`
	},
	solstein: {
		slot: "amulett",
		name: "Solstein",
		icon: "💠",
		mods: {
			damage: .15,
			spellPower: .15
		},
		text: (k) => `+${pct(.15 * k)} skade med alt`
	},
	timeglass: {
		slot: "smykke",
		name: "Lommetimeglass",
		icon: "⏳",
		mods: { cooldown: .12 },
		text: (k) => `Evnene er klare ${pct(.12 * k)} fortere`
	},
	vindfjaer: {
		slot: "brosje",
		name: "Vindfjær",
		icon: "🥾",
		mods: { speed: .1 },
		does: "hopp",
		text: (k) => `+${pct(.1 * k)} løpefart, og du hopper høyere`
	},
	kloever: {
		slot: "smykke",
		name: "Firkløver",
		icon: "🍀",
		does: "hell",
		text: (k) => `Mer hell: bedre kort resten av hulen (+${Math.round(k)})`
	},
	ugle: {
		slot: "brosje",
		name: "Uglebrosje",
		icon: "🦉",
		does: "laering",
		text: (k) => `Gløden vokser ${pct(.2 * k)} fortere`
	},
	beger: {
		slot: "smykke",
		name: "Bunnløst beger",
		icon: "🍷",
		does: "beger",
		text: (k) => `${1 + Math.floor(k / 1.5)} drikker med en gang, og de virker bedre`,
		mods: { potionHeal: .15 }
	},
	foniks: {
		slot: "smykke",
		name: "Fønikspust",
		icon: "🔥",
		does: "foniks",
		text: () => "Faller du, reiser du deg igjen med halvt liv. Én gang."
	},
	goldgaas: {
		slot: "smykke",
		name: "Gullgåsa",
		icon: "🪙",
		does: "gull",
		text: (k) => `Alt du knuser, har ${pct(.6 * k)} mer gull i seg`
	}
};
var RELIC_IDS = Object.keys(RELICS);
var SLOT_ICON = {
	halskjede: "slot-neck",
	ring: "slot-ring",
	smykke: "slot-trinket",
	brosje: "🎖️",
	amulett: "📿"
};
var SLOT_NAME = {
	halskjede: "Halskjede",
	ring: "Ring",
	smykke: "Klenodium",
	brosje: "Brosje",
	amulett: "Amulett"
};
var parse = (id) => {
	const [kind = "", what = "", tier = "0", rolled = ""] = id.split(":");
	return {
		kind,
		what,
		tier: Math.max(0, Math.min(4, Number(tier) || 0)),
		buffs: rolled ? rolled.split(",").map((b) => {
			const [n, v] = b.split("=");
			return [n, Number(v) || 0];
		}).filter(([n]) => n in BUFFS) : []
	};
};
function sumOf(cards) {
	const out = {
		mods: {},
		spells: {},
		powers: {},
		evos: {},
		lifts: {},
		relics: {},
		taken: {}
	};
	const mods = (m, k) => {
		for (const [q, v] of Object.entries(m)) out.mods[q] = (out.mods[q] ?? 0) + v * k;
	};
	for (const [id, n] of Object.entries(cards)) for (let i = 0; i < n; i++) {
		const c = parse(id), k = TIERS[c.tier].mult;
		const spell = () => {
			const b = out.spells[c.what] ??= {};
			for (const [q, v] of c.buffs) b[q] = Math.min(CAP[q] ?? 99, (b[q] ?? 0) + v);
		};
		if (c.kind === "s") {
			spell();
			out.taken[c.what] = (out.taken[c.what] ?? 0) + 1;
		} else if (c.kind === "n") spell();
		else if (c.kind === "l" && c.what in LIFTS) {
			mods(LIFTS[c.what].mods, k);
			out.lifts[c.what] = (out.lifts[c.what] ?? 0) + 1;
		} else if (c.kind === "p" && c.what in POWERS) out.powers[c.what] = Math.min(5, (out.powers[c.what] ?? 0) + (c.tier >= 2 ? 2 : 1));
		else if (c.kind === "e" && c.what in POWERS) out.evos[c.what] = true;
		else if (c.kind === "j" && c.what in RELICS) {
			const r = RELICS[c.what];
			if (r.mods) mods(r.mods, k);
			out.relics[c.what] = (out.relics[c.what] ?? 0) + k;
		}
	}
	return out;
}
var lines = (buffs) => buffs.map(([b, v]) => ({
	text: BUFFS[b].text(v),
	...BUFFS[b].special ? { star: true } : {}
}));
/** One card as it would look now. Null if it can't be taken (any more). */
function cardOf(id, cards, bar) {
	const c = parse(id), sum = sumOf(cards), t = TIERS[c.tier], base = {
		id,
		tier: c.tier,
		rarity: t.id
	};
	if (c.kind === "s" || c.kind === "n") {
		const s = bar.find((q) => q.id === c.what);
		if (!s || !c.buffs.length) return null;
		if (c.kind === "s") return {
			...base,
			kind: "spell",
			sort: "Evne",
			name: s.name,
			lines: lines(c.buffs),
			rank: (sum.taken[s.id] ?? 0) + 1,
			icon: s.icon,
			school: schoolOfSpell(s)
		};
		const had = Object.keys(cards).filter((q) => q.startsWith(`n:${s.id}:`)).length;
		return {
			...base,
			kind: "jewel",
			sort: "Halskjede",
			name: `${s.name}s kjede`.replace("ss kjede", "s kjede"),
			lines: lines(c.buffs),
			rank: had + 1,
			icon: SLOT_ICON.halskjede,
			badge: s.icon,
			school: schoolOfSpell(s)
		};
	}
	if (c.kind === "l") {
		const l = LIFTS[c.what], had = sum.lifts[c.what] ?? 0;
		if (!l || had >= 6) return null;
		return {
			...base,
			kind: "stat",
			sort: "Styrke",
			name: l.name,
			lines: [{ text: l.text(t.mult) }],
			rank: had + 1,
			max: 6,
			icon: `lift-${c.what}`
		};
	}
	if (c.kind === "p") {
		const x = POWERS[c.what], had = sum.powers[c.what] ?? 0;
		if (!x || had >= 5) return null;
		const rank = Math.min(5, had + (c.tier >= 2 ? 2 : 1));
		return {
			...base,
			kind: "power",
			sort: "Kraft",
			name: x.name,
			lines: [{ text: had ? `Sterkere: fra trinn ${had} til ${rank}` : x.text }, ...had ? [] : [{ text: "Går av seg selv mens du slåss" }]],
			rank,
			max: 5,
			icon: `auto-${x.engine}`,
			school: x.school,
			hint: `Full, og med ${LIFTS[x.partner].name}: ${x.evo.name}`
		};
	}
	if (c.kind === "e") {
		const x = POWERS[c.what];
		if (!x || sum.evos[c.what] || (sum.powers[c.what] ?? 0) < 5 || !sum.lifts[x.partner]) return null;
		return {
			...base,
			tier: 4,
			rarity: "legendarisk",
			kind: "evo",
			sort: "Forvandling",
			name: x.evo.name,
			lines: [{
				text: x.evo.text,
				star: true
			}, { text: `${x.name} blir til noe nytt` }],
			rank: 1,
			max: 1,
			icon: `auto-${x.engine}`,
			school: x.school
		};
	}
	if (c.kind === "j") {
		const r = RELICS[c.what];
		if (!r || r.does === "foniks" && sum.relics.foniks) return null;
		const had = Object.keys(cards).filter((q) => q.startsWith(`j:${c.what}:`)).reduce((n, q) => n + (cards[q] ?? 0), 0);
		return {
			...base,
			kind: "jewel",
			sort: SLOT_NAME[r.slot],
			name: r.name,
			lines: [{
				text: r.text(t.mult),
				...r.does ? { star: true } : {}
			}],
			rank: had + 1,
			icon: SLOT_ICON[r.slot],
			badge: r.icon
		};
	}
	return null;
}
/** Every point of luck lifts the odds of the good ones. */
function tier(rng, luck, least = 0) {
	const odds = TIERS.map((t, i) => i < least ? 0 : t.weight * (1 + luck * .22 * i));
	let pick = rng.next() * odds.reduce((a, b) => a + b, 0);
	for (let i = 0; i < odds.length; i++) if ((pick -= odds[i]) < 0) return i;
	return least;
}
var round$1 = (v) => Math.round(v * 100) / 100;
/** The lines on a spell's card: as many as the tier gives, never the same twice. */
function roll(rng, s, t, had) {
	const [plain, special] = buffsFor(s), T = TIERS[t], out = [];
	const pool = plain.filter((b) => (had[b] ?? 0) < (CAP[b] ?? 99) - .01);
	if (t >= 3) {
		const fresh = special.filter((b) => !had[b]);
		if (fresh.length) out.push(`${fresh[Math.floor(rng.next() * fresh.length)]}=1`);
	}
	for (let i = 0; i < T.rolls && pool.length; i++) {
		const heavy = pool.includes("kraft") && rng.next() < .3 ? pool.indexOf("kraft") : Math.floor(rng.next() * pool.length);
		const [b] = pool.splice(heavy, 1);
		out.push(`${b}=${b === "flere" ? Math.max(1, Math.round(T.mult)) : round$1(BUFFS[b].step * T.mult)}`);
	}
	return out.join(",");
}
/** Three cards, always the same for the same run, hero and moment. */
function drawCards(cards, bar, classId, seed, moment, kind = "evner", least = 0, count = 3) {
	const rng = createRng(hashString(`kort:${seed}:${moment}`)), sum = sumOf(cards), luck = sum.relics.kloever ?? 0;
	const out = [];
	const able = bar.filter((s) => buffsFor(s)[0].length > 0);
	const add = (id) => {
		const what = id.split(":").slice(0, 2).join(":");
		if (out.some((o) => o.startsWith(`${what}:`)) || !cardOf(id, cards, bar)) return false;
		out.push(id);
		return true;
	};
	if (kind === "smykker") {
		for (let i = 0; i < 40 && out.length < count; i++) {
			const t = tier(rng, luck + 1, least);
			if (rng.next() < .4 && able.length) {
				const s = able[Math.floor(rng.next() * able.length)];
				add(`n:${s.id}:${t}:${roll(rng, s, t, sum.spells[s.id] ?? {})}`);
			} else {
				const r = RELIC_IDS[Math.floor(rng.next() * RELIC_IDS.length)];
				add(`j:${r}:${r === "foniks" ? 4 : t}`);
			}
		}
		return out;
	}
	for (const p of POWER_IDS) if (POWERS[p].classId === classId && sum.powers[p] === 5) add(`e:${p}:4`);
	const powers = POWER_IDS.filter((p) => POWERS[p].classId === classId);
	let lifts = 0;
	for (let i = 0; i < 60 && out.length < count; i++) {
		const t = tier(rng, luck, least), q = rng.next();
		if (q < .27) {
			const started = powers.filter((p) => sum.powers[p]);
			add(`p:${started.length && rng.next() < .55 ? started[Math.floor(rng.next() * started.length)] : powers[Math.floor(rng.next() * powers.length)]}:${t}`);
		} else if (q < .45 && lifts === 0) {
			const wanted = powers.filter((p) => (sum.powers[p] ?? 0) >= 3 && !sum.lifts[POWERS[p].partner]).map((p) => POWERS[p].partner);
			if (add(`l:${wanted.length && rng.next() < .6 ? wanted[0] : LIFT_IDS[Math.floor(rng.next() * LIFT_IDS.length)]}:${t}`)) lifts++;
		} else if (able.length) {
			const s = able[Math.floor(rng.next() * able.length)];
			add(`s:${s.id}:${t}:${roll(rng, s, t, sum.spells[s.id] ?? {})}`);
		}
	}
	return out;
}
/** «Glød»: what fills the bar during a run. It starts at 1 in every dungeon and goes out when the run ends. */
var runXpFor = (level) => 26 + level * 8;
/** Each step also makes the hero a little stronger by itself. */
var PER_GLOW = {
	damage: .035,
	spellPower: .035,
	health: .03
};
/** Which hand a step brings: every third is jewellery. */
var handFor = (level) => level % 3 === 0 ? "smykker" : "evner";
var KILL_XP = {
	small: 9,
	mid: 13,
	big: 30,
	boss: 70,
	elite: 2.4
};
// src/core/sim/runLogic.ts
var newRun = (x, y) => ({
	level: 0,
	xp: 0,
	waiting: 0,
	queue: [],
	sum: sumOf({}),
	risen: false,
	hand: null,
	redraws: 2,
	dealt: 0,
	cards: {},
	mods: {},
	timers: {},
	cuts: {},
	trailX: x,
	trailY: y
});
function deal(sim, h) {
	const r = h.run;
	const lo = h.loadouts[h.spec];
	const next = r.queue[0] ?? {
		kind: "evner",
		least: 0
	};
	r.hand = drawCards(r.cards, lo.bar, lo.classId, sim.seed, `${h.id}:${r.dealt++}`, next.kind, next.least);
	if (r.hand.length === 0) {
		r.hand = null;
		r.queue.shift();
		r.waiting = r.queue.length;
	}
}
/** Everyone in the run learns from every kill. */
function gainRunXp(sim, m, events) {
	if (!sim.wow) return;
	const kind = sim.defs[m.type].behaviour.kind;
	const big = sim.defs[m.type].maxHp >= 60;
	const xp = m.boss ? KILL_XP.boss : (big ? KILL_XP.big : kind === "guard" || kind === "archer" || kind === "healer" ? KILL_XP.mid : KILL_XP.small) * (m.elite ? KILL_XP.elite : 1);
	for (const h of sim.heroes) {
		const r = h.run;
		r.xp += xp * (1 + .2 * (r.sum.relics.ugle ?? 0));
		while (r.xp >= runXpFor(r.level)) {
			r.xp -= runXpFor(r.level);
			r.level++;
			r.queue.push({
				kind: handFor(r.level),
				least: 0
			});
			r.waiting = r.queue.length;
			events.push({
				type: "runLevel",
				level: r.level,
				hero: h.id
			});
		}
	}
}
/** A chest holds jewellery: one of three, and never the plainest. */
function gainHand(sim) {
	if (!sim.wow) return;
	const r = sim.hero.run;
	r.queue.push({
		kind: "smykker",
		least: 1
	});
	r.waiting = r.queue.length;
}
function pick$1(sim, i, events) {
	const h = sim.hero, r = h.run;
	const id = r.hand?.[i];
	if (!id || !cardOf(id, r.cards, sim.loadout.bar)) return;
	r.cards[id] = (r.cards[id] ?? 0) + 1;
	r.hand = null;
	r.queue.shift();
	r.waiting = r.queue.length;
	r.sum = sumOf(r.cards);
	if (id.startsWith("j:beger:")) h.potions = Math.min(9, h.potions + 1 + Math.floor((r.sum.relics.beger ?? 1) / 1.5));
	const before = r.mods.health ?? 0;
	r.mods = addMods(r.sum.mods, PER_GLOW, r.level);
	const more = (r.mods.health ?? 0) - before;
	if (more > 0) {
		const add = Math.round(sim.loadout.stats.maxHp * more);
		h.maxHp += add;
		if (!h.dead) h.hp += add;
	}
	events.push({
		type: "cardPicked",
		id
	});
}
/** How much of something this run has given a spell. */
var spellCard = (sim, s, buff) => sim.hero.run.sum.spells[s.id]?.[buff] ?? 0;
/** How a spell's effects look with this run's cards on it. */
function tuned(sim, s) {
	const b = sim.hero.run.sum.spells[s.id];
	if (!b) return s.effects;
	const kraft = 1 + (b.kraft ?? 0), wide = 1 + (b.bredde ?? 0);
	const one = (list) => list.flatMap((f) => {
		switch (f.k) {
			case "heal":
			case "hot":
			case "absorb": return [{
				...f,
				fraction: f.fraction * kraft
			}];
			case "missile": return [{
				...f,
				then: one(f.then)
			}];
			case "meteor": return [{
				...f,
				amount: f.amount * kraft,
				radius: f.radius * wide
			}];
			case "aoe": return [{
				...scaleFx$1([f], kraft, true)[0],
				radius: f.radius * wide,
				...b.krit ? { crit: b.krit } : {},
				...b.liv ? { leech: b.liv } : {}
			}];
			case "strike":
			case "damage": {
				const hit = {
					...scaleFx$1([f], kraft, true)[0],
					...b.krit ? { crit: b.krit } : {},
					...b.liv ? { leech: b.liv } : {}
				};
				const more = [];
				if (b.etter) {
					const all = (f.k === "strike" ? sim.auto.damage * f.weapon + (f.flat ?? 0) : f.amount) * kraft * b.etter;
					more.push({
						k: "dot",
						id: `etter-${s.id}`,
						amount: all / 4,
						seconds: 4,
						every: 1,
						school: f.school ?? "physical"
					});
				}
				if (b.frys) more.push({
					k: "debuff",
					stun: 1
				});
				return [hit, ...more];
			}
			case "dot": return [{
				...f,
				amount: f.amount * kraft
			}];
			default: return [f];
		}
	});
	return one(s.effects);
}
/** What happens on top of a spell: more targets, a repeat, and the master's bang. */
function afterSpell(sim, s, target, again, events) {
	const spread = Math.round(spellCard(sim, s, "flere"));
	if (spread > 0 && target?.kind === "monster") {
		const m = sim.monsters[target.id];
		if (m) for (const o of awake(sim, m.x, m.y, 8).filter((q) => q.id !== m.id).slice(0, spread)) again({
			kind: "monster",
			id: o.id
		}, .6);
	}
	const echo = spellCard(sim, s, "ekko");
	if (spellCard(sim, s, "dobbel") > 0) {
		again(target, .5);
		events.push({ type: "echo" });
	}
	if (echo > 0 && sim.rng.next() < echo) {
		again(target, .7);
		events.push({ type: "echo" });
	}
	if (spellCard(sim, s, "smell") > 0) {
		const m = target?.kind === "monster" ? sim.monsters[target.id] : null;
		const h = sim.hero;
		burst(sim, m?.x ?? h.x, m?.y ?? h.y, 4, power(sim) * 1.1, schoolOf(s), events, false);
	}
}
var schoolOf = (s) => s.effects.flatMap((f) => f.k === "missile" ? [f, ...f.then] : [f]).find((f) => "school" in f && !!f.school)?.school ?? "physical";
/** Enemies that are already in the fight: powers never wake a sleeping group. */
function awake(sim, x, y, r) {
	const out = [];
	for (const m of sim.monsters) {
		if (m.mode === "dead" || m.reserve || !m.aware || m.boss && !sim.bossPulled && sim.map.bossRoom >= 0) continue;
		const d = Math.sqrt((m.x - x) ** 2 + (m.y - y) ** 2) - sim.defs[m.type].radius;
		if (d <= r && hasLineOfSight(sim.grid, x, y, m.x, m.y)) out.push([d, m]);
	}
	return out.sort((a, b) => a[0] - b[0] || a[1].id - b[1].id).map((e) => e[1]);
}
/** A power's strength follows the hero's own weapon. */
var power = (sim) => sim.auto.damage;
function burst(sim, x, y, radius, amount, school, events, show = true, fx) {
	if (show) events.push({
		type: "pulse",
		x,
		y,
		radius,
		school
	});
	for (const m of awake(sim, x, y, radius)) {
		heroHit(sim, {
			kind: "monster",
			id: m.id
		}, amount, school, true, events, {
			fromX: x,
			fromY: y
		});
		if (m.mode === "dead" || !fx) continue;
		if (fx.slow) m.slowTicks = Math.max(m.slowTicks, ticks(m.boss ? fx.slow / 2 : fx.slow));
		if (!m.boss && fx.root) m.rootTicks = Math.max(m.rootTicks, ticks(fx.root));
		if (!m.boss && fx.stun) m.stunTicks = Math.max(m.stunTicks, ticks(m.elite ? fx.stun / 2 : fx.stun));
	}
}
/** Where the knives are right now: the simulation and the screen agree. */
function knives(h, tick) {
	const id = Object.keys(h.run.sum.powers).find((p) => POWERS[p].engine === "kniver");
	if (!id) return [];
	const n = h.run.sum.powers[id], evo = !!h.run.sum.evos[id];
	const out = [];
	const ring = (count, radius, spin) => {
		for (let i = 0; i < count; i++) {
			const a = i / count * 6.283185307179586 + tick * spin;
			out.push({
				x: h.x + Math.cos(a) * radius,
				y: h.y + Math.sin(a) * radius,
				r: radius
			});
		}
	};
	ring(n + 1, 2.7, .17);
	if (evo) ring(n + 3, 4.6, -.13);
	return out;
}
function fire$1(sim, id, rank, school, evo, events) {
	const h = sim.hero;
	const P = power(sim) * (evo ? 1.35 : 1);
	switch (id) {
		case "lyn": {
			const near = awake(sim, h.x, h.y, 15);
			if (near.length === 0) return .4;
			for (let b = 0; b < (evo ? 3 : 1); b++) {
				let at = near[b % near.length];
				const line = [[h.x, h.y]];
				const hit = /* @__PURE__ */ new Set();
				for (let i = 0; i <= rank && at; i++) {
					hit.add(at.id);
					line.push([at.x, at.y]);
					heroHit(sim, {
						kind: "monster",
						id: at.id
					}, P * .95 * .9 ** i, school, true, events);
					const from = at;
					at = awake(sim, from.x, from.y, 8).find((m) => !hit.has(m.id));
				}
				events.push({
					type: "chain",
					line,
					school
				});
			}
			return 3.2;
		}
		case "frostpuls":
			if (awake(sim, h.x, h.y, 6).length === 0) return .4;
			burst(sim, h.x, h.y, 5 + rank * .4, P * (.6 + .18 * rank), school, events, true, evo ? {
				root: 1.6,
				slow: 4
			} : { slow: 2 + rank * .3 });
			return 5;
		case "ildregn": {
			const near = awake(sim, h.x, h.y, 16);
			if (near.length === 0) return .4;
			const n = (1 + Math.floor(rank / 2)) * (evo ? 2 : 1), radius = evo ? 3.6 : 2.3;
			for (let i = 0; i < n; i++) {
				const m = near[Math.floor(sim.rng.next() * near.length)];
				const total = ticks(.8 + i * .2);
				sim.strikes.push({
					owner: sim.active,
					x: m.x,
					y: m.y,
					radius,
					damage: P * (1.1 + .22 * rank) * sim.powerMult(true),
					ticks: total,
					total
				});
				events.push({
					type: "strikeIncoming",
					x: m.x,
					y: m.y,
					radius,
					delay: total / 20,
					school
				});
			}
			return 4.5;
		}
		case "aander": {
			const near = awake(sim, h.x, h.y, 18);
			if (near.length === 0) return .4;
			for (let i = 0; i <= rank; i++) {
				const m = near[i % near.length];
				applyFx(sim, {
					k: "missile",
					speed: 11 + i % 3,
					look: "bolt",
					school,
					then: [{
						k: "damage",
						amount: P * (.62 + .06 * rank),
						school
					}]
				}, {
					target: {
						kind: "monster",
						id: m.id
					},
					mult: 1,
					combo: 1,
					spell: true,
					school
				}, events);
			}
			return evo ? 1.7 : 3.4;
		}
		case "torner":
			if (!evo || awake(sim, h.x, h.y, 5).length === 0) return .5;
			burst(sim, h.x, h.y, 5, P * (.5 + .12 * rank), school, events);
			return 2;
		case "lysbronn": {
			if (awake(sim, h.x, h.y, 7).length === 0 && h.hp >= h.maxHp) return .5;
			const heal = Math.min(h.maxHp - h.hp, Math.round(h.maxHp * (.02 + .008 * rank) * (evo ? 2 : 1)));
			if (heal > 0) {
				h.hp += heal;
				events.push({
					type: "heroHeal",
					amount: heal,
					target: h.id
				});
			}
			burst(sim, h.x, h.y, evo ? 8 : 4.5, P * (.45 + .12 * rank) * (evo ? 1.5 : 1), school, events);
			return 5;
		}
		case "glodspor": {
			const r = h.run;
			if ((h.x - r.trailX) ** 2 + (h.y - r.trailY) ** 2 < 1.6 * 1.6) return .05;
			if (awake(sim, h.x, h.y, 16).length > 0) {
				const radius = evo ? 2.4 : 1.3;
				for (const d of [
					.4,
					1.2,
					2
				]) {
					const total = ticks(d);
					sim.strikes.push({
						owner: sim.active,
						x: r.trailX,
						y: r.trailY,
						radius,
						damage: P * (.3 + .09 * rank) * sim.powerMult(true),
						ticks: total,
						total,
						quiet: true
					});
				}
				events.push({
					type: "ember",
					x: r.trailX,
					y: r.trailY,
					radius,
					school
				});
			}
			r.trailX = h.x;
			r.trailY = h.y;
			return .05;
		}
		case "giftsky": {
			const radius = evo ? 8 : 4 + rank * .25;
			const near = awake(sim, h.x, h.y, radius);
			if (near.length === 0) return .4;
			for (const m of near) heroHit(sim, {
				kind: "monster",
				id: m.id
			}, P * (.16 + .05 * rank), school, true, events, { noCrit: true });
			events.push({
				type: "cloud",
				x: h.x,
				y: h.y,
				radius,
				school
			});
			return 1;
		}
		case "hammer": {
			const near = awake(sim, h.x, h.y, 9);
			if (near.length === 0) return .4;
			const at = near[0];
			const a = Math.atan2(at.y - h.y, at.x - h.x), d = Math.min(6, Math.sqrt((at.x - h.x) ** 2 + (at.y - h.y) ** 2));
			for (const o of evo ? [
				-.75,
				0,
				.75
			] : [0]) {
				const x = h.x + Math.cos(a + o) * d, y = h.y + Math.sin(a + o) * d;
				events.push({
					type: "hammer",
					x,
					y,
					school
				});
				burst(sim, x, y, 3.4, P * (.8 + .22 * rank), school, events, true, { stun: .5 + .12 * rank });
			}
			return 6;
		}
		case "kniver": {
			const r = h.run;
			const blades = knives(h, sim.tick);
			for (const m of sim.monsters) {
				if (m.mode === "dead" || m.reserve || !m.aware || (r.cuts[m.id] ?? 0) > sim.tick) continue;
				const reach = sim.defs[m.type].radius + .45;
				if (!blades.some((b) => (m.x - b.x) ** 2 + (m.y - b.y) ** 2 <= reach * reach)) continue;
				if (m.boss && !sim.bossPulled && sim.map.bossRoom >= 0) continue;
				r.cuts[m.id] = sim.tick + ticks(.55);
				heroHit(sim, {
					kind: "monster",
					id: m.id
				}, P * (.34 + .05 * rank), school, school !== "physical", events);
			}
			return 0;
		}
	}
}
/** Being hit with thorns on. */
function thorns(sim, events) {
	const h = sim.hero, id = Object.keys(h.run.sum.powers).find((p) => POWERS[p].engine === "torner"), rank = id ? h.run.sum.powers[id] : 0;
	if (!id || rank === 0 || h.dead || (h.run.timers.hurt ?? 0) > sim.tick) return;
	h.run.timers.hurt = sim.tick + ticks(.4);
	burst(sim, h.x, h.y, 3.2, power(sim) * (.45 + .16 * rank), POWERS[id].school, events);
}
/** One tick for the active hero. */
function stepRun(sim, ability, events) {
	const h = sim.hero, r = h.run;
	if (!sim.wow) return;
	if (r.waiting > 0 && !r.hand) deal(sim, h);
	if (r.hand) {
		if (ability >= 11 && ability < 15) pick$1(sim, ability - 11, events);
		else if (ability === 15 && r.redraws > 0) {
			r.redraws--;
			deal(sim, h);
		}
	}
	if (h.dead) return;
	for (const id of Object.keys(r.sum.powers)) {
		const left = (r.timers[id] ?? ticks(.6)) - 1;
		r.timers[id] = left;
		if (left > 0) continue;
		r.timers[id] = Math.max(1, ticks(fire$1(sim, POWERS[id].engine, r.sum.powers[id], POWERS[id].school, !!r.sum.evos[id], events)));
	}
}
// src/core/sim/combat.ts
/** Pressing an ability this close to the end of the GCD or a cast queues it. */
var QUEUE_WINDOW = .5;
var SWAP = {
	castSeconds: 3,
	calmSeconds: 3,
	threatRange: 7
};
function monsterOf(sim, ref) {
	if (!ref || ref.kind !== "monster") return null;
	const m = sim.monsters[ref.id];
	return m && m.mode !== "dead" && !m.reserve ? m : null;
}
function trapOf(sim, ref) {
	if (!ref || ref.kind !== "trap") return null;
	const t = sim.traps[ref.id];
	return t && t.mode !== "gone" && t.hp > 0 ? t : null;
}
/** Where a target is and how big; null if it's gone. */
function targetSpot(sim, ref) {
	const m = monsterOf(sim, ref);
	if (m) return {
		x: m.x,
		y: m.y,
		r: sim.defs[m.type].radius
	};
	const t = trapOf(sim, ref);
	if (t) return {
		x: t.tx + .5,
		y: t.ty + .5,
		r: .45
	};
	return null;
}
/** Breakable traps: barricades and powder barrels. */
function targetableTrap(t) {
	return t.mode !== "gone" && t.hp > 0 && (t.type === "barricade" || t.type === "powder_barrel");
}
/** The nearest enemy in front of the hero within a range (for auto-targeting). */
function nearestEnemy(sim, range, only) {
	const h = sim.hero;
	let best = null;
	let bestScore = 1e400;
	for (const m of sim.monsters) {
		if (m.mode === "dead" || m.reserve || m.mode === "dormant" || only && !only(m)) continue;
		const dx = m.x - h.x;
		const dy = m.y - h.y;
		const d = Math.sqrt(dx * dx + dy * dy);
		if (d > range + sim.defs[m.type].radius) continue;
		if (!hasLineOfSight(sim.grid, h.x, h.y, m.x, m.y)) continue;
		const score = d - (d > 1e-6 ? (dx * h.fx + dy * h.fy) / d : 1) * 1.5 - (m.aware ? 1 : 0);
		if (score < bestScore) {
			bestScore = score;
			best = {
				kind: "monster",
				id: m.id
			};
		}
	}
	return best;
}
function setTarget(sim, ref, events) {
	const h = sim.hero;
	if ((h.target?.kind ?? null) === (ref?.kind ?? null) && (h.target?.id ?? -1) === (ref?.id ?? -1)) return;
	h.target = ref;
	h.swingTimer = Math.max(h.swingTimer, ticks(.3));
	events.push({ type: "targetChanged" });
}
/**
* Keeps the fight flowing: when nobody is chosen, or the one you fought has
* fallen, the nearest enemy that is after you is next; a swordsman turns to
* whoever has come close; and the weapon swings by itself as long as there is
* someone to swing at.
*/
function assist(sim, moving, events) {
	const h = sim.hero;
	if (h.picked > 0) h.picked--;
	const ranged = sim.auto.ranged, reach = ranged ? Math.min(26, sim.auto.range) : 7;
	const spot = targetSpot(sim, h.target);
	const far = !!spot && !ranged && Math.sqrt((spot.x - h.x) ** 2 + (spot.y - h.y) ** 2) - spot.r > sim.distances.melee + 1.5;
	if (h.picked === 0 && !h.cast && !h.charge && (!spot || far && h.chase === 0)) {
		const after = (m) => m.aware;
		const near = nearestEnemy(sim, spot ? sim.distances.melee : reach, after);
		if (near) setTarget(sim, near, events);
	}
	const m = monsterOf(sim, h.target);
	if (m && m.aware && !h.autoAttack && (!moving || ranged || !far)) h.autoAttack = true;
}
/** Input target byte: 0 = keep, 1..199 = monster id + 1, 200..254 = trap index + 200, 255 = clear. */
function decodeTarget(sim, v) {
	if (v === 0) return void 0;
	if (v === 255) return null;
	if (v < 200) {
		const m = sim.monsters[v - 1];
		return m && m.mode !== "dead" && !m.reserve ? {
			kind: "monster",
			id: v - 1
		} : void 0;
	}
	const t = sim.traps[v - 200];
	return t && targetableTrap(t) ? {
		kind: "trap",
		id: v - 200
	} : void 0;
}
function encodeTarget(ref) {
	if (!ref) return 255;
	return ref.kind === "monster" ? Math.min(199, ref.id + 1) : Math.min(254, 200 + ref.id);
}
function activeResource(sim) {
	const lo = sim.loadout;
	return lo.formResources?.[sim.hero.form] ?? lo.resource;
}
function manaMax(sim) {
	return sim.loadout.stats.kraftMax;
}
function runesReady(h) {
	return h.res.runes.filter((r) => r === 0).length;
}
/** Why a spell can't be paid for, or null. */
function cantPay(sim, s) {
	const r = sim.hero.res;
	const c = s.cost;
	if (c.rage && r.rage < c.rage) return "Ikke nok raseri";
	if (c.energy && r.energy < c.energy) return "Ikke nok energi";
	if (c.focus && r.focus < c.focus) return "Ikke nok fokus";
	if (c.runic && r.runic < c.runic) return "Ikke nok runekraft";
	if (c.mana && r.mana < c.mana * manaMax(sim)) return "Ikke nok mana";
	if (c.runes && runesReady(sim.hero) < c.runes) return "Ingen runer klare";
	if (c.shards && r.shards < c.shards) return "Ingen sjelesplinter";
	if (s.finisher && r.combo === 0) return "Ingen kombopoeng";
	return null;
}
function pay(sim, s) {
	const r = sim.hero.res;
	const c = s.cost;
	if (c.rage) r.rage -= c.rage;
	if (c.energy) r.energy -= c.energy;
	if (c.focus) r.focus -= c.focus;
	if (c.runic) r.runic -= c.runic;
	if (c.mana) r.mana -= c.mana * manaMax(sim);
	if (c.shards) r.shards -= c.shards;
	if (c.runes) {
		let left = c.runes;
		for (let i = 0; i < r.runes.length && left > 0; i++) if (r.runes[i] === 0) {
			r.runes[i] = ticks(10 / sim.heroAttackSpeed());
			left--;
		}
		r.runic = Math.min(100, r.runic + 10 * c.runes);
	}
}
function addGain(sim, g) {
	if (!g) return;
	const r = sim.hero.res;
	if (g.rage) r.rage = Math.min(100, r.rage + g.rage);
	if (g.energy) r.energy = Math.min(100, r.energy + g.energy);
	if (g.focus) r.focus = Math.min(100, r.focus + g.focus);
	if (g.runic) r.runic = Math.min(100, r.runic + g.runic);
	if (g.combo) r.combo = Math.min(5, r.combo + g.combo);
	if (g.shards) r.shards = Math.min(3, r.shards + g.shards);
	if (g.mana) r.mana = Math.min(manaMax(sim), r.mana + g.mana * manaMax(sim));
}
function regen(sim) {
	const h = sim.hero;
	const r = h.res;
	const haste = sim.heroAttackSpeed();
	const inCombat = sim.tick - h.lastCombatTick < ticks(5);
	r.energy = Math.min(100, r.energy + 10 * haste * TICK_SECONDS);
	r.focus = Math.min(100, r.focus + 6 * haste * TICK_SECONDS);
	const mm = manaMax(sim);
	r.mana = Math.min(mm, r.mana + mm * (.015 + sim.loadout.stats.kraftRegen / 400) * TICK_SECONDS * (inCombat ? 1 : 2));
	if (!inCombat) {
		r.rage = Math.max(0, r.rage - 3 * TICK_SECONDS);
		r.runic = Math.max(0, r.runic - 3 * TICK_SECONDS);
		if (sim.tick % ticks(10) === 0) r.combo = 0;
	}
	for (let i = 0; i < r.runes.length; i++) if ((r.runes[i] ?? 0) > 0) r.runes[i]--;
}
/**
* Deals hero damage to a target: power, the attack table (miss, dodge,
* parry, glancing, block, crit), lifesteal and procs. DoTs and procs pass
* noCrit and skip the table.
*/
function heroHit(sim, ref, base, school, spell, events, opts = {}) {
	const h = sim.hero;
	if (!targetSpot(sim, ref) || base <= 0) return 0;
	h.lastCombatTick = sim.tick;
	let amount = base * sim.powerMult(spell);
	let crit = false;
	const m = monsterOf(sim, ref);
	if (m && !opts.noCrit) {
		const outcome = rollAttack(sim.rng, {
			attackerLevel: sim.loadout.level,
			defenderLevel: sim.monsterLevel,
			spell,
			auto: !!opts.auto,
			behind: isBehind(m.x, m.y, m.fx, m.fy, opts.fromX ?? h.x, opts.fromY ?? h.y),
			defense: monsterDefense(m.type, m.boss),
			crit: sim.loadout.stats.crit + sim.buffSum("crit") + (opts.crit ?? 0)
		});
		if (outcome === "miss" || outcome === "dodge" || outcome === "parry") {
			events.push({
				type: "avoided",
				who: "monster",
				id: m.id,
				kind: outcome
			});
			if (m.mode !== "dead") sim.alert(m, events);
			return 0;
		}
		if (outcome === "glancing") {
			amount *= GLANCING_DAMAGE;
			events.push({
				type: "glancing",
				id: m.id
			});
		}
		if (outcome === "block") {
			amount *= 1 - BLOCK_REDUCTION;
			events.push({
				type: "blocked",
				who: "monster",
				id: m.id
			});
		}
		if (outcome === "crit") {
			amount *= sim.loadout.stats.critMult;
			crit = true;
		}
	} else if (!m && !opts.noCrit) {
		const p = sim.heroPower(base, spell);
		amount = p.amount;
		crit = p.crit;
	}
	amount = Math.round(amount * 10) / 10;
	if (m) {
		const wasAlive = m.mode !== "dead";
		const dealt = sim.heroDamageMonster(m, amount, opts.fromX ?? h.x, opts.fromY ?? h.y, events, crit, school !== "physical");
		events.push({
			type: "spellHit",
			id: m.id,
			school,
			amount: dealt,
			crit
		});
		if (opts.leech && dealt > 0 && !h.dead) h.hp = Math.min(h.maxHp, h.hp + dealt * opts.leech);
		if (crit) procs(sim, "crit", events);
		if (wasAlive && m.mode === "dead") procs(sim, "kill", events);
		return dealt;
	}
	const t = trapOf(sim, ref);
	if (t) {
		sim.damageTrap(t, amount, events);
		events.push({
			type: "spellHit",
			id: t.id,
			school,
			amount,
			crit,
			trap: true
		});
		return amount;
	}
	return 0;
}
function procs(sim, on, events) {
	for (const pr of sim.loadout.procs) {
		if (pr.on !== on) continue;
		if (sim.rng.next() >= pr.chance) continue;
		applyFx(sim, pr.effect, {
			target: sim.hero.target,
			mult: 1,
			combo: 1,
			spell: true,
			school: "arcane"
		}, events);
	}
}
/** Called when the hero takes damage (procs, rage, swap/cast interruption is elsewhere). */
function onHeroHurt(sim, amount, events) {
	const h = sim.hero;
	h.lastCombatTick = sim.tick;
	if (activeResource(sim) === "rage") h.res.rage = Math.min(100, h.res.rage + amount / Math.max(1, h.maxHp) * 60);
	procs(sim, "hurt", events);
}
/** Soaks damage with an absorb shield first. Returns what's left. */
function absorbDamage(sim, amount, events) {
	const h = sim.hero;
	if (h.absorb <= 0) return amount;
	const soaked = Math.min(h.absorb, amount);
	h.absorb -= soaked;
	if (soaked > 0) events.push({
		type: "absorbed",
		amount: Math.round(soaked)
	});
	return amount - soaked;
}
function monstersNear(sim, x, y, radius) {
	const out = [];
	for (const m of sim.monsters) {
		if (m.mode === "dead" || m.reserve) continue;
		const r = radius + sim.defs[m.type].radius;
		if ((m.x - x) ** 2 + (m.y - y) ** 2 <= r * r) out.push(m);
	}
	return out;
}
function control$1(m, fx) {
	if (fx.slow) m.slowTicks = Math.max(m.slowTicks, ticks(m.boss ? fx.slow / 2 : fx.slow));
	if (!m.boss && fx.root) m.rootTicks = Math.max(m.rootTicks, ticks(fx.root));
	if (!m.boss && fx.stun) m.stunTicks = Math.max(m.stunTicks, ticks(m.elite ? fx.stun / 2 : fx.stun));
}
function applyFx(sim, fx, ctx, events) {
	const h = sim.hero;
	const lo = sim.loadout;
	const spot = targetSpot(sim, ctx.target);
	switch (fx.k) {
		case "strike": {
			if (!ctx.target || !spot) return;
			const amount = (sim.auto.damage * fx.weapon + (fx.flat ?? 0)) * ctx.mult;
			heroHit(sim, ctx.target, amount, fx.school ?? "physical", false, events, {
				auto: ctx.auto,
				crit: fx.crit,
				leech: fx.leech
			});
			if (fx.cleave) {
				let n = 0;
				for (const m of monstersNear(sim, spot.x, spot.y, sim.distances.cleave)) {
					if (ctx.target.kind === "monster" && m.id === ctx.target.id) continue;
					if (n++ >= fx.cleave) break;
					heroHit(sim, {
						kind: "monster",
						id: m.id
					}, amount * .6, fx.school ?? "physical", false, events);
				}
			}
			h.swingTicks = ticks(.25);
			events.push({ type: "swing" });
			return;
		}
		case "damage":
			if (ctx.target) heroHit(sim, ctx.target, fx.amount * ctx.mult, fx.school, ctx.spell, events, {
				crit: fx.crit,
				leech: fx.leech
			});
			return;
		case "missile": {
			if (!ctx.target || !spot) return;
			const dx = spot.x - h.x;
			const dy = spot.y - h.y;
			const d = Math.max(1e-6, Math.sqrt(dx * dx + dy * dy));
			sim.spawnProjectile({
				kind: fx.look,
				fromHero: true,
				x: h.x + dx / d * .4,
				y: h.y + dy / d * .4,
				vx: dx / d * fx.speed,
				vy: dy / d * fx.speed,
				damage: 0,
				ticksLeft: ticks(30 / fx.speed) + 40,
				tx: 0,
				ty: 0,
				blastRadius: 0,
				homing: { ...ctx.target },
				fx: ctx.mult !== 1 ? fx.then.map((f) => scaleOne(f, ctx.mult)) : fx.then,
				spell: ctx.spell,
				school: fx.school
			});
			h.swingTicks = ticks(.2);
			events.push({
				type: "shot",
				from: "hero",
				id: -1
			});
			return;
		}
		case "aoe": {
			const c = fx.at === "target" && spot ? spot : {
				x: h.x,
				y: h.y
			};
			const base = (fx.amount ?? 0) + (fx.weapon ? sim.auto.damage * fx.weapon : 0);
			events.push({
				type: "nova",
				x: c.x,
				y: c.y,
				radius: fx.radius,
				frost: fx.school === "frost",
				school: fx.school
			});
			sim.smash(c.x, c.y, fx.radius * .8, h.z, events);
			for (const m of monstersNear(sim, c.x, c.y, fx.radius)) {
				if (base > 0) heroHit(sim, {
					kind: "monster",
					id: m.id
				}, base * ctx.mult, fx.school, ctx.spell, events, {
					fromX: c.x,
					fromY: c.y,
					crit: fx.crit,
					leech: fx.leech
				});
				if (m.mode === "dead") continue;
				control$1(m, fx);
				if (fx.knock && !m.boss && m.mode !== "dormant" && sim.defs[m.type].behaviour.kind !== "guard") {
					const dx = m.x - c.x;
					const dy = m.y - c.y;
					const d = Math.sqrt(dx * dx + dy * dy);
					if (d > 1e-4) sim.moveMonster(m, dx / d * fx.knock, dy / d * fx.knock);
				}
			}
			if (base > 0) for (const t of sim.traps) {
				if (!targetableTrap(t)) continue;
				if ((t.tx + .5 - c.x) ** 2 + (t.ty + .5 - c.y) ** 2 <= (fx.radius + .45) ** 2) sim.damageTrap(t, base * ctx.mult, events);
			}
			if (fx.at === "self") h.whirlTicks = Math.max(h.whirlTicks, ticks(.3));
			return;
		}
		case "dot": {
			const m = monsterOf(sim, ctx.target);
			if (!m) return;
			const pulses = Math.max(1, Math.round(fx.seconds / fx.every));
			const perTick = fx.amount * ctx.mult * sim.powerMult(ctx.spell) / pulses;
			const existing = m.dots.find((d) => d.id === fx.id);
			const dot = {
				id: fx.id,
				perTick,
				every: ticks(fx.every),
				next: ticks(fx.every),
				left: pulses,
				school: fx.school,
				owner: sim.active
			};
			if (existing) Object.assign(existing, dot);
			else m.dots.push(dot);
			h.lastCombatTick = sim.tick;
			return;
		}
		case "heal": {
			const t = sim.healTarget();
			const amount = Math.min(t.maxHp - t.hp, Math.round(t.maxHp * fx.fraction * (1 + (lo.stats.spellPower - 1) * .5)));
			t.hp += amount;
			sim.healThreat(sim.active, amount);
			events.push({
				type: "heroHeal",
				amount,
				target: t.id
			});
			return;
		}
		case "hot": {
			const t = sim.healTarget();
			const pulses = Math.max(1, Math.round(fx.seconds / fx.every));
			const perTick = t.maxHp * fx.fraction / pulses;
			t.hots = t.hots.filter((x) => x.id !== fx.id);
			t.hots.push({
				id: fx.id,
				perTick,
				every: ticks(fx.every),
				next: ticks(fx.every),
				left: pulses
			});
			return;
		}
		case "absorb": {
			const t = sim.healTarget();
			t.absorb = Math.max(t.absorb, t.maxHp * fx.fraction);
			t.absorbTicks = ticks(fx.seconds);
			return;
		}
		case "buff":
			h.buffs = h.buffs.filter((b) => b.id !== fx.id);
			h.buffs.push({
				id: fx.id,
				ticks: ticks(fx.seconds),
				mods: fx.mods
			});
			return;
		case "debuff": {
			const m = monsterOf(sim, ctx.target);
			if (m) control$1(m, fx);
			return;
		}
		case "charge": {
			if (!spot) return;
			const dx = spot.x - h.x;
			const dy = spot.y - h.y;
			const d = Math.sqrt(dx * dx + dy * dy);
			const travel = Math.max(0, d - spot.r - .6);
			const n = Math.max(1, Math.ceil(travel / sim.distances.chargeStep));
			h.charge = {
				ticks: n,
				stepX: dx / d * (travel / n),
				stepY: dy / d * (travel / n),
				stun: fx.stun ?? 0
			};
			h.invulnerableTicks = Math.max(h.invulnerableTicks, n);
			return;
		}
		case "blink": {
			const fromX = h.x;
			const fromY = h.y;
			const n = Math.ceil(Math.abs(fx.distance) / .25);
			const dirX = sim.wow && fx.distance > 0 ? h.headX : h.fx;
			const dirY = sim.wow && fx.distance > 0 ? h.headY : h.fy;
			for (let i = 0; i < n; i++) {
				const nx = h.x + dirX * fx.distance / n;
				const ny = h.y + dirY * fx.distance / n;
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
			return;
		}
		case "meteor": {
			const at = spot ?? {
				x: h.x + h.fx * 4,
				y: h.y + h.fy * 4
			};
			const total = ticks(fx.delay);
			const p = sim.powerMult(true);
			sim.strikes.push({
				owner: sim.active,
				x: at.x,
				y: at.y,
				radius: fx.radius,
				damage: fx.amount * ctx.mult * p,
				ticks: total,
				total
			});
			events.push({
				type: "strikeIncoming",
				x: at.x,
				y: at.y,
				radius: fx.radius,
				delay: fx.delay
			});
			return;
		}
		case "summon": {
			const count = fx.count ?? 1;
			for (let i = 0; i < count; i++) {
				const same = sim.allies.filter((a) => a.def.id === fx.ally.id);
				if (same.length >= count) sim.allies = sim.allies.filter((a) => a !== same[0]);
				const id = sim.nextAllyId++;
				i / count * 6.283185307179586;
				const ox = i % 2 === 0 ? .8 : -.8;
				const oy = i < 2 ? .6 : -.6;
				const x = circleHitsWall(sim.grid, h.x + ox, h.y + oy, .3) ? h.x : h.x + ox;
				const y = circleHitsWall(sim.grid, x, h.y + oy, .3) ? h.y : h.y + oy;
				sim.allies.push({
					id,
					owner: sim.active,
					def: fx.ally,
					x,
					y,
					ticksLeft: fx.seconds > 0 ? ticks(fx.seconds) : -1,
					attackTimer: ticks(.5),
					pulseTimer: ticks(fx.ally.pulse?.every ?? 1)
				});
				events.push({
					type: "allySummoned",
					id
				});
			}
			return;
		}
		case "form":
			if (h.form !== fx.form) {
				h.form = fx.form;
				events.push({
					type: "formChanged",
					form: fx.form
				});
			}
			return;
		case "gain":
			addGain(sim, fx.gain);
			return;
		case "execute": return;
		case "selfDamage":
			h.hp = Math.max(1, h.hp - Math.round(h.maxHp * fx.fraction));
			return;
		case "reset": {
			const i = lo.bar.findIndex((b) => b.id === fx.spell);
			if (i >= 0) h.cooldowns[i] = 0;
			return;
		}
	}
}
/** A homing missile arrived: apply what it carries. */
function landMissile(sim, p, events) {
	if (!p.homing || !p.fx) return;
	const ctx = {
		target: p.homing,
		mult: 1,
		combo: 1,
		spell: !!p.spell,
		school: p.school ?? "physical"
	};
	for (const f of p.fx) applyFx(sim, f, ctx, events);
}
function scaleOne(f, mult) {
	if (f.k === "damage" || f.k === "dot" || f.k === "meteor") return {
		...f,
		amount: f.amount * mult
	};
	if (f.k === "aoe" && f.amount) return {
		...f,
		amount: f.amount * mult
	};
	if (f.k === "strike") return {
		...f,
		weapon: f.weapon * mult,
		...f.flat ? { flat: f.flat * mult } : {}
	};
	return f;
}
/** Applies a spell's effects. */
function resolve(sim, s, target, events, fraction = 1) {
	const h = sim.hero;
	const spell = s.effects.some((f) => f.k === "damage" || f.k === "dot" || f.k === "meteor" || f.k === "heal" || f.k === "hot" || f.k === "missile" && f.look === "bolt");
	let mult = fraction;
	const combo = s.finisher ? Math.max(1, h.res.combo) : 1;
	if (s.finisher) mult *= combo;
	for (const f of s.effects) {
		if (f.k !== "execute") continue;
		const m = monsterOf(sim, target);
		if (m && m.hp <= m.maxHp * f.below) mult *= f.mult;
	}
	const school = s.effects.find((f) => "school" in f && !!f.school)?.school ?? "physical";
	const fx = tuned(sim, s);
	for (const f of fx) applyFx(sim, f, {
		target,
		mult,
		combo,
		spell,
		school
	}, events);
	if (Object.keys(h.run.cards).length > 0) {
		const hits = fx.filter((f) => f.k === "strike" || f.k === "damage" || f.k === "dot" || f.k === "missile" || f.k === "aoe" || f.k === "meteor");
		afterSpell(sim, s, target, (t, part) => {
			for (const f of hits) applyFx(sim, f, {
				target: t,
				mult: mult * part,
				combo,
				spell,
				school
			}, events);
		}, events);
	}
	if (s.finisher) h.res.combo = 0;
	addGain(sim, s.gain);
	procs(sim, "cast", events);
}
function inRange(sim, s, ref) {
	if (s.range === "self") return true;
	const spot = targetSpot(sim, ref);
	if (!spot) return false;
	const h = sim.hero;
	if (Math.sqrt((spot.x - h.x) ** 2 + (spot.y - h.y) ** 2) - spot.r > (s.range === "melee" ? sim.distances.melee : s.range) || s.range === "melee" && sim.outOfReach(spot)) return false;
	return s.range === "melee" || hasLineOfSight(sim.grid, h.x, h.y, spot.x, spot.y);
}
function needsTarget(s) {
	return s.range !== "self";
}
/**
* Why the spell in a slot can't be used right now (ignoring the target), or
* null. For the action bar and the bot; the engine checks the same things.
*/
function spellBlocked(sim, slot) {
	const h = sim.hero;
	const s = sim.loadout.bar[slot];
	if (!s) return "Tom plass.";
	if (h.dead) return "Du er død.";
	if ((h.cooldowns[slot] ?? 0) > 0) return "Ikke klar.";
	return spellCard(sim, s, "gratis") > 0 ? null : cantPay(sim, s);
}
/** Is this spell's target in range and sight? */
function spellInRange(sim, slot, ref) {
	const s = sim.loadout.bar[slot];
	return !!s && inRange(sim, s, ref);
}
/** Tries to start the spell in a slot now. Returns true if it started (or was handled). */
function tryStart(sim, slot, events, quiet, moving) {
	const h = sim.hero;
	const s = sim.loadout.bar[slot];
	if (!s) return "failed";
	if (h.dashTicks > 0 || h.charge || h.swapTicks > 0) return "later";
	if (h.cast || !s.offGcd && h.gcd > 0) return "later";
	const wait = h.cooldowns[slot] ?? 0;
	if (wait > 0) {
		if (wait <= ticks(.5)) return "later";
		if (!quiet) events.push({ type: "notReady" });
		return "failed";
	}
	if (s.forms && !s.forms.includes(h.form)) {
		const want = s.forms[0];
		h.form = want;
		events.push({
			type: "formChanged",
			form: want
		});
	}
	let target = h.target;
	if (needsTarget(s)) {
		if (!targetSpot(sim, target)) {
			target = nearestEnemy(sim, s.range === "melee" ? sim.distances.meleeSeek : s.range);
			if (target) setTarget(sim, target, events);
		}
		if (!target) {
			if (!quiet) events.push({ type: "noTarget" });
			return "failed";
		}
		if (!inRange(sim, s, target)) {
			const spot = targetSpot(sim, target);
			if (sim.wow && s.range === "melee" && spot && (spot.x - h.x) ** 2 + (spot.y - h.y) ** 2 < 225) {
				if (!moving) h.chase = ticks(2.2);
				h.autoAttack = true;
				return "later";
			}
			if (!quiet) events.push({ type: "outOfRange" });
			return "failed";
		}
	}
	if (spellCard(sim, s, "gratis") === 0 && cantPay(sim, s)) {
		if (!quiet) events.push({ type: "noKraft" });
		return "failed";
	}
	if (spellCard(sim, s, "gratis") === 0) pay(sim, s);
	if (!s.offGcd) h.gcd = ticks(Math.max(.75, sim.loadout.gcd / sim.heroAttackSpeed()));
	h.cooldowns[slot] = ticks(s.cooldown * sim.loadout.stats.cooldownMult * (1 - spellCard(sim, s, "fart")) * Math.max(.5, 1 - (h.run.mods.cooldown ?? 0)));
	if (needsTarget(s) && target) h.autoAttack = true;
	events.push({ type: "skill" });
	events.push({
		type: "ability",
		id: s.id,
		slot
	});
	if (s.cast > 0) {
		const total = Math.max(1, ticks(s.cast * (1 - spellCard(sim, s, "fart")) / sim.heroAttackSpeed()));
		h.cast = {
			slot,
			ticks: total,
			total,
			pulsesLeft: s.channel ?? 0,
			target
		};
		events.push({
			type: "castStart",
			slot,
			id: s.id
		});
	} else resolve(sim, s, target, events);
	return "started";
}
function stepCast(sim, moving, events) {
	const h = sim.hero;
	const c = h.cast;
	if (!c) return;
	const s = sim.loadout.bar[c.slot];
	if (!s) {
		h.cast = null;
		return;
	}
	if (moving && !s.mobile && !sim.wow) {
		h.cast = null;
		events.push({ type: "castInterrupted" });
		return;
	}
	c.ticks--;
	if (s.channel && s.channel > 0) {
		const done = s.channel - Math.ceil(c.ticks / c.total * s.channel);
		while (s.channel - c.pulsesLeft < done) {
			c.pulsesLeft--;
			if (s.range !== "self" && !targetSpot(sim, c.target)) break;
			resolve(sim, s, c.target, events);
		}
		if (c.ticks <= 0) {
			h.cast = null;
			events.push({
				type: "castDone",
				slot: c.slot,
				id: s.id
			});
		}
		return;
	}
	if (c.ticks <= 0) {
		h.cast = null;
		if (s.range !== "self" && !targetSpot(sim, c.target)) return;
		events.push({
			type: "castDone",
			slot: c.slot,
			id: s.id
		});
		resolve(sim, s, c.target, events);
	}
}
function stepAutoAttack(sim, events) {
	const h = sim.hero;
	if (h.swingTimer > 0) h.swingTimer--;
	if (h.offTimer > 0) h.offTimer--;
	if (!h.autoAttack || h.cast || h.charge || h.dashTicks > 0 || h.sprinting || h.swapTicks > 0) return;
	const spot = targetSpot(sim, h.target);
	if (!spot) return;
	const a = sim.auto;
	const d = Math.sqrt((spot.x - h.x) ** 2 + (spot.y - h.y) ** 2) - spot.r;
	const reach = a.ranged ? a.range : sim.distances.melee;
	if (d > reach || (a.ranged ? !hasLineOfSight(sim.grid, h.x, h.y, spot.x, spot.y) : sim.outOfReach(spot))) {
		if (sim.wow && !a.ranged && d < reach + 4 && h.chase === 0 && !sim.outOfReach(spot)) h.chase = ticks(.4);
		return;
	}
	const target = h.target;
	const speed = ticks(a.speed / sim.heroAttackSpeed());
	if (a.dual && !a.ranged && h.offTimer <= 0 && h.swingTimer > 0) {
		h.offTimer = speed;
		applyFx(sim, {
			k: "strike",
			weapon: .5,
			school: a.school
		}, {
			target,
			mult: 1,
			combo: 1,
			spell: false,
			school: a.school,
			auto: true
		}, events);
	}
	if (h.swingTimer > 0) return;
	h.swingTimer = speed;
	if (a.dual && h.offTimer <= 0) h.offTimer = Math.floor(speed / 2);
	if (a.ranged) applyFx(sim, {
		k: "missile",
		speed: a.look === "bolt" ? 12 : 16,
		look: a.look ?? "arrow",
		school: a.school,
		then: [{
			k: "strike",
			weapon: 1,
			school: a.school
		}]
	}, {
		target,
		mult: 1,
		combo: 1,
		spell: false,
		school: a.school,
		auto: true
	}, events);
	else {
		applyFx(sim, {
			k: "strike",
			weapon: 1,
			school: a.school
		}, {
			target,
			mult: 1,
			combo: 1,
			spell: false,
			school: a.school,
			auto: true
		}, events);
		if (sim.wow) {
			let left = 2;
			const fx = spot.x - h.x, fy = spot.y - h.y, fl = Math.sqrt(fx * fx + fy * fy) || 1;
			for (const m of sim.monsters) {
				if (left === 0) break;
				if (m.mode === "dead" || m.reserve || m.mode === "dormant" || !m.aware || target.kind === "monster" && target.id === m.id) continue;
				const dx = m.x - h.x, dy = m.y - h.y, q = Math.sqrt(dx * dx + dy * dy) || 1;
				if (q - sim.defs[m.type].radius > sim.distances.melee || (dx * fx + dy * fy) / (q * fl) < .35 || sim.outOfReach(m)) continue;
				applyFx(sim, {
					k: "strike",
					weapon: .35,
					school: a.school
				}, {
					target: {
						kind: "monster",
						id: m.id
					},
					mult: 1,
					combo: 1,
					spell: false,
					school: a.school,
					auto: true
				}, events);
				left--;
			}
			sim.smash(h.x + fx / fl * 1.5, h.y + fy / fl * 1.5, 1.3, h.z, events);
		}
	}
	if (activeResource(sim) === "rage") h.res.rage = Math.min(100, h.res.rage + 9 * a.speed);
	procs(sim, "auto", events);
}
function stepCombat(sim, input, moving, events) {
	const h = sim.hero;
	regen(sim);
	if (h.gcd > 0) h.gcd--;
	for (let i = 0; i < h.cooldowns.length; i++) if ((h.cooldowns[i] ?? 0) > 0) h.cooldowns[i]--;
	if (h.absorbTicks > 0 && --h.absorbTicks === 0) h.absorb = 0;
	if (h.buffs.length > 0) {
		for (const b of h.buffs) b.ticks--;
		h.buffs = h.buffs.filter((b) => b.ticks > 0);
	}
	for (const hot of h.hots) {
		if (--hot.next > 0) continue;
		hot.next = hot.every;
		hot.left--;
		const amount = Math.min(h.maxHp - h.hp, hot.perTick);
		if (amount > 0) h.hp += amount;
	}
	h.hots = h.hots.filter((x) => x.left > 0);
	if (h.swapTicks > 0 && --h.swapTicks === 0) finishSwap(sim, events);
	stepRun(sim, input.ability, events);
	if (h.dead) return;
	const t = decodeTarget(sim, input.target);
	if (t !== void 0) {
		setTarget(sim, t, events);
		h.picked = ticks(t ? 2.5 : 1.5);
	}
	if (sim.wow) assist(sim, moving, events);
	if (h.target && !targetSpot(sim, h.target)) {
		h.target = null;
		h.autoAttack = false;
		events.push({ type: "targetChanged" });
	}
	if (input.attack) {
		if (!h.target) {
			const near = nearestEnemy(sim, Math.max(sim.auto.range, sim.distances.meleeSeek));
			if (near) setTarget(sim, near, events);
		}
		if (h.target) {
			h.autoAttack = true;
			const spot = targetSpot(sim, h.target);
			if (sim.wow && spot && !sim.auto.ranged && !moving && (spot.x - h.x) ** 2 + (spot.y - h.y) ** 2 < 225) h.chase = ticks(2.2);
		} else if (sim.wow && h.swingTimer === 0) {
			h.swingTimer = ticks(.45);
			events.push({ type: "swungAir" });
			sim.smash(h.x + h.fx * 1.4, h.y + h.fy * 1.4, 1.5, h.z, events);
		}
	}
	const spot = targetSpot(sim, h.target);
	if (spot && !h.charge && !(sim.wow && moving)) {
		const dx = spot.x - h.x;
		const dy = spot.y - h.y;
		const d = Math.sqrt(dx * dx + dy * dy);
		if (d > 1e-4) {
			h.fx = dx / d;
			h.fy = dy / d;
		}
	}
	if (h.charge) {
		const c = h.charge;
		const z = h.z;
		h.z += 1.1;
		moveBody(sim.grid, h, c.stepX, c.stepY, HERO_RADIUS);
		h.z = z;
		if (--c.ticks <= 0) {
			h.charge = null;
			const m = monsterOf(sim, h.target);
			if (m && c.stun > 0) control$1(m, { stun: c.stun });
			events.push({
				type: "slam",
				x: h.x,
				y: h.y,
				radius: 1
			});
		}
	}
	stepCast(sim, moving, events);
	const pressed = input.ability > 10 ? -1 : input.ability > 0 ? input.ability - 1 : input.skill ? 0 : -1;
	if (pressed >= 0 && h.swapTicks === 0) {
		if (tryStart(sim, pressed, events, false, moving) === "later") {
			if (Math.max(h.gcd, h.cast ? h.cast.ticks : 0, h.cooldowns[pressed] ?? 0) <= ticks(.5)) {
				h.queued = pressed;
				h.queuedTicks = Math.max(ticks(QUEUE_WINDOW) + 2, h.chase);
			}
		}
	}
	if (h.queued >= 0) {
		if (--h.queuedTicks <= 0) h.queued = -1;
		else if (tryStart(sim, h.queued, events, true, moving) !== "later") h.queued = -1;
	}
	stepAutoAttack(sim, events);
}
/** Damage over time on monsters; called once per tick. */
function stepDots(sim, events) {
	for (const m of sim.monsters) {
		if (m.dots.length === 0) continue;
		if (m.mode === "dead") {
			m.dots = [];
			continue;
		}
		for (const d of m.dots) {
			if (--d.next > 0) continue;
			d.next = d.every;
			d.left--;
			sim.withHero(d.owner ?? 0, () => {
				const dealt = sim.heroDamageMonster(m, d.perTick, m.x, m.y, events, false, true);
				events.push({
					type: "spellHit",
					id: m.id,
					school: d.school,
					amount: dealt,
					crit: false
				});
				sim.hero.lastCombatTick = sim.tick;
			}, events);
			if (m.hp <= 0) break;
		}
		m.dots = m.dots.filter((d) => d.left > 0);
	}
}
function stepAllies(sim, events) {
	if (sim.allies.length === 0) return;
	const keep = [];
	for (const a of sim.allies) {
		if (a.ticksLeft > 0 && --a.ticksLeft === 0) continue;
		const owner = sim.heroes[a.owner];
		if ((!owner || owner.dead) && a.def.kind === "totem") continue;
		keep.push(a);
		sim.withHero(a.owner, () => stepAlly(sim, a, events), events);
	}
	sim.allies = keep;
}
/** One pet, guardian or totem, acting for its owner. */
function stepAlly(sim, a, events) {
	const h = sim.hero;
	const d = a.def;
	if (d.kind === "totem") {
		if (d.pulse && --a.pulseTimer <= 0) {
			a.pulseTimer = ticks(d.pulse.every);
			const pl = d.pulse;
			if (pl.damage || pl.slowSeconds) {
				for (const m of monstersNear(sim, a.x, a.y, pl.radius)) {
					if (pl.damage) heroHit(sim, {
						kind: "monster",
						id: m.id
					}, pl.damage, d.school, true, events, {
						noCrit: true,
						fromX: a.x,
						fromY: a.y
					});
					if (pl.slowSeconds && m.mode !== "dead") control$1(m, { slow: pl.slowSeconds });
				}
				events.push({
					type: "nova",
					x: a.x,
					y: a.y,
					radius: pl.radius,
					frost: d.school === "frost"
				});
			}
			if (pl.healFraction) for (const t of sim.heroes) {
				if (t.dead || (t.x - a.x) ** 2 + (t.y - a.y) ** 2 > pl.radius * pl.radius) continue;
				const amount = Math.min(t.maxHp - t.hp, t.maxHp * pl.healFraction);
				if (amount > 0) {
					t.hp += amount;
					sim.healThreat(a.owner, amount);
					events.push({
						type: "heroHeal",
						amount: Math.round(amount),
						target: t.id
					});
				}
			}
		}
		return;
	}
	let ref = h.target && targetSpot(sim, h.target) ? h.target : null;
	if (!ref) {
		let best = 1e400;
		for (const m of sim.monsters) {
			if (m.mode === "dead" || m.reserve || !m.aware) continue;
			const dd = (m.x - a.x) ** 2 + (m.y - a.y) ** 2;
			if (dd < best && dd < (sim.wow ? 900 : 64)) {
				best = dd;
				ref = {
					kind: "monster",
					id: m.id
				};
			}
		}
	}
	const spot = targetSpot(sim, ref);
	const step = d.speed * TICK_SECONDS;
	if (spot) {
		const dx = spot.x - a.x;
		const dy = spot.y - a.y;
		const dist = Math.sqrt(dx * dx + dy * dy) - spot.r;
		if (dist > d.range) moveBody(sim.grid, a, dx / (dist + spot.r) * step, dy / (dist + spot.r) * step, .3);
		if (a.attackTimer > 0) a.attackTimer--;
		if (dist <= d.range + .1 && a.attackTimer <= 0 && ref) {
			a.attackTimer = ticks(d.attackEvery);
			heroHit(sim, ref, d.damage, d.school, d.school !== "physical", events, {
				noCrit: true,
				fromX: a.x,
				fromY: a.y
			});
		}
	} else {
		const dx = h.x - a.x;
		const dy = h.y - a.y;
		const dist = Math.sqrt(dx * dx + dy * dy);
		if (dist > sim.distances.petFollow) moveBody(sim.grid, a, dx / dist * step, dy / dist * step, .3);
		if (dist > sim.distances.petLeash) {
			a.x = h.x;
			a.y = h.y;
		}
	}
}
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
	h.cast = null;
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
	h.cooldowns = lo.bar.map(() => 0);
	h.form = "caster";
	h.res.mana = Math.min(h.res.mana, manaMax(sim));
	h.buffs = [];
	sim.allies = [];
	events.push({
		type: "swapped",
		classId: lo.classId
	});
}
/** Meteors and similar falling. */
function stepStrikes(sim, events) {
	if (sim.strikes.length === 0) return;
	const keep = [];
	for (const s of sim.strikes) {
		if (--s.ticks > 0) {
			keep.push(s);
			continue;
		}
		if (!s.quiet) events.push({
			type: "explosion",
			x: s.x,
			y: s.y,
			radius: s.radius
		});
		if (s.hostile) {
			for (const h of sim.heroes) {
				if (h.dead || (h.x - s.x) ** 2 + (h.y - s.y) ** 2 > (s.radius + .3) ** 2) continue;
				sim.withHero(h.id, () => sim.damageHero(s.damage, "blast", events), events);
			}
			continue;
		}
		sim.withHero(s.owner, () => {
			for (const m of monstersNear(sim, s.x, s.y, s.radius)) sim.heroDamageMonster(m, s.damage, s.x, s.y, events, false, true);
		});
		for (const t of sim.traps) {
			if (!targetableTrap(t)) continue;
			if ((t.tx + .5 - s.x) ** 2 + (t.ty + .5 - s.y) ** 2 <= (s.radius + .45) ** 2) sim.damageTrap(t, s.damage, events);
		}
	}
	sim.strikes = keep;
}
function newResources(sim) {
	return {
		rage: 0,
		energy: 100,
		mana: sim.loadout.stats.kraftMax,
		focus: 100,
		runic: 0,
		runes: [
			0,
			0,
			0,
			0,
			0,
			0
		],
		combo: 0,
		shards: 1
	};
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
	sprint: false,
	jump: false,
	potion: false,
	ability: 0,
	swap: false,
	target: 0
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
		ability: Math.max(0, Math.min(15, Math.floor(flags.ability ?? 0))),
		target: Math.max(0, Math.min(255, Math.floor(flags.target ?? 0))),
		swap: flags.swap ?? false,
		dash: flags.dash ?? false,
		sprint: flags.sprint ?? false,
		jump: flags.jump ?? false,
		potion: flags.potion ?? false
	};
}
var FLAG_ATTACK = 1;
var FLAG_SKILL = 2;
var FLAG_DASH = 4;
var FLAG_POTION = 8;
var FLAG_SWAP = 16;
var FLAG_SPRINT = 32;
var FLAG_JUMP = 64;
var RECORD = 8;
function decodeInputs(data) {
	const bin = atob(data);
	if (bin.length % RECORD !== 0) throw new Error("Ugyldig opptak");
	const out = [];
	const s8 = (v) => v > 127 ? v - 256 : v;
	for (let i = 0; i < bin.length; i += RECORD) {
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
			sprint: (flags & FLAG_SPRINT) !== 0,
			jump: (flags & FLAG_JUMP) !== 0,
			potion: (flags & FLAG_POTION) !== 0,
			swap: (flags & FLAG_SWAP) !== 0,
			ability: Math.min(15, bin.charCodeAt(i + 6)),
			target: bin.charCodeAt(i + 7)
		};
		for (let k = 0; k < run; k++) out.push(input);
	}
	return out;
}
// src/core/bot.ts
var Bot = class {
	sim;
	heroIndex;
	follow;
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
	/** Distances to the hero we follow (companions), refreshed now and then. */
	toLeader = null;
	leaderTick = -999;
	/**
	* @param heroIndex which hero in the raid this bot plays (companions: 1..4)
	* @param follow a companion stays close to this hero instead of racing to the vault
	*/
	constructor(sim, heroIndex = 0, follow = null) {
		this.sim = sim;
		this.heroIndex = heroIndex;
		this.follow = follow;
		const { map } = sim;
		const tiles = map.tiles.slice();
		const vx = Math.floor(map.vault.x);
		const vy = Math.floor(map.vault.y);
		tiles[vy * map.width + vx] = Tile.Floor;
		this.toVault = floodDistances(walkMask(tiles), map.width, map.height, vx, vy, map.jumpsBack);
	}
	/**
	* Plays fair in guarded rooms: once inside a boss's or elite's room in a
	* fight, it doesn't step back out (that would reset the fight anyway).
	*/
	input() {
		return this.sim.withHero(this.heroIndex, () => this.play());
	}
	play() {
		const lead = this.follow !== null ? this.sim.heroes[this.follow] : void 0;
		if (lead && !lead.dead && !this.sim.hero.dead && !this.inFight()) {
			const h = this.sim.hero;
			const ang = Math.atan2(-lead.fy, -lead.fx) + (this.heroIndex % 2 === 0 ? 1 : -1) * (.5 + Math.floor((this.heroIndex - 1) / 2) * .7);
			const spot = {
				x: lead.x + Math.cos(ang) * 1.6,
				y: lead.y + Math.sin(ang) * 1.6
			};
			const goal = !circleHitsWall(this.sim.grid, spot.x, spot.y, .35) ? spot : lead;
			const far = (goal.x - h.x) ** 2 + (goal.y - h.y) ** 2;
			if (far > .36 && ((lead.x - h.x) ** 2 + (lead.y - h.y) ** 2 > 2.2 * 2.2 || far > 1.44)) return this.followLeader(goal);
			if (this.sim.monsters.every((m) => m.mode === "dead" || !m.aware)) return NO_INPUT;
		}
		this.dodging = false;
		const me = this.sim.hero;
		const restTo = !this.sim.bossPulled && this.sim.map.bossGate.some((g) => (g.x + .5 - me.x) ** 2 + (g.y + .5 - me.y) ** 2 < 100) ? .97 : .7;
		if (!me.dead && me.hp < me.maxHp * restTo && !this.inFight() && this.sim.tick - me.lastHurtTick > 40 && this.sim.tick - Math.max(me.lastCombatTick, me.lastHurtTick) < 500) return NO_INPUT;
		const raw = this.decide();
		const sim = this.sim;
		const h = sim.hero;
		if (raw.moveX === 0 && raw.moveY === 0) return raw;
		const guard = sim.monsters.find((m) => (m.boss || m.elite) && m.mode !== "dead" && m.aware && m.homeRoom === h.room);
		const len = Math.hypot(raw.moveX, raw.moveY);
		const look = .8;
		const stays = (x, y) => !guard || sim.roomAt(h.x + x / len * look, h.y + y / len * look) === h.room;
		if (this.dodging) {
			const free = (x, y) => {
				const l = Math.hypot(x, y) || 1;
				return !circleHitsWall(sim.grid, h.x + x / l * .6, h.y + y / l * .6, .35) && stays(x, y);
			};
			if (free(raw.moveX, raw.moveY)) return raw;
			let best = null;
			let bestDot = -1e400;
			for (let k = 1; k < 16; k++) {
				const ang = k * Math.PI / 8;
				const c = Math.cos(ang);
				const sn = Math.sin(ang);
				const x = (raw.moveX * c - raw.moveY * sn) / len;
				const y = (raw.moveX * sn + raw.moveY * c) / len;
				if (!free(x, y)) continue;
				const dot = c;
				if (dot > bestDot) {
					bestDot = dot;
					best = {
						x,
						y
					};
				}
			}
			return best ? {
				...raw,
				...this.towards(best.x, best.y)
			} : raw;
		}
		if (!guard) return raw;
		if (stays(raw.moveX, raw.moveY)) return raw;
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
	/** A monster that is after us (or the group) is close. */
	inFight() {
		const h = this.sim.hero;
		return this.sim.monsters.some((m) => m.mode !== "dead" && m.mode !== "dormant" && m.aware && !m.reserve && (m.x - h.x) ** 2 + (m.y - h.y) ** 2 < 64);
	}
	/** Walks after the hero we follow: straight if the way is clear, else along a flood from them. */
	followLeader(lead) {
		const sim = this.sim;
		const h = sim.hero;
		if (hasClearPath(sim.grid, h.x, h.y, lead.x, lead.y, .35)) return {
			...NO_INPUT,
			...this.towards(lead.x - h.x, lead.y - h.y)
		};
		const { width, height } = sim.map;
		if (!this.toLeader || sim.tick - this.leaderTick >= 10) {
			this.toLeader = floodDistances(sim.grid.walk, width, height, Math.floor(lead.x), Math.floor(lead.y), sim.map.jumpsBack);
			this.leaderTick = sim.tick;
		}
		const cx = Math.floor(h.x);
		const cy = Math.floor(h.y);
		let best = this.toLeader[cy * width + cx] ?? -1;
		let step = null;
		for (const [dx, dy] of [
			[0, -1],
			[1, 0],
			[0, 1],
			[-1, 0]
		]) {
			const d = this.toLeader[(cy + dy) * width + cx + dx] ?? -1;
			if (d >= 0 && (best < 0 || d < best)) {
				best = d;
				step = {
					x: cx + dx + .5,
					y: cy + dy + .5
				};
			}
		}
		return step ? {
			...NO_INPUT,
			...this.towards(step.x - h.x, step.y - h.y)
		} : NO_INPUT;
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
		this.trackProgress();
		const pushing = sim.tick < this.pushUntil;
		const ranged = sim.auto.ranged;
		const meleeReach = 1.2;
		const potion = h.hp < h.maxHp * .35 && h.potions > 0;
		const boss0 = sim.boss;
		const dodge = !!h.cast && (h.cast.ticks <= 4 || !!boss0 && boss0.mode === "windup" && h.cast.ticks + 10 < boss0.modeTicks) ? null : this.dodge();
		if (dodge) {
			this.dodging = true;
			const t = h.target;
			const ability = t && t.kind === "monster" ? this.pickSpell({
				kind: "monster",
				id: t.id
			}, true, 0, true, true) : 0;
			return makeInput(dodge.x, dodge.y, 0, 0, {
				potion,
				dash: dodge.dash,
				ability,
				attack: !!t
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
			const reach = ranged ? pushing ? 2.2 : 7 : meleeReach + MONSTERS[m.type].radius;
			if (!target || dist < target.dist) target = {
				x: m.x,
				y: m.y,
				dist,
				reach,
				id: m.id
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
				reach: ranged ? pushing ? 2.2 : 7 : meleeReach + MONSTERS[m.type].radius,
				id: m.id
			};
		}
		const boss = sim.boss;
		if (!target && boss && (boss.aware || h.room === boss.homeRoom && (sim.bossPulled || sim.map.bossRoom < 0))) {
			const dist = Math.hypot(boss.x - h.x, boss.y - h.y);
			const reach = ranged ? pushing ? 2.5 : 6 : meleeReach + MONSTERS[boss.type].radius;
			target = {
				x: boss.x,
				y: boss.y,
				dist,
				reach,
				boss: true,
				id: boss.id
			};
		}
		if (target) {
			const ax = target.x - h.x;
			const ay = target.y - h.y;
			const guard = sim.monsters.find((m) => (m.boss || m.elite) && m.mode !== "dead" && Math.abs(m.x - target.x) < 1e-9 && Math.abs(m.y - target.y) < 1e-9);
			const inReach = !(!!guard && h.room !== guard.homeRoom) && target.dist <= target.reach * .9;
			const ref = {
				kind: "monster",
				id: target.id
			};
			const hunterClass = sim.loadout.resource === "focus";
			const keepAway = ranged && (hunterClass ? target.dist < 3.2 : !!target.boss && target.dist < 2.4);
			const ability = this.pickSpell(ref, inReach, near, !!target.boss || !!guard, keepAway);
			const skill = false;
			const tooClose = ranged && !pushing && !h.cast && (hunterClass ? target.dist < 2.5 : !!target.boss && target.dist < 2.4);
			let mx = tooClose ? -ax : inReach ? 0 : ax;
			let my = tooClose ? -ay : inReach ? 0 : ay;
			if (tooClose) {
				const d = Math.hypot(ax, ay) || 1;
				const awayX = -ax / d;
				const awayY = -ay / d;
				const c = this.roomCentre(h.room);
				const cx = c.x - h.x;
				const cy = c.y - h.y;
				let tx = -awayY;
				let ty = awayX;
				if (tx * cx + ty * cy < 0) {
					tx = -tx;
					ty = -ty;
				}
				const cl = Math.hypot(cx, cy) || 1;
				mx = awayX * .6 + tx * .9 + cx / cl * .35;
				my = awayY * .6 + ty * .9 + cy / cl * .35;
			}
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
			if (h.cast) {
				mx = 0;
				my = 0;
			}
			const attack = inReach && clearShot && hasLineOfSight(sim.grid, h.x, h.y, target.x, target.y);
			return makeInput(mx, my, ax, ay, {
				attack,
				skill,
				ability,
				potion,
				target: this.pickTarget(ref)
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
				const close = Math.sqrt(ax * ax + ay * ay) <= (ranged ? 6 : 1.5);
				return makeInput(close ? 0 : ax, close ? 0 : ay, ax, ay, {
					attack: close,
					potion,
					target: close ? this.pickTarget({
						kind: "trap",
						id: blocker.id
					}) : 0
				});
			}
		}
		return makeInput(bx - h.x, by - h.y, 0, 0, { potion });
	}
	/** Something telegraphed is coming our way: don't start a long cast. */
	danger() {
		const sim = this.sim;
		const h = sim.hero;
		const boss = sim.boss;
		if (boss && boss.mode === "windup" && Math.hypot(boss.x - h.x, boss.y - h.y) < 6) return true;
		return sim.projectiles.some((p) => p.kind === "fireball" && Math.hypot(p.tx - h.x, p.ty - h.y) < p.blastRadius + 1.5);
	}
	/** Target byte for the input: only when it changes. */
	pickTarget(ref) {
		const t = this.sim.hero.target;
		return t && t.kind === ref.kind && t.id === ref.id ? 0 : encodeTarget(ref);
	}
	/** A simple rotation: heal when low, defend when crowded, otherwise the first useful spell on the bar. */
	pickSpell(ref, inReach, near, bigFight, noCasts) {
		const sim = this.sim;
		const h = sim.hero;
		const bar = sim.loadout.bar;
		const m = sim.monsters[ref.id];
		const hpFrac = h.hp / Math.max(1, h.maxHp);
		const has = (k, s) => s.effects.some((f) => f.k === k);
		let best = 0;
		let bestScore = 0;
		for (let i = 0; i < bar.length; i++) {
			const s = bar[i];
			if (spellBlocked(sim, i)) continue;
			const feral = sim.loadout.specTree === "druid_feral";
			if (s.forms && !s.forms.includes(h.form) && !(feral && s.forms.includes("cat"))) continue;
			if (feral && h.form === "cat" && s.forms?.includes("caster") && !(hpFrac < .35 && s.effects.some((f) => f.k === "heal"))) continue;
			if (has("form", s) || has("blink", s)) continue;
			if ((noCasts || this.danger()) && s.cast > 0) continue;
			const selfOnly = s.range === "self";
			let score = 0;
			const heals = has("heal", s) || has("hot", s);
			const damages = s.effects.some((f) => f.k === "strike" || f.k === "damage" || f.k === "missile" || f.k === "dot" || f.k === "meteor" || f.k === "aoe" && (f.amount || f.weapon));
			if (has("selfDamage", s)) score = h.res.mana < sim.loadout.stats.kraftMax * .3 && hpFrac > .6 ? 5 : 0;
			else if (heals && !damages) {
				const hot = s.effects.find((f) => f.k === "hot");
				if (hot && h.hots.some((x) => x.id === hot.id)) score = 0;
				else score = hpFrac < .45 ? 10 : hpFrac < .7 && hot ? 4 : 0;
			} else if (has("absorb", s) && !damages) score = (near >= 2 || bigFight) && h.absorb <= 0 && hpFrac < .8 ? 7 : 0;
			else if (has("summon", s) && !damages) {
				const ally = s.effects.find((f) => f.k === "summon");
				score = inReach && !sim.allies.some((a) => a.def.id === ally?.ally.id) ? 6 : 0;
			} else if (has("buff", s) && !damages) score = inReach && (bigFight || near >= 2) && !h.buffs.some((b) => s.effects.some((f) => f.k === "buff" && f.id === b.id)) ? 5 : 0;
			else if (has("charge", s)) score = m && Math.hypot(m.x - h.x, m.y - h.y) > 3 && spellInRange(sim, i, ref) ? 6 : 0;
			else if (selfOnly && has("aoe", s)) score = near >= 2 || bigFight && inReach ? 6 : 0;
			else if (damages) {
				if (!inReach || !spellInRange(sim, i, ref)) continue;
				const d = s.effects.find((f) => f.k === "dot");
				if (d && m?.dots.some((x) => x.id === d.id)) continue;
				if (s.finisher && h.res.combo < 3 && !(m && m.hp < m.maxHp * .25)) continue;
				score = 3 + (s.cooldown > 0 ? 1 : 0) + (d ? .5 : 0);
			} else if (has("debuff", s)) score = inReach && spellInRange(sim, i, ref) && m && !m.boss && m.stunTicks === 0 && near >= 2 ? 2 : 0;
			if (score > bestScore) {
				bestScore = score;
				best = i + 1;
			}
		}
		return best;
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
			this.live = floodDistances(walk, map.width, map.height, vx, vy, map.jumpsBack);
			this.liveTick = sim.tick;
		}
		return this.live;
	}
	/** Centre of the next tile on the shortest walk to (x, y), or null. */
	stepTowards(x, y) {
		const sim = this.sim;
		const { width, height } = sim.map;
		const dist = floodDistances(sim.grid.walk, width, height, Math.floor(x), Math.floor(y), sim.map.jumpsBack);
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
		for (const st of sim.strikes) {
			if (!st.hostile) continue;
			const dx = h.x - st.x;
			const dy = h.y - st.y;
			const d = Math.hypot(dx, dy);
			if (d < st.radius + .5) return d > .001 ? {
				x: dx / d,
				y: dy / d,
				dash: false
			} : {
				x: Math.cos(this.heroIndex * 2.1),
				y: Math.sin(this.heroIndex * 2.1),
				dash: false
			};
		}
		return null;
	}
};
// src/core/hero/look.ts
var RACE_IDS = [
	"menneske",
	"dverg",
	"skogalv",
	"solalv",
	"gnom",
	"ork",
	"troll",
	"gjenganger",
	"hornfolk",
	"goblin"
];
var HAIR = [
	1511951,
	2825493,
	4861727,
	7029543,
	9067056,
	0xa8743c,
	0xc79a56,
	0xe0c07a,
	0xf0dfae,
	8007190,
	0xa3441c,
	0xc9652c,
	7236200,
	0xa8a6a4,
	0xe6e4e0
];
var EYES = [
	5913120,
	8016424,
	9075258,
	5208639,
	4160120,
	4159672,
	8036544,
	8028040
];
var RACES = {
	menneske: {
		name: "Menneske",
		blurb: "Litt av alt, og sikker på at det er nok.",
		size: 1,
		wide: 1,
		head: 1,
		heavy: 0,
		stoop: 0,
		shape: {
			kjeve: .25,
			bryn_fram: .3
		},
		shapeK: {
			kjeve: -.2,
			bryn_fram: -.3
		},
		ears: "person",
		skins: [
			0xf2cdb0,
			0xe8b894,
			0xdba47c,
			0xc98d64,
			0xb0744c,
			9722170,
			7619372,
			5583138,
			4138267
		],
		hair: HAIR,
		eyes: EYES,
		beards: true
	},
	dverg: {
		name: "Dverg",
		blurb: "Kort i bena, lang i minnet.",
		size: .8,
		wide: 1.16,
		head: 1.2,
		heavy: .75,
		stoop: 0,
		bones: {
			legs: .8,
			arms: .98,
			hands: 1.12,
			shoulders: 1.08
		},
		shape: {
			bredde: .45,
			nese_volum: .7,
			nese_bredde: .6,
			nese_dybde: .35,
			bryn_fram: .7,
			kjeve: .5,
			kinnbein: .4,
			hals: .7,
			rund: .25,
			oye_apent: -.15
		},
		shapeK: {
			nese_volum: -.35,
			kjeve: -.35,
			bryn_fram: -.55,
			kinn: .4
		},
		ears: "person",
		skins: [
			0xf0c4a4,
			0xe6ae88,
			0xd89870,
			0xc4845c,
			0xa86c48,
			9065784
		],
		hair: HAIR,
		eyes: EYES,
		beards: true
	},
	skogalv: {
		name: "Skogalv",
		blurb: "Eldre enn trærne, og sier det gjerne.",
		size: 1.07,
		wide: .97,
		head: 1,
		heavy: 0,
		stoop: 0,
		bones: { legs: 1.03 },
		shape: {
			spiss: .45,
			kinnbein: .7,
			oye_krok: .65,
			hoyde: .2,
			nese_rygg: -.3,
			nese_hoyde: .2,
			hake_bredde: -.3,
			bryn_vinkel: .6,
			oye: .35
		},
		ears: "lang",
		skins: [
			0xcbb8dc,
			0xb39ccc,
			0x9a86bc,
			8426692,
			6978224,
			0xa8c0d4,
			8152212
		],
		hair: [
			2046556,
			3107434,
			3963466,
			0xe4e8f0,
			0x9ab0d0,
			5914752,
			8010346,
			2105388
		],
		eyes: [
			0xf0d860,
			0xd8f0ff,
			0x9af0b0,
			0xf0b050
		],
		glow: true,
		beards: true
	},
	solalv: {
		name: "Solalv",
		blurb: "Vakker, og har allerede lagt merke til det.",
		size: 1,
		wide: .93,
		head: .99,
		heavy: 0,
		stoop: 0,
		shape: {
			spiss: .55,
			kinnbein: .55,
			oye_krok: .5,
			nese_rygg: -.45,
			nese_tipp: .25,
			hake_bredde: -.35,
			oye: .3,
			bryn_vinkel: .4,
			overleppe: .2
		},
		ears: "lang",
		skins: [
			0xfbe0cc,
			0xf4d0b4,
			0xe8bc98,
			0xdca880,
			0xc8906a
		],
		hair: [
			0xf4e0a0,
			0xe8c468,
			0xd09a40,
			0xc0542a,
			9056028,
			3810328,
			1578010,
			0xf4f0e8
		],
		eyes: [
			6348938,
			5818608,
			0xf0c850,
			4889194
		],
		glow: true,
		beards: true
	},
	gnom: {
		name: "Gnom",
		blurb: "Har en plan. Den ryker litt.",
		size: .66,
		wide: 1.06,
		head: 1.5,
		heavy: .3,
		stoop: 0,
		bones: {
			legs: .82,
			arms: .94,
			hands: 1.15,
			shoulders: .92
		},
		shape: {
			rund: .6,
			oye: .9,
			nese_volum: .75,
			nese_tipp: .5,
			nese_hoyde: -.3,
			kinn: .7,
			hake_hoyde: -.35,
			panne: .3,
			ore: .8,
			bryn_hoyde: .5,
			smil: .35
		},
		ears: "stor",
		skins: [
			0xf8d4bc,
			0xf0c09c,
			0xe2ac84,
			0xcc946c,
			0xb07a54
		],
		hair: [
			0xe85a9a,
			5812448,
			6340720,
			0xf0903c,
			0xf4e8f0,
			0xb0382a,
			5913124,
			0xe8c468
		],
		eyes: EYES,
		beards: true
	},
	ork: {
		name: "Ork",
		blurb: "Snill mot dyr. Mindre snill mot dører.",
		size: 1.04,
		wide: 1.13,
		head: 1.04,
		heavy: .55,
		stoop: .1,
		bones: {
			arms: 1.05,
			hands: 1.15,
			shoulders: 1.08
		},
		shape: {
			underbitt: 1,
			kjeve: .9,
			bred_kjeve: .5,
			hake_bredde: .6,
			bryn_fram: 1,
			nese_flat: .5,
			nese_bredde: .65,
			nese_hoyde: -.35,
			panne: -.3,
			hals: .8,
			underleppe: .3,
			oye: -.15,
			munn_bredde: .35,
			kinnbein: .4
		},
		shapeK: {
			underbitt: -.55,
			kjeve: -.6,
			bryn_fram: -.65,
			hals: -.5,
			nese_bredde: -.35
		},
		ears: "lang",
		tusks: 1,
		skins: [
			8362574,
			6982212,
			9087080,
			5928e3,
			0x9a8a5a,
			8022604,
			9067080
		],
		hair: [
			1315087,
			2825493,
			4861727,
			7236200,
			8007190,
			0xc9c6c0
		],
		eyes: [
			0xd8a030,
			0xb84a20,
			8016424,
			0xe0d070
		],
		beards: true
	},
	troll: {
		name: "Troll",
		blurb: "Høy, bøyd og alltid på vei et annet sted.",
		size: 1.13,
		wide: .98,
		head: 1,
		heavy: 0,
		stoop: .24,
		bones: {
			legs: 1.04,
			arms: 1.12,
			hands: 1.2
		},
		shape: {
			hoyde: .5,
			nese_hoyde: .9,
			nese_dybde: .9,
			nese_volum: .8,
			nese_tipp: -.5,
			nese_kul: .6,
			underbitt: .55,
			kantet: .5,
			bryn_fram: .7,
			kinnbein: .6,
			hake_hoyde: .4,
			kinn_inn: -.5,
			panne: .2,
			munn_bredde: .45
		},
		shapeK: {
			nese_hoyde: -.45,
			nese_volum: -.45,
			nese_dybde: -.4,
			bryn_fram: -.45,
			underbitt: -.3
		},
		ears: "lang",
		tusks: 1.9,
		skins: [
			6063268,
			4878480,
			6986394,
			5937786,
			8034906,
			8024736,
			0x9ab0b8
		],
		hair: [
			0xd8482a,
			0xf07a28,
			2775744,
			3715232,
			0xe0e0e4,
			9058992,
			1710624
		],
		eyes: [
			0xf0a030,
			0xe04a28,
			0xf0e060,
			0xe8f0f0
		],
		beards: true
	},
	gjenganger: {
		name: "Gjenganger",
		blurb: "Døde en gang. Var ikke imponert.",
		size: 1,
		wide: .92,
		head: 1,
		heavy: 0,
		stoop: .12,
		shape: {
			fett: -1,
			kinn_inn: -1,
			kinn: -.8,
			kinnbein: .7,
			tinning: -.7,
			oye_pose: .7,
			alder: .35,
			underleppe: -.6,
			overleppe: -.6,
			nese_volum: -.5,
			kjeve_ned: .25,
			hals: -.5
		},
		shapeK: {
			alder: -.2,
			kjeve_ned: -.2
		},
		ears: "person",
		skins: [
			0xb8bca4,
			0x9aa890,
			0xa8a0a4,
			9083548,
			0xc4b8a0,
			8030840
		],
		hair: [
			2763308,
			4868684,
			8026740,
			0xd8d8d0,
			3824202,
			5913178,
			3810328
		],
		eyes: [
			0xf0e050,
			0x9af060,
			6349040,
			0xf08040
		],
		glow: true,
		beards: true
	},
	hornfolk: {
		name: "Hornfolk",
		blurb: "Kom med stjernene og fant ikke parkering.",
		size: 1.1,
		wide: 1.06,
		head: .98,
		heavy: .2,
		stoop: 0,
		shape: {
			pannebule: .9,
			panne: .4,
			panne_fram: .5,
			kjeve: .35,
			kinnbein: .6,
			nese_rygg: .3,
			bryn_fram: .6,
			kantet: .4
		},
		shapeK: {
			pannebule: -.5,
			panne_fram: -.3,
			bryn_fram: -.45,
			kjeve: -.5
		},
		ears: "lang",
		horns: true,
		skins: [
			8035040,
			5929672,
			0x9ab8ec,
			6970040,
			0xa8a0dc,
			4872858,
			0xb84a4a
		],
		hair: [
			1579050,
			2763354,
			0xe8ecf8,
			5921418,
			3810328,
			0xa0b0e0
		],
		eyes: [
			0xa8e8ff,
			0xfff0a8,
			0xc8b0ff
		],
		glow: true,
		beards: true
	},
	goblin: {
		name: "Goblin",
		blurb: "Alt er til salgs. Også denne teksten.",
		size: .7,
		wide: 1,
		head: 1.45,
		heavy: .1,
		stoop: .08,
		bones: {
			legs: .84,
			arms: 1.05,
			hands: 1.25,
			shoulders: .95
		},
		shape: {
			nese_hoyde: .7,
			nese_dybde: 1,
			nese_tipp: -.6,
			nese_bue: .7,
			hake_fram: 1,
			hake_hoyde: .4,
			spiss: .6,
			oye: .7,
			munn_bredde: .9,
			smil: .6,
			kinn_inn: -.4,
			bryn_vinkel: .7,
			kinnbein: .5
		},
		shapeK: {
			nese_dybde: -.4,
			nese_hoyde: -.35,
			hake_fram: -.45
		},
		ears: "stor",
		skins: [
			9091146,
			7643196,
			0xa0c060,
			6195772,
			0xb8c070
		],
		hair: [
			1578010,
			2825493,
			0xd8482a,
			5913216,
			0xe8e0d0,
			3107402
		],
		eyes: [
			0xf0c030,
			0xe07028,
			0xf0f0a0,
			0xc03828
		],
		beards: true
	}
};
/** Hair styles, in the order shown. `sex`: who tends to get it by chance (anyone may pick it). */
var HAIRS = [
	{
		id: "skallet",
		name: "Skallet",
		sex: "m"
	},
	{
		id: "snau",
		name: "Snauklipt",
		sex: "m"
	},
	{
		id: "kort",
		name: "Kort",
		sex: "m"
	},
	{
		id: "bakover",
		name: "Strøket bakover",
		sex: "m"
	},
	{
		id: "lugg",
		name: "Lugg",
		sex: "b"
	},
	{
		id: "rufsete",
		name: "Rufsete",
		sex: "b"
	},
	{
		id: "halvlangt",
		name: "Halvlangt",
		sex: "b"
	},
	{
		id: "langt",
		name: "Langt",
		sex: "k"
	},
	{
		id: "bob",
		name: "Bob",
		sex: "k"
	},
	{
		id: "hestehale",
		name: "Hestehale",
		sex: "k"
	},
	{
		id: "hoyhale",
		name: "Høy hale",
		sex: "k"
	},
	{
		id: "knute",
		name: "Knute",
		sex: "k"
	},
	{
		id: "fletter",
		name: "To fletter",
		sex: "k"
	},
	{
		id: "flette",
		name: "Flette",
		sex: "k"
	},
	{
		id: "hanekam",
		name: "Hanekam",
		sex: "m"
	},
	{
		id: "kriger",
		name: "Krigertopp",
		sex: "m"
	},
	{
		id: "krone",
		name: "Munkekrans",
		sex: "m"
	},
	{
		id: "krøller",
		name: "Krøller",
		sex: "b"
	}
];
var BEARDS = [
	"Uten",
	"Skjeggstubb",
	"Bart",
	"Fippskjegg",
	"Kort skjegg",
	"Helskjegg",
	"Langt skjegg",
	"Flettet skjegg",
	"Kinnskjegg"
];
var BROWS = [
	"Rette",
	"Buede",
	"Tykke",
	"Tynne",
	"Strenge",
	"Buskete"
];
var MARKS = [
	"Ingen",
	"Krigsstripe",
	"Tårestriper",
	"Halvmaske",
	"Runer",
	"Haketegn",
	"Klomerker",
	"Prikker",
	"Øyering",
	"Bladranke",
	"Panneskjold"
];
var SCARS = [
	"Ingen",
	"Over øyet",
	"Kinnet",
	"Leppen",
	"Nesen",
	"Klør"
];
var EXTRAS = [
	"Ingen",
	"Øreringer",
	"Nesering",
	"Pannebånd",
	"Lapp for øyet",
	"Briller",
	"Diadem",
	"Monokkel"
];
var MARK_COLORS = [
	2771594,
	9052192,
	1710624,
	2779722,
	0xe8e4d8,
	8010394,
	3719376,
	0xd08a20
];
/** What the player may bend a little further. */
var TUNES = [
	{
		id: "nese",
		name: "Nese",
		lo: {
			nese_volum: -.7,
			nese_hoyde: -.35,
			nese_dybde: -.4
		},
		hi: {
			nese_volum: .8,
			nese_hoyde: .45,
			nese_dybde: .5
		},
		ends: ["liten", "stor"]
	},
	{
		id: "nesebue",
		name: "Nesebue",
		lo: {
			nese_bue: -.7,
			nese_tipp: .6
		},
		hi: {
			nese_kul: .8,
			nese_tipp: -.4
		},
		ends: ["oppstopper", "krum"]
	},
	{
		id: "kjeve",
		name: "Kjeve",
		lo: {
			kjeve: -.7,
			spiss: .5,
			hake_bredde: -.5
		},
		hi: {
			kjeve: .8,
			firkant: .4,
			hake_bredde: .6
		},
		ends: ["smal", "bred"]
	},
	{
		id: "hake",
		name: "Hake",
		lo: {
			hake_fram: -.6,
			hake_hoyde: -.5
		},
		hi: {
			hake_fram: .8,
			hake_hoyde: .5
		},
		ends: ["liten", "tydelig"]
	},
	{
		id: "kinn",
		name: "Kinn",
		lo: {
			kinn_inn: -.8,
			kinnbein: .5,
			fett: -.6
		},
		hi: {
			kinn: .9,
			fett: .7
		},
		ends: ["hule", "runde"]
	},
	{
		id: "oyne",
		name: "Øyne",
		lo: {
			oye: -.6,
			oye_apent: -.4
		},
		hi: {
			oye: .7,
			oye_apent: .35
		},
		ends: ["smale", "store"]
	},
	{
		id: "avstand",
		name: "Øyeavstand",
		lo: { oye_bredde: -.7 },
		hi: { oye_bredde: .7 },
		ends: ["tett", "vidt"]
	},
	{
		id: "munn",
		name: "Munn",
		lo: {
			munn_bredde: -.6,
			overleppe: -.5,
			underleppe: -.5
		},
		hi: {
			munn_bredde: .4,
			overleppe: .7,
			underleppe: .7
		},
		ends: ["smal", "fyldig"]
	},
	{
		id: "mine",
		name: "Mine",
		lo: {
			smil: -.9,
			bryn_vinkel: -.4
		},
		hi: {
			smil: .9,
			bryn_hoyde: .3
		},
		ends: ["mutt", "blid"]
	},
	{
		id: "alder",
		name: "Alder",
		lo: { alder: -.12 },
		hi: {
			alder: 1,
			oye_pose: .4,
			furer: .5
		},
		ends: ["ung", "gammel"]
	}
];
var DEFAULTS = {
	warrior: {
		race: "menneske",
		sex: "m",
		face: 2,
		skin: 2,
		hair: 15,
		hairColor: 10,
		beard: 5,
		brow: 2
	},
	paladin: {
		race: "menneske",
		sex: "m",
		face: 0,
		skin: 1,
		hair: 3,
		hairColor: 6,
		beard: 1
	},
	deathknight: {
		race: "gjenganger",
		sex: "m",
		face: 3,
		skin: 3,
		hair: 6,
		hairColor: 3,
		eyes: 2,
		hat: true
	},
	shaman: {
		race: "ork",
		sex: "m",
		face: 1,
		skin: 0,
		hair: 12,
		hairColor: 0,
		beard: 3,
		mark: 1,
		markColor: 6
	},
	hunter: {
		race: "skogalv",
		sex: "k",
		face: 4,
		skin: 1,
		hair: 10,
		hairColor: 1,
		mark: 9,
		markColor: 3
	},
	rogue: {
		race: "menneske",
		sex: "k",
		face: 5,
		skin: 3,
		hair: 4,
		hairColor: 0,
		scar: 1,
		hat: true
	},
	druid: {
		race: "troll",
		sex: "m",
		face: 2,
		skin: 3,
		hair: 5,
		hairColor: 1,
		hat: true
	},
	priest: {
		race: "menneske",
		sex: "k",
		face: 7,
		skin: 1,
		hair: 7,
		hairColor: 7,
		hat: true
	},
	mage: {
		race: "menneske",
		sex: "m",
		face: 6,
		skin: 1,
		hair: 6,
		hairColor: 14,
		beard: 6,
		brow: 5,
		hat: true,
		tune: [
			.3,
			.2,
			0,
			0,
			-.2,
			0,
			0,
			0,
			.2,
			.9
		]
	},
	warlock: {
		race: "gnom",
		sex: "m",
		face: 3,
		skin: 1,
		hair: 5,
		hairColor: 5,
		beard: 3,
		hat: true
	}
};
var PLAIN = {
	race: "menneske",
	sex: "m",
	face: 0,
	skin: 1,
	hair: 2,
	hairColor: 2,
	brow: 0,
	beard: 0,
	eyes: 0,
	mark: 0,
	markColor: 0,
	scar: 0,
	extra: 0,
	hat: false,
	tune: TUNES.map(() => 0)
};
var defaultLook = (c) => ({
	...PLAIN,
	tune: TUNES.map(() => 0),
	...DEFAULTS[c]
});
/** Reads a stored or received look; anything odd becomes something that exists. */
function readLook(raw, c) {
	const d = defaultLook(c);
	if (!raw || typeof raw !== "object") return d;
	const o = raw;
	const race = RACE_IDS.find((r) => r === o.race) ?? d.race, R = RACES[race];
	const n = (v, count, or) => typeof v === "number" && Number.isInteger(v) && v >= 0 ? Math.min(v, count - 1) : Math.min(or, count - 1);
	return {
		race,
		sex: o.sex === "k" ? "k" : o.sex === "m" ? "m" : d.sex,
		face: n(o.face, 12, d.face),
		skin: n(o.skin, R.skins.length, 0),
		hair: n(o.hair, HAIRS.length, d.hair),
		hairColor: n(o.hairColor, R.hair.length, 0),
		brow: n(o.brow, BROWS.length, 0),
		beard: n(o.beard, BEARDS.length, 0),
		eyes: n(o.eyes, R.eyes.length, 0),
		mark: n(o.mark, MARKS.length, 0),
		markColor: n(o.markColor, MARK_COLORS.length, 0),
		scar: n(o.scar, SCARS.length, 0),
		extra: n(o.extra, EXTRAS.length, 0),
		hat: typeof o.hat === "boolean" ? o.hat : d.hat,
		tune: TUNES.map((_, i) => {
			const v = Array.isArray(o.tune) ? o.tune[i] : 0;
			return typeof v === "number" && Number.isFinite(v) ? Math.max(-1, Math.min(1, v)) : 0;
		})
	};
}
// src/core/mobs.ts
var MOBS = {
	novise: {
		name: "Klokkenovise",
		blurb: "Rask og ivrig nærkjemper. Farlig i flokk.",
		type: "snotling",
		faction: "solkloster"
	},
	klostervakt: {
		name: "Klostervakt",
		blurb: "Skjold foran: angrip bakfra.",
		type: "shield_guard",
		faction: "solkloster"
	},
	lysskytter: {
		name: "Lysskytter",
		blurb: "Skyter piler på lang avstand.",
		type: "skeleton_archer",
		faction: "solkloster"
	},
	korleder: {
		name: "Korleder",
		blurb: "Synger liv i de andre. Ta henne først.",
		type: "shaman",
		faction: "solkloster"
	},
	fakkelmunk: {
		name: "Fakkelmunk",
		blurb: "Kaster ild dit du står.",
		type: "fire_imp",
		faction: "solkloster"
	},
	klokkeloefter: {
		name: "Klokkeløfter",
		blurb: "Kjempe med klokkehammer. Treg, men hard.",
		type: "troll",
		faction: "solkloster"
	},
	abbed: {
		name: "Abbed Malmklang",
		blurb: "Boss: skjelv, storm og hammerslag.",
		type: "troll_chieftain",
		faction: "solkloster",
		boss: true
	},
	hakkefant: {
		name: "Hakkefant",
		blurb: "Liten gruvearbeider med hakke. Kommer i flokk.",
		type: "snotling",
		faction: "gruve"
	},
	gruvevakt: {
		name: "Gruvevakt",
		blurb: "Bærer en vogndør som skjold.",
		type: "shield_guard",
		faction: "gruve"
	},
	boltskytter: {
		name: "Boltskytter",
		blurb: "Armbrøst på lang avstand.",
		type: "skeleton_archer",
		faction: "gruve"
	},
	lampekone: {
		name: "Lampekone",
		blurb: "Lyset hennes leger de andre.",
		type: "shaman",
		faction: "gruve"
	},
	kruttkaster: {
		name: "Kruttkaster",
		blurb: "Kaster krutt med kort lunte.",
		type: "fire_imp",
		faction: "gruve"
	},
	sprengbille: {
		name: "Sprengbille",
		blurb: "Raskere enn deg. Eksploderer.",
		type: "bomb_beetle",
		faction: "gruve"
	},
	malmknuser: {
		name: "Malmknuser",
		blurb: "Stein på skuldrene og null tålmodighet.",
		type: "troll",
		faction: "gruve"
	},
	storformann: {
		name: "Storformann Knusk",
		blurb: "Boss: roper på arbeiderne sine.",
		type: "snot_king",
		faction: "gruve",
		boss: true
	},
	gravgast: {
		name: "Gravgast",
		blurb: "Krumbøyd og sulten. Kommer i flokk.",
		type: "snotling",
		faction: "krypt"
	},
	beinvakt: {
		name: "Beinvakt",
		blurb: "Skjelett med tårnskjold.",
		type: "shield_guard",
		faction: "krypt"
	},
	beinskytter: {
		name: "Beinskytter",
		blurb: "Skjelett med bue.",
		type: "skeleton_archer",
		faction: "krypt"
	},
	likprest: {
		name: "Likprest",
		blurb: "Lapper sammen de døde.",
		type: "shaman",
		faction: "krypt"
	},
	askeaand: {
		name: "Askeånd",
		blurb: "Svever og kaster kald ild.",
		type: "fire_imp",
		faction: "krypt"
	},
	likkoloss: {
		name: "Likkoloss",
		blurb: "Sydd sammen av flere. Slår deg overende.",
		type: "troll",
		faction: "krypt"
	},
	askedronning: {
		name: "Askedronningen",
		blurb: "Boss: ildregn, og borte når du kommer nær.",
		type: "fire_witch",
		faction: "krypt",
		boss: true
	},
	sporling: {
		name: "Sporling",
		blurb: "Liten sopp med stor klubbe. Kommer i flokk.",
		type: "snotling",
		faction: "grotte"
	},
	skallvakt: {
		name: "Skallvakt",
		blurb: "Bærer huset sitt på ryggen og skjoldet foran.",
		type: "shield_guard",
		faction: "grotte"
	},
	dryppskytter: {
		name: "Dryppskytter",
		blurb: "Gekko med bue. Sitter høyt, sikter lavt.",
		type: "skeleton_archer",
		faction: "grotte"
	},
	sporeprest: {
		name: "Sporeprest",
		blurb: "Puster ut sporer som leger de andre.",
		type: "shaman",
		faction: "grotte"
	},
	lysmanet: {
		name: "Lysmanet",
		blurb: "Svever og kaster kaldt lys.",
		type: "fire_imp",
		faction: "grotte"
	},
	grottetroll: {
		name: "Grottetroll",
		blurb: "Sopp på skuldrene, kampestein i neven.",
		type: "troll",
		faction: "grotte"
	},
	modermorkel: {
		name: "Moder Morkel",
		blurb: "Boss: roper på barna sine. Hun har mange.",
		type: "snot_king",
		faction: "grotte",
		boss: true
	},
	barkling: {
		name: "Barkling",
		blurb: "Kvist med humør. Kommer i flokk.",
		type: "snotling",
		faction: "skog"
	},
	eikevakt: {
		name: "Eikevakt",
		blurb: "Levende eik med skjold av kjerneved.",
		type: "shield_guard",
		faction: "skog"
	},
	tornskytter: {
		name: "Tornskytter",
		blurb: "Skyter torner fra buskene.",
		type: "skeleton_archer",
		faction: "skog"
	},
	hjorteseer: {
		name: "Hjorteseer",
		blurb: "Kaller på skogen, og skogen leger.",
		type: "shaman",
		faction: "skog"
	},
	vettelys: {
		name: "Vettelys",
		blurb: "Lokker deg vill. Kaster grønn ild.",
		type: "fire_imp",
		faction: "skog"
	},
	villsvin: {
		name: "Raggalt",
		blurb: "Villsvin på to bein, med tømmerstokk.",
		type: "troll",
		faction: "skog"
	},
	rotkongen: {
		name: "Rotkongen",
		blurb: "Boss: røttene hans er overalt.",
		type: "troll_chieftain",
		faction: "skog",
		boss: true
	},
	sandrotte: {
		name: "Sandrotte",
		blurb: "Rask gravrøver med krum kniv.",
		type: "snotling",
		faction: "pyramide"
	},
	gravsoldat: {
		name: "Gravsoldat",
		blurb: "Pakket inn for lenge siden. Skjold foran.",
		type: "shield_guard",
		faction: "pyramide"
	},
	sjakalskytter: {
		name: "Sjakalskytter",
		blurb: "Bommer sjelden, og aldri på gull.",
		type: "skeleton_archer",
		faction: "pyramide"
	},
	balsamerer: {
		name: "Hoffbalsamerer",
		blurb: "Setter de andre sammen igjen.",
		type: "shaman",
		faction: "pyramide"
	},
	sandaand: {
		name: "Sandånd",
		blurb: "En virvel med ansikt. Kaster glødende sand.",
		type: "fire_imp",
		faction: "pyramide"
	},
	skarabe: {
		name: "Gullskarabé",
		blurb: "Raskere enn deg. Eksploderer i gullstøv.",
		type: "bomb_beetle",
		faction: "pyramide"
	},
	steinvokter: {
		name: "Steinvokter",
		blurb: "Hugget for å stå vakt. Lei av å stå.",
		type: "troll",
		faction: "pyramide"
	},
	solfarao: {
		name: "Farao Nesten-Evig",
		blurb: "Boss: solregn, og borte når du kommer nær.",
		type: "fire_witch",
		faction: "pyramide",
		boss: true
	},
	dypling: {
		name: "Dypling",
		blurb: "Fiskefolk med treforker. Kommer i stim.",
		type: "snotling",
		faction: "hav"
	},
	krabbevakt: {
		name: "Krabbevakt",
		blurb: "Skjell foran, klo bak. Gå rundt.",
		type: "shield_guard",
		faction: "hav"
	},
	harpunist: {
		name: "Harpunist",
		blurb: "Harpun på lang avstand.",
		type: "skeleton_archer",
		faction: "hav"
	},
	perleprest: {
		name: "Perleprest",
		blurb: "Perlene hennes leger de andre.",
		type: "shaman",
		faction: "hav"
	},
	manetaand: {
		name: "Brannmanet",
		blurb: "Svever. Brenner. Ikke klapp den.",
		type: "fire_imp",
		faction: "hav"
	},
	dyphavsbrute: {
		name: "Dyphavsbrute",
		blurb: "Har lampe foran og anker i neven.",
		type: "troll",
		faction: "hav"
	},
	tidedronning: {
		name: "Tidevannsdronning Maren",
		blurb: "Boss: kokende regn, og borte med strømmen.",
		type: "fire_witch",
		faction: "hav",
		boss: true
	},
	rimnisse: {
		name: "Rimnisse",
		blurb: "Sur nisse med istapp. Har ikke fått grøt.",
		type: "snotling",
		faction: "isen"
	},
	isvakt: {
		name: "Isvakt",
		blurb: "Skjold av is, humør av is.",
		type: "shield_guard",
		faction: "isen"
	},
	snoskytter: {
		name: "Snøskytter",
		blurb: "Frosne piler på lang avstand.",
		type: "skeleton_archer",
		faction: "isen"
	},
	runemor: {
		name: "Runemor",
		blurb: "Synger runer som leger.",
		type: "shaman",
		faction: "isen"
	},
	frostaand: {
		name: "Frostånd",
		blurb: "Svever og kaster rim.",
		type: "fire_imp",
		faction: "isen"
	},
	yeti: {
		name: "Snømann, ekte",
		blurb: "Stor, hvit og ikke laget av barn.",
		type: "troll",
		faction: "isen"
	},
	jotunkong: {
		name: "Jotunkong Hrim",
		blurb: "Boss: skjelv, storm og øksehogg.",
		type: "troll_chieftain",
		faction: "isen",
		boss: true
	},
	gloding: {
		name: "Gløding",
		blurb: "Liten, varm og ivrig. Kommer i flokk.",
		type: "snotling",
		faction: "slagg"
	},
	slaggvakt: {
		name: "Slaggvakt",
		blurb: "Støpt rustning og tårnskjold.",
		type: "shield_guard",
		faction: "slagg"
	},
	glorskytter: {
		name: "Glørskytter",
		blurb: "Piler rett fra essa.",
		type: "skeleton_archer",
		faction: "slagg"
	},
	smiprest: {
		name: "Smiprest",
		blurb: "Lapper de andre med varme naglehoder.",
		type: "shaman",
		faction: "slagg"
	},
	flammeaand: {
		name: "Flammeånd",
		blurb: "Svever og kaster det den er laget av.",
		type: "fire_imp",
		faction: "slagg"
	},
	globille: {
		name: "Globille",
		blurb: "Raskere enn deg. Eksploderer.",
		type: "bomb_beetle",
		faction: "slagg"
	},
	magmagolem: {
		name: "Magmagolem",
		blurb: "Stein utenpå, lava inni.",
		type: "troll",
		faction: "slagg"
	},
	smimester: {
		name: "Smimester Brannkjeft",
		blurb: "Boss: roper på svennene sine.",
		type: "snot_king",
		faction: "slagg",
		boss: true
	}
};
var MOB_IDS = Object.keys(MOBS);
/** Everyone in the catalogue, with the optional fields readable. */
var mobDef = (id) => MOBS[id];
// src/core/dungeon/tilesets.ts
var PIECES = {
	gang: {
		name: "Gang",
		w: 8,
		h: 16,
		ceiling: 6
	},
	forrom: {
		name: "Forrom",
		w: 16,
		h: 14,
		ceiling: 7
	},
	kammer: {
		name: "Kammer",
		w: 26,
		h: 26,
		ceiling: 9
	},
	trapp: {
		name: "Trapp",
		w: 8,
		h: 12,
		ceiling: 7,
		rise: 5,
		steps: true
	},
	bakke: {
		name: "Bakke",
		w: 12,
		h: 20,
		ceiling: 8,
		rise: 5
	},
	soylesal: {
		name: "Søylesal",
		w: 40,
		h: 46,
		ceiling: 13,
		pillars: true
	},
	storsal: {
		name: "Storsal",
		w: 46,
		h: 66,
		ceiling: 15,
		pillars: true
	},
	bossrom: {
		name: "Bossrom",
		w: 48,
		h: 48,
		ceiling: 16
	},
	skattkammer: {
		name: "Skattkammer",
		w: 16,
		h: 10,
		ceiling: 7
	}
};
Object.keys(PIECES);
/** Decoration the builder can place; each set has its own version. `solid` things block the way. */
var DECOR = {
	tre: {
		name: "Tre",
		solid: true
	},
	busk: {
		name: "Busk",
		solid: false
	},
	stein: {
		name: "Stein",
		solid: true
	},
	ruin: {
		name: "Ruin",
		solid: true
	},
	statue: {
		name: "Statue",
		solid: true
	},
	merke: {
		name: "Kjennemerke",
		solid: true
	},
	merke2: {
		name: "Kjennemerke 2",
		solid: true
	},
	fakkel: {
		name: "Bål",
		solid: true
	},
	lykt: {
		name: "Lys",
		solid: true
	},
	krystall: {
		name: "Krystall",
		solid: true
	},
	kasser: {
		name: "Kasser",
		solid: true
	},
	toenner: {
		name: "Tønner",
		solid: true
	},
	krukke: {
		name: "Krukker",
		solid: true
	},
	vaapen: {
		name: "Våpenstativ",
		solid: true
	},
	benk: {
		name: "Benk",
		solid: true
	},
	bord: {
		name: "Bord",
		solid: true
	},
	kiste: {
		name: "Grav",
		solid: true
	},
	bein: {
		name: "Knokler",
		solid: false
	},
	teppe: {
		name: "Teppe",
		solid: false
	},
	bod: {
		name: "Markedsbod",
		solid: true
	},
	esse: {
		name: "Esse og ambolt",
		solid: true
	}
};
Object.keys(DECOR);
var inRoom = (r, x, y) => x >= r.x && x < r.x + r.w && y >= r.y && y < r.y + r.h;
/** The topmost room on a tile (later rooms lie on top). */
function roomAt(d, x, y) {
	for (let i = d.rooms.length - 1; i >= 0; i--) if (inRoom(d.rooms[i], x, y)) return d.rooms[i];
	return null;
}
/** Corners of the 2 × 2 m pillars in a room: two rows along its long side, clear of the ends. */
function pillarSpots(r) {
	if (!r.pillars) return [];
	const tall = r.h >= r.w;
	const long = tall ? r.h : r.w;
	const short = tall ? r.w : r.h;
	if (short < 18 || long < 14) return [];
	const inset = Math.round(short * .24);
	const n = Math.max(1, Math.floor((long - 6) / 11));
	const out = [];
	for (let i = 0; i < n; i++) {
		const a = Math.round(long * (i + .5) / n) - 1;
		for (const s of [inset - 1, short - inset - 1]) out.push(tall ? {
			x: r.x + s,
			y: r.y + a
		} : {
			x: r.x + a,
			y: r.y + s
		});
	}
	return out;
}
/**
* Works out how high every room lies: the entrance is at 0, rooms that touch
* share a floor, and whatever lies beyond the top of a slope is lifted (or,
* coming from the top, lowered). The builder never types a height.
*/
function roomLevels(d) {
	const n = d.rooms.length;
	const own = areaGrid({ areas: d.rooms.map((r, i) => ({
		x: r.x,
		y: r.y,
		w: r.w,
		h: r.h,
		room: i
	})) }, 150, 150);
	/** touch[a] = b → which sides of a it meets b on. */
	const touch = Array.from({ length: n }, () => /* @__PURE__ */ new Map());
	const sides = [
		[
			"E",
			1,
			0
		],
		[
			"W",
			-1,
			0
		],
		[
			"S",
			0,
			1
		],
		[
			"N",
			0,
			-1
		]
	];
	for (let y = 1; y < 149; y++) for (let x = 1; x < 149; x++) {
		const a = own[y * 150 + x];
		if (a < 0) continue;
		for (const [side, dx, dy] of sides) {
			const b = own[(y + dy) * 150 + x + dx];
			if (b < 0 || b === a) continue;
			const set = touch[a].get(b) ?? /* @__PURE__ */ new Set();
			set.add(side);
			touch[a].set(b, set);
		}
	}
	const flip = {
		N: "S",
		S: "N",
		E: "W",
		W: "E"
	};
	/** Height of room r (relative to its own low floor) where it meets side s; null = no way through there. */
	const at = (r, s) => !r.rise ? 0 : s === r.up ? r.rise : s === flip[r.up ?? "N"] ? 0 : null;
	const level = d.rooms.map(() => null);
	const order = [Math.max(0, own[d.start.y * 150 + d.start.x] ?? 0), ...d.rooms.map((_, i) => i)];
	for (const seed of order) {
		if (n === 0 || level[seed] !== null) continue;
		level[seed] = 0;
		const queue = [seed];
		while (queue.length > 0) {
			const a = queue.shift();
			for (const [b, met] of touch[a]) {
				if (level[b] !== null) continue;
				for (const s of met) {
					const here = at(d.rooms[a], s);
					const there = at(d.rooms[b], flip[s]);
					if (here === null || there === null) continue;
					level[b] = level[a] + here - there;
					queue.push(b);
					break;
				}
			}
		}
	}
	return level.map((v) => v ?? 0);
}
/** The rooms as the simulation knows them. */
function areasOf(d) {
	const levels = roomLevels(d);
	return d.rooms.map((r, i) => ({
		x: r.x,
		y: r.y,
		w: r.w,
		h: r.h,
		room: i,
		ceiling: r.ceiling,
		floor: levels[i],
		kind: r.kind,
		seed: r.x * 7 + r.y * 13 + r.w,
		...r.form && r.form !== "auto" ? { form: r.form } : {},
		...r.pillars ? { pillars: true } : {},
		...r.rise ? {
			rise: r.rise,
			up: r.up ?? "N",
			steps: r.kind === "trapp"
		} : {},
		...r.open ? { open: true } : {}
	}));
}
function toCastle(input) {
	const areas = areasOf(input), { outlines } = outlinesOf(areas, NATURAL.has(input.tileset));
	const used = /* @__PURE__ */ new Set();
	const stand = (p, r, keep = true) => {
		const i = input.rooms.indexOf(roomAt(input, p.x, p.y)), o = outlines[i];
		if (!o) return p;
		const q = nearestRoom(o, p, r, (x, y) => keep && used.has(`${x},${y}`) || roomAt(input, x, y) !== input.rooms[i]) ?? p;
		if (keep) used.add(`${q.x},${q.y}`);
		return {
			...p,
			x: q.x,
			y: q.y
		};
	};
	const vault = stand(input.vault, 2), start = stand(input.start, 1.6);
	const d = {
		...input,
		vault,
		start,
		mobs: input.mobs.map((m) => MOBS[m.mob] ? stand(m, mobDef(m.mob).boss ? 3 : 1.25) : m),
		traps: input.traps.map((t) => stand(t, 1.1)),
		decor: input.decor.map((p) => p.piece === "teppe" ? p : stand(p, DECOR[p.piece].solid ? 1.35 : .8))
	};
	const pillars = d.rooms.flatMap((r) => pillarSpots(r).filter((p) => roomAt(d, p.x, p.y)?.id === r.id && roomFor(outlines[d.rooms.indexOf(r)], p.x + 1, p.y + 1, 2.4)));
	const blocked = /* @__PURE__ */ new Set();
	for (const p of pillars) for (const [dx, dy] of [
		[0, 0],
		[1, 0],
		[0, 1],
		[1, 1]
	]) blocked.add(`${p.x + dx},${p.y + dy}`);
	blocked.add(`${d.vault.x},${d.vault.y}`);
	const free = (x, y) => !!roomAt(d, x, y) && !blocked.has(`${x},${y}`);
	const roomIndex = (x, y) => d.rooms.indexOf(roomAt(d, x, y));
	const decor = d.decor.filter((p) => free(p.x, p.y));
	for (const p of decor) if (DECOR[p.piece].solid) blocked.add(`${p.x},${p.y}`);
	const groups = new Map(d.groups.map((g) => [g.id, g]));
	const placements = [];
	for (const m of d.mobs) {
		if (!free(m.x, m.y) || !(m.mob in MOBS)) continue;
		const g = m.group ? groups.get(m.group) : void 0;
		const def = mobDef(m.mob);
		placements.push({
			id: m.id,
			kind: "monster",
			type: def.type,
			tile: {
				x: m.x,
				y: m.y
			},
			room: roomIndex(m.x, m.y),
			skin: m.mob,
			aggro: m.aggro ?? g?.aggro ?? 14,
			...g?.linked ? { group: g.id } : {},
			...m.elite && !def.boss ? { elite: true } : {}
		});
	}
	for (const t of d.traps) {
		if (!free(t.x, t.y)) continue;
		placements.push({
			id: t.id,
			kind: "trap",
			type: t.type,
			tile: {
				x: t.x,
				y: t.y
			},
			room: roomIndex(t.x, t.y),
			rotation: t.rotation,
			...t.hidden && !TRAPS[t.type].blocks ? { hidden: true } : {}
		});
	}
	const layout = {
		look: d.tileset,
		areas,
		pillars,
		start: d.start,
		vault: d.vault,
		placements,
		decor: decor.map((p) => ({
			piece: p.piece,
			tile: {
				x: p.x,
				y: p.y
			},
			rotation: p.rotation
		}))
	};
	return {
		schemaVersion: 3,
		id: d.id,
		ownerId: null,
		name: d.name,
		version: 1,
		heartLevel: 10,
		validation: null,
		scale: "wow",
		monsterLevel: d.level,
		rooms: [],
		layout
	};
}
// src/core/dungeon/samples.ts
/** What belongs on the floors of each place (how many in the bag, and what). */
var FURNITURE = {
	solkloster: [
		[3, "lykt"],
		[3, "benk"],
		[2, "krukke"],
		[1, "statue"],
		[2, "merke2"],
		[1, "kasser"],
		[2, "ruin"]
	],
	gruve: [
		[3, "stein"],
		[2, "kasser"],
		[2, "toenner"],
		[2, "merke"],
		[3, "krystall"],
		[2, "lykt"]
	],
	krypt: [
		[3, "kiste"],
		[2, "stein"],
		[3, "lykt"],
		[2, "krukke"],
		[1, "ruin"],
		[1, "merke"]
	],
	grotte: [
		[2, "tre"],
		[3, "krystall"],
		[4, "lykt"],
		[3, "busk"],
		[2, "ruin"],
		[2, "stein"],
		[1, "merke2"]
	],
	skog: [
		[3, "busk"],
		[2, "stein"],
		[2, "tre"],
		[2, "merke2"],
		[2, "krukke"],
		[2, "lykt"],
		[1, "ruin"],
		[1, "merke"]
	],
	pyramide: [
		[3, "krukke"],
		[1, "ruin"],
		[1, "statue"],
		[1, "fakkel"],
		[2, "lykt"],
		[1, "kiste"],
		[1, "merke"],
		[1, "stein"]
	],
	hav: [
		[3, "busk"],
		[2, "tre"],
		[3, "lykt"],
		[1, "stein"],
		[1, "ruin"],
		[2, "krukke"],
		[1, "krystall"]
	],
	isen: [
		[3, "lykt"],
		[2, "krystall"],
		[2, "ruin"],
		[2, "stein"],
		[2, "busk"],
		[2, "tre"],
		[1, "merke"]
	],
	slagg: [
		[3, "lykt"],
		[1, "merke2"],
		[2, "krukke"],
		[3, "stein"],
		[2, "tre"],
		[1, "vaapen"]
	]
};
var Plan = class {
	rooms = [];
	groups = [];
	mobs = [];
	traps = [];
	decor = [];
	room(kind, x, y, w, h, up, rise, ceiling) {
		const p = PIECES[kind];
		this.rooms.push({
			id: `r${this.rooms.length}`,
			kind,
			x,
			y,
			w,
			h,
			ceiling: ceiling ?? p.ceiling,
			pillars: "pillars" in p,
			..."rise" in p ? {
				rise: rise ?? p.rise,
				up: up ?? "N"
			} : {}
		});
		return this;
	}
	/** A group round a middle point: [mob, dx, dy] each. */
	pack(name, x, y, aggro, members) {
		const id = `g${this.groups.length}`;
		this.groups.push({
			id,
			name,
			aggro,
			linked: true
		});
		for (const [mob, dx, dy] of members) this.mobs.push({
			id: `m${this.mobs.length}`,
			mob,
			x: x + dx,
			y: y + dy,
			group: id
		});
		return this;
	}
	one(mob, x, y, aggro, elite = false) {
		this.mobs.push({
			id: `m${this.mobs.length}`,
			mob,
			x,
			y,
			group: null,
			aggro,
			...elite ? { elite } : {}
		});
		return this;
	}
	trap(type, x, y, hidden = false, rotation = 0) {
		this.traps.push({
			id: `t${this.traps.length}`,
			type,
			x,
			y,
			rotation,
			hidden
		});
		return this;
	}
	prop(piece, x, y, rotation = 0) {
		this.decor.push({
			id: `p${this.decor.length}`,
			piece,
			x,
			y,
			rotation
		});
		return this;
	}
	/**
	* Every pack brings its small ones along: a crowd to run in circles with,
	* and something for the powers you pick up on the way to bite into.
	*/
	crowd(tileset, vault, start) {
		const small = MOB_IDS.find((k) => MOBS[k].faction === tileset && MOBS[k].type === "snotling");
		const taken = [
			...this.rooms.flatMap((r) => pillarSpots(r).map((p) => [
				p.x + .5,
				p.y + .5,
				2.4
			])),
			...this.decor.map((p) => [
				p.x,
				p.y,
				DECOR[p.piece].solid ? 2.2 : 1
			]),
			...this.traps.map((p) => [
				p.x,
				p.y,
				2.2
			]),
			...this.mobs.map((m) => [
				m.x,
				m.y,
				1.9
			]),
			[
				vault[0],
				vault[1],
				3
			],
			[
				start[0],
				start[1],
				12
			]
		];
		const edge = new Set(railingTiles(toCastle(this.sheet("x", "", tileset, start, vault)).layout, 150, 150));
		for (const r of this.rooms) for (const p of pillarSpots(r)) for (const [dx, dy] of [
			[0, 0],
			[1, 0],
			[0, 1],
			[1, 1]
		]) edge.add((p.y + dy) * 150 + p.x + dx);
		for (const p of this.decor) if (DECOR[p.piece].solid) edge.add(p.y * 150 + p.x);
		for (const m of this.mobs) {
			const at = roomAt(this, m.x, m.y);
			for (let k = 1; k < 40 && edge.has(m.y * 150 + m.x); k++) {
				const x = Math.round(m.x + Math.cos(k * 2.4) * (.5 + k * .15)), y = Math.round(m.y + Math.sin(k * 2.4) * (.5 + k * .15));
				if (roomAt(this, x, y) === at && !edge.has(y * 150 + x)) Object.assign(m, {
					x,
					y
				});
			}
		}
		for (const g of this.groups) {
			const own = this.mobs.filter((m) => m.group === g.id);
			if (own.length < 3) continue;
			const cx = own.reduce((n, m) => n + m.x, 0) / own.length, cy = own.reduce((n, m) => n + m.y, 0) / own.length;
			const home = roomAt(this, own[0].x, own[0].y);
			let left = Math.min(5, own.length);
			for (let ring = 3; ring <= 9 && left > 0; ring += 1.5) for (let k = 0; k < 10 && left > 0; k++) {
				const a = k * 2.4 + ring;
				const x = Math.round(cx + Math.cos(a) * ring), y = Math.round(cy + Math.sin(a) * ring);
				if (!home || x < home.x + 2 || y < home.y + 2 || x >= home.x + home.w - 2 || y >= home.y + home.h - 2 || roomAt(this, x, y) !== home) continue;
				if (edge.has(y * 150 + x)) continue;
				if (taken.some(([tx, ty, r]) => (tx - x) ** 2 + (ty - y) ** 2 < r * r)) continue;
				this.mobs.push({
					id: `m${this.mobs.length}`,
					mob: small,
					x,
					y,
					group: g.id
				});
				taken.push([
					x,
					y,
					1.9
				]);
				left--;
			}
		}
	}
	/** Fills the big floors: things to look at, dodge round and hide behind, never in front of a door. */
	furnish(tileset, vault, start) {
		const bag = FURNITURE[tileset].flatMap(([n, p]) => Array.from({ length: n }, () => p));
		const taken = [
			...this.rooms.flatMap((r) => pillarSpots(r).map((p) => [
				p.x + .5,
				p.y + .5,
				4.5
			])),
			...this.decor.map((p) => [
				p.x,
				p.y,
				5.5
			]),
			...this.traps.map((p) => [
				p.x,
				p.y,
				3.5
			]),
			...this.mobs.map((m) => [
				m.x,
				m.y,
				3
			]),
			[
				vault[0],
				vault[1],
				6
			],
			[
				start[0],
				start[1],
				6
			]
		];
		const doors = [];
		for (const a of this.rooms) for (const b of this.rooms) {
			if (a === b) continue;
			const x0 = Math.max(a.x, b.x), x1 = Math.min(a.x + a.w, b.x + b.w), y0 = Math.max(a.y, b.y), y1 = Math.min(a.y + a.h, b.y + b.h);
			if (x1 >= x0 && y1 >= y0) doors.push([(x0 + x1) / 2, (y0 + y1) / 2]);
		}
		let n = 0;
		for (const r of this.rooms) {
			if (r.kind === "trapp" || r.kind === "bakke" || r.kind === "gang" || r.w * r.h < 180) continue;
			let left = Math.round(r.w * r.h / (r.kind === "bossrom" ? 190 : 95));
			for (let k = 1; k < 260 && left > 0; k++) {
				const u = (k * .7549 + r.x * .131) % 1, v = (k * .5698 + r.y * .173) % 1;
				const x = r.x + 3 + Math.floor(u * (r.w - 6)), y = r.y + 3 + Math.floor(v * (r.h - 6));
				if (r.kind === "bossrom" && Math.hypot(x - r.x - r.w / 2, y - r.y - r.h / 2) < Math.min(r.w, r.h) * .3) continue;
				if (roomAt(this, x, y) !== r || doors.some(([dx, dy]) => (dx - x) ** 2 + (dy - y) ** 2 < 64)) continue;
				if (taken.some(([tx, ty, d]) => (tx - x) ** 2 + (ty - y) ** 2 < d * d)) continue;
				this.prop(bag[(n * 7 + 3) % bag.length], x, y, [
					0,
					90,
					180,
					270
				][k * 3 % 4]);
				taken.push([
					x,
					y,
					5.5
				]);
				n++;
				left--;
			}
		}
	}
	/** Two chests off the path: one an elite sits on, one for those who look round. */
	chests(vault, start) {
		const brute = this.mobs.find((m) => MOBS[m.mob].type === "troll");
		if (brute) brute.elite = true;
		const solid = [
			...this.rooms.flatMap((r) => pillarSpots(r)),
			...this.decor,
			...this.mobs,
			...this.traps,
			{
				x: vault[0],
				y: vault[1]
			}
		];
		const big = this.rooms.filter((r) => r.kind !== "trapp" && r.kind !== "bossrom" && r.kind !== "skattkammer" && r.w * r.h > 300 && !(Math.abs(start[0] - r.x - r.w / 2) < r.w / 2 && Math.abs(start[1] - r.y - r.h / 2) < r.h / 2));
		const guarded = brute && roomAt(this, brute.x, brute.y);
		const rooms = [...guarded ? [guarded] : [], ...big.filter((r) => r !== guarded).reverse()].slice(0, 2);
		for (const r of rooms) {
			let best = null, far = 0;
			for (const [x, y] of [
				[r.x + 3, r.y + 3],
				[r.x + r.w - 4, r.y + 3],
				[r.x + 3, r.y + r.h - 4],
				[r.x + r.w - 4, r.y + r.h - 4],
				[r.x + Math.round(r.w / 2), r.y + 3],
				[r.x + Math.round(r.w / 2), r.y + r.h - 4]
			]) {
				if (roomAt(this, x, y) !== r || solid.some((s) => (s.x - x) ** 2 + (s.y - y) ** 2 < 7)) continue;
				const d = Math.hypot(x - start[0], y - start[1]);
				if (d > far) [far, best] = [d, [x, y]];
			}
			if (best) this.trap("bonus_chest", best[0], best[1]);
		}
	}
	done(id, name, tileset, start, vault) {
		this.crowd(tileset, vault, start);
		this.chests(vault, start);
		this.furnish(tileset, vault, start);
		return this.sheet(id, name, tileset, start, vault);
	}
	sheet(id, name, tileset, start, vault) {
		return {
			schema: 1,
			id,
			name,
			tileset,
			level: 30,
			timeLimit: 600,
			rooms: this.rooms,
			groups: this.groups,
			mobs: this.mobs,
			traps: this.traps,
			decor: this.decor,
			start: {
				x: start[0],
				y: start[1]
			},
			vault: {
				x: vault[0],
				y: vault[1]
			}
		};
	}
};
/** Up the hill to the bell: gatehouse, court, a stair to the great hall, and the bell loft on top. */
var klokketaarnet = new Plan().room("forrom", 20, 126, 18, 16).room("gang", 25, 114, 8, 12).room("kammer", 14, 84, 32, 30, void 0, void 0, 10).room("trapp", 46, 94, 12, 10, "E", 4).room("soylesal", 58, 74, 56, 44).room("trapp", 80, 60, 14, 14, "N", 5, 9).room("bossrom", 64, 14, 46, 46).room("skattkammer", 110, 32, 18, 12).pack("Vaktlaget i gården", 30, 96, 14, [
	[
		"novise",
		-3,
		0
	],
	[
		"novise",
		3,
		0
	],
	[
		"novise",
		-1,
		-3
	],
	[
		"klostervakt",
		1,
		2
	]
]).one("lysskytter", 18, 88, 20).pack("Koret", 74, 82, 14, [
	[
		"korleder",
		0,
		-2
	],
	[
		"novise",
		-3,
		1
	],
	[
		"novise",
		3,
		1
	],
	[
		"fakkelmunk",
		2,
		-4
	]
]).pack("Søndre benkerader", 86, 110, 13, [
	[
		"novise",
		-4,
		0
	],
	[
		"novise",
		-2,
		2
	],
	[
		"novise",
		2,
		2
	],
	[
		"novise",
		4,
		0
	],
	[
		"lysskytter",
		0,
		4
	]
]).pack("Klokkeløfterne", 104, 92, 15, [
	[
		"klokkeloefter",
		0,
		0
	],
	[
		"klostervakt",
		-3,
		3
	],
	[
		"korleder",
		3,
		-3
	]
]).one("klostervakt", 87, 68, 12, false).one("abbed", 87, 32, 18).trap("spikes", 28, 119, false).trap("spikes", 29, 119, false).trap("spikes", 30, 119, false).trap("bear_trap", 62, 99, true).trap("bear_trap", 88, 77, true).trap("arrow_trap", 59, 106, false, 0).prop("statue", 22, 130).prop("statue", 35, 130).prop("fakkel", 18, 110).prop("fakkel", 42, 110).prop("benk", 72, 100).prop("benk", 72, 104).prop("benk", 98, 100).prop("benk", 98, 104).prop("fakkel", 70, 20).prop("fakkel", 104, 20).prop("fakkel", 70, 54).prop("fakkel", 104, 54).prop("statue", 114, 34).prop("statue", 114, 41).done("klokketaarnet", "Klokketårnet", "solkloster", [28, 134], [124, 38]);
/** Down one hill and up another, round a lake of crystal. */
var kruttgangen = new Plan().room("forrom", 12, 12, 20, 18).room("bakke", 32, 15, 24, 12, "W", 5, 8).room("kammer", 56, 8, 34, 32, void 0, void 0, 11).room("gang", 68, 40, 9, 16, void 0, void 0, 7).room("storsal", 48, 56, 50, 44, void 0, void 0, 14).room("bakke", 32, 70, 16, 13, "W", 4, 9).room("kammer", 8, 62, 24, 30, void 0, void 0, 10).room("trapp", 14, 92, 10, 12, "S", 5, 9).room("bossrom", 8, 104, 44, 40, void 0, void 0, 15).room("skattkammer", 52, 118, 16, 12).pack("Vognlaget", 72, 22, 14, [
	[
		"hakkefant",
		-3,
		0
	],
	[
		"hakkefant",
		3,
		1
	],
	[
		"hakkefant",
		0,
		-3
	],
	[
		"hakkefant",
		1,
		3
	],
	[
		"gruvevakt",
		-1,
		1
	]
]).one("sprengbille", 84, 34, 12).pack("Kruttlaget", 60, 66, 14, [
	[
		"kruttkaster",
		-2,
		-2
	],
	[
		"boltskytter",
		2,
		-3
	],
	[
		"hakkefant",
		0,
		1
	],
	[
		"hakkefant",
		3,
		2
	]
]).pack("Knuserne", 86, 88, 15, [
	[
		"malmknuser",
		0,
		0
	],
	[
		"lampekone",
		3,
		3
	],
	[
		"hakkefant",
		-3,
		1
	],
	[
		"hakkefant",
		-2,
		-3
	]
]).one("sprengbille", 72, 80, 11).pack("Nattskiftet", 18, 78, 14, [
	[
		"gruvevakt",
		0,
		0
	],
	[
		"hakkefant",
		-3,
		2
	],
	[
		"hakkefant",
		3,
		2
	],
	[
		"boltskytter",
		0,
		-6
	]
]).one("storformann", 30, 124, 18).trap("powder_barrel", 60, 12).trap("powder_barrel", 72, 68).trap("bear_trap", 72, 48, true).trap("bear_trap", 40, 76, true).trap("trapdoor", 73, 52, true).trap("hamster_wheel", 18, 98, false).prop("krystall", 86, 12).prop("krystall", 52, 94).prop("krystall", 94, 60).prop("kasser", 14, 14).prop("toenner", 28, 15).prop("toenner", 60, 36).prop("kasser", 10, 88).prop("fakkel", 12, 108).prop("fakkel", 48, 108).prop("fakkel", 12, 140).prop("fakkel", 48, 140).prop("krystall", 65, 121).done("kruttgangen", "Kruttgangen", "gruve", [18, 20], [64, 124]);
/** Three floors down to where the ash is warm. */
var askedypet = new Plan().room("forrom", 66, 126, 18, 16).room("trapp", 70, 114, 10, 12, "S", 5, 8).room("kammer", 60, 88, 30, 26, void 0, void 0, 10).room("gang", 90, 97, 14, 8).room("kammer", 104, 88, 26, 28, void 0, void 0, 10).room("trapp", 111, 74, 11, 14, "S", 5, 9).room("soylesal", 88, 30, 44, 44, void 0, void 0, 13).room("trapp", 74, 46, 14, 11, "E", 4, 9).room("bossrom", 28, 28, 46, 46).room("skattkammer", 12, 45, 16, 12).pack("De første gravene", 74, 98, 13, [
	[
		"gravgast",
		-3,
		0
	],
	[
		"gravgast",
		3,
		0
	],
	[
		"gravgast",
		0,
		-3
	],
	[
		"beinvakt",
		0,
		2
	]
]).pack("Likvaken", 118, 104, 14, [
	[
		"likprest",
		0,
		3
	],
	[
		"gravgast",
		-3,
		0
	],
	[
		"gravgast",
		3,
		0
	],
	[
		"beinskytter",
		-2,
		6
	]
]).one("askeaand", 126, 94, 18).pack("Askekoret", 100, 60, 14, [
	[
		"askeaand",
		0,
		0
	],
	[
		"gravgast",
		-3,
		2
	],
	[
		"gravgast",
		2,
		3
	],
	[
		"likprest",
		3,
		-2
	]
]).pack("Kolossens vakt", 118, 42, 14, [
	[
		"likkoloss",
		0,
		0
	],
	[
		"beinvakt",
		-3,
		3
	],
	[
		"beinskytter",
		4,
		-4
	]
]).one("beinskytter", 92, 36, 20).one("askedronning", 46, 50, 18).trap("trapdoor", 96, 100, true).trap("spikes", 74, 110).trap("spikes", 75, 110).trap("flamethrower", 90, 58, false, 0).trap("bear_trap", 116, 86, true).trap("bear_trap", 92, 50, true).prop("kiste", 64, 94).prop("kiste", 64, 100).prop("kiste", 86, 94, 180).prop("kiste", 108, 110).prop("kiste", 126, 110).prop("bein", 82, 108).prop("bein", 100, 40).prop("statue", 69, 130).prop("statue", 80, 130).prop("fakkel", 34, 34).prop("fakkel", 68, 34).prop("fakkel", 34, 68).prop("fakkel", 68, 68).prop("statue", 20, 47).prop("statue", 20, 54).done("askedypet", "Askedypet", "krypt", [74, 138], [15, 51]);
/** Deeper for every hall, then out on a shelf above the black water. */
var lysgrotta = new Plan().room("forrom", 14, 14, 20, 18).room("bakke", 34, 17, 22, 12, "W", 4, 8).room("kammer", 56, 8, 36, 34, void 0, void 0, 11).room("gang", 69, 42, 10, 14, void 0, void 0, 7).room("storsal", 52, 56, 48, 40, void 0, void 0, 13).room("bakke", 36, 70, 16, 12, "E", 3, 8).room("kammer", 10, 60, 26, 32, void 0, void 0, 10).room("bakke", 17, 92, 12, 14, "N", 4, 9).room("bossrom", 10, 106, 44, 38, void 0, void 0, 15).room("skattkammer", 54, 118, 16, 12).pack("Sporflokken", 74, 24, 14, [
	[
		"sporling",
		-3,
		0
	],
	[
		"sporling",
		3,
		1
	],
	[
		"sporling",
		0,
		-3
	],
	[
		"sporling",
		1,
		3
	],
	[
		"skallvakt",
		-1,
		1
	]
]).one("dryppskytter", 88, 12, 20).pack("Ved tjernet", 62, 66, 14, [
	[
		"sporeprest",
		0,
		-3
	],
	[
		"sporling",
		-3,
		0
	],
	[
		"sporling",
		3,
		0
	],
	[
		"lysmanet",
		1,
		-5
	]
]).pack("Trollet og vennene hans", 88, 84, 15, [
	[
		"grottetroll",
		0,
		0
	],
	[
		"sporling",
		-4,
		1
	],
	[
		"sporling",
		3,
		3
	],
	[
		"dryppskytter",
		4,
		-4
	]
]).pack("Skallmuren", 22, 74, 13, [
	[
		"skallvakt",
		-2,
		0
	],
	[
		"skallvakt",
		2,
		0
	],
	[
		"lysmanet",
		0,
		-5
	],
	[
		"sporling",
		0,
		3
	]
]).one("modermorkel", 32, 126, 18).trap("slime", 74, 48).trap("bear_trap", 72, 52, true).trap("bear_trap", 44, 76, true).trap("trapdoor", 23, 88, true).trap("arrow_trap", 38, 71, false, 90).prop("tre", 60, 12).prop("tre", 88, 38).prop("merke", 56, 92).prop("krystall", 95, 60).prop("krystall", 12, 62).prop("lykt", 32, 88).prop("statue", 14, 110).prop("statue", 50, 110).prop("merke", 14, 140).prop("krystall", 50, 140).prop("bein", 40, 122).done("lysgrotta", "Lysgrotta", "grotte", [20, 22], [66, 124]);
/** In the order a hero would meet them. */
var SAMPLES = [
	new Plan().room("forrom", 64, 126, 22, 18).room("bakke", 69, 108, 13, 18, "N", 3).room("kammer", 56, 74, 38, 34).room("gang", 94, 86, 14, 10).room("kammer", 108, 76, 30, 34).room("bakke", 117, 58, 13, 18, "N", 4).room("storsal", 92, 18, 46, 40).room("gang", 76, 32, 16, 11).room("trapp", 64, 33, 12, 10, "W", 4).room("bossrom", 18, 14, 46, 46).room("skattkammer", 32, 60, 14, 14).pack("Kvistene", 74, 92, 14, [
		[
			"barkling",
			-3,
			0
		],
		[
			"barkling",
			3,
			0
		],
		[
			"barkling",
			0,
			-3
		],
		[
			"barkling",
			2,
			3
		],
		[
			"eikevakt",
			0,
			1
		]
	]).one("tornskytter", 60, 78, 20).pack("Lysningen", 124, 92, 14, [
		[
			"hjorteseer",
			0,
			-3
		],
		[
			"barkling",
			-3,
			1
		],
		[
			"barkling",
			3,
			1
		],
		[
			"vettelys",
			3,
			-5
		]
	]).pack("Galtene", 104, 30, 15, [
		[
			"villsvin",
			0,
			0
		],
		[
			"barkling",
			-3,
			3
		],
		[
			"barkling",
			3,
			3
		]
	]).pack("Gamleskogen", 126, 46, 14, [
		[
			"eikevakt",
			-2,
			0
		],
		[
			"tornskytter",
			3,
			2
		],
		[
			"vettelys",
			0,
			4
		],
		[
			"barkling",
			-3,
			-3
		]
	]).one("eikevakt", 82, 37, 12).one("rotkongen", 40, 36, 19).trap("bear_trap", 75, 112, true).trap("bear_trap", 100, 90, true).trap("bear_trap", 122, 64, true).trap("arrow_trap", 93, 24, false, 90).trap("hamster_wheel", 74, 38).prop("merke", 66, 130).prop("lykt", 82, 130).prop("tre", 62, 100).prop("tre", 88, 80).prop("merke2", 64, 86).prop("statue", 122, 80).prop("stein", 112, 104).prop("tre", 132, 106).prop("ruin", 98, 52).prop("merke2", 130, 24).prop("merke", 24, 20).prop("merke", 58, 20).prop("merke", 24, 54).prop("lykt", 56, 54).prop("busk", 70, 80).prop("busk", 116, 88).done("taakeskogen", "Tåkeskogen", "skog", [75, 136], [39, 70]),
	klokketaarnet,
	kruttgangen,
	lysgrotta,
	new Plan().room("forrom", 64, 126, 22, 16).room("bakke", 69, 108, 12, 18, "S", 4, 8).room("kammer", 58, 78, 34, 30, void 0, void 0, 10).room("trapp", 46, 88, 12, 10, "W", 4, 8).room("kammer", 16, 78, 30, 32, void 0, void 0, 10).room("gang", 26, 62, 9, 16, void 0, void 0, 7).room("soylesal", 14, 18, 48, 44, void 0, void 0, 13).room("trapp", 62, 34, 14, 12, "E", 5, 9).room("bossrom", 76, 16, 48, 46).room("skattkammer", 124, 32, 16, 14).pack("Gravrøverne", 75, 94, 14, [
		[
			"sandrotte",
			-3,
			0
		],
		[
			"sandrotte",
			3,
			0
		],
		[
			"sandrotte",
			0,
			-3
		],
		[
			"sandrotte",
			2,
			3
		]
	]).one("skarabe", 88, 82, 12).pack("Æresvakten", 30, 94, 14, [
		[
			"gravsoldat",
			-2,
			0
		],
		[
			"gravsoldat",
			2,
			0
		],
		[
			"balsamerer",
			0,
			5
		],
		[
			"sandrotte",
			-4,
			3
		]
	]).pack("Hoffet", 28, 36, 14, [
		[
			"balsamerer",
			0,
			0
		],
		[
			"sjakalskytter",
			-4,
			-3
		],
		[
			"gravsoldat",
			2,
			3
		],
		[
			"sandrotte",
			-3,
			3
		]
	]).pack("Vokterne", 50, 48, 15, [
		[
			"steinvokter",
			0,
			0
		],
		[
			"sandaand",
			3,
			4
		],
		[
			"sandrotte",
			-3,
			2
		]
	]).one("skarabe", 42, 24, 11).one("solfarao", 100, 39, 19).trap("spikes", 73, 112).trap("spikes", 74, 112).trap("spikes", 75, 112).trap("trapdoor", 30, 68, true).trap("arrow_trap", 33, 64, false, 270).trap("flamethrower", 16, 40, false, 90).trap("bear_trap", 54, 40, true).prop("statue", 66, 130).prop("statue", 83, 130).prop("merke", 62, 82).prop("krukke", 88, 104).prop("merke2", 20, 82).prop("merke2", 20, 104).prop("fakkel", 42, 82).prop("fakkel", 18, 22).prop("fakkel", 57, 22).prop("statue", 82, 20).prop("statue", 118, 20).prop("fakkel", 82, 56).prop("fakkel", 118, 56).prop("merke", 120, 39).prop("krukke", 132, 33).done("solkammeret", "Solkammeret", "pyramide", [75, 135], [135, 39]),
	new Plan().room("forrom", 14, 62, 18, 22).room("bakke", 32, 67, 20, 12, "W", 5, 8).room("kammer", 52, 56, 34, 34, void 0, void 0, 12).room("gang", 64, 42, 9, 14).room("kammer", 54, 14, 30, 28, void 0, void 0, 11).room("trapp", 84, 22, 12, 10, "E", 4, 9).room("soylesal", 96, 12, 44, 48, void 0, void 0, 13).room("trapp", 112, 60, 14, 14, "N", 5, 10).room("bossrom", 94, 74, 48, 46).room("skattkammer", 110, 120, 16, 14).pack("Stimen", 70, 74, 14, [
		[
			"dypling",
			-3,
			0
		],
		[
			"dypling",
			3,
			0
		],
		[
			"dypling",
			0,
			-3
		],
		[
			"dypling",
			0,
			3
		],
		[
			"krabbevakt",
			-5,
			0
		]
	]).one("harpunist", 82, 60, 20).pack("Perlekammeret", 68, 26, 14, [
		[
			"perleprest",
			0,
			-3
		],
		[
			"krabbevakt",
			-2,
			1
		],
		[
			"dypling",
			3,
			1
		],
		[
			"manetaand",
			5,
			-5
		]
	]).pack("Ankerlaget", 124, 26, 15, [
		[
			"dyphavsbrute",
			0,
			0
		],
		[
			"dypling",
			-3,
			3
		],
		[
			"harpunist",
			4,
			-5
		]
	]).pack("Taffelet", 108, 46, 14, [
		[
			"krabbevakt",
			0,
			0
		],
		[
			"dypling",
			-3,
			2
		],
		[
			"dypling",
			3,
			2
		],
		[
			"perleprest",
			0,
			5
		]
	]).one("manetaand", 132, 50, 16).one("tidedronning", 118, 98, 19).trap("bear_trap", 44, 73, true).trap("trapdoor", 68, 50, true).trap("arrow_trap", 98, 40, false, 90).trap("slime", 118, 66).trap("bear_trap", 116, 40, true).prop("fakkel", 18, 66).prop("fakkel", 18, 80).prop("statue", 56, 60).prop("statue", 56, 86).prop("tre", 82, 86).prop("merke", 58, 18).prop("merke2", 78, 38).prop("tre", 100, 16).prop("tre", 136, 56).prop("fakkel", 100, 80).prop("fakkel", 136, 80).prop("fakkel", 100, 114).prop("fakkel", 136, 114).prop("merke", 104, 98).prop("busk", 60, 70).prop("busk", 130, 98).done("druknedepalass", "Det druknede palasset", "hav", [20, 73], [118, 129]),
	askedypet,
	new Plan().room("forrom", 14, 120, 24, 20).room("bakke", 19, 100, 14, 20, "N", 5).room("kammer", 12, 64, 34, 36).room("trapp", 46, 76, 14, 12, "E", 5).room("soylesal", 60, 62, 46, 42).room("gang", 76, 48, 12, 14).room("kammer", 66, 18, 32, 30).room("trapp", 98, 26, 14, 14, "E", 5).room("bossrom", 112, 12, 34, 46).room("skattkammer", 121, 58, 16, 14).pack("Nissene", 28, 86, 14, [
		[
			"rimnisse",
			-3,
			0
		],
		[
			"rimnisse",
			3,
			0
		],
		[
			"rimnisse",
			0,
			-3
		],
		[
			"rimnisse",
			1,
			3
		],
		[
			"isvakt",
			0,
			0
		]
	]).one("snoskytter", 40, 68, 20).pack("Runeringen", 74, 76, 14, [
		[
			"runemor",
			0,
			0
		],
		[
			"rimnisse",
			-3,
			2
		],
		[
			"rimnisse",
			3,
			2
		],
		[
			"frostaand",
			0,
			-5
		]
	]).pack("Snømannen", 96, 92, 15, [
		[
			"yeti",
			0,
			0
		],
		[
			"snoskytter",
			4,
			-5
		],
		[
			"rimnisse",
			-4,
			1
		]
	]).pack("Murvakten", 82, 34, 14, [
		[
			"isvakt",
			-2,
			0
		],
		[
			"isvakt",
			2,
			0
		],
		[
			"runemor",
			0,
			-5
		],
		[
			"frostaand",
			5,
			-4
		]
	]).one("jotunkong", 129, 32, 19).trap("bear_trap", 26, 106, true).trap("spikes", 81, 54).trap("spikes", 82, 54).trap("spikes", 83, 54).trap("trapdoor", 70, 90, true).trap("arrow_trap", 61, 66, false, 90).trap("bear_trap", 94, 30, true).prop("merke", 17, 124).prop("lykt", 34, 124).prop("tre", 16, 96).prop("tre", 42, 96).prop("merke", 16, 68).prop("krystall", 102, 66).prop("statue", 82, 98).prop("merke2", 70, 22).prop("statue", 82, 21).prop("fakkel", 116, 16).prop("fakkel", 142, 16).prop("fakkel", 116, 53).prop("fakkel", 142, 53).prop("kiste", 125, 68).done("frostborgen", "Frostborgen", "isen", [25, 132], [129, 67]),
	new Plan().room("forrom", 116, 14, 22, 18).room("bakke", 96, 17, 20, 12, "E", 5, 8).room("kammer", 62, 10, 34, 34, void 0, void 0, 12).room("gang", 74, 44, 10, 14, void 0, void 0, 7).room("storsal", 54, 58, 50, 46, void 0, void 0, 14).room("trapp", 104, 74, 14, 12, "E", 4, 9).room("kammer", 118, 64, 24, 34, void 0, void 0, 11).room("trapp", 40, 74, 14, 14, "W", 5, 10).room("bossrom", 8, 58, 32, 48, void 0, void 0, 15).room("skattkammer", 16, 106, 16, 14).pack("Svennene", 80, 26, 14, [
		[
			"gloding",
			-3,
			0
		],
		[
			"gloding",
			3,
			0
		],
		[
			"gloding",
			0,
			-3
		],
		[
			"gloding",
			1,
			3
		],
		[
			"slaggvakt",
			-1,
			0
		]
	]).one("globille", 92, 38, 12).pack("Esselaget", 66, 70, 14, [
		[
			"smiprest",
			0,
			-2
		],
		[
			"gloding",
			-3,
			1
		],
		[
			"gloding",
			3,
			1
		],
		[
			"flammeaand",
			2,
			-5
		]
	]).pack("Golemen", 90, 92, 15, [
		[
			"magmagolem",
			0,
			0
		],
		[
			"glorskytter",
			5,
			2
		],
		[
			"gloding",
			-3,
			2
		]
	]).pack("Støperiet", 130, 82, 14, [
		[
			"slaggvakt",
			-2,
			0
		],
		[
			"slaggvakt",
			2,
			0
		],
		[
			"smiprest",
			0,
			6
		],
		[
			"flammeaand",
			4,
			-6
		]
	]).one("globille", 60, 96, 11).one("smimester", 24, 82, 19).trap("flamethrower", 76, 44, false, 0).trap("bear_trap", 78, 52, true).trap("powder_barrel", 72, 80).trap("powder_barrel", 98, 62).trap("spikes", 110, 78).trap("spikes", 110, 79).trap("spikes", 110, 80).trap("hamster_wheel", 48, 78).prop("lykt", 120, 18).prop("merke2", 134, 28).prop("merke", 78, 13).prop("merke2", 66, 38).prop("merke", 79, 100).prop("lykt", 58, 62).prop("lykt", 100, 100).prop("merke", 138, 81, 270).prop("krukke", 122, 94).prop("fakkel", 12, 62).prop("fakkel", 36, 62).prop("fakkel", 12, 102).prop("fakkel", 36, 102).prop("merke2", 24, 62).done("slaggsmia", "Slaggsmia", "slagg", [130, 23], [23, 115])
];
// src/core/dungeons.ts
var DIFFICULTIES = [
	"normal",
	"elite",
	"heroic",
	"mythic"
];
var DIFFICULTY = {
	normal: {
		name: "Normal",
		levelBonus: 0,
		hp: 1,
		damage: 1,
		eliteShare: 0,
		luck: 1,
		itemLevelBonus: 0,
		extraDrops: 0,
		minRarity: "common",
		gold: 1,
		xp: 1,
		color: "#d8d0c0"
	},
	elite: {
		name: "Elite",
		levelBonus: 1,
		hp: 1.3,
		damage: 1.15,
		eliteShare: .2,
		luck: 1.6,
		itemLevelBonus: 1,
		extraDrops: 1,
		minRarity: "uncommon",
		gold: 1.6,
		xp: 1.35,
		color: "#6fd36b"
	},
	heroic: {
		name: "Heroisk",
		levelBonus: 3,
		hp: 1.6,
		damage: 1.35,
		eliteShare: .35,
		luck: 2.4,
		itemLevelBonus: 3,
		extraDrops: 1,
		minRarity: "rare",
		gold: 2.4,
		xp: 1.8,
		color: "#5aa8ff"
	},
	mythic: {
		name: "Mytisk",
		levelBonus: 5,
		hp: 2.1,
		damage: 1.6,
		eliteShare: .5,
		luck: 3.5,
		itemLevelBonus: 5,
		extraDrops: 2,
		minRarity: "epic",
		gold: 3.5,
		xp: 2.5,
		color: "#c77dff"
	}
};
/** The week's two affixes (the same for everyone, from the ISO week). */
function weeklyAffixes(weekKey) {
	const rng = createRng(hashString(`affix:${weekKey}`));
	const big = rng.next() < .5 ? "fortified" : "tyrannical";
	const small = [
		"raging",
		"bolstering",
		"volcanic"
	];
	return [big, small[Math.floor(rng.next() * small.length)]];
}
/** "2026-W49": the ISO week of a date. */
function weekKey$1(now = /* @__PURE__ */ new Date()) {
	const d = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate()));
	const day = d.getUTCDay() || 7;
	d.setUTCDate(d.getUTCDate() + 4 - day);
	const year = d.getUTCFullYear();
	const week = Math.ceil(((d.getTime() - Date.UTC(year, 0, 1)) / 864e5 + 1) / 7);
	return `${year}-W${String(week).padStart(2, "0")}`;
}
var place = (id, size, minLevel, blurb) => {
	const plan = SAMPLES.find((s) => s.id === id);
	return {
		id,
		name: plan.name,
		blurb,
		size,
		minLevel,
		plan
	};
};
/** The nine, from the friendliest to the hottest. */
var DUNGEONS = [
	place("taakeskogen", 3, 1, "Trærne flytter på seg når du ikke ser. De minste har klubber. Bra første tur."),
	place("klokketaarnet", 4, 1, "Munkene ringer inn til kamp. Følg trappene opp til klokka."),
	place("kruttgangen", 4, 1, "Lunter, krutt og korte pauser. Billene er raskere enn deg."),
	place("lysgrotta", 5, 1, "Alt som lyser her nede, er i live. Noe av det er sint."),
	place("solkammeret", 6, 1, "Faraoen skulle hvile evig. Det var før du kom."),
	place("druknedepalass", 7, 1, "Hoffet danser fortsatt, bare våtere. Pust med magen."),
	place("askedypet", 8, 1, "Asken legger seg aldri helt til ro. Det gjør ikke de døde heller."),
	place("frostborgen", 9, 1, "Jotunkongen samler på helter. Han har dem på rekke, i is."),
	place("slaggsmia", 10, 1, "Smimesteren har ventet på noe å banke på. Ta med vann.")
];
var dungeonById = (id) => DUNGEONS.find((d) => d.id === id);
/** Record and server key: "dng:<id>:<difficulty>". */
var dungeonKey = (id, d) => `dng:${id}:${d}`;
function parseDungeonKey(key) {
	const [tag, id, diff] = key.split(":");
	const dungeon = tag === "dng" && id ? dungeonById(id) : void 0;
	if (!dungeon || !DIFFICULTIES.includes(diff)) return null;
	return {
		dungeon,
		difficulty: diff
	};
}
/** The difficulty you must clear first (null for Normal). */
var previousDifficulty = (d) => d === "normal" ? null : DIFFICULTIES[DIFFICULTIES.indexOf(d) - 1];
/** Monster level for a hero of this level. */
function dungeonMonsterLevel(dungeon, d, heroLevel) {
	return Math.max(1, Math.min(100, Math.max(dungeon.minLevel, heroLevel) + DIFFICULTY[d].levelBonus));
}
var castleCache = /* @__PURE__ */ new Map();
/** The dungeon at a difficulty: the same halls, with more elites the harder it gets. */
function dungeonCastle(dungeon, d) {
	const key = `${dungeon.id}:${d}`;
	const cached = castleCache.get(key);
	if (cached) return structuredClone(cached);
	const castle = toCastle(dungeon.plan);
	castle.id = `dungeon-${dungeon.id}`;
	delete castle.monsterLevel;
	const share = DIFFICULTY[d].eliteShare / 3;
	const rng = createRng(hashString(`${dungeon.id}:elites`));
	for (const p of castle.layout.placements) {
		if (p.kind !== "monster" || p.elite || MONSTERS[p.type].boss) continue;
		if (rng.next() < share) p.elite = true;
	}
	castleCache.set(key, castle);
	return structuredClone(castle);
}
/** Gold for a dungeon run: the AI vault scale times the difficulty. */
function dungeonGold(dungeon, d, stars, roomGold, firstClear) {
	const vault = 60 + dungeon.size * 40;
	const starShare = [
		0,
		.4,
		.7,
		1
	][stars] ?? 0;
	return Math.round((roomGold + vault * starShare * (firstClear ? 2 : 1)) * DIFFICULTY[d].gold);
}
// src/core/hero/items.ts
var EQUIP_SLOTS = [
	"weapon",
	"offhand",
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
	return slot === "ring1" || slot === "ring2" ? "ring" : slot === "trinket1" || slot === "trinket2" ? "trinket" : slot === "offhand" ? "shield" : slot;
}
var RARITIES = [
	"common",
	"uncommon",
	"rare",
	"epic",
	"legendary"
];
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
	spellPower: 100,
	health: 150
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
		teaches: ["kraft_well"]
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
		teaches: ["potion_master", "kraft_well"]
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
		teaches: ["light_feet", "quick_hands"]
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
		teaches: ["light_feet"]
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
		teaches: ["eager_student", "gold_nose"]
	},
	{
		id: "idol",
		slot: "trinket",
		name: "Avgudsfigur",
		stats: {
			spellPower: 2,
			int: 1
		},
		teaches: ["kraft_well", "sharp_edges"]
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
/** Everything the smithy knows how to make besides weapons and shields. */
var ARMOUR_BASES = BASES;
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
/** Starter weapons: the class comes with the weapon. */
/** Each class's starter weapon (tier 1 of its forge tree). */
var STARTER_BASES = {
	warrior: "w_sword",
	paladin: "w_hammer",
	deathknight: "w_runeblade",
	shaman: "w_axe",
	hunter: "w_bow",
	rogue: "w_daggers",
	druid: "w_nature",
	priest: "w_sceptre",
	mage: "w_staff",
	warlock: "w_grimoire"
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
function rollItem(rng, level, rarity, baseId, made) {
	const base = baseId ? BASE_BY_ID[baseId] : pick(rng, BASES);
	const budget = statBudget(level, rarity) * (made ? made.fill : .85 + rng.next() * .15);
	const keys = Object.keys(base.stats);
	const weights = keys.map((k) => (base.stats[k] ?? 0) * (made?.focus === k ? 4 : 1));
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
			teaches: ["thick_skin"]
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
			teaches: ["potion_master"]
		},
		{
			base: "signet",
			name: "Den Klissete Seglringen",
			teaches: ["gold_nose"]
		},
		{
			base: "slippers",
			name: "Kongelige Slimtøfler",
			teaches: ["light_feet"]
		}
	],
	fire_witch: [
		{
			base: "hat",
			name: "Ildheksas Spisse Hatt",
			teaches: ["kraft_well"]
		},
		{
			base: "idol",
			name: "Askedukken",
			teaches: ["sharp_edges"]
		},
		{
			base: "cuffs",
			name: "Glødende Mansjetter",
			teaches: ["quick_hands"]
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
	if (budgetUsed(item.mods) > statBudget(item.level, item.rarity) * (item.tags?.includes("forged") ? 1.16 : 1.05) + .5) return `${item.name} er for sterk.`;
	return null;
}
function newUid(rng) {
	const r = rng ?? createRng((Date.now() ^ Math.random() * 1e9) >>> 0);
	return `i${Math.floor(r.next() * 2 ** 31).toString(36)}${Math.floor(r.next() * 2 ** 31).toString(36)}`;
}
// src/core/hero/forgeTrees.ts
/** Gold to forge, by tier. */
var TIER_GOLD = {
	1: 60,
	2: 350,
	3: 1500,
	4: 5e3,
	5: 15e3
};
function forgeTree(kind, classId, rows) {
	return rows.map(([id, name, tier, col, from, materials, teaches, stats, description, plan], i) => ({
		id,
		kind,
		...classId ? { classId } : {},
		name,
		tier,
		col,
		from,
		materials,
		gold: i === 0 && kind === "weapon" ? 0 : TIER_GOLD[tier],
		plan: plan ?? tier >= 3,
		teaches,
		stats,
		description
	}));
}
var c = (a, b = "scrap", k = 3) => ({
	[a]: k,
	[b]: 2
});
var u = (common, uncommon) => ({
	[common]: 4,
	[uncommon]: 3
});
var r = (uncommon, extra = {}) => ({
	[uncommon]: 4,
	crystal: 1,
	...extra
});
var e = (epic) => ({
	crystal: 3,
	[epic]: 1
});
var l = (a, b) => ({
	[a]: 2,
	[b]: 1,
	kings_gold: 1
});
var FORGE_TREES = {
	sword: forgeTree("weapon", "warrior", [
		[
			"w_sword",
			"Treningssverd",
			1,
			1,
			[],
			{},
			["sharp_edges"],
			{
				str: 3,
				sta: 1
			},
			"Litt sløvt, men sverd er sverd."
		],
		[
			"sw_short",
			"Kortsverd",
			1,
			2,
			[],
			c("bone"),
			["quick_hands"],
			{
				str: 2,
				attackSpeed: 2
			},
			"Kort og kjapt. Passer i en trang korridor."
		],
		[
			"sw_broad",
			"Bredsverd",
			1,
			3,
			[],
			c("scrap", "snot"),
			["brute"],
			{
				str: 3,
				damage: 1
			},
			"Bredt nok til å servere kake på."
		],
		[
			"k_iron",
			"Jernsverd",
			2,
			1,
			["w_sword"],
			u("scrap", "hair"),
			["sharp_edges"],
			{
				str: 3,
				sta: 2,
				crit: 1
			},
			"Ærlig jern. Biter godt."
		],
		[
			"sw_sabre",
			"Sabel",
			2,
			2,
			["sw_short"],
			u("bone", "hair"),
			["quick_hands"],
			{
				str: 2,
				attackSpeed: 2,
				crit: 1
			},
			"Krum og elegant. Svinger seg nesten selv."
		],
		[
			"sw_claymore",
			"Tohåndssverd",
			2,
			3,
			["sw_broad"],
			u("scrap", "hair"),
			["brute"],
			{
				str: 4,
				damage: 2
			},
			"Så tungt at du må gå på treningsstudio for å løfte det."
		],
		[
			"k_flame",
			"Flammeegg",
			3,
			1,
			["k_iron", "sw_claymore"],
			r("ember"),
			["sharp_edges", "lifesteal"],
			{
				str: 3,
				damage: 2,
				crit: 1
			},
			"Eggen gløder. Grillmat på kjøpet."
		],
		[
			"k_swift",
			"Snartsverd",
			3,
			2,
			["sw_sabre", "k_iron"],
			r("hair"),
			["quick_hands", "light_feet"],
			{
				str: 2,
				attackSpeed: 3,
				speed: 1
			},
			"Lett som en fjær, rask som en vits.",
			false
		],
		[
			"k_guard",
			"Vokterens sverd",
			3,
			3,
			["sw_claymore"],
			r("hair", { scrap: 4 }),
			["thick_skin"],
			{
				str: 3,
				sta: 3,
				armor: 1
			},
			"Laget for den som står igjen sist."
		],
		[
			"k_dragon",
			"Dragetann",
			4,
			1,
			["k_flame", "k_swift"],
			e("crown_shard"),
			["sharp_edges", "lifesteal"],
			{
				str: 4,
				damage: 2,
				crit: 2
			},
			"Laget av en ekte dragetann. Dragen vil ha den tilbake."
		],
		[
			"k_bulwark",
			"Bastionen",
			4,
			3,
			["k_guard", "k_flame"],
			e("crown_shard"),
			["thick_skin", "brute"],
			{
				str: 4,
				sta: 3,
				armor: 2
			},
			"Halvt sverd, halvt festningsmur."
		],
		[
			"k_kings",
			"Kongens Glemte Sverd",
			5,
			2,
			["k_dragon", "k_bulwark"],
			l("crown_shard", "ash_heart"),
			["sharp_edges", "brute"],
			{
				str: 5,
				damage: 3,
				crit: 2,
				sta: 2
			},
			"Kongen la det fra seg i 1347 og har lett siden."
		]
	]),
	hammer: forgeTree("weapon", "paladin", [
		[
			"w_hammer",
			"Treningshammer",
			1,
			1,
			[],
			{},
			["thick_skin"],
			{
				str: 3,
				sta: 1
			},
			"Laget for å slå inn spiker. Og troll."
		],
		[
			"ha_mace",
			"Morgenstjerne",
			1,
			2,
			[],
			c("scrap", "bone"),
			["sharp_edges"],
			{
				str: 2,
				crit: 2
			},
			"Pigger på alle kanter. God morgen!"
		],
		[
			"ha_maul",
			"Slegge",
			1,
			3,
			[],
			c("scrap", "snot"),
			["brute"],
			{
				str: 3,
				damage: 1
			},
			"Stor, tung og overbevisende."
		],
		[
			"ha_war",
			"Stridshammer",
			2,
			1,
			["w_hammer"],
			u("scrap", "hair"),
			["thick_skin"],
			{
				str: 3,
				sta: 2,
				spellPower: 1
			},
			"En hammer med meninger."
		],
		[
			"ha_flanged",
			"Flensklubbe",
			2,
			2,
			["ha_mace"],
			u("bone", "hair"),
			["sharp_edges"],
			{
				str: 2,
				crit: 2,
				attackSpeed: 1
			},
			"Flensene gjør hvert slag litt verre."
		],
		[
			"ha_great",
			"Storslegge",
			2,
			3,
			["ha_maul"],
			u("scrap", "hair"),
			["brute"],
			{
				str: 4,
				damage: 2
			},
			"Krever to hender og et sterkt ryggsøyle."
		],
		[
			"ha_holy",
			"Hellig hammer",
			3,
			1,
			["ha_war", "ha_flanged"],
			r("herb"),
			["thick_skin", "potion_master"],
			{
				str: 3,
				spellPower: 2,
				sta: 2
			},
			"Synger en liten hymne hver gang den treffer."
		],
		[
			"ha_judge",
			"Dommerens klubbe",
			3,
			2,
			["ha_flanged"],
			r("hair"),
			["sharp_edges", "quick_hands"],
			{
				str: 3,
				crit: 2,
				attackSpeed: 1
			},
			"Saken er avgjort. Bank bank.",
			false
		],
		[
			"ha_quake",
			"Skjelvhammer",
			3,
			3,
			["ha_great", "ha_war"],
			r("powder"),
			["brute"],
			{
				str: 4,
				damage: 2,
				sta: 1
			},
			"Gulvet rister når du løfter den."
		],
		[
			"ha_light",
			"Lysbringer",
			4,
			1,
			["ha_holy", "ha_judge"],
			e("crown_shard"),
			["thick_skin", "potion_master"],
			{
				str: 4,
				spellPower: 3,
				crit: 1
			},
			"Lyser så sterkt at monstrene tar på seg solbriller."
		],
		[
			"ha_titan",
			"Titanhammer",
			4,
			3,
			["ha_quake", "ha_holy"],
			e("crown_shard"),
			["brute", "thick_skin"],
			{
				str: 5,
				damage: 2,
				sta: 2
			},
			"Laget av en kjempe som ville ha noe mindre."
		],
		[
			"ha_kings",
			"Kongens Rettferdighet",
			5,
			2,
			["ha_light", "ha_titan"],
			l("crown_shard", "slime_core"),
			["thick_skin", "sharp_edges"],
			{
				str: 5,
				spellPower: 3,
				damage: 2,
				sta: 2
			},
			"Kongen brukte den til å åpne syltetøyglass."
		]
	]),
	runeblade: forgeTree("weapon", "deathknight", [
		[
			"w_runeblade",
			"Rustent runeblad",
			1,
			1,
			[],
			{},
			["lifesteal"],
			{
				str: 3,
				sta: 1
			},
			"Runene glør svakt. Det hvisker om lekser."
		],
		[
			"rb_bone",
			"Beinblad",
			1,
			2,
			[],
			c("bone"),
			["sharp_edges"],
			{
				str: 2,
				crit: 2
			},
			"Laget av bein. Ikke spør hvem sine."
		],
		[
			"rb_frost",
			"Rimblad",
			1,
			3,
			[],
			c("scrap", "snot"),
			["thick_skin"],
			{
				str: 3,
				sta: 1
			},
			"Alltid kaldt. Fint om sommeren."
		],
		[
			"rb_iron",
			"Runejern",
			2,
			1,
			["w_runeblade"],
			u("scrap", "hair"),
			["lifesteal"],
			{
				str: 3,
				sta: 2,
				lifesteal: 1
			},
			"Runene er blitt tydeligere, og frekkere."
		],
		[
			"rb_grave",
			"Gravblad",
			2,
			2,
			["rb_bone"],
			u("bone", "herb"),
			["sharp_edges"],
			{
				str: 3,
				crit: 2
			},
			"Funnet på en kirkegård. Lånt, sier vi."
		],
		[
			"rb_ice",
			"Isegg",
			2,
			3,
			["rb_frost"],
			u("scrap", "hair"),
			["thick_skin"],
			{
				str: 3,
				sta: 2,
				armor: 1
			},
			"Eggen er is. Ikke slikk på den."
		],
		[
			"rb_blood",
			"Blodrune",
			3,
			1,
			["rb_iron", "rb_grave"],
			r("herb"),
			["lifesteal", "thick_skin"],
			{
				str: 3,
				lifesteal: 2,
				sta: 2
			},
			"Tørster. Alltid."
		],
		[
			"rb_plague",
			"Pestblad",
			3,
			2,
			["rb_grave"],
			r("herb"),
			["sharp_edges", "quick_hands"],
			{
				str: 3,
				crit: 2,
				spellPower: 1
			},
			"Lukter som en gammel gymbag.",
			false
		],
		[
			"rb_glacier",
			"Breblad",
			3,
			3,
			["rb_ice", "rb_iron"],
			r("hair"),
			["thick_skin"],
			{
				str: 4,
				sta: 2,
				armor: 1
			},
			"Tungt som en isbre, og like sakte å smelte."
		],
		[
			"rb_soul",
			"Sjelehøster",
			4,
			1,
			["rb_blood", "rb_plague"],
			e("slime_core"),
			["lifesteal", "sharp_edges"],
			{
				str: 4,
				lifesteal: 2,
				crit: 2
			},
			"Samler sjeler. Har en egen hylle for dem."
		],
		[
			"rb_winter",
			"Vinterens bitt",
			4,
			3,
			["rb_glacier", "rb_blood"],
			e("crown_shard"),
			["thick_skin", "brute"],
			{
				str: 5,
				damage: 2,
				sta: 2
			},
			"Når det biter, blir det vinter."
		],
		[
			"rb_kings",
			"Kongens Siste Ord",
			5,
			2,
			["rb_soul", "rb_winter"],
			l("slime_core", "crown_shard"),
			["lifesteal", "brute"],
			{
				str: 5,
				damage: 3,
				lifesteal: 2,
				sta: 2
			},
			"Kongens siste ord var visstnok «Hvem tok sverdet mitt?»."
		]
	]),
	axe: forgeTree("weapon", "shaman", [
		[
			"w_axe",
			"Vedøks",
			1,
			1,
			[],
			{},
			["brute"],
			{
				int: 2,
				str: 1,
				sta: 1
			},
			"Har hogget mer ved enn troll. Så langt."
		],
		[
			"ax_hand",
			"Håndøks",
			1,
			2,
			[],
			c("bone"),
			["quick_hands"],
			{
				int: 2,
				attackSpeed: 2
			},
			"Liten, lett og lett å kaste bort."
		],
		[
			"ax_bearded",
			"Skjeggøks",
			1,
			3,
			[],
			c("scrap", "hair", 2),
			["thick_skin"],
			{
				int: 2,
				sta: 2
			},
			"Har mer skjegg enn eieren."
		],
		[
			"b_war",
			"Stridsøks",
			2,
			1,
			["w_axe"],
			u("scrap", "herb"),
			["brute"],
			{
				int: 3,
				spellPower: 1,
				sta: 1
			},
			"Laget for strid, brukt til alt."
		],
		[
			"ax_storm",
			"Stormøks",
			2,
			2,
			["ax_hand"],
			u("bone", "herb"),
			["quick_hands"],
			{
				int: 3,
				attackSpeed: 1,
				crit: 1
			},
			"Det knitrer når du svinger den."
		],
		[
			"ax_bone",
			"Beinøks",
			2,
			3,
			["ax_bearded"],
			u("bone", "hair"),
			["thick_skin"],
			{
				int: 2,
				sta: 3,
				armor: 1
			},
			"Skaftet er et lårbein. Trollet trengte det ikke lenger."
		],
		[
			"b_skull",
			"Hodeskalleknuser",
			3,
			1,
			["b_war", "ax_bone"],
			r("hair"),
			["brute", "thick_skin"],
			{
				int: 3,
				damage: 2,
				sta: 2
			},
			"Navnet sier det meste."
		],
		[
			"b_boom",
			"Kruttøksa",
			3,
			2,
			["ax_storm", "b_war"],
			r("powder"),
			["quick_hands", "sharp_edges"],
			{
				int: 3,
				crit: 2,
				spellPower: 1
			},
			"Smeller litt hver gang. Hold for ørene.",
			false
		],
		[
			"b_hide",
			"Bjørneøksa",
			3,
			3,
			["ax_bone"],
			r("hair", { herb: 2 }),
			["thick_skin", "potion_master"],
			{
				int: 3,
				sta: 3,
				kraftRegen: 1
			},
			"Varm og lodden. Sover gjerne om vinteren."
		],
		[
			"b_quake",
			"Fjellkløyver",
			4,
			1,
			["b_skull", "b_hide"],
			e("crown_shard"),
			["brute", "thick_skin"],
			{
				int: 4,
				damage: 2,
				sta: 2,
				spellPower: 1
			},
			"Kløyver fjell. Og dører. Og middagsplaner."
		],
		[
			"b_blaze",
			"Brannøks",
			4,
			3,
			["b_boom", "b_skull"],
			e("ash_heart"),
			["sharp_edges", "kraft_well"],
			{
				int: 4,
				spellPower: 3,
				crit: 1
			},
			"Alltid i brann, aldri brent opp."
		],
		[
			"b_kings",
			"Kongens Vedøks",
			5,
			2,
			["b_quake", "b_blaze"],
			l("ash_heart", "crown_shard"),
			["brute", "kraft_well"],
			{
				int: 5,
				spellPower: 3,
				damage: 2,
				sta: 2
			},
			"Kongen hogget aldri ved selv. Øksa er derfor som ny."
		]
	]),
	bow: forgeTree("weapon", "hunter", [
		[
			"w_bow",
			"Jaktbue",
			1,
			1,
			[],
			{},
			["light_feet"],
			{
				agi: 3,
				sta: 1
			},
			"En helt vanlig bue. Med en helt vanlig streng."
		],
		[
			"bo_short",
			"Kortbue",
			1,
			2,
			[],
			c("bone"),
			["quick_hands"],
			{
				agi: 2,
				attackSpeed: 2
			},
			"Rask å spenne, lett å bære."
		],
		[
			"bo_cross",
			"Armbrøst",
			1,
			3,
			[],
			c("scrap", "bone"),
			["sharp_edges"],
			{
				agi: 3,
				damage: 1
			},
			"Treg, men den som treffer, merker det."
		],
		[
			"h_long",
			"Langbue",
			2,
			1,
			["w_bow"],
			u("bone", "hair"),
			["light_feet"],
			{
				agi: 3,
				crit: 1,
				sta: 1
			},
			"Lang rekkevidde, lang ventetid i flykøen."
		],
		[
			"bo_recurve",
			"Krumbue",
			2,
			2,
			["bo_short"],
			u("bone", "herb"),
			["quick_hands"],
			{
				agi: 3,
				attackSpeed: 2
			},
			"Bøyd to ganger for ekstra fart."
		],
		[
			"bo_heavy",
			"Tung armbrøst",
			2,
			3,
			["bo_cross"],
			u("scrap", "powder"),
			["sharp_edges"],
			{
				agi: 3,
				damage: 2
			},
			"Må lades med fot og vilje."
		],
		[
			"h_storm",
			"Stormbue",
			3,
			1,
			["h_long", "bo_recurve"],
			r("ember"),
			["light_feet", "quick_hands"],
			{
				agi: 3,
				attackSpeed: 2,
				crit: 1
			},
			"Pilene suser som vinden."
		],
		[
			"h_venom",
			"Klisterbue",
			3,
			2,
			["bo_recurve"],
			r("snot"),
			["quick_hands", "gold_nose"],
			{
				agi: 3,
				crit: 2,
				goldFind: 1
			},
			"Strengen er laget av snørr. Overraskende god.",
			false
		],
		[
			"h_eagle",
			"Ørnebue",
			3,
			3,
			["bo_heavy", "h_long"],
			r("hair"),
			["sharp_edges", "light_feet"],
			{
				agi: 4,
				crit: 2
			},
			"Ser alt, bommer på lite."
		],
		[
			"h_thunder",
			"Tordenbue",
			4,
			1,
			["h_storm", "h_eagle"],
			e("crown_shard"),
			["quick_hands", "sharp_edges"],
			{
				agi: 4,
				attackSpeed: 2,
				crit: 2
			},
			"Hver pil kommer med lyden av torden."
		],
		[
			"h_wild",
			"Villmarksbue",
			4,
			3,
			["h_venom", "h_storm"],
			e("slime_core"),
			["light_feet", "lifesteal"],
			{
				agi: 4,
				crit: 2,
				lifesteal: 1
			},
			"Villmarken lever i den. Noen ganger kvitrer den."
		],
		[
			"h_kings",
			"Kongens Jaktbue",
			5,
			2,
			["h_thunder", "h_wild"],
			l("crown_shard", "slime_core"),
			["sharp_edges", "quick_hands"],
			{
				agi: 5,
				crit: 3,
				attackSpeed: 2,
				damage: 1
			},
			"Kongen traff aldri noe med den, men du kommer til å gjøre det."
		]
	]),
	daggers: forgeTree("weapon", "rogue", [
		[
			"w_daggers",
			"Smørkniver",
			1,
			1,
			[],
			{},
			["sharp_edges"],
			{
				agi: 3,
				sta: 1
			},
			"Lånt fra kjøkkenet. Ingen har merket det ennå."
		],
		[
			"dg_stiletto",
			"Stiletter",
			1,
			2,
			[],
			c("bone"),
			["quick_hands"],
			{
				agi: 2,
				attackSpeed: 2
			},
			"Tynne og spisse som en sur kommentar."
		],
		[
			"dg_kris",
			"Bølgedolker",
			1,
			3,
			[],
			c("scrap", "snot"),
			["gold_nose"],
			{
				agi: 2,
				crit: 2
			},
			"Bølgete blad. Ser kult ut, er kult."
		],
		[
			"dg_steel",
			"Ståldolker",
			2,
			1,
			["w_daggers"],
			u("scrap", "hair"),
			["sharp_edges"],
			{
				agi: 3,
				crit: 1,
				sta: 1
			},
			"Ekte stål. Kjøkkenet fikk smørknivene tilbake."
		],
		[
			"dg_needle",
			"Nålestikk",
			2,
			2,
			["dg_stiletto"],
			u("bone", "herb"),
			["quick_hands"],
			{
				agi: 3,
				attackSpeed: 2
			},
			"Stikker før noen rekker å si au."
		],
		[
			"dg_serpent",
			"Slangedolker",
			2,
			3,
			["dg_kris"],
			u("snot", "herb"),
			["gold_nose"],
			{
				agi: 3,
				crit: 2,
				goldFind: 1
			},
			"Hveser litt når de er sultne."
		],
		[
			"dg_shadow",
			"Skyggeklinger",
			3,
			1,
			["dg_steel", "dg_needle"],
			r("herb"),
			["sharp_edges", "light_feet"],
			{
				agi: 4,
				crit: 2
			},
			"Kaster ingen skygge. Litt skummelt."
		],
		[
			"dg_venom",
			"Giftdolker",
			3,
			2,
			["dg_serpent", "dg_needle"],
			r("herb"),
			["quick_hands", "gold_nose"],
			{
				agi: 3,
				crit: 2,
				attackSpeed: 1
			},
			"Grønne på bladet. Ikke bruk dem til smørbrød.",
			false
		],
		[
			"dg_twin",
			"Tvillingtenner",
			3,
			3,
			["dg_steel"],
			r("hair"),
			["sharp_edges", "brute"],
			{
				agi: 3,
				damage: 2,
				crit: 1
			},
			"To dolker som krangler om hvem som er best."
		],
		[
			"dg_night",
			"Nattens klør",
			4,
			1,
			["dg_shadow", "dg_twin"],
			e("crown_shard"),
			["sharp_edges", "light_feet"],
			{
				agi: 4,
				crit: 3,
				damage: 1
			},
			"Laget om natten, av noen som ikke fikk sove."
		],
		[
			"dg_widow",
			"Enkens kyss",
			4,
			3,
			["dg_venom", "dg_shadow"],
			e("slime_core"),
			["quick_hands", "lifesteal"],
			{
				agi: 4,
				attackSpeed: 2,
				lifesteal: 1
			},
			"Et lite kyss. Et stort problem."
		],
		[
			"dg_kings",
			"Kongens Brevkniver",
			5,
			2,
			["dg_night", "dg_widow"],
			l("slime_core", "crown_shard"),
			["sharp_edges", "gold_nose"],
			{
				agi: 5,
				crit: 3,
				attackSpeed: 2,
				goldFind: 1
			},
			"Kongen brukte dem til å åpne regninger. Han åpnet aldri noen."
		]
	]),
	nature: forgeTree("weapon", "druid", [
		[
			"w_nature",
			"Grenstav",
			1,
			1,
			[],
			{},
			["kraft_well"],
			{
				int: 3,
				sta: 1
			},
			"Det vokser fortsatt blader på den."
		],
		[
			"ns_root",
			"Rotstav",
			1,
			2,
			[],
			c("herb", "snot", 2),
			["potion_master"],
			{
				int: 2,
				kraftRegen: 1,
				sta: 1
			},
			"Prøver å slå rot hver gang du står stille."
		],
		[
			"ns_antler",
			"Gevirstav",
			1,
			3,
			[],
			c("bone"),
			["sharp_edges"],
			{
				int: 2,
				agi: 1,
				crit: 1
			},
			"En hjort har lånt den ut. Den vil ha den tilbake."
		],
		[
			"ns_oak",
			"Eikegren",
			2,
			1,
			["w_nature"],
			u("herb", "hair"),
			["kraft_well"],
			{
				int: 3,
				spellPower: 1,
				sta: 1
			},
			"Hard som eik, for det er eik."
		],
		[
			"ns_vine",
			"Slyngstav",
			2,
			2,
			["ns_root"],
			u("herb", "snot"),
			["potion_master"],
			{
				int: 3,
				kraftRegen: 1,
				cooldown: 1
			},
			"Slynger seg rundt hånden din. Koselig."
		],
		[
			"ns_bone",
			"Ville horn",
			2,
			3,
			["ns_antler"],
			u("bone", "hair"),
			["sharp_edges"],
			{
				int: 2,
				agi: 2,
				crit: 1
			},
			"For druider som liker å være katt."
		],
		[
			"ns_moon",
			"Månestav",
			3,
			1,
			["ns_oak", "ns_vine"],
			r("herb"),
			["kraft_well", "fast_learner"],
			{
				int: 4,
				spellPower: 2
			},
			"Lyser svakt om natten. Perfekt nattlys."
		],
		[
			"ns_thorn",
			"Tornestav",
			3,
			2,
			["ns_vine"],
			r("herb"),
			["potion_master", "thick_skin"],
			{
				int: 3,
				sta: 2,
				kraftRegen: 1
			},
			"Stikker alle som tar i den, unntatt deg.",
			false
		],
		[
			"ns_claw",
			"Klostav",
			3,
			3,
			["ns_bone", "ns_oak"],
			r("hair"),
			["sharp_edges", "quick_hands"],
			{
				int: 3,
				agi: 2,
				attackSpeed: 1
			},
			"Kloa på toppen klorer for deg."
		],
		[
			"ns_star",
			"Stjernegren",
			4,
			1,
			["ns_moon", "ns_thorn"],
			e("ash_heart"),
			["kraft_well", "fast_learner"],
			{
				int: 4,
				spellPower: 3,
				crit: 1
			},
			"En gren som har vokst helt opp til stjernene."
		],
		[
			"ns_wild",
			"Villmarkens hjerte",
			4,
			3,
			["ns_claw", "ns_moon"],
			e("slime_core"),
			["sharp_edges", "thick_skin"],
			{
				int: 4,
				agi: 2,
				sta: 2
			},
			"Banker i takt med skogen."
		],
		[
			"ns_kings",
			"Verdenstreets gren",
			5,
			2,
			["ns_star", "ns_wild"],
			l("ash_heart", "slime_core"),
			["kraft_well", "potion_master"],
			{
				int: 5,
				spellPower: 3,
				kraftRegen: 2,
				sta: 2
			},
			"Kongen prøvde å bruke den som flaggstang. Den nektet."
		]
	]),
	sceptre: forgeTree("weapon", "priest", [
		[
			"w_sceptre",
			"Lysesepter",
			1,
			1,
			[],
			{},
			["potion_master"],
			{
				int: 3,
				sta: 1
			},
			"Lyser opp rommet og humøret."
		],
		[
			"sc_bell",
			"Klokkesepter",
			1,
			2,
			[],
			c("scrap", "bone"),
			["kraft_well"],
			{
				int: 2,
				kraftRegen: 1,
				sta: 1
			},
			"Kimer når du går. Snik deg aldri med den."
		],
		[
			"sc_skull",
			"Hodeskallesepter",
			1,
			3,
			[],
			c("bone"),
			["sharp_edges"],
			{
				int: 3,
				crit: 1
			},
			"Hodeskallen smiler. Hele tiden."
		],
		[
			"sc_silver",
			"Sølvsepter",
			2,
			1,
			["w_sceptre"],
			u("scrap", "herb"),
			["potion_master"],
			{
				int: 3,
				spellPower: 1,
				sta: 1
			},
			"Pusset til det skinner. Hver dag."
		],
		[
			"sc_chime",
			"Kimesepter",
			2,
			2,
			["sc_bell"],
			u("scrap", "herb"),
			["kraft_well"],
			{
				int: 3,
				kraftRegen: 1,
				cooldown: 1
			},
			"Spiller en liten melodi når du helbreder."
		],
		[
			"sc_bone",
			"Beinsepter",
			2,
			3,
			["sc_skull"],
			u("bone", "hair"),
			["sharp_edges"],
			{
				int: 3,
				crit: 2
			},
			"For prester med en mørk side."
		],
		[
			"sc_dawn",
			"Morgengry",
			3,
			1,
			["sc_silver", "sc_chime"],
			r("herb"),
			["potion_master", "fast_learner"],
			{
				int: 4,
				spellPower: 2
			},
			"Lyser som en soloppgang. Også klokka tre om natta."
		],
		[
			"sc_hymn",
			"Hymnesepter",
			3,
			2,
			["sc_chime"],
			r("herb"),
			["kraft_well", "thick_skin"],
			{
				int: 3,
				kraftRegen: 2,
				sta: 1
			},
			"Nynner salmer når du sover.",
			false
		],
		[
			"sc_void",
			"Tomromssepter",
			3,
			3,
			["sc_bone", "sc_silver"],
			r("ember"),
			["sharp_edges", "lifesteal"],
			{
				int: 4,
				crit: 1,
				lifesteal: 1
			},
			"Det er noe som ser tilbake når du ser inn i det."
		],
		[
			"sc_halo",
			"Glorie",
			4,
			1,
			["sc_dawn", "sc_hymn"],
			e("crown_shard"),
			["potion_master", "kraft_well"],
			{
				int: 4,
				spellPower: 3,
				kraftRegen: 1
			},
			"Kommer med en liten glorie over hodet. Kun til pynt."
		],
		[
			"sc_abyss",
			"Avgrunnen",
			4,
			3,
			["sc_void", "sc_dawn"],
			e("ash_heart"),
			["sharp_edges", "lifesteal"],
			{
				int: 5,
				crit: 2,
				spellPower: 1
			},
			"Septeret som stirrer tilbake."
		],
		[
			"sc_kings",
			"Kongens Velsignelse",
			5,
			2,
			["sc_halo", "sc_abyss"],
			l("crown_shard", "ash_heart"),
			["potion_master", "fast_learner"],
			{
				int: 5,
				spellPower: 3,
				crit: 2,
				sta: 2
			},
			"Kongen velsignet bare seg selv med den. Nå er det din tur."
		]
	]),
	staff: forgeTree("weapon", "mage", [
		[
			"w_staff",
			"Bjørkestav",
			1,
			1,
			[],
			{},
			["kraft_well"],
			{
				int: 3,
				sta: 1
			},
			"Bjørk. Klassisk, rimelig, brennbar."
		],
		[
			"mg_wand",
			"Tryllestav",
			1,
			2,
			[],
			c("bone"),
			["quick_hands"],
			{
				int: 2,
				attackSpeed: 1,
				cooldown: 1
			},
			"Kort og presis. Abrakadabra."
		],
		[
			"mg_crystal",
			"Krystallstav",
			1,
			3,
			[],
			c("scrap", "snot"),
			["fast_learner"],
			{
				int: 3,
				kraftMax: 2
			},
			"Glitrer litt. Mest for show."
		],
		[
			"m_oak",
			"Eikestav",
			2,
			1,
			["w_staff"],
			u("herb", "hair"),
			["kraft_well"],
			{
				int: 3,
				spellPower: 1,
				sta: 1
			},
			"Solid eik. Brenner saktere."
		],
		[
			"mg_arcane",
			"Mystisk stav",
			2,
			2,
			["mg_wand"],
			u("bone", "herb"),
			["quick_hands"],
			{
				int: 3,
				cooldown: 1,
				crit: 1
			},
			"Lilla og mystisk. Litt for fornøyd med seg selv."
		],
		[
			"mg_shard",
			"Skårstav",
			2,
			3,
			["mg_crystal"],
			u("scrap", "hair"),
			["fast_learner"],
			{
				int: 3,
				kraftMax: 3,
				kraftRegen: 1
			},
			"Skår av krystall, satt sammen med lim og håp."
		],
		[
			"m_ember",
			"Glørstav",
			3,
			1,
			["m_oak", "mg_arcane"],
			r("ember"),
			["kraft_well", "sharp_edges"],
			{
				int: 4,
				spellPower: 2,
				crit: 1
			},
			"Varmer hendene og brenner fiendene."
		],
		[
			"m_star",
			"Stjernestav",
			3,
			2,
			["mg_arcane"],
			r("herb"),
			["quick_hands", "fast_learner"],
			{
				int: 3,
				cooldown: 2,
				crit: 1
			},
			"Lyser som en stjerne. Små stjerner, men likevel.",
			false
		],
		[
			"m_frost",
			"Isstav",
			3,
			3,
			["mg_shard", "m_oak"],
			r("hair"),
			["thick_skin", "kraft_well"],
			{
				int: 4,
				kraftMax: 3,
				sta: 1
			},
			"Alltid kald. Ikke ta den med i senga."
		],
		[
			"m_phoenix",
			"Føniksstav",
			4,
			1,
			["m_ember", "m_star"],
			e("ash_heart"),
			["kraft_well", "sharp_edges"],
			{
				int: 4,
				spellPower: 3,
				crit: 2
			},
			"Brenner opp og blir født på nytt. Hver tirsdag."
		],
		[
			"m_glacier",
			"Brestav",
			4,
			3,
			["m_frost", "m_star"],
			e("slime_core"),
			["thick_skin", "fast_learner"],
			{
				int: 5,
				kraftMax: 4,
				cooldown: 1
			},
			"Tung som en isbre, klok som en isbjørn."
		],
		[
			"m_kings",
			"Kongens Tryllestav",
			5,
			2,
			["m_phoenix", "m_glacier"],
			l("ash_heart", "slime_core"),
			["kraft_well", "quick_hands"],
			{
				int: 5,
				spellPower: 3,
				crit: 2,
				cooldown: 1
			},
			"Kongen brukte den til å trylle frem kaker. Det var alt han kunne."
		]
	]),
	grimoire: forgeTree("weapon", "warlock", [
		[
			"w_grimoire",
			"Støvete svartebok",
			1,
			1,
			[],
			{},
			["kraft_well"],
			{
				int: 3,
				sta: 1
			},
			"Noen har skrevet «IKKE LES» på forsiden."
		],
		[
			"gr_diary",
			"Dagbok med lås",
			1,
			2,
			[],
			c("scrap", "bone"),
			["fast_learner"],
			{
				int: 2,
				kraftMax: 2,
				sta: 1
			},
			"Kjære dagbok, i dag kalte jeg på en demon."
		],
		[
			"gr_cookbook",
			"Heksens kokebok",
			1,
			3,
			[],
			c("snot", "herb", 2),
			["potion_master"],
			{
				int: 3,
				kraftRegen: 1
			},
			"Kapittel 1: Snørrsuppe."
		],
		[
			"gr_leather",
			"Skinninnbundet bok",
			2,
			1,
			["w_grimoire"],
			u("hair", "herb"),
			["kraft_well"],
			{
				int: 3,
				spellPower: 1,
				sta: 1
			},
			"Innbundet i noe som en gang var en trollsofa."
		],
		[
			"gr_secret",
			"Hemmelig dagbok",
			2,
			2,
			["gr_diary"],
			u("bone", "herb"),
			["fast_learner"],
			{
				int: 3,
				crit: 1,
				kraftMax: 2
			},
			"Låsen er brutt opp. Av deg."
		],
		[
			"gr_brew",
			"Brygghåndboka",
			2,
			3,
			["gr_cookbook"],
			u("snot", "herb"),
			["potion_master"],
			{
				int: 3,
				kraftRegen: 1,
				lifesteal: 1
			},
			"Oppskrifter på drikker du aldri bør drikke."
		],
		[
			"gr_demon",
			"Demonologi for nybegynnere",
			3,
			1,
			["gr_leather", "gr_secret"],
			r("ember"),
			["kraft_well", "fast_learner"],
			{
				int: 4,
				spellPower: 2
			},
			"Kapittel 7: Hvordan få demonen til å gå hjem igjen."
		],
		[
			"gr_curse",
			"Forbannelsenes bok",
			3,
			2,
			["gr_secret"],
			r("herb"),
			["sharp_edges", "lifesteal"],
			{
				int: 3,
				crit: 2,
				lifesteal: 1
			},
			"Hver side er en ny forbannelse. Pluss et register.",
			false
		],
		[
			"gr_fire",
			"Ildboka",
			3,
			3,
			["gr_brew", "gr_leather"],
			r("ember", { powder: 2 }),
			["potion_master", "sharp_edges"],
			{
				int: 4,
				crit: 1,
				spellPower: 1
			},
			"Sidene er brannsikre. Leseren er det ikke."
		],
		[
			"gr_necro",
			"Nekronomikonet",
			4,
			1,
			["gr_demon", "gr_curse"],
			e("slime_core"),
			["kraft_well", "lifesteal"],
			{
				int: 5,
				spellPower: 2,
				lifesteal: 1
			},
			"Den skumleste boka i biblioteket. Har purring fra 1600-tallet."
		],
		[
			"gr_inferno",
			"Infernoboka",
			4,
			3,
			["gr_fire", "gr_demon"],
			e("ash_heart"),
			["sharp_edges", "fast_learner"],
			{
				int: 4,
				spellPower: 3,
				crit: 2
			},
			"Varm å holde. For varm."
		],
		[
			"gr_kings",
			"Kongens Glemte Regnskap",
			5,
			2,
			["gr_necro", "gr_inferno"],
			l("slime_core", "ash_heart"),
			["kraft_well", "gold_nose"],
			{
				int: 5,
				spellPower: 3,
				crit: 2,
				goldFind: 1
			},
			"Viser at Kongen skylder alle penger. Det forklarer mye."
		]
	]),
	shield: forgeTree("shield", void 0, [
		[
			"sh_buckler",
			"Buklerskjold",
			1,
			1,
			[],
			c("scrap", "bone", 2),
			["thick_skin"],
			{
				armor: 1,
				sta: 2
			},
			"Lite og rundt. Bedre enn ingenting."
		],
		[
			"sh_round",
			"Rundskjold",
			1,
			2,
			[],
			c("scrap", "hair", 2),
			["light_feet"],
			{
				sta: 2,
				maxHp: 2
			},
			"Klassisk vikingmodell. Hjelm med horn selges separat."
		],
		[
			"sh_tower",
			"Tårnskjold",
			1,
			3,
			[],
			c("scrap"),
			["brute"],
			{
				armor: 2,
				sta: 1
			},
			"Du kan gjemme deg bak det. Og ta en lur."
		],
		[
			"sh_iron",
			"Jernbukler",
			2,
			1,
			["sh_buckler"],
			u("scrap", "hair"),
			["thick_skin"],
			{
				armor: 1,
				sta: 3
			},
			"Fortsatt lite, men nå i jern."
		],
		[
			"sh_oak",
			"Eikeskjold",
			2,
			2,
			["sh_round"],
			u("scrap", "herb"),
			["potion_master"],
			{
				sta: 3,
				maxHp: 3
			},
			"Lukter skog. Monstrene blir litt forvirret."
		],
		[
			"sh_wall",
			"Murskjold",
			2,
			3,
			["sh_tower"],
			u("scrap", "hair"),
			["brute"],
			{
				armor: 2,
				sta: 2
			},
			"En liten bit av en bymur."
		],
		[
			"sh_spiked",
			"Piggskjold",
			3,
			1,
			["sh_iron", "sh_oak"],
			r("hair"),
			["thick_skin", "sharp_edges"],
			{
				armor: 2,
				sta: 2,
				damage: 1
			},
			"Den beste klemmen du aldri vil ha."
		],
		[
			"sh_ward",
			"Vernskjold",
			3,
			2,
			["sh_oak"],
			r("herb"),
			["potion_master", "thick_skin"],
			{
				sta: 3,
				maxHp: 4,
				armor: 1
			},
			"Runene på det sier «nei takk».",
			false
		],
		[
			"sh_bastion",
			"Bastionskjold",
			3,
			3,
			["sh_wall", "sh_oak"],
			r("hair", { scrap: 4 }),
			["brute", "thick_skin"],
			{
				armor: 3,
				sta: 2
			},
			"Tungt som en dør, men en veldig god dør."
		],
		[
			"sh_dragon",
			"Drageskjell",
			4,
			1,
			["sh_spiked", "sh_ward"],
			e("crown_shard"),
			["thick_skin", "lifesteal"],
			{
				armor: 2,
				sta: 3,
				maxHp: 4
			},
			"En ekte drageskjell. Dragen fikk et plaster."
		],
		[
			"sh_aegis",
			"Aegis",
			4,
			3,
			["sh_bastion", "sh_ward"],
			e("slime_core"),
			["brute", "potion_master"],
			{
				armor: 3,
				sta: 3
			},
			"Gudenes skjold. Eller i hvert fall en god kopi."
		],
		[
			"sh_kings",
			"Kongens Grytelokk",
			5,
			2,
			["sh_dragon", "sh_aegis"],
			l("crown_shard", "slime_core"),
			["thick_skin", "brute"],
			{
				armor: 4,
				sta: 4,
				maxHp: 4
			},
			"Det er egentlig et grytelokk. Det beste grytelokket i riket."
		]
	])
};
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
var TIER_RARITY$1 = {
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
/** Hero level needed to forge a tier. */
var TIER_HERO_LEVEL = {
	1: 1,
	2: 10,
	3: 25,
	4: 45,
	5: 70
};
var SMITHY_UPGRADE_COST = [
	600,
	1800,
	4500,
	9e3
];
var NODES = Object.values(FORGE_TREES).flat();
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
	spellPower: 100,
	health: 150
};
/** Rolls a weapon item for a tree node. */
function makeWeapon(rng, node, opts = {}) {
	const rarity = opts.rarity ?? TIER_RARITY$1[node.tier];
	const level = opts.level ?? TIER_LEVEL[node.tier];
	const mods = {};
	const keys = Object.keys(node.stats);
	if (keys.length > 0) {
		const budget = weaponBudget(level, rarity) * (opts.budget ?? 1) * (.9 + rng.next() * .1);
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
		slot: node.kind === "shield" ? "shield" : "weapon",
		level,
		rarity,
		mods,
		teaches: [...node.teaches],
		...node.classId ? { classId: node.classId } : {},
		tags: [`tier${node.tier}`],
		...node.tier >= 3 ? { effects: nodeEffects(node).map((id) => ({
			id,
			rank: Math.max(1, node.tier - 2)
		})) } : {}
	};
}
/** Plausibility for weapons (the server checks this). */
function weaponProblem(item) {
	const node = WEAPON_NODES[item.base];
	if (!node) return `${item.name}: ukjent våpen.`;
	if (node.kind === "shield" !== (item.slot === "shield")) return `${item.name}: feil type.`;
	if (node.kind === "weapon" && item.classId !== node.classId) return `${item.name}: feil klasse.`;
	if (item.teaches.some((t) => !node.teaches.includes(t))) return `${item.name}: lærer noe det ikke skal.`;
	let used = 0;
	for (const k of Object.keys(item.mods)) used += Math.abs((item.mods[k] ?? 0) * (STAT_COST[k] ?? 100));
	if (used > weaponBudget(item.level, item.rarity) * weaponBudgetFactor(item) * 1.05 + .5) return `${item.name} er for sterkt.`;
	const allowed = new Set(nodeEffects(node));
	const maxRank = Math.max(1, node.tier - 2) + 1;
	for (const e of item.effects ?? []) if (!allowed.has(e.id) || e.rank > maxRank || e.rank < 1) return `${item.name}: feil effekt.`;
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
	const diff = DIFFICULTY[f.difficulty ?? "normal"];
	const dIndex = DIFFICULTIES.indexOf(f.difficulty ?? "normal");
	if (dIndex > 0) for (const k of Object.keys(materials)) materials[k] = Math.round((materials[k] ?? 0) * (1 + dIndex * .6));
	for (const k of Object.keys(materials)) if (materials[k] === 0) delete materials[k];
	const floorAt = RARITIES.indexOf(diff.minRarity);
	const atLeast = (r) => RARITIES.indexOf(r) < floorAt ? diff.minRarity : r;
	const wLevel = Math.max(1, Math.min(100, level + diff.itemLevelBonus));
	const weapons = [];
	const kills = Object.values(f.killedTypes).reduce((a, b) => a + (b ?? 0), 0);
	const classes = CLASS_IDS.filter((c) => NODES.some((x) => x.classId === c && x.tier === 2));
	if (rng.next() < Math.min(.35 + dIndex * .15, kills * .02 * (1 + dIndex * .5))) {
		const shield = rng.next() < .125;
		const cls = classes[Math.floor(rng.next() * classes.length)];
		const pool = NODES.filter((x) => x.tier === 2 && (shield ? x.kind === "shield" : x.classId === cls));
		const tier2 = pool[Math.floor(rng.next() * pool.length)];
		const rarity = atLeast(rng.next() < .2 ? "rare" : rng.next() < .6 ? "uncommon" : "common");
		weapons.push(makeWeapon(rng, tier2, {
			level: wLevel,
			rarity,
			prefix: PREFIXES[rarity]
		}));
	}
	if (f.bossKilled && rng.next() < .06 + dIndex * .08) {
		const cls = classes[Math.floor(rng.next() * classes.length)];
		const options = NODES.filter((x) => x.classId === cls && x.tier === 3);
		const node = options[Math.floor(rng.next() * options.length)];
		const top = dIndex >= 3 && rng.next() < .25 ? "legendary" : "epic";
		weapons.push(makeWeapon(rng, node, {
			level: wLevel,
			rarity: top,
			prefix: PREFIXES[top]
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
/** Starter weapons everyone has: the first node of each class tree. */
function isStarterNode(node) {
	return node.kind === "weapon" && node.tier === 1 && node.gold === 0;
}
/** Why a node can't be forged from this weapon (null = from scratch, for tier 1) now, or null. */
function forgeProblem(node, from, st) {
	if (isStarterNode(node)) return "Startvåpenet har du allerede.";
	if (st.smithyLevel < TIER_SMITHY[node.tier]) return `Smia må være nivå ${TIER_SMITHY[node.tier]}.`;
	if (st.level !== void 0 && st.level < TIER_HERO_LEVEL[node.tier]) return `Helten må være nivå ${TIER_HERO_LEVEL[node.tier]}.`;
	if (node.plan && !st.plans.includes(node.id)) return "Du har ikke tegningen.";
	if (node.from.length > 0 && (!from || !node.from.includes(from.base))) return `Trenger ${node.from.map((id) => WEAPON_NODES[id]?.name).join(" eller ")}.`;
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
	const lv = Math.max(1, Math.min(100, level));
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
		const tier3 = NODES.filter((x) => x.tier === 3);
		const item = makeWeapon(rng, tier3[Math.floor(rng.next() * tier3.length)], {
			level: Math.max(1, Math.min(100, level)),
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
// src/core/hero/forgeQuality.ts
/** Forged weapons roll this much more than dropped ones. */
var FORGED_BONUS = 1.2;
/** A legendary masterwork rolls this much more again. */
var MASTERWORK_BONUS = 1.15;
/** Chance of a masterwork at a smithy level. */
var masterworkChance = (smithyLevel) => .08 + .04 * Math.max(1, smithyLevel);
/** Each forge tree's school, for the striking effects. */
var TREE_SCHOOL = {
	warrior: "fire",
	paladin: "holy",
	deathknight: "frost",
	shaman: "nature",
	hunter: "nature",
	rogue: "nature",
	druid: "nature",
	priest: "holy",
	mage: "arcane",
	warlock: "shadow"
};
var SCHOOL_STRIKE = {
	physical: {
		name: "Knusende slag",
		icon: "💥"
	},
	fire: {
		name: "Flammeslag",
		icon: "🔥"
	},
	frost: {
		name: "Frostbitt",
		icon: "❄️"
	},
	arcane: {
		name: "Magisk utbrudd",
		icon: "✨"
	},
	nature: {
		name: "Tordenslag",
		icon: "⚡"
	},
	shadow: {
		name: "Skyggeslag",
		icon: "🌑"
	},
	holy: {
		name: "Hellig dom",
		icon: "🌟"
	}
};
function strikeEffect(school) {
	const s = SCHOOL_STRIKE[school];
	return {
		id: `strike_${school}`,
		name: s.name,
		icon: s.icon,
		text: "Treff kan utløse et smell rundt målet.",
		proc: {
			on: "auto",
			chance: .12,
			effect: {
				k: "aoe",
				at: "target",
				radius: 1.6,
				amount: 14,
				school,
				...school === "frost" ? { slow: 2 } : {}
			}
		}
	};
}
var WEAPON_EFFECTS = {
	...Object.fromEntries(Object.keys(SCHOOL_STRIKE).map((s) => [`strike_${s}`, strikeEffect(s)])),
	bloodrush: {
		id: "bloodrush",
		name: "Blodrus",
		icon: "🩸",
		text: "Kritiske treff gjør deg raskere en liten stund.",
		proc: {
			on: "crit",
			chance: .3,
			effect: {
				k: "buff",
				id: "fx_bloodrush",
				mods: {
					attackSpeed: .15,
					speed: .1
				},
				seconds: 4
			}
		}
	},
	smithward: {
		id: "smithward",
		name: "Smiens vern",
		icon: "🛡️",
		text: "Når du blir truffet, kan du få et skjold som tar av skaden.",
		proc: {
			on: "hurt",
			chance: .15,
			effect: {
				k: "absorb",
				fraction: .08,
				seconds: 5
			}
		}
	},
	spellsurge: {
		id: "spellsurge",
		name: "Kraftbølge",
		icon: "🌀",
		text: "Trolldom kan gi deg mer trollkraft en stund.",
		proc: {
			on: "cast",
			chance: .2,
			effect: {
				k: "buff",
				id: "fx_surge",
				mods: { spellPower: .15 },
				seconds: 5
			}
		}
	},
	kingswrath: {
		id: "kingswrath",
		name: "Kongens vrede",
		icon: "👑",
		text: "Når et monster faller, slår himmelen ned rundt deg.",
		proc: {
			on: "kill",
			chance: .5,
			effect: {
				k: "aoe",
				at: "self",
				radius: 2.4,
				amount: 22,
				school: "holy",
				stun: .6
			}
		}
	},
	bulwark: {
		id: "bulwark",
		name: "Bastion",
		icon: "🏰",
		text: "Når du blir truffet, kan du lege deg litt over tid.",
		proc: {
			on: "hurt",
			chance: .12,
			effect: {
				k: "hot",
				id: "fx_bulwark",
				fraction: .06,
				seconds: 6,
				every: 2
			}
		}
	}
};
var CASTERS = /* @__PURE__ */ new Set([
	"priest",
	"mage",
	"warlock",
	"druid",
	"shaman"
]);
/** The effects a tree node's weapons carry (none below tier 3). */
function nodeEffects(node) {
	if (node.tier < 3) return [];
	if (node.kind === "shield") return node.tier >= 5 ? ["smithward", "bulwark"] : [node.col === 3 ? "bulwark" : "smithward"];
	const school = TREE_SCHOOL[node.classId ?? "warrior"] ?? "physical";
	const caster = CASTERS.has(node.classId ?? "");
	const byCol = node.col === 1 ? `strike_${school}` : node.col === 2 ? caster ? "spellsurge" : "bloodrush" : "smithward";
	return node.tier >= 5 ? [`strike_${school}`, "kingswrath"] : [byCol];
}
/** A weapon effect's proc at a rank: +50 % amount and +2 % chance per rank. */
function effectProc(e) {
	const def = WEAPON_EFFECTS[e.id];
	if (!def) return null;
	const rank = Math.max(1, Math.min(5, e.rank));
	const mult = 1 + .5 * (rank - 1);
	const fx = def.proc.effect;
	const effect = fx.k === "aoe" && fx.amount ? {
		...fx,
		amount: fx.amount * mult
	} : fx.k === "absorb" ? {
		...fx,
		fraction: fx.fraction * mult
	} : fx.k === "hot" ? {
		...fx,
		fraction: fx.fraction * mult
	} : fx.k === "buff" ? {
		...fx,
		mods: Object.fromEntries(Object.entries(fx.mods).map(([k, v]) => [k, v * mult]))
	} : fx;
	return {
		on: def.proc.on,
		chance: Math.min(.9, def.proc.chance + .02 * (rank - 1)),
		effect
	};
}
var step = (r, by) => RARITIES[Math.min(RARITIES.length - 1, RARITIES.indexOf(r) + by)];
var TIER_RARITY = {
	1: "common",
	2: "uncommon",
	3: "rare",
	4: "epic",
	5: "legendary"
};
/**
* Forges a weapon: the tier's rarity, the forged bonus, maybe a masterwork,
* the node's effects. Never weaker than the weapon it was forged from.
* Deterministic from `rng`, so the server forges the same.
*/
function forgeWeapon(rng, node, opts) {
	const masterwork = rng.next() < masterworkChance(opts.smithyLevel);
	const base = TIER_RARITY[node.tier] ?? "common";
	const rarity = masterwork ? step(base, 1) : base;
	const legendaryMaster = masterwork && base === "legendary";
	const item = makeWeapon(rng, node, {
		level: Math.max(1, Math.min(100, Math.max(opts.heroLevel + 1, TIER_LEVEL[node.tier] ?? 1, (opts.from?.level ?? 0) + 1))),
		rarity,
		budget: FORGED_BONUS * (legendaryMaster ? MASTERWORK_BONUS : 1)
	});
	const effects = nodeEffects(node).map((id) => ({
		id,
		rank: Math.max(1, node.tier - 2) + (masterwork ? 1 : 0)
	}));
	const tags = [
		...item.tags ?? [],
		"forged",
		...masterwork ? ["masterwork"] : []
	];
	return {
		item: {
			...item,
			name: masterwork ? `${item.name} (mesterverk)` : item.name,
			tags,
			...effects.length > 0 ? { effects } : {}
		},
		masterwork
	};
}
/** How much a weapon's stats may add up to (for the plausibility check). */
function weaponBudgetFactor(item) {
	const tags = item.tags ?? [];
	return (tags.includes("forged") ? FORGED_BONUS : 1) * (tags.includes("masterwork") && item.rarity === "legendary" ? MASTERWORK_BONUS : 1);
}
/** The procs an equipped weapon brings into a raid. */
function itemProcs(items) {
	const out = [];
	for (const it of items) for (const e of it.effects ?? []) {
		const p = effectProc(e);
		if (p) out.push(p);
	}
	return out;
}
// src/core/classes/kit.ts
function spells(classId, list) {
	return list.map((s) => ({
		cost: {},
		cast: 0,
		cooldown: 0,
		range: "melee",
		...s,
		classId
	}));
}
/** A talent. `requires` draws an arrow from that talent. */
function talent(id, name, icon, row, col, ranks, effect, description, requires) {
	return {
		id,
		name,
		icon,
		row,
		col,
		ranks,
		effect,
		description,
		...requires ? { requires } : {}
	};
}
var strike$1 = (weapon, extra = {}) => ({
	k: "strike",
	weapon,
	...extra
});
var dmg = (amount, school) => ({
	k: "damage",
	amount,
	school
});
var bolt = (school, then, speed = 12) => ({
	k: "missile",
	speed,
	look: "bolt",
	school,
	then
});
var arrow = (then, school = "physical", speed = 18) => ({
	k: "missile",
	speed,
	look: "arrow",
	school,
	then
});
var dot = (id, amount, seconds, school, every = 3) => ({
	k: "dot",
	id,
	amount,
	seconds,
	every,
	school
});
var heal = (fraction) => ({
	k: "heal",
	fraction
});
var hot = (id, fraction, seconds, every = 3) => ({
	k: "hot",
	id,
	fraction,
	seconds,
	every
});
var absorb = (fraction, seconds) => ({
	k: "absorb",
	fraction,
	seconds
});
var buff = (id, mods, seconds) => ({
	k: "buff",
	id,
	mods,
	seconds
});
var aoe = (o) => ({
	k: "aoe",
	...o
});
var control = (o) => ({
	k: "debuff",
	...o
});
var summon = (ally, seconds, count = 1) => ({
	k: "summon",
	ally,
	seconds,
	count
});
var gain = (g) => ({
	k: "gain",
	gain: g
});
var ALLIES = {
	wolf: {
		id: "wolf",
		name: "Ulv",
		kind: "pet",
		damage: 6,
		attackEvery: 1.5,
		range: 1.1,
		school: "physical",
		speed: 5,
		look: "wolf"
	},
	spiritBeast: {
		id: "spirit_beast",
		name: "Åndedyr",
		kind: "guardian",
		damage: 12,
		attackEvery: 1.2,
		range: 1.1,
		school: "nature",
		speed: 6,
		look: "spirit"
	},
	spiritWolf: {
		id: "spirit_wolf",
		name: "Åndeulv",
		kind: "guardian",
		damage: 7,
		attackEvery: 1.2,
		range: 1.1,
		school: "nature",
		speed: 6,
		look: "wolf"
	},
	imp: {
		id: "imp",
		name: "Imp",
		kind: "pet",
		damage: 5,
		attackEvery: 1.6,
		range: 6,
		school: "fire",
		speed: 4,
		look: "imp"
	},
	voidwalker: {
		id: "voidwalker",
		name: "Tomromsvandrer",
		kind: "pet",
		damage: 7,
		attackEvery: 1.6,
		range: 1.2,
		school: "shadow",
		speed: 4,
		look: "elemental"
	},
	felguard: {
		id: "felguard",
		name: "Fryktvokter",
		kind: "pet",
		damage: 12,
		attackEvery: 1.5,
		range: 1.2,
		school: "physical",
		speed: 4.5,
		look: "imp"
	},
	infernal: {
		id: "infernal",
		name: "Infernal",
		kind: "guardian",
		damage: 20,
		attackEvery: 1.5,
		range: 1.3,
		school: "fire",
		speed: 3.5,
		look: "elemental"
	},
	ghoul: {
		id: "ghoul",
		name: "Ghoul",
		kind: "pet",
		damage: 8,
		attackEvery: 1.4,
		range: 1.1,
		school: "physical",
		speed: 4.5,
		look: "ghoul"
	},
	armyGhoul: {
		id: "army_ghoul",
		name: "Hærghoul",
		kind: "guardian",
		damage: 5,
		attackEvery: 1.4,
		range: 1.1,
		school: "physical",
		speed: 4.5,
		look: "ghoul"
	},
	gargoyle: {
		id: "gargoyle",
		name: "Gargoyl",
		kind: "guardian",
		damage: 14,
		attackEvery: 1.2,
		range: 7,
		school: "shadow",
		speed: 5,
		look: "imp"
	},
	shadowfiend: {
		id: "shadowfiend",
		name: "Skyggeånd",
		kind: "guardian",
		damage: 9,
		attackEvery: 1.2,
		range: 1.1,
		school: "shadow",
		speed: 5,
		look: "spirit"
	},
	mirror: {
		id: "mirror",
		name: "Speilbilde",
		kind: "guardian",
		damage: 4,
		attackEvery: 1.2,
		range: 7,
		school: "frost",
		speed: 4,
		look: "spirit"
	},
	waterElemental: {
		id: "water_elemental",
		name: "Vannelementar",
		kind: "guardian",
		damage: 11,
		attackEvery: 1.6,
		range: 7,
		school: "frost",
		speed: 4,
		look: "elemental"
	},
	fireElemental: {
		id: "fire_elemental",
		name: "Ildelementar",
		kind: "guardian",
		damage: 16,
		attackEvery: 1.4,
		range: 1.3,
		school: "fire",
		speed: 4.5,
		look: "elemental"
	},
	treant: {
		id: "treant",
		name: "Trebukk",
		kind: "guardian",
		damage: 6,
		attackEvery: 1.5,
		range: 1.1,
		school: "nature",
		speed: 4,
		look: "treant"
	},
	starfall: {
		id: "starfall",
		name: "Stjernefall",
		kind: "guardian",
		damage: 9,
		attackEvery: .6,
		range: 6,
		school: "arcane",
		speed: 0,
		look: "spirit"
	},
	searingTotem: {
		id: "searing_totem",
		name: "Brennende totem",
		kind: "guardian",
		damage: 5,
		attackEvery: 1.5,
		range: 7,
		school: "fire",
		speed: 0,
		look: "totem"
	},
	healingTotem: {
		id: "healing_totem",
		name: "Helbredende totem",
		kind: "totem",
		damage: 0,
		attackEvery: 1,
		range: 0,
		school: "nature",
		speed: 0,
		look: "totem",
		pulse: {
			radius: 5,
			healFraction: .03,
			every: 2
		}
	},
	healingRain: {
		id: "healing_rain",
		name: "Helbredende regn",
		kind: "totem",
		damage: 0,
		attackEvery: 1,
		range: 0,
		school: "nature",
		speed: 0,
		look: "totem",
		pulse: {
			radius: 5,
			healFraction: .05,
			every: 1
		}
	},
	earthbind: {
		id: "earthbind",
		name: "Jordbindingstotem",
		kind: "totem",
		damage: 0,
		attackEvery: 1,
		range: 0,
		school: "nature",
		speed: 0,
		look: "totem",
		pulse: {
			radius: 4,
			slowSeconds: 2,
			every: 1
		}
	},
	magma: {
		id: "magma_totem",
		name: "Magmatotem",
		kind: "totem",
		damage: 0,
		attackEvery: 1,
		range: 0,
		school: "fire",
		speed: 0,
		look: "totem",
		pulse: {
			radius: 2.5,
			damage: 6,
			every: 2
		}
	},
	consecration: {
		id: "consecration",
		name: "Innvielse",
		kind: "totem",
		damage: 0,
		attackEvery: 1,
		range: 0,
		school: "holy",
		speed: 0,
		look: "spirit",
		pulse: {
			radius: 2.4,
			damage: 4,
			slowSeconds: 1.5,
			every: 1
		}
	},
	deathAndDecay: {
		id: "death_and_decay",
		name: "Død og forråtnelse",
		kind: "totem",
		damage: 0,
		attackEvery: 1,
		range: 0,
		school: "shadow",
		speed: 0,
		look: "spirit",
		pulse: {
			radius: 2.5,
			damage: 5,
			every: 1
		}
	}
};
function tree(id, name, icon, role, rows) {
	return {
		id,
		name,
		icon,
		role,
		talents: rows.map(([row, col, ranks, tid, tname, ticon, effect, description, requires]) => talent(tid, tname, ticon, row, col, ranks, effect, description, requires))
	};
}
/** Stats per rank. */
var stat = (mods) => ({ mods });
/** A spell (or several) gets better per rank: damage/cooldown/cost/cast as fractions. */
var boost = (ids, m) => ({ spellMods: Object.fromEntries((Array.isArray(ids) ? ids : [ids]).map((id) => [id, m])) });
var grant = (spell) => ({ grants: spell });
var proc = (on, chance, effect) => ({ proc: {
	on,
	chance,
	effect
} });
/** Several effects in one talent. */
var all = (...parts) => {
	const out = {};
	for (const p of parts) {
		if (p.mods) out.mods = {
			...out.mods ?? {},
			...p.mods
		};
		if (p.spellMods) out.spellMods = {
			...out.spellMods ?? {},
			...p.spellMods
		};
		if (p.grants) out.grants = p.grants;
		if (p.proc) out.proc = p.proc;
	}
	return out;
};
var DEATHKNIGHT = {
	id: "deathknight",
	name: "Dødsridder",
	weapon: "Runeblad",
	resource: "runic",
	gcd: 1,
	maxHp: 110,
	speed: 4.5,
	auto: {
		damage: 16,
		speed: 1,
		range: 1.25,
		ranged: false,
		school: "physical"
	},
	shield: false,
	description: "Seks runer og et sverd som hvisker. Bruk runene, bygg runekraft, gjenta.",
	spells: spells("deathknight", [
		{
			id: "dk_icy_touch",
			name: "Isberøring",
			level: 1,
			icon: "🧊",
			cost: { runes: 1 },
			range: 9,
			effects: [
				dmg(10, "frost"),
				dot("dk_frost_fever", 18, 12, "frost"),
				control({ slow: 4 })
			],
			description: "Frostfeber: skade over tid og et tregt mål."
		},
		{
			id: "dk_plague",
			name: "Pestslag",
			level: 1,
			icon: "🦠",
			cost: { runes: 1 },
			effects: [strike$1(1), dot("dk_blood_plague", 22, 12, "shadow")],
			description: "Et slag som smitter målet med blodpest."
		},
		{
			id: "dk_coil",
			name: "Dødsspiral",
			level: 2,
			icon: "🌀",
			cost: { runic: 35 },
			range: 9,
			effects: [bolt("shadow", [dmg(30, "shadow")], 13)],
			description: "Kast mørk kraft på målet. Bruker runekraft."
		},
		{
			id: "dk_death_strike",
			name: "Dødsslag",
			level: 4,
			icon: "⚰️",
			cost: { runes: 2 },
			effects: [strike$1(1.4), heal(.12)],
			description: "Et slag som stjeler liv tilbake."
		},
		{
			id: "dk_blood_boil",
			name: "Blodkoking",
			level: 6,
			icon: "♨️",
			cost: { runes: 1 },
			range: "self",
			effects: [aoe({
				at: "self",
				radius: 2.6,
				amount: 14,
				school: "shadow"
			})],
			description: "Får blodet til alt rundt deg til å koke. Ekkelt."
		},
		{
			id: "dk_decay",
			name: "Død og forråtnelse",
			level: 8,
			icon: "☠️",
			cost: { runes: 1 },
			cooldown: 20,
			range: "self",
			effects: [summon(ALLIES.deathAndDecay, 8)],
			description: "Råtten bakke under deg som skader fiender i 8 sekunder."
		},
		{
			id: "dk_obliterate",
			name: "Utslette",
			level: 10,
			icon: "💢",
			cost: { runes: 2 },
			effects: [strike$1(2)],
			description: "Et voldsomt slag med runebladet."
		},
		{
			id: "dk_ams",
			name: "Antimagisk skall",
			level: 14,
			icon: "🟢",
			cooldown: 45,
			offGcd: true,
			range: "self",
			effects: [absorb(.3, 5)],
			description: "Et skall som tar mye skade i 5 sekunder."
		},
		{
			id: "dk_raise_dead",
			name: "Vekk de døde",
			level: 18,
			icon: "🧟",
			cooldown: 90,
			range: "self",
			effects: [summon(ALLIES.ghoul, 60)],
			description: "En ghoul kryper opp av gulvet og slåss for deg i ett minutt."
		},
		{
			id: "dk_icebound",
			name: "Isbundet styrke",
			level: 24,
			icon: "🥶",
			cooldown: 120,
			offGcd: true,
			range: "self",
			effects: [buff("dk_icebound", { armor: .35 }, 10)],
			description: "35 % mindre skade i 10 sekunder."
		},
		{
			id: "dk_chains",
			name: "Islenker",
			level: 30,
			icon: "⛓️",
			cost: { runes: 1 },
			range: 9,
			effects: [control({
				slow: 8,
				root: 2
			})],
			description: "Lenker av is holder målet fast."
		},
		{
			id: "dk_army",
			name: "De dødes hær",
			level: 50,
			icon: "💀",
			cost: { runes: 2 },
			cooldown: 300,
			range: "self",
			effects: [summon(ALLIES.armyGhoul, 30, 4)],
			description: "Fire ghouler i 30 sekunder. De sier ikke så mye."
		},
		{
			id: "dk_heart_strike",
			name: "Hjerteslag",
			level: 0,
			tree: "dk_blood",
			icon: "❤️‍🔥",
			cost: { runes: 1 },
			effects: [strike$1(1.5, { cleave: 2 })],
			description: "Treffer målet og to til. Gir runekraft som alle runer."
		},
		{
			id: "dk_rune_weapon",
			name: "Dansende runevåpen",
			level: 0,
			tree: "dk_blood",
			icon: "🗡️",
			cooldown: 90,
			range: "self",
			effects: [summon({
				id: "rune_weapon",
				name: "Runevåpen",
				kind: "guardian",
				damage: 16,
				attackEvery: 1.3,
				range: 1.2,
				school: "physical",
				speed: 6,
				look: "spirit"
			}, 12), buff("dk_drw", { armor: .1 }, 12)],
			description: "Et spøkelsessverd slåss ved siden av deg i 12 sekunder."
		},
		{
			id: "dk_howling",
			name: "Hylende storm",
			level: 0,
			tree: "dk_frost",
			icon: "🌨️",
			cost: { runes: 1 },
			range: 9,
			effects: [aoe({
				at: "target",
				radius: 2.5,
				amount: 22,
				school: "frost",
				slow: 3
			})],
			description: "En iskald storm rundt målet."
		},
		{
			id: "dk_pillar",
			name: "Frostpilaren",
			level: 0,
			tree: "dk_frost",
			icon: "🏛️",
			cooldown: 60,
			offGcd: true,
			range: "self",
			effects: [buff("dk_pillar", {
				damage: .25,
				str: 10
			}, 15)],
			description: "+25 % skade i 15 sekunder."
		},
		{
			id: "dk_scourge",
			name: "Svøpeslag",
			level: 0,
			tree: "dk_unholy",
			icon: "🪦",
			cost: { runes: 1 },
			effects: [strike$1(1.3), dmg(14, "shadow")],
			description: "Våpen og skygge i samme slag."
		},
		{
			id: "dk_gargoyle",
			name: "Kall på gargoyl",
			level: 0,
			tree: "dk_unholy",
			icon: "🦇",
			cost: { runic: 60 },
			cooldown: 180,
			range: "self",
			effects: [summon(ALLIES.gargoyle, 25)],
			description: "En gargoyl skyter skyggekraft på fiendene i 25 sekunder."
		}
	]),
	trees: []
};
var DRUID = {
	id: "druid",
	name: "Druide",
	weapon: "Naturstav",
	resource: "mana",
	formResources: {
		bear: "rage",
		cat: "energy"
	},
	gcd: 1.5,
	maxHp: 95,
	speed: 4.5,
	auto: {
		damage: 7,
		speed: 1,
		range: 7,
		ranged: true,
		look: "bolt",
		school: "nature"
	},
	formAuto: {
		cat: {
			damage: 10,
			speed: .6,
			range: 1.25,
			ranged: false,
			school: "physical"
		},
		bear: {
			damage: 14,
			speed: 1,
			range: 1.25,
			ranged: false,
			school: "physical"
		}
	},
	formMods: {
		bear: {
			armor: .25,
			maxHp: 0
		},
		cat: {
			speed: .15,
			crit: .05
		}
	},
	power: 1.35,
	shield: false,
	description: "Katt, bjørn eller trehugger med stjerner. Bestemmer seg underveis.",
	spells: spells("druid", [
		{
			id: "d_wrath",
			name: "Naturvrede",
			level: 1,
			icon: "🍃",
			cost: { mana: .05 },
			cast: 1.5,
			range: 10,
			forms: ["caster"],
			effects: [bolt("nature", [dmg(30, "nature")], 14)],
			description: "Naturen er sint, og den sikter godt."
		},
		{
			id: "d_moonfire",
			name: "Måneild",
			level: 1,
			icon: "🌙",
			cost: { mana: .05 },
			range: 10,
			forms: ["caster"],
			effects: [dmg(9, "arcane"), dot("d_moonfire", 22, 12, "arcane")],
			description: "Månelys som brenner i 12 sekunder."
		},
		{
			id: "d_rejuv",
			name: "Foryngelse",
			level: 2,
			icon: "🌱",
			cost: { mana: .08 },
			range: "self",
			forms: ["caster"],
			effects: [hot("d_rejuv", .3, 12)],
			description: "Helbreder deg sakte i 12 sekunder."
		},
		{
			id: "d_cat",
			name: "Katteham",
			level: 4,
			icon: "🐈",
			cooldown: 1,
			offGcd: true,
			range: "self",
			effects: [{
				k: "form",
				form: "cat"
			}],
			description: "Bli en kjapp katt med klør. Bruker energi og kombopoeng. Mjau."
		},
		{
			id: "d_claw",
			name: "Klo",
			level: 4,
			icon: "🐾",
			cost: { energy: 40 },
			gain: { combo: 1 },
			forms: ["cat"],
			effects: [strike$1(1.6)],
			description: "Et klor. Gir et kombopoeng."
		},
		{
			id: "d_rip",
			name: "Flerre",
			level: 6,
			icon: "🩸",
			cost: { energy: 30 },
			finisher: true,
			forms: ["cat"],
			effects: [dot("d_rip", 12, 12, "physical")],
			description: "Avslutter: blødning i 12 sekunder, sterkere jo flere kombopoeng."
		},
		{
			id: "d_bear",
			name: "Bjørneham",
			level: 8,
			icon: "🐻",
			cooldown: 1,
			offGcd: true,
			range: "self",
			effects: [{
				k: "form",
				form: "bear"
			}, gain({ rage: 10 })],
			description: "Bli en stor, tykk bjørn som tåler mye. Bruker raseri."
		},
		{
			id: "d_maul",
			name: "Knuse",
			level: 8,
			icon: "🐻",
			cost: { rage: 15 },
			forms: ["bear"],
			effects: [strike$1(1.8)],
			description: "Et bjørneslag."
		},
		{
			id: "d_swipe",
			name: "Feie",
			level: 10,
			icon: "🌀",
			cost: { rage: 15 },
			forms: ["bear"],
			range: "self",
			effects: [aoe({
				at: "self",
				radius: 2,
				weapon: 1,
				school: "physical"
			})],
			description: "Feie labbene rundt deg."
		},
		{
			id: "d_healing_touch",
			name: "Helbredende berøring",
			level: 14,
			icon: "💚",
			cost: { mana: .12 },
			cast: 2.5,
			range: "self",
			forms: ["caster"],
			effects: [heal(.4)],
			description: "Stor helbredelse. Ta deg tid."
		},
		{
			id: "d_roots",
			name: "Slyngrøtter",
			level: 18,
			icon: "🌿",
			cost: { mana: .06 },
			cast: 1.5,
			range: 10,
			forms: ["caster"],
			effects: [control({ root: 5 })],
			description: "Røtter holder målet fast i 5 sekunder."
		},
		{
			id: "d_starfire",
			name: "Stjerneild",
			level: 24,
			icon: "⭐",
			cost: { mana: .1 },
			cast: 3,
			range: 10,
			forms: ["caster"],
			effects: [bolt("arcane", [dmg(58, "arcane")], 14)],
			description: "En stjerne faller på målet. Ganske tregt, veldig vondt."
		},
		{
			id: "d_hurricane",
			name: "Orkan",
			level: 30,
			icon: "🌪️",
			cost: { mana: .14 },
			cast: 5,
			channel: 5,
			cooldown: 20,
			range: 10,
			forms: ["caster"],
			effects: [aoe({
				at: "target",
				radius: 3,
				amount: 12,
				school: "nature",
				slow: 2
			})],
			description: "En orkan rundt målet i 5 sekunder."
		},
		{
			id: "d_dash",
			name: "Spurt",
			level: 40,
			icon: "💨",
			cooldown: 60,
			offGcd: true,
			range: "self",
			effects: [buff("d_dash", { speed: .5 }, 8)],
			description: "+50 % fart i 8 sekunder."
		},
		{
			id: "d_barkskin",
			name: "Barkhud",
			level: 50,
			icon: "🌳",
			cooldown: 60,
			offGcd: true,
			range: "self",
			effects: [buff("d_bark", { armor: .3 }, 12)],
			description: "Huden blir bark: 30 % mindre skade i 12 sekunder."
		},
		{
			id: "d_starfall",
			name: "Stjernefall",
			level: 0,
			tree: "druid_balance",
			icon: "🌠",
			cost: { mana: .14 },
			cooldown: 60,
			range: "self",
			forms: ["caster"],
			effects: [summon(ALLIES.starfall, 10)],
			description: "Stjerner regner ned på fiendene rundt deg i 10 sekunder."
		},
		{
			id: "d_treants",
			name: "Naturens kraft",
			level: 0,
			tree: "druid_balance",
			icon: "🌲",
			cooldown: 120,
			range: "self",
			effects: [summon(ALLIES.treant, 20, 3)],
			description: "Tre trebukker hjelper deg i 20 sekunder."
		},
		{
			id: "d_mangle",
			name: "Lemleste",
			level: 0,
			tree: "druid_feral",
			icon: "🦷",
			cost: { energy: 35 },
			gain: { combo: 1 },
			cooldown: 4,
			forms: ["cat"],
			effects: [strike$1(2.2)],
			description: "Et voldsomt bitt. Gir et kombopoeng."
		},
		{
			id: "d_berserk",
			name: "Berserk",
			level: 0,
			tree: "druid_feral",
			icon: "😾",
			cooldown: 90,
			offGcd: true,
			range: "self",
			effects: [buff("d_berserk", {
				damage: .2,
				attackSpeed: .2
			}, 15), gain({
				energy: 100,
				rage: 50
			})],
			description: "Full energi og +20 % skade og fart i 15 sekunder."
		},
		{
			id: "d_swiftmend",
			name: "Rask leging",
			level: 0,
			tree: "druid_resto",
			icon: "🌸",
			cost: { mana: .08 },
			cooldown: 12,
			range: "self",
			forms: ["caster"],
			effects: [heal(.3)],
			description: "Øyeblikkelig stor helbredelse."
		},
		{
			id: "d_tranquility",
			name: "Ro",
			level: 0,
			tree: "druid_resto",
			icon: "☮️",
			cost: { mana: .15 },
			cast: 4,
			channel: 4,
			cooldown: 120,
			range: "self",
			forms: ["caster"],
			effects: [heal(.15), aoe({
				at: "self",
				radius: 3,
				school: "nature",
				slow: 2
			})],
			description: "Fred og ro: helbreder deg mye og gjør fiendene trege."
		}
	]),
	trees: []
};
var HUNTER = {
	id: "hunter",
	name: "Jeger",
	weapon: "Bue",
	resource: "focus",
	gcd: 1,
	maxHp: 85,
	speed: 4.7,
	auto: {
		damage: 12,
		speed: .8,
		range: 9,
		ranged: true,
		look: "arrow",
		school: "physical"
	},
	power: 1.1,
	shield: false,
	description: "Skyter på avstand mens ulven tar seg av det nære. Fokus kommer av seg selv.",
	spells: spells("hunter", [
		{
			id: "h_arcane",
			name: "Mystisk skudd",
			level: 1,
			icon: "🏹",
			cost: { focus: 25 },
			cooldown: 3,
			range: 10,
			effects: [arrow([dmg(16, "arcane")], "arcane", 22)],
			description: "En pil som glitrer litt. Og gjør vondt."
		},
		{
			id: "h_steady",
			name: "Rolig skudd",
			level: 1,
			icon: "🎯",
			cast: 1.5,
			range: 10,
			gain: { focus: 15 },
			effects: [arrow([strike$1(1.4)])],
			description: "Ta deg tid og sikt. Gir 15 fokus."
		},
		{
			id: "h_pet",
			name: "Kall på ulv",
			level: 2,
			icon: "🐺",
			cooldown: 30,
			range: "self",
			effects: [summon(ALLIES.wolf, 0)],
			description: "Din trofaste ulv. Biter det du skyter på."
		},
		{
			id: "h_serpent",
			name: "Slangestikk",
			level: 4,
			icon: "🐍",
			cost: { focus: 15 },
			range: 10,
			effects: [arrow([dot("h_serpent", 28, 12, "nature")], "nature")],
			description: "Gift som virker i 12 sekunder."
		},
		{
			id: "h_concussive",
			name: "Hjernerystende skudd",
			level: 6,
			icon: "💫",
			cost: { focus: 10 },
			cooldown: 8,
			range: 10,
			effects: [arrow([strike$1(.5), control({ slow: 5 })])],
			description: "Gjør målet svimmelt og tregt i 5 sekunder."
		},
		{
			id: "h_disengage",
			name: "Bakoverhopp",
			level: 8,
			icon: "🤸",
			cooldown: 16,
			offGcd: true,
			range: "self",
			effects: [{
				k: "blink",
				distance: -4
			}],
			description: "Hopp baklengs unna. Jegere liker ikke klemmer."
		},
		{
			id: "h_multi",
			name: "Flerskudd",
			level: 10,
			icon: "🎆",
			cost: { focus: 35 },
			cooldown: 6,
			range: 10,
			effects: [arrow([aoe({
				at: "target",
				radius: 2.3,
				weapon: .9,
				school: "physical"
			})])],
			description: "Mange piler på en gang, rundt målet."
		},
		{
			id: "h_kill_command",
			name: "Drepeordre",
			level: 14,
			icon: "🗯️",
			cost: { focus: 30 },
			cooldown: 6,
			range: 10,
			effects: [dmg(28, "physical")],
			description: "Ulven gjør et ekstra kraftig angrep. Snill ulv."
		},
		{
			id: "h_trap",
			name: "Frysefelle",
			level: 18,
			icon: "🪤",
			cooldown: 25,
			range: 10,
			effects: [aoe({
				at: "target",
				radius: 2,
				amount: 6,
				school: "frost",
				root: 4
			})],
			description: "Fryser fiendene rundt målet fast i 4 sekunder."
		},
		{
			id: "h_rapid",
			name: "Hurtigild",
			level: 24,
			icon: "🔥",
			cooldown: 90,
			offGcd: true,
			range: "self",
			effects: [buff("h_rapid", { attackSpeed: .4 }, 15)],
			description: "+40 % angrepsfart i 15 sekunder."
		},
		{
			id: "h_kill_shot",
			name: "Drapsskudd",
			level: 30,
			icon: "☠️",
			cost: { focus: 10 },
			cooldown: 8,
			range: 10,
			effects: [{
				k: "execute",
				below: .2,
				mult: 3
			}, arrow([strike$1(1.5)])],
			description: "Tredobbel skade på mål under 20 % liv."
		},
		{
			id: "h_volley",
			name: "Pileregn",
			level: 40,
			icon: "🌧️",
			cost: { focus: 40 },
			cast: 4,
			channel: 6,
			cooldown: 30,
			range: 10,
			effects: [aoe({
				at: "target",
				radius: 3,
				weapon: .5,
				school: "physical"
			})],
			description: "Det regner piler rundt målet i 4 sekunder."
		},
		{
			id: "h_deterrence",
			name: "Avskrekking",
			level: 50,
			icon: "🙅",
			cooldown: 120,
			offGcd: true,
			range: "self",
			effects: [buff("h_det", { armor: .5 }, 6)],
			description: "Halv skade i 6 sekunder."
		},
		{
			id: "h_bestial",
			name: "Dyrisk vrede",
			level: 0,
			tree: "hunter_bm",
			icon: "😡",
			cooldown: 60,
			offGcd: true,
			range: "self",
			effects: [buff("h_bestial", { damage: .25 }, 15)],
			description: "Du og ulven blir rasende: +25 % skade i 15 sekunder."
		},
		{
			id: "h_spirit_beast",
			name: "Åndedyr",
			level: 0,
			tree: "hunter_bm",
			icon: "🦁",
			cooldown: 120,
			range: "self",
			effects: [summon(ALLIES.spiritBeast, 25)],
			description: "Et lysende åndedyr slåss for deg i 25 sekunder."
		},
		{
			id: "h_aimed",
			name: "Sikteskudd",
			level: 0,
			tree: "hunter_mm",
			icon: "🔭",
			cost: { focus: 40 },
			cast: 2.5,
			cooldown: 4,
			range: 11,
			effects: [arrow([strike$1(3.2)], "physical", 24)],
			description: "Et langt, rolig skudd som treffer veldig hardt."
		},
		{
			id: "h_trueshot",
			name: "Sannskudd",
			level: 0,
			tree: "hunter_mm",
			icon: "🦅",
			cooldown: 90,
			offGcd: true,
			range: "self",
			effects: [buff("h_true", {
				crit: .25,
				attackSpeed: .2
			}, 15)],
			description: "+25 % kritisk sjanse og +20 % fart i 15 sekunder."
		},
		{
			id: "h_explosive",
			name: "Eksplosivt skudd",
			level: 0,
			tree: "hunter_sv",
			icon: "💣",
			cost: { focus: 25 },
			cooldown: 6,
			range: 10,
			effects: [arrow([
				dmg(14, "fire"),
				dot("h_explosive", 30, 3, "fire", 1),
				aoe({
					at: "target",
					radius: 1.8,
					amount: 10,
					school: "fire"
				})
			], "fire")],
			description: "En pil med krutt i. Smeller tre ganger."
		},
		{
			id: "h_wyvern",
			name: "Wyvernstikk",
			level: 0,
			tree: "hunter_sv",
			icon: "🐉",
			cost: { focus: 10 },
			cooldown: 30,
			range: 10,
			effects: [arrow([control({ stun: 5 }), dot("h_wyvern", 30, 6, "nature")], "nature")],
			description: "Målet sovner i 5 sekunder. Og så blir det kvalm."
		}
	]),
	trees: []
};
var MAGE = {
	id: "mage",
	name: "Magiker",
	weapon: "Tryllestav",
	resource: "mana",
	gcd: 1.5,
	maxHp: 85,
	speed: 4.6,
	auto: {
		damage: 7,
		speed: 1,
		range: 8,
		ranged: true,
		look: "bolt",
		school: "arcane"
	},
	power: 1.5,
	shield: false,
	description: "Ild, is eller lilla greier. Skjør, men alt hun peker på, angrer.",
	spells: spells("mage", [
		{
			id: "m_fireball",
			name: "Ildkule",
			level: 1,
			icon: "🔥",
			cost: { mana: .06 },
			cast: 1.7,
			range: 10,
			effects: [bolt("fire", [dmg(46, "fire"), dot("m_ignite", 8, 4, "fire", 2)], 13)],
			description: "Den klassiske. Brenner litt etterpå."
		},
		{
			id: "m_frostbolt",
			name: "Frostspyd",
			level: 4,
			icon: "❄️",
			cost: { mana: .06 },
			cast: 1.5,
			range: 10,
			effects: [bolt("frost", [dmg(26, "frost"), control({ slow: 4 })], 13)],
			description: "Iskaldt, og målet blir tregt."
		},
		{
			id: "m_missiles",
			name: "Mystiske prosjektiler",
			level: 2,
			icon: "🔮",
			cost: { mana: .07 },
			cast: 2.5,
			channel: 5,
			range: 10,
			effects: [bolt("arcane", [dmg(9, "arcane")], 16)],
			description: "Fem små lilla kuler. Siktes automatisk."
		},
		{
			id: "m_nova",
			name: "Frostring",
			level: 2,
			icon: "🧊",
			cost: { mana: .06 },
			cooldown: 20,
			range: "self",
			effects: [aoe({
				at: "self",
				radius: 2.6,
				amount: 6,
				school: "frost",
				root: 4
			})],
			description: "Fryser alle rundt deg fast i 4 sekunder."
		},
		{
			id: "m_blink",
			name: "Lynsteg",
			level: 8,
			icon: "💫",
			cost: { mana: .03 },
			cooldown: 12,
			offGcd: true,
			range: "self",
			effects: [{
				k: "blink",
				distance: 5
			}],
			description: "Teleporter 5 meter fremover. Ikke gjennom vegger."
		},
		{
			id: "m_fire_blast",
			name: "Ildsprut",
			level: 1,
			icon: "💥",
			cost: { mana: .05 },
			cooldown: 8,
			range: 9,
			effects: [dmg(28, "fire")],
			description: "Øyeblikkelig ild i fjeset."
		},
		{
			id: "m_explosion",
			name: "Mystisk eksplosjon",
			level: 10,
			icon: "🟣",
			cost: { mana: .08 },
			range: "self",
			effects: [aoe({
				at: "self",
				radius: 2.4,
				amount: 14,
				school: "arcane"
			})],
			description: "Alt rundt deg får en lilla overraskelse."
		},
		{
			id: "m_polymorph",
			name: "Forvandling",
			level: 14,
			icon: "🐑",
			cost: { mana: .06 },
			cast: 1.5,
			cooldown: 10,
			range: 9,
			effects: [control({ stun: 8 })],
			description: "Gjør målet om til en sau i 8 sekunder. Virker ikke på sjefer, de er for sure."
		},
		{
			id: "m_blizzard",
			name: "Snøstorm",
			level: 18,
			icon: "🌨️",
			cost: { mana: .12 },
			cast: 6,
			channel: 6,
			cooldown: 15,
			range: 10,
			effects: [aoe({
				at: "target",
				radius: 3,
				amount: 11,
				school: "frost",
				slow: 2
			})],
			description: "En snøstorm rundt målet i 6 sekunder."
		},
		{
			id: "m_ice_barrier",
			name: "Isbarriere",
			level: 24,
			icon: "🧱",
			cost: { mana: .08 },
			cooldown: 25,
			range: "self",
			effects: [absorb(.3, 20)],
			description: "Et skjold av is."
		},
		{
			id: "m_mirror",
			name: "Speilbilder",
			level: 30,
			icon: "🪞",
			cost: { mana: .05 },
			cooldown: 120,
			range: "self",
			effects: [summon(ALLIES.mirror, 20, 3)],
			description: "Tre kopier av deg skyter frostspyder. Ingen av dem rydder rommet sitt."
		},
		{
			id: "m_ice_block",
			name: "Isblokk",
			level: 40,
			icon: "🧊",
			cooldown: 180,
			offGcd: true,
			range: "self",
			effects: [absorb(1.5, 6)],
			description: "Frys deg selv inne. Nesten ingenting kommer gjennom."
		},
		{
			id: "m_meteor",
			name: "Meteor",
			level: 50,
			icon: "☄️",
			cost: { mana: .12 },
			cooldown: 45,
			range: 10,
			effects: [{
				k: "meteor",
				radius: 2.4,
				amount: 70,
				delay: 1.2,
				school: "fire"
			}],
			description: "En meteor lander på målet etter litt. Flytt deg selv."
		},
		{
			id: "m_barrage",
			name: "Mystisk byge",
			level: 0,
			tree: "mage_arcane",
			icon: "🌌",
			cost: { mana: .06 },
			cooldown: 3,
			range: 10,
			effects: [bolt("arcane", [dmg(28, "arcane"), aoe({
				at: "target",
				radius: 1.8,
				amount: 10,
				school: "arcane"
			})], 18)],
			description: "En øyeblikkelig byge av lilla kraft."
		},
		{
			id: "m_arcane_power",
			name: "Mystisk kraft",
			level: 0,
			tree: "mage_arcane",
			icon: "⚜️",
			cooldown: 90,
			offGcd: true,
			range: "self",
			effects: [buff("m_ap", { spellPower: .3 }, 15)],
			description: "+30 % trolldomskraft i 15 sekunder."
		},
		{
			id: "m_pyroblast",
			name: "Pyroblast",
			level: 0,
			tree: "mage_fire",
			icon: "🌞",
			cost: { mana: .1 },
			cast: 3.5,
			cooldown: 4,
			range: 10,
			effects: [bolt("fire", [dmg(80, "fire"), dot("m_pyro", 20, 12, "fire")], 12)],
			description: "En gigantisk ildkule. Tar tid. Verdt det."
		},
		{
			id: "m_combustion",
			name: "Forbrenning",
			level: 0,
			tree: "mage_fire",
			icon: "🔥",
			cooldown: 90,
			offGcd: true,
			range: "self",
			effects: [buff("m_comb", { crit: .5 }, 10)],
			description: "+50 % kritisk sjanse i 10 sekunder."
		},
		{
			id: "m_water_elemental",
			name: "Vannelementar",
			level: 0,
			tree: "mage_frost",
			icon: "💧",
			cooldown: 60,
			range: "self",
			effects: [summon(ALLIES.waterElemental, 45)],
			description: "En vennlig vannklump som skyter frostspyder i 45 sekunder."
		},
		{
			id: "m_frozen_orb",
			name: "Frossen kule",
			level: 0,
			tree: "mage_frost",
			icon: "🔵",
			cost: { mana: .1 },
			cooldown: 45,
			range: 10,
			effects: [bolt("frost", [aoe({
				at: "target",
				radius: 3,
				amount: 40,
				school: "frost",
				slow: 4
			})], 7)],
			description: "En kjempestor iskule ruller mot målet og fryser alt rundt."
		}
	]),
	trees: []
};
var PALADIN = {
	id: "paladin",
	name: "Paladin",
	weapon: "Hammer",
	resource: "mana",
	gcd: 1.5,
	maxHp: 105,
	speed: 4.5,
	auto: {
		damage: 17,
		speed: 1.1,
		range: 1.25,
		ranged: false,
		school: "physical"
	},
	shield: true,
	description: "Hellig hammer, tykk rustning, og alltid et lys å helbrede seg med.",
	spells: spells("paladin", [
		{
			id: "p_crusader",
			name: "Korsfarerslag",
			level: 1,
			icon: "✝️",
			cost: { mana: .05 },
			cooldown: 4,
			effects: [strike$1(1.4, { school: "holy" })],
			description: "Et hellig hammerslag."
		},
		{
			id: "p_judgment",
			name: "Dom",
			level: 1,
			icon: "⚖️",
			cost: { mana: .04 },
			cooldown: 8,
			range: 9,
			effects: [dmg(18, "holy")],
			description: "Dømmer målet på avstand. Ingen ankemulighet."
		},
		{
			id: "p_holy_light",
			name: "Hellig lys",
			level: 2,
			icon: "🌟",
			cost: { mana: .12 },
			cast: 2,
			range: "self",
			effects: [heal(.35)],
			description: "Helbred 35 % av livet ditt. Tar litt tid, men lyset kommer."
		},
		{
			id: "p_consecration",
			name: "Innvielse",
			level: 4,
			icon: "🔆",
			cost: { mana: .08 },
			cooldown: 10,
			range: "self",
			effects: [summon(ALLIES.consecration, 8)],
			description: "Gjør bakken under deg hellig: brenner og bremser fiender i 8 sekunder."
		},
		{
			id: "p_hammer",
			name: "Rettferdighetens hammer",
			level: 6,
			icon: "🔨",
			cost: { mana: .05 },
			cooldown: 30,
			range: 7,
			effects: [dmg(6, "holy"), control({ stun: 4 })],
			description: "Kast hammeren og lam målet i 4 sekunder."
		},
		{
			id: "p_flash",
			name: "Lysglimt",
			level: 8,
			icon: "✨",
			cost: { mana: .1 },
			cast: 1.2,
			range: "self",
			effects: [heal(.18)],
			description: "Rask, liten helbredelse."
		},
		{
			id: "p_exorcism",
			name: "Eksorsisme",
			level: 10,
			icon: "📿",
			cost: { mana: .08 },
			cast: 1.5,
			cooldown: 12,
			range: 9,
			effects: [bolt("holy", [dmg(34, "holy")], 14)],
			description: "Driv ut det onde. Eller i det minste mye av livet dets."
		},
		{
			id: "p_divine_shield",
			name: "Guddommelig skjold",
			level: 14,
			icon: "🫧",
			cost: { mana: .08 },
			cooldown: 180,
			offGcd: true,
			range: "self",
			effects: [absorb(1, 8)],
			description: "Et skjold som tar like mye skade som du har liv. Kalles \"boble\" av kritikere."
		},
		{
			id: "p_seal",
			name: "Rettferdighetens segl",
			level: 18,
			icon: "🔏",
			cost: { mana: .06 },
			cooldown: 30,
			range: "self",
			effects: [buff("p_seal", {
				damage: .12,
				attackSpeed: .1
			}, 30)],
			description: "+12 % skade og +10 % angrepsfart i 30 sekunder."
		},
		{
			id: "p_divine_storm",
			name: "Guddommelig storm",
			level: 24,
			icon: "🌩️",
			cost: { mana: .08 },
			cooldown: 10,
			range: "self",
			effects: [aoe({
				at: "self",
				radius: 2.2,
				weapon: 1.1,
				school: "holy"
			})],
			description: "Hellig hammerstorm rundt deg."
		},
		{
			id: "p_wrath",
			name: "Hevnende vrede",
			level: 40,
			icon: "😇",
			cooldown: 120,
			offGcd: true,
			range: "self",
			effects: [buff("p_wrath", {
				damage: .2,
				spellPower: .2,
				crit: .1
			}, 20)],
			description: "Vinger av lys: +20 % skade i 20 sekunder."
		},
		{
			id: "p_lay_on_hands",
			name: "Håndspåleggelse",
			level: 50,
			icon: "🙌",
			cooldown: 300,
			offGcd: true,
			range: "self",
			effects: [heal(1)],
			description: "Fullt liv. Én gang i blant."
		},
		{
			id: "p_holy_shock",
			name: "Hellig sjokk",
			level: 0,
			tree: "paladin_holy",
			icon: "💥",
			cost: { mana: .07 },
			cooldown: 6,
			range: 9,
			effects: [dmg(22, "holy"), heal(.1)],
			description: "Skader målet og helbreder deg samtidig."
		},
		{
			id: "p_beacon",
			name: "Lysfyr",
			level: 0,
			tree: "paladin_holy",
			icon: "🗼",
			cost: { mana: .15 },
			cooldown: 90,
			range: "self",
			effects: [{
				k: "hot",
				id: "p_beacon",
				fraction: .6,
				seconds: 20,
				every: 2
			}, buff("p_beacon", { spellPower: .15 }, 20)],
			description: "Lyser opp i 20 sekunder: helbreder deg hele tiden og gjør trolldom sterkere."
		},
		{
			id: "p_avenger",
			name: "Hevnerens skjold",
			level: 0,
			tree: "paladin_prot",
			icon: "🥏",
			cost: { mana: .07 },
			cooldown: 12,
			range: 9,
			effects: [bolt("holy", [
				dmg(26, "holy"),
				control({ stun: 1.5 }),
				{
					k: "aoe",
					at: "target",
					radius: 2,
					amount: 12,
					school: "holy"
				}
			], 16)],
			description: "Kast skjoldet: treffer målet, lammer det og spretter til de rundt."
		},
		{
			id: "p_ardent",
			name: "Ivrig forsvarer",
			level: 0,
			tree: "paladin_prot",
			icon: "🛡️",
			cooldown: 120,
			offGcd: true,
			range: "self",
			effects: [buff("p_ardent", { armor: .3 }, 10), absorb(.25, 10)],
			description: "30 % mindre skade og et skjold i 10 sekunder."
		},
		{
			id: "p_verdict",
			name: "Tempelherrens dom",
			level: 0,
			tree: "paladin_ret",
			icon: "⚜️",
			cost: { mana: .07 },
			cooldown: 5,
			effects: [strike$1(2.3, { school: "holy" })],
			description: "Et knusende hellig slag."
		},
		{
			id: "p_ashes",
			name: "Askens kjølvann",
			level: 0,
			tree: "paladin_ret",
			icon: "🔥",
			cost: { mana: .08 },
			cooldown: 30,
			range: "self",
			effects: [aoe({
				at: "self",
				radius: 3.5,
				amount: 30,
				school: "holy",
				stun: 2
			})],
			description: "En bølge av hellig ild som lammer alt rundt deg."
		}
	]),
	trees: []
};
var PRIEST = {
	id: "priest",
	name: "Prest",
	weapon: "Septer",
	resource: "mana",
	gcd: 1.5,
	maxHp: 85,
	speed: 4.5,
	auto: {
		damage: 7,
		speed: 1,
		range: 8,
		ranged: true,
		look: "bolt",
		school: "holy"
	},
	power: 1.5,
	shield: false,
	description: "Lys eller skygge, du velger. Helbreder seg selv og ber pent før hun slår.",
	spells: spells("priest", [
		{
			id: "pr_smite",
			name: "Straff",
			level: 1,
			icon: "☀️",
			cost: { mana: .05 },
			cast: 1.4,
			range: 10,
			effects: [bolt("holy", [dmg(29, "holy")], 15)],
			description: "Hellig straff. Ingen tilgivelse."
		},
		{
			id: "pr_swp",
			name: "Skyggeord: Smerte",
			level: 1,
			icon: "🌑",
			cost: { mana: .05 },
			range: 10,
			effects: [dot("pr_swp", 30, 15, "shadow")],
			description: "Smerte i 15 sekunder. Høres verre ut enn det er. Nei, det er like ille."
		},
		{
			id: "pr_shield",
			name: "Maktord: Skjold",
			level: 2,
			icon: "🛡️",
			cost: { mana: .08 },
			cooldown: 6,
			range: "self",
			effects: [absorb(.25, 15)],
			description: "Et skjold som tar 25 % av livet ditt i skade."
		},
		{
			id: "pr_renew",
			name: "Fornyelse",
			level: 4,
			icon: "🌿",
			cost: { mana: .07 },
			range: "self",
			effects: [hot("pr_renew", .3, 12)],
			description: "Helbreder deg sakte i 12 sekunder."
		},
		{
			id: "pr_mind_blast",
			name: "Sinnssprengning",
			level: 6,
			icon: "🧠",
			cost: { mana: .07 },
			cast: 1.5,
			cooldown: 8,
			range: 10,
			effects: [dmg(36, "shadow")],
			description: "Blås opp tankene til målet. Bokstavelig talt."
		},
		{
			id: "pr_flash",
			name: "Raskt helbred",
			level: 8,
			icon: "✨",
			cost: { mana: .1 },
			cast: 1.5,
			range: "self",
			effects: [heal(.25)],
			description: "Rask helbredelse."
		},
		{
			id: "pr_scream",
			name: "Psykisk skrik",
			level: 10,
			icon: "😱",
			cost: { mana: .06 },
			cooldown: 30,
			range: "self",
			effects: [aoe({
				at: "self",
				radius: 3,
				school: "shadow",
				stun: 3
			})],
			description: "Skrik så alle rundt deg står stive av skrekk i 3 sekunder."
		},
		{
			id: "pr_mind_flay",
			name: "Sinnspisk",
			level: 14,
			icon: "🌀",
			cost: { mana: .06 },
			cast: 3,
			channel: 3,
			range: 10,
			effects: [dmg(13, "shadow"), {
				k: "debuff",
				slow: 1.5
			}],
			description: "Pisker sinnet til målet i 3 sekunder, og gjør det tregt."
		},
		{
			id: "pr_holy_fire",
			name: "Hellig ild",
			level: 18,
			icon: "🔥",
			cost: { mana: .08 },
			cast: 2,
			cooldown: 10,
			range: 10,
			effects: [bolt("holy", [dmg(30, "holy"), dot("pr_holy_fire", 14, 7, "holy")], 15)],
			description: "Ild fra himmelen som brenner en stund."
		},
		{
			id: "pr_greater_heal",
			name: "Stort helbred",
			level: 24,
			icon: "💛",
			cost: { mana: .14 },
			cast: 2.5,
			range: "self",
			effects: [heal(.5)],
			description: "Halve livet tilbake."
		},
		{
			id: "pr_shadowfiend",
			name: "Skyggeånd",
			level: 30,
			icon: "👻",
			cooldown: 120,
			range: "self",
			effects: [summon(ALLIES.shadowfiend, 15), gain({ mana: .3 })],
			description: "En skyggeånd slåss for deg og gir deg 30 % mana."
		},
		{
			id: "pr_nova",
			name: "Hellig nova",
			level: 40,
			icon: "💫",
			cost: { mana: .1 },
			range: "self",
			effects: [aoe({
				at: "self",
				radius: 2.6,
				amount: 16,
				school: "holy"
			}), heal(.06)],
			description: "En bølge av lys rundt deg: skader fiender og helbreder deg."
		},
		{
			id: "pr_dispersion",
			name: "Spredning",
			level: 50,
			icon: "🌫️",
			cooldown: 120,
			offGcd: true,
			range: "self",
			effects: [buff("pr_disp", { armor: .6 }, 6), gain({ mana: .2 })],
			description: "Bli tåke: 60 % mindre skade i 6 sekunder."
		},
		{
			id: "pr_penance",
			name: "Bot",
			level: 0,
			tree: "priest_disc",
			icon: "📿",
			cost: { mana: .08 },
			cooldown: 9,
			cast: 2,
			channel: 3,
			range: 10,
			effects: [dmg(15, "holy"), heal(.04)],
			description: "Tre hellige lysstråler som skader målet og helbreder deg."
		},
		{
			id: "pr_power_infusion",
			name: "Kraftinfusjon",
			level: 0,
			tree: "priest_disc",
			icon: "💪",
			cooldown: 90,
			offGcd: true,
			range: "self",
			effects: [buff("pr_pi", {
				attackSpeed: .25,
				spellPower: .2
			}, 15)],
			description: "Raskere og sterkere trolldom i 15 sekunder."
		},
		{
			id: "pr_guardian",
			name: "Vokterengel",
			level: 0,
			tree: "priest_holy",
			icon: "👼",
			cooldown: 180,
			offGcd: true,
			range: "self",
			effects: [heal(.5), absorb(.5, 8)],
			description: "En engel helbreder deg og holder skjold over deg."
		},
		{
			id: "pr_hymn",
			name: "Guddommelig hymne",
			level: 0,
			tree: "priest_holy",
			icon: "🎶",
			cost: { mana: .12 },
			cast: 4,
			channel: 4,
			cooldown: 90,
			range: "self",
			effects: [heal(.15), aoe({
				at: "self",
				radius: 2.6,
				amount: 10,
				school: "holy"
			})],
			description: "Syng en hymne som helbreder deg og brenner fiender rundt deg."
		},
		{
			id: "pr_vampiric",
			name: "Vampyrberøring",
			level: 0,
			tree: "priest_shadow",
			icon: "🧛",
			cost: { mana: .07 },
			cast: 1.5,
			range: 10,
			effects: [dot("pr_vt", 42, 15, "shadow"), {
				k: "hot",
				id: "pr_vt_heal",
				fraction: .1,
				seconds: 15,
				every: 3
			}],
			description: "Suger livet ut av målet i 15 sekunder, og gir deg litt av det."
		},
		{
			id: "pr_void",
			name: "Tomromsutbrudd",
			level: 0,
			tree: "priest_shadow",
			icon: "🕳️",
			cooldown: 90,
			range: 10,
			effects: [
				dmg(40, "shadow"),
				aoe({
					at: "target",
					radius: 2.5,
					amount: 20,
					school: "shadow"
				}),
				buff("pr_void", { spellPower: .25 }, 15)
			],
			description: "Tomrommet bryter ut: stor skade og sterkere skygger i 15 sekunder."
		}
	]),
	trees: []
};
var ROGUE = {
	id: "rogue",
	name: "Tyv",
	weapon: "Dolker",
	resource: "energy",
	gcd: 1,
	maxHp: 85,
	speed: 4.8,
	auto: {
		damage: 9,
		speed: .55,
		range: 1.25,
		ranged: false,
		school: "physical",
		dual: true
	},
	power: 1.3,
	shield: false,
	description: "Bygger kombopoeng og bruker dem på én stor finale. Har aldri betalt for noe.",
	spells: spells("rogue", [
		{
			id: "r_sinister",
			name: "Lumsk stikk",
			level: 1,
			icon: "🗡️",
			cost: { energy: 40 },
			gain: { combo: 1 },
			effects: [strike$1(1.5, { flat: 3 })],
			description: "Et lumskt stikk. Gir et kombopoeng."
		},
		{
			id: "r_eviscerate",
			name: "Sprette opp",
			level: 1,
			icon: "🔪",
			cost: { energy: 35 },
			finisher: true,
			effects: [strike$1(.8, { flat: 3 })],
			description: "Avslutter: bruker alle kombopoeng. Fem poeng = fem ganger så vondt."
		},
		{
			id: "r_snd",
			name: "Skjær og kutt",
			level: 2,
			icon: "✂️",
			cost: { energy: 25 },
			finisher: true,
			range: "self",
			effects: [buff("r_snd", { attackSpeed: .3 }, 18)],
			description: "Avslutter: +30 % angrepsfart i 18 sekunder."
		},
		{
			id: "r_gouge",
			name: "Øyestikk",
			level: 4,
			icon: "👁️",
			cost: { energy: 45 },
			cooldown: 10,
			gain: { combo: 1 },
			effects: [strike$1(.5), control({ stun: 3 })],
			description: "Målet står stille i 3 sekunder og lurer på hva som skjedde."
		},
		{
			id: "r_sprint",
			name: "Sprint",
			level: 6,
			icon: "🏃",
			cooldown: 45,
			offGcd: true,
			range: "self",
			effects: [buff("r_sprint", { speed: .6 }, 8)],
			description: "+60 % fart i 8 sekunder."
		},
		{
			id: "r_rupture",
			name: "Blødende sår",
			level: 8,
			icon: "🩸",
			cost: { energy: 25 },
			finisher: true,
			effects: [dot("r_rupture", 14, 12, "physical", 2)],
			description: "Avslutter: blødning i 12 sekunder."
		},
		{
			id: "r_evasion",
			name: "Unnvikelse",
			level: 10,
			icon: "💨",
			cooldown: 90,
			offGcd: true,
			range: "self",
			effects: [buff("r_evasion", { armor: .45 }, 10)],
			description: "Unngå nesten alt i 10 sekunder."
		},
		{
			id: "r_shadowstep",
			name: "Skyggesteg",
			level: 14,
			icon: "👣",
			cooldown: 20,
			offGcd: true,
			range: 9,
			effects: [{ k: "charge" }],
			description: "Steg gjennom skyggene rett bak målet."
		},
		{
			id: "r_fan",
			name: "Knivvifte",
			level: 18,
			icon: "🌸",
			cost: { energy: 50 },
			gain: { combo: 1 },
			range: "self",
			effects: [aoe({
				at: "self",
				radius: 2.4,
				weapon: 1,
				school: "physical",
				slow: 4
			})],
			description: "Kast giftige kniver i alle retninger. De som treffes, løper sakte i 4 sekunder."
		},
		{
			id: "r_kidney",
			name: "Nyreslag",
			level: 24,
			icon: "👊",
			cost: { energy: 25 },
			finisher: true,
			cooldown: 20,
			effects: [strike$1(.3), control({ stun: 4 })],
			description: "Avslutter: målet står stille i 4 sekunder."
		},
		{
			id: "r_poison",
			name: "Dødelig gift",
			level: 30,
			icon: "🧪",
			cooldown: 30,
			range: "self",
			effects: [buff("r_poison", { damage: .12 }, 30)],
			description: "Smør gift på dolkene: +12 % skade i 30 sekunder."
		},
		{
			id: "r_vanish",
			name: "Forsvinne",
			level: 40,
			icon: "🫥",
			cooldown: 120,
			offGcd: true,
			range: "self",
			effects: [buff("r_vanish", { armor: .75 }, 3), buff("r_vanish_crit", { crit: .5 }, 5)],
			description: "Borte! Nesten ingen skade i 3 sekunder, og neste stikk blir ofte kritisk."
		},
		{
			id: "r_cloak",
			name: "Skyggekappe",
			level: 50,
			icon: "🧥",
			cooldown: 90,
			offGcd: true,
			range: "self",
			effects: [{
				k: "absorb",
				fraction: .4,
				seconds: 5
			}],
			description: "Kappa tar imot slag i 5 sekunder."
		},
		{
			id: "r_mutilate",
			name: "Lemlesting",
			level: 0,
			tree: "rogue_assa",
			icon: "🗡️",
			cost: { energy: 50 },
			gain: { combo: 2 },
			effects: [strike$1(2.1)],
			description: "To dolker på en gang. Gir to kombopoeng."
		},
		{
			id: "r_vendetta",
			name: "Vendetta",
			level: 0,
			tree: "rogue_assa",
			icon: "🎭",
			cooldown: 90,
			offGcd: true,
			range: "self",
			effects: [buff("r_vendetta", { damage: .3 }, 15)],
			description: "Det er personlig nå: +30 % skade i 15 sekunder."
		},
		{
			id: "r_flurry",
			name: "Klingevirvel",
			level: 0,
			tree: "rogue_outlaw",
			icon: "🌀",
			cost: { energy: 25 },
			cooldown: 25,
			range: "self",
			effects: [buff("r_flurry", { attackSpeed: .2 }, 12), aoe({
				at: "self",
				radius: 2,
				weapon: 1.2,
				school: "physical"
			})],
			description: "Snurr med dolkene og bli raskere."
		},
		{
			id: "r_killing_spree",
			name: "Drapsrus",
			level: 0,
			tree: "rogue_outlaw",
			icon: "⚡",
			cooldown: 90,
			cast: 2,
			channel: 6,
			mobile: true,
			effects: [strike$1(1.2)],
			description: "Seks lynraske stikk på to sekunder."
		},
		{
			id: "r_hemorrhage",
			name: "Blødning",
			level: 0,
			tree: "rogue_sub",
			icon: "💉",
			cost: { energy: 30 },
			gain: { combo: 1 },
			effects: [strike$1(1.3), dot("r_hemo", 12, 9, "physical")],
			description: "Et stikk som blør. Gir et kombopoeng."
		},
		{
			id: "r_shadow_dance",
			name: "Skyggedans",
			level: 0,
			tree: "rogue_sub",
			icon: "💃",
			cooldown: 60,
			offGcd: true,
			range: "self",
			effects: [buff("r_dance", {
				crit: .4,
				damage: .15
			}, 8)],
			description: "Dans i skyggene: +40 % kritisk sjanse i 8 sekunder."
		}
	]),
	trees: []
};
var SHAMAN = {
	id: "shaman",
	name: "Sjaman",
	weapon: "Øks",
	resource: "mana",
	gcd: 1.5,
	maxHp: 100,
	speed: 4.5,
	auto: {
		damage: 16,
		speed: 1,
		range: 1.25,
		ranged: false,
		school: "physical"
	},
	power: 1.2,
	shield: true,
	description: "Lyn, lava og totemer. Snakker med elementene, og noen ganger svarer de.",
	spells: spells("shaman", [
		{
			id: "s_lightning",
			name: "Lynnedslag",
			level: 1,
			icon: "⚡",
			cost: { mana: .06 },
			cast: 1.6,
			range: 10,
			effects: [bolt("nature", [dmg(32, "nature")], 18)],
			description: "Et lyn rett i målet. Håret ditt reiser seg litt."
		},
		{
			id: "s_earth_shock",
			name: "Jordsjokk",
			level: 1,
			icon: "🪨",
			cost: { mana: .05 },
			cooldown: 6,
			range: 9,
			effects: [dmg(18, "nature")],
			description: "Rist bakken under målet. Øyeblikkelig."
		},
		{
			id: "s_healing_wave",
			name: "Helbredende bølge",
			level: 2,
			icon: "🌊",
			cost: { mana: .12 },
			cast: 2,
			range: "self",
			effects: [heal(.33)],
			description: "En bølge av liv. Litt våt."
		},
		{
			id: "s_flame_shock",
			name: "Flammesjokk",
			level: 4,
			icon: "🔥",
			cost: { mana: .05 },
			cooldown: 6,
			range: 9,
			effects: [dmg(8, "fire"), dot("s_flame_shock", 24, 12, "fire")],
			description: "Setter fyr på målet i 12 sekunder."
		},
		{
			id: "s_searing",
			name: "Brennende totem",
			level: 6,
			icon: "🗿",
			cost: { mana: .05 },
			cooldown: 10,
			range: "self",
			effects: [summon(ALLIES.searingTotem, 20)],
			description: "En totem som skyter ild på fiendene i 20 sekunder."
		},
		{
			id: "s_lightning_shield",
			name: "Lynskjold",
			level: 8,
			icon: "🔵",
			cost: { mana: .06 },
			cooldown: 20,
			range: "self",
			effects: [absorb(.15, 15)],
			description: "Kulelyn rundt deg som tar imot slag."
		},
		{
			id: "s_frost_shock",
			name: "Frostsjokk",
			level: 10,
			icon: "❄️",
			cost: { mana: .05 },
			cooldown: 6,
			range: 9,
			effects: [dmg(14, "frost"), control({ slow: 5 })],
			description: "Skade og et tregt mål."
		},
		{
			id: "s_chain",
			name: "Kjedelyn",
			level: 14,
			icon: "🔗",
			cost: { mana: .1 },
			cast: 2,
			cooldown: 6,
			range: 10,
			effects: [bolt("nature", [dmg(24, "nature"), {
				k: "aoe",
				at: "target",
				radius: 2.5,
				amount: 14,
				school: "nature"
			}], 18)],
			description: "Et lyn som hopper videre til fiendene rundt målet."
		},
		{
			id: "s_healing_totem",
			name: "Helbredende totem",
			level: 18,
			icon: "💧",
			cost: { mana: .06 },
			cooldown: 30,
			range: "self",
			effects: [summon(ALLIES.healingTotem, 15)],
			description: "Helbreder deg når du står nær den."
		},
		{
			id: "s_earthbind",
			name: "Jordbindingstotem",
			level: 24,
			icon: "🌍",
			cost: { mana: .04 },
			cooldown: 30,
			range: "self",
			effects: [summon(ALLIES.earthbind, 15)],
			description: "Gjør fiender rundt totemen trege."
		},
		{
			id: "s_magma",
			name: "Magmatotem",
			level: 30,
			icon: "🌋",
			cost: { mana: .07 },
			cooldown: 15,
			range: "self",
			effects: [summon(ALLIES.magma, 12)],
			description: "Spruter lava på alt som kommer nær."
		},
		{
			id: "s_bloodlust",
			name: "Blodtørst",
			level: 40,
			icon: "🥁",
			cooldown: 300,
			offGcd: true,
			range: "self",
			effects: [buff("s_bloodlust", { attackSpeed: .3 }, 40)],
			description: "+30 % fart på alt i 40 sekunder. Trommene slår."
		},
		{
			id: "s_fire_elemental",
			name: "Ildelementar",
			level: 50,
			icon: "👺",
			cost: { mana: .1 },
			cooldown: 180,
			range: "self",
			effects: [summon(ALLIES.fireElemental, 30)],
			description: "En brennende hjelper i 30 sekunder."
		},
		{
			id: "s_lava_burst",
			name: "Lavautbrudd",
			level: 0,
			tree: "shaman_elem",
			icon: "🌋",
			cost: { mana: .08 },
			cast: 2,
			cooldown: 8,
			range: 10,
			effects: [bolt("fire", [dmg(48, "fire")], 16)],
			description: "Et utbrudd av lava. Varmt."
		},
		{
			id: "s_earthquake",
			name: "Jordskjelv",
			level: 0,
			tree: "shaman_elem",
			icon: "🫨",
			cost: { mana: .12 },
			cooldown: 25,
			range: 10,
			cast: 4,
			channel: 4,
			effects: [aoe({
				at: "target",
				radius: 3,
				amount: 16,
				school: "nature",
				stun: .5
			})],
			description: "Rist rommet rundt målet i 4 sekunder."
		},
		{
			id: "s_stormstrike",
			name: "Stormslag",
			level: 0,
			tree: "shaman_enh",
			icon: "🌩️",
			cost: { mana: .05 },
			cooldown: 7,
			effects: [strike$1(1.6, { school: "nature" }), buff("s_storm", { spellPower: .2 }, 8)],
			description: "Et elektrisk økseslag som gjør neste trolldom sterkere."
		},
		{
			id: "s_feral_spirit",
			name: "Villånd",
			level: 0,
			tree: "shaman_enh",
			icon: "🐺",
			cooldown: 90,
			range: "self",
			effects: [summon(ALLIES.spiritWolf, 20, 2)],
			description: "To åndeulver slåss for deg i 20 sekunder."
		},
		{
			id: "s_riptide",
			name: "Strømkantring",
			level: 0,
			tree: "shaman_resto",
			icon: "🌀",
			cost: { mana: .07 },
			cooldown: 6,
			range: "self",
			effects: [heal(.12), hot("s_riptide", .2, 12)],
			description: "Øyeblikkelig helbredelse og mer over tid."
		},
		{
			id: "s_healing_rain",
			name: "Helbredende regn",
			level: 0,
			tree: "shaman_resto",
			icon: "🌧️",
			cost: { mana: .12 },
			cooldown: 30,
			range: "self",
			cast: 1.5,
			effects: [summon(ALLIES.healingRain, 10)],
			description: "Et lite regnvær som helbreder deg når du står i det."
		}
	]),
	trees: []
};
var WARLOCK = {
	id: "warlock",
	name: "Heksemester",
	weapon: "Svartebok",
	resource: "mana",
	gcd: 1.5,
	maxHp: 88,
	speed: 4.5,
	auto: {
		damage: 7,
		speed: 1,
		range: 8,
		ranged: true,
		look: "bolt",
		school: "shadow"
	},
	procs: [{
		on: "kill",
		chance: .5,
		effect: {
			k: "gain",
			gain: { shards: 1 }
		}
	}],
	power: 1.6,
	shield: false,
	description: "Plager, demoner og sjelesplinter. Leser i boka si på bussen.",
	spells: spells("warlock", [
		{
			id: "wl_shadow_bolt",
			name: "Skyggebolt",
			level: 1,
			icon: "🟣",
			cost: { mana: .06 },
			cast: 1.7,
			range: 10,
			effects: [bolt("shadow", [dmg(46, "shadow")], 12)],
			description: "En bolt av ren skygge."
		},
		{
			id: "wl_corruption",
			name: "Fordervelse",
			level: 1,
			icon: "🦠",
			cost: { mana: .05 },
			range: 10,
			effects: [dot("wl_corruption", 44, 18, "shadow")],
			description: "Råtner målet innenfra i 18 sekunder."
		},
		{
			id: "wl_imp",
			name: "Kall på imp",
			level: 2,
			icon: "😈",
			cooldown: 30,
			range: "self",
			effects: [summon(ALLIES.imp, 0)],
			description: "En frekk liten imp som kaster ildkuler. Vil ikke ta på seg sko."
		},
		{
			id: "wl_immolate",
			name: "Brenne",
			level: 4,
			icon: "🔥",
			cost: { mana: .06 },
			cast: 1.5,
			range: 10,
			effects: [dmg(12, "fire"), dot("wl_immolate", 28, 15, "fire")],
			description: "Tenner på målet."
		},
		{
			id: "wl_drain_life",
			name: "Livssug",
			level: 6,
			icon: "🩸",
			cost: { mana: .07 },
			cast: 4,
			channel: 4,
			range: 10,
			effects: [dmg(9, "shadow"), heal(.04)],
			description: "Sug liv fra målet til deg selv."
		},
		{
			id: "wl_life_tap",
			name: "Livstapping",
			level: 8,
			icon: "💉",
			cooldown: 3,
			offGcd: true,
			range: "self",
			effects: [{
				k: "selfDamage",
				fraction: .1
			}, gain({ mana: .2 })],
			description: "Bytt 10 % liv mot 20 % mana. Gode tilbud skal man ta."
		},
		{
			id: "wl_fear",
			name: "Frykt",
			level: 10,
			icon: "👻",
			cost: { mana: .05 },
			cast: 1.5,
			cooldown: 15,
			range: 9,
			effects: [control({ stun: 6 })],
			description: "Målet blir så redd at det står stille i 6 sekunder."
		},
		{
			id: "wl_voidwalker",
			name: "Kall på tomromsvandrer",
			level: 14,
			icon: "🌌",
			cooldown: 30,
			range: "self",
			effects: [summon(ALLIES.voidwalker, 0)],
			description: "En stor blå demon som slåss tett på. Sier aldri noe."
		},
		{
			id: "wl_drain_soul",
			name: "Sjelesug",
			level: 18,
			icon: "👤",
			cost: { mana: .06 },
			cast: 3,
			channel: 3,
			range: 10,
			gain: { shards: 1 },
			effects: [{
				k: "execute",
				below: .25,
				mult: 2
			}, dmg(11, "shadow")],
			description: "Sug ut sjelen: gir en sjelesplint, og gjør mer skade på svake mål."
		},
		{
			id: "wl_rain",
			name: "Ildregn",
			level: 24,
			icon: "🌋",
			cost: { mana: .12 },
			cast: 6,
			channel: 6,
			cooldown: 15,
			range: 10,
			effects: [aoe({
				at: "target",
				radius: 3,
				amount: 11,
				school: "fire",
				slow: 2
			})],
			description: "Det regner ild rundt målet i 6 sekunder, og bakken blir så varm at alle løper sakte."
		},
		{
			id: "wl_soul_fire",
			name: "Sjeleild",
			level: 30,
			icon: "🔥",
			cost: {
				mana: .06,
				shards: 1
			},
			cast: 2.5,
			range: 10,
			effects: [bolt("fire", [dmg(80, "fire")], 14)],
			description: "Brenn en sjelesplint for en enorm ildkule."
		},
		{
			id: "wl_shield",
			name: "Mørk pakt",
			level: 40,
			icon: "🛡️",
			cooldown: 60,
			offGcd: true,
			range: "self",
			effects: [{
				k: "absorb",
				fraction: .35,
				seconds: 10
			}],
			description: "En demon gir deg et skjold. Ingen spør hva det kostet."
		},
		{
			id: "wl_infernal",
			name: "Kall på infernal",
			level: 50,
			icon: "☄️",
			cost: {
				mana: .1,
				shards: 1
			},
			cooldown: 180,
			range: 10,
			effects: [aoe({
				at: "target",
				radius: 2.5,
				amount: 30,
				school: "fire",
				stun: 2
			}), summon(ALLIES.infernal, 30)],
			description: "En brennende kjempe faller ned fra himmelen og slåss i 30 sekunder."
		},
		{
			id: "wl_unstable",
			name: "Ustabil plage",
			level: 0,
			tree: "warlock_aff",
			icon: "🧪",
			cost: { mana: .07 },
			cast: 1.5,
			range: 10,
			effects: [dot("wl_ua", 60, 12, "shadow", 2)],
			description: "En voldsom plage som virker i 12 sekunder."
		},
		{
			id: "wl_haunt",
			name: "Hjemsøke",
			level: 0,
			tree: "warlock_aff",
			icon: "👻",
			cost: { mana: .06 },
			cast: 1.5,
			cooldown: 8,
			range: 10,
			effects: [bolt("shadow", [dmg(30, "shadow"), buff("wl_haunt", { spellPower: .15 }, 10)], 9)],
			description: "En ånd hjemsøker målet: skade og sterkere plager i 10 sekunder."
		},
		{
			id: "wl_felguard",
			name: "Kall på fryktvokter",
			level: 0,
			tree: "warlock_demo",
			icon: "👹",
			cooldown: 30,
			range: "self",
			effects: [summon(ALLIES.felguard, 0)],
			description: "En diger demon med øks. Den beste kjæledyret du aldri ville ha."
		},
		{
			id: "wl_meta",
			name: "Metamorfose",
			level: 0,
			tree: "warlock_demo",
			icon: "🦇",
			cooldown: 120,
			offGcd: true,
			range: "self",
			effects: [buff("wl_meta", {
				spellPower: .3,
				armor: .2,
				maxHp: 0
			}, 20)],
			description: "Bli en demon selv i 20 sekunder: sterkere og tøffere."
		},
		{
			id: "wl_conflagrate",
			name: "Flammebrann",
			level: 0,
			tree: "warlock_destro",
			icon: "🎇",
			cost: { mana: .06 },
			cooldown: 8,
			range: 10,
			gain: { shards: 1 },
			effects: [dmg(32, "fire")],
			description: "Øyeblikkelig ild. Gir en sjelesplint."
		},
		{
			id: "wl_chaos_bolt",
			name: "Kaosbolt",
			level: 0,
			tree: "warlock_destro",
			icon: "💥",
			cost: {
				mana: .08,
				shards: 1
			},
			cast: 2.5,
			range: 10,
			effects: [bolt("fire", [dmg(110, "fire")], 11)],
			description: "Ren kaos i boltform. Treffer alltid hardt."
		}
	]),
	trees: []
};
var WARRIOR = {
	id: "warrior",
	name: "Kriger",
	weapon: "Sverd",
	resource: "rage",
	gcd: 1,
	maxHp: 110,
	speed: 4.5,
	auto: {
		damage: 15,
		speed: .9,
		range: 1.25,
		ranged: false,
		school: "physical"
	},
	shield: true,
	description: "Bygger raseri ved å slå og bli slått. Jo surere, jo farligere.",
	spells: spells("warrior", [
		{
			id: "w_heroic",
			name: "Heltehogg",
			level: 1,
			icon: "⚔️",
			cost: { rage: 15 },
			effects: [strike$1(1.5, { flat: 4 })],
			description: "Et kraftig hogg. Gjør mer skade enn det ser ut som, og ser veldig farlig ut."
		},
		{
			id: "w_charge",
			name: "Stormløp",
			level: 1,
			icon: "🐂",
			gain: { rage: 20 },
			cooldown: 12,
			offGcd: true,
			range: 9,
			effects: [{
				k: "charge",
				stun: 1
			}],
			description: "Løp rett på målet og lam det i et sekund. Gir 20 raseri. Dørstokker teller ikke."
		},
		{
			id: "w_rend",
			name: "Flenge",
			level: 2,
			icon: "🩸",
			cost: { rage: 10 },
			effects: [{
				k: "dot",
				id: "w_rend",
				amount: 24,
				seconds: 9,
				every: 3,
				school: "physical"
			}],
			description: "Et stygt kutt som blør i 9 sekunder."
		},
		{
			id: "w_thunder",
			name: "Tordenbrak",
			level: 4,
			icon: "⚡",
			cost: { rage: 15 },
			cooldown: 6,
			range: "self",
			effects: [aoe({
				at: "self",
				radius: 2.3,
				amount: 8,
				weapon: .4,
				school: "physical",
				slow: 3
			})],
			description: "Slå i bakken så alle rundt deg får skade og blir trege."
		},
		{
			id: "w_victory",
			name: "Seiersrus",
			level: 6,
			icon: "🏆",
			cooldown: 20,
			effects: [strike$1(1), heal(.18)],
			description: "Et hogg som gir deg 18 % liv tilbake. Seieren smaker bedre enn drikken."
		},
		{
			id: "w_shout",
			name: "Kampbrøl",
			level: 8,
			icon: "📣",
			cooldown: 30,
			range: "self",
			gain: { rage: 15 },
			effects: [buff("w_shout", { damage: .1 }, 30)],
			description: "+10 % skade i 30 sekunder og 15 raseri. Naboene klager."
		},
		{
			id: "w_execute",
			name: "Henrettelse",
			level: 10,
			icon: "🪓",
			cost: { rage: 20 },
			effects: [{
				k: "execute",
				below: .25,
				mult: 3
			}, strike$1(1.2)],
			description: "Tredobbel skade på mål under 25 % liv."
		},
		{
			id: "w_whirlwind",
			name: "Virvelvind",
			level: 14,
			icon: "🌪️",
			cost: { rage: 25 },
			cooldown: 8,
			range: "self",
			effects: [aoe({
				at: "self",
				radius: 2.1,
				weapon: 1.2,
				school: "physical"
			})],
			description: "Snurr rundt og hogg alt i nærheten. Ikke spis rett før."
		},
		{
			id: "w_block",
			name: "Skjoldblokk",
			level: 18,
			icon: "🛡️",
			cost: { rage: 10 },
			cooldown: 14,
			offGcd: true,
			range: "self",
			effects: [absorb(.15, 6)],
			description: "Ta imot slagene med skjoldet: et skjold som tar 15 % av livet ditt i skade."
		},
		{
			id: "w_hamstring",
			name: "Haseneskutt",
			level: 24,
			icon: "🦵",
			cost: { rage: 10 },
			effects: [strike$1(.4), control({ slow: 6 })],
			description: "Gjør målet tregt i 6 sekunder. Feigt, men effektivt."
		},
		{
			id: "w_cleave",
			name: "Kløyve",
			level: 30,
			icon: "🔪",
			cost: { rage: 20 },
			effects: [strike$1(1.3, { cleave: 2 })],
			description: "Treffer målet og to til ved siden av."
		},
		{
			id: "w_recklessness",
			name: "Hensynsløshet",
			level: 40,
			icon: "😤",
			cooldown: 90,
			offGcd: true,
			range: "self",
			effects: [buff("w_reck", {
				crit: .3,
				damage: .1
			}, 12)],
			description: "+30 % kritisk sjanse i 12 sekunder. Mamma ser bort."
		},
		{
			id: "w_intimidate",
			name: "Skremmende brøl",
			level: 50,
			icon: "😱",
			cost: { rage: 10 },
			cooldown: 35,
			range: "self",
			effects: [aoe({
				at: "self",
				radius: 3,
				school: "physical",
				stun: 2.5
			})],
			description: "Brøl så høyt at fiendene rundt deg står stille i 2,5 sekunder."
		},
		{
			id: "w_mortal",
			name: "Dødelig slag",
			level: 0,
			tree: "warrior_arms",
			icon: "💀",
			cost: { rage: 25 },
			cooldown: 6,
			effects: [strike$1(2.4)],
			description: "Et enormt slag med våpenet."
		},
		{
			id: "w_bladestorm",
			name: "Klingestorm",
			level: 0,
			tree: "warrior_arms",
			icon: "🌀",
			cooldown: 60,
			range: "self",
			cast: 4,
			channel: 8,
			mobile: true,
			effects: [aoe({
				at: "self",
				radius: 2.3,
				weapon: .9,
				school: "physical"
			})],
			description: "Bli en storm av stål i 4 sekunder. Du kan gå mens du snurrer."
		},
		{
			id: "w_bloodthirst",
			name: "Blodtørst",
			level: 0,
			tree: "warrior_fury",
			icon: "🧛",
			cost: { rage: 20 },
			cooldown: 4,
			effects: [strike$1(1.5), heal(.03)],
			description: "Et raskt slag som gir deg litt liv tilbake."
		},
		{
			id: "w_rampage",
			name: "Amok",
			level: 0,
			tree: "warrior_fury",
			icon: "👹",
			cooldown: 45,
			offGcd: true,
			range: "self",
			effects: [buff("w_rampage", {
				attackSpeed: .3,
				damage: .15
			}, 15), gain({ rage: 30 })],
			description: "+30 % angrepsfart og +15 % skade i 15 sekunder."
		},
		{
			id: "w_shield_slam",
			name: "Skjoldsmell",
			level: 0,
			tree: "warrior_prot",
			icon: "🔰",
			cost: { rage: 15 },
			cooldown: 6,
			effects: [strike$1(1.8), control({ stun: .8 })],
			description: "Smell skjoldet i fjeset på målet."
		},
		{
			id: "w_last_stand",
			name: "Siste skanse",
			level: 0,
			tree: "warrior_prot",
			icon: "🏰",
			cooldown: 120,
			offGcd: true,
			range: "self",
			effects: [
				heal(.3),
				absorb(.2, 10),
				buff("w_last", { armor: .15 }, 10)
			],
			description: "Få 30 % liv, et skjold og mindre skade i 10 sekunder."
		}
	]),
	trees: []
};
// src/core/classes/talents/deathknight.ts
var DEATHKNIGHT_TREES = [
	tree("dk_blood", "Blod", "🩸", "Stjeler liv med hvert slag. Vanskelig å drepe, irriterende å møte.", [
		[
			1,
			1,
			5,
			"db_butcher",
			"Slakter",
			"🔪",
			proc("kill", .2, gain({ runic: 10 })),
			"Når noe dør, kan du få runekraft."
		],
		[
			1,
			2,
			5,
			"db_subversion",
			"Undergraving",
			"🗡️",
			stat({ crit: .01 }),
			"+1 % kritisk sjanse per poeng."
		],
		[
			2,
			1,
			3,
			"db_blade_barrier",
			"Klingebarriere",
			"🛡️",
			stat({ armor: .015 }),
			"Mindre skade."
		],
		[
			2,
			2,
			2,
			"db_boil",
			"Kokende blod",
			"♨️",
			boost("dk_blood_boil", { damage: .15 }),
			"Blodkoking gjør mer skade."
		],
		[
			2,
			3,
			3,
			"db_bladed",
			"Skarpe runer",
			"🔤",
			boost(["dk_plague", "dk_death_strike"], { damage: .06 }),
			"Pestslag og Dødsslag treffer hardere."
		],
		[
			3,
			1,
			5,
			"db_vampiric",
			"Vampyrblod",
			"🧛",
			stat({ lifesteal: .01 }),
			"Stjel 1 % av skaden som liv, per poeng."
		],
		[
			3,
			3,
			3,
			"db_veteran",
			"Veteran",
			"🎖️",
			stat({ health: .02 }),
			"+2 % liv per poeng."
		],
		[
			4,
			2,
			3,
			"db_death_strike",
			"Bedre dødsslag",
			"⚰️",
			boost("dk_death_strike", { damage: .1 }),
			"Dødsslag treffer hardere (og helbreder like godt).",
			"db_vampiric"
		],
		[
			4,
			3,
			2,
			"db_ams",
			"Tykt skall",
			"🟢",
			boost("dk_ams", { cooldown: .15 }),
			"Antimagisk skall er klart oftere."
		],
		[
			5,
			1,
			2,
			"db_rune_tap",
			"Runetapping",
			"💉",
			proc("hurt", .05, heal(.06)),
			"Når du blir truffet, kan runene helbrede deg."
		],
		[
			5,
			2,
			1,
			"db_heart_strike",
			"Hjerteslag",
			"❤️‍🔥",
			grant("dk_heart_strike"),
			"Lærer deg Hjerteslag: treffer målet og to til."
		],
		[
			5,
			3,
			3,
			"db_bloodworms",
			"Blodormer",
			"🪱",
			proc("auto", .04, heal(.03)),
			"Vanlige slag kan gi deg litt liv."
		],
		[
			6,
			2,
			3,
			"db_imp_heart",
			"Sterkere hjerte",
			"💓",
			boost("dk_heart_strike", { damage: .1 }),
			"Hjerteslag treffer hardere.",
			"db_heart_strike"
		],
		[
			6,
			4,
			2,
			"db_will",
			"De dødes vilje",
			"💀",
			boost("dk_icebound", { cooldown: .15 }),
			"Isbundet styrke er klar oftere."
		],
		[
			7,
			1,
			3,
			"db_spell_deflect",
			"Avvisning",
			"🔰",
			stat({ armor: .01 }),
			"Enda mindre skade."
		],
		[
			7,
			3,
			2,
			"db_mark",
			"Blodmerket",
			"🎯",
			boost("dk_coil", { damage: .15 }),
			"Dødsspiral gjør mer skade."
		],
		[
			8,
			2,
			3,
			"db_vendetta",
			"Blodhevn",
			"😈",
			proc("kill", .5, heal(.06)),
			"Når noe dør, kan du få liv tilbake."
		],
		[
			8,
			4,
			2,
			"db_rune_mastery",
			"Runemester",
			"🔣",
			stat({ attackSpeed: .02 }),
			"Runene kommer litt fortere tilbake."
		],
		[
			9,
			2,
			3,
			"db_dancing",
			"Danselærer",
			"💃",
			boost("dk_rune_weapon", { cooldown: .1 }),
			"Dansende runevåpen er klart oftere.",
			"db_vendetta"
		],
		[
			10,
			2,
			1,
			"db_rune_weapon",
			"Dansende runevåpen",
			"🗡️",
			grant("dk_rune_weapon"),
			"Lærer deg Dansende runevåpen: et spøkelsessverd slåss ved siden av deg.",
			"db_dancing"
		]
	]),
	tree("dk_frost", "Frost", "❄️", "Iskalde, tunge slag. Fiendene fryser fast og faller i stykker.", [
		[
			1,
			1,
			5,
			"df_icy_reach",
			"Isete rekkevidde",
			"🧊",
			boost("dk_icy_touch", { damage: .05 }),
			"Isberøring gjør mer skade."
		],
		[
			1,
			2,
			5,
			"df_runic_power",
			"Runekraftmester",
			"🔷",
			proc("auto", .1, gain({ runic: 4 })),
			"Vanlige slag kan gi runekraft."
		],
		[
			2,
			1,
			3,
			"df_toughness",
			"Frosset skinn",
			"🥶",
			stat({ armor: .01 }),
			"Mindre skade."
		],
		[
			2,
			2,
			2,
			"df_chains",
			"Tyngre lenker",
			"⛓️",
			boost("dk_chains", { cooldown: .15 }),
			"Islenker er klare oftere."
		],
		[
			2,
			3,
			3,
			"df_black_ice",
			"Svart is",
			"⬛",
			stat({ spellPower: .03 }),
			"Frost og skygge gjør mer skade."
		],
		[
			3,
			1,
			5,
			"df_annihilation",
			"Utslettelse",
			"💢",
			boost("dk_obliterate", { damage: .05 }),
			"Utslette treffer hardere."
		],
		[
			3,
			3,
			3,
			"df_killing_machine",
			"Drapsmaskin",
			"🤖",
			proc("auto", .05, {
				k: "buff",
				id: "df_km",
				mods: { crit: .5 },
				seconds: 3
			}),
			"Vanlige slag kan gjøre neste angrep nesten sikkert kritisk."
		],
		[
			4,
			2,
			3,
			"df_merciless",
			"Nådeløs",
			"😶",
			stat({ critDamage: .1 }),
			"Kritiske treff gjør mer skade.",
			"df_annihilation"
		],
		[
			4,
			3,
			2,
			"df_frigid",
			"Iskald vilje",
			"🥶",
			boost("dk_coil", {
				damage: .1,
				cost: .1
			}),
			"Dødsspiral er billigere og sterkere."
		],
		[
			5,
			1,
			2,
			"df_lichborne",
			"Likfødt",
			"👻",
			proc("hurt", .05, {
				k: "absorb",
				fraction: .1,
				seconds: 6
			}),
			"Når du blir truffet, kan isen beskytte deg."
		],
		[
			5,
			2,
			1,
			"df_howling",
			"Hylende storm",
			"🌨️",
			grant("dk_howling"),
			"Lærer deg Hylende storm: en iskald storm rundt målet."
		],
		[
			5,
			3,
			3,
			"df_chill",
			"Kjølig blod",
			"🩵",
			stat({ damage: .02 }),
			"+2 % skade per poeng."
		],
		[
			6,
			2,
			3,
			"df_imp_howl",
			"Bedre storm",
			"❄️",
			boost("dk_howling", { damage: .12 }),
			"Hylende storm gjør mer skade.",
			"df_howling"
		],
		[
			6,
			4,
			2,
			"df_hungering",
			"Sulten kulde",
			"🍽️",
			proc("crit", .1, gain({ runic: 10 })),
			"Kritiske treff kan gi runekraft."
		],
		[
			7,
			1,
			3,
			"df_rime",
			"Rim",
			"🌫️",
			proc("cast", .08, {
				k: "reset",
				spell: "dk_howling"
			}),
			"Trolldom kan gjøre Hylende storm klar med en gang."
		],
		[
			7,
			3,
			2,
			"df_icebound",
			"Is i årene",
			"🧊",
			boost("dk_icebound", { cooldown: .15 }),
			"Isbundet styrke er klar oftere."
		],
		[
			8,
			2,
			3,
			"df_might",
			"Den frosne makt",
			"💪",
			stat({
				damage: .02,
				crit: .01
			}),
			"Mer skade og kritiske treff."
		],
		[
			8,
			4,
			2,
			"df_deathchill",
			"Dødskulde",
			"☠️",
			proc("kill", .5, aoe({
				at: "self",
				radius: 3,
				amount: 10,
				school: "frost",
				slow: 3
			})),
			"Når noe dør, kan kulden spre seg til de rundt."
		],
		[
			9,
			2,
			3,
			"df_winter",
			"Evig vinter",
			"🏔️",
			boost("dk_pillar", { cooldown: .1 }),
			"Frostpilaren er klar oftere.",
			"df_might"
		],
		[
			10,
			2,
			1,
			"df_pillar",
			"Frostpilaren",
			"🏛️",
			grant("dk_pillar"),
			"Lærer deg Frostpilaren: +25 % skade i 15 sekunder.",
			"df_winter"
		]
	]),
	tree("dk_unholy", "Vanhellig", "🦠", "Sykdom og vandøde hjelpere. Ingen kommer på besøk, men mange blir igjen.", [
		[
			1,
			1,
			5,
			"du_virulence",
			"Virulens",
			"🦠",
			boost(["dk_plague", "dk_icy_touch"], { damage: .04 }),
			"Sykdommene dine gjør mer skade."
		],
		[
			1,
			2,
			5,
			"du_vicious",
			"Ondskapsfull",
			"😈",
			stat({ crit: .01 }),
			"+1 % kritisk sjanse per poeng."
		],
		[
			2,
			1,
			3,
			"du_morbidity",
			"Sykelig",
			"🤢",
			boost("dk_decay", {
				damage: .15,
				cooldown: .05
			}),
			"Død og forråtnelse gjør mer skade."
		],
		[
			2,
			2,
			2,
			"du_ghoul",
			"Trofast ghoul",
			"🧟",
			boost("dk_raise_dead", {
				cooldown: .2,
				damage: .15
			}),
			"Vekk de døde er klar oftere, og ghoulen slår hardere."
		],
		[
			2,
			3,
			3,
			"du_epidemic",
			"Epidemi",
			"🌫️",
			boost("dk_blood_boil", { damage: .1 }),
			"Blodkoking gjør mer skade."
		],
		[
			3,
			1,
			5,
			"du_ravenous",
			"Glupsk",
			"🍖",
			stat({ damage: .02 }),
			"+2 % skade per poeng."
		],
		[
			3,
			3,
			3,
			"du_outbreak",
			"Utbrudd",
			"💥",
			proc("kill", .3, aoe({
				at: "self",
				radius: 3,
				amount: 14,
				school: "shadow"
			})),
			"Når noe dør, kan sykdommen sprekke ut til de rundt."
		],
		[
			4,
			2,
			3,
			"du_desecration",
			"Vanhelligelse",
			"⚱️",
			proc("auto", .06, dot("du_desecration", 14, 6, "shadow")),
			"Vanlige slag kan smitte målet.",
			"du_ravenous"
		],
		[
			4,
			3,
			2,
			"du_coil",
			"Mørk spiral",
			"🌀",
			boost("dk_coil", { damage: .15 }),
			"Dødsspiral gjør mer skade."
		],
		[
			5,
			1,
			2,
			"du_anti_magic",
			"Antimagisk sone",
			"🟢",
			boost("dk_ams", { cooldown: .15 }),
			"Antimagisk skall er klart oftere."
		],
		[
			5,
			2,
			1,
			"du_scourge",
			"Svøpeslag",
			"🪦",
			grant("dk_scourge"),
			"Lærer deg Svøpeslag: våpen og skygge i samme slag."
		],
		[
			5,
			3,
			3,
			"du_unholy_blight",
			"Vanhellig pest",
			"🦟",
			stat({ spellPower: .03 }),
			"Skyggeskade blir sterkere."
		],
		[
			6,
			2,
			3,
			"du_imp_scourge",
			"Bedre svøpe",
			"🪦",
			boost("dk_scourge", { damage: .12 }),
			"Svøpeslag treffer hardere.",
			"du_scourge"
		],
		[
			6,
			4,
			2,
			"du_reaping",
			"Innhøsting",
			"🌾",
			proc("crit", .1, gain({ runic: 15 })),
			"Kritiske treff kan gi mye runekraft."
		],
		[
			7,
			1,
			3,
			"du_army",
			"Større hær",
			"💀",
			boost("dk_army", {
				cooldown: .1,
				damage: .15
			}),
			"De dødes hær er klar oftere og slår hardere."
		],
		[
			7,
			3,
			2,
			"du_necrosis",
			"Nekrose",
			"☣️",
			proc("auto", .1, strike$1(.4, { school: "shadow" })),
			"Vanlige slag kan gjøre ekstra skyggeskade."
		],
		[
			8,
			2,
			3,
			"du_master",
			"Sykdomsmester",
			"🧪",
			all(stat({ damage: .01 }), boost(["dk_plague", "dk_icy_touch"], { damage: .05 })),
			"Sykdommene og alt annet gjør mer skade."
		],
		[
			8,
			4,
			2,
			"du_ebon",
			"Ibenholtplage",
			"🖤",
			proc("cast", .05, control({ slow: 3 })),
			"Trolldom kan gjøre målet tregt."
		],
		[
			9,
			2,
			3,
			"du_dark_transform",
			"Mørk forvandling",
			"🦇",
			boost("dk_gargoyle", {
				cooldown: .1,
				damage: .15
			}),
			"Gargoylen kommer oftere og slår hardere.",
			"du_master"
		],
		[
			10,
			2,
			1,
			"du_gargoyle",
			"Kall på gargoyl",
			"🦇",
			grant("dk_gargoyle"),
			"Lærer deg Kall på gargoyl: den skyter skyggekraft i 25 sekunder.",
			"du_dark_transform"
		]
	])
];
// src/core/classes/talents/druid.ts
var DRUID_TREES = [
	tree("druid_balance", "Balanse", "🌙", "Måne og stjerner på avstand. Tålmodig, og så veldig mye på en gang.", [
		[
			1,
			1,
			5,
			"dbl_starlight",
			"Stjernelys",
			"⭐",
			boost(["d_wrath", "d_starfire"], { cast: .03 }),
			"Naturvrede og Stjerneild går fortere."
		],
		[
			1,
			2,
			5,
			"dbl_moonfury",
			"Månens raseri",
			"🌕",
			boost([
				"d_wrath",
				"d_starfire",
				"d_moonfire"
			], { damage: .02 }),
			"Måne- og stjernetrolldom gjør mer skade."
		],
		[
			2,
			1,
			3,
			"dbl_moonfire",
			"Bedre måneild",
			"🌙",
			boost("d_moonfire", { damage: .1 }),
			"Måneild brenner mer."
		],
		[
			2,
			2,
			2,
			"dbl_roots",
			"Seige røtter",
			"🌿",
			boost("d_roots", {
				cast: .25,
				cooldown: .1
			}),
			"Slyngrøtter går fortere."
		],
		[
			2,
			3,
			3,
			"dbl_brambles",
			"Torner",
			"🌵",
			proc("hurt", .1, {
				k: "damage",
				amount: 6,
				school: "nature"
			}),
			"Når du blir truffet, kan torner skade angriperen."
		],
		[
			3,
			1,
			5,
			"dbl_vengeance",
			"Hevn",
			"😠",
			stat({ critDamage: .08 }),
			"Kritiske trolldommer gjør mer skade."
		],
		[
			3,
			3,
			3,
			"dbl_focus",
			"Månefokus",
			"🔆",
			stat({ kraftRegen: 1 }),
			"Mana kommer fortere tilbake."
		],
		[
			4,
			2,
			3,
			"dbl_eclipse",
			"Formørkelse",
			"🌘",
			proc("crit", .3, {
				k: "buff",
				id: "dbl_eclipse",
				mods: { spellPower: .15 },
				seconds: 8
			}),
			"Kritiske treff kan gi +15 % trolldomskraft en stund.",
			"dbl_vengeance"
		],
		[
			4,
			3,
			2,
			"dbl_nature_grasp",
			"Naturens grep",
			"✊",
			stat({ armor: .02 }),
			"Mindre skade."
		],
		[
			5,
			1,
			2,
			"dbl_dash",
			"Rask hare",
			"🐇",
			boost("d_dash", { cooldown: .2 }),
			"Spurt er klar oftere."
		],
		[
			5,
			2,
			1,
			"dbl_starfall",
			"Stjernefall",
			"🌠",
			grant("d_starfall"),
			"Lærer deg Stjernefall: stjerner regner ned rundt deg i 10 sekunder."
		],
		[
			5,
			3,
			3,
			"dbl_moonkin",
			"Ugleånd",
			"🦉",
			stat({ spellPower: .03 }),
			"+3 % trolldomskraft per poeng."
		],
		[
			6,
			2,
			3,
			"dbl_imp_starfall",
			"Kometregn",
			"☄️",
			boost("d_starfall", {
				damage: .12,
				cooldown: .06
			}),
			"Stjernefall gjør mer skade og kommer oftere.",
			"dbl_starfall"
		],
		[
			6,
			4,
			2,
			"dbl_hurricane",
			"Stormvind",
			"🌪️",
			boost("d_hurricane", {
				damage: .15,
				cooldown: .1
			}),
			"Orkan gjør mer skade."
		],
		[
			7,
			1,
			3,
			"dbl_lunar",
			"Månevakt",
			"🛡️",
			proc("hurt", .06, {
				k: "absorb",
				fraction: .1,
				seconds: 5
			}),
			"Når du blir truffet, kan månelyset beskytte deg."
		],
		[
			7,
			3,
			2,
			"dbl_balance",
			"Balansert kraft",
			"☯️",
			stat({ crit: .015 }),
			"Flere kritiske treff."
		],
		[
			8,
			2,
			3,
			"dbl_wrath",
			"Naturens vrede",
			"🍃",
			all(boost("d_wrath", { damage: .08 }), stat({ spellPower: .01 })),
			"Naturvrede treffer hardere."
		],
		[
			8,
			4,
			2,
			"dbl_owlkin",
			"Uglerefleks",
			"🦉",
			proc("cast", .06, {
				k: "reset",
				spell: "d_starfire"
			}),
			"Trolldom kan gjøre Stjerneild klar med en gang."
		],
		[
			9,
			2,
			3,
			"dbl_force",
			"Naturens kraft",
			"🌳",
			boost("d_treants", {
				cooldown: .1,
				damage: .15
			}),
			"Trebukkene kommer oftere og slår hardere.",
			"dbl_wrath"
		],
		[
			10,
			2,
			1,
			"dbl_treants",
			"Trebukker",
			"🌲",
			grant("d_treants"),
			"Lærer deg Naturens kraft: tre trebukker hjelper deg i 20 sekunder.",
			"dbl_force"
		]
	]),
	tree("druid_feral", "Villskap", "🐾", "Katt og bjørn. Klør, bitt og en bjørneklem du ikke vil ha.", [
		[
			1,
			1,
			5,
			"dfe_ferocity",
			"Villskap",
			"😾",
			boost([
				"d_claw",
				"d_maul",
				"d_swipe"
			], { cost: .04 }),
			"Klo, Knuse og Feie koster mindre."
		],
		[
			1,
			2,
			5,
			"dfe_thick",
			"Tykk pels",
			"🧥",
			stat({ armor: .01 }),
			"Mindre skade."
		],
		[
			2,
			1,
			3,
			"dfe_sharp",
			"Skarpe klør",
			"🐾",
			stat({ crit: .01 }),
			"+1 % kritisk sjanse per poeng."
		],
		[
			2,
			2,
			2,
			"dfe_charge",
			"Villt utfall",
			"💨",
			boost(["d_cat", "d_bear"], { cooldown: .5 }),
			"Bytter ham litt raskere."
		],
		[
			2,
			3,
			3,
			"dfe_instinct",
			"Rovdyrinstinkt",
			"🐆",
			stat({ critDamage: .06 }),
			"Kritiske treff gjør mer skade."
		],
		[
			3,
			1,
			5,
			"dfe_savage",
			"Vill styrke",
			"💪",
			stat({ damage: .02 }),
			"+2 % skade per poeng."
		],
		[
			3,
			3,
			3,
			"dfe_brutal",
			"Brutale slag",
			"🐻",
			boost(["d_maul", "d_swipe"], { damage: .1 }),
			"Knuse og Feie gjør mer skade."
		],
		[
			4,
			2,
			3,
			"dfe_blood_frenzy",
			"Blodrus",
			"🩸",
			proc("crit", .3, gain({
				combo: 1,
				rage: 5
			})),
			"Kritiske treff kan gi et kombopoeng (katt) eller raseri (bjørn).",
			"dfe_savage"
		],
		[
			4,
			3,
			2,
			"dfe_rip",
			"Dypere flerre",
			"🩸",
			boost("d_rip", { damage: .12 }),
			"Flerre blør mer."
		],
		[
			5,
			1,
			2,
			"dfe_survival",
			"Overlevelsesinstinkt",
			"🧭",
			stat({ health: .03 }),
			"+3 % liv per poeng."
		],
		[
			5,
			2,
			1,
			"dfe_mangle",
			"Lemleste",
			"🦷",
			grant("d_mangle"),
			"Lærer deg Lemleste: et voldsomt bitt som gir et kombopoeng."
		],
		[
			5,
			3,
			3,
			"dfe_furor",
			"Furor",
			"😤",
			proc("auto", .08, gain({
				energy: 10,
				rage: 4
			})),
			"Vanlige slag kan gi energi eller raseri."
		],
		[
			6,
			2,
			3,
			"dfe_imp_mangle",
			"Skarpere tenner",
			"🦷",
			boost("d_mangle", {
				damage: .1,
				cooldown: .08
			}),
			"Lemleste treffer hardere og oftere.",
			"dfe_mangle"
		],
		[
			6,
			4,
			2,
			"dfe_bark",
			"Tykk bark",
			"🌳",
			boost("d_barkskin", { cooldown: .15 }),
			"Barkhud er klar oftere."
		],
		[
			7,
			1,
			3,
			"dfe_predatory",
			"Rovdyrslag",
			"🐅",
			stat({ attackSpeed: .02 }),
			"+2 % angrepsfart per poeng."
		],
		[
			7,
			3,
			2,
			"dfe_infected",
			"Infiserte sår",
			"🦠",
			proc("auto", .06, {
				k: "dot",
				id: "dfe_infected",
				amount: 10,
				seconds: 6,
				every: 2,
				school: "physical"
			}),
			"Vanlige slag kan gi blødende sår."
		],
		[
			8,
			2,
			3,
			"dfe_heart",
			"Villmarkens hjerte",
			"💚",
			stat({
				damage: .01,
				health: .02
			}),
			"Mer skade og mer liv."
		],
		[
			8,
			4,
			2,
			"dfe_primal_fury",
			"Urkraft",
			"⚡",
			proc("crit", .2, strike$1(.6)),
			"Kritiske treff kan gi et ekstra klor."
		],
		[
			9,
			2,
			3,
			"dfe_king",
			"Jungelens konge",
			"👑",
			boost("d_berserk", { cooldown: .1 }),
			"Berserk er klar oftere.",
			"dfe_heart"
		],
		[
			10,
			2,
			1,
			"dfe_berserk",
			"Berserk",
			"😾",
			grant("d_berserk"),
			"Lærer deg Berserk: full energi, mye raseri og +20 % skade og fart i 15 sekunder.",
			"dfe_king"
		]
	]),
	tree("druid_resto", "Gjenoppretting", "🌸", "Alt gror igjen, inkludert deg. Treg å drepe, rask å blomstre.", [
		[
			1,
			1,
			5,
			"drs_furor",
			"Naturens gave",
			"🎁",
			stat({ health: .01 }),
			"+1 % liv per poeng."
		],
		[
			1,
			2,
			5,
			"drs_naturalist",
			"Naturalist",
			"🌱",
			boost(["d_healing_touch", "d_rejuv"], {
				cast: .05,
				cost: .02
			}),
			"Helbredelse går fortere og koster mindre."
		],
		[
			2,
			1,
			3,
			"drs_focus",
			"Naturfokus",
			"🎯",
			stat({ kraftRegen: 1 }),
			"Mana kommer fortere tilbake."
		],
		[
			2,
			2,
			2,
			"drs_omen",
			"Klarhetens tegn",
			"🔮",
			proc("cast", .1, gain({ mana: .05 })),
			"Trolldom kan gi mana tilbake."
		],
		[
			2,
			3,
			3,
			"drs_intensity",
			"Intensitet",
			"🔥",
			stat({ spellPower: .02 }),
			"+2 % trolldomskraft per poeng."
		],
		[
			3,
			1,
			5,
			"drs_subtlety",
			"Finesse",
			"🍃",
			stat({ armor: .01 }),
			"Mindre skade."
		],
		[
			3,
			3,
			3,
			"drs_gift",
			"Livets gave",
			"🌼",
			boost("d_rejuv", {
				cooldown: 0,
				cost: .08
			}),
			"Foryngelse koster mindre."
		],
		[
			4,
			2,
			3,
			"drs_living",
			"Levende ånd",
			"🌿",
			proc("hurt", .08, hot("drs_living", .08, 6)),
			"Når du blir truffet, kan du gro igjen over tid.",
			"drs_subtlety"
		],
		[
			4,
			3,
			2,
			"drs_tranquil",
			"Rolig sinn",
			"🧘",
			stat({ cooldown: .03 }),
			"Alle ventetider litt kortere."
		],
		[
			5,
			1,
			2,
			"drs_moonglow",
			"Måneglød",
			"🌙",
			boost(["d_moonfire", "d_wrath"], { damage: .1 }),
			"Litt mer skade, så du ikke bare helbreder."
		],
		[
			5,
			2,
			1,
			"drs_swiftmend",
			"Rask leging",
			"🌸",
			grant("d_swiftmend"),
			"Lærer deg Rask leging: øyeblikkelig stor helbredelse."
		],
		[
			5,
			3,
			3,
			"drs_empowered",
			"Kraftig berøring",
			"💚",
			boost("d_healing_touch", { cast: .1 }),
			"Helbredende berøring går fortere."
		],
		[
			6,
			2,
			3,
			"drs_imp_swift",
			"Raskere leging",
			"⏩",
			boost("d_swiftmend", { cooldown: .1 }),
			"Rask leging er klar oftere.",
			"drs_swiftmend"
		],
		[
			6,
			4,
			2,
			"drs_barkskin",
			"Seig bark",
			"🌳",
			boost("d_barkskin", { cooldown: .15 }),
			"Barkhud er klar oftere."
		],
		[
			7,
			1,
			3,
			"drs_regrowth",
			"Gjenvekst",
			"🌱",
			proc("cast", .06, heal(.05)),
			"Trolldom kan helbrede deg litt."
		],
		[
			7,
			3,
			2,
			"drs_nature_bounty",
			"Naturens overflod",
			"🍎",
			stat({ potionHeal: .05 }),
			"Drikkene helbreder mer."
		],
		[
			8,
			2,
			3,
			"drs_tree",
			"Livets tre",
			"🌳",
			stat({
				health: .03,
				armor: .01
			}),
			"Mer liv og mindre skade."
		],
		[
			8,
			4,
			2,
			"drs_wild_growth",
			"Villvekst",
			"🌾",
			proc("kill", .5, hot("drs_wild", .1, 6)),
			"Når noe dør, kan du gro igjen."
		],
		[
			9,
			2,
			3,
			"drs_serenity",
			"Sinnsro",
			"🕊️",
			boost("d_tranquility", { cooldown: .1 }),
			"Ro er klar oftere.",
			"drs_tree"
		],
		[
			10,
			2,
			1,
			"drs_tranquility",
			"Ro",
			"☮️",
			grant("d_tranquility"),
			"Lærer deg Ro: helbreder deg mye og gjør fiendene trege.",
			"drs_serenity"
		]
	])
];
// src/core/classes/talents/hunter.ts
var HUNTER_TREES = [
	tree("hunter_bm", "Dyremester", "🐺", "Ulven gjør jobben, du heier. Sterke kjæledyr og vill raseri.", [
		[
			1,
			1,
			5,
			"hb_focus",
			"Forbedret fokus",
			"🎯",
			proc("auto", .05, gain({ focus: 5 })),
			"Vanlige skudd kan gi fokus."
		],
		[
			1,
			2,
			5,
			"hb_endurance",
			"Utholdenhet",
			"🐾",
			stat({ health: .01 }),
			"+1 % liv per poeng."
		],
		[
			2,
			1,
			3,
			"hb_pet",
			"Bedre ulv",
			"🐺",
			boost("h_pet", { damage: .1 }),
			"Ulven biter 10 % hardere per poeng."
		],
		[
			2,
			2,
			2,
			"hb_aspect",
			"Haukens øye",
			"🦅",
			stat({ crit: .01 }),
			"+1 % kritisk sjanse per poeng."
		],
		[
			2,
			3,
			3,
			"hb_thick",
			"Tykk pels",
			"🧥",
			stat({ armor: .01 }),
			"Mindre skade."
		],
		[
			3,
			1,
			5,
			"hb_ferocity",
			"Villskap",
			"😾",
			stat({
				damage: .01,
				attackSpeed: .01
			}),
			"Litt mer skade og fart."
		],
		[
			3,
			3,
			3,
			"hb_kill_command",
			"Skarp ordre",
			"🗯️",
			boost("h_kill_command", {
				damage: .1,
				cost: .1
			}),
			"Drepeordre gjør mer skade og koster mindre."
		],
		[
			4,
			2,
			3,
			"hb_frenzy",
			"Vanvidd",
			"🌪️",
			proc("crit", .15, {
				k: "buff",
				id: "hb_frenzy",
				mods: { attackSpeed: .2 },
				seconds: 5
			}),
			"Kritiske treff kan gjøre deg raskere en stund.",
			"hb_ferocity"
		],
		[
			4,
			3,
			2,
			"hb_rapid",
			"Rask ild",
			"🔥",
			boost("h_rapid", { cooldown: .15 }),
			"Hurtigild er klar oftere."
		],
		[
			5,
			1,
			2,
			"hb_bond",
			"Vennskap",
			"🤝",
			proc("hurt", .05, {
				k: "heal",
				fraction: .05
			}),
			"Når du blir truffet, kan ulven slikke såret."
		],
		[
			5,
			2,
			1,
			"hb_bestial",
			"Dyrisk vrede",
			"😡",
			grant("h_bestial"),
			"Lærer deg Dyrisk vrede: +25 % skade i 15 sekunder."
		],
		[
			5,
			3,
			3,
			"hb_cobra",
			"Kobrarefleks",
			"🐍",
			boost("h_steady", {
				damage: .08,
				cast: .05
			}),
			"Rolig skudd treffer hardere og går fortere."
		],
		[
			6,
			2,
			3,
			"hb_imp_bestial",
			"Villdyr",
			"🦁",
			boost("h_bestial", { cooldown: .1 }),
			"Dyrisk vrede er klar oftere.",
			"hb_bestial"
		],
		[
			6,
			4,
			2,
			"hb_go",
			"Gå for strupen",
			"🦷",
			proc("crit", .2, gain({ focus: 10 })),
			"Kritiske treff kan gi mye fokus."
		],
		[
			7,
			1,
			3,
			"hb_beast_within",
			"Dyret i deg",
			"👹",
			stat({ damage: .02 }),
			"+2 % skade per poeng."
		],
		[
			7,
			3,
			2,
			"hb_pack",
			"Flokkleder",
			"🐕",
			boost(["h_kill_command", "h_multi"], { cooldown: .08 }),
			"Drepeordre og Flerskudd er klare oftere."
		],
		[
			8,
			2,
			3,
			"hb_kindred",
			"Beslektede ånder",
			"👻",
			stat({
				attackSpeed: .02,
				speed: .02
			}),
			"Raskere i alt."
		],
		[
			8,
			4,
			2,
			"hb_cornered",
			"Trengt opp i hjørnet",
			"🦡",
			proc("hurt", .05, strike$1(1)),
			"Når du blir truffet, kan du skyte tilbake."
		],
		[
			9,
			2,
			3,
			"hb_spirit_bond",
			"Åndebånd",
			"🌟",
			boost("h_spirit_beast", {
				cooldown: .1,
				damage: .15
			}),
			"Åndedyret kommer oftere og slår hardere.",
			"hb_kindred"
		],
		[
			10,
			2,
			1,
			"hb_spirit_beast",
			"Åndedyr",
			"🦁",
			grant("h_spirit_beast"),
			"Lærer deg Åndedyr: et lysende dyr slåss for deg i 25 sekunder.",
			"hb_spirit_bond"
		]
	]),
	tree("hunter_mm", "Skarpskytter", "🎯", "Lange, presise skudd. Én pil, ett problem mindre.", [
		[
			1,
			1,
			5,
			"hm_lethal",
			"Dødelige skudd",
			"☠️",
			stat({ crit: .01 }),
			"+1 % kritisk sjanse per poeng."
		],
		[
			1,
			2,
			5,
			"hm_arcane",
			"Mystisk presisjon",
			"🔮",
			boost("h_arcane", {
				damage: .05,
				cost: .03
			}),
			"Mystisk skudd gjør mer skade og koster mindre."
		],
		[
			2,
			1,
			3,
			"hm_aimed",
			"Rolig hånd",
			"🖐️",
			boost("h_steady", { damage: .1 }),
			"Rolig skudd treffer hardere."
		],
		[
			2,
			2,
			2,
			"hm_concussive",
			"Svimmelhet",
			"💫",
			boost("h_concussive", { cooldown: .2 }),
			"Hjernerystende skudd er klart oftere."
		],
		[
			2,
			3,
			3,
			"hm_efficiency",
			"Effektivitet",
			"📉",
			boost([
				"h_arcane",
				"h_multi",
				"h_serpent"
			], { cost: .05 }),
			"Skudd koster mindre fokus."
		],
		[
			3,
			1,
			5,
			"hm_mortal",
			"Dødelige piler",
			"🏹",
			stat({ critDamage: .08 }),
			"Kritiske treff gjør mer skade."
		],
		[
			3,
			3,
			3,
			"hm_go_for_it",
			"Ivrig skytter",
			"🏃",
			stat({ attackSpeed: .02 }),
			"+2 % angrepsfart per poeng."
		],
		[
			4,
			2,
			3,
			"hm_piercing",
			"Gjennomborende skudd",
			"🪡",
			proc("crit", .3, {
				k: "dot",
				id: "hm_pierce",
				amount: 12,
				seconds: 6,
				every: 2,
				school: "physical"
			}),
			"Kritiske skudd kan få målet til å blø.",
			"hm_mortal"
		],
		[
			4,
			3,
			2,
			"hm_rapid",
			"Rask avtrekker",
			"🔥",
			boost("h_rapid", { cooldown: .15 }),
			"Hurtigild er klar oftere."
		],
		[
			5,
			1,
			2,
			"hm_disengage",
			"Spenst",
			"🤸",
			boost("h_disengage", { cooldown: .2 }),
			"Bakoverhopp er klart oftere."
		],
		[
			5,
			2,
			1,
			"hm_aimed_shot",
			"Sikteskudd",
			"🔭",
			grant("h_aimed"),
			"Lærer deg Sikteskudd: et langt, rolig skudd som treffer veldig hardt."
		],
		[
			5,
			3,
			3,
			"hm_barrage",
			"Skuddregn",
			"🌧️",
			boost(["h_multi", "h_volley"], { damage: .1 }),
			"Flerskudd og Pileregn gjør mer skade."
		],
		[
			6,
			2,
			3,
			"hm_imp_aimed",
			"Bedre sikte",
			"🎯",
			boost("h_aimed", {
				damage: .08,
				cast: .06
			}),
			"Sikteskudd treffer hardere og går fortere.",
			"hm_aimed_shot"
		],
		[
			6,
			4,
			2,
			"hm_careful",
			"Forsiktig sikte",
			"🧐",
			stat({ damage: .02 }),
			"+2 % skade per poeng."
		],
		[
			7,
			1,
			3,
			"hm_kill_shot",
			"Nådeskudd",
			"☠️",
			boost("h_kill_shot", {
				damage: .1,
				cooldown: .1
			}),
			"Drapsskudd treffer hardere og oftere."
		],
		[
			7,
			3,
			2,
			"hm_master_marksman",
			"Mesterskytter",
			"🏅",
			proc("crit", .15, {
				k: "reset",
				spell: "h_aimed"
			}),
			"Kritiske treff kan gjøre Sikteskudd klart med en gang."
		],
		[
			8,
			2,
			3,
			"hm_eagle",
			"Ørneøye",
			"🦅",
			stat({
				crit: .01,
				critDamage: .05
			}),
			"Flere og hardere kritiske treff."
		],
		[
			8,
			4,
			2,
			"hm_silence",
			"Stillhet",
			"🤫",
			proc("crit", .1, control({ stun: 1 })),
			"Kritiske treff kan lamme målet et øyeblikk."
		],
		[
			9,
			2,
			3,
			"hm_trueshot_aura",
			"Skarpskytterens aura",
			"✨",
			boost("h_trueshot", { cooldown: .1 }),
			"Sannskudd er klart oftere.",
			"hm_eagle"
		],
		[
			10,
			2,
			1,
			"hm_trueshot",
			"Sannskudd",
			"🦅",
			grant("h_trueshot"),
			"Lærer deg Sannskudd: +25 % kritisk sjanse og +20 % fart i 15 sekunder.",
			"hm_trueshot_aura"
		]
	]),
	tree("hunter_sv", "Overlevelse", "🪤", "Feller, gift og krutt. Den som ler sist, har gravd en grop.", [
		[
			1,
			1,
			5,
			"hs_monster",
			"Monsterjeger",
			"👾",
			stat({ damage: .01 }),
			"+1 % skade per poeng."
		],
		[
			1,
			2,
			5,
			"hs_savage",
			"Brutale slag",
			"🔪",
			stat({ crit: .01 }),
			"+1 % kritisk sjanse per poeng."
		],
		[
			2,
			1,
			3,
			"hs_serpent",
			"Sterkere gift",
			"🐍",
			boost("h_serpent", { damage: .12 }),
			"Slangestikk gjør mer skade."
		],
		[
			2,
			2,
			2,
			"hs_traps",
			"Fellemester",
			"🪤",
			boost("h_trap", { cooldown: .15 }),
			"Frysefelle er klar oftere."
		],
		[
			2,
			3,
			3,
			"hs_survival",
			"Overlevelsesinstinkt",
			"🧭",
			stat({
				armor: .01,
				health: .01
			}),
			"Tøffere."
		],
		[
			3,
			1,
			5,
			"hs_lightning",
			"Lynreflekser",
			"⚡",
			stat({
				attackSpeed: .01,
				speed: .01
			}),
			"Raskere i alt."
		],
		[
			3,
			3,
			3,
			"hs_entrapment",
			"Innfanging",
			"🕸️",
			boost("h_trap", { damage: .2 }),
			"Frysefelle gjør skade."
		],
		[
			4,
			2,
			3,
			"hs_tnt",
			"Krutt",
			"🧨",
			proc("auto", .05, aoe({
				at: "target",
				radius: 1.6,
				amount: 8,
				school: "fire"
			})),
			"Vanlige skudd kan eksplodere.",
			"hs_lightning"
		],
		[
			4,
			3,
			2,
			"hs_deterrence",
			"Skrekkslagen",
			"🙅",
			boost("h_deterrence", { cooldown: .15 }),
			"Avskrekking er klar oftere."
		],
		[
			5,
			1,
			2,
			"hs_counter",
			"Motangrep",
			"↩️",
			proc("hurt", .08, strike$1(1.2)),
			"Når du blir truffet, kan du slå tilbake."
		],
		[
			5,
			2,
			1,
			"hs_explosive",
			"Eksplosivt skudd",
			"💣",
			grant("h_explosive"),
			"Lærer deg Eksplosivt skudd: en pil med krutt i."
		],
		[
			5,
			3,
			3,
			"hs_noxious",
			"Giftig sting",
			"🧪",
			boost(["h_serpent", "h_explosive"], { damage: .08 }),
			"Gift og krutt gjør mer skade."
		],
		[
			6,
			2,
			3,
			"hs_imp_explosive",
			"Mer krutt",
			"💥",
			boost("h_explosive", {
				damage: .1,
				cooldown: .06
			}),
			"Eksplosivt skudd smeller hardere og oftere.",
			"hs_explosive"
		],
		[
			6,
			4,
			2,
			"hs_lock_and_load",
			"Ladd og klar",
			"🔫",
			proc("cast", .08, {
				k: "reset",
				spell: "h_explosive"
			}),
			"Trolldom kan gjøre Eksplosivt skudd klart igjen."
		],
		[
			7,
			1,
			3,
			"hs_resourcefulness",
			"Ressurssterk",
			"🎒",
			boost([
				"h_trap",
				"h_volley",
				"h_multi"
			], {
				cost: .1,
				cooldown: .05
			}),
			"Feller og pileregn koster mindre."
		],
		[
			7,
			3,
			2,
			"hs_thrill",
			"Jaktens spenning",
			"🎢",
			proc("crit", .2, gain({ focus: 8 })),
			"Kritiske treff kan gi fokus."
		],
		[
			8,
			2,
			3,
			"hs_expose",
			"Svak punkt",
			"🎯",
			stat({
				critDamage: .06,
				damage: .01
			}),
			"Kritiske treff og alt annet gjør mer skade."
		],
		[
			8,
			4,
			2,
			"hs_readiness",
			"Beredskap",
			"⏱️",
			stat({ cooldown: .03 }),
			"Alle ventetider litt kortere."
		],
		[
			9,
			2,
			3,
			"hs_sleep",
			"Sovemiddel",
			"😴",
			boost("h_wyvern", {
				cooldown: .1,
				damage: .15
			}),
			"Wyvernstikk er klart oftere.",
			"hs_expose"
		],
		[
			10,
			2,
			1,
			"hs_wyvern",
			"Wyvernstikk",
			"🐉",
			grant("h_wyvern"),
			"Lærer deg Wyvernstikk: målet sovner i 5 sekunder og blir så kvalm.",
			"hs_sleep"
		]
	])
];
// src/core/classes/talents/mage.ts
var MAGE_TREES = [
	tree("mage_arcane", "Mystikk", "🔮", "Lilla kraft og mye mana. Rask, presis og litt arrogant.", [
		[
			1,
			1,
			5,
			"ma_subtlety",
			"Mystisk finesse",
			"🪄",
			boost([
				"m_missiles",
				"m_explosion",
				"m_barrage"
			], { cost: .04 }),
			"Mystikk koster mindre mana."
		],
		[
			1,
			2,
			5,
			"ma_focus",
			"Mystisk fokus",
			"🎯",
			stat({ spellPower: .01 }),
			"+1 % trolldomskraft per poeng."
		],
		[
			2,
			1,
			3,
			"ma_clearcast",
			"Klarsyn",
			"💡",
			proc("cast", .06, gain({ mana: .06 })),
			"Trolldom kan gi mana tilbake."
		],
		[
			2,
			2,
			2,
			"ma_blink",
			"Bedre blink",
			"💫",
			boost("m_blink", { cooldown: .15 }),
			"Blink er klart oftere."
		],
		[
			2,
			3,
			3,
			"ma_meditation",
			"Mystisk meditasjon",
			"🧘",
			stat({ kraftRegen: 1 }),
			"Mana kommer fortere tilbake."
		],
		[
			3,
			1,
			5,
			"ma_mind",
			"Mystisk sinn",
			"🧠",
			stat({ kraftMax: 10 }),
			"Mer mana."
		],
		[
			3,
			3,
			3,
			"ma_missiles",
			"Flere prosjektiler",
			"🔮",
			boost("m_missiles", { damage: .1 }),
			"Mystiske prosjektiler gjør mer skade."
		],
		[
			4,
			2,
			3,
			"ma_instability",
			"Ustabil kraft",
			"⚡",
			stat({
				crit: .01,
				spellPower: .01
			}),
			"Sterkere og mer kritisk trolldom.",
			"ma_mind"
		],
		[
			4,
			3,
			2,
			"ma_explosion",
			"Større eksplosjon",
			"🟣",
			boost("m_explosion", { damage: .15 }),
			"Mystisk eksplosjon gjør mer skade."
		],
		[
			5,
			1,
			2,
			"ma_shield",
			"Mystisk skjold",
			"🛡️",
			proc("hurt", .06, absorb(.08, 5)),
			"Når du blir truffet, kan du få et lite skjold."
		],
		[
			5,
			2,
			1,
			"ma_barrage",
			"Mystisk byge",
			"🌌",
			grant("m_barrage"),
			"Lærer deg Mystisk byge: en øyeblikkelig byge av lilla kraft."
		],
		[
			5,
			3,
			3,
			"ma_presence",
			"Nærvær",
			"👁️",
			stat({ cooldown: .02 }),
			"Alle ventetider litt kortere."
		],
		[
			6,
			2,
			3,
			"ma_imp_barrage",
			"Kraftigere byge",
			"✴️",
			boost("m_barrage", { damage: .12 }),
			"Mystisk byge gjør mer skade.",
			"ma_barrage"
		],
		[
			6,
			4,
			2,
			"ma_slow",
			"Langsomhet",
			"🐌",
			proc("cast", .1, control({ slow: 3 })),
			"Trolldom kan gjøre målet tregt."
		],
		[
			7,
			1,
			3,
			"ma_mirror",
			"Flere speil",
			"🪞",
			boost("m_mirror", {
				cooldown: .1,
				damage: .15
			}),
			"Speilbildene kommer oftere og skyter hardere."
		],
		[
			7,
			3,
			2,
			"ma_empower",
			"Forsterkede prosjektiler",
			"💥",
			stat({ critDamage: .08 }),
			"Kritiske treff gjør mer skade."
		],
		[
			8,
			2,
			3,
			"ma_charge",
			"Mystisk ladning",
			"🔋",
			stat({ spellPower: .03 }),
			"+3 % trolldomskraft per poeng."
		],
		[
			8,
			4,
			2,
			"ma_missile_barrage",
			"Prosjektilbyge",
			"🎇",
			proc("cast", .1, {
				k: "reset",
				spell: "m_barrage"
			}),
			"Trolldom kan gjøre Mystisk byge klar igjen."
		],
		[
			9,
			2,
			3,
			"ma_overload",
			"Overlading",
			"🌀",
			boost("m_arcane_power", { cooldown: .1 }),
			"Mystisk kraft er klar oftere.",
			"ma_charge"
		],
		[
			10,
			2,
			1,
			"ma_arcane_power",
			"Mystisk kraft",
			"⚜️",
			grant("m_arcane_power"),
			"Lærer deg Mystisk kraft: +30 % trolldomskraft i 15 sekunder.",
			"ma_overload"
		]
	]),
	tree("mage_fire", "Ild", "🔥", "Store ildkuler og alt som brenner etterpå. Det lukter svidd.", [
		[
			1,
			1,
			5,
			"mf_fireball",
			"Bedre ildkule",
			"🔥",
			boost("m_fireball", { cast: .03 }),
			"Ildkule går fortere."
		],
		[
			1,
			2,
			5,
			"mf_ignite",
			"Antennelse",
			"🔥",
			proc("crit", .2, {
				k: "dot",
				id: "mf_ignite",
				amount: 16,
				seconds: 4,
				every: 1,
				school: "fire"
			}),
			"Kritiske treff setter fyr på målet."
		],
		[
			2,
			1,
			3,
			"mf_blast",
			"Bedre ildsprut",
			"💥",
			boost("m_fire_blast", {
				cooldown: .1,
				damage: .08
			}),
			"Ildsprut er klar oftere."
		],
		[
			2,
			2,
			2,
			"mf_flames",
			"Flammeslukker",
			"🧯",
			stat({ armor: .015 }),
			"Litt mindre skade."
		],
		[
			2,
			3,
			3,
			"mf_impact",
			"Nedslag",
			"☄️",
			proc("cast", .05, {
				k: "debuff",
				stun: 1
			}),
			"Trolldom kan lamme målet et øyeblikk."
		],
		[
			3,
			1,
			5,
			"mf_power",
			"Ildkraft",
			"🔥",
			boost([
				"m_fireball",
				"m_fire_blast",
				"m_pyroblast",
				"m_meteor"
			], { damage: .02 }),
			"All ild gjør mer skade."
		],
		[
			3,
			3,
			3,
			"mf_burning_soul",
			"Brennende sjel",
			"❤️‍🔥",
			stat({ health: .02 }),
			"+2 % liv per poeng."
		],
		[
			4,
			2,
			3,
			"mf_critical_mass",
			"Kritisk masse",
			"💣",
			stat({ crit: .015 }),
			"Flere kritiske treff.",
			"mf_power"
		],
		[
			4,
			3,
			2,
			"mf_meteor",
			"Større meteor",
			"☄️",
			boost("m_meteor", {
				damage: .15,
				cooldown: .1
			}),
			"Meteor gjør mer skade og kommer oftere."
		],
		[
			5,
			1,
			2,
			"mf_blazing",
			"Flammende hastverk",
			"🏃",
			stat({ speed: .03 }),
			"Raskere bein."
		],
		[
			5,
			2,
			1,
			"mf_pyroblast",
			"Pyroblast",
			"🌞",
			grant("m_pyroblast"),
			"Lærer deg Pyroblast: en gigantisk ildkule."
		],
		[
			5,
			3,
			3,
			"mf_master",
			"Ildmester",
			"🧙",
			stat({ critDamage: .08 }),
			"Kritiske treff gjør mer skade."
		],
		[
			6,
			2,
			3,
			"mf_imp_pyro",
			"Raskere pyroblast",
			"🌞",
			boost("m_pyroblast", {
				cast: .1,
				damage: .05
			}),
			"Pyroblast går fortere.",
			"mf_pyroblast"
		],
		[
			6,
			4,
			2,
			"mf_hot_streak",
			"Het rekke",
			"🔥",
			proc("crit", .15, {
				k: "reset",
				spell: "m_pyroblast"
			}),
			"Kritiske treff kan gjøre Pyroblast klar med en gang."
		],
		[
			7,
			1,
			3,
			"mf_dragon",
			"Drakepust",
			"🐉",
			proc("cast", .05, aoe({
				at: "target",
				radius: 2.2,
				amount: 14,
				school: "fire"
			})),
			"Trolldom kan sprute ild rundt målet."
		],
		[
			7,
			3,
			2,
			"mf_living_bomb",
			"Levende bombe",
			"💣",
			proc("kill", .4, aoe({
				at: "self",
				radius: 3,
				amount: 16,
				school: "fire"
			})),
			"Når noe dør, kan det eksplodere."
		],
		[
			8,
			2,
			3,
			"mf_firestarter",
			"Fyrstikk",
			"🔥",
			stat({ spellPower: .03 }),
			"+3 % trolldomskraft per poeng."
		],
		[
			8,
			4,
			2,
			"mf_cauterize",
			"Brennjern",
			"🩹",
			proc("hurt", .05, {
				k: "heal",
				fraction: .08
			}),
			"Når du blir truffet, kan du svi igjen såret."
		],
		[
			9,
			2,
			3,
			"mf_inferno",
			"Inferno",
			"🌋",
			boost("m_combustion", { cooldown: .1 }),
			"Forbrenning er klar oftere.",
			"mf_firestarter"
		],
		[
			10,
			2,
			1,
			"mf_combustion",
			"Forbrenning",
			"🔥",
			grant("m_combustion"),
			"Lærer deg Forbrenning: +50 % kritisk sjanse i 10 sekunder.",
			"mf_inferno"
		]
	]),
	tree("mage_frost", "Frost", "❄️", "Gjør alt tregt og kaldt. Den tryggeste magikeren, og den mest sure.", [
		[
			1,
			1,
			5,
			"mfr_frostbolt",
			"Bedre frostspyd",
			"❄️",
			boost("m_frostbolt", { cast: .03 }),
			"Frostspyd går fortere."
		],
		[
			1,
			2,
			5,
			"mfr_frostbite",
			"Frostbitt",
			"🥶",
			proc("cast", .03, control({ root: 2 })),
			"Trolldom kan fryse målet fast."
		],
		[
			2,
			1,
			3,
			"mfr_ice_shards",
			"Isskår",
			"🧊",
			stat({ critDamage: .06 }),
			"Kritiske treff gjør mer skade."
		],
		[
			2,
			2,
			2,
			"mfr_nova",
			"Bedre frostring",
			"❄️",
			boost("m_nova", { cooldown: .15 }),
			"Frostring er klar oftere."
		],
		[
			2,
			3,
			3,
			"mfr_permafrost",
			"Permafrost",
			"🏔️",
			boost(["m_frostbolt", "m_blizzard"], { damage: .06 }),
			"Frostspyd og Snøstorm gjør mer skade."
		],
		[
			3,
			1,
			5,
			"mfr_piercing",
			"Gjennomtrengende is",
			"🔹",
			stat({ spellPower: .02 }),
			"+2 % trolldomskraft per poeng."
		],
		[
			3,
			3,
			3,
			"mfr_channeling",
			"Isfokus",
			"🧘",
			boost(["m_blizzard", "m_missiles"], { cost: .08 }),
			"Snøstorm og Prosjektiler koster mindre."
		],
		[
			4,
			2,
			3,
			"mfr_shatter",
			"Knusing",
			"💔",
			stat({ crit: .015 }),
			"Flere kritiske treff.",
			"mfr_piercing"
		],
		[
			4,
			3,
			2,
			"mfr_barrier",
			"Tykkere barriere",
			"🧱",
			boost("m_ice_barrier", { cooldown: .15 }),
			"Isbarriere er klar oftere."
		],
		[
			5,
			1,
			2,
			"mfr_ice_block",
			"Bedre isblokk",
			"🧊",
			boost("m_ice_block", { cooldown: .15 }),
			"Isblokk er klar oftere."
		],
		[
			5,
			2,
			1,
			"mfr_water_elemental",
			"Vannelementar",
			"💧",
			grant("m_water_elemental"),
			"Lærer deg Vannelementar: en vennlig vannklump som skyter frostspyder."
		],
		[
			5,
			3,
			3,
			"mfr_arctic",
			"Arktiske vinder",
			"🌬️",
			stat({
				armor: .01,
				spellPower: .01
			}),
			"Mindre skade og litt sterkere trolldom."
		],
		[
			6,
			2,
			3,
			"mfr_imp_elemental",
			"Større vannklump",
			"🌊",
			boost("m_water_elemental", {
				damage: .15,
				cooldown: .08
			}),
			"Vannelementaren skyter hardere og kommer oftere.",
			"mfr_water_elemental"
		],
		[
			6,
			4,
			2,
			"mfr_fingers",
			"Frostfingre",
			"🖐️",
			proc("cast", .1, {
				k: "reset",
				spell: "m_frostbolt"
			}),
			"Trolldom kan gjøre Frostspyd klar med en gang."
		],
		[
			7,
			1,
			3,
			"mfr_cold_snap",
			"Kuldebølge",
			"🌨️",
			stat({ cooldown: .03 }),
			"Alle ventetider litt kortere."
		],
		[
			7,
			3,
			2,
			"mfr_brain_freeze",
			"Hjernefrys",
			"🧠",
			proc("crit", .2, gain({ mana: .05 })),
			"Kritiske treff kan gi mana tilbake."
		],
		[
			8,
			2,
			3,
			"mfr_winter",
			"Vinterens grep",
			"🏔️",
			stat({ spellPower: .03 }),
			"+3 % trolldomskraft per poeng."
		],
		[
			8,
			4,
			2,
			"mfr_frozen_core",
			"Frossen kjerne",
			"💠",
			proc("hurt", .06, absorb(.1, 5)),
			"Når du blir truffet, kan isen beskytte deg."
		],
		[
			9,
			2,
			3,
			"mfr_orb_power",
			"Isstorm",
			"🔵",
			boost("m_frozen_orb", {
				cooldown: .1,
				damage: .12
			}),
			"Frossen kule kommer oftere og fryser hardere.",
			"mfr_winter"
		],
		[
			10,
			2,
			1,
			"mfr_frozen_orb",
			"Frossen kule",
			"🔵",
			grant("m_frozen_orb"),
			"Lærer deg Frossen kule: en kjempestor iskule som fryser alt rundt målet.",
			"mfr_orb_power"
		]
	])
];
// src/core/classes/talents/paladin.ts
var PALADIN_TREES = [
	tree("paladin_holy", "Hellig", "🌟", "Lys som helbreder og brenner. Står lenge, og blir sjelden lei.", [
		[
			1,
			1,
			5,
			"ph_light",
			"Rent lys",
			"💡",
			stat({ spellPower: .02 }),
			"+2 % trolldomskraft per poeng."
		],
		[
			1,
			2,
			5,
			"ph_healing",
			"Helbredende hender",
			"🙏",
			boost(["p_holy_light", "p_flash"], {
				damage: .05,
				cast: .04
			}),
			"Hellig lys og Lysglimt går fortere."
		],
		[
			2,
			1,
			3,
			"ph_wisdom",
			"Visdom",
			"📖",
			stat({ kraftRegen: 1 }),
			"Mana kommer fortere tilbake."
		],
		[
			2,
			2,
			2,
			"ph_judgment",
			"Rettferdig dom",
			"⚖️",
			boost("p_judgment", {
				damage: .15,
				cooldown: .1
			}),
			"Dom gjør mer skade og er klar oftere."
		],
		[
			2,
			3,
			3,
			"ph_purity",
			"Renhet",
			"🕊️",
			stat({ health: .02 }),
			"+2 % liv per poeng."
		],
		[
			3,
			1,
			5,
			"ph_illumination",
			"Opplysning",
			"🔆",
			proc("crit", .2, gain({ mana: .03 })),
			"Kritiske treff kan gi deg litt mana tilbake."
		],
		[
			3,
			3,
			3,
			"ph_exorcist",
			"Eksorsist",
			"📿",
			boost("p_exorcism", {
				damage: .1,
				cast: .1
			}),
			"Eksorsisme treffer hardere og går fortere."
		],
		[
			4,
			2,
			3,
			"ph_holy_power",
			"Hellig kraft",
			"✨",
			stat({ crit: .01 }),
			"+1 % kritisk sjanse per poeng.",
			"ph_illumination"
		],
		[
			4,
			3,
			2,
			"ph_consecrate",
			"Innviet grunn",
			"🔆",
			boost("p_consecration", {
				damage: .2,
				cooldown: .1
			}),
			"Innvielse brenner mer."
		],
		[
			5,
			1,
			2,
			"ph_blessing",
			"Velsignelse",
			"😇",
			proc("cast", .05, hot("ph_blessing", .06, 6)),
			"Trolldom kan gi deg litt helbredelse over tid."
		],
		[
			5,
			2,
			1,
			"ph_holy_shock",
			"Hellig sjokk",
			"💥",
			grant("p_holy_shock"),
			"Lærer deg Hellig sjokk: skader målet og helbreder deg på en gang."
		],
		[
			5,
			3,
			3,
			"ph_lay",
			"Gode hender",
			"🤲",
			boost("p_lay_on_hands", { cooldown: .1 }),
			"Håndspåleggelse er klar oftere."
		],
		[
			6,
			2,
			3,
			"ph_imp_shock",
			"Bedre hellig sjokk",
			"⚡",
			boost("p_holy_shock", {
				damage: .1,
				cooldown: .08
			}),
			"Hellig sjokk blir sterkere og kommer oftere.",
			"ph_holy_shock"
		],
		[
			6,
			4,
			2,
			"ph_divine_favor",
			"Guddommelig gunst",
			"🍀",
			proc("hurt", .05, heal(.06)),
			"Når du blir truffet, kan lyset helbrede deg."
		],
		[
			7,
			1,
			3,
			"ph_shield",
			"Lysets boble",
			"🫧",
			boost("p_divine_shield", { cooldown: .1 }),
			"Guddommelig skjold er klart oftere."
		],
		[
			7,
			3,
			2,
			"ph_radiance",
			"Utstråling",
			"☀️",
			stat({ spellPower: .03 }),
			"+3 % trolldomskraft per poeng."
		],
		[
			8,
			2,
			3,
			"ph_infusion",
			"Lysinfusjon",
			"💉",
			proc("crit", .15, {
				k: "reset",
				spell: "p_holy_shock"
			}),
			"Kritiske treff kan gjøre Hellig sjokk klart med en gang."
		],
		[
			8,
			4,
			2,
			"ph_grace",
			"Nåde",
			"🌸",
			stat({ armor: .02 }),
			"Litt mindre skade."
		],
		[
			9,
			2,
			3,
			"ph_beacon_power",
			"Fyrlykt",
			"🔦",
			boost("p_beacon", {
				cooldown: .1,
				damage: .1
			}),
			"Lysfyr er klart oftere.",
			"ph_infusion"
		],
		[
			10,
			2,
			1,
			"ph_beacon",
			"Lysfyr",
			"🗼",
			grant("p_beacon"),
			"Lærer deg Lysfyr: 20 sekunder med helbredelse og sterkere trolldom.",
			"ph_beacon_power"
		]
	]),
	tree("paladin_prot", "Vern", "🛡️", "Skjold og hellig ild. Monstrene slår, du smiler.", [
		[
			1,
			1,
			5,
			"pp_devotion",
			"Hengivenhet",
			"🙇",
			stat({ armor: .01 }),
			"1 % mindre skade per poeng."
		],
		[
			1,
			2,
			5,
			"pp_crusader",
			"Korsfarer",
			"✝️",
			boost("p_crusader", { damage: .05 }),
			"Korsfarerslag gjør mer skade."
		],
		[
			2,
			1,
			3,
			"pp_toughness",
			"Seighet",
			"🐢",
			stat({ health: .02 }),
			"+2 % liv per poeng."
		],
		[
			2,
			2,
			2,
			"pp_hammer",
			"Tyngre hammer",
			"🔨",
			boost("p_hammer", { cooldown: .15 }),
			"Rettferdighetens hammer er klar oftere."
		],
		[
			2,
			3,
			3,
			"pp_redoubt",
			"Skanse",
			"🧱",
			proc("hurt", .08, {
				k: "buff",
				id: "pp_redoubt",
				mods: { armor: .1 },
				seconds: 6
			}),
			"Når du blir truffet, kan du ta 10 % mindre skade en stund."
		],
		[
			3,
			1,
			5,
			"pp_anticipation",
			"Forventning",
			"🔮",
			stat({ armor: .01 }),
			"Enda mindre skade."
		],
		[
			3,
			3,
			3,
			"pp_consecrate",
			"Hellig grunn",
			"🔆",
			boost("p_consecration", { damage: .15 }),
			"Innvielse brenner mer."
		],
		[
			4,
			2,
			3,
			"pp_reckoning",
			"Oppgjør",
			"↩️",
			proc("hurt", .06, strike$1(1.2, { school: "holy" })),
			"Når du blir truffet, kan du slå tilbake med hellig kraft.",
			"pp_anticipation"
		],
		[
			4,
			3,
			2,
			"pp_seal",
			"Sterkere segl",
			"🔏",
			boost("p_seal", { cooldown: .2 }),
			"Rettferdighetens segl er klart oftere."
		],
		[
			5,
			1,
			2,
			"pp_bubble",
			"Tykk boble",
			"🫧",
			boost("p_divine_shield", { cooldown: .12 }),
			"Guddommelig skjold er klart oftere."
		],
		[
			5,
			2,
			1,
			"pp_avenger",
			"Hevnerens skjold",
			"🥏",
			grant("p_avenger"),
			"Lærer deg Hevnerens skjold: kast skjoldet, lam målet og treff de rundt."
		],
		[
			5,
			3,
			3,
			"pp_holy_shield",
			"Hellig skjold",
			"🛡️",
			proc("hurt", .06, {
				k: "absorb",
				fraction: .08,
				seconds: 5
			}),
			"Når du blir truffet, kan lyset gi deg et lite skjold."
		],
		[
			6,
			2,
			3,
			"pp_imp_avenger",
			"Bedre hevnerskjold",
			"💫",
			boost("p_avenger", {
				damage: .1,
				cooldown: .08
			}),
			"Hevnerens skjold treffer hardere og oftere.",
			"pp_avenger"
		],
		[
			6,
			4,
			2,
			"pp_spirit",
			"Uknuselig ånd",
			"🧘",
			stat({ cooldown: .03 }),
			"Alle ventetider litt kortere."
		],
		[
			7,
			1,
			3,
			"pp_judge",
			"Streng dommer",
			"⚖️",
			boost("p_judgment", {
				damage: .1,
				cooldown: .05
			}),
			"Dom treffer hardere."
		],
		[
			7,
			3,
			2,
			"pp_storm",
			"Hammerstorm",
			"🌩️",
			boost("p_divine_storm", { damage: .15 }),
			"Guddommelig storm gjør mer skade."
		],
		[
			8,
			2,
			3,
			"pp_guardian",
			"Vokter",
			"🗿",
			stat({ health: .03 }),
			"+3 % liv per poeng."
		],
		[
			8,
			4,
			2,
			"pp_sanctuary",
			"Helligdom",
			"⛪",
			proc("kill", .4, heal(.05)),
			"Når noe dør, kan du få litt liv tilbake."
		],
		[
			9,
			2,
			3,
			"pp_ardent_power",
			"Glødende vilje",
			"🔥",
			boost("p_ardent", { cooldown: .1 }),
			"Ivrig forsvarer er klar oftere.",
			"pp_guardian"
		],
		[
			10,
			2,
			1,
			"pp_ardent",
			"Ivrig forsvarer",
			"🛡️",
			grant("p_ardent"),
			"Lærer deg Ivrig forsvarer: 30 % mindre skade og et skjold i 10 sekunder.",
			"pp_ardent_power"
		]
	]),
	tree("paladin_ret", "Gjengjeldelse", "⚜️", "Hellig hammer i ansiktet. Ofte. Rettferdighet med ekstra tyngde.", [
		[
			1,
			1,
			5,
			"pr_might",
			"Velsignet makt",
			"💪",
			stat({ damage: .01 }),
			"+1 % skade per poeng."
		],
		[
			1,
			2,
			5,
			"pr_crusade",
			"Korstog",
			"✝️",
			boost("p_crusader", {
				damage: .05,
				cooldown: .03
			}),
			"Korsfarerslag treffer hardere og oftere."
		],
		[
			2,
			1,
			3,
			"pr_conviction",
			"Overbevisning",
			"🎯",
			stat({ crit: .01 }),
			"+1 % kritisk sjanse per poeng."
		],
		[
			2,
			2,
			2,
			"pr_judgment",
			"Rask dom",
			"⚖️",
			boost("p_judgment", { cooldown: .15 }),
			"Dom er klar oftere."
		],
		[
			2,
			3,
			3,
			"pr_pursuit",
			"Rettferdighetens jakt",
			"🏃",
			stat({ speed: .03 }),
			"Raskere bein."
		],
		[
			3,
			1,
			5,
			"pr_two_handed",
			"Tohåndsmester",
			"🔨",
			stat({ damage: .02 }),
			"+2 % skade per poeng."
		],
		[
			3,
			3,
			3,
			"pr_vengeance",
			"Hevn",
			"😤",
			proc("crit", .2, {
				k: "buff",
				id: "pr_vengeance",
				mods: { damage: .08 },
				seconds: 8
			}),
			"Kritiske treff kan gi +8 % skade en stund."
		],
		[
			4,
			2,
			3,
			"pr_sanctified",
			"Helliget kamp",
			"🔥",
			boost(["p_exorcism", "p_divine_storm"], { damage: .1 }),
			"Eksorsisme og Guddommelig storm gjør mer skade.",
			"pr_two_handed"
		],
		[
			4,
			3,
			2,
			"pr_seal",
			"Seglets kraft",
			"🔏",
			boost("p_seal", {
				damage: .2,
				cooldown: .15
			}),
			"Rettferdighetens segl er klart oftere."
		],
		[
			5,
			1,
			2,
			"pr_heal",
			"Selvopptatt helbreder",
			"🩹",
			boost("p_flash", {
				damage: .2,
				cast: .15
			}),
			"Lysglimt helbreder mer og går fortere."
		],
		[
			5,
			2,
			1,
			"pr_verdict",
			"Tempelherrens dom",
			"⚜️",
			grant("p_verdict"),
			"Lærer deg Tempelherrens dom: et knusende hellig slag."
		],
		[
			5,
			3,
			3,
			"pr_crusader_aura",
			"Korsfarerens kappe",
			"🧥",
			stat({ attackSpeed: .02 }),
			"+2 % angrepsfart per poeng."
		],
		[
			6,
			2,
			3,
			"pr_imp_verdict",
			"Bedre dom",
			"⚜️",
			boost("p_verdict", {
				damage: .1,
				cooldown: .06
			}),
			"Tempelherrens dom treffer hardere og oftere.",
			"pr_verdict"
		],
		[
			6,
			4,
			2,
			"pr_art_of_war",
			"Krigskunst",
			"📜",
			proc("auto", .08, {
				k: "reset",
				spell: "p_exorcism"
			}),
			"Vanlige slag kan gjøre Eksorsisme klar med en gang."
		],
		[
			7,
			1,
			3,
			"pr_wrath",
			"Vrede",
			"😇",
			boost("p_wrath", { cooldown: .1 }),
			"Hevnende vrede er klar oftere."
		],
		[
			7,
			3,
			2,
			"pr_sheath",
			"Lysets slire",
			"🗡️",
			stat({ spellPower: .04 }),
			"Hellige trolldommer blir sterkere."
		],
		[
			8,
			2,
			3,
			"pr_zeal",
			"Iver",
			"⚡",
			stat({
				attackSpeed: .02,
				crit: .01
			}),
			"Raskere og farligere."
		],
		[
			8,
			4,
			2,
			"pr_repentance",
			"Anger",
			"😔",
			proc("cast", .05, aoe({
				at: "self",
				radius: 2.5,
				school: "holy",
				stun: 1.5
			})),
			"Trolldom kan lamme alt rundt deg et øyeblikk."
		],
		[
			9,
			2,
			3,
			"pr_ashbringer",
			"Askebringeren",
			"🔥",
			all(stat({ damage: .02 }), boost("p_ashes", { cooldown: .05 })),
			"Mer skade, og Askens kjølvann er klar oftere.",
			"pr_zeal"
		],
		[
			10,
			2,
			1,
			"pr_ashes",
			"Askens kjølvann",
			"🔥",
			grant("p_ashes"),
			"Lærer deg Askens kjølvann: en bølge av hellig ild som lammer alt rundt deg.",
			"pr_ashbringer"
		]
	])
];
// src/core/classes/talents/priest.ts
var PRIEST_TREES = [
	tree("priest_disc", "Disiplin", "📿", "Skjold og straff i like store doser. Tar imot slagene og deler ut flere.", [
		[
			1,
			1,
			5,
			"pd_shield",
			"Bedre skjold",
			"🛡️",
			boost("pr_shield", {
				cooldown: .05,
				cost: .03
			}),
			"Maktord: Skjold er klart oftere og koster mindre."
		],
		[
			1,
			2,
			5,
			"pd_twin",
			"Tvillingdisipliner",
			"⚖️",
			stat({ spellPower: .01 }),
			"+1 % trolldomskraft per poeng."
		],
		[
			2,
			1,
			3,
			"pd_silent",
			"Stille ro",
			"🤫",
			stat({ kraftRegen: 1 }),
			"Mana kommer fortere tilbake."
		],
		[
			2,
			2,
			2,
			"pd_scream",
			"Høyere skrik",
			"😱",
			boost("pr_scream", { cooldown: .15 }),
			"Psykisk skrik er klart oftere."
		],
		[
			2,
			3,
			3,
			"pd_martyr",
			"Martyr",
			"✝️",
			stat({ health: .02 }),
			"+2 % liv per poeng."
		],
		[
			3,
			1,
			5,
			"pd_inner_focus",
			"Indre fokus",
			"🧘",
			stat({ crit: .01 }),
			"+1 % kritisk sjanse per poeng."
		],
		[
			3,
			3,
			3,
			"pd_absolution",
			"Syndsforlatelse",
			"🕊️",
			boost(["pr_smite", "pr_holy_fire"], { cost: .06 }),
			"Straff og Hellig ild koster mindre."
		],
		[
			4,
			2,
			3,
			"pd_meditation",
			"Meditasjon",
			"🪷",
			proc("cast", .08, gain({ mana: .04 })),
			"Trolldom kan gi mana tilbake.",
			"pd_inner_focus"
		],
		[
			4,
			3,
			2,
			"pd_smite",
			"Hard straff",
			"☀️",
			boost("pr_smite", { damage: .1 }),
			"Straff gjør mer skade."
		],
		[
			5,
			1,
			2,
			"pd_focused_will",
			"Fokusert vilje",
			"💎",
			stat({ armor: .02 }),
			"Mindre skade."
		],
		[
			5,
			2,
			1,
			"pd_penance",
			"Bot",
			"📿",
			grant("pr_penance"),
			"Lærer deg Bot: tre lysstråler som skader målet og helbreder deg."
		],
		[
			5,
			3,
			3,
			"pd_atonement",
			"Soning",
			"🙏",
			proc("cast", .1, heal(.03)),
			"Trolldom kan helbrede deg litt."
		],
		[
			6,
			2,
			3,
			"pd_imp_penance",
			"Strengere bot",
			"📿",
			boost("pr_penance", {
				damage: .1,
				cooldown: .08
			}),
			"Bot gjør mer skade og kommer oftere.",
			"pd_penance"
		],
		[
			6,
			4,
			2,
			"pd_borrowed",
			"Lånt tid",
			"⏳",
			boost("pr_shield", { cooldown: .15 }),
			"Skjoldet er klart enda oftere."
		],
		[
			7,
			1,
			3,
			"pd_grace",
			"Nåde",
			"🌸",
			proc("hurt", .06, absorb(.08, 5)),
			"Når du blir truffet, kan lyset gi deg et lite skjold."
		],
		[
			7,
			3,
			2,
			"pd_aegis",
			"Guddommelig vern",
			"🔰",
			stat({
				health: .02,
				armor: .01
			}),
			"Tøffere."
		],
		[
			8,
			2,
			3,
			"pd_rapture",
			"Henrykkelse",
			"😇",
			stat({ spellPower: .03 }),
			"+3 % trolldomskraft per poeng."
		],
		[
			8,
			4,
			2,
			"pd_purge",
			"Rensing",
			"🔥",
			proc("crit", .2, {
				k: "reset",
				spell: "pr_penance"
			}),
			"Kritiske treff kan gjøre Bot klar med en gang."
		],
		[
			9,
			2,
			3,
			"pd_power",
			"Kraftkilde",
			"🔋",
			boost("pr_power_infusion", { cooldown: .1 }),
			"Kraftinfusjon er klar oftere.",
			"pd_rapture"
		],
		[
			10,
			2,
			1,
			"pd_power_infusion",
			"Kraftinfusjon",
			"💪",
			grant("pr_power_infusion"),
			"Lærer deg Kraftinfusjon: raskere og sterkere trolldom i 15 sekunder.",
			"pd_power"
		]
	]),
	tree("priest_holy", "Hellig", "✨", "Store helbredelser og hellig ild. Den som står igjen til slutt.", [
		[
			1,
			1,
			5,
			"phh_healing_focus",
			"Helbredende fokus",
			"🙏",
			boost(["pr_flash", "pr_greater_heal"], { cast: .04 }),
			"Helbredelse går fortere."
		],
		[
			1,
			2,
			5,
			"phh_holy_specialization",
			"Hellig spesialisering",
			"✨",
			stat({ crit: .01 }),
			"+1 % kritisk sjanse per poeng."
		],
		[
			2,
			1,
			3,
			"phh_renew",
			"Bedre fornyelse",
			"🌿",
			boost("pr_renew", { cost: .1 }),
			"Fornyelse koster mindre."
		],
		[
			2,
			2,
			2,
			"phh_holy_fire",
			"Brennende lys",
			"🔥",
			boost("pr_holy_fire", {
				damage: .15,
				cooldown: .1
			}),
			"Hellig ild brenner mer."
		],
		[
			2,
			3,
			3,
			"phh_inspiration",
			"Inspirasjon",
			"💡",
			proc("crit", .3, absorb(.06, 6)),
			"Kritiske treff kan gi deg et lite skjold."
		],
		[
			3,
			1,
			5,
			"phh_divine_fury",
			"Guddommelig vrede",
			"⚡",
			boost([
				"pr_smite",
				"pr_holy_fire",
				"pr_greater_heal"
			], { cast: .03 }),
			"Straff, Hellig ild og Stort helbred går fortere."
		],
		[
			3,
			3,
			3,
			"phh_spirit",
			"Åndens styrke",
			"👻",
			stat({ kraftRegen: 1 }),
			"Mana kommer fortere tilbake."
		],
		[
			4,
			2,
			3,
			"phh_searing",
			"Brennende lys",
			"☀️",
			boost([
				"pr_smite",
				"pr_holy_fire",
				"pr_nova"
			], { damage: .08 }),
			"Hellig skade blir sterkere.",
			"phh_divine_fury"
		],
		[
			4,
			3,
			2,
			"phh_nova",
			"Bedre nova",
			"💫",
			boost("pr_nova", {
				damage: .15,
				cost: .1
			}),
			"Hellig nova gjør mer skade og koster mindre."
		],
		[
			5,
			1,
			2,
			"phh_reach",
			"Lang rekkevidde",
			"🔭",
			stat({ speed: .03 }),
			"Raskere bein."
		],
		[
			5,
			2,
			1,
			"phh_guardian",
			"Vokterengel",
			"👼",
			grant("pr_guardian"),
			"Lærer deg Vokterengel: en engel helbreder deg og holder skjold over deg."
		],
		[
			5,
			3,
			3,
			"phh_blessed",
			"Velsignet helbredelse",
			"💛",
			boost([
				"pr_flash",
				"pr_greater_heal",
				"pr_renew"
			], { cost: .05 }),
			"Helbredelse koster mindre."
		],
		[
			6,
			2,
			3,
			"phh_imp_guardian",
			"Nærværende engel",
			"😇",
			boost("pr_guardian", { cooldown: .1 }),
			"Vokterengel er klar oftere.",
			"phh_guardian"
		],
		[
			6,
			4,
			2,
			"phh_surge",
			"Lysbølge",
			"🌊",
			proc("cast", .08, {
				k: "reset",
				spell: "pr_holy_fire"
			}),
			"Trolldom kan gjøre Hellig ild klar igjen."
		],
		[
			7,
			1,
			3,
			"phh_spiritual_guidance",
			"Åndelig veiledning",
			"🧭",
			stat({ spellPower: .02 }),
			"+2 % trolldomskraft per poeng."
		],
		[
			7,
			3,
			2,
			"phh_serendipity",
			"Lykketreff",
			"🍀",
			proc("cast", .1, gain({ mana: .03 })),
			"Trolldom kan gi mana tilbake."
		],
		[
			8,
			2,
			3,
			"phh_redemption",
			"Frelsens ånd",
			"🕊️",
			stat({ health: .03 }),
			"+3 % liv per poeng."
		],
		[
			8,
			4,
			2,
			"phh_chakra",
			"Chakra",
			"🌀",
			proc("hurt", .08, hot("phh_chakra", .06, 6)),
			"Når du blir truffet, kan du få helbredelse over tid."
		],
		[
			9,
			2,
			3,
			"phh_choir",
			"Englekor",
			"🎶",
			boost("pr_hymn", {
				cooldown: .1,
				damage: .15
			}),
			"Guddommelig hymne er klar oftere.",
			"phh_redemption"
		],
		[
			10,
			2,
			1,
			"phh_hymn",
			"Guddommelig hymne",
			"🎶",
			grant("pr_hymn"),
			"Lærer deg Guddommelig hymne: helbreder deg og brenner fiender rundt deg.",
			"phh_choir"
		]
	]),
	tree("priest_shadow", "Skygge", "🌑", "Smerte, galskap og tomrommet. Prest om dagen, mareritt om natten.", [
		[
			1,
			1,
			5,
			"ps_affinity",
			"Skyggetilhørighet",
			"🖤",
			boost([
				"pr_swp",
				"pr_mind_blast",
				"pr_mind_flay"
			], { cost: .04 }),
			"Skyggetrolldom koster mindre."
		],
		[
			1,
			2,
			5,
			"ps_darkness",
			"Mørke",
			"🌑",
			boost([
				"pr_swp",
				"pr_mind_blast",
				"pr_mind_flay",
				"pr_vampiric"
			], { damage: .02 }),
			"Skyggetrolldom gjør mer skade."
		],
		[
			2,
			1,
			3,
			"ps_pain",
			"Mer smerte",
			"😖",
			boost("pr_swp", { damage: .1 }),
			"Skyggeord: Smerte gjør mer skade."
		],
		[
			2,
			2,
			2,
			"ps_scream",
			"Mørkt skrik",
			"😱",
			boost("pr_scream", { cooldown: .15 }),
			"Psykisk skrik er klart oftere."
		],
		[
			2,
			3,
			3,
			"ps_focus",
			"Skyggefokus",
			"🎯",
			stat({ crit: .01 }),
			"+1 % kritisk sjanse per poeng."
		],
		[
			3,
			1,
			5,
			"ps_mind_blast",
			"Sinnsmester",
			"🧠",
			boost("pr_mind_blast", {
				damage: .04,
				cooldown: .04
			}),
			"Sinnssprengning treffer hardere og oftere."
		],
		[
			3,
			3,
			3,
			"ps_weaving",
			"Skyggevev",
			"🕸️",
			proc("cast", .15, {
				k: "buff",
				id: "ps_weaving",
				mods: { spellPower: .05 },
				seconds: 10
			}),
			"Trolldom kan gjøre neste skygger sterkere."
		],
		[
			4,
			2,
			3,
			"ps_flay",
			"Bedre sinnspisk",
			"🌀",
			boost("pr_mind_flay", { damage: .1 }),
			"Sinnspisk gjør mer skade.",
			"ps_mind_blast"
		],
		[
			4,
			3,
			2,
			"ps_embrace",
			"Vampyrens favn",
			"🧛",
			stat({ lifesteal: .015 }),
			"Stjel litt av skaden som liv."
		],
		[
			5,
			1,
			2,
			"ps_silence",
			"Stillhet",
			"🤐",
			proc("crit", .1, {
				k: "debuff",
				stun: 1
			}),
			"Kritiske treff kan lamme målet et øyeblikk."
		],
		[
			5,
			2,
			1,
			"ps_vampiric",
			"Vampyrberøring",
			"🧛",
			grant("pr_vampiric"),
			"Lærer deg Vampyrberøring: suger livet ut av målet og gir deg litt av det."
		],
		[
			5,
			3,
			3,
			"ps_power",
			"Skyggekraft",
			"🔮",
			stat({ critDamage: .08 }),
			"Kritiske treff gjør mer skade."
		],
		[
			6,
			2,
			3,
			"ps_imp_vt",
			"Dypere bitt",
			"🦇",
			boost("pr_vampiric", { damage: .12 }),
			"Vampyrberøring gjør mer skade.",
			"ps_vampiric"
		],
		[
			6,
			4,
			2,
			"ps_dispersion",
			"Tåkeform",
			"🌫️",
			boost("pr_dispersion", { cooldown: .15 }),
			"Spredning er klar oftere."
		],
		[
			7,
			1,
			3,
			"ps_shadowfiend",
			"Sulten ånd",
			"👻",
			boost("pr_shadowfiend", {
				cooldown: .1,
				damage: .15
			}),
			"Skyggeånden kommer oftere og biter hardere."
		],
		[
			7,
			3,
			2,
			"ps_misery",
			"Elendighet",
			"😩",
			stat({ spellPower: .03 }),
			"+3 % trolldomskraft per poeng."
		],
		[
			8,
			2,
			3,
			"ps_shadowform",
			"Skyggeham",
			"🌚",
			all(stat({
				spellPower: .02,
				armor: .01
			})),
			"Sterkere skygger og litt mindre skade."
		],
		[
			8,
			4,
			2,
			"ps_madness",
			"Galskap",
			"🤪",
			proc("kill", .5, aoe({
				at: "self",
				radius: 3,
				amount: 12,
				school: "shadow"
			})),
			"Når noe dør, kan galskapen spre seg."
		],
		[
			9,
			2,
			3,
			"ps_void_power",
			"Tomrommets kall",
			"🕳️",
			boost("pr_void", {
				cooldown: .1,
				damage: .1
			}),
			"Tomromsutbrudd kommer oftere og treffer hardere.",
			"ps_shadowform"
		],
		[
			10,
			2,
			1,
			"ps_void",
			"Tomromsutbrudd",
			"🕳️",
			grant("pr_void"),
			"Lærer deg Tomromsutbrudd: stor skade og sterkere skygger i 15 sekunder.",
			"ps_void_power"
		]
	])
];
// src/core/classes/talents/rogue.ts
var ROGUE_TREES = [
	tree("rogue_assa", "Snikmord", "🧪", "Gift og store finaler. Sakte død, men sikker.", [
		[
			1,
			1,
			5,
			"ra_malice",
			"Ondskap",
			"😈",
			stat({ crit: .01 }),
			"+1 % kritisk sjanse per poeng."
		],
		[
			1,
			2,
			5,
			"ra_eviscerate",
			"Bedre oppsprett",
			"🔪",
			boost("r_eviscerate", { damage: .04 }),
			"Sprette opp gjør mer skade."
		],
		[
			2,
			1,
			3,
			"ra_ruthless",
			"Hensynsløs",
			"🎲",
			proc("kill", .3, gain({ combo: 1 })),
			"Når noe dør, kan du få et kombopoeng."
		],
		[
			2,
			2,
			2,
			"ra_poison",
			"Sterkere gift",
			"🧪",
			boost("r_poison", { cooldown: .2 }),
			"Dødelig gift er klar oftere."
		],
		[
			2,
			3,
			3,
			"ra_lethality",
			"Dødelighet",
			"💀",
			stat({ critDamage: .06 }),
			"Kritiske treff gjør mer skade."
		],
		[
			3,
			1,
			5,
			"ra_vile",
			"Vemmelig gift",
			"🤮",
			proc("auto", .06, dot("ra_vile", 10, 6, "nature", 2)),
			"Vanlige slag kan forgifte målet."
		],
		[
			3,
			3,
			3,
			"ra_relentless",
			"Ubønnhørlig",
			"🔁",
			proc("cast", .08, gain({ energy: 20 })),
			"Trolldom kan gi tilbake energi."
		],
		[
			4,
			2,
			3,
			"ra_rupture",
			"Dypere sår",
			"🩸",
			boost("r_rupture", { damage: .12 }),
			"Blødende sår blør mer.",
			"ra_vile"
		],
		[
			4,
			3,
			2,
			"ra_murder",
			"Mord",
			"🗡️",
			stat({ damage: .02 }),
			"+2 % skade per poeng."
		],
		[
			5,
			1,
			2,
			"ra_quick_recovery",
			"Rask bedring",
			"🩹",
			stat({
				health: .02,
				potionHeal: .03
			}),
			"Mer liv, og drikkene helbreder mer."
		],
		[
			5,
			2,
			1,
			"ra_mutilate",
			"Lemlesting",
			"🗡️",
			grant("r_mutilate"),
			"Lærer deg Lemlesting: to dolker på en gang, to kombopoeng."
		],
		[
			5,
			3,
			3,
			"ra_seal",
			"Seglet skjebne",
			"📜",
			proc("crit", .2, gain({ combo: 1 })),
			"Kritiske treff kan gi et ekstra kombopoeng."
		],
		[
			6,
			2,
			3,
			"ra_imp_mutilate",
			"Skarpere dolker",
			"🔪",
			boost("r_mutilate", {
				damage: .08,
				cost: .05
			}),
			"Lemlesting treffer hardere og koster mindre.",
			"ra_mutilate"
		],
		[
			6,
			4,
			2,
			"ra_cheat_death",
			"Lure døden",
			"🃏",
			proc("hurt", .04, {
				k: "absorb",
				fraction: .2,
				seconds: 3
			}),
			"Når du blir truffet, kan du unngå de neste slagene."
		],
		[
			7,
			1,
			3,
			"ra_kidney",
			"Nyrespesialist",
			"👊",
			boost("r_kidney", { cooldown: .1 }),
			"Nyreslag er klart oftere."
		],
		[
			7,
			3,
			2,
			"ra_master_poisoner",
			"Giftblander",
			"⚗️",
			boost(["r_rupture", "r_poison"], { damage: .1 }),
			"Gift og blødning gjør mer skade."
		],
		[
			8,
			2,
			3,
			"ra_venom",
			"Gift i blodet",
			"🐍",
			stat({
				damage: .02,
				crit: .01
			}),
			"Mer skade og kritiske treff."
		],
		[
			8,
			4,
			2,
			"ra_blindside",
			"Blindside",
			"🙈",
			proc("auto", .05, {
				k: "reset",
				spell: "r_mutilate"
			}),
			"Vanlige slag kan gjøre Lemlesting klar med en gang."
		],
		[
			9,
			2,
			3,
			"ra_grudge",
			"Nag",
			"😠",
			boost("r_vendetta", { cooldown: .1 }),
			"Vendetta er klar oftere.",
			"ra_venom"
		],
		[
			10,
			2,
			1,
			"ra_vendetta",
			"Vendetta",
			"🎭",
			grant("r_vendetta"),
			"Lærer deg Vendetta: +30 % skade i 15 sekunder.",
			"ra_grudge"
		]
	]),
	tree("rogue_outlaw", "Fredløs", "🏴‍☠️", "Rask, frekk og overalt. Kniver i alle retninger.", [
		[
			1,
			1,
			5,
			"ro_sinister",
			"Bedre lumsk stikk",
			"🗡️",
			boost("r_sinister", {
				damage: .04,
				cost: .03
			}),
			"Lumsk stikk gjør mer skade og koster mindre."
		],
		[
			1,
			2,
			5,
			"ro_dual",
			"To kniver",
			"🤲",
			stat({ attackSpeed: .02 }),
			"+2 % angrepsfart per poeng."
		],
		[
			2,
			1,
			3,
			"ro_gouge",
			"Bedre øyestikk",
			"👁️",
			boost("r_gouge", { cooldown: .15 }),
			"Øyestikk er klart oftere."
		],
		[
			2,
			2,
			2,
			"ro_sprint",
			"Lange bein",
			"🏃",
			boost("r_sprint", { cooldown: .2 }),
			"Sprint er klar oftere."
		],
		[
			2,
			3,
			3,
			"ro_lightning",
			"Lynreflekser",
			"⚡",
			stat({
				armor: .01,
				speed: .02
			}),
			"Raskere og litt tøffere."
		],
		[
			3,
			1,
			5,
			"ro_precision",
			"Presisjon",
			"🎯",
			stat({
				damage: .01,
				crit: .005
			}),
			"Mer skade og litt flere kritiske treff."
		],
		[
			3,
			3,
			3,
			"ro_riposte",
			"Parade",
			"🤺",
			proc("hurt", .08, strike$1(1)),
			"Når du blir truffet, kan du stikke tilbake."
		],
		[
			4,
			2,
			3,
			"ro_combat_potency",
			"Kampkraft",
			"💪",
			proc("auto", .1, gain({ energy: 10 })),
			"Vanlige slag kan gi energi.",
			"ro_precision"
		],
		[
			4,
			3,
			2,
			"ro_snd",
			"Lengre kutt",
			"✂️",
			boost("r_snd", { cost: .2 }),
			"Skjær og kutt koster mindre."
		],
		[
			5,
			1,
			2,
			"ro_evasion",
			"Bedre unnvikelse",
			"💨",
			boost("r_evasion", { cooldown: .15 }),
			"Unnvikelse er klar oftere."
		],
		[
			5,
			2,
			1,
			"ro_flurry",
			"Klingevirvel",
			"🌀",
			grant("r_flurry"),
			"Lærer deg Klingevirvel: snurr med dolkene og bli raskere."
		],
		[
			5,
			3,
			3,
			"ro_ruthless",
			"Brutal finale",
			"🔪",
			boost(["r_eviscerate", "r_kidney"], { damage: .08 }),
			"Sprette opp og Nyreslag gjør mer skade."
		],
		[
			6,
			2,
			3,
			"ro_imp_flurry",
			"Bedre virvel",
			"🌀",
			boost("r_flurry", {
				damage: .1,
				cooldown: .08
			}),
			"Klingevirvel treffer hardere og oftere.",
			"ro_flurry"
		],
		[
			6,
			4,
			2,
			"ro_fan",
			"Knivkaster",
			"🌸",
			boost("r_fan", {
				damage: .15,
				cost: .1
			}),
			"Knivvifte gjør mer skade og koster mindre."
		],
		[
			7,
			1,
			3,
			"ro_aggression",
			"Aggresjon",
			"😤",
			boost(["r_sinister", "r_eviscerate"], { damage: .06 }),
			"Lumsk stikk og Sprette opp treffer hardere."
		],
		[
			7,
			3,
			2,
			"ro_restless",
			"Rastløse klinger",
			"⏩",
			proc("cast", .1, {
				k: "reset",
				spell: "r_flurry"
			}),
			"Trolldom kan gjøre Klingevirvel klar igjen."
		],
		[
			8,
			2,
			3,
			"ro_surprise",
			"Overraskelsesangrep",
			"🎁",
			stat({
				attackSpeed: .02,
				damage: .01
			}),
			"Raskere og sterkere."
		],
		[
			8,
			4,
			2,
			"ro_adrenaline",
			"Adrenalin",
			"💉",
			proc("crit", .1, gain({ energy: 30 })),
			"Kritiske treff kan gi mye energi."
		],
		[
			9,
			2,
			3,
			"ro_spree_power",
			"Rusens kraft",
			"⚡",
			boost("r_killing_spree", {
				cooldown: .1,
				damage: .1
			}),
			"Drapsrus kommer oftere og treffer hardere.",
			"ro_surprise"
		],
		[
			10,
			2,
			1,
			"ro_killing_spree",
			"Drapsrus",
			"⚡",
			grant("r_killing_spree"),
			"Lærer deg Drapsrus: seks lynraske stikk på to sekunder, mens du beveger deg.",
			"ro_spree_power"
		]
	]),
	tree("rogue_sub", "Skygge", "🌑", "Fra mørket, med et smil. Kritiske treff og forsvinningsnummer.", [
		[
			1,
			1,
			5,
			"rs_master",
			"Bakholdsmester",
			"🥷",
			stat({ crit: .01 }),
			"+1 % kritisk sjanse per poeng."
		],
		[
			1,
			2,
			5,
			"rs_camouflage",
			"Kamuflasje",
			"🌿",
			stat({ armor: .01 }),
			"Mindre skade."
		],
		[
			2,
			1,
			3,
			"rs_opportunity",
			"Anledning",
			"🚪",
			stat({ critDamage: .06 }),
			"Kritiske treff gjør mer skade."
		],
		[
			2,
			2,
			2,
			"rs_vanish",
			"Bedre forsvinning",
			"🫥",
			boost("r_vanish", { cooldown: .15 }),
			"Forsvinne er klart oftere."
		],
		[
			2,
			3,
			3,
			"rs_elusive",
			"Unnvikende",
			"💨",
			boost(["r_evasion", "r_cloak"], { cooldown: .08 }),
			"Unnvikelse og Skyggekappe er klare oftere."
		],
		[
			3,
			1,
			5,
			"rs_deadliness",
			"Dødelighet",
			"☠️",
			stat({ damage: .02 }),
			"+2 % skade per poeng."
		],
		[
			3,
			3,
			3,
			"rs_initiative",
			"Initiativ",
			"🏁",
			proc("cast", .1, gain({ combo: 1 })),
			"Trolldom kan gi et ekstra kombopoeng."
		],
		[
			4,
			2,
			3,
			"rs_serrated",
			"Taggete blad",
			"🪚",
			proc("auto", .06, dot("rs_serrated", 10, 6, "physical", 2)),
			"Vanlige slag kan få målet til å blø.",
			"rs_deadliness"
		],
		[
			4,
			3,
			2,
			"rs_step",
			"Skyggedanser",
			"👣",
			boost("r_shadowstep", { cooldown: .15 }),
			"Skyggesteg er klart oftere."
		],
		[
			5,
			1,
			2,
			"rs_heightened",
			"Skjerpede sanser",
			"👂",
			stat({ speed: .03 }),
			"Raskere bein."
		],
		[
			5,
			2,
			1,
			"rs_hemorrhage",
			"Blødning",
			"💉",
			grant("r_hemorrhage"),
			"Lærer deg Blødning: et stikk som blør og gir et kombopoeng."
		],
		[
			5,
			3,
			3,
			"rs_premeditation",
			"Overlagt",
			"🧠",
			proc("kill", .4, gain({ combo: 2 })),
			"Når noe dør, kan du få to kombopoeng."
		],
		[
			6,
			2,
			3,
			"rs_imp_hemo",
			"Dypere blødning",
			"🩸",
			boost("r_hemorrhage", {
				damage: .1,
				cost: .06
			}),
			"Blødning treffer hardere og koster mindre.",
			"rs_hemorrhage"
		],
		[
			6,
			4,
			2,
			"rs_cheap",
			"Billig triks",
			"🎩",
			boost(["r_gouge", "r_kidney"], { cooldown: .1 }),
			"Øyestikk og Nyreslag er klare oftere."
		],
		[
			7,
			1,
			3,
			"rs_sinister_calling",
			"Lumsk kall",
			"📞",
			stat({ critDamage: .06 }),
			"Kritiske treff gjør enda mer skade."
		],
		[
			7,
			3,
			2,
			"rs_night",
			"Nattens kappe",
			"🌙",
			proc("hurt", .05, {
				k: "buff",
				id: "rs_night",
				mods: { armor: .3 },
				seconds: 3
			}),
			"Når du blir truffet, kan skyggene skjule deg et øyeblikk."
		],
		[
			8,
			2,
			3,
			"rs_find_weakness",
			"Finn svakheten",
			"🔍",
			proc("crit", .1, control({ stun: .8 })),
			"Kritiske treff kan lamme målet et øyeblikk."
		],
		[
			8,
			4,
			2,
			"rs_honor",
			"Ære blant tyver",
			"🤝",
			proc("crit", .25, gain({ combo: 1 })),
			"Kritiske treff kan gi kombopoeng."
		],
		[
			9,
			2,
			3,
			"rs_dance_master",
			"Dansemester",
			"🕺",
			boost("r_shadow_dance", { cooldown: .1 }),
			"Skyggedans er klar oftere.",
			"rs_find_weakness"
		],
		[
			10,
			2,
			1,
			"rs_shadow_dance",
			"Skyggedans",
			"💃",
			grant("r_shadow_dance"),
			"Lærer deg Skyggedans: +40 % kritisk sjanse i 8 sekunder.",
			"rs_dance_master"
		]
	])
];
// src/core/classes/talents/shaman.ts
var SHAMAN_TREES = [
	tree("shaman_elem", "Elementer", "⚡", "Lyn og lava på avstand. Stå stille, kast stort.", [
		[
			1,
			1,
			5,
			"se_convection",
			"Konveksjon",
			"🌡️",
			boost([
				"s_lightning",
				"s_chain",
				"s_lava_burst"
			], { cost: .04 }),
			"Lyn og lava koster mindre mana."
		],
		[
			1,
			2,
			5,
			"se_concussion",
			"Hjernerystelse",
			"💫",
			boost([
				"s_lightning",
				"s_chain",
				"s_earth_shock",
				"s_flame_shock",
				"s_frost_shock"
			], { damage: .02 }),
			"Lyn og sjokk gjør mer skade."
		],
		[
			2,
			1,
			3,
			"se_call_flame",
			"Flammenes kall",
			"🔥",
			boost([
				"s_searing",
				"s_magma",
				"s_flame_shock"
			], { damage: .1 }),
			"Ildtotemer og Flammesjokk gjør mer skade."
		],
		[
			2,
			2,
			2,
			"se_shock",
			"Sjokkmester",
			"⚡",
			boost([
				"s_earth_shock",
				"s_flame_shock",
				"s_frost_shock"
			], { cooldown: .1 }),
			"Sjokkene er klare oftere."
		],
		[
			2,
			3,
			3,
			"se_reverberation",
			"Gjenklang",
			"🔊",
			stat({ kraftRegen: 1 }),
			"Mana kommer fortere tilbake."
		],
		[
			3,
			1,
			5,
			"se_fury",
			"Elementenes raseri",
			"🌩️",
			stat({ critDamage: .08 }),
			"Kritiske trolldommer gjør mer skade."
		],
		[
			3,
			3,
			3,
			"se_focus",
			"Elementfokus",
			"🎯",
			proc("crit", .2, gain({ mana: .04 })),
			"Kritiske treff kan gi mana tilbake."
		],
		[
			4,
			2,
			3,
			"se_precision",
			"Presisjon",
			"🔭",
			stat({ crit: .01 }),
			"+1 % kritisk sjanse per poeng.",
			"se_fury"
		],
		[
			4,
			3,
			2,
			"se_lightning_mastery",
			"Lynmester",
			"⚡",
			boost(["s_lightning", "s_chain"], { cast: .06 }),
			"Lynnedslag og Kjedelyn går fortere."
		],
		[
			5,
			1,
			2,
			"se_ancestral",
			"Forfedrenes vern",
			"🗿",
			stat({ armor: .02 }),
			"Mindre skade."
		],
		[
			5,
			2,
			1,
			"se_lava",
			"Lavautbrudd",
			"🌋",
			grant("s_lava_burst"),
			"Lærer deg Lavautbrudd: et stort utbrudd av lava."
		],
		[
			5,
			3,
			3,
			"se_power",
			"Stormens kraft",
			"🌪️",
			stat({ spellPower: .03 }),
			"+3 % trolldomskraft per poeng."
		],
		[
			6,
			2,
			3,
			"se_lava_flows",
			"Lavastrømmer",
			"🔥",
			boost("s_lava_burst", {
				damage: .1,
				cooldown: .06
			}),
			"Lavautbrudd treffer hardere og oftere.",
			"se_lava"
		],
		[
			6,
			4,
			2,
			"se_surge",
			"Lavabølge",
			"🌊",
			proc("crit", .1, {
				k: "reset",
				spell: "s_lava_burst"
			}),
			"Kritiske treff kan gjøre Lavautbrudd klart med en gang."
		],
		[
			7,
			1,
			3,
			"se_overload",
			"Overbelastning",
			"⚡",
			proc("cast", .08, {
				k: "damage",
				amount: 14,
				school: "nature"
			}),
			"Trolldom kan sende et ekstra lyn."
		],
		[
			7,
			3,
			2,
			"se_totems",
			"Totemmester",
			"🗿",
			boost([
				"s_searing",
				"s_magma",
				"s_fire_elemental"
			], { cooldown: .1 }),
			"Ildtotemer og Ildelementar kommer oftere."
		],
		[
			8,
			2,
			3,
			"se_mastery",
			"Elementmester",
			"🌀",
			stat({
				spellPower: .03,
				crit: .01
			}),
			"Sterkere og mer kritisk trolldom."
		],
		[
			8,
			4,
			2,
			"se_echo",
			"Ekko",
			"🔁",
			proc("cast", .05, {
				k: "reset",
				spell: "s_chain"
			}),
			"Trolldom kan gjøre Kjedelyn klart igjen."
		],
		[
			9,
			2,
			3,
			"se_tremor",
			"Skjelvende jord",
			"🫨",
			boost("s_earthquake", {
				damage: .12,
				cooldown: .06
			}),
			"Jordskjelv gjør mer skade og kommer oftere.",
			"se_mastery"
		],
		[
			10,
			2,
			1,
			"se_earthquake",
			"Jordskjelv",
			"🫨",
			grant("s_earthquake"),
			"Lærer deg Jordskjelv: rist rommet rundt målet i 4 sekunder.",
			"se_tremor"
		]
	]),
	tree("shaman_enh", "Forsterkning", "🌩️", "Øks i den ene hånden, storm i den andre. Tett på og elektrisk.", [
		[
			1,
			1,
			5,
			"sn_ancestral",
			"Forfedrenes kunnskap",
			"📿",
			stat({ damage: .01 }),
			"+1 % skade per poeng."
		],
		[
			1,
			2,
			5,
			"sn_shield",
			"Lynvakt",
			"🔵",
			boost("s_lightning_shield", { cooldown: .06 }),
			"Lynskjold er klart oftere."
		],
		[
			2,
			1,
			3,
			"sn_guardian",
			"Vokterånd",
			"🛡️",
			stat({
				armor: .01,
				health: .01
			}),
			"Tøffere."
		],
		[
			2,
			2,
			2,
			"sn_thundering",
			"Tordnende slag",
			"⚡",
			stat({ crit: .01 }),
			"+1 % kritisk sjanse per poeng."
		],
		[
			2,
			3,
			3,
			"sn_enhancing",
			"Forsterkende totemer",
			"🗿",
			boost([
				"s_searing",
				"s_magma",
				"s_healing_totem"
			], { damage: .15 }),
			"Totemene virker bedre."
		],
		[
			3,
			1,
			5,
			"sn_flurry",
			"Øksestorm",
			"🪓",
			proc("crit", .15, {
				k: "buff",
				id: "sn_flurry",
				mods: { attackSpeed: .25 },
				seconds: 4
			}),
			"Kritiske treff kan gjøre de neste slagene raskere."
		],
		[
			3,
			3,
			3,
			"sn_toughness",
			"Seighet",
			"🐢",
			stat({ health: .02 }),
			"+2 % liv per poeng."
		],
		[
			4,
			2,
			3,
			"sn_weapon_mastery",
			"Våpenmester",
			"🏅",
			stat({ damage: .02 }),
			"+2 % skade per poeng.",
			"sn_flurry"
		],
		[
			4,
			3,
			2,
			"sn_spirit_weapons",
			"Åndevåpen",
			"👻",
			stat({ attackSpeed: .02 }),
			"+2 % angrepsfart per poeng."
		],
		[
			5,
			1,
			2,
			"sn_wolf",
			"Ulvens fart",
			"🐺",
			stat({ speed: .04 }),
			"Raskere bein."
		],
		[
			5,
			2,
			1,
			"sn_stormstrike",
			"Stormslag",
			"🌩️",
			grant("s_stormstrike"),
			"Lærer deg Stormslag: et elektrisk økseslag som gjør neste trolldom sterkere."
		],
		[
			5,
			3,
			3,
			"sn_windfury",
			"Vindraseri",
			"🌬️",
			proc("auto", .04, strike$1(1)),
			"Vanlige slag kan gi et ekstra slag."
		],
		[
			6,
			2,
			3,
			"sn_imp_storm",
			"Bedre stormslag",
			"⛈️",
			boost("s_stormstrike", {
				damage: .1,
				cooldown: .06
			}),
			"Stormslag treffer hardere og oftere.",
			"sn_stormstrike"
		],
		[
			6,
			4,
			2,
			"sn_lava_lash",
			"Lavapisk",
			"🔥",
			proc("auto", .05, {
				k: "damage",
				amount: 10,
				school: "fire"
			}),
			"Vanlige slag kan brenne."
		],
		[
			7,
			1,
			3,
			"sn_static",
			"Statisk sjokk",
			"⚡",
			proc("auto", .05, {
				k: "damage",
				amount: 8,
				school: "nature"
			}),
			"Vanlige slag kan gi et lite sjokk."
		],
		[
			7,
			3,
			2,
			"sn_shocks",
			"Raske sjokk",
			"💥",
			boost([
				"s_earth_shock",
				"s_flame_shock",
				"s_frost_shock"
			], {
				cooldown: .1,
				damage: .1
			}),
			"Sjokkene er klare oftere."
		],
		[
			8,
			2,
			3,
			"sn_maelstrom",
			"Malstrøm",
			"🌀",
			proc("auto", .06, {
				k: "reset",
				spell: "s_lightning"
			}),
			"Vanlige slag kan gjøre lyn klare med en gang."
		],
		[
			8,
			4,
			2,
			"sn_shamanistic",
			"Sjamanistisk raseri",
			"😤",
			proc("hurt", .05, {
				k: "absorb",
				fraction: .1,
				seconds: 6
			}),
			"Når du blir truffet, kan åndene beskytte deg."
		],
		[
			9,
			2,
			3,
			"sn_pack",
			"Flokken",
			"🐺",
			boost("s_feral_spirit", {
				cooldown: .1,
				damage: .15
			}),
			"Åndeulvene kommer oftere og biter hardere.",
			"sn_maelstrom"
		],
		[
			10,
			2,
			1,
			"sn_feral_spirit",
			"Villånd",
			"🐺",
			grant("s_feral_spirit"),
			"Lærer deg Villånd: to åndeulver slåss for deg i 20 sekunder.",
			"sn_pack"
		]
	]),
	tree("shaman_resto", "Gjenoppretting", "💧", "Vann, totemer og mye helbredelse. Overlever det meste.", [
		[
			1,
			1,
			5,
			"sr_waves",
			"Bedre bølger",
			"🌊",
			boost("s_healing_wave", { cast: .04 }),
			"Helbredende bølge går fortere."
		],
		[
			1,
			2,
			5,
			"sr_tidal",
			"Tidevannsfokus",
			"🌀",
			boost([
				"s_healing_wave",
				"s_riptide",
				"s_healing_rain"
			], { cost: .04 }),
			"Helbredelse koster mindre mana."
		],
		[
			2,
			1,
			3,
			"sr_totemic",
			"Totemfokus",
			"🗿",
			boost([
				"s_healing_totem",
				"s_earthbind",
				"s_searing",
				"s_magma"
			], {
				cost: .1,
				cooldown: .05
			}),
			"Totemer koster mindre og kommer oftere."
		],
		[
			2,
			2,
			2,
			"sr_healing_focus",
			"Helbredende fokus",
			"🎯",
			stat({ health: .02 }),
			"+2 % liv per poeng."
		],
		[
			2,
			3,
			3,
			"sr_spirit",
			"Åndens visdom",
			"📖",
			stat({ kraftRegen: 1 }),
			"Mana kommer fortere tilbake."
		],
		[
			3,
			1,
			5,
			"sr_grace",
			"Naturens nåde",
			"🌿",
			stat({ spellPower: .02 }),
			"+2 % trolldomskraft per poeng."
		],
		[
			3,
			3,
			3,
			"sr_restorative",
			"Gjenopprettende totemer",
			"💧",
			boost("s_healing_totem", { cooldown: .1 }),
			"Helbredende totem er klar oftere."
		],
		[
			4,
			2,
			3,
			"sr_ancestral",
			"Forfedrenes helse",
			"🧓",
			proc("crit", .2, hot("sr_ancestral", .06, 6)),
			"Kritiske treff kan helbrede deg over tid.",
			"sr_grace"
		],
		[
			4,
			3,
			2,
			"sr_water_shield",
			"Vannskjold",
			"💦",
			boost("s_lightning_shield", { cooldown: .15 }),
			"Lynskjold er klart oftere."
		],
		[
			5,
			1,
			2,
			"sr_ward",
			"Vern",
			"🛡️",
			stat({ armor: .02 }),
			"Mindre skade."
		],
		[
			5,
			2,
			1,
			"sr_riptide",
			"Strømkantring",
			"🌀",
			grant("s_riptide"),
			"Lærer deg Strømkantring: helbreder med en gang og litt til over tid."
		],
		[
			5,
			3,
			3,
			"sr_purification",
			"Rensing",
			"✨",
			stat({ potionHeal: .03 }),
			"Drikkene helbreder mer."
		],
		[
			6,
			2,
			3,
			"sr_imp_riptide",
			"Sterkere strøm",
			"🌊",
			boost("s_riptide", { cooldown: .1 }),
			"Strømkantring er klar oftere.",
			"sr_riptide"
		],
		[
			6,
			4,
			2,
			"sr_nature_swiftness",
			"Naturens fart",
			"💨",
			stat({ cooldown: .03 }),
			"Alle ventetider litt kortere."
		],
		[
			7,
			1,
			3,
			"sr_tidal_waves",
			"Tidevannsbølger",
			"🌊",
			proc("cast", .08, heal(.04)),
			"Trolldom kan helbrede deg litt."
		],
		[
			7,
			3,
			2,
			"sr_earth_shield",
			"Jordskjold",
			"🪨",
			proc("hurt", .08, heal(.04)),
			"Når du blir truffet, kan jorden helbrede deg."
		],
		[
			8,
			2,
			3,
			"sr_mana_tide",
			"Manatidevann",
			"🌊",
			proc("cast", .06, gain({ mana: .05 })),
			"Trolldom kan gi mana tilbake."
		],
		[
			8,
			4,
			2,
			"sr_storm",
			"Rensende storm",
			"⛈️",
			all(stat({ spellPower: .02 }), boost("s_lightning", { damage: .1 })),
			"Lynnedslag treffer hardere, så du ikke bare helbreder."
		],
		[
			9,
			2,
			3,
			"sr_deluge",
			"Syndflod",
			"🌧️",
			boost("s_healing_rain", { cooldown: .1 }),
			"Helbredende regn er klart oftere.",
			"sr_mana_tide"
		],
		[
			10,
			2,
			1,
			"sr_healing_rain",
			"Helbredende regn",
			"🌧️",
			grant("s_healing_rain"),
			"Lærer deg Helbredende regn: et regnvær som helbreder deg når du står i det.",
			"sr_deluge"
		]
	])
];
// src/core/classes/talents/warlock.ts
var WARLOCK_TREES = [
	tree("warlock_aff", "Plage", "🦠", "Plager som virker mens du ser på. Ingen hast, bare råte.", [
		[
			1,
			1,
			5,
			"wa2_corruption",
			"Bedre fordervelse",
			"🦠",
			boost("wl_corruption", { damage: .05 }),
			"Fordervelse gjør mer skade."
		],
		[
			1,
			2,
			5,
			"wa2_suppression",
			"Undertrykkelse",
			"🤐",
			boost([
				"wl_corruption",
				"wl_immolate",
				"wl_drain_life"
			], { cost: .04 }),
			"Plager koster mindre mana."
		],
		[
			2,
			1,
			3,
			"wa2_drain",
			"Bedre sug",
			"🩸",
			boost(["wl_drain_life", "wl_drain_soul"], { damage: .1 }),
			"Livssug og Sjelesug gjør mer skade."
		],
		[
			2,
			2,
			2,
			"wa2_fear",
			"Grusom frykt",
			"👻",
			boost("wl_fear", {
				cooldown: .15,
				cast: .2
			}),
			"Frykt er klar oftere og går fortere."
		],
		[
			2,
			3,
			3,
			"wa2_life_tap",
			"Bedre livstapping",
			"💉",
			stat({ health: .02 }),
			"+2 % liv per poeng, så du har mer å tappe."
		],
		[
			3,
			1,
			5,
			"wa2_shadow_mastery",
			"Skyggemester",
			"🌑",
			stat({ spellPower: .02 }),
			"+2 % trolldomskraft per poeng."
		],
		[
			3,
			3,
			3,
			"wa2_siphon",
			"Sifonere liv",
			"🧛",
			stat({ lifesteal: .01 }),
			"Stjel 1 % av skaden som liv, per poeng."
		],
		[
			4,
			2,
			3,
			"wa2_nightfall",
			"Nattefall",
			"🌃",
			proc("cast", .06, {
				k: "reset",
				spell: "wl_shadow_bolt"
			}),
			"Trolldom kan gjøre Skyggebolt klar igjen.",
			"wa2_shadow_mastery"
		],
		[
			4,
			3,
			2,
			"wa2_grim",
			"Dyster rekkevidde",
			"💀",
			stat({ crit: .01 }),
			"+1 % kritisk sjanse per poeng."
		],
		[
			5,
			1,
			2,
			"wa2_amplify",
			"Forsterk plage",
			"📢",
			stat({ critDamage: .08 }),
			"Kritiske treff gjør mer skade."
		],
		[
			5,
			2,
			1,
			"wa2_unstable",
			"Ustabil plage",
			"🧪",
			grant("wl_unstable"),
			"Lærer deg Ustabil plage: en voldsom plage i 12 sekunder."
		],
		[
			5,
			3,
			3,
			"wa2_soul_siphon",
			"Sjelesifon",
			"👤",
			proc("kill", .3, gain({ shards: 1 })),
			"Når noe dør, kan du få en sjelesplint."
		],
		[
			6,
			2,
			3,
			"wa2_imp_unstable",
			"Ustabil kjerne",
			"☢️",
			boost("wl_unstable", { damage: .12 }),
			"Ustabil plage gjør mer skade.",
			"wa2_unstable"
		],
		[
			6,
			4,
			2,
			"wa2_dark_pact",
			"Mørk avtale",
			"📜",
			proc("cast", .08, gain({ mana: .04 })),
			"Trolldom kan gi mana tilbake."
		],
		[
			7,
			1,
			3,
			"wa2_contagion",
			"Smitte",
			"🤧",
			boost([
				"wl_corruption",
				"wl_unstable",
				"wl_immolate"
			], { damage: .06 }),
			"Plager gjør mer skade."
		],
		[
			7,
			3,
			2,
			"wa2_malediction",
			"Forbannelse",
			"🔮",
			stat({ spellPower: .03 }),
			"+3 % trolldomskraft per poeng."
		],
		[
			8,
			2,
			3,
			"wa2_eradication",
			"Utryddelse",
			"☠️",
			stat({
				cooldown: .02,
				spellPower: .01
			}),
			"Kortere ventetider og sterkere trolldom."
		],
		[
			8,
			4,
			2,
			"wa2_everlasting",
			"Evig plage",
			"♾️",
			proc("kill", .4, aoe({
				at: "self",
				radius: 3,
				amount: 12,
				school: "shadow"
			})),
			"Når noe dør, kan plagen spre seg."
		],
		[
			9,
			2,
			3,
			"wa2_haunting",
			"Spøkelseshus",
			"🏚️",
			boost("wl_haunt", {
				cooldown: .1,
				damage: .12
			}),
			"Hjemsøke er klar oftere og treffer hardere.",
			"wa2_eradication"
		],
		[
			10,
			2,
			1,
			"wa2_haunt",
			"Hjemsøke",
			"👻",
			grant("wl_haunt"),
			"Lærer deg Hjemsøke: skade og sterkere plager i 10 sekunder.",
			"wa2_haunting"
		]
	]),
	tree("warlock_demo", "Demonologi", "😈", "Demoner som slåss for deg, og en dag blir du en selv.", [
		[
			1,
			1,
			5,
			"wd_imp",
			"Bedre imp",
			"😈",
			boost("wl_imp", { damage: .08 }),
			"Impen gjør mer skade."
		],
		[
			1,
			2,
			5,
			"wd_embrace",
			"Demonisk favn",
			"🫂",
			stat({
				health: .01,
				armor: .005
			}),
			"Litt tøffere."
		],
		[
			2,
			1,
			3,
			"wd_health_funnel",
			"Helsetrakt",
			"💗",
			proc("hurt", .06, heal(.05)),
			"Når du blir truffet, kan demonen gi deg liv."
		],
		[
			2,
			2,
			2,
			"wd_voidwalker",
			"Bedre tomromsvandrer",
			"🌌",
			boost("wl_voidwalker", { damage: .15 }),
			"Tomromsvandreren slår hardere."
		],
		[
			2,
			3,
			3,
			"wd_fel_intellect",
			"Fryktintellekt",
			"🧠",
			stat({ kraftRegen: 1 }),
			"Mana kommer fortere tilbake."
		],
		[
			3,
			1,
			5,
			"wd_fel_vitality",
			"Fryktvitalitet",
			"💪",
			stat({ health: .015 }),
			"Mer liv."
		],
		[
			3,
			3,
			3,
			"wd_sacrifice",
			"Demonisk offer",
			"🗡️",
			stat({ spellPower: .02 }),
			"+2 % trolldomskraft per poeng."
		],
		[
			4,
			2,
			3,
			"wd_master_summoner",
			"Mesterpåkaller",
			"📖",
			boost([
				"wl_imp",
				"wl_voidwalker",
				"wl_felguard",
				"wl_infernal"
			], { cooldown: .1 }),
			"Demoner kommer raskere.",
			"wd_fel_vitality"
		],
		[
			4,
			3,
			2,
			"wd_soul_link",
			"Sjelebånd",
			"🔗",
			stat({ armor: .02 }),
			"Mindre skade."
		],
		[
			5,
			1,
			2,
			"wd_aegis",
			"Demonisk skjold",
			"🛡️",
			boost("wl_shield", { cooldown: .15 }),
			"Mørk pakt er klar oftere."
		],
		[
			5,
			2,
			1,
			"wd_felguard",
			"Fryktvokter",
			"👹",
			grant("wl_felguard"),
			"Lærer deg Kall på fryktvokter: en diger demon med øks."
		],
		[
			5,
			3,
			3,
			"wd_tactics",
			"Demonisk taktikk",
			"🎯",
			stat({ crit: .01 }),
			"+1 % kritisk sjanse per poeng."
		],
		[
			6,
			2,
			3,
			"wd_imp_felguard",
			"Større øks",
			"🪓",
			boost("wl_felguard", { damage: .15 }),
			"Fryktvokteren slår hardere.",
			"wd_felguard"
		],
		[
			6,
			4,
			2,
			"wd_molten",
			"Smeltet kjerne",
			"🔥",
			proc("cast", .08, {
				k: "reset",
				spell: "wl_soul_fire"
			}),
			"Trolldom kan gjøre Sjeleild klar igjen."
		],
		[
			7,
			1,
			3,
			"wd_infernal",
			"Større infernal",
			"☄️",
			boost("wl_infernal", {
				damage: .15,
				cooldown: .08
			}),
			"Infernalen er sterkere og kommer oftere."
		],
		[
			7,
			3,
			2,
			"wd_decimation",
			"Desimering",
			"💥",
			boost(["wl_shadow_bolt", "wl_soul_fire"], { damage: .08 }),
			"Skyggebolt og Sjeleild gjør mer skade."
		],
		[
			8,
			2,
			3,
			"wd_knowledge",
			"Demonkunnskap",
			"📚",
			stat({ spellPower: .03 }),
			"+3 % trolldomskraft per poeng."
		],
		[
			8,
			4,
			2,
			"wd_empowerment",
			"Demonisk styrke",
			"😤",
			proc("kill", .5, {
				k: "buff",
				id: "wd_emp",
				mods: {
					damage: .1,
					spellPower: .1
				},
				seconds: 8
			}),
			"Når noe dør, blir du sterkere en stund."
		],
		[
			9,
			2,
			3,
			"wd_metamorph",
			"Mørk forvandling",
			"🦇",
			boost("wl_meta", { cooldown: .1 }),
			"Metamorfose er klar oftere.",
			"wd_knowledge"
		],
		[
			10,
			2,
			1,
			"wd_meta",
			"Metamorfose",
			"🦇",
			grant("wl_meta"),
			"Lærer deg Metamorfose: bli en demon i 20 sekunder.",
			"wd_metamorph"
		]
	]),
	tree("warlock_destro", "Ødeleggelse", "💥", "Ild og kaos. Alt brenner, og det er meningen.", [
		[
			1,
			1,
			5,
			"wde_bane",
			"Bane",
			"⏩",
			boost([
				"wl_shadow_bolt",
				"wl_immolate",
				"wl_soul_fire"
			], { cast: .03 }),
			"Skyggebolt, Brenne og Sjeleild går fortere."
		],
		[
			1,
			2,
			5,
			"wde_cataclysm",
			"Katastrofe",
			"🌋",
			boost([
				"wl_shadow_bolt",
				"wl_immolate",
				"wl_rain"
			], { cost: .04 }),
			"Ødeleggelse koster mindre mana."
		],
		[
			2,
			1,
			3,
			"wde_aftermath",
			"Etterspill",
			"💨",
			proc("cast", .05, {
				k: "debuff",
				slow: 3
			}),
			"Trolldom kan gjøre målet tregt."
		],
		[
			2,
			2,
			2,
			"wde_immolate",
			"Bedre brenne",
			"🔥",
			boost("wl_immolate", { damage: .15 }),
			"Brenne gjør mer skade."
		],
		[
			2,
			3,
			3,
			"wde_intensity",
			"Intensitet",
			"🔥",
			stat({ critDamage: .06 }),
			"Kritiske treff gjør mer skade."
		],
		[
			3,
			1,
			5,
			"wde_devastation",
			"Ødeleggelse",
			"💥",
			stat({ crit: .01 }),
			"+1 % kritisk sjanse per poeng."
		],
		[
			3,
			3,
			3,
			"wde_ruin",
			"Ruin",
			"🏚️",
			stat({ critDamage: .06 }),
			"Kritiske treff gjør enda mer skade."
		],
		[
			4,
			2,
			3,
			"wde_emberstorm",
			"Glødestorm",
			"🔥",
			boost([
				"wl_immolate",
				"wl_soul_fire",
				"wl_rain"
			], { damage: .08 }),
			"Ild gjør mer skade.",
			"wde_devastation"
		],
		[
			4,
			3,
			2,
			"wde_rain",
			"Styrtregn",
			"🌧️",
			boost("wl_rain", { cooldown: .15 }),
			"Ildregn er klar oftere."
		],
		[
			5,
			1,
			2,
			"wde_nether",
			"Underverdensvern",
			"🛡️",
			proc("hurt", .06, {
				k: "absorb",
				fraction: .1,
				seconds: 5
			}),
			"Når du blir truffet, kan du få et lite skjold."
		],
		[
			5,
			2,
			1,
			"wde_conflagrate",
			"Flammebrann",
			"🎇",
			grant("wl_conflagrate"),
			"Lærer deg Flammebrann: øyeblikkelig ild som gir en sjelesplint."
		],
		[
			5,
			3,
			3,
			"wde_backlash",
			"Tilbakeslag",
			"↩️",
			proc("hurt", .06, {
				k: "reset",
				spell: "wl_shadow_bolt"
			}),
			"Når du blir truffet, kan Skyggebolt bli klar igjen."
		],
		[
			6,
			2,
			3,
			"wde_imp_conflag",
			"Bedre flammebrann",
			"🎆",
			boost("wl_conflagrate", {
				damage: .1,
				cooldown: .08
			}),
			"Flammebrann treffer hardere og oftere.",
			"wde_conflagrate"
		],
		[
			6,
			4,
			2,
			"wde_soul_leech",
			"Sjeleigle",
			"🪱",
			proc("crit", .2, heal(.04)),
			"Kritiske treff kan gi deg liv."
		],
		[
			7,
			1,
			3,
			"wde_shadowburn",
			"Skyggebrann",
			"🌑",
			boost("wl_drain_soul", { damage: .15 }),
			"Sjelesug gjør mer skade."
		],
		[
			7,
			3,
			2,
			"wde_backdraft",
			"Baktrekk",
			"🌬️",
			proc("cast", .08, {
				k: "buff",
				id: "wde_bd",
				mods: { attackSpeed: .2 },
				seconds: 6
			}),
			"Trolldom kan gjøre deg raskere en stund."
		],
		[
			8,
			2,
			3,
			"wde_fire_and_brimstone",
			"Ild og svovel",
			"🔥",
			stat({ spellPower: .03 }),
			"+3 % trolldomskraft per poeng."
		],
		[
			8,
			4,
			2,
			"wde_shadowfury",
			"Skyggeraseri",
			"😡",
			proc("kill", .4, aoe({
				at: "self",
				radius: 3,
				amount: 14,
				school: "shadow",
				stun: 1
			})),
			"Når noe dør, kan du lamme alt rundt deg."
		],
		[
			9,
			2,
			3,
			"wde_chaos",
			"Kaosteori",
			"🌀",
			boost("wl_chaos_bolt", {
				damage: .1,
				cast: .06
			}),
			"Kaosbolt treffer hardere og går fortere.",
			"wde_fire_and_brimstone"
		],
		[
			10,
			2,
			1,
			"wde_chaos_bolt",
			"Kaosbolt",
			"💥",
			grant("wl_chaos_bolt"),
			"Lærer deg Kaosbolt: ren kaos i boltform.",
			"wde_chaos"
		]
	])
];
// src/core/classes/talents/warrior.ts
var WARRIOR_TREES = [
	tree("warrior_arms", "Våpen", "🗡️", "Store, tunge slag. Blødninger, kritiske treff og henrettelser.", [
		[
			1,
			1,
			5,
			"wa_cruelty",
			"Skarp klinge",
			"🔪",
			stat({ crit: .01 }),
			"+1 % kritisk sjanse per poeng."
		],
		[
			1,
			2,
			5,
			"wa_heroic",
			"Bedre heltehogg",
			"⚔️",
			boost("w_heroic", {
				damage: .05,
				cost: .04
			}),
			"Heltehogg gjør 5 % mer skade og koster mindre."
		],
		[
			2,
			1,
			3,
			"wa_rend",
			"Dype sår",
			"🩸",
			boost("w_rend", { damage: .15 }),
			"Flenge blør 15 % mer per poeng."
		],
		[
			2,
			2,
			2,
			"wa_charge",
			"Ivrig stormløp",
			"🐂",
			boost("w_charge", { cooldown: .15 }),
			"Stormløp er klart 15 % fortere per poeng."
		],
		[
			2,
			3,
			3,
			"wa_tactics",
			"Taktisk sans",
			"🧠",
			stat({ cooldown: .02 }),
			"Alle ventetider 2 % kortere per poeng."
		],
		[
			3,
			1,
			5,
			"wa_weapon",
			"Våpenmester",
			"🏅",
			stat({ damage: .02 }),
			"+2 % skade per poeng."
		],
		[
			3,
			3,
			3,
			"wa_deep",
			"Gapende sår",
			"💉",
			proc("crit", .1, {
				k: "dot",
				id: "wa_deep",
				amount: 10,
				seconds: 6,
				every: 2,
				school: "physical"
			}),
			"Kritiske treff kan få målet til å blø."
		],
		[
			4,
			2,
			3,
			"wa_impale",
			"Spidd",
			"🍢",
			stat({ critDamage: .1 }),
			"Kritiske treff gjør 10 % mer skade per poeng.",
			"wa_weapon"
		],
		[
			4,
			3,
			2,
			"wa_sweep",
			"Feiende slag",
			"🧹",
			boost(["w_cleave", "w_whirlwind"], { damage: .1 }),
			"Kløyve og Virvelvind gjør mer skade."
		],
		[
			5,
			1,
			2,
			"wa_iron",
			"Jernvilje",
			"🪨",
			stat({
				armor: .02,
				health: .02
			}),
			"Litt tøffere: mindre skade og mer liv."
		],
		[
			5,
			2,
			1,
			"wa_mortal",
			"Dødelig slag",
			"💀",
			grant("w_mortal"),
			"Lærer deg Dødelig slag: et enormt slag med 6 sekunders ventetid."
		],
		[
			5,
			3,
			3,
			"wa_overpower",
			"Overmakt",
			"💪",
			proc("auto", .03, strike$1(1)),
			"Vanlige slag kan gi deg et ekstra slag gratis."
		],
		[
			6,
			2,
			3,
			"wa_imp_mortal",
			"Bedre dødelig slag",
			"☠️",
			boost("w_mortal", {
				damage: .08,
				cooldown: .08
			}),
			"Dødelig slag treffer hardere og oftere.",
			"wa_mortal"
		],
		[
			6,
			4,
			2,
			"wa_second_wind",
			"Andre pust",
			"🌬️",
			proc("hurt", .05, hot("wa_sw", .05, 6)),
			"Når du blir truffet, kan du få litt liv tilbake."
		],
		[
			7,
			1,
			3,
			"wa_execute",
			"Bøddelen",
			"🪓",
			boost("w_execute", {
				damage: .1,
				cost: .1
			}),
			"Henrettelse gjør mer skade og koster mindre."
		],
		[
			7,
			3,
			2,
			"wa_frenzy",
			"Blodrus",
			"🥵",
			all(boost("w_rend", { damage: .1 }), stat({ attackSpeed: .02 })),
			"Flenge blør mer, og du slår litt fortere."
		],
		[
			8,
			2,
			3,
			"wa_endless",
			"Endeløst raseri",
			"♾️",
			proc("auto", .1, gain({ rage: 5 })),
			"Vanlige slag kan gi 5 ekstra raseri."
		],
		[
			8,
			4,
			2,
			"wa_sudden",
			"Plutselig død",
			"⚡",
			proc("crit", .1, {
				k: "reset",
				spell: "w_execute"
			}),
			"Kritiske treff kan gjøre Henrettelse klar med en gang."
		],
		[
			9,
			2,
			3,
			"wa_storm",
			"Stormens øye",
			"👁️",
			boost(["w_whirlwind", "w_bladestorm"], {
				damage: .1,
				cooldown: .05
			}),
			"Virvelvind og Klingestorm blir sterkere.",
			"wa_endless"
		],
		[
			10,
			2,
			1,
			"wa_bladestorm",
			"Klingestorm",
			"🌀",
			grant("w_bladestorm"),
			"Lærer deg Klingestorm: snurr i 4 sekunder og hogg alt rundt deg mens du går.",
			"wa_storm"
		]
	]),
	tree("warrior_fury", "Raseri", "😡", "Raskt, sint og blodtørstig. Lever av raseri og gir seg aldri.", [
		[
			1,
			1,
			5,
			"wf_cruelty",
			"Grusomhet",
			"😠",
			stat({ crit: .01 }),
			"+1 % kritisk sjanse per poeng."
		],
		[
			1,
			2,
			5,
			"wf_shout",
			"Høyere brøl",
			"📣",
			boost("w_shout", {
				damage: .1,
				cooldown: .05
			}),
			"Kampbrøl varer lenger mellom hver gang."
		],
		[
			2,
			1,
			3,
			"wf_unbridled",
			"Utemmet vrede",
			"🔥",
			proc("auto", .08, gain({ rage: 3 })),
			"Vanlige slag kan gi litt ekstra raseri."
		],
		[
			2,
			2,
			2,
			"wf_piercing",
			"Gjennomtrengende hyl",
			"🔊",
			boost("w_intimidate", { cooldown: .15 }),
			"Skremmende brøl er klart fortere."
		],
		[
			2,
			3,
			3,
			"wf_blood",
			"Blodhunger",
			"🩸",
			stat({ lifesteal: .01 }),
			"Stjel 1 % av skaden du gjør som liv, per poeng."
		],
		[
			3,
			1,
			5,
			"wf_dual",
			"To hender",
			"🤲",
			stat({ attackSpeed: .02 }),
			"+2 % angrepsfart per poeng."
		],
		[
			3,
			3,
			3,
			"wf_enrage",
			"Raserianfall",
			"👹",
			proc("crit", .15, {
				k: "buff",
				id: "wf_enrage",
				mods: { damage: .1 },
				seconds: 6
			}),
			"Kritiske treff kan gjøre deg rasende: +10 % skade i 6 sekunder."
		],
		[
			4,
			2,
			3,
			"wf_fury",
			"Blodig ferd",
			"🏃",
			stat({
				speed: .02,
				damage: .01
			}),
			"Raskere bein og litt mer skade.",
			"wf_dual"
		],
		[
			4,
			3,
			2,
			"wf_cleave",
			"Kjøttøks",
			"🍖",
			boost(["w_cleave", "w_whirlwind"], {
				damage: .1,
				cost: .1
			}),
			"Kløyve og Virvelvind blir billigere og sterkere."
		],
		[
			5,
			1,
			2,
			"wf_reckless",
			"Uten bremser",
			"🚫",
			boost("w_recklessness", { cooldown: .15 }),
			"Hensynsløshet er klar oftere."
		],
		[
			5,
			2,
			1,
			"wf_bloodthirst",
			"Blodtørst",
			"🧛",
			grant("w_bloodthirst"),
			"Lærer deg Blodtørst: et raskt slag som gir deg liv tilbake."
		],
		[
			5,
			3,
			3,
			"wf_flurry",
			"Slagregn",
			"🌧️",
			proc("crit", .1, {
				k: "buff",
				id: "wf_flurry",
				mods: { attackSpeed: .25 },
				seconds: 4
			}),
			"Kritiske treff kan gjøre de neste slagene raskere."
		],
		[
			6,
			2,
			3,
			"wf_imp_bt",
			"Bedre blodtørst",
			"🍷",
			boost("w_bloodthirst", {
				damage: .1,
				cooldown: .05
			}),
			"Blodtørst treffer hardere.",
			"wf_bloodthirst"
		],
		[
			6,
			4,
			2,
			"wf_victory",
			"Seiersfest",
			"🏆",
			boost("w_victory", {
				cooldown: .2,
				damage: .15
			}),
			"Seiersrus er klar oftere."
		],
		[
			7,
			1,
			3,
			"wf_execute",
			"Grådig henretter",
			"🪓",
			boost("w_execute", { damage: .1 }),
			"Henrettelse gjør mer skade."
		],
		[
			7,
			3,
			2,
			"wf_rage_gen",
			"Kokende blod",
			"♨️",
			stat({
				attackSpeed: .02,
				crit: .01
			}),
			"Litt raskere og litt farligere."
		],
		[
			8,
			2,
			3,
			"wf_meat",
			"Kjøttskjold",
			"🥩",
			stat({ health: .03 }),
			"+3 % liv per poeng. Det er musklene."
		],
		[
			8,
			4,
			2,
			"wf_killing",
			"Drapslyst",
			"🔪",
			proc("kill", .5, {
				k: "heal",
				fraction: .05
			}),
			"Når noe dør, kan du få 5 % liv tilbake."
		],
		[
			9,
			2,
			3,
			"wf_bloodbath",
			"Blodbad",
			"🛁",
			boost(["w_bloodthirst", "w_rampage"], {
				damage: .08,
				cooldown: .06
			}),
			"Blodtørst og Amok blir sterkere og kommer oftere.",
			"wf_meat"
		],
		[
			10,
			2,
			1,
			"wf_rampage",
			"Amok",
			"👹",
			grant("w_rampage"),
			"Lærer deg Amok: +30 % angrepsfart og +15 % skade i 15 sekunder.",
			"wf_bloodbath"
		]
	]),
	tree("warrior_prot", "Vern", "🛡️", "Skjold, rustning og stahet. Står igjen når alle andre har gått hjem.", [
		[
			1,
			1,
			5,
			"wp_tough",
			"Tøffing",
			"🧱",
			stat({ armor: .01 }),
			"1 % mindre skade per poeng."
		],
		[
			1,
			2,
			5,
			"wp_shield",
			"Skjoldbærer",
			"🛡️",
			boost("w_block", {
				damage: .1,
				cooldown: .05
			}),
			"Skjoldblokk er klar oftere."
		],
		[
			2,
			1,
			3,
			"wp_anticipate",
			"Forutse",
			"👀",
			stat({ health: .02 }),
			"+2 % liv per poeng."
		],
		[
			2,
			2,
			2,
			"wp_thunder",
			"Tordenslag",
			"⚡",
			boost("w_thunder", {
				damage: .15,
				cost: .15
			}),
			"Tordenbrak gjør mer skade og koster mindre."
		],
		[
			2,
			3,
			3,
			"wp_hardy",
			"Hardhaus",
			"🪨",
			proc("hurt", .1, gain({ rage: 4 })),
			"Når du blir truffet, kan du få ekstra raseri."
		],
		[
			3,
			1,
			5,
			"wp_toughness",
			"Seighet",
			"🐢",
			all(stat({ armor: .01 }), stat({ health: .01 })),
			"Mindre skade og mer liv."
		],
		[
			3,
			3,
			3,
			"wp_revenge",
			"Hevn",
			"↩️",
			proc("hurt", .06, strike$1(1.2)),
			"Når du blir truffet, kan du slå tilbake med en gang."
		],
		[
			4,
			2,
			3,
			"wp_bastion",
			"Bastion",
			"🏯",
			stat({ armor: .015 }),
			"Enda mindre skade.",
			"wp_toughness"
		],
		[
			4,
			3,
			2,
			"wp_shout",
			"Kommandorop",
			"📢",
			boost(["w_shout", "w_intimidate"], { cooldown: .15 }),
			"Kampbrøl og Skremmende brøl er klare oftere."
		],
		[
			5,
			1,
			2,
			"wp_last_breath",
			"Jernmage",
			"🍳",
			stat({ potionHeal: .05 }),
			"Drikkene helbreder mer."
		],
		[
			5,
			2,
			1,
			"wp_shield_slam",
			"Skjoldsmell",
			"🔰",
			grant("w_shield_slam"),
			"Lærer deg Skjoldsmell: smell skjoldet i fjeset på målet."
		],
		[
			5,
			3,
			3,
			"wp_vigilance",
			"Årvåkenhet",
			"🔦",
			stat({
				crit: .01,
				damage: .01
			}),
			"Litt mer skade, så det ikke bare er forsvar."
		],
		[
			6,
			2,
			3,
			"wp_imp_slam",
			"Bedre skjoldsmell",
			"💥",
			boost("w_shield_slam", {
				damage: .1,
				cooldown: .08
			}),
			"Skjoldsmell treffer hardere og oftere.",
			"wp_shield_slam"
		],
		[
			6,
			4,
			2,
			"wp_shield_wall",
			"Skjoldmur",
			"🧱",
			proc("hurt", .04, {
				k: "absorb",
				fraction: .1,
				seconds: 5
			}),
			"Når du blir truffet, kan skjoldet ta de neste slagene."
		],
		[
			7,
			1,
			3,
			"wp_gag",
			"Munnkurv",
			"🤐",
			boost(["w_hamstring", "w_charge"], { cooldown: .1 }),
			"Haseneskutt og Stormløp er klare oftere."
		],
		[
			7,
			3,
			2,
			"wp_devastate",
			"Knusing",
			"🔨",
			boost(["w_heroic", "w_cleave"], { damage: .1 }),
			"Heltehogg og Kløyve gjør mer skade."
		],
		[
			8,
			2,
			3,
			"wp_stalwart",
			"Standhaftig",
			"🗿",
			stat({ health: .03 }),
			"+3 % liv per poeng."
		],
		[
			8,
			4,
			2,
			"wp_shockwave",
			"Sjokkbølge",
			"〰️",
			proc("cast", .05, aoe({
				at: "self",
				radius: 2.5,
				amount: 12,
				school: "physical",
				stun: 1
			})),
			"Trolldom kan sende ut en sjokkbølge som lammer alt rundt deg."
		],
		[
			9,
			2,
			3,
			"wp_fortress",
			"Festning",
			"🏰",
			boost("w_last_stand", { cooldown: .1 }),
			"Siste skanse er klar oftere.",
			"wp_stalwart"
		],
		[
			10,
			2,
			1,
			"wp_last_stand",
			"Siste skanse",
			"🏰",
			grant("w_last_stand"),
			"Lærer deg Siste skanse: 30 % liv, et skjold og mindre skade i 10 sekunder.",
			"wp_fortress"
		]
	])
];
// src/core/classes/index.ts
var CLASS_KITS = {
	warrior: {
		...WARRIOR,
		trees: WARRIOR_TREES
	},
	paladin: {
		...PALADIN,
		trees: PALADIN_TREES
	},
	deathknight: {
		...DEATHKNIGHT,
		trees: DEATHKNIGHT_TREES
	},
	shaman: {
		...SHAMAN,
		trees: SHAMAN_TREES
	},
	hunter: {
		...HUNTER,
		trees: HUNTER_TREES
	},
	rogue: {
		...ROGUE,
		trees: ROGUE_TREES
	},
	druid: {
		...DRUID,
		trees: DRUID_TREES
	},
	priest: {
		...PRIEST,
		trees: PRIEST_TREES
	},
	mage: {
		...MAGE,
		trees: MAGE_TREES
	},
	warlock: {
		...WARLOCK,
		trees: WARLOCK_TREES
	}
};
var SPELLS = Object.fromEntries(Object.values(CLASS_KITS).flatMap((k) => k.spells.map((s) => [s.id, s])));
/** Spells a class knows at a level without talents, in the order they're learned. */
function spellsAtLevel(classId, level) {
	return CLASS_KITS[classId].spells.filter((s) => s.level > 0 && s.level <= level);
}
// src/core/hero/abilities.ts
var ABILITY_SLOTS = {
	skill: 3,
	trait: 3
};
var ABILITIES = Object.fromEntries([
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
		description: "Mer mana, og den kommer fortere tilbake."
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
		description: "Rulling koster mindre Stamina, og du går litt raskere."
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
function classTrees(classId) {
	return CLASS_KITS[classId].trees;
}
function talentById(classId, id) {
	for (const tree of classTrees(classId)) {
		const talent = tree.talents.find((t) => t.id === id);
		if (talent) return {
			tree,
			talent
		};
	}
	return null;
}
function pointsAvailable(level) {
	return Math.max(0, Math.min(100, level) - 9 + 1);
}
function pointsSpent(points) {
	return Object.values(points).reduce((a, b) => a + (b ?? 0), 0);
}
function treePoints(tree, points) {
	return tree.talents.reduce((s, t) => s + (points[t.id] ?? 0), 0);
}
/** Points needed in a tree before a row opens. */
function rowRequirement(row) {
	return (row - 1) * 5;
}
/** Points in the tree in rows above this one (what unlocks the row). */
function pointsAbove(tree, points, row) {
	return tree.talents.reduce((s, t) => s + (t.row < row ? points[t.id] ?? 0 : 0), 0);
}
function talentProblems(classId, level, points) {
	const out = [];
	if (pointsSpent(points) > pointsAvailable(level)) out.push("For mange talentpoeng.");
	for (const [id, rank] of Object.entries(points)) {
		if (!rank) continue;
		const found = talentById(classId, id);
		if (!found) {
			out.push("Ukjent talent.");
			continue;
		}
		const { tree, talent } = found;
		if (rank < 0 || rank > talent.ranks || !Number.isInteger(rank)) out.push(`${talent.name}: ugyldig.`);
		if (pointsAbove(tree, points, talent.row) < rowRequirement(talent.row)) out.push(`${talent.name}: for få poeng over.`);
		if (talent.requires) {
			const req = talentById(classId, talent.requires);
			if (req && (points[req.talent.id] ?? 0) < req.talent.ranks) out.push(`${talent.name}: mangler ${req.talent.name}.`);
		}
	}
	return out;
}
/** What a set of points adds up to. */
function talentEffects(classId, points) {
	const out = {
		mods: {},
		spellMods: {},
		grants: [],
		procs: []
	};
	for (const tree of classTrees(classId)) for (const t of tree.talents) {
		const rank = Math.min(t.ranks, points[t.id] ?? 0);
		if (rank <= 0) continue;
		const e = t.effect;
		if (e.mods) addMods(out.mods, e.mods, rank);
		for (const [spell, m] of Object.entries(e.spellMods ?? {})) {
			const sm = out.spellMods[spell] ??= {
				damage: 0,
				cooldown: 0,
				cost: 0,
				cast: 0
			};
			sm.damage += (m.damage ?? 0) * rank;
			sm.cooldown += (m.cooldown ?? 0) * rank;
			sm.cost += (m.cost ?? 0) * rank;
			sm.cast += (m.cast ?? 0) * rank;
		}
		if (e.grants) out.grants.push(e.grants);
		if (e.proc) out.procs.push({
			...e.proc,
			chance: Math.min(1, e.proc.chance * rank)
		});
	}
	return out;
}
/** The tree with the most points: the spec's "role" for the UI. */
function mainTree(classId, points) {
	let best = null;
	let bestPts = 0;
	for (const tree of classTrees(classId)) {
		const p = treePoints(tree, points);
		if (p > bestPts) {
			best = tree;
			bestPts = p;
		}
	}
	return best;
}
// src/core/hero/hero.ts
var DUAL_SPEC_COST = 1e3;
var emptyAbilities = () => ({
	skill: [],
	trait: []
});
function starterWeapon(classId) {
	const node = WEAPON_NODES[STARTER_BASES[classId]];
	return {
		uid: `w-${classId}`,
		base: node.id,
		name: node.name,
		slot: "weapon",
		level: 1,
		rarity: "common",
		mods: {},
		teaches: [...node.teaches],
		classId
	};
}
function newSpec(classId) {
	return {
		equipment: { weapon: `w-${classId}` },
		abilities: emptyAbilities(),
		talents: {},
		bars: {}
	};
}
function newHero(classId = "warrior") {
	return {
		version: 2,
		xp: 0,
		items: CLASS_IDS.map(starterWeapon),
		specs: [newSpec(classId)],
		activeSpec: 0,
		dualSpec: false,
		ap: {},
		learned: []
	};
}
/**
* Brings an old hero up to date. Version 1 (four classes, gear-taught
* attacks) is reset as announced: weapons and talents start over, while
* level, armour, and passives already learned are kept.
*/
function migrateHero(raw) {
	const h = raw ?? {};
	if (h.version === 2 && Array.isArray(h.specs)) {
		if (!h.look) return h;
		const hero = h;
		return {
			...hero,
			look: readLook(hero.look, specClass(hero, hero.specs[hero.activeSpec] ?? hero.specs[0]))
		};
	}
	const fresh = newHero();
	const oldItems = Array.isArray(h.items) ? h.items : [];
	const keep = oldItems.filter((it) => it.slot !== "weapon").map((it) => ({
		...it,
		teaches: (it.teaches ?? []).filter((id) => !!ABILITIES[id])
	}));
	const oldSpecs = Array.isArray(h.specs) ? h.specs : [];
	const specs = (oldSpecs.length > 0 ? oldSpecs : [{}]).slice(0, 2).map((old) => {
		const spec = newSpec(toClassId((old.equipment?.weapon ? oldItems.find((i) => i.uid === old.equipment.weapon) : void 0)?.classId));
		for (const slot of EQUIP_SLOTS) {
			const uid = old.equipment?.[slot];
			if (slot !== "weapon" && uid && keep.some((i) => i.uid === uid)) spec.equipment[slot] = uid;
		}
		for (const kind of ["skill", "trait"]) spec.abilities[kind] = (old.abilities?.[kind] ?? []).filter((id) => !!ABILITIES[id]).slice(0, ABILITY_SLOTS[kind]);
		return spec;
	});
	return {
		...fresh,
		xp: typeof h.xp === "number" ? h.xp : 0,
		items: [...fresh.items, ...keep],
		specs,
		activeSpec: h.dualSpec && specs.length > 1 ? Math.min(1, Math.max(0, h.activeSpec ?? 0)) : 0,
		dualSpec: !!h.dualSpec,
		ap: Object.fromEntries(Object.entries(h.ap ?? {}).filter(([id]) => !!ABILITIES[id])),
		learned: (h.learned ?? []).filter((id) => !!ABILITIES[id])
	};
}
/** Total XP needed to reach a level. */
function xpForLevel(level) {
	return Math.round(120 * Math.pow(Math.max(0, level - 1), 1.7));
}
function levelForXp(xp) {
	let level = 1;
	while (level < 100 && xp >= xpForLevel(level + 1)) level++;
	return level;
}
function heroLevel(h) {
	return levelForXp(h.xp);
}
function itemByUid(h, uid) {
	return uid ? h.items.find((i) => i.uid === uid) : void 0;
}
function specClass(h, spec) {
	return toClassId(itemByUid(h, spec.equipment.weapon)?.classId);
}
function specTalents(h, spec) {
	return spec.talents[specClass(h, spec)] ?? {};
}
function equippedItems(h, spec) {
	const shield = CLASS_KITS[specClass(h, spec)].shield;
	return EQUIP_SLOTS.filter((s) => s !== "offhand" || shield).map((s) => itemByUid(h, spec.equipment[s])).filter((i) => !!i);
}
/** Learned for good, or taught by something you wear. */
function availableAbilities(h, spec) {
	const out = new Set(h.learned);
	for (const it of equippedItems(h, spec)) for (const a of it.teaches) out.add(a);
	return out;
}
/** Every spell this class knows at this level with these talents. */
function knownSpells(classId, level, points) {
	const base = spellsAtLevel(classId, level);
	const granted = talentEffects(classId, points).grants.map((id) => SPELLS[id]).filter((s) => !!s && s.classId === classId);
	return [...base, ...granted.filter((g) => !base.includes(g))];
}
/** The default bar: talent spells first (they define the spec), then by level. */
function defaultBar(classId, level, points) {
	const known = knownSpells(classId, level, points);
	const granted = known.filter((s) => s.level === 0);
	return [...known.filter((s) => s.level > 0).slice(0, 8 - granted.length), ...granted].slice(0, 8).map((s) => s.id);
}
/** The bar as the player set it, minus spells no longer known; empty slots are null. */
function actionBar(h, spec, level = heroLevel(h)) {
	const classId = specClass(h, spec);
	const points = specTalents(h, spec);
	const saved = spec.bars[classId];
	if (!saved) return defaultBar(classId, level, points);
	const known = new Set(knownSpells(classId, level, points).map((s) => s.id));
	const bar = saved.slice(0, 8).map((id) => id && known.has(id) ? id : null);
	const placed = new Set(bar.filter(Boolean));
	for (const id of defaultBar(classId, level, points)) {
		if (placed.has(id)) continue;
		const free = bar.indexOf(null);
		if (free >= 0) bar[free] = id;
		else if (bar.length < 8) bar.push(id);
		placed.add(id);
	}
	return bar;
}
function toBarSpell(s, sm, scale = 1) {
	const dmg = 1 + (sm?.damage ?? 0);
	const cost = Object.fromEntries(Object.entries(s.cost).map(([k, v]) => [k, k === "runes" || k === "shards" ? v : v * (1 - Math.min(.6, sm?.cost ?? 0))]));
	return {
		id: s.id,
		name: s.name,
		icon: s.icon,
		cost,
		...s.gain ? { gain: s.gain } : {},
		cast: Math.max(0, s.cast * (1 - Math.min(.6, sm?.cast ?? 0))),
		...s.channel ? { channel: s.channel } : {},
		cooldown: Math.max(0, s.cooldown * (1 - Math.min(.6, sm?.cooldown ?? 0))),
		...s.offGcd ? { offGcd: true } : {},
		range: s.range,
		...s.finisher ? { finisher: true } : {},
		...s.forms ? { forms: s.forms } : {},
		...s.mobile ? { mobile: true } : {},
		effects: scaleFx$1(dmg !== 1 ? scaleFx$1(s.effects, dmg, true) : s.effects, scale)
	};
}
/** How the weapon looks in a raid: its rarity glows, masterworks shine brighter. */
function weaponLook(items) {
	const w = items.find((i) => i.slot === "weapon");
	if (!w || w.rarity === "common") return {};
	return { weaponGlow: {
		rarity: w.rarity,
		masterwork: (w.tags ?? []).includes("masterwork")
	} };
}
function buildLoadout(h, specIndex = h.activeSpec, levelOverride) {
	const spec = h.specs[specIndex] ?? h.specs[0];
	const classId = specClass(h, spec);
	const kit = CLASS_KITS[classId];
	const level = levelOverride ?? heroLevel(h);
	const points = specTalents(h, spec);
	const te = talentEffects(classId, points);
	const available = availableAbilities(h, spec);
	const mods = {};
	addMods(mods, levelMods(classId, level));
	addMods(mods, te.mods);
	addMods(mods, itemMods(equippedItems(h, spec)));
	const passives = [];
	for (const kind of ["skill", "trait"]) for (const id of spec.abilities[kind].slice(0, ABILITY_SLOTS[kind])) {
		const a = ABILITIES[id];
		if (!a || !available.has(id)) continue;
		addMods(mods, a.mods);
		passives.push(id);
	}
	const stats = resolveStats(classId, mods, level);
	const scale = levelScale(level) * (kit.power ?? 1);
	const scaleAuto = (a) => ({
		...a,
		damage: a.damage * scale
	});
	const bar = actionBar(h, spec, level).map((id) => id ? SPELLS[id] : void 0).filter((s) => !!s).map((s) => toBarSpell(s, te.spellMods[s.id], scale));
	return {
		classId,
		level,
		stats,
		resource: kit.resource,
		...kit.formResources ? { formResources: kit.formResources } : {},
		gcd: kit.gcd,
		auto: scaleAuto(kit.auto),
		...kit.formAuto ? { formAuto: Object.fromEntries(Object.entries(kit.formAuto).map(([f, a]) => [f, scaleAuto(a)])) } : {},
		...kit.formMods ? { formMods: kit.formMods } : {},
		bar,
		...mainTree(classId, points) ? { specTree: mainTree(classId, points).id } : {},
		procs: [
			...kit.procs ?? [],
			...te.procs,
			...itemProcs(equippedItems(h, spec))
		].map((p) => ({
			...p,
			effect: scaleFx$1([p.effect], scale)[0]
		})),
		...weaponLook(equippedItems(h, spec)),
		passives,
		...kit.shield && equippedItems(h, spec).some((i) => i.slot === "shield") ? { shield: true } : {}
	};
}
/** A class's plain loadout (no hero data): bots, AI castles and tests. */
function defaultLoadout(classId, level = 1) {
	return buildLoadout(newHero(classId), 0, level);
}
/** Loadouts for a raid: the active spec, plus the other one with dual spec. */
function raidLoadouts(h) {
	const mine = (i) => ({
		...buildLoadout(h, i),
		...h.look ? { look: h.look } : {}
	});
	const main = mine(h.activeSpec);
	if (!h.dualSpec || h.specs.length < 2) return [main];
	return [main, mine(h.activeSpec === 0 ? 1 : 0)];
}
/** What the server checks before trusting a hero. */
function heroProblems(h, level) {
	const out = [];
	if (h.version !== 2 || !Array.isArray(h.items) || !Array.isArray(h.specs) || h.specs.length < 1 || h.specs.length > 2) return ["Ugyldig helt."];
	if (h.dualSpec === false && h.activeSpec !== 0) out.push("Ugyldig spesialisering.");
	for (const it of h.items) {
		if (it.slot === "weapon" || it.slot === "shield") {
			if (it.uid.startsWith("w-") && it.level === 1 && Object.keys(it.mods).length === 0 && WEAPON_NODES[it.base]?.tier === 1) continue;
			const wp = weaponProblem(it);
			if (wp) out.push(wp);
			if (it.level > level + 2) out.push(`${it.name} har for høyt nivå.`);
			continue;
		}
		const p = itemProblem(it, level);
		if (p) out.push(p);
	}
	for (const spec of h.specs) {
		for (const [ci, pts] of Object.entries(spec.talents ?? {})) out.push(...talentProblems(ci, level, pts ?? {}));
		for (const [ci, bar] of Object.entries(spec.bars ?? {})) if (!Array.isArray(bar) || bar.length > 10) out.push("Ugyldig handlingslinje.");
		else if (bar.some((id) => id !== null && SPELLS[id]?.classId !== ci)) out.push("Ukjent trolldom på handlingslinjen.");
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
	const levelFactor = 1 + (Math.max(1, f.monsterLevel ?? 1) - 1) * .06;
	const diff = DIFFICULTY[f.difficulty ?? "normal"].xp;
	return Math.round(base * xpBonus * levelFactor * diff * (practice ? .25 : 1));
}
/** Loot: deterministic from the raid seed, so the server rolls the same items. */
function rollDrops(seed, f, level) {
	const rng = createRng((seed ^ 0x5bd1e995) >>> 0);
	const diff = DIFFICULTY[f.difficulty ?? "normal"];
	let count = f.chestsOpened + (f.bossKilled ? 1 : 0);
	if (rng.next() < (f.reachedTreasure ? .3 : .15)) count++;
	if (f.reachedTreasure || f.bossKilled) count += diff.extraDrops;
	count = Math.min(4 + diff.extraDrops, count);
	const luck = (1 + f.stars * .15 + (f.bossKilled ? .3 : 0)) * diff.luck;
	const floor = RARITIES.indexOf(diff.minRarity);
	const atLeast = (r) => RARITIES.indexOf(r) < floor ? diff.minRarity : r;
	const items = [];
	const boss = f.bossKilled ? BOSSES.find((b) => (f.killedTypes?.[b] ?? 0) > 0) : void 0;
	if (boss && rng.next() < .25 + DIFFICULTIES.indexOf(f.difficulty ?? "normal") * .15) {
		const unique = rollBossItem(rng, boss, Math.max(1, Math.min(100, level + 1 + diff.itemLevelBonus)));
		if (unique) {
			items.push({
				...unique,
				uid: newUid(rng)
			});
			count--;
		}
	}
	for (let i = 0; i < count; i++) {
		const itemLevel = Math.max(1, Math.min(100, level + diff.itemLevelBonus + (rng.next() < .3 ? 1 : 0)));
		items.push({
			...rollItem(rng, itemLevel, atLeast(rollRarity(rng, luck))),
			uid: newUid(rng)
		});
	}
	return items;
}
// src/core/sim/heroLogic.ts
function stepHero(sim, input, events) {
	const h = sim.hero;
	const stats = sim.loadout.stats;
	if (h.swingTicks > 0) h.swingTicks--;
	if (h.whirlTicks > 0) h.whirlTicks--;
	if (h.dashCooldown > 0) h.dashCooldown--;
	if (h.invulnerableTicks > 0) h.invulnerableTicks--;
	if (h.potionCooldown > 0) h.potionCooldown--;
	if (h.slowTicks > 0) h.slowTicks--;
	if (h.rootTicks > 0) h.rootTicks--;
	if (h.dead) {
		stepCombat(sim, input, false, events);
		if (--h.respawnTicks <= 0) {
			h.dead = false;
			h.hp = h.maxHp;
			h.x = h.checkpointX;
			h.y = h.checkpointY;
			h.z = sim.floorAt(h.x, h.y);
			h.vz = 0;
			h.slowTicks = 0;
			h.rootTicks = 0;
			h.invulnerableTicks = ticks(RULES.respawnInvulnerableSeconds);
			events.push({ type: "heroRespawned" });
		}
		return;
	}
	if (h.hp < h.maxHp && sim.tick - Math.max(h.lastCombatTick, h.lastHurtTick) > ticks(6) && !sim.monsters.some((m) => m.aware && m.mode !== "dead" && m.mode !== "dormant" && (m.x - h.x) ** 2 + (m.y - h.y) ** 2 < sim.distances.calm ** 2)) h.hp = Math.min(h.maxHp, h.hp + h.maxHp * .04 * TICK_SECONDS);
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
	let mlen = Math.sqrt(mx * mx + my * my);
	if (h.chase > 0) h.chase--;
	if (sim.wow && (mlen > .1 || !h.grounded || h.z - sim.floorAt(h.x, h.y) > .6)) h.chase = 0;
	else if (h.chase > 0 && !h.cast && h.rootTicks === 0) {
		const spot = targetSpot(sim, h.target);
		const dx = spot ? spot.x - h.x : 0, dy = spot ? spot.y - h.y : 0, d = Math.sqrt(dx * dx + dy * dy);
		if (spot && d - spot.r > sim.distances.melee * .72) {
			mx = dx / d;
			my = dy / d;
			mlen = 1;
		} else h.chase = 0;
	}
	if (mlen > 1) {
		mx /= mlen;
		my /= mlen;
	}
	const alen = Math.sqrt(input.aimX * input.aimX + input.aimY * input.aimY);
	if (alen > 0) {
		h.fx = input.aimX / alen;
		h.fy = input.aimY / alen;
	} else if (mlen > .1 && !sim.wow) {
		const flen = Math.sqrt(mx * mx + my * my);
		h.fx = mx / flen;
		h.fy = my / flen;
	}
	if (mlen > .1) {
		const l = Math.sqrt(mx * mx + my * my);
		h.headX = mx / l;
		h.headY = my / l;
	} else {
		h.headX = h.fx;
		h.headY = h.fy;
	}
	if (input.swap && h.swapTicks === 0) startSwap(sim, events);
	const swapping = h.swapTicks > 0;
	const world = sim.grid.world;
	if (world) {
		if (input.jump) h.jumpTicks = 3;
		else if (h.jumpTicks > 0) h.jumpTicks--;
		if (h.grounded) h.coyote = 2;
		else if (h.coyote > 0) h.coyote--;
		if (h.jumpTicks > 0 && h.coyote > 0 && h.rootTicks === 0 && !h.charge && !swapping) {
			h.vz = JUMP * (h.run.sum.relics.vindfjaer ? 1.12 : 1) * (sim.wading() ? .85 : 1);
			h.grounded = false;
			h.jumpTicks = h.coyote = 0;
			events.push({ type: "jump" });
		}
	}
	let moved = false;
	const cost = sim.wow ? sim.rollCost() : 0;
	if (h.sprintLock > 0) h.sprintLock--;
	if (input.ability > 0 && input.ability <= 10) h.sprintLock = ticks(.5);
	if (input.dash && h.grounded && h.stamina >= cost && !swapping && !h.charge && h.dashCooldown === 0 && h.dashTicks === 0 && h.rootTicks === 0) {
		const dx = mlen > .1 ? mx : h.fx;
		const dy = mlen > .1 ? my : h.fy;
		const dlen = Math.sqrt(dx * dx + dy * dy);
		h.dashX = dx / dlen;
		h.dashY = dy / dlen;
		h.dashTicks = ticks(sim.distances.dashSeconds);
		h.dashCooldown = ticks(sim.wow ? STAMINA.rollEvery : stats.dashCooldown);
		h.invulnerableTicks = Math.max(h.invulnerableTicks, ticks(sim.wow ? STAMINA.rollSafe : sim.distances.dashSeconds));
		h.stamina -= cost;
		h.staminaRest = ticks(STAMINA.rest);
		events.push({ type: "dash" });
	}
	h.sprinting = sim.wow && input.sprint && !h.winded && h.stamina > 0 && h.sprintLock === 0 && h.dashTicks === 0 && h.rootTicks === 0 && !swapping && !h.charge && !h.cast && mlen > .3 && mx * h.fx + my * h.fy > .3 * mlen;
	if (sim.wow) stepStamina(sim);
	if (h.dashTicks > 0) {
		h.dashTicks--;
		const step = sim.distances.dash / ticks(sim.distances.dashSeconds);
		moveBody(sim.grid, h, h.dashX * step, h.dashY * step, HERO_RADIUS);
		if (world && touched >= 0) sim.smash(h.x + h.dashX * .5, h.y + h.dashY * .5, .6, h.z, events);
		moved = true;
	} else if (h.rootTicks === 0 && !swapping && !h.charge && mlen > (sim.wow ? .008 : .05)) {
		let speed = sim.heroSpeed();
		speed *= sim.heroPace();
		if (h.sprinting) speed *= STAMINA.sprintSpeed;
		const step = speed * TICK_SECONDS;
		const ox = h.x;
		const oy = h.y;
		moveBody(sim.grid, h, mx * step, my * step, HERO_RADIUS);
		moved = h.x !== ox || h.y !== oy || mlen > .3;
	}
	if (world) {
		const was = h.grounded, speed = -h.vz;
		h.grounded = fall(world, h, TICK_SECONDS);
		if (h.grounded && !was) {
			events.push({
				type: "land",
				speed
			});
			const pool = sim.wading();
			if (pool) events.push({
				type: "splash",
				pool
			});
		}
		if (sim.tick % 10 === 0 && sim.wading() === "lava") sim.damageHero(Math.max(1, h.maxHp * .07 / Math.max(.01, sim.mercy.damage * sim.dangerScale)), "blast", events);
		if (h.grounded && !circleHitsWall(sim.grid, h.x, h.y, .35 - .02, h.z)) {
			h.safeX = h.x;
			h.safeY = h.y;
			h.wedged = 0;
		} else if (circleHitsWall(sim.grid, h.x, h.y, .35 - .1, h.z) && ++h.wedged > ticks(.6)) {
			h.x = h.safeX;
			h.y = h.safeY;
			h.z = floorUnder(world, h.x, h.y, h.z);
			h.wedged = 0;
		}
	}
	if (swapping && mlen > .3) {
		h.swapTicks = 0;
		events.push({ type: "swapInterrupted" });
	}
	stepCombat(sim, input, moved, events);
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
/** Breath goes down while sprinting and comes back after a moment's rest, faster when nobody is after you. */
function stepStamina(sim) {
	const h = sim.hero;
	if (h.staminaRest > 0) h.staminaRest--;
	if (!h.sprinting && (h.staminaRest > 0 || h.stamina >= h.maxStamina)) return;
	const fight = sim.monsters.some((m) => m.aware && m.mode !== "dead" && m.mode !== "dormant" && (m.x - h.x) ** 2 + (m.y - h.y) ** 2 < sim.distances.calm ** 2);
	if (h.sprinting) {
		h.stamina = Math.max(0, h.stamina - (fight ? STAMINA.sprint.fight : STAMINA.sprint.calm) * TICK_SECONDS);
		h.staminaRest = ticks(STAMINA.rest);
		if (h.stamina === 0) h.winded = true;
	} else {
		h.stamina = Math.min(h.maxStamina, h.stamina + (fight ? STAMINA.refill.fight : STAMINA.refill.calm) * TICK_SECONDS);
		if (h.stamina >= STAMINA.winded) h.winded = false;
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
		if (!m.chargeHit && p && p.kind === "charge") {
			const reach = def.radius + HERO_RADIUS + .2;
			const hit = sim.heroes.filter((x) => !x.dead && (x.x - m.x) ** 2 + (x.y - m.y) ** 2 <= reach * reach);
			if (hit.length > 0) m.chargeHit = true;
			for (const x of hit) sim.withHero(x.id, () => {
				if (sim.damageHero(sim.patternDamage(m, p.damage), "monster", events)) sim.knockHero(m.x, m.y, p.knockback);
			}, events);
		}
		if (stopped || m.chargeTicks <= 0) {
			m.chargeTicks = 0;
			m.mode = "recover";
			m.modeTicks = ticks(.7);
			m.pattern = -1;
		}
		return;
	}
	if (sim.wow && m.restTicks === void 0) m.restTicks = ticks(PACE.first);
	if (m.restTicks) m.restTicks--;
	if (m.mode === "windup" && m.pattern < 0) {
		if (--m.modeTicks > 0) return;
		basicAttack(sim, m, def, b, dist, events);
		m.mode = "recover";
		m.modeTicks = ticks(.25);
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
	const order = b.patterns.map((_, i) => i);
	if (sim.wow) order.sort((x, y) => (m.usedAt?.[x] ?? -1) - (m.usedAt?.[y] ?? -1) || x - y);
	for (const i of sim.wow && m.restTicks ? [] : order) {
		const p = b.patterns[i];
		if (m.cooldowns[i] > 0 || !ready(sim, m, p, dist, gap)) continue;
		if (sim.wow) {
			m.restTicks = ticks((m.enraged ? PACE.angry : PACE.calm) + ("windup" in p ? p.windup : 0));
			m.usedAt = b.patterns.map((_, k) => k === i ? sim.tick : m.usedAt?.[k] ?? -1);
		}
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
	if (sim.wow && m.attackCooldown === 0 && (b.keepDistance > 0 ? dist <= 28 && hasLineOfSight(sim.grid, m.x, m.y, h.x, h.y) : gap <= SWING_REACH)) {
		m.pattern = -1;
		m.mode = "windup";
		m.modeTicks = ticks(.45);
		m.attackCooldown = ticks(PACE.swing);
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
/** Seconds: before the first special, between specials (calm, then below half health), and between ordinary blows. */
var PACE = {
	first: 6,
	calm: 9,
	angry: 6.5,
	swing: 2.4
};
var SWING_REACH = 2;
function basicAttack(sim, m, def, b, dist, events) {
	const h = sim.hero;
	if (h.dead) return;
	if (b.keepDistance <= 0) {
		if (dist - def.radius - .35 <= 2.6) sim.monsterSwing(m, events, .65);
		return;
	}
	const dx = (h.x - m.x) / (dist || 1);
	const dy = (h.y - m.y) / (dist || 1);
	const speed = 18;
	sim.spawnProjectile({
		kind: "bolt",
		fromHero: false,
		x: m.x + dx * .6,
		y: m.y + dy * .6,
		vx: dx * speed,
		vy: dy * speed,
		damage: sim.monsterDamage(m) * .7,
		ticksLeft: ticks(30 / speed),
		tx: h.x,
		ty: h.y,
		blastRadius: 0
	});
	events.push({
		type: "shot",
		from: "monster",
		id: m.id
	});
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
	switch (p.kind) {
		case "slam":
		case "quake":
			events.push({
				type: "slam",
				x: m.x,
				y: m.y,
				radius: p.radius
			});
			for (const x of sim.heroes) {
				if (x.dead || (x.x - m.x) ** 2 + (x.y - m.y) ** 2 > (p.radius + .35) ** 2) continue;
				sim.withHero(x.id, () => {
					if (sim.damageHero(sim.patternDamage(m, p.damage), "monster", events)) sim.knockHero(m.x, m.y, p.knockback);
				}, events);
			}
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
					damage: sim.patternDamage(m, p.damage),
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
					damage: sim.patternDamage(m, p.damage),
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
			const h = sim.hero;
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
	for (const m of sim.monsters) {
		if (m.mode === "dead") continue;
		let target = sim.targetFor(m);
		if ((m.boss || m.elite && !sim.wow) && sim.heroes.length > 1 && sim.heroes[target]?.room !== m.homeRoom) {
			const inside = sim.heroes.find((x) => !x.dead && x.room === m.homeRoom);
			if (inside) target = m.targetHero = inside.id;
		}
		sim.withHero(target, () => stepMonster(sim, m, events), events);
	}
}
function stepMonster(sim, m, events) {
	const h = sim.hero;
	const def = sim.defs[m.type];
	const b = def.behaviour;
	if (m.attackCooldown > 0) m.attackCooldown--;
	if (m.slowTicks > 0) m.slowTicks--;
	if (m.rootTicks > 0) m.rootTicks--;
	if (m.stunTicks > 0) {
		m.stunTicks--;
		if (m.mode === "windup" || m.mode === "recover") m.mode = "chase";
		return;
	}
	const dx = h.x - m.x;
	const dy = h.y - m.y;
	const dist = Math.sqrt(dx * dx + dy * dy);
	if (m.mode === "dormant") {
		if (b.kind === "mimic" && !h.dead && dist <= b.revealRange) sim.revealMimic(m, events);
		return;
	}
	if (!m.aware) {
		if (m.boss && sim.map.bossRoom >= 0) return;
		const range = m.asleep ? RULES.sleepingAggroRange : m.aggro ?? def.aggroRange;
		if (m.boss && !sim.wow && sim.heroInRoom(m.homeRoom) || !h.dead && dist <= range && hasLineOfSight(sim.grid, m.x, m.y, h.x, h.y)) sim.alert(m, events);
		return;
	}
	const guarding = m.boss || m.elite && !sim.wow;
	const nobodyHome = !sim.heroInRoom(m.homeRoom);
	const away = guarding && nobodyHome && sim.tick - sim.heroLeftRoomTick(m.homeRoom) >= ticks(2);
	if (guarding && nobodyHome && m.mode !== "windup" && m.mode !== "fuse" && m.chargeTicks === 0) {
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
		return;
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
	const high = sim.outOfReach(m);
	if (high && m.mode === "windup" && m.modeTicks <= 1 && dist < 16) {
		const v = 17, d = Math.max(.5, dist);
		sim.spawnProjectile({
			kind: "bolt",
			fromHero: false,
			x: m.x,
			y: m.y,
			vx: (h.x - m.x) / d * v,
			vy: (h.y - m.y) / d * v,
			damage: sim.monsterDamage(m) * .6,
			ticksLeft: ticks(1.4),
			tx: h.x,
			ty: h.y,
			blastRadius: 0
		});
		events.push({
			type: "shot",
			from: "monster",
			id: m.id
		});
		m.attackCooldown = cooldownTicks(m, b.attackCooldown * 1.6) + sim.rng.int(0, 8);
		m.mode = "recover";
		m.modeTicks = ticks(.3);
		return;
	}
	if (m.mode === "windup") {
		if (--m.modeTicks <= 0) {
			const reach = m.elite ? sim.distances.eliteSlam + HERO_RADIUS : def.radius + HERO_RADIUS + b.attackRange + .3;
			if (m.elite) events.push({
				type: "slam",
				x: m.x,
				y: m.y,
				radius: sim.distances.eliteSlam
			});
			if (!h.dead && dist <= reach && (m.elite ? sim.damageHero(sim.monsterDamage(m), "monster", events) : sim.monsterSwing(m, events))) sim.knockHero(m.x, m.y, b.knockback + (m.elite ? .8 : 0));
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
	if (gap <= b.attackRange + (m.elite ? .5 : 0) || high && dist < 12 && m.attackCooldown === 0 && hasLineOfSight(sim.grid, m.x, m.y, h.x, h.y)) {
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
	for (const p of sim.projectiles) if (p.fromHero ? sim.withHero(p.owner, () => fly(sim, p, events)) : fly(sim, p, events)) keep.push(p);
	sim.projectiles = keep;
}
/** Moves one projectile; returns false when it is used up. */
function fly(sim, p, events) {
	if (p.homing) return home(sim, p, events);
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
		if (!p.fromHero) {
			if (p.kind !== "fireball") {
				const r = HERO_RADIUS + PROJECTILE_RADIUS;
				const h = sim.heroes.find((x) => !x.dead && x.dashTicks === 0 && (x.x - p.x) ** 2 + (x.y - p.y) ** 2 <= r * r);
				if (h) {
					sim.withHero(h.id, () => {
						if (sim.damageHero(p.damage, p.kind === "trap_arrow" ? "trap" : "monster", events) && p.slowTicks > 0) h.slowTicks = Math.max(h.slowTicks, p.slowTicks);
					}, events);
					return false;
				}
			}
			if (p.kind === "trap_arrow") for (const m of sim.monsters) {
				if (m.mode === "dead" || m.mode === "dormant") continue;
				const r = sim.defs[m.type].radius + PROJECTILE_RADIUS;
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
/** Hero missiles home in on their target (line of sight was checked at cast) and land there. */
function home(sim, p, events) {
	const spot = targetSpot(sim, p.homing ?? null);
	if (!spot) return false;
	const speed = Math.sqrt(p.vx * p.vx + p.vy * p.vy);
	const dx = spot.x - p.x;
	const dy = spot.y - p.y;
	const d = Math.sqrt(dx * dx + dy * dy);
	const step = speed * TICK_SECONDS;
	if (d <= step + spot.r * .5 || --p.ticksLeft <= 0) {
		p.x = spot.x;
		p.y = spot.y;
		landMissile(sim, p, events);
		return false;
	}
	p.vx = dx / d * speed;
	p.vy = dy / d * speed;
	p.x += dx / d * step;
	p.y += dy / d * step;
	if (sim.grid.world) sim.smash(p.x, p.y, .35, sim.hero.z, events);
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
		...spawn.hidden ? { hidden: true } : {},
		lastHit: new Int32Array(sim.monsters.length + sim.heroes.length).fill(-1e3)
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
			t.hp = b.hp * sim.dangerScale;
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
/** Index into TrapState.lastHit: 0 = first hero, 1.. = monsters, then the other heroes. */
var heroSlotOf = (sim, i) => i === 0 ? 0 : sim.monsters.length + i;
var monsterSlot = (m) => m.id + 1;
function insideTile(x, y, tx, ty, margin = .1) {
	return x > tx + margin && x < tx + 1 - margin && y > ty + margin && y < ty + 1 - margin;
}
function stepTraps(sim, events) {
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
				eachHero(sim, events, (h, slot) => {
					if (h.dashTicks !== 0 || !insideTile(h.x, h.y, t.tx, t.ty) || t.lastHit[slot] === cycle) return;
					t.lastHit[slot] = cycle;
					sim.damageHero(def.damage, "trap", events);
				});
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
				eachHero(sim, events, (h) => {
					if (inFlame(h.x, h.y)) sim.damageHero(def.damage, "trap", events);
				});
				for (const m of sim.monsters) if (m.mode !== "dead" && inFlame(m.x, m.y)) sim.damageMonster(m, def.damage, m.x, m.y, events, true);
				break;
			}
			case "slime": {
				const r = b.radius;
				const inSlime = (x, y) => x >= t.tx - r && x < t.tx + 1 + r && y >= t.ty - r && y < t.ty + 1 + r;
				for (const h of sim.heroes) if (!h.dead && inSlime(h.x, h.y)) h.slowTicks = Math.max(h.slowTicks, 2);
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
				eachHero(sim, events, (h, slot) => {
					if (h.dashTicks !== 0 || (h.x - wx) ** 2 + (h.y - wy) ** 2 > (b.radius + .35) ** 2 || sim.tick - t.lastHit[slot] < cooldown) return;
					t.lastHit[slot] = sim.tick;
					if (sim.damageHero(def.damage, "trap", events)) sim.knockHero(wx, wy, b.knockback);
				});
				for (const m of sim.monsters) {
					if (m.mode === "dead" || m.mode === "dormant") continue;
					const r = b.radius + sim.defs[m.type].radius;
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
				const caught = sim.heroes.find((h) => !h.dead && h.dashTicks === 0 && insideTile(h.x, h.y, t.tx, t.ty, .15));
				if (caught) {
					const h = caught;
					snap();
					h.rootTicks = ticks(b.root);
					events.push({ type: "heroRooted" });
					sim.withHero(h.id, () => sim.damageHero(def.damage, "trap", events), events);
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
			case "trapdoor": {
				if (t.mode === "cooldown") {
					if (--t.timer <= 0) t.mode = "armed";
					break;
				}
				const h = sim.heroes.find((x) => !x.dead && x.dashTicks === 0 && insideTile(x.x, x.y, t.tx, t.ty, .2));
				if (!h) break;
				t.mode = "cooldown";
				t.timer = ticks(b.rearm);
				events.push({
					type: "trapTriggered",
					id: t.id
				});
				const landing = landingBelow(sim, t.tx, t.ty);
				sim.withHero(h.id, () => {
					if (landing) {
						sim.moveHeroTo(h, landing.x, landing.y);
						events.push({
							type: "heroFell",
							floor: landing.floor
						});
						sim.damageHero(Math.max(def.damage, h.maxHp * b.fallDamage / sim.dangerScale), "trap", events);
						h.rootTicks = ticks(.7);
					} else {
						sim.damageHero(def.damage * 2, "trap", events);
						h.rootTicks = ticks(1);
						events.push({ type: "heroRooted" });
					}
				}, events);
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
				if (t.mode !== "armed") break;
				const reach = b.reach + .5;
				if (!sim.heroes.some((h) => !h.dead && (h.x - t.tx - .5) ** 2 + (h.y - t.ty - .5) ** 2 <= reach * reach) || sim.chestSealed(t)) break;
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
/** The nearest floor tile one floor below (tx, ty), if there is a room there. */
function landingBelow(sim, tx, ty) {
	const here = floorAt(sim.map, tx);
	const below = floorOrigin(sim.map, here.floor - 1);
	if (below === null) return null;
	const lx = tx - here.x0 + below;
	for (let r = 0; r <= 5; r++) {
		let best = null;
		let bestD = 1e400;
		for (let dy = -r; dy <= r; dy++) for (let dx = -r; dx <= r; dx++) {
			if (Math.max(Math.abs(dx), Math.abs(dy)) !== r || !walkable(sim.grid, lx + dx, ty + dy)) continue;
			const d = dx * dx + dy * dy;
			if (d < bestD) {
				bestD = d;
				best = {
					x: lx + dx + .5,
					y: ty + dy + .5
				};
			}
		}
		if (best) return {
			...best,
			floor: here.floor - 1
		};
	}
	return null;
}
/** Runs trap code for each living hero (as that hero), with its slot in TrapState.lastHit. */
function eachHero(sim, events, fn) {
	for (const h of sim.heroes) if (!h.dead) sim.withHero(h.id, () => fn(h, heroSlotOf(sim, h.id)), events);
}
// src/core/wowScale.ts
var OLD_DISTANCES = {
	melee: 1.25,
	meleeSeek: 2.5,
	cleave: 1.6,
	dash: DASH.distance,
	dashSeconds: DASH.duration,
	chargeStep: .6,
	eliteSlam: ELITE.slamRadius,
	petFollow: 1.6,
	petLeash: 12,
	calm: 10,
	hurtGrace: HURT_INVULNERABLE
};
var WOW_DISTANCES = {
	melee: 3.6,
	meleeSeek: 8,
	cleave: 5,
	dash: 5.8,
	dashSeconds: .55,
	chargeStep: 1.3,
	eliteSlam: 6,
	petFollow: 2.6,
	petLeash: 40,
	calm: 30,
	hurtGrace: 0
};
/** Old running speed → 7 m/s. */
var SPEED = 7 / 4.5;
var RANGE = 3;
var RADIUS = 3;
var round = (v) => Math.round(v * 100) / 100;
function scaleFx(fx) {
	switch (fx.k) {
		case "aoe": return {
			...fx,
			radius: Math.min(10, round(fx.radius * RADIUS)),
			...fx.knock ? { knock: fx.knock * 2 } : {}
		};
		case "missile": return {
			...fx,
			speed: round(fx.speed * 1.8),
			then: fx.then.map(scaleFx)
		};
		case "meteor": return {
			...fx,
			radius: Math.min(10, round(fx.radius * RADIUS))
		};
		case "blink": return {
			...fx,
			distance: Math.max(-16, Math.min(20, fx.distance * 4))
		};
		case "summon": return {
			...fx,
			ally: {
				...fx.ally,
				speed: round(fx.ally.speed * 1.8),
				range: round(fx.ally.range * 2.5),
				...fx.ally.pulse ? { pulse: {
					...fx.ally.pulse,
					radius: Math.min(12, round(fx.ally.pulse.radius * RADIUS))
				} } : {}
			}
		};
		default: return fx;
	}
}
var scaleRange = (r) => typeof r === "number" ? Math.min(30, round(r * RANGE)) : r;
var scaleAuto = (a) => ({
	...a,
	range: a.ranged ? Math.min(30, round(a.range * RANGE)) : WOW_DISTANCES.melee
});
function wowLoadout(lo) {
	const close = !lo.auto.ranged && !lo.formAuto;
	return {
		...lo,
		stats: {
			...lo.stats,
			speed: round(lo.stats.speed * SPEED),
			...close ? {
				maxHp: Math.round(lo.stats.maxHp * 1.22),
				armor: Math.min(.7, lo.stats.armor + .17),
				lifesteal: lo.stats.lifesteal + .025
			} : {}
		},
		gcd: round(lo.gcd * .8),
		auto: scaleAuto(lo.auto),
		...lo.formAuto ? { formAuto: Object.fromEntries(Object.entries(lo.formAuto).map(([k, a]) => [k, scaleAuto(a)])) } : {},
		bar: lo.bar.map((s) => ({
			...s,
			range: scaleRange(s.range),
			effects: s.effects.map(scaleFx)
		})),
		procs: lo.procs.map((p) => ({
			...p,
			effect: scaleFx(p.effect)
		}))
	};
}
/**
* Running speeds. Heroes run at 7: most monsters are a little slower, so you
* can pull away, but you only win real time by slowing or rooting them. The
* bomb beetle is faster than you: kill it or dodge it.
*/
var SPEEDS = {
	snotling: 6.2,
	skeleton_archer: 5.2,
	troll: 5.4,
	shaman: 5.2,
	bomb_beetle: 7.6,
	shield_guard: 5.6,
	fire_imp: 5.4,
	mimic: 6,
	troll_chieftain: 5.8,
	snot_king: 5.8,
	fire_witch: 5.6
};
/** A special comes back after this many seconds at the earliest (bossLogic also keeps a pause between any two). */
var LONG_COOLDOWN = 15;
function scaleBehaviour(b) {
	switch (b.kind) {
		case "melee":
		case "guard": return {
			...b,
			attackRange: 1.7,
			knockback: b.knockback * 2.5
		};
		case "mimic": return {
			...b,
			attackRange: 1.7,
			revealRange: 4,
			knockback: b.knockback * 2.5
		};
		case "archer": return {
			...b,
			range: 26,
			keepDistance: 0,
			fleeDistance: 0,
			projectileSpeed: 20
		};
		case "lobber": return {
			...b,
			range: 26,
			keepDistance: 0,
			projectileSpeed: 14,
			blastRadius: 3.5
		};
		case "healer": return {
			...b,
			keepDistance: 6,
			healRadius: 12
		};
		case "bomber": return {
			...b,
			triggerRange: .9,
			fuse: .7,
			blastRadius: 4.5
		};
		case "boss": return {
			...b,
			keepDistance: b.keepDistance * 2.8,
			patterns: b.patterns.map(scalePattern).map(patternDamage).map((p) => ({
				...p,
				cooldown: Math.max(p.cooldown, LONG_COOLDOWN)
			}))
		};
	}
}
function scalePattern(p) {
	switch (p.kind) {
		case "slam": return {
			...p,
			maxGap: 1.9,
			radius: round(p.radius * 2.1),
			windup: Math.max(p.windup, 1.2),
			cooldown: Math.max(p.cooldown, 3.6),
			knockback: p.knockback * 2
		};
		case "quake": return {
			...p,
			maxDistance: p.maxDistance * 2.4,
			windup: Math.max(p.windup, 1.8),
			radius: round(p.radius * 2.6),
			knockback: p.knockback * 2.5
		};
		case "charge": return {
			...p,
			minDistance: 9,
			maxDistance: 28,
			distance: 24,
			speed: 22,
			windup: Math.max(p.windup, 1.1),
			knockback: p.knockback * 2.5
		};
		case "spray": return {
			...p,
			maxDistance: 18,
			range: 22,
			speed: 15
		};
		case "volley": return {
			...p,
			maxDistance: 28,
			spread: p.spread * 2.8,
			blastRadius: 3.6,
			speed: 14
		};
		case "blink": return {
			...p,
			maxDistance: 6,
			distance: 18
		};
		case "summon": return p;
	}
}
/** Room to kite makes fights easier: monsters live longer and hit harder to match. */
var TOUGH = {
	hp: 1.5,
	damage: 1.4
};
var patternDamage = (p) => "damage" in p ? {
	...p,
	damage: Math.round(p.damage * TOUGH.damage)
} : p;
var table = null;
/** Every monster with WoW distances and speeds. */
function wowMonsters() {
	table ??= Object.fromEntries(Object.entries(MONSTERS).map(([id, d]) => [id, {
		...d,
		maxHp: Math.round(d.maxHp * TOUGH.hp * (d.boss ? 1.35 : 1)),
		damage: Math.round(d.damage * TOUGH.damage),
		speed: SPEEDS[id],
		aggroRange: id === "mimic" ? 4 : d.boss ? 18 : 16,
		callRange: id === "mimic" ? 0 : 8,
		behaviour: scaleBehaviour(d.behaviour)
	}]));
	return table;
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
	endReason = "timeout";
	/** Monster level and the health/damage factor it gives. */
	monsterLevel;
	dangerScale;
	mercy;
	/**
	* Monsters are tougher for a group (WoW-style scaling): +80 % health per extra
	* hero and +10 % damage, so five heroes don't just walk through a castle built for one.
	*/
	groupHpScale = 1;
	difficulty;
	affixes;
	/** The final boss has been pulled: the gate is shut until it dies. */
	bossPulled = false;
	notReadyTick = -1e3;
	/** Time is up but the boss lives: you may still beat it (no treasure). */
	overtime = false;
	overtimeTicks;
	deaths = 0;
	roomGold = 0;
	/** Nobody fights here and it never ends: your own castle. */
	peaceful;
	chestsOpened = 0;
	specsUsed = /* @__PURE__ */ new Set([0]);
	leftRoomAt = /* @__PURE__ */ new Map();
	strikes = [];
	/** Pets, totems and summons. */
	allies = [];
	nextAllyId = 1;
	/** The wandering merchant, if he's visiting this castle. */
	merchant = null;
	/** Stair mouths by tile, and the secret doors (with how long someone has pushed on each). */
	portalAt = /* @__PURE__ */ new Map();
	secrets = [];
	/** Every hero in the raid; index 0 leads the group. */
	heroes = [];
	/**
	* The hero the code acts for right now: during a hero's own step, or the one
	* a monster is after during that monster's step. Between steps it is this
	* screen's hero, so the renderer, HUD and bot can keep reading "sim.hero".
	*/
	active = 0;
	/** This screen's hero (0 offline and for the group leader). */
	localHero = 0;
	get hero() {
		return this.heroes[this.active];
	}
	monsters;
	traps;
	projectiles = [];
	nextProjectileId = 1;
	/** Trap id + 1 per tile for traps that block movement, 0 = none. */
	blockerAt;
	rng;
	/** Steps from each tile to each hero, refreshed every few ticks. */
	flows = [];
	flowTicks = [];
	/** Flow field towards the active hero. */
	get flow() {
		return this.flows[this.active];
	}
	sealNoticeTick = -1e3;
	/** World of Warcraft distances? Monster numbers and reach follow from it. */
	wow;
	defs;
	distances;
	constructor(castle, options) {
		this.castle = castle;
		this.wow = castle.scale === "wow";
		this.defs = this.wow ? wowMonsters() : MONSTERS;
		this.distances = this.wow ? WOW_DISTANCES : OLD_DISTANCES;
		this.peaceful = !!options.peaceful;
		this.map = buildCastleMap(castle);
		if (this.map.errors.length > 0 && !options.peaceful) throw new Error(`Slottet kan ikke spilles: ${this.map.errors.join(" ")}`);
		this.seed = options.seed;
		this.rng = createRng(options.seed);
		this.targetTimeMs = castle.validation?.targetTimeMs ?? (castle.scale === "wow" ? 27e4 : 6e4);
		const dungeonLimit = castle.difficulty ? castle.difficulty === "mythic" ? 600 : 900 : null;
		this.timeLimitTicks = ticks(options.timeLimitSeconds ?? dungeonLimit ?? timeLimitSeconds(this.targetTimeMs, options.profile));
		this.overtimeTicks = Math.max(ticks(60), Math.round(this.timeLimitTicks * .5));
		this.monsterLevel = Math.max(1, Math.min(100, Math.round(options.monsterLevel ?? castle.monsterLevel ?? 1)));
		this.dangerScale = levelScale(this.monsterLevel);
		const grown = Math.min(1, (this.monsterLevel - 1) / 19);
		this.mercy = !this.wow ? {
			hp: 1,
			damage: 1
		} : {
			hp: .85 + .3 * grown,
			damage: .56 + .5 * grown
		};
		this.difficulty = options.difficulty ?? castle.difficulty ?? "normal";
		this.affixes = new Set(options.affixes ?? castle.affixes ?? []);
		const { width, height } = this.map;
		this.baseWalk = walkMask(this.map.tiles);
		this.grid = {
			width,
			height,
			walk: this.baseWalk.slice(),
			sight: sightMask(this.map.tiles),
			smooth: this.wow
		};
		if (castle.layout && this.wow) this.grid.world = {
			relief: reliefOf(castle.layout, width, height),
			gone: new Uint8Array(reliefOf(castle.layout, width, height).brittle.length),
			open: this.baseWalk
		};
		this.blockerAt = new Int16Array(width * height);
		const members = [options.loadouts && options.loadouts.length > 0 ? options.loadouts.slice(0, 2) : [defaultLoadout(options.classId ?? "warrior")], ...(options.party ?? []).filter((l) => l.length > 0).map((l) => l.slice(0, 2))].slice(0, 5).map((l) => this.wow ? l.map(wowLoadout) : l);
		const start = options.startRoom !== void 0 ? this.roomStart(options.startRoom) : this.map.heroStart;
		members.forEach((loadouts, i) => {
			const spot = i === 0 ? start : this.freeSpotNear(start.x + Math.cos(i * 1.9) * 1.1, start.y + Math.sin(i * 1.9) * 1.1, start);
			this.heroes.push(this.newHero(i, loadouts[0], loadouts, spot));
		});
		for (const h of this.heroes) h.z = this.floorAt(h.x, h.y);
		this.groupHpScale = 1 + .8 * (this.heroes.length - 1);
		this.localHero = this.active = Math.max(0, Math.min(this.heroes.length - 1, options.localHero ?? 0));
		const sleeping = new Set(castle.validation?.sleepingPlacementIds ?? []);
		const newMonster = (id, placementId, type, x, y, elite, room) => {
			const def = this.defs[type];
			const big = !!def.boss || elite;
			const diff = DIFFICULTY[this.difficulty];
			const affixHp = this.affixes.has("fortified") && !big ? 1.2 : this.affixes.has("tyrannical") && big ? 1.3 : 1;
			const affixDmg = this.affixes.has("fortified") && !big ? 1.2 : this.affixes.has("tyrannical") && big ? 1.15 : 1;
			const maxHp = def.maxHp * (elite ? ELITE.hpFactor : 1) * this.dangerScale * this.groupHpScale * diff.hp * affixHp * this.mercy.hp;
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
				resetting: false,
				stunTicks: 0,
				dots: [],
				dmgMult: affixDmg,
				bolster: 0,
				threat: [],
				targetHero: 0
			};
		};
		this.monsters = this.map.monsters.map((m, i) => ({
			...newMonster(i, m.placementId, m.type, m.pos.x, m.pos.y, m.elite, m.room),
			...m.skin ? { skin: m.skin } : {},
			...m.aggro !== void 0 ? { aggro: m.aggro } : {},
			...m.group ? { group: m.group } : {}
		}));
		for (const boss of [...this.monsters]) {
			const b = this.defs[boss.type].behaviour;
			if (b.kind !== "boss") continue;
			for (const p of b.patterns) {
				if (p.kind !== "summon") continue;
				for (let k = 0; k < p.reserve; k++) {
					const m = newMonster(this.monsters.length, `${boss.placementId}-minion-${k}`, p.monster, boss.x, boss.y, false, boss.homeRoom);
					m.mode = "dead";
					m.hp = 0;
					m.reserve = true;
					if (boss.skin) {
						const own = MOB_IDS.find((k) => mobDef(k).type === p.monster && mobDef(k).faction === mobDef(boss.skin).faction);
						if (own) m.skin = own;
					}
					this.monsters.push(m);
				}
			}
		}
		const mrng = createRng(hashString(`merchant:${options.seed}`));
		const L = castle.layout;
		const rooms = L ? L.areas.map((_, i) => ({ i })).filter(({ i }) => i !== this.map.bossRoom && i !== this.roomAt(L.start.x + .5, L.start.y + .5) && !L.areas[i].rise) : castle.rooms.map((r, i) => ({
			r,
			i
		})).filter((x) => x.r.template !== "entrance" && !isBossRoom(x.r.template));
		if (rooms.length > 0 && mrng.next() < .12) {
			const pick = rooms[Math.floor(mrng.next() * rooms.length)];
			const at = this.roomStart(pick.i);
			this.merchant = {
				x: at.x,
				y: at.y,
				met: false
			};
		}
		for (const p of this.map.portals) this.portalAt.set(p.tile, p);
		for (const d of this.map.secretDoors) this.secrets.push({
			tiles: d.tiles.map((p) => p.y * width + p.x),
			open: false,
			push: 0
		});
		this.traps = this.map.traps.map((t, i) => initTrap(this, t, i));
		for (const t of this.traps) if (TRAPS[t.type].blocks) this.setBlocker(t, true);
		this.flows = this.heroes.map(() => new Int32Array(width * height).fill(-1));
		this.flowTicks = this.heroes.map(() => -5);
	}
	get elapsedMs() {
		return Math.round(this.tick * 1e3 / 20);
	}
	get timeLimitMs() {
		return Math.round(this.timeLimitTicks * 1e3 / 20);
	}
	/**
	* Advances the raid by one tick: one input per hero (or a single input for a
	* lone hero). Returns what happened, for effects and sound; events about a
	* hero carry its index in `hero`.
	*/
	step(input) {
		const events = [];
		if (this.status !== "running") return events;
		const inputs = Array.isArray(input) ? input : [input];
		this.tick++;
		for (let i = 0; i < this.heroes.length; i++) this.withHero(i, () => stepHero(this, inputs[i] ?? NO_INPUT, events), events);
		this.takeStairs(events);
		this.pushSecrets(events);
		stepAllies(this, events);
		stepDots(this, events);
		this.refreshFlow();
		stepMonsters(this, events);
		this.separateBodies();
		stepTraps(this, events);
		stepProjectiles(this, events);
		stepStrikes(this, events);
		if (this.affixes.has("volcanic")) this.volcanic(events);
		const mer = this.merchant;
		if (mer && !mer.met && this.heroes.some((h) => !h.dead && (mer.x - h.x) ** 2 + (mer.y - h.y) ** 2 < (this.wow ? 9 : 1.6 * 1.6))) {
			mer.met = true;
			events.push({ type: "merchantMet" });
		}
		for (const e of events) if (e.type === "chestOpened") {
			this.chestsOpened++;
			this.withHero(e.hero ?? 0, () => gainHand(this));
		}
		if (!this.peaceful) this.checkEnd(events);
		this.active = this.localHero;
		return events;
	}
	newHero(id, lo, loadouts, start) {
		return {
			id,
			classId: lo.classId,
			x: start.x,
			y: start.y,
			fx: 0,
			fy: -1,
			headX: 0,
			headY: -1,
			hp: lo.stats.maxHp,
			maxHp: lo.stats.maxHp,
			swingTicks: 0,
			target: null,
			autoAttack: false,
			swingTimer: 0,
			offTimer: 0,
			gcd: 0,
			cooldowns: lo.bar.map(() => 0),
			cast: null,
			queued: -1,
			queuedTicks: 0,
			res: newResources({ loadout: lo }),
			form: "caster",
			absorb: 0,
			absorbTicks: 0,
			hots: [],
			charge: null,
			whirlTicks: 0,
			loadouts,
			spec: 0,
			buffs: [],
			swapTicks: 0,
			lastHurtTick: -1e3,
			lastCombatTick: -1e3,
			dashCooldown: 0,
			stamina: STAMINA.byClass[lo.classId] ?? STAMINA.max,
			maxStamina: STAMINA.byClass[lo.classId] ?? STAMINA.max,
			staminaRest: 0,
			sprinting: false,
			winded: false,
			sprintLock: 0,
			z: 0,
			vz: 0,
			grounded: true,
			jumpTicks: 0,
			coyote: 0,
			chase: 0,
			picked: 0,
			safeX: start.x,
			safeY: start.y,
			wedged: 0,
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
			rootTicks: 0,
			portalLock: 0,
			run: newRun(start.x, start.y)
		};
	}
	/** A walkable spot near (x, y), or the fallback. */
	freeSpotNear(x, y, fallback) {
		const i = Math.floor(y) * this.map.width + Math.floor(x);
		return this.grid.walk[i] === 1 ? {
			x: Math.floor(x) + .5,
			y: Math.floor(y) + .5
		} : fallback;
	}
	/** Runs code as one hero (sim.hero = that hero); events it makes are marked with the hero. */
	withHero(i, fn, events) {
		const prev = this.active;
		this.active = i;
		const mark = events ? events.length : 0;
		try {
			return fn();
		} finally {
			if (events) for (let k = mark; k < events.length; k++) events[k].hero ??= i;
			this.active = prev;
		}
	}
	/** Vulkansk: in a fight, lava bursts up under each hero now and then (telegraphed). */
	volcanic(events) {
		if (this.tick % ticks(7) !== 0) return;
		for (const h of this.heroes) {
			if (h.dead) continue;
			if (!this.monsters.some((m) => m.aware && m.mode !== "dead" && m.mode !== "dormant" && (m.x - h.x) ** 2 + (m.y - h.y) ** 2 < 81)) continue;
			const total = ticks(1.5);
			this.strikes.push({
				owner: h.id,
				hostile: true,
				x: h.x,
				y: h.y,
				radius: 1.2,
				damage: 10,
				ticks: total,
				total
			});
			events.push({
				type: "strikeIncoming",
				x: h.x,
				y: h.y,
				radius: 1.2,
				delay: 1.5
			});
		}
	}
	/** Who a heal lands on: alone, yourself; in a group, the hurt hero (by share of health) close enough to reach. */
	healTarget(range = 14) {
		const me = this.hero;
		if (this.heroes.length === 1) return me;
		let best = me;
		let bestFrac = me.dead ? 2 : me.hp / me.maxHp;
		for (const h of this.heroes) {
			if (h.dead || (h.x - me.x) ** 2 + (h.y - me.y) ** 2 > range * range) continue;
			const f = h.hp / h.maxHp;
			if (f < bestFrac - .05) {
				best = h;
				bestFrac = f;
			}
		}
		return best;
	}
	/** Is any living hero inside this room? */
	heroInRoom(room) {
		return this.heroes.some((h) => !h.dead && h.room === room);
	}
	/** Runs code once for each living hero, as that hero. */
	forEachLivingHero(fn, events) {
		for (let i = 0; i < this.heroes.length; i++) {
			const h = this.heroes[i];
			if (!h.dead) this.withHero(i, () => fn(h, i), events);
		}
	}
	/** Threat a hero makes: shield bearers hold aggro, as WoW tanks do; plate a little. */
	threatMod(i) {
		const h = this.heroes[i];
		const lo = h.loadouts[h.spec];
		if (lo.shield) return 2;
		return lo.classId === "deathknight" || lo.classId === "warrior" || lo.classId === "paladin" ? 1.3 : 1;
	}
	addThreat(m, i, amount) {
		if (this.heroes.length < 2) return;
		while (m.threat.length <= i) m.threat.push(0);
		m.threat[i] = m.threat[i] + amount * this.threatMod(i);
	}
	/** Healing makes threat on every monster fighting the group, shared out (half the healing). */
	healThreat(i, amount) {
		if (this.heroes.length < 2 || amount <= 0) return;
		const fighting = this.monsters.filter((m) => m.aware && m.mode !== "dead" && m.threat.some((t) => t > 0));
		for (const m of fighting) this.addThreat(m, i, amount * .5 / fighting.length);
	}
	/**
	* Which hero a monster goes for: the nearest until it's in the fight, then the
	* top of its threat table. Like WoW, it only switches when someone passes the
	* current target by 10 %.
	*/
	targetFor(m) {
		if (this.heroes.length === 1) return 0;
		const alive = this.heroes.filter((h) => !h.dead);
		if (alive.length === 0) return m.targetHero;
		const threatOf = (i) => m.threat[i] ?? 0;
		if (!m.aware || !m.threat.some((t) => t > 0)) {
			let best = alive[0];
			for (const h of alive) if ((h.x - m.x) ** 2 + (h.y - m.y) ** 2 < (best.x - m.x) ** 2 + (best.y - m.y) ** 2) best = h;
			m.targetHero = best.id;
			return best.id;
		}
		let top = alive[0];
		for (const h of alive) if (threatOf(h.id) > threatOf(top.id)) top = h;
		const cur = this.heroes[m.targetHero];
		if (!cur || cur.dead || threatOf(top.id) > threatOf(cur.id) * 1.1) m.targetHero = top.id;
		return m.targetHero;
	}
	outcome() {
		const won = this.status === "won";
		return {
			endReason: this.endReason,
			monsterLevel: this.monsterLevel,
			...computeStars(won, this.elapsedMs, this.targetTimeMs, this.deaths),
			timeMs: this.elapsedMs,
			deaths: this.deaths,
			roomGold: this.roomGold,
			targetTimeMs: this.targetTimeMs,
			timeLimitMs: this.timeLimitMs,
			classId: this.heroes[0].classId,
			partySize: this.heroes.length,
			difficulty: this.difficulty,
			killedBp: this.monsters.reduce((sum, m) => sum + (m.mode === "dead" && !m.reserve ? this.defs[m.type].buildPoints * (m.elite ? ELITE.buildPointFactor : 1) : 0), 0),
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
		const parts = [
			this.tick,
			this.status,
			this.deaths,
			this.roomGold,
			this.rng.state()
		];
		for (const h of this.heroes) {
			const r = h.res;
			parts.push(h.x, h.y, h.fx, h.fy, h.hp, h.swingTimer, h.gcd, h.cooldowns.join(","), h.cast?.ticks ?? -1, h.target?.kind ?? "", h.target?.id ?? -1, h.autoAttack, h.form, h.absorb, h.spec, h.swapTicks, h.dashCooldown, h.dashTicks, h.stamina, h.sprinting, h.invulnerableTicks, h.dead, h.potions, h.slowTicks, h.rootTicks);
			parts.push(h.run.level, h.run.xp, h.run.waiting, h.run.hand?.join(",") ?? "", Object.entries(h.run.cards).join(";"));
			parts.push(r.rage, r.energy, r.mana, r.focus, r.runic, r.runes.join(","), r.combo, r.shards);
		}
		for (const a of this.allies) parts.push(a.id, a.x, a.y, a.ticksLeft);
		for (const m of this.monsters) parts.push(m.x, m.y, m.hp, m.mode, m.aware, m.modeTicks, m.attackCooldown, m.fx, m.fy, m.pattern, m.chargeTicks, m.enraged, m.cooldowns.join(","), m.stunTicks, m.dots.length, m.targetHero);
		for (const t of this.traps) parts.push(t.hp, t.mode, t.timer, t.wheelPos);
		if (this.grid.world) {
			let n = 0;
			for (const v of this.grid.world.gone) n += v;
			parts.push(n, this.heroes.map((h) => h.z).join());
		}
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
		return Math.round(this.patternDamage(m, this.defs[m.type].damage * (m.elite ? ELITE.damageFactor : 1)));
	}
	/** A monster's hit with its own multipliers (affixes, bolstering, raging). */
	patternDamage(m, base) {
		const raging = this.affixes.has("raging") && !m.boss && m.hp < m.maxHp * .3 ? 1.5 : 1;
		return base * m.dmgMult * raging;
	}
	/**
	* Moves a monster. Elites and bosses are leashed: they never step outside
	* the room they were placed in, so the fight happens where the owner put them.
	*/
	moveMonster(m, dx, dy) {
		const r = this.defs[m.type].radius;
		if ((!m.elite || this.wow) && !m.boss) {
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
	/** Heroes standing on a stair mouth come out on the other floor. */
	takeStairs(events) {
		if (this.portalAt.size === 0) return;
		const w = this.map.width;
		for (const h of this.heroes) {
			if (h.dead || h.dashTicks !== 0 || this.tick < h.portalLock) continue;
			const p = this.portalAt.get(Math.floor(h.y) * w + Math.floor(h.x));
			if (!p) continue;
			this.withHero(h.id, () => {
				this.moveHeroTo(h, p.to.x, p.to.y);
				events.push({
					type: "stairs",
					floor: p.toFloor,
					down: p.toFloor < p.from
				});
			}, events);
		}
	}
	/**
	* Moves a hero to another floor (stairs, trap doors): its pets come along,
	* a cast is lost, and stairs wait a moment before working again.
	*/
	moveHeroTo(h, x, y) {
		const dx = x - h.x;
		const dy = y - h.y;
		h.x = x;
		h.y = y;
		h.z = this.floorAt(x, y);
		h.vz = 0;
		h.cast = null;
		h.charge = null;
		h.portalLock = this.tick + ticks(.6);
		for (const a of this.allies) {
			if (a.owner !== h.id) continue;
			a.x += dx;
			a.y += dy;
			if (circleHitsWall(this.grid, a.x, a.y, .2)) {
				a.x = x;
				a.y = y;
			}
		}
	}
	/** A hero leaning on a cracked wall for half a second finds the secret door behind it. */
	pushSecrets(events) {
		const w = this.map.width;
		this.secrets.forEach((d, index) => {
			if (d.open) return;
			d.push = this.heroes.some((h) => !h.dead && d.tiles.some((i) => (h.x - i % w - .5) ** 2 + (h.y - Math.floor(i / w) - .5) ** 2 < 1.5625)) ? d.push + 1 : 0;
			if (d.push < ticks(.5)) return;
			d.open = true;
			for (const i of d.tiles) {
				this.baseWalk[i] = 1;
				this.grid.walk[i] = 1;
				this.grid.sight[i] = 1;
			}
			events.push({
				type: "secretOpened",
				index
			});
		});
	}
	damageHero(amount, source, events) {
		const h = this.hero;
		if (h.dead || h.invulnerableTicks > 0 || amount <= 0) return false;
		amount = Math.round(amount * this.mercy.damage * this.dangerScale * (1 + .1 * (this.heroes.length - 1)) * DIFFICULTY[this.difficulty].damage);
		const armor = this.heroArmor();
		if (armor > 0) amount = Math.max(1, Math.round(amount * (1 - armor)));
		h.lastHurtTick = this.tick;
		onHeroHurt(this, amount, events);
		if (source === "monster") thorns(this, events);
		amount = Math.round(absorbDamage(this, amount, events));
		if (amount <= 0) {
			h.invulnerableTicks = ticks(this.distances.hurtGrace);
			return true;
		}
		if (h.swapTicks > 0) {
			h.swapTicks = 0;
			events.push({ type: "swapInterrupted" });
		}
		h.hp = Math.max(0, h.hp - amount);
		h.invulnerableTicks = ticks(this.distances.hurtGrace);
		events.push({
			type: "heroHit",
			amount,
			source
		});
		this.pushBackCast(events);
		if (h.hp === 0 && h.run.sum.relics.foniks && !h.run.risen) {
			h.run.risen = true;
			h.hp = Math.round(h.maxHp / 2);
			h.invulnerableTicks = ticks(2);
			events.push({ type: "risen" });
		}
		if (h.hp === 0) {
			h.dead = true;
			h.respawnTicks = ticks(RULES.respawnDelaySeconds);
			h.dashTicks = 0;
			h.whirlTicks = 0;
			h.charge = null;
			h.cast = null;
			h.queued = -1;
			h.rootTicks = 0;
			h.buffs = [];
			h.hots = [];
			h.absorb = 0;
			h.autoAttack = false;
			h.target = null;
			this.deaths++;
			for (const m of this.monsters) if (m.threat.length > h.id) m.threat[h.id] = 0;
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
		if (m.boss && !this.bossPulled && this.wow && this.hero.room === this.map.bossRoom) this.pullBoss(events);
		if (m.boss && !this.bossPulled && this.map.bossRoom >= 0) {
			if (this.tick - this.notReadyTick >= ticks(1)) {
				this.notReadyTick = this.tick;
				events.push({ type: "bossNotReady" });
			}
			return 0;
		}
		if (m.mode === "dead" || amount <= 0) return 0;
		const def = this.defs[m.type];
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
			if (this.affixes.has("bolstering") && !m.boss) for (const o of this.monsters) {
				if (o === m || o.mode === "dead" || o.boss || !o.aware || (o.x - m.x) ** 2 + (o.y - m.y) ** 2 > 36) continue;
				o.maxHp *= 1.15;
				o.hp = Math.min(o.maxHp, o.hp * 1.15);
				o.dmgMult *= 1.1;
				o.bolster++;
				events.push({
					type: "monsterHealed",
					id: o.id,
					amount: 0
				});
			}
			if (m.boss && !this.sealed) events.push({ type: "vaultOpened" });
			gainRunXp(this, m, events);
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
	/** Sum of a stat over active buffs (and the druid form). */
	buffSum(key) {
		let s = (this.loadout.formMods?.[this.hero.form]?.[key] ?? 0) + (this.hero.run.mods[key] ?? 0);
		for (const b of this.hero.buffs) s += b.mods[key] ?? 0;
		return s;
	}
	/** The auto-attack in the current form. */
	get auto() {
		return this.loadout.formAuto?.[this.hero.form] ?? this.loadout.auto;
	}
	/** Damage multiplier for weapon blows or spells. */
	powerMult(spell) {
		const st = this.loadout.stats;
		return spell ? st.spellPower + this.buffSum("spellPower") + this.buffSum("damage") * .5 : st.damageMult + this.buffSum("damage");
	}
	heroArmor() {
		return Math.min(.75, this.loadout.stats.armor + this.buffSum("armor"));
	}
	/** Height of the bare ground. */
	floorAt(x, y) {
		const w = this.grid.world;
		return w ? w.relief.height_(x, y) : 0;
	}
	/** Too far up or down for a blow to reach. */
	outOfReach(m, h = this.hero) {
		return !!this.grid.world && Math.abs(h.z - this.floorAt(m.x, m.y)) > 2.3;
	}
	/** Standing in water, ice or lava. */
	wading(h = this.hero) {
		const r = this.grid.world?.relief;
		if (!r?.poolKind || !h.grounded) return null;
		const i = r.pool[Math.floor(h.y) * r.width + Math.floor(h.x)] ?? -1;
		return i >= 0 && h.z < (this.castle.layout.areas[i].floor ?? 0) - .2 ? r.poolKind : null;
	}
	/** Everything that slows the hero's own steps just now (sprinting not counted). */
	heroPace(h = this.hero) {
		let k = h.slowTicks > 0 ? .5 : 1;
		if (h.cast && this.wow) k *= this.loadout.bar[h.cast.slot]?.mobile ? 1 : .5;
		if (this.wading(h)) k *= .6;
		return k;
	}
	/** Breaks every barrel, crate and jar within r of a spot, near the hero's own height. */
	smash(x, y, r, z, events) {
		const w = this.grid.world;
		if (!w) return false;
		let any = false;
		for (const b of w.relief.brittle) {
			if (w.gone[b.id] === 1) continue;
			const dx = b.x - x, dy = b.y - y, q = r + b.r;
			if (dx * dx + dy * dy > q * q || Math.abs(b.z - z) > 2) continue;
			w.gone[b.id] = 1;
			any = true;
			const s = dice(this.seed | 0, b.id, 19), h = this.hero;
			const gold = Math.round((b.prize ? 25 + Math.floor(s * 20) : s < .26 ? 1 + Math.floor(s * 15) : 0) * (1 + .6 * (h.run.sum.relics.goldgaas ?? 0)));
			const potion = (b.prize || s > .9 && s < .98) && h.potions < 6;
			if (potion) h.potions++;
			this.roomGold += gold;
			if (b.prize && !this.peaceful) gainHand(this);
			events.push({
				type: "smashed",
				id: b.id,
				x: b.x,
				y: b.y,
				z: b.z,
				part: b.part,
				gold,
				potion,
				prize: b.prize
			});
		}
		return any;
	}
	heroSpeed() {
		return this.loadout.stats.speed * (1 + this.buffSum("speed"));
	}
	/** What a roll costs: light feet pay less. */
	rollCost() {
		return STAMINA.roll * this.loadout.stats.dashCooldown / DASH.cooldown;
	}
	heroAttackSpeed() {
		return this.loadout.stats.attackSpeedMult + this.buffSum("attackSpeed");
	}
	/**
	* WoW pushback: a hit while casting adds half a second (three times at
	* most); a hit while channelling cuts a fifth off the channel, and its
	* ticks with it.
	*/
	pushBackCast(events) {
		const c = this.hero.cast;
		if (!c) return;
		const s = this.loadout.bar[c.slot];
		if (!s) return;
		const most = this.wow ? 2 : 3;
		if (s.channel && s.channel > 0) {
			if (this.wow && (c.pushes ?? 0) >= most) return;
			c.pushes = (c.pushes ?? 0) + 1;
			c.ticks = Math.max(1, c.ticks - Math.ceil(c.total * (this.wow ? .1 : .2)));
			c.pulsesLeft = Math.min(c.pulsesLeft, Math.ceil(c.ticks / c.total * s.channel));
		} else {
			if ((c.pushes ?? 0) >= most) return;
			c.pushes = (c.pushes ?? 0) + 1;
			c.ticks = Math.min(c.total, c.ticks + ticks(this.wow ? .25 : .5));
		}
		events.push({ type: "castPushed" });
	}
	/** A monster's normal swing at the hero, through the attack table. True if it landed. */
	monsterSwing(m, events, factor = 1) {
		if (this.outOfReach(m)) return false;
		const h = this.hero;
		const outcome = rollAttack(this.rng, {
			attackerLevel: this.monsterLevel,
			defenderLevel: this.loadout.level,
			spell: false,
			auto: false,
			behind: isBehind(h.x, h.y, h.fx, h.fy, m.x, m.y),
			defense: heroDefense(this.loadout.classId, !!this.loadout.shield),
			crit: m.boss ? .08 : .05
		});
		if (outcome === "miss" || outcome === "dodge" || outcome === "parry") {
			events.push({
				type: "avoided",
				who: "hero",
				id: m.id,
				kind: outcome
			});
			return false;
		}
		let dmg = this.monsterDamage(m) * factor;
		if (outcome === "block") {
			dmg *= 1 - BLOCK_REDUCTION;
			events.push({
				type: "blocked",
				who: "hero",
				id: m.id
			});
		}
		if (outcome === "crit") dmg *= 1.5;
		return this.damageHero(dmg, "monster", events);
	}
	/** Damage for a hero blow: power, buffs and maybe a critical hit. */
	heroPower(base, spell) {
		const st = this.loadout.stats;
		let amount = base * this.powerMult(spell);
		let crit = false;
		const chance = st.crit + this.buffSum("crit");
		if (chance > 0 && this.rng.next() < chance) {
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
		if (dealt > 0) this.addThreat(m, this.active, dealt);
		if (crit && dealt > 0) events.push({
			type: "crit",
			id: m.id
		});
		const ls = this.loadout.stats.lifesteal + (this.hero.run.mods.lifesteal ?? 0);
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
		if (m.boss && !this.bossPulled && this.map.bossRoom >= 0) return;
		m.aware = true;
		m.asleep = false;
		if (m.mode === "idle") m.mode = "chase";
		events.push({
			type: "monsterAggro",
			id: m.id
		});
		const call = this.defs[m.type].callRange;
		for (const other of this.monsters) {
			if (other.aware || other.asleep || other.mode === "dead" || other.mode === "dormant") continue;
			if (m.group !== void 0 || other.group !== void 0) {
				if (m.group === other.group) this.alert(other, events);
				continue;
			}
			if (m.aggro !== void 0) continue;
			const dx = other.x - m.x;
			const dy = other.y - m.y;
			if (dx * dx + dy * dy <= call * call && hasLineOfSight(this.grid, m.x, m.y, other.x, other.y)) this.alert(other, events);
		}
	}
	heal(m, amount, events) {
		if (m.mode === "dead" || m.hp >= m.maxHp) return;
		amount *= this.dangerScale;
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
		this.flowTicks = this.flowTicks.map(() => -5);
	}
	/** Hurts everything in a circle: hero, monsters, barricades; sets off barrels. */
	explode(x, y, radius, damage, events) {
		events.push({
			type: "explosion",
			x,
			y,
			radius
		});
		const reach = (r) => (radius + r) * (radius + r);
		for (const h of this.heroes) {
			if (h.dead || (h.x - x) ** 2 + (h.y - y) ** 2 > reach(.35)) continue;
			this.withHero(h.id, () => {
				if (this.damageHero(damage, "blast", events)) this.knockHero(x, y, .8);
			}, events);
		}
		for (const m of this.monsters) {
			if (m.mode === "dead") continue;
			if ((m.x - x) ** 2 + (m.y - y) ** 2 <= reach(this.defs[m.type].radius)) this.damageMonster(m, damage * this.dangerScale, x, y, events, true);
		}
		for (const t of this.traps) {
			if (t.mode === "gone") continue;
			if ((t.tx + .5 - x) ** 2 + (t.ty + .5 - y) ** 2 <= reach(.45)) this.damageTrap(t, damage * this.dangerScale, events);
		}
	}
	spawnProjectile(p) {
		const proj = {
			...p,
			owner: this.active,
			slowTicks: p.slowTicks ?? 0,
			id: this.nextProjectileId++
		};
		this.projectiles.push(proj);
		return proj;
	}
	refreshFlow() {
		for (let i = 0; i < this.heroes.length; i++) {
			const h = this.heroes[i];
			if (h.dead || this.tick - this.flowTicks[i] < FLOW_REFRESH_TICKS) continue;
			this.flowTicks[i] = this.tick;
			this.flows[i] = floodDistances(this.grid.walk, this.map.width, this.map.height, Math.floor(h.x), Math.floor(h.y));
		}
	}
	/** The neighbouring tile one step closer to the hero, or null. */
	nextFlowTile(x, y, away = false) {
		const w = this.map.width;
		const cx = Math.floor(x);
		const cy = Math.floor(y);
		const here = this.flow[cy * w + cx] ?? -1;
		if (here < 0) {
			let near = 99, out = null;
			for (let j = -2; j <= 2; j++) for (let i = -2; i <= 2; i++) {
				const d = this.flow[(cy + j) * w + cx + i] ?? -1, q = (cx + i + .5 - x) ** 2 + (cy + j + .5 - y) ** 2;
				if (d >= 0 && q < near && hasLineOfSight(this.grid, x, y, cx + i + .5, cy + j + .5)) {
					near = q;
					out = {
						x: cx + i,
						y: cy + j
					};
				}
			}
			if (!this.grid.world) return null;
			return out;
		}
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
		for (let i = 0; i < this.heroes.length; i++) {
			const a = this.heroes[i];
			if (a.dead) continue;
			for (let j = i + 1; j < this.heroes.length; j++) {
				const b = this.heroes[j];
				if (b.dead) continue;
				const dx = b.x - a.x;
				const dy = b.y - a.y;
				const d2 = dx * dx + dy * dy;
				const min = HERO_RADIUS * 2 + .1;
				if (d2 >= min * min || Math.abs(a.z - b.z) > 1.6) continue;
				const d = Math.sqrt(d2);
				const nx = d > 1e-6 ? dx / d : Math.cos(j * 2.4);
				const ny = d > 1e-6 ? dy / d : Math.sin(j * 2.4);
				const push = Math.min(.08, (min - d) / 2);
				moveBody(this.grid, a, -nx * push, -ny * push, HERO_RADIUS);
				moveBody(this.grid, b, nx * push, ny * push, HERO_RADIUS);
			}
		}
		const alive = this.monsters.filter((m) => m.mode !== "dead");
		for (let i = 0; i < alive.length; i++) {
			const a = alive[i];
			const ra = this.defs[a.type].radius;
			for (let j = i + 1; j < alive.length; j++) {
				const b = alive[j];
				const rb = this.defs[b.type].radius;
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
			for (const h of this.heroes) {
				if (h.dead || this.grid.world && Math.abs(h.z - this.floorAt(a.x, a.y)) > .9) continue;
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
		const boss = this.boss;
		if (boss && !this.bossPulled && this.map.bossRoom >= 0) {
			const deep = this.heroes.find((h) => !h.dead && h.room === this.map.bossRoom && this.depthInBossRoom(h) >= this.map.bossAggroDepth);
			if (deep) this.withHero(deep.id, () => this.pullBoss(events));
		}
		if (this.bossPulled && boss && this.heroes.every((h) => h.dead || h.room !== this.map.bossRoom)) {
			if (this.wow && this.retries > 0 && (this.difficulty === "normal" || this.difficulty === "elite")) {
				this.retries--;
				this.resetBoss(boss, events);
				return;
			}
			this.finish("lost", "wipe", events);
			events.push({ type: "bossWipe" });
			return;
		}
		if (this.bossPulled && !boss && this.gateShut) this.openGate(events);
		for (const h of this.heroes) {
			if (h.dead || this.overtime) continue;
			const dx = h.x - this.map.vault.x;
			const dy = h.y - this.map.vault.y;
			const near = this.grid.world ? 2.4 : RULES.treasureReach;
			if (dx * dx + dy * dy <= near * near) {
				if (!boss) {
					this.finish("won", "treasure", events);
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
				if (this.map.bossRoom < 0) this.withHero(h.id, () => this.alert(boss, events));
			}
		}
		if (this.overtime && !boss) {
			this.finish("bossOnly", "bossOnly", events);
			events.push({ type: "bossOnly" });
			return;
		}
		if (this.tick >= this.timeLimitTicks && !this.overtime) {
			if (boss) {
				this.overtime = true;
				events.push({
					type: "overtime",
					seconds: Math.round(this.overtimeTicks / 20)
				});
			} else if (this.monsters.some((m) => m.boss)) {
				this.finish("bossOnly", "bossOnly", events);
				events.push({ type: "bossOnly" });
				return;
			} else {
				this.finish("lost", "timeout", events);
				events.push({ type: "lost" });
				return;
			}
		}
		if (this.tick >= this.timeLimitTicks + this.overtimeTicks) {
			this.finish("lost", "timeout", events);
			events.push({ type: "lost" });
		}
	}
	finish(status, reason, events) {
		this.status = status;
		this.endReason = reason;
	}
	/** How far (tiles) the hero is from the boss room's doorway. */
	depthInBossRoom(h = this.hero) {
		let best = 1e400;
		for (const t of this.map.bossGate) best = Math.min(best, Math.sqrt((t.x + .5 - h.x) ** 2 + (t.y + .5 - h.y) ** 2));
		return best === 1e400 ? 0 : best;
	}
	/** Is the boss room's gate shut right now? */
	gateShut = false;
	/** How many times the boss may beat you before the raid is lost. */
	retries = 2;
	/** The fight starts over: gate up, boss rested, everyone back outside it. */
	resetBoss(boss, events) {
		this.openGate(events);
		this.bossPulled = false;
		Object.assign(boss, {
			hp: boss.maxHp,
			x: boss.spawnX,
			y: boss.spawnY,
			mode: "idle",
			aware: false,
			enraged: false,
			pattern: -1,
			chargeTicks: 0,
			modeTicks: 0,
			stunTicks: 0,
			dots: []
		});
		for (const m of this.monsters) if (m.reserve === false && m.placementId.startsWith(`${boss.placementId}-minion-`) && m.mode !== "dead") {
			m.mode = "dead";
			m.hp = 0;
			m.reserve = true;
		}
		const { width } = this.map, g = this.map.bossGate[Math.floor(this.map.bossGate.length / 2)];
		if (g) {
			let at = g.y * width + g.x;
			const seen = /* @__PURE__ */ new Set([at]);
			let edge = [at];
			for (let k = 0; k < 6; k++) {
				const next = [];
				for (const i of edge) for (const j of [
					i - 1,
					i + 1,
					i - width,
					i + width
				]) if (!seen.has(j) && this.grid.walk[j] === 1 && this.map.roomOf[j] !== this.map.bossRoom) {
					seen.add(j);
					next.push(j);
				}
				if (next.length === 0) break;
				edge = next;
				at = next[Math.floor(next.length / 2)];
			}
			for (const h of this.heroes) {
				h.checkpointX = at % width + .5;
				h.checkpointY = Math.floor(at / width) + .5;
			}
		}
		events.push({
			type: "bossRetry",
			left: this.retries
		});
	}
	pullBoss(events) {
		const boss = this.boss;
		if (!boss || this.bossPulled) return;
		this.bossPulled = true;
		this.gateShut = true;
		for (const t of this.map.bossGate) {
			const i = t.y * this.map.width + t.x;
			this.grid.walk[i] = 0;
			this.grid.sight[i] = 0;
		}
		this.flowTicks = this.flowTicks.map(() => -5);
		for (const m of this.monsters) {
			if (m.mode === "dead") continue;
			if (circleHitsWall(this.grid, m.x, m.y, this.defs[m.type].radius * .5)) this.nudgeIntoBossRoom(m);
		}
		for (const a of this.allies) if (circleHitsWall(this.grid, a.x, a.y, .2)) this.nudgeIntoBossRoom(a);
		for (const x of this.heroes) if (!x.dead && x !== this.hero && circleHitsWall(this.grid, x.x, x.y, .175)) this.nudgeIntoBossRoom(x);
		events.push({ type: "bossGateClosed" });
		this.alert(boss, events);
	}
	nudgeIntoBossRoom(body) {
		const h = this.hero;
		body.x = h.x;
		body.y = h.y;
	}
	openGate(events) {
		this.gateShut = false;
		for (const t of this.map.bossGate) {
			const i = t.y * this.map.width + t.x;
			this.grid.walk[i] = this.baseWalk[i];
			this.grid.sight[i] = 1;
		}
		this.flowTicks = this.flowTicks.map(() => -5);
		events.push({ type: "bossGateOpened" });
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
/** Stairs and secret rooms are laid out on their own, after the main path. */
var FLOOR_TEMPLATES = /* @__PURE__ */ new Set([
	"spiral_down",
	"spiral_up",
	"cellar_stairs",
	"secret_room"
]);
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
/** How much a castle level likes each size of boss room. */
var BOSS_ROOM_WEIGHT = {
	1: {
		liten: 3,
		middels: 1,
		stor: 0
	},
	2: {
		liten: 2,
		middels: 2,
		stor: .5
	},
	3: {
		liten: 1,
		middels: 2,
		stor: 1.5
	},
	4: {
		liten: .5,
		middels: 2,
		stor: 2.5
	},
	5: {
		liten: .3,
		middels: 1.5,
		stor: 3
	},
	6: {
		liten: .2,
		middels: 1.2,
		stor: 3
	},
	7: {
		liten: .1,
		middels: 1,
		stor: 3
	},
	8: {
		liten: .1,
		middels: .8,
		stor: 3
	},
	9: {
		liten: 0,
		middels: .6,
		stor: 3
	},
	10: {
		liten: 0,
		middels: .5,
		stor: 3
	}
};
function layout(rng, mainRooms, branches, personality, level = 3) {
	const taken = /* @__PURE__ */ new Set();
	const placed = [];
	const bossWeights = BOSS_ROOM_WEIGHT[level] ?? BOSS_ROOM_WEIGHT[3];
	const weightOf = (t) => {
		const boss = ROOM_TEMPLATES[t].boss;
		return boss ? bossWeights[boss.size] ?? 1 : personality.roomWeights[t] ?? 1;
	};
	const middle = (t) => t !== "entrance" && !isBossRoom(t) && !FLOOR_TEMPLATES.has(t);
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
		const pick = pickWeighted(rng, candidates(target, OPPOSITE[exit.side], taken, last ? (t) => isBossRoom(t) && weightOf(t) > 0 : middle).filter((o) => {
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
			if (!p.main || p.room.template === "entrance" || isBossRoom(p.room.template)) continue;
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
/** Free ports of a placed room on its own floor: (cell beyond, side). */
function freePorts(p, taken) {
	return p.shape.ports.filter((port) => port.door !== p.entry && inGrid(beyond(p.room.cell, port)) && !taken.has(cellKey(beyond(p.room.cell, port).x, beyond(p.room.cell, port).y)));
}
/** The far end of a stair: its doors as ports, rotated like the room. */
function stairPorts(template, rotation) {
	const t = ROOM_TEMPLATES[template];
	return (t.stairs?.doors ?? []).map((door) => {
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
}
/**
* Bigger AI castles hide a secret room off a side door, and go down into a
* cellar (or up into a tower) by a stair, with a few rooms there.
*/
function extendFloors(rng, placed, roomsLeft, level, weightOf) {
	const taken = /* @__PURE__ */ new Map([[0, new Set(placed.flatMap((p) => shapeCells(p.shape, p.room.cell).map((c) => cellKey(c.x, c.y))))]]);
	const takenOn = (f) => taken.get(f) ?? (taken.set(f, /* @__PURE__ */ new Set()), taken.get(f));
	const middle = (t) => t !== "entrance" && !isBossRoom(t) && !FLOOR_TEMPLATES.has(t);
	const spotsOn = (f) => placed.filter((p) => (p.room.floor ?? 0) === f && !p.secret && p.room.template !== "entrance" && !isBossRoom(p.room.template) && !ROOM_TEMPLATES[p.room.template].stairs).flatMap((p) => freePorts(p, takenOn(f)).map((port) => ({
		from: p,
		port
	})));
	const add = (p) => {
		placed.push(p);
		const f = p.room.floor ?? 0;
		for (const c of shapeCells(p.shape, p.room.cell)) takenOn(f).add(cellKey(c.x, c.y));
		const st = ROOM_TEMPLATES[p.room.template].stairs;
		if (st) for (const c of shapeCells(p.shape, p.room.cell)) takenOn(f + st.dir).add(cellKey(c.x, c.y));
		roomsLeft--;
	};
	const goTo = (dir) => {
		const stairsIds = dir < 0 ? ["spiral_down", "cellar_stairs"] : ["spiral_up"];
		const spots = spotsOn(0);
		for (let tries = 0; tries < 6 && spots.length > 0; tries++) {
			const spot = spots.splice(Math.floor(rng.next() * spots.length), 1)[0];
			const options = candidates(beyond(spot.from.room.cell, spot.port), OPPOSITE[spot.port.side], takenOn(0), (t) => stairsIds.includes(t)).filter((o) => fits(o.shape, o.anchor, takenOn(dir)));
			const pick = options[Math.floor(rng.next() * options.length)];
			if (!pick) continue;
			const stair = {
				room: {
					id: `r${placed.length}`,
					template: pick.shape.template,
					cell: pick.anchor,
					rotation: pick.shape.rotation,
					placements: []
				},
				shape: pick.shape,
				entry: pick.entry.door,
				main: false
			};
			add(stair);
			let from = {
				cell: pick.anchor,
				ports: stairPorts(pick.shape.template, pick.shape.rotation)
			};
			const want = Math.min(roomsLeft, 1 + Math.floor(rng.next() * 3));
			for (let k = 0; k < want; k++) {
				const exits = from.ports.filter((port) => inGrid(beyond(from.cell, port)) && !takenOn(dir).has(cellKey(beyond(from.cell, port).x, beyond(from.cell, port).y)));
				const exit = exits[Math.floor(rng.next() * exits.length)];
				if (!exit) break;
				const room = pickWeighted(rng, candidates(beyond(from.cell, exit), OPPOSITE[exit.side], takenOn(dir), middle), (o) => weightOf(o.shape.template) * (o.shape.w * o.shape.h === 1 ? 1.5 : .6));
				if (!room) break;
				const pl = {
					room: {
						id: `r${placed.length}`,
						template: room.shape.template,
						cell: room.anchor,
						rotation: room.shape.rotation,
						placements: [],
						floor: dir
					},
					shape: room.shape,
					entry: room.entry.door,
					main: false
				};
				add(pl);
				from = {
					cell: room.anchor,
					ports: room.shape.ports.filter((p) => p !== room.entry)
				};
			}
			return;
		}
	};
	if (level >= 3 && roomsLeft >= 1 && rng.next() < .75) {
		const spots = [
			...spotsOn(0),
			...spotsOn(-1),
			...spotsOn(1)
		];
		const spot = spots[Math.floor(rng.next() * spots.length)];
		if (spot) {
			const f = spot.from.room.floor ?? 0;
			const pick = candidates(beyond(spot.from.room.cell, spot.port), OPPOSITE[spot.port.side], takenOn(f), (t) => t === "secret_room")[0];
			if (pick) add({
				room: {
					id: `r${placed.length}`,
					template: "secret_room",
					cell: pick.anchor,
					rotation: pick.shape.rotation,
					placements: [],
					...f !== 0 ? { floor: f } : {}
				},
				shape: pick.shape,
				entry: pick.entry.door,
				main: false,
				secret: true
			});
		}
	}
	if (level >= 4 && roomsLeft >= 2 && rng.next() < .65) goTo(-1);
	if (level >= 6 && roomsLeft >= 2 && rng.next() < .45) goTo(1);
}
/** Trap doors in rooms that have a room below them: a shortcut into trouble. */
var TRAPDOOR = {
	name: "Fanghull",
	items: [{
		kind: "trap",
		type: "trapdoor",
		count: 1,
		where: "mid",
		optional: true
	}]
};
/** The reward behind the cracked wall. */
var SECRET_LOOT = {
	name: "Skjult skatt",
	items: [{
		kind: "trap",
		type: "bonus_chest",
		count: 1,
		where: "back",
		optional: true
	}]
};
/** Template-space centre of a door. */
function doorCentre(template, door) {
	const t = ROOM_TEMPLATES[template];
	const w = t.cellsW * 26;
	const h = t.cellsH * 26;
	const base = door.seg * 26 + 12;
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
	const w = t.cellsW * 26;
	const h = t.cellsH * 26;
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
	const at = ROOM_TEMPLATES[p.room.template].boss?.bossAt;
	if (at && !placementProblem(p.room, at, {
		kind: "monster",
		type: boss
	})) return {
		id,
		kind: "monster",
		type: boss,
		tile: { ...at }
	};
	const tiles = floorByDepth(p);
	const centreX = ROOM_TEMPLATES[p.room.template].cellsW * 26 / 2;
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
/** Rooms on the way to the treasure, and side branches, per castle level (1–10). */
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
		branches: 1
	},
	{
		main: 6,
		branches: 2
	},
	{
		main: 6,
		branches: 3
	},
	{
		main: 7,
		branches: 3
	},
	{
		main: 7,
		branches: 4
	},
	{
		main: 8,
		branches: 4
	},
	{
		main: 9,
		branches: 5
	}
];
/** AI castles go up to the same level as the castle heart. */
var AI_MAX_LEVEL = MAX_HEART_LEVEL;
/** Builds the castle without measuring it. Deterministic for a seed. */
function generateLayout(opts, attemptSeed = 0) {
	const level = Math.max(1, Math.min(AI_MAX_LEVEL, Math.round(opts.level)));
	const seedRng = createRng(hashString(`ai:${opts.seed}:${level}:${attemptSeed}`));
	const ids = Object.keys(PERSONALITIES);
	const personality = PERSONALITIES[opts.personality ?? ids[Math.floor(seedRng.next() * ids.length)]];
	const limits = heartLimits(level);
	const shape = LEVEL_SHAPE[level - 1];
	const mainRooms = Math.min(shape.main + 1, limits.maxRooms - 1);
	const reserve = level >= 6 ? 4 : level >= 4 ? 3 : level >= 3 ? 1 : 0;
	const branches = Math.max(0, Math.min(shape.branches, limits.maxRooms - 1 - mainRooms - reserve));
	for (let attempt = 0; attempt < 60; attempt++) {
		const rng = createRng(hashString(`ai-layout:${opts.seed}:${level}:${attemptSeed}:${attempt}`));
		const placed = layout(rng, mainRooms, branches, personality, level);
		if (!placed) continue;
		extendFloors(rng, placed, limits.maxRooms - placed.length, level, (t) => personality.roomWeights[t] ?? 1);
		let counter = 0;
		const nextId = () => `a${(counter++).toString(36)}`;
		const budget = Math.floor(limits.buildPoints * (.82 + rng.next() * .15));
		let spent = 0;
		const treasure = placed.find((p) => isBossRoom(p.room.template));
		const boss = personality.bosses[Math.floor(rng.next() * personality.bosses.length)];
		treasure.room.placements.push(placeBoss(treasure, boss, "boss"));
		if (level >= 2) {
			const eliteCount = 1 + Math.floor((level - 2) / 3);
			const spots = [...placed.filter((p) => !p.main && !p.secret && !ROOM_TEMPLATES[p.room.template].stairs), ...placed.filter((p) => p.main && p.room.template !== "entrance" && !isBossRoom(p.room.template)).reverse()];
			for (let k = 0; k < eliteCount && k < spots.length; k++) {
				const branch = spots[k];
				const elites = personality.elites.filter((e) => spent + encounterCost(e) <= budget * (.3 + .15 * (k + 1)));
				const e = elites[Math.floor(rng.next() * elites.length)];
				if (!e) break;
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
			for (let tries = 0; tries < 8 + level; tries++) {
				const affordable = (isBossRoom(p.room.template) ? personality.guards : personality.encounters).filter((e) => spent + encounterCost(e) <= budget);
				const fitting = affordable.filter((e) => encounterCost(e) <= share - roomSpent + 2);
				const e = (roomSpent === 0 && fitting.length === 0 ? affordable.reduce((a, b) => !a || encounterCost(b) < encounterCost(a) ? b : a, null) : null) ?? pickWeighted(rng, fitting, (x) => x.weight ?? 1);
				if (!e) break;
				const added = placeEncounter(rng, p, e, nextId);
				if (!added) continue;
				p.room.placements.push(...added);
				const cost = added.reduce((s, pl) => s + placementCost(pl), 0);
				roomSpent += cost;
				spent += cost;
				if (isBossRoom(p.room.template)) break;
			}
		});
		for (const p of placed) {
			const extra = p.secret ? SECRET_LOOT : (p.room.floor ?? 0) > -1 && !p.secret && p.room.template !== "entrance" && !isBossRoom(p.room.template) && !ROOM_TEMPLATES[p.room.template].stairs && placed.some((q) => (q.room.floor ?? 0) === (p.room.floor ?? 0) - 1 && q.room.cell.x === p.room.cell.x && q.room.cell.y === p.room.cell.y && !q.secret) ? TRAPDOOR : null;
			if (!extra || spent + encounterCost(extra) > limits.buildPoints) continue;
			const added = placeEncounter(rng, p, extra, nextId);
			if (!added) continue;
			p.room.placements.push(...added);
			spent += added.reduce((sum, pl) => sum + placementCost(pl), 0);
		}
		for (const p of [
			1,
			2,
			3
		].flatMap(() => placed.filter((x) => x.room.template !== "entrance"))) {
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
			schemaVersion: 3,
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
* Builds and measures an AI castle: the autopilot raids it as warrior and as
* hunter; the target is their average time × AI_TARGET_FACTOR.
* If the bot can't win, the castle is rebuilt with another attempt seed.
*/
function generateAiCastle(opts) {
	for (let attemptSeed = 0; attemptSeed < 12; attemptSeed++) {
		const ai = generateLayout(opts, attemptSeed);
		const runs = [];
		let ok = true;
		for (const classId of ["warrior", "hunter"]) {
			const sim = new RaidSim(ai.castle, {
				seed: hashString(`${opts.seed}:${classId}`),
				profile: "standard",
				classId,
				timeLimitSeconds: 600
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
	const m = /^ai:(\d{4}-\d{2}-\d{2}):(10|[1-9]):([0-3])$/.exec(key);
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
	trapdoor: {
		heart: 2,
		gold: 250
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
	7e3,
	12e3,
	2e4,
	32e3,
	5e4,
	75e3
];
function heartUpgradeCost(level) {
	return level >= MAX_HEART_LEVEL ? null : HEART_UPGRADE_COST[level - 1] ?? null;
}
/** Why the heart can't go up a level right now, or null. */
function heartUpgradeProblem(level, gold, heroLevel) {
	const cost = heartUpgradeCost(level);
	if (cost === null) return "Hjertet er allerede på toppnivå.";
	const hero = heartHeroRequirement(level) ?? 1;
	if (heroLevel < hero) return `Hjertenivå ${level + 1} krever heltenivå ${hero}.`;
	if (gold < cost) return `Du trenger ${cost} gull.`;
	return null;
}
/** The mine fills the vault slowly; collect it before it's full. */
var MINE = {
	perHour: [
		30,
		45,
		65,
		90,
		120,
		150,
		185,
		225,
		270,
		320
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
	760,
	1e3,
	1300,
	1650,
	2050,
	2500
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
	const lv = Math.max(1, Math.min(AI_VAULT.length, args.level));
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
			const why = heartUpgradeProblem(eco.heartLevel, eco.gold, levelForXp(eco.xp));
			if (why) throw new EconomyError(eco.gold < cost ? "not-enough" : "invalid", why);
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
	const dng = raid.aiKey ? parseDungeonKey(raid.aiKey) : null;
	if (raid.aiKey && dng) {
		const hist = await db.aiHistory(raid.attackerId, raid.aiKey, raid.id);
		const gold = dungeonGold(dng.dungeon, dng.difficulty, outcome.stars, outcome.roomGold, hist.bestStars === 0 && outcome.stars > 0);
		const crowns = Math.max(0, outcome.stars - hist.bestStars);
		if (gold || crowns) await db.applyEconomy(raid.attackerId, {
			goldDelta: gold,
			crownsDelta: crowns
		});
		return {
			gold,
			plunder: 0,
			crowns,
			practice: false
		};
	}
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
/** Checks a hero sent by a client and builds its loadouts; XP and dual spec are the server's. */
async function trustedLoadouts(db, playerId, sent, who) {
	const eco = await db.economy(playerId);
	const migrated = migrateHero(sent);
	const hero = {
		...migrated,
		xp: eco?.xp ?? 0,
		dualSpec: !!migrated.dualSpec && !!eco?.dualSpec
	};
	if (!hero.dualSpec) hero.activeSpec = 0;
	const problems = heroProblems(hero, levelForXp(hero.xp));
	if (problems.length > 0) throw new RaidError("invalid", `${who} ser ikke riktig ut: ${problems[0]}`);
	return raidLoadouts(hero);
}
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
		const eco = await db.economy(me.id);
		const myLevel = levelForXp(eco?.xp ?? 0);
		if (castleProblems(own.data, myLevel).length > 0) throw new RaidError("invalid", "Slottet har problemer som må rettes først.");
		castle = migrateCastle({
			...own.data,
			version: own.version,
			validation: null,
			heartLevel: eco?.heartLevel ?? 1
		});
		if (castleProblems(castle, myLevel).length > 0) throw new RaidError("invalid", "Slottet bruker mer enn hjertenivået tillater.");
		const locked = lockedInCastle(castle, eco?.unlocks ?? []);
		if (locked.length > 0) throw new RaidError("invalid", `Slottet bruker ting du ikke har låst opp: ${locked.join(", ")}.`);
		mode = "validate";
		ownerId = me.id;
		castle.monsterLevel = myLevel;
	} else if (req.ownerId) {
		if (req.ownerId === me.id) throw new RaidError("invalid", "Bruk validering for ditt eget slott.");
		if (!await db.mayRaid(me.id, req.ownerId)) throw new RaidError("forbidden", "Dere er ikke venner.");
		const target = await db.castle(req.ownerId);
		if (!target) throw new RaidError("not-found", "Slottet finnes ikke.");
		const ownerEco = await db.economy(req.ownerId);
		castle = migrateCastle({
			...target.data,
			version: target.version,
			validation: target.validation,
			heartLevel: ownerEco?.heartLevel ?? 1,
			monsterLevel: levelForXp(ownerEco?.xp ?? 0)
		});
		if (validationState(castle).kind === "needs-validation" || castleProblems(castle, castle.monsterLevel).length > 0 || lockedInCastle(castle, ownerEco?.unlocks ?? []).length > 0) throw new RaidError("not-live", "Slottet er ikke live.");
		if (ownerEco?.shieldUntil && ownerEco.shieldUntil > now) throw new RaidError("shielded", "Slottet har skjold etter et raid. Prøv igjen senere.");
		ownerId = req.ownerId;
		if (await db.raidsSince(me.id, ownerId, null, now - RULES.raidCooldownHours * 36e5) >= RULES.raidsPerCooldown) throw new RaidError("too-many", `Du har raidet dette slottet ${RULES.raidsPerCooldown} ganger nylig. Prøv igjen senere.`);
	} else if (req.dungeon) {
		const dungeon = dungeonById(req.dungeon.id);
		const difficulty = req.dungeon.difficulty;
		if (!dungeon || !DIFFICULTIES.includes(difficulty)) throw new RaidError("not-found", "Ukjent fangehull.");
		const prev = previousDifficulty(difficulty);
		if (prev) {
			if ((await db.aiHistory(me.id, dungeonKey(dungeon.id, prev), "")).bestStars <= 0) throw new RaidError("forbidden", `Klar ${DIFFICULTY[prev].name} først.`);
		}
		const myEco = await db.economy(me.id);
		castle = {
			...dungeonCastle(dungeon, difficulty),
			monsterLevel: dungeonMonsterLevel(dungeon, difficulty, levelForXp(myEco?.xp ?? 0)),
			difficulty,
			...difficulty === "mythic" ? { affixes: weeklyAffixes(weekKey$1(new Date(now))) } : {}
		};
		aiKey = dungeonKey(dungeon.id, difficulty);
	} else if (req.aiKey) {
		const day = req.aiKey.slice(3, 13);
		const age = now - Date.parse(`${day}T12:00:00Z`);
		if (!(age > -1296e5 && age < 1296e5)) throw new RaidError("invalid", "Det AI-slottet er ikke tilgjengelig lenger.");
		const ai = aiCastleFromKey(req.aiKey);
		if (!ai) throw new RaidError("not-found", "Ukjent AI-slott.");
		const myEco = await db.economy(me.id);
		castle = {
			...ai.castle,
			monsterLevel: aiMonsterLevel(levelForXp(myEco?.xp ?? 0), Number(req.aiKey.split(":")[3] ?? 0))
		};
		aiKey = req.aiKey;
	} else throw new RaidError("invalid", "Mangler mål for raidet.");
	let loadouts = [defaultLoadout(toClassId(me.classId))];
	if (req.hero) loadouts = await trustedLoadouts(db, me.id, req.hero, "Helten");
	let party = null;
	if (req.partyId) {
		if (mode !== "raid") throw new RaidError("invalid", "Grupper kan ikke validere slott.");
		if (!db.partyOf || !db.members) throw new RaidError("invalid", "Grupper er ikke tilgjengelig.");
		const p = await db.partyOf(me.id);
		if (!p || p.id !== req.partyId || p.leaderId !== me.id) throw new RaidError("forbidden", "Bare gruppelederen kan starte.");
		const rows = (await db.members(p.id)).filter((r) => r.status === "joined" && r.playerId !== me.id).sort((a, b) => a.slot - b.slot);
		party = [];
		for (const r of rows) {
			const member = await db.player(r.playerId);
			if (!member || !r.hero) throw new RaidError("invalid", `${member?.name ?? "En i gruppen"} er ikke klar.`);
			party.push({
				playerId: r.playerId,
				name: member.name,
				loadouts: await trustedLoadouts(db, r.playerId, r.hero, member.name)
			});
		}
		if (party.length === 0) party = null;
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
			loadouts,
			...party ? { party } : {}
		})).id,
		seed,
		castle,
		mode,
		timeLimitSeconds: mode === "validate" ? RULES.validationTimeLimitSeconds : null,
		loadouts,
		...party ? { party } : {}
	};
}
/** Replays a raid. Exported for tests and for the client to double-check itself. */
function replay(raid, inputs, partyInputs) {
	const loadouts = (raid.loadouts ?? []).filter((l) => Array.isArray(l.bar));
	const party = raid.party && raid.party.length > 0 ? raid.party : null;
	const sim = new RaidSim(raid.castleSnapshot, {
		seed: raid.seed,
		profile: raid.profileType,
		classId: toClassId(raid.classId),
		...loadouts.length > 0 ? { loadouts } : {},
		...party ? { party: party.map((p) => p.loadouts) } : {},
		...raid.mode === "validate" ? { timeLimitSeconds: RULES.validationTimeLimitSeconds } : {}
	});
	if (!party) {
		const decoded = decodeInputs(inputs);
		if (decoded.length > sim.timeLimitTicks + 1) throw new RaidError("bad-replay", "Opptaket er lengre enn tidsgrensen.");
		for (const input of decoded) {
			if (sim.status !== "running") break;
			sim.step(input);
		}
		return sim;
	}
	const per = sim.heroes.map((_, i) => decodeInputs((i === 0 ? partyInputs?.[0] ?? inputs : partyInputs?.[i]) ?? ""));
	const ticksPlayed = Math.max(...per.map((p) => p.length));
	if (ticksPlayed > sim.timeLimitTicks + sim.overtimeTicks + 1) throw new RaidError("bad-replay", "Opptaket er lengre enn tidsgrensen.");
	for (let t = 0; t < ticksPlayed && sim.status === "running"; t++) sim.step(per.map((p) => p[t] ?? NO_INPUT));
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
		sim = replay(raid, req.inputs, req.partyInputs);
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
	let partyRewards;
	if (raid.mode === "raid") {
		const reward = async (playerId, slot, xpBonus) => {
			const eco = await db.economy(playerId);
			const town = await db.town(playerId);
			const level = levelForXp(eco?.xp ?? 0);
			const s = memberSeed(raid.seed, slot);
			const armour = rollDrops(s, outcome, level);
			const wd = rollWeaponDrops(s, outcome, level, town?.plans ?? []);
			const items = [...armour, ...wd.weapons];
			if (items.length > 0) await db.ledgerAdd(playerId, items);
			if (Object.keys(wd.materials).length > 0) await db.applyTown(playerId, { materialsDelta: wd.materials });
			for (const plan of wd.plans) await db.applyTown(playerId, { addPlan: plan });
			const practice = settlement.practice || !raid.aiKey && !raid.ownerId;
			const gained = raidXp(outcome, xpBonus, practice);
			if (gained > 0) await db.applyEconomy(playerId, { xpDelta: gained });
			return {
				items,
				materials: wd.materials,
				plans: wd.plans,
				xp: gained
			};
		};
		const mine = await reward(raid.attackerId, 0, raid.loadouts?.[0]?.stats.xpBonus ?? 1);
		loot = {
			items: mine.items,
			materials: mine.materials,
			plans: mine.plans
		};
		xp = mine.xp;
		if (raid.party && raid.party.length > 0) {
			const n = raid.party.length + 1;
			const share = raid.ownerId ? Math.floor(settlement.gold / n) : settlement.gold;
			if (raid.ownerId && share > 0) await db.applyEconomy(raid.attackerId, { goldDelta: -share * (n - 1) });
			partyRewards = [];
			for (let i = 0; i < raid.party.length; i++) {
				const m = raid.party[i];
				const r = await reward(m.playerId, i + 1, m.loadouts[0]?.stats.xpBonus ?? 1);
				if (share > 0) await db.applyEconomy(m.playerId, {
					goldDelta: share,
					...raid.ownerId ? {} : { crownsDelta: settlement.crowns }
				});
				partyRewards.push({
					playerId: m.playerId,
					gold: share,
					xp: r.xp,
					items: r.items.length
				});
			}
			if (raid.ownerId) settlement.gold -= share * (n - 1);
		}
	}
	return {
		outcome,
		status: "finished",
		gold: settlement.gold,
		validation,
		settlement,
		xp,
		loot,
		...partyRewards ? { party: partyRewards } : {}
	};
}
// src/server/party.ts
var PartyError = class extends Error {
	code;
	constructor(code, message) {
		super(message);
		this.code = code;
	}
};
async function view(db, party) {
	if (!party) return null;
	const rows = await db.members(party.id);
	const members = [];
	for (const r of rows.sort((a, b) => a.slot - b.slot)) {
		const p = await db.player(r.playerId);
		if (!p) continue;
		let classId = p.classId;
		if (r.hero) try {
			const h = migrateHero(r.hero);
			const spec = h.specs[h.activeSpec] ?? h.specs[0];
			if (spec) classId = specClass(h, spec);
		} catch {}
		members.push({
			playerId: r.playerId,
			name: p.name,
			classId,
			status: r.status,
			slot: r.slot,
			ready: r.status === "joined" && !!r.hero
		});
	}
	return {
		id: party.id,
		leaderId: party.leaderId,
		members
	};
}
async function state(db, playerId) {
	const party = await view(db, await db.partyOf(playerId));
	const invites = [];
	for (const p of await db.invitesFor(playerId)) {
		const leader = await db.player(p.leaderId);
		invites.push({
			partyId: p.id,
			leaderName: leader?.name ?? "?"
		});
	}
	return {
		party,
		invites
	};
}
function freeSlot(rows) {
	for (let s = 1; s < 5; s++) if (!rows.some((r) => r.slot === s)) return s;
	return -1;
}
async function partyAction(db, accountId, req) {
	const me = await db.player(req.playerId);
	if (!me || me.accountId !== accountId) throw new PartyError("forbidden", "Ikke din spiller.");
	const mine = await db.partyOf(me.id);
	switch (req.action) {
		case "state": break;
		case "create": {
			if (mine) throw new PartyError("invalid", "Du er allerede i en gruppe.");
			const party = await db.createParty(me.id);
			await db.putMember({
				partyId: party.id,
				playerId: me.id,
				status: "joined",
				slot: 0,
				hero: null
			});
			break;
		}
		case "invite": {
			if (!mine || mine.leaderId !== me.id) throw new PartyError("forbidden", "Bare gruppelederen kan invitere.");
			if (req.friendId === me.id) throw new PartyError("invalid", "Du er allerede med.");
			if (!await db.mayRaid(me.id, req.friendId)) throw new PartyError("forbidden", "Dere er ikke venner.");
			const rows = await db.members(mine.id);
			if (rows.some((r) => r.playerId === req.friendId)) break;
			const slot = freeSlot(rows);
			if (slot < 0) throw new PartyError("full", `En gruppe har plass til 5.`);
			await db.putMember({
				partyId: mine.id,
				playerId: req.friendId,
				status: "invited",
				slot,
				hero: null
			});
			break;
		}
		case "accept": {
			if (mine && mine.id !== req.partyId) throw new PartyError("invalid", "Forlat gruppen du er i først.");
			const party = await db.party(req.partyId);
			if (!party || party.status !== "open") throw new PartyError("not-found", "Gruppen finnes ikke lenger.");
			const row = (await db.members(party.id)).find((r) => r.playerId === me.id);
			if (!row) throw new PartyError("forbidden", "Du er ikke invitert.");
			await db.putMember({
				...row,
				status: "joined"
			});
			break;
		}
		case "decline":
			await db.removeMember(req.partyId, me.id);
			break;
		case "leave":
			if (!mine) break;
			if (mine.leaderId === me.id) await db.closeParty(mine.id);
			else await db.removeMember(mine.id, me.id);
			break;
		case "kick":
			if (!mine || mine.leaderId !== me.id) throw new PartyError("forbidden", "Bare gruppelederen kan fjerne noen.");
			if (req.memberId !== me.id) await db.removeMember(mine.id, req.memberId);
			break;
		case "hero": {
			if (!mine) throw new PartyError("invalid", "Du er ikke i en gruppe.");
			const row = (await db.members(mine.id)).find((r) => r.playerId === me.id);
			if (!row || row.status !== "joined") throw new PartyError("invalid", "Du er ikke med i gruppen.");
			await db.putMember({
				...row,
				hero: req.hero
			});
			break;
		}
	}
	return state(db, me.id);
}
// src/core/hero/armoury.ts
var GRADES = {
	uncommon: {
		smithy: 1,
		hero: 1,
		gold: (l) => 60 + l * 8,
		plain: 4,
		fine: 1,
		crystal: 0,
		keepsake: 0,
		king: 0
	},
	rare: {
		smithy: 2,
		hero: 10,
		gold: (l) => 250 + l * 20,
		plain: 6,
		fine: 4,
		crystal: 1,
		keepsake: 0,
		king: 0
	},
	epic: {
		smithy: 3,
		hero: 25,
		gold: (l) => 1200 + l * 40,
		plain: 8,
		fine: 8,
		crystal: 3,
		keepsake: 1,
		king: 0
	},
	legendary: {
		smithy: 5,
		hero: 50,
		gold: (l) => 6e3 + l * 100,
		plain: 10,
		fine: 12,
		crystal: 6,
		keepsake: 2,
		king: 1
	}
};
var STUFF = {
	helm: "plate",
	plate: "plate",
	pauldrons: "plate",
	bracers: "plate",
	greaves: "plate",
	belt: "plate",
	chain: "plate",
	hood: "leather",
	jerkin: "leather",
	sleeves: "leather",
	sash: "leather",
	trousers: "leather",
	boots: "leather",
	hat: "cloth",
	robe: "cloth",
	cuffs: "cloth",
	slippers: "cloth",
	amulet: "jewel",
	ring: "jewel",
	signet: "jewel",
	charm: "jewel",
	idol: "jewel",
	whetstone: "jewel"
};
/** What each kind of thing is made of. */
var MADE_OF = {
	plate: {
		plain: "scrap",
		fine: "ember",
		keepsake: "crown_shard"
	},
	leather: {
		plain: "bone",
		fine: "hair",
		keepsake: "crown_shard"
	},
	cloth: {
		plain: "snot",
		fine: "herb",
		keepsake: "slime_core"
	},
	jewel: {
		plain: "scrap",
		fine: "powder",
		keepsake: "ash_heart"
	}
};
var stuffOf = (base) => STUFF[base] ?? "plate";
/** Pieces from the smithy are made for the one who ordered them. */
var CRAFTED_BONUS = 1.15;
function craftCost(base, grade, level) {
	const g = GRADES[grade], m = MADE_OF[stuffOf(base)], out = {};
	const add = (id, n) => {
		if (n > 0) out[id] = (out[id] ?? 0) + n;
	};
	add(m.plain, g.plain);
	add(m.fine, g.fine);
	add("crystal", g.crystal);
	add(m.keepsake, g.keepsake);
	add("kings_gold", g.king);
	return {
		gold: g.gold(level),
		materials: out
	};
}
function craftProblem(base, grade, st) {
	const g = GRADES[grade];
	if (!ARMOUR_BASES.some((b) => b.id === base) || !g) return "Ukjent oppskrift.";
	if (st.smithyLevel < g.smithy) return `Smia må være nivå ${g.smithy}.`;
	if (st.level < g.hero) return `Helten må være nivå ${g.hero}.`;
	const c = craftCost(base, grade, st.level);
	if (st.gold < c.gold) return `Trenger ${c.gold} gull.`;
	for (const [m, k] of Object.entries(c.materials)) if ((st.materials[m] ?? 0) < k) return `Trenger ${k} × ${MATERIALS[m]?.name}.`;
	return null;
}
/** Makes the piece. `focus`: the stat you asked the smith to put his weight behind. */
function craftArmour(rng, base, grade, opts) {
	const masterwork = rng.next() < masterworkChance(opts.smithyLevel);
	const rarity = masterwork ? RARITIES[Math.min(RARITIES.length - 1, RARITIES.indexOf(grade) + 1)] : grade;
	const it = rollItem(rng, Math.max(1, Math.min(100, opts.heroLevel + 1)), rarity, base, {
		fill: CRAFTED_BONUS,
		focus: opts.focus ?? null
	});
	const name = ARMOUR_BASES.find((b) => b.id === base).name;
	const tail = masterwork ? " (mesterverk)" : "";
	const uid = `c${Math.floor(rng.next() * 2 ** 31).toString(36)}${Math.floor(rng.next() * 2 ** 31).toString(36)}`;
	return {
		item: {
			...it,
			uid,
			name: `${CRAFT_NAMES[grade]} ${name.toLowerCase()}${tail}`,
			tags: ["forged", ...masterwork ? ["masterwork"] : []]
		},
		masterwork
	};
}
var CRAFT_NAMES = {
	uncommon: "Hjemmesmidd",
	rare: "Finsmidd",
	epic: "Mestersmedens",
	legendary: "Kongelig"
};
/** What comes out of the melting pot. Always the same for the same thing. */
function meltYield(item) {
	const rng = createRng(hashString(`smelt:${item.uid}`));
	const m = MADE_OF[item.slot === "weapon" || item.slot === "shield" ? "plate" : stuffOf(item.base)], out = {};
	const add = (id, n) => {
		if (n > 0) out[id] = (out[id] ?? 0) + n;
	};
	const maybe = (p) => rng.next() < p ? 1 : 0;
	const r = RARITIES.indexOf(item.rarity);
	add(m.plain, 1 + Math.min(3, r) + maybe(.5));
	add(m.fine, r === 0 ? 0 : r + maybe(.4));
	add("crystal", r >= 4 ? 4 : r === 3 ? 2 : r === 2 ? maybe(.45) : 0);
	add(m.keepsake, r >= 4 ? 1 : r === 3 ? maybe(.25) : 0);
	return out;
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
		text: "Rydd opp 15 av de små, i hvilken som helst dungeon."
	},
	{
		id: "d_bones",
		title: "Kikkertsikte",
		goal: {
			kind: "kills",
			monster: "skeleton_archer"
		},
		target: 6,
		reward: {
			gold: 100,
			materials: { bone: 4 }
		},
		text: "Pensjoner seks skyttere."
	},
	{
		id: "d_trolls",
		title: "Kjempefelling",
		goal: {
			kind: "kills",
			monster: "troll"
		},
		target: 3,
		reward: {
			gold: 120,
			materials: { hair: 3 }
		},
		text: "Fell tre kjemper. De er store, men treige."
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
		text: "Beseir to bosser."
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
		title: "Rundreise",
		goal: { kind: "aiWins" },
		target: 2,
		reward: {
			gold: 130,
			xp: 60
		},
		text: "Kom deg gjennom to av de ni dungeonene."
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
		title: "Et ordentlig gjemmested",
		goal: { kind: "validate" },
		target: 1,
		reward: {
			gold: 250,
			xp: 120,
			materials: { scrap: 4 }
		},
		text: "Den som vil bli rik, må ha et sted å gjemme pengene. Bygg din egen dungeon, og klar den selv. Kongen gjorde aldri det. Han har folk til sånt.",
		done: "En hel dungeon! Med feller! Kongen har bare en vaktmester som heter Ole."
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
		title: "Skjelv i kjelleren",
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
		text: "Rotkongen, abbed Malmklang og jotunkong Hrim skylder Kongen penger. Kongen skylder meg penger. Slår du en av dem, kansellerer vi hverandre ut. Matematikk!",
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
		title: "De som roper på hjelp",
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
		text: "Storformann Knusk, Moder Morkel og Smimester Brannkjeft gjør ingenting selv. De roper på andre. Akkurat som Kongen. Beseir en av dem, for moralen.",
		done: "Godt gjort. Vask hendene før du tar i gullet."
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
		text: "Ingen blir rik alene. Man blir rik av andre! Raid det familien har bygget, tre ganger. Det er tradisjon. Kongen kaller det skatt.",
		done: "Hører jeg tenners gnissel fra vennene dine? Det er lyden av fremgang."
	},
	{
		id: "s8",
		title: "Regnskapet som brant",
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
		text: "Faraoen, Askedronningen og Tidevannsdronningen fører hver sin del av Kongens regnskap. Det brenner hver gang revisoren kommer. Beseir en av dem, så ser vi hva som står der.",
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
			...makeWeapon(rng, node, { level: Math.max(1, Math.min(100, level)) }),
			uid: `q-${questKey}-w`
		});
	}
	if (r.gear) out.push({
		...rollItem(rng, Math.max(1, Math.min(100, level)), r.gear),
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
			const scratch = node.from.length === 0;
			const starter = !scratch && req.fromUid.startsWith("w-");
			const from = scratch ? null : starter ? {
				uid: req.fromUid,
				base: STARTER_BASES[toClassId(req.fromUid.slice(2))]
			} : await db.ledgerItem(req.playerId, req.fromUid);
			if (!scratch && !from) throw new EconomyError("invalid", "Finner ikke våpenet du vil smi fra.");
			const why = forgeProblem(node, from, {
				gold: eco.gold,
				smithyLevel: town.smithyLevel,
				materials: town.materials,
				plans: town.plans,
				level: levelForXp(eco.xp)
			});
			if (why) throw new EconomyError(why.startsWith("Trenger") && why.includes("gull") ? "not-enough" : "invalid", why);
			const { item } = forgeWeapon(forgeRng(req.playerId, town.forgeCounter), node, {
				heroLevel: levelForXp(eco.xp),
				smithyLevel: town.smithyLevel,
				from: from && "level" in from ? from : null
			});
			await db.applyTown(req.playerId, {
				goldDelta: -node.gold,
				materialsDelta: negate(node.materials),
				bumpForge: true
			});
			if (!scratch && !starter) await db.ledgerRemove(req.playerId, req.fromUid);
			await db.ledgerAdd(req.playerId, [item]);
			return done({
				item,
				...scratch || starter ? {} : { removed: req.fromUid }
			});
		}
		case "craft": {
			const level = levelForXp(eco.xp);
			const why = craftProblem(req.base, req.grade, {
				gold: eco.gold,
				smithyLevel: town.smithyLevel,
				materials: town.materials,
				level
			});
			if (why) throw new EconomyError(why.startsWith("Trenger") && why.includes("gull") ? "not-enough" : "invalid", why);
			const cost = craftCost(req.base, req.grade, level);
			const { item } = craftArmour(forgeRng(req.playerId, town.forgeCounter), req.base, req.grade, {
				heroLevel: level,
				smithyLevel: town.smithyLevel,
				focus: req.focus
			});
			await db.applyTown(req.playerId, {
				goldDelta: -cost.gold,
				materialsDelta: negate(cost.materials),
				bumpForge: true
			});
			await db.ledgerAdd(req.playerId, [item]);
			return done({ item });
		}
		case "melt": {
			const item = await db.ledgerItem(req.playerId, req.uid);
			if (!item || !await db.ledgerRemove(req.playerId, req.uid)) throw new EconomyError("invalid", "Finner ikke tingen.");
			await db.applyTown(req.playerId, { materialsDelta: meltYield(item) });
			return done({ removed: req.uid });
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
export { EconomyError, PartyError, RaidError, castleProblems, economyAction, finishRaid, memberSeed, partyAction, replay, settleRaid, startRaid, townAction, validationState };
