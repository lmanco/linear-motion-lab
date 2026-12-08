import type { CharacterDef } from '../defs';
import { noSlots } from '../defs';

/** Sword fighter: balanced, the original lab moveset. */
export const SWORD: CharacterDef = {
  id: 'sword',
  name: 'Aldren',
  role: 'sword',
  stats: { hp: 1000, tp: 100, atk: 100, def: 100, matk: 60, mdef: 80, agl: 100, luck: 100 },
  motion: { walk: 3.4, jumpVy: -13, jumpVx: 3, weight: 1 },
  tpOnHit: 1,
  body: { w: 42, h: 94 },
  look: { light: '#8fcaff', dark: '#2f6fc0', weapon: 'sword', reach: 54, blade: '#e6ecff' },
  moves: [
    { id: 'base1', name: 'Slash', inp: 'Attack', tier: 0, s: 5, a: 3, r: 12, dmg: 40, stun: 20, kx: 2, ky: 0, tp: 0, box: [14, -80, 62, 46], next: 'base2', lunge: 2 },
    { id: 'base2', name: 'Slash II', inp: 'Attack ×2', tier: 0, s: 6, a: 3, r: 13, dmg: 45, stun: 20, kx: 2.5, ky: 0, tp: 0, box: [14, -72, 64, 42], next: 'base3', lunge: 2.5, sw: [0.9, -1.2] },
    { id: 'base3', name: 'Thrust', inp: 'Attack ×3', tier: 0, s: 7, a: 4, r: 16, dmg: 60, stun: 24, kx: 5, ky: 0, tp: 0, box: [14, -62, 80, 26], lunge: 4, sw: [0, 0] },
    { id: 'air1', name: 'Air Slash', inp: 'Attack in air', tier: 0, s: 4, a: 3, r: 12, dmg: 35, stun: 22, kx: 1.5, ky: -4, tp: 0, box: [6, -88, 66, 60], next: 'air2', hang: true },
    { id: 'air2', name: 'Air Slash II', inp: 'Attack ×2 in air', tier: 0, s: 5, a: 3, r: 14, dmg: 40, stun: 24, kx: 2, ky: -3, tp: 0, box: [6, -84, 68, 64], hang: true, sw: [0.9, -1.2] },
    { id: 'fang', name: 'Fang Wave', inp: 'Arte', tier: 1, s: 10, a: 2, r: 18, dmg: 70, stun: 26, kx: 3, ky: 0, tp: 8, proj: 9, hang: true, sw: [-1.6, 1] },
    { id: 'gale', name: 'Rising Gale', inp: '↑ Arte', tier: 1, s: 8, a: 8, r: 20, dmg: 80, stun: 32, kx: 1, ky: -12.5, tp: 10, box: [4, -118, 60, 118], self: [1, -9.5], sw: [1, -1.7] },
    { id: 'rush', name: 'Piercing Rush', inp: '↓ Arte', tier: 1, s: 9, a: 12, r: 16, dmg: 28, stun: 22, kx: 3, ky: 0, tp: 10, box: [10, -72, 58, 42], every: 4, self: [10, 0], hold: true, sw: [0, 0] },
    { id: 'talon', name: 'Falling Talon', inp: '↓ Arte in air', tier: 1, s: 6, a: 24, r: 14, dmg: 70, stun: 30, kx: 2, ky: -5, tp: 10, box: [-6, -56, 66, 62], self: [4, 14], land: true, sw: [0.6, 1.3] },
    { id: 'storm', name: 'Crescent Storm', inp: 'Arcane after an arte', tier: 2, s: 12, a: 18, r: 28, dmg: 40, stun: 30, kx: 1.5, ky: -6, tp: 20, box: [-70, -175, 200, 175], every: 5, fin: [8, -9], crush: true, hang: true, spin: true },
  ],
  slots: {
    ground: {
      base: { ...noSlots(), n: 'base1' },
      arte: { ...noSlots(), n: 'fang', up: 'gale', down: 'rush' },
      arcane: 'storm',
    },
    air: {
      base: { ...noSlots(), n: 'air1' },
      arte: { ...noSlots(), n: 'fang', down: 'talon' },
      arcane: 'storm',
    },
  },
};
