# Rikere enn Kongen

A dungeon game for the browser, for family and friends: ten classes, nine places to
raid, cards that change your hero during a run, dungeons you build for one another,
and a king to become richer than. TypeScript, Three.js, React, Supabase.

## Run it

```bash
npm install
npm run dev          # local dev server (add --host to reach it from a tablet)
npm test             # determinism, combat, dungeons, run cards, server
npm run build        # dist/, for a web host
npm run build:single # dist-single/: index.html and the figures beside it as scripts
npm run build:whole  # dist-whole/index.html: everything in one file, opens from disk
```

For trying things out: `?raid=<place>&cls=<class>` goes straight in with a level 30
practice hero, and `&bot` lets the autopilot play. `npx vite-node scripts/playtest.ts`
and `scripts/balance.ts` run the autopilot through all places and classes.

## Controls

W/S walk, A/D turn, Q/E sidestep, right mouse steers, both buttons run. Tab picks the
next enemy (Shift+Tab the one before), right click attacks. 1–4 and Shift+1–4 cast,
V dashes, Space jumps, R drinks. Tablet: stick on the left, buttons on the right.

## Art

Everything you see is made by code in `scripts/forge/`: shapes described as signed
distances (C + Python) become meshes, painted textures, icons and frames.

```bash
python3 scripts/forge/props.py skog   # one set of scenery → public/figures/kit_skog.fig
python3 scripts/forge/icons.py        # all icons → src/assets/icons
python3 scripts/forge/ui.py           # frames, buttons, globes → src/assets/ui
```

The pictures in `src/assets/faces` and `src/assets/places` are photographs taken in the
game itself.

## Structure

```
src/core/          pure TypeScript game logic, no rendering (shared with the server later)
  types.ts         Castle, RoomInstance, Placement … the data contract
  content.ts       hero, monster and trap numbers
  rules.ts         tick rate, time limit, stars
  rooms.ts         13 room templates (cells of 13 × 13 tiles, 1 × 1 or 2 × 1, rotatable)
  castleMap.ts     Castle → tile map + playability checks
  rng.ts           seeded RNG + hash
  sim/             deterministic raid simulation at 20 Hz
    raidSim.ts       state, damage, explosions, blockers, flow field
    heroLogic.ts     movement, dash, potions, attacks and skills
    monsterLogic.ts  melee, archer, lobber, healer, bomber, guard, mimic
    trapLogic.ts     spikes, flamethrower, slime, barricade, wheel, arrows, bear trap, barrel
    bossLogic.ts     final bosses: attack patterns, telegraphs, enrage, summons
    projectileLogic.ts
  building.ts      build points, heart levels, placement rules, soft/full change, validation
  economy.ts       gold, mine, heart upgrades, unlocks, plunder, shields, crowns
  hero/            classes' stats, abilities (4 kinds), talent trees, items, weapons, loadouts, XP/AP/loot
  quests.ts        daily/weekly quest board and Hubert's story
  bot.ts           autopilot: tests, demo mode, AI-castle target times
  ai/              AI castle generator + personalities (Snørrklanen, Skyttergildet, …)
  castles/demo.ts  the M1 test castle
src/game/          Three.js renderer, controls, HUD, sound (browser only)
src/app/           raid runner (fixed-step loop around sim + renderer)
src/meta/          local save (several player profiles per device), daily AI castles (web worker)
src/ui/            React screens: the camp and its pages, dungeon builder, result
src/net/           online client (Supabase): accounts, friends, raid tickets, raid log
src/server/        server-side raid start/finish (replays inputs), bundled for edge functions
supabase/          SQL migrations + RLS, edge functions, RLS tests (see docs/SUPABASE.md)
tests/             Vitest
```

Rule: `core/` never imports from `game/`, the DOM or Three.js.

## Milestone status

- **M1 – Raid prototype:** done. Knight with strike and dash, snotlings, spikes, timer,
  stars, respawn.
- **M2 – Full content:** done. 8 monsters, 8 traps, 13 room templates (incl. 2 × 1 Longhall),
  two classes picked by weapon (Knight: Sverdslag + Virvel, Hunter: Pil + Flerskudd), dash,
  3 potions, sleeping monsters, a 14-room demo castle that uses everything. Placeholder
  models; KayKit models come later.
- **Bosses:** the vault is sealed until the final boss in the treasure room is dead
  (Trollhøvdingen, Snørrkongen or Ildheksa, three attack patterns each, enraged below half HP).
  Any monster can be an elite mid-way boss that guards the bonus chests in its room.
- **M3 – Castle editor:** done. Player profiles on the device (Junior/Standard), a starter
  castle, an editor for rooms (place, move, rotate, delete) and contents (monsters, elites,
  final boss, traps with direction), build points and room limits per heart level, a problem
  list, "Test fra rommet", validation by beating your own castle (your time becomes the target,
  monsters you skipped sleep), soft vs. full changes, share/import as text, and family
  castles on the same device show up as raid targets. Synthesised sound effects.
