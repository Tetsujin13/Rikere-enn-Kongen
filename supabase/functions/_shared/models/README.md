# Animasjoner

Her ligger bare ett skjelett med noen innspilte bevegelser (`heroanims.glb`):

**Quaternius (quaternius.com)** – Universal Animation Library 1 og 2, lisens CC0
(fri bruk, også kommersielt). Brukes til gå, jogge, sprinte, rulle og falle om.
Pakket med `node scripts/build-heroes.mjs …` (se kommentaren øverst i skriptet).

Alle slag, trolldommer, parader, vakter og klær som svinger er våre egne og
regnes ut mens spillet går (`src/game/cast/body.ts`, `moves.ts`, `spellMoves.ts`).

## Våre egne figurer, baner og teksturer
Heltene, byfolket og fiendene er formet og malt av `scripts/forge` og ligger i
`public/figures`. Banene er i `src/core/dungeon/samples.ts`, borgen i
`src/core/dungeon/hub.ts`, og teksturene i `public/textures` males av
`scripts/paint_textures.py`.
