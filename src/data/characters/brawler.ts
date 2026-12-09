import type { CharacterDef } from '../defs';
import { noSlots } from '../defs';

/**
 * Brawler: low HP, quick on its feet, fast startup and short reach, and the
 * most TP back per base hit. Four-hit fist chain; up and down branch it.
 * Fist moves use `sw[0]` as the punch angle (0 forward, negative up).
 */
export const BRAWLER: CharacterDef = {
  id: 'brawler',
  name: 'Pell',
  role: 'brawler',
  stats: { hp: 820, tp: 90, atk: 95, def: 85, matk: 50, mdef: 70, agl: 130, luck: 105 },
  motion: { walk: 4.2, jumpVy: -13.5, jumpVx: 3.6, weight: 0.9 },
  tpOnHit: 2,
  body: { w: 38, h: 86 },
  look: { light: '#8ff0d2', dark: '#1d8a70', weapon: 'fist', reach: 30, blade: '#e8fff7', spark: '#8ff0d2' },
  moves: [
    // Base attacks: jab, jab, hook, straight. Up or down on any press after the first branches into the uppercut or low kick.
    { id: 'jab1', name: 'Jab', inp: 'Attack', tier: 0, s: 3, a: 2, r: 10, dmg: 28, stun: 18, kx: 1.5, ky: 0, tp: 0, box: [12, -78, 46, 30], next: { n: 'jab2', up: 'upper', down: 'lowKick' }, lunge: 1.5, sw: [-0.1, 0] },
    { id: 'jab2', name: 'Jab II', inp: 'Attack ×2', tier: 0, s: 4, a: 2, r: 10, dmg: 30, stun: 18, kx: 1.5, ky: 0, tp: 0, box: [12, -78, 46, 30], next: { n: 'hook', up: 'upper', down: 'lowKick' }, lunge: 1.5, sw: [0, 0] },
    { id: 'hook', name: 'Hook', inp: 'Attack ×3', tier: 0, s: 5, a: 3, r: 12, dmg: 36, stun: 20, kx: 2, ky: 0, tp: 0, box: [10, -84, 50, 36], next: { n: 'straight', up: 'upper', down: 'lowKick' }, lunge: 2, sw: [-0.4, 0.2] },
    { id: 'straight', name: 'Straight', inp: 'Attack ×4', tier: 0, s: 6, a: 3, r: 16, dmg: 48, stun: 24, kx: 4.5, ky: 0, tp: 0, box: [12, -76, 58, 28], lunge: 3.5, sw: [0, 0] },
    { id: 'upper', name: 'Uppercut', inp: '↑ Attack', tier: 0, s: 5, a: 4, r: 16, dmg: 40, stun: 24, kx: 1, ky: -9, tp: 0, box: [4, -130, 48, 96], lunge: 1, sw: [-1.3, -1.3] },
    { id: 'lowKick', name: 'Low Kick', inp: '↓ Attack', tier: 0, s: 6, a: 3, r: 16, dmg: 38, stun: 22, kx: 2.5, ky: 0, tp: 0, box: [10, -30, 62, 30], lunge: 1.5, knock: true, sw: [0.9, 0.9] },
    { id: 'dashPunch', name: 'Dashing Punch', inp: '→ Attack', tier: 0, s: 7, a: 5, r: 16, dmg: 42, stun: 22, kx: 3.5, ky: 0, tp: 0, box: [12, -76, 48, 30], self: [8, 0], hold: true, next: { n: 'jab2', up: 'upper', down: 'lowKick' }, sw: [0, 0] },
    { id: 'air1', name: 'Air Jab', inp: 'Attack in air', tier: 0, s: 3, a: 3, r: 10, dmg: 26, stun: 22, kx: 1, ky: -4, tp: 0, box: [6, -86, 52, 50], next: { n: 'air2', down: 'stomp' }, hang: true, sw: [0, 0] },
    { id: 'air2', name: 'Air Hook', inp: 'Attack ×2 in air', tier: 0, s: 4, a: 3, r: 12, dmg: 30, stun: 24, kx: 1.5, ky: -3, tp: 0, box: [6, -88, 54, 54], hang: true, sw: [-0.3, 0] },
    { id: 'stomp', name: 'Stomp', inp: '↓ Attack in air', tier: 0, s: 4, a: 4, r: 12, dmg: 32, stun: 24, kx: 1, ky: -2, tp: 0, box: [0, -50, 52, 56], hang: true, sw: [1.2, 1.2] },
    // Base artes
    { id: 'palm', name: 'Palm Burst', inp: 'Arte', tier: 1, s: 8, a: 3, r: 18, dmg: 70, stun: 28, kx: 7, ky: 0, tp: 8, box: [10, -92, 66, 66], hang: true, sw: [0, 0] },
    { id: 'knee', name: 'Rising Knee', inp: '↑ Arte', tier: 1, s: 6, a: 8, r: 20, dmg: 75, stun: 32, kx: 1, ky: -13, tp: 10, box: [2, -120, 50, 110], self: [2, -10], sw: [-1.2, -1.2] },
    { id: 'sweep', name: 'Sweep Kick', inp: '↓ Arte', tier: 1, s: 8, a: 4, r: 18, dmg: 65, stun: 26, kx: 3, ky: 0, tp: 10, box: [8, -30, 82, 30], knock: true, sw: [1, 1] },
    { id: 'elbow', name: 'Dash Elbow', inp: '→ Arte', tier: 1, s: 7, a: 10, r: 16, dmg: 60, stun: 26, kx: 4, ky: 0, tp: 10, box: [12, -82, 46, 40], self: [11, 0], hold: true, sw: [-0.2, -0.2] },
    { id: 'dropKnee', name: 'Drop Knee', inp: '↓ Arte in air', tier: 1, s: 5, a: 24, r: 14, dmg: 65, stun: 30, kx: 2, ky: -5, tp: 10, box: [-4, -52, 56, 58], self: [5, 13], land: true, sw: [1.1, 1.1] },
    // Arcane arte: a flurry that ends in a launching blow.
    { id: 'sparrows', name: 'Thousand Sparrows', inp: 'Arcane', tier: 2, s: 10, a: 30, r: 26, dmg: 24, stun: 28, kx: 1, ky: 0, tp: 20, box: [8, -112, 92, 102], every: 3, fin: [7, -10], crush: true, hang: true, sw: [0, 0] },
  ],
  slots: {
    ground: {
      base: { n: 'jab1', up: 'upper', down: 'lowKick', side: 'dashPunch' },
      arte: { n: 'palm', up: 'knee', down: 'sweep', side: 'elbow' },
      arcane: 'sparrows',
    },
    air: {
      base: { ...noSlots(), n: 'air1', down: 'stomp' },
      arte: { ...noSlots(), n: 'palm', down: 'dropKnee' },
      arcane: 'sparrows',
    },
  },
};
