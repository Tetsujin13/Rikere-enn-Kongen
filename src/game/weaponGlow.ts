// Forged weapons glow in their rarity's colour (M25); masterworks sparkle.

import * as THREE from 'three';
import type { Loadout } from '../core/hero/hero';
import type { HeroModel } from './models';

const RARITY_HEX: Record<string, number> = { uncommon: 0x6fd36b, rare: 0x5aa8ff, epic: 0xc77dff, legendary: 0xffb340 };
const STRENGTH: Record<string, number> = { uncommon: 0.35, rare: 0.6, epic: 0.9, legendary: 1.3 };

let glowTex: THREE.Texture | null = null;
function glowTexture(): THREE.Texture {
  if (glowTex) return glowTex;
  const c = document.createElement('canvas');
  c.width = c.height = 64;
  const g = c.getContext('2d') as CanvasRenderingContext2D;
  const grad = g.createRadialGradient(32, 32, 0, 32, 32, 32);
  grad.addColorStop(0, 'rgba(255,255,255,1)');
  grad.addColorStop(0.35, 'rgba(255,255,255,0.45)');
  grad.addColorStop(1, 'rgba(255,255,255,0)');
  g.fillStyle = grad;
  g.fillRect(0, 0, 64, 64);
  glowTex = new THREE.CanvasTexture(c);
  return glowTex;
}

/** Makes the hero's weapon glow; returns a function to animate the pulse (call every frame). */
export function applyWeaponGlow(model: HeroModel, glow: Loadout['weaponGlow']): ((t: number) => void) | null {
  const held = model.actor?.held ?? [];
  if (!glow || held.length === 0) return null;
  const color = new THREE.Color(RARITY_HEX[glow.rarity] ?? 0xffffff);
  const strength = (STRENGTH[glow.rarity] ?? 0.3) * (glow.masterwork ? 1.35 : 1);
  const mats: THREE.MeshStandardMaterial[] = [];
  const sprites: THREE.Sprite[] = [];
  for (const w of held) {
    w.traverse((o) => {
      if (o instanceof THREE.Mesh && o.material instanceof THREE.MeshStandardMaterial) {
        o.material.emissive = color.clone();
        o.material.emissiveIntensity = strength * 0.6;
        o.material.userData.baseEmissive = color.getHex();
        mats.push(o.material);
      }
    });
    // A soft halo around the weapon, brighter for better rarities (sized on the first frame).
    const halo = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTexture(), color, blending: THREE.AdditiveBlending, depthWrite: false, transparent: true, opacity: 0.7 * strength }));
    w.add(halo);
    sprites.push(halo);
  }
  // Masterworks: little sparks that orbit the blade.
  const sparks: THREE.Sprite[] = [];
  if (glow.masterwork && held[0]) {
    for (let i = 0; i < 4; i++) {
      const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTexture(), color: 0xffffff, blending: THREE.AdditiveBlending, depthWrite: false, transparent: true, opacity: 0.9 }));
      held[0].add(s);
      sparks.push(s);
    }
  }
  // Sizes are in world units: the weapon sits inside a scaled character, so divide by its scale.
  let k = 0;
  const tmp = new THREE.Vector3();
  return (t: number) => {
    if (k === 0 && held[0]) {
      held[0].updateWorldMatrix(true, false);
      k = 1 / Math.max(1e-3, held[0].getWorldScale(tmp).x);
      for (const s of sprites) {
        s.scale.setScalar(1.1 * k);
        s.position.set(0, 0.35 * k, 0);
      }
      for (const s of sparks) s.scale.setScalar(0.16 * k);
    }
    const pulse = 0.75 + Math.sin(t * 3.2) * 0.25;
    for (const m of mats) m.emissiveIntensity = strength * 0.5 * pulse;
    for (const s of sprites) s.material.opacity = 0.55 * strength * pulse;
    sparks.forEach((s, i) => {
      const a = t * 2.4 + (i * Math.PI) / 2;
      s.position.set(Math.cos(a) * 0.3 * k, (0.1 + ((t * 0.6 + i * 0.25) % 1) * 0.8) * k, Math.sin(a) * 0.3 * k);
    });
  };
}
