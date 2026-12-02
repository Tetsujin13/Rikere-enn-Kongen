// Level geometry shared by the raid view and the castle editor:
// floor slabs, walls, pillars, tables and a warm torch light per room cell.

import * as THREE from 'three';
import { Tile, type CastleMap } from '../core/castleMap';
import { CELL_TILES } from '../core/rooms';
import { createRng } from '../core/rng';
import { mat } from './models';

export const WALL_HEIGHT = 1.25;

export function buildLevel(map: CastleMap): THREE.Group {
const group = new THREE.Group();
  const rng = createRng(1234);
  const floors: [number, number][] = [];
  const walls: [number, number][] = [];
  const pillars: [number, number][] = [];
  const tables: [number, number][] = [];
  const at = (x: number, y: number) => (x < 0 || y < 0 || x >= map.width || y >= map.height ? Tile.Wall : (map.tiles[y * map.width + x] as number));
  const nearOpen = (x: number, y: number) => {
    for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) if (at(x + dx, y + dy) !== Tile.Wall) return true;
    return false;
  };
  for (let y = 0; y < map.height; y++) {
    for (let x = 0; x < map.width; x++) {
      const t = at(x, y);
      if (t === Tile.Wall) {
        if (nearOpen(x, y)) walls.push([x, y]);
        continue;
      }
      if (t === Tile.Pit) continue;
      floors.push([x, y]);
      if (t === Tile.Pillar) pillars.push([x, y]);
      if (t === Tile.Table) tables.push([x, y]);
    }
  }

  const dummy = new THREE.Object3D();
  const color = new THREE.Color();

  // Floor slabs are thick so pits show a stone edge.
  const floorMesh = new THREE.InstancedMesh(new THREE.BoxGeometry(0.98, 0.6, 0.98), new THREE.MeshStandardMaterial({ roughness: 0.9 }), floors.length);
  const grout = new THREE.InstancedMesh(new THREE.BoxGeometry(1, 0.55, 1), new THREE.MeshStandardMaterial({ color: 0x120d0a }), floors.length);
  floors.forEach(([x, y], i) => {
    dummy.position.set(x + 0.5, -0.3, y + 0.5);
    dummy.updateMatrix();
    floorMesh.setMatrixAt(i, dummy.matrix);
    dummy.position.y = -0.33;
    dummy.updateMatrix();
    grout.setMatrixAt(i, dummy.matrix);
    const checker = (x + y) % 2 === 0 ? 0.0 : 0.035;
    color.setHSL(0.08, 0.22, 0.27 + checker + rng.next() * 0.04);
    floorMesh.setColorAt(i, color);
  });
  floorMesh.receiveShadow = true;
  group.add(floorMesh, grout);

  // The deep below the pits.
  const abyss = new THREE.Mesh(new THREE.PlaneGeometry(map.width, map.height), new THREE.MeshBasicMaterial({ color: 0x07050a }));
  abyss.rotation.x = -Math.PI / 2;
  abyss.position.set(map.width / 2, -4, map.height / 2);
  group.add(abyss);

  const wallMesh = new THREE.InstancedMesh(new THREE.BoxGeometry(1, WALL_HEIGHT, 1), new THREE.MeshStandardMaterial({ roughness: 0.85 }), walls.length);
  walls.forEach(([x, y], i) => {
    const h = WALL_HEIGHT * (0.92 + rng.next() * 0.16);
    dummy.position.set(x + 0.5, h / 2, y + 0.5);
    dummy.scale.set(1, h / WALL_HEIGHT, 1);
    dummy.updateMatrix();
    wallMesh.setMatrixAt(i, dummy.matrix);
    color.setHSL(0.07, 0.16, 0.36 + rng.next() * 0.08);
    wallMesh.setColorAt(i, color);
  });
  dummy.scale.set(1, 1, 1);
  wallMesh.castShadow = true;
  wallMesh.receiveShadow = true;
  group.add(wallMesh);

  const pillarMat = mat(0x8a7a68, { roughness: 0.8 });
  const pillarGeo = new THREE.CylinderGeometry(0.32, 0.38, 1.9, 10);
  for (const [x, y] of pillars) {
    const p = new THREE.Mesh(pillarGeo, pillarMat);
    p.position.set(x + 0.5, 0.95, y + 0.5);
    p.castShadow = true;
    p.receiveShadow = true;
    group.add(p);
  }

  const wood = mat(0x8a5a2b, { roughness: 0.7 });
  const topGeo = new THREE.BoxGeometry(1.0, 0.1, 1.0);
  const legGeo = new THREE.BoxGeometry(0.1, 0.65, 0.1);
  const plateGeo = new THREE.CylinderGeometry(0.16, 0.16, 0.03, 12);
  const plateMat = mat(0xe8e0d0);
  for (const [x, y] of tables) {
    const top = new THREE.Mesh(topGeo, wood);
    top.position.set(x + 0.5, 0.7, y + 0.5);
    top.castShadow = true;
    top.receiveShadow = true;
    const leg = new THREE.Mesh(legGeo, wood);
    leg.position.set(x + 0.5, 0.33, y + 0.5);
    group.add(top, leg);
    if (rng.next() < 0.35) {
      const plate = new THREE.Mesh(plateGeo, plateMat);
      plate.position.set(x + 0.5, 0.77, y + 0.5);
      group.add(plate);
    }
  }

  // Warm torch light in the middle of each room cell, without shadows to stay cheap on tablets.
  const seen = new Set<string>();
  for (const [x, y] of floors) {
    const cx = Math.floor(x / CELL_TILES);
    const cy = Math.floor(y / CELL_TILES);
    const key = `${cx},${cy}`;
    if (seen.has(key)) continue;
    seen.add(key);
    const light = new THREE.PointLight(0xff9a4a, 3.2, 9, 1.8);
    light.position.set(cx * CELL_TILES + 6.5, 2.2, cy * CELL_TILES + 6.5);
    group.add(light);
  }
  return group;
}
