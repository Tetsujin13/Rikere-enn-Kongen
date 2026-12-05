// Stairs and secret doors: the vertical part of a castle.
//
// A stair going down is a stairwell: stone steps sinking into darkness (a
// spiral round a central post, or a narrow straight flight between walls).
// A stair going up rises from the floor towards the ceiling. Secret doors are
// cracked walls across a doorway that sink into the floor when found.

import * as THREE from 'three';
import { Tile, type CastleMap } from '../core/castleMap';
import { assets, clonePiece } from './assets';
import { addGrime } from './surface';

let stoneMat: THREE.MeshStandardMaterial | null = null;
let darkMat: THREE.MeshBasicMaterial | null = null;
function stone(): THREE.MeshStandardMaterial {
  if (!stoneMat) {
    stoneMat = new THREE.MeshStandardMaterial({ color: 0x7d6e60, roughness: 0.95 });
    addGrime(stoneMat, { grime: 0.6, bump: 0.5 });
  }
  return stoneMat;
}
/** Stone that gets darker the deeper a step goes (or lighter as it climbs to the light). */
const shades = new Map<number, THREE.MeshStandardMaterial>();
function shade(depth: number): THREE.MeshStandardMaterial {
  const k = Math.round(Math.max(0, Math.min(1, depth)) * 10) / 10;
  let m = shades.get(k);
  if (!m) {
    m = stone().clone();
    m.color.multiplyScalar(1 - k * 0.8);
    addGrime(m, { grime: 0.6, bump: 0.5 });
    shades.set(k, m);
  }
  return m;
}
function dark(): THREE.MeshBasicMaterial {
  return (darkMat ??= new THREE.MeshBasicMaterial({ color: 0x030203, side: THREE.DoubleSide }));
}

/** How far a stair drops (or climbs) per step, and how deep the well goes. */
const SPIRAL_STEPS = 22;
const SPIRAL_DROP = 0.17;
const STRAIGHT_DROP = 0.34;
const WELL_DEPTH = 7;

export function buildStairs(map: CastleMap): THREE.Group {
  const group = new THREE.Group();
  for (const s of map.stairs) {
    if (s.steps.length === 0) continue;
    const cx = s.steps.reduce((a, p) => a + p.x + 0.5, 0) / s.steps.length;
    const cy = s.steps.reduce((a, p) => a + p.y + 0.5, 0) / s.steps.length;
    const sign = s.descends ? -1 : 1;
    if (s.kind === 'spiral') {
      // The ring of step tiles round the post: steps wind round from the mouth.
      const outer = Math.max(...s.steps.map((p) => Math.max(Math.abs(p.x + 0.5 - cx), Math.abs(p.y + 0.5 - cy)))) + 0.5;
      const start = Math.atan2(s.mouth.y - cy, s.mouth.x - cx);
      const arc = (Math.PI * 2) / SPIRAL_STEPS;
      const stepGeo = new THREE.BoxGeometry(outer - 0.9, 0.16, arc * (outer * 0.62) + 0.06);
      for (let k = 0; k < SPIRAL_STEPS; k++) {
        const a = start + (k + 0.5) * arc;
        const y = sign * (k + 1) * SPIRAL_DROP;
        const r = (outer + 0.9) / 2;
        const step = new THREE.Mesh(stepGeo, s.descends ? shade(k / SPIRAL_STEPS) : stone());
        step.position.set(cx + Math.cos(a) * r, y - 0.08, cy + Math.sin(a) * r);
        step.rotation.y = -a;
        step.castShadow = true;
        step.receiveShadow = true;
        group.add(step);
        // Climbing steps stand on solid stone; falling ones hang off the wall.
        if (!s.descends) {
          const h = y;
          const block = new THREE.Mesh(new THREE.BoxGeometry(outer - 0.9, h, arc * (outer * 0.62)), stone());
          block.position.set(step.position.x, h / 2 - 0.08, step.position.z);
          block.rotation.y = -a;
          block.receiveShadow = true;
          group.add(block);
        }
      }
      if (!s.descends) {
        // Climbing steps stand on the floor.
        const floor = new THREE.Mesh(new THREE.PlaneGeometry(outer * 2, outer * 2).rotateX(-Math.PI / 2), stone());
        floor.position.set(cx, 0.005, cy);
        floor.receiveShadow = true;
        group.add(floor);
      }
      // The post the steps wind round goes all the way down (or up).
      const post = new THREE.Mesh(new THREE.CylinderGeometry(0.42, 0.48, WELL_DEPTH + 3, 12), stone());
      post.position.set(cx, s.descends ? -WELL_DEPTH / 2 + 1.5 : 1.5, cy);
      group.add(post);
      if (s.descends) {
        // A square shaft into darkness, as wide as the hole.
        const well = new THREE.Mesh(new THREE.BoxGeometry(outer * 2, WELL_DEPTH, outer * 2), new THREE.MeshBasicMaterial({ color: 0x030203, side: THREE.BackSide }));
        well.position.set(cx, -WELL_DEPTH / 2 - 0.02, cy);
        group.add(well);
      }
    } else {
      // A straight flight: from the mouth along the strip of step tiles.
      const dx = Math.sign(Math.round(cx - s.mouth.x));
      const dy = Math.sign(Math.round(cy - s.mouth.y));
      const along = dx !== 0 ? 'x' : 'y';
      const len = along === 'x' ? Math.round(Math.abs(cx - s.mouth.x) * 2) : Math.round(Math.abs(cy - s.mouth.y) * 2);
      const minAcross = Math.min(...s.steps.map((p) => (along === 'x' ? p.y : p.x)));
      const maxAcross = Math.max(...s.steps.map((p) => (along === 'x' ? p.y : p.x))) + 1;
      const width = maxAcross - minAcross;
      const mid = (minAcross + maxAcross) / 2;
      // The first step tile next to the mouth.
      const first = along === 'x' ? Math.min(...s.steps.map((p) => p.x)) : Math.min(...s.steps.map((p) => p.y));
      const last = along === 'x' ? Math.max(...s.steps.map((p) => p.x)) : Math.max(...s.steps.map((p) => p.y));
      const dir = along === 'x' ? dx : dy;
      const count = last - first + 1;
      for (let k = 0; k < count; k++) {
        const pos = dir > 0 ? first + k : last - k;
        const y = sign * (k + 1) * (s.descends ? STRAIGHT_DROP : STRAIGHT_DROP * 0.7);
        const h = s.descends ? 0.2 : y;
        const step = new THREE.Mesh(new THREE.BoxGeometry(along === 'x' ? 1 : width, h, along === 'x' ? width : 1), s.descends ? shade((k + 1) / count) : stone());
        const px = along === 'x' ? pos + 0.5 : mid;
        const pz = along === 'x' ? mid : pos + 0.5;
        step.position.set(px, s.descends ? y - 0.1 : h / 2, pz);
        step.castShadow = true;
        step.receiveShadow = true;
        group.add(step);
      }
      if (s.descends) {
        // The tunnel the steps vanish into.
        const depth = count * STRAIGHT_DROP + 3;
        const shaft = new THREE.Mesh(new THREE.BoxGeometry(along === 'x' ? count : width, depth, along === 'x' ? width : count), new THREE.MeshBasicMaterial({ color: 0x030203, side: THREE.BackSide }));
        shaft.position.set(along === 'x' ? first + count / 2 : mid, -depth / 2 - 0.02, along === 'x' ? mid : first + count / 2);
        group.add(shaft);
      }
      void len;
    }
  }
  return group;
}

