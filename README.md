# Rikere enn Kongen

Build a castle full of monsters and traps, raid your family's and friends' castles
and AI castles, and get richer than the king. Browser game in TypeScript + Three.js.
The design document lives in Claude Docs ("Rikere enn Kongen – designdokument og
teknisk spesifikasjon").

## Run it

```bash
npm install
npm run dev          # local dev server, open the printed URL (also from a tablet on the same Wi-Fi with --host)
npm test             # unit tests (determinism, collisions, rules, bot completes the castle)
npm run build        # production build to dist/
npm run build:single # everything in one file: dist-single/index.html
```

Add `?bot` to the URL to let the autopilot play the raid.

## Controls

- **PC:** WASD/arrows to move, mouse to aim, left click (or J) to strike, Space/Shift to dash.
- **Tablet:** joystick on the left, *Slag* and *Dash* on the right. Strikes aim automatically.

## Structure

```
src/core/          pure TypeScript game logic, no rendering (shared with the server later)
  types.ts         Castle, RoomInstance, Placement … the data contract
  content.ts       hero, monster and trap numbers
  rules.ts         tick rate, time limit, stars
  rooms.ts         room templates (13 × 13 tiles, rotatable)
  castleMap.ts     Castle → tile map + playability checks
  rng.ts           seeded RNG + hash
  sim/             deterministic raid simulation at 20 Hz
  bot.ts           autopilot (tests now, AI-castle target times later)
  castles/demo.ts  the M1 test castle
src/game/          Three.js renderer, controls, HUD (browser only)
tests/             Vitest
```

Rule: `core/` never imports from `game/`, the DOM or Three.js.

## Milestone status

- **M1 – Raid prototype:** done. One castle (4 rooms), Knight with strike and dash,
  snotlings, spikes, timer, stars, respawn. Placeholder models; KayKit models come next.
