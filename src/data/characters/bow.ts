import type { CharacterDef } from '../defs';

/**
 * Archer: medium HP, quick and lucky, thin armour; fights from range. Base
 * attacks are arrows (two quick shots, then a close kick for when rushed);
 * shots leave on the first active frame and fly on their own, so a base shot
 * can chain or cancel before it lands (Battle.cancelOpen).
 */
export const BOW: CharacterDef = {
  id: 'bow',
  name: 'Wren',
  role: 'bow',
  stats: { hp: 880, tp: 100, atk: 100, def: 80, matk: 70, mdef: 85, agl: 120, luck: 125 },
  motion: { walk: 4, jumpVy: -13.5, jumpVx: 3.4, weight: 0.95 },
  // Two TP per hit: with one she ran dry in 10-25 s against 35-45 for Aldren.
  tpOnHit: 2,
  keep: 170,
  body: { w: 36, h: 90 },
  look: { light: '#ffe08a', dark: '#b07a1e', weapon: 'bow', reach: 44, blade: '#f7ecd0', spark: '#ffe08a' },
  moves: [
    // Base attacks: two quick shots, then a snap kick. Up or down on a later press branches into the angled or low shot.
    { id: 'shot1', name: 'Quick Shot', inp: 'Attack', tier: 0, s: 7, a: 2, r: 17, dmg: 26, stun: 15, kx: 1.5, ky: 0, tp: 0, proj: { speed: 14, range: 22 }, next: { n: 'shot2', up: 'upShot', down: 'lowShot' } },
    { id: 'shot2', name: 'Quick Shot II', inp: 'Attack ×2', tier: 0, s: 7, a: 2, r: 18, dmg: 28, stun: 15, kx: 1.5, ky: 0, tp: 0, proj: { speed: 14, range: 22 }, next: { n: 'kick', up: 'upShot', down: 'lowShot' } },
    { id: 'kick', name: 'Snap Kick', inp: 'Attack ×3', tier: 0, s: 5, a: 3, r: 14, dmg: 40, stun: 22, kx: 5, ky: 0, tp: 0, box: [8, -62, 54, 34], lunge: 1, sw: [0.3, 0.3] },
    // A lob that comes down on the target from above.
    { id: 'upShot', name: 'Arc Shot', inp: '↑ Attack', tier: 0, s: 8, a: 2, r: 15, dmg: 32, stun: 24, kx: 1, ky: -5, tp: 0, proj: { speed: 13, vy: -8, arc: 0.5, h: 74, range: 90 }, sw: [-1.1, -1.1] },
    { id: 'lowShot', name: 'Low Shot', inp: '↓ Attack', tier: 0, s: 6, a: 2, r: 14, dmg: 28, stun: 20, kx: 1.5, ky: 0, tp: 0, proj: { speed: 13, h: 22, range: 22 }, sw: [0.5, 0.5] },
    { id: 'hopShot', name: 'Hop-back Shot', inp: '→ Attack', tier: 0, s: 4, a: 2, r: 16, dmg: 30, stun: 20, kx: 2, ky: 0, tp: 0, self: [-5, -6], proj: { speed: 14, vy: 1.5, range: 22 } },
    { id: 'airShot', name: 'Air Shot', inp: 'Attack in air', tier: 0, s: 4, a: 2, r: 12, dmg: 26, stun: 22, kx: 1, ky: -3, tp: 0, proj: { speed: 13, vy: 3, range: 22 }, hang: true, next: { n: 'airShot2', down: 'plunge' }, sw: [0.25, 0.25] },
    { id: 'airShot2', name: 'Air Shot II', inp: 'Attack ×2 in air', tier: 0, s: 5, a: 2, r: 14, dmg: 28, stun: 22, kx: 1.5, ky: -2, tp: 0, proj: { speed: 13, vy: 3, range: 22 }, hang: true, sw: [0.25, 0.25] },
    { id: 'plunge', name: 'Plunging Shot', inp: '↓ Attack in air', tier: 0, s: 5, a: 2, r: 14, dmg: 30, stun: 22, kx: 1, ky: 0, tp: 0, proj: { speed: 8, vy: 9, range: 40 }, hang: true, sw: [0.9, 0.9] },
    // Base artes
    { id: 'twin', name: 'Twin Shot', inp: 'Arte', tier: 1, s: 8, a: 7, r: 16, dmg: 36, stun: 24, kx: 2.5, ky: 0, tp: 8, proj: { speed: 15, range: 24, count: 2, gap: 6 }, hang: true, air: 'also' },
    { id: 'volley', name: 'Arc Volley', inp: '↑ Arte', tier: 1, s: 12, a: 16, r: 18, dmg: 30, stun: 26, kx: 0.5, ky: 0, tp: 10, proj: { speed: 11, rain: 150, count: 5, gap: 3, range: 50 }, sw: [-1.2, -1.2] },
    { id: 'leg', name: 'Leg Shot', inp: '↓ Arte', tier: 1, s: 9, a: 2, r: 18, dmg: 55, stun: 28, kx: 2, ky: 0, tp: 10, proj: { speed: 15, h: 20, range: 24 }, knock: true, sw: [0.5, 0.5] },
    { id: 'pierce', name: 'Piercing Arrow', inp: '→ Arte', tier: 1, s: 12, a: 2, r: 20, dmg: 65, stun: 26, kx: 3.5, ky: 0, tp: 10, proj: { speed: 18, range: 30, pierce: true } },
    { id: 'dive', name: 'Dive Shot', inp: '↓ Arte in air', tier: 1, s: 6, a: 2, r: 16, dmg: 50, stun: 26, kx: 1, ky: -2, tp: 10, proj: { speed: 10, vy: 10, range: 30 }, hang: true, air: 'jump', sw: [0.8, 0.8] },
    { id: 'backflip', name: 'Backflip Shot', inp: 'Learned', tier: 1, s: 6, a: 8, r: 18, dmg: 40, stun: 24, kx: 2, ky: 0, tp: 10, self: [-6, -9], proj: { speed: 13, vy: 4, range: 24, count: 2, gap: 6 }, sw: [0.4, 0.4] },
    // Arcane arte: a barrage that rains on the target's area.
    { id: 'skyfall', name: 'Skyfall Barrage', inp: 'Arcane', tier: 2, s: 14, a: 30, r: 36, dmg: 22, stun: 28, kx: 0.5, ky: 0, tp: 30, proj: { speed: 13, rain: 220, count: 10, gap: 3, range: 50 }, crush: true, air: 'also', sw: [-1.3, -1.3] },
  ],
  slots: {
    base: {
      ground: { n: 'shot1', up: 'upShot', down: 'lowShot', side: 'hopShot' },
      air: { n: 'airShot', up: null, down: 'plunge', side: null },
    },
    arte: { n: 'twin', up: 'volley', down: 'leg', side: 'pierce' },
  },
};