/** A secret door's view: the cracked wall and the glint that gives it away. */
export interface SecretDoorView {
  root: THREE.Group;
  glint: THREE.Sprite;
  x: number;
  y: number;
}

let glintTex: THREE.Texture | null = null;
function glintTexture(): THREE.Texture {
  if (glintTex) return glintTex;
  const c = document.createElement('canvas');
  c.width = c.height = 64;
  const g = c.getContext('2d')!;
  const grad = g.createRadialGradient(32, 32, 0, 32, 32, 32);
  grad.addColorStop(0, 'rgba(255,250,220,1)');
  grad.addColorStop(0.2, 'rgba(255,220,140,0.7)');
  grad.addColorStop(1, 'rgba(255,200,80,0)');
  g.fillStyle = grad;
  g.fillRect(0, 0, 64, 64);
  g.strokeStyle = 'rgba(255,255,240,0.9)';
  g.lineWidth = 2;
  g.beginPath();
  g.moveTo(32, 6);
  g.lineTo(32, 58);
  g.moveTo(6, 32);
  g.lineTo(58, 32);
  g.stroke();
  glintTex = new THREE.CanvasTexture(c);
  glintTex.colorSpace = THREE.SRGBColorSpace;
  return glintTex;
}

export function buildSecretDoors(map: CastleMap): SecretDoorView[] {
  return map.secretDoors.map((d) => {
    const root = new THREE.Group();
    const xs = d.tiles.map((p) => p.x);
    const ys = d.tiles.map((p) => p.y);
    const x = (Math.min(...xs) + Math.max(...xs) + 1) / 2;
    const y = (Math.min(...ys) + Math.max(...ys) + 1) / 2;
    root.position.set(x, 0, y);
    // Wall runs across the doorway: along x for a north/south door.
    if (!d.alongX) root.rotation.y = Math.PI / 2;
    const height = 1.45;
    const kit = assets.ready ? clonePiece('wall_cracked') : null;
    if (kit) {
      for (const side of [-1, 1]) {
        const w = side < 0 ? kit : clonePiece('wall_cracked')!;
        w.scale.set(0.5, height / 4, 0.5);
        w.position.set(0, 0, side * 0.75);
        w.rotation.y = side < 0 ? Math.PI : 0;
        w.traverse((o) => {
          if (o instanceof THREE.Mesh) {
            o.castShadow = true;
            o.receiveShadow = true;
          }
        });
        root.add(w);
      }
      const core = new THREE.Mesh(new THREE.BoxGeometry(2, height, 1), new THREE.MeshStandardMaterial({ color: 0x2a221c, roughness: 1 }));
      core.position.y = height / 2;
      root.add(core);
    } else {
      const block = new THREE.Mesh(new THREE.BoxGeometry(2, height, 2), new THREE.MeshStandardMaterial({ color: 0x5a4c40, roughness: 0.95 }));
      block.position.y = height / 2;
      root.add(block);
    }
    // A faint glint on the cracked stones: something is off about this wall.
    const glint = new THREE.Sprite(new THREE.SpriteMaterial({ map: glintTexture(), color: 0xffe2a0, blending: THREE.AdditiveBlending, depthWrite: false, transparent: true, opacity: 0 }));
    glint.scale.setScalar(0.8);
    glint.position.set(0.3, 0.9, 0);
    root.add(glint);
    return { root, glint, x, y };
  });
}

/** True for tiles the level draws as a hole (pits and stair wells). */
export function isHole(t: number | undefined): boolean {
  return t === Tile.Pit || t === Tile.Stair;
}
