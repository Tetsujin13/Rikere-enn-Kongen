# Modeller

Alle 3D-modellene og animasjonene her er lisensiert CC0 (fri bruk, også kommersielt).

**KayKit av Kay Lousberg (www.kaylousberg.com)** – slott, monstre, rekvisitter:
- KayKit Dungeon Remastered 1.0, Halloween Bits 1.0
- KayKit Character Pack: Adventurers 1.0 og Adventurers 2.0 (staver, tryllestaver, bøker, armbrøster, skjold)
- KayKit Character Pack: Skeletons 1.0

**Quaternius (quaternius.com)** – heltene:
- Universal Base Characters (kropper og hår)
- Modular Character Outfits – Fantasy (ranger- og bondeklær)
- Universal Animation Library 1 og 2 (animasjonene)
- Fantasy Props MegaKit (sverd, økser, hammere, dolker, skjold)

Pakket og komprimert med `node scripts/build-models.mjs <mappe>` (KayKit) og
`node scripts/build-heroes.mjs …` (heltene; se kommentaren øverst i skriptene).

## Våre egne figurer, baner og teksturer
Figurene i `src/game/cast`, banene i `src/core/dungeon/samples.ts` og teksturene i
`public/textures` er laget for dette spillet. Teksturene males av `scripts/paint_textures.py`.
Figurene bruker bare skjelettet og animasjonene fra Quaternius (CC0).