- **M4 – AI castles:** done. A seeded generator lays out a path of rooms from the entrance to
  the treasure plus side branches, fills them from one of five personalities' encounter lists
  within the level's build points (elite + bonus chest in a side branch from level 2), and lets
  the autopilot raid it as knight and hunter to set the target time. Four new castles a day,
  the same for everyone on a level, built in a web worker. Best stars per castle are kept.
  Tested on 1000 seeds. The autopilot got smarter (paths around blockers, breaks barricades
  and barrels, no dithering at pillars) and bodies slide round doorway corners.
- **M5 – Online:** done. Supabase backend: anonymous accounts (optionally linked to an e-mail),
  players and castles synced, friends by six-letter code, friends' validated castles as raid
  targets, and raid log with kid-safe reactions (preset emoji and phrases only). Raids are
  server-checked: `start-raid` picks the seed and snapshots the castle, `finish-raid` replays
  the recorded inputs with the same simulation and only that result counts (also validation).
  Cooldown of 3 raids per castle per 8 h. Column grants keep gold, crowns and validation
  server-only. Setup guide: [docs/SUPABASE.md](docs/SUPABASE.md). Offline play is unchanged.
- **M6 – Economy:** done. Gold from rooms, AI vaults (paid for improving your best, 3 paid
  tries per castle per day) and plunder (30 % of a vault is protected; the owner loses only
  half of what the raider takes; 4 h shield after a lost defence; defence bonus). Mine with
  capacity, heart upgrades (rooms, build points, mine rate), unlocks for monsters, traps,
  bosses and elites, crowns and a leaderboard (device or friends), a getting-started
  checklist. Server-authoritative online (`economy` edge function, `apply_economy`), same
  rules offline; offline progress is imported once (capped) when going online.
- **M7 – Heroes:** done. Four classes, and the weapon is the class: Ridder, Jeger, Barbar
  (two-handed axe) and Magiker (staff). Levels 1–20 with attribute growth. Three talent trees
  per class (5 tiers, points per class). Abilities in four kinds with slots: Angrep 2,
  Trylleformler 3 (both are raid buttons and cost Kraft), Ferdigheter 3 and Evner 3 (passive).
  Equipment teaches abilities through AP, learned for good when full. 13 equipment slots, with
  armour and jewellery dropping from bosses, chests and monsters (rolled from the raid seed so
  the server agrees). The hero trainer sells dual spec (1000 gold): two specs with their own
  weapon, gear and abilities, swapped mid-raid out of combat with a 3 s cast. Online, XP and
  dual spec are server-side, the server checks the hero's plausibility and replays with its own
  build of the loadout.
- **M8 – Weapons and the town:** done. Each class has a weapon synthesis tree (8 weapons,
  tiers 1–5, the higher ones hidden as "?" until you have the plan). Weapons are forged at the
  smithy (Smia, levels 1–5) from the weapon below plus materials and gold. Twelve materials
  drop from the monsters that carry them (bosses drop their own; Kongegull is very rare).
  Weapons drop from monsters and rarely bosses, with rarity and rolled stats; they teach their
  class's moves. Plans come from the shopkeeper (very expensive), the wandering merchant
  Gubben Gnom (12 % of raids, somewhere in the castle; walk up to him and shop after the raid)
  or as very rare drops. The shopkeeper's rare, extremely expensive stock changes daily and is
  the same for everyone; he also buys your loot. Online, an item ledger means only items the
  server handed out can be sold or forged, and materials, plans and the smithy are
  server-only (`town` edge function).
- **M9 – Quests, boss loot and NPCs:** done. A quest board with three daily and two weekly
  quests (the same for everyone), and a ten-chapter story told by Hubert, the King's jester,
  who wants someone to become richer than the King. Rewards include gold, XP, materials, gear
  and weapons. Each final boss has its own named loot. NPCs have dialogue with a wink: Hubert
  (rivalry with whoever has more crowns, gossip), the hero trainer, the smith, the shopkeeper,
  Gubben Gnom and taunting bosses. Online, the server pays each quest reward once
  (`quest_claims`), only for quests that are active, and the story in order.
- **Faces and heights (branch `m34-faces-and-heights`):** characters are made by the player
  (ten races, faces, hair, beards, marks). Rooms have real outlines and heights; what you see is
  what you bump into. Space jumps, things can be stood on, barrels and crates break. Cards in a
  raid belong to the class you play.

## Where the bodies come from

The human bodies under the clothes, and the head all faces are bent from, are measured from
[MakeHuman](http://www.makehumancommunity.org/)'s base mesh and targets, which are released under
CC0. The rest of the figures, clothes, rooms and pictures are made by the scripts in
`scripts/forge` and the code in `src/game`.
