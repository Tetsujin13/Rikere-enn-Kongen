// Hard-coded M1 test castle: Entrance → Hall → Corridor → Treasure room.
// Placement tiles are local to each room template (before rotation).

import type { Castle } from '../types';

export const DEMO_CASTLE: Castle = {
  schemaVersion: 1,
  id: 'demo-proveborgen',
  ownerId: null,
  name: 'Prøveborgen',
  version: 1,
  heartLevel: 1,
  rooms: [
    { id: 'inngang', template: 'entrance', cell: { x: 2, y: 4 }, rotation: 0, placements: [] },
    {
      id: 'hall',
      template: 'hall',
      cell: { x: 2, y: 3 },
      rotation: 0,
      placements: [
        { id: 'h-s1', kind: 'monster', type: 'snotling', tile: { x: 3, y: 5 } },
        { id: 'h-s2', kind: 'monster', type: 'snotling', tile: { x: 4, y: 6 } },
        { id: 'h-s3', kind: 'monster', type: 'snotling', tile: { x: 3, y: 7 } },
        { id: 'h-s4', kind: 'monster', type: 'snotling', tile: { x: 9, y: 4 } },
        { id: 'h-s5', kind: 'monster', type: 'snotling', tile: { x: 8, y: 5 } },
      ],
    },
    {
      id: 'korridor',
      template: 'corridor',
      cell: { x: 2, y: 2 },
      rotation: 0,
      placements: [
        { id: 'k-p1', kind: 'trap', type: 'spikes', tile: { x: 5, y: 7 } },
        { id: 'k-p2', kind: 'trap', type: 'spikes', tile: { x: 6, y: 7 } },
        { id: 'k-p3', kind: 'trap', type: 'spikes', tile: { x: 7, y: 7 } },
        { id: 'k-p4', kind: 'trap', type: 'spikes', tile: { x: 4, y: 5 } },
        { id: 'k-p5', kind: 'trap', type: 'spikes', tile: { x: 8, y: 5 } },
        { id: 'k-s1', kind: 'monster', type: 'snotling', tile: { x: 6, y: 4 } },
        { id: 'k-s2', kind: 'monster', type: 'snotling', tile: { x: 5, y: 3 } },
      ],
    },
    {
      id: 'skattkammer',
      template: 'treasure',
      cell: { x: 2, y: 1 },
      rotation: 0,
      placements: [
        { id: 't-s1', kind: 'monster', type: 'snotling', tile: { x: 4, y: 4 } },
        { id: 't-s2', kind: 'monster', type: 'snotling', tile: { x: 8, y: 4 } },
        { id: 't-s3', kind: 'monster', type: 'snotling', tile: { x: 6, y: 5 } },
        { id: 't-p1', kind: 'trap', type: 'spikes', tile: { x: 6, y: 8 } },
      ],
    },
  ],
  validation: {
    castleVersion: 1,
    structureHash: 'demo',
    bpAtValidation: 16,
    targetTimeMs: 30_000,
    sleepingPlacementIds: [],
  },
};
