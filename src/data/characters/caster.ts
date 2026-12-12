import type { CharacterDef } from '../defs';
import { noSlots } from '../defs';

/**
 * Caster: little HP and ATK, high M.ATK, M.DEF and TP. A short staff chain
 * for when she's rushed (the side strike pushes enemies away to make room);
 * her artes are spells: a startup, a cast she can be hit out of, then the
 * release (data/moves.ts `cast`, `effect`).
 */
export const CASTER: CharacterDef = {
  id: 'caster',
  name: 'Ysolde',
  role: 'caster',
  stats: { hp: 720, tp: 140, atk: 70, def: 75, matk: 135, mdef: 125, agl: 95, luck: 100 },
  motion: { walk: 3.6, jumpVy: -12.5, jumpVx: 3.2, weight: 1 },
  tpOnHit: 3,
  keep: 200,
  body: { w: 36, h: 90 },
  look: { light: '#e6b8ff', dark: '#7a3fb0', weapon: 'staff', reach: 62, blade: '#f3e6ff', spark: '#e6b8ff' },
  moves: [
    // Base attacks: two staff strikes; up is an overhead swing, down a low poke, side a push-away strike.
    { id: 'staff1', name: 'Staff Strike', inp: 'Attack', tier: 0, s: 6, a: 3, r: 13, dmg: 26, stun: 18, kx: 2, ky: 0, tp: 0, box: [10, -80, 62, 30], next: { n: 'staff2', up: 'overhead', down: 'poke' }, lunge: 1, sw: [-1.2, 0.6] },
    { id: 'staff2', name: 'Staff Strike II', inp: 'Attack ×2', tier: 0, s: 6, a: 3, r: 16, dmg: 30, stun: 20, kx: 4, ky: 0, tp: 0, box: [10, -80, 64, 32], lunge: 1.5, sw: [0.6, -1.0] },
    { id: 'overhead', name: 'Overhead Swing', inp: '↑ Attack', tier: 0, s: 8, a: 4, r: 16, dmg: 34, stun: 24, kx: 1.5, ky: -6, tp: 0, box: [4, -132, 62, 100], sw: [-2.2, 0.4] },
    { id: 'poke', name: 'Low Poke', inp: '↓ Attack', tier: 0, s: 6, a: 3, r: 14, dmg: 26, stun: 20, kx: 2, ky: 0, tp: 0, box: [12, -34, 70, 28], lunge: 1, sw: [0.7, 0.7] },
    { id: 'push', name: 'Push Strike', inp: '→ Attack', tier: 0, s: 8, a: 3, r: 18, dmg: 30, stun: 22, kx: 9, ky: 0, tp: 0, box: [10, -80, 66, 40], sw: [0, 0] },
    { id: 'airStaff', name: 'Air Staff', inp: 'Attack in air', tier: 0, s: 5, a: 3, r: 14, dmg: 24, stun: 22, kx: 1, ky: -3, tp: 0, box: [6, -90, 62, 56], hang: true, sw: [-1.0, 0.8] },
    // Spells (base artes): startup, cast, release.
    { id: 'ember', name: 'Ember Bolt', inp: 'Arte', tier: 1, s: 6, cast: 45, a: 2, r: 16, dmg: 60, stun: 24, kx: 3, ky: 0, tp: 8, proj: { speed: 8, h: 64, range: 70, kind: 'orb' } },
    { id: 'frost', name: 'Frost Ring', inp: '↓ Arte', tier: 1, s: 6, cast: 75, a: 4, r: 18, dmg: 40, stun: 30, kx: 1.5, ky: 0, tp: 14, effect: { action: 'damage', shape: 'area', at: 'target', radius: 110, pulses: 2, every: 12 } },
    { id: 'mend', name: 'Mending Light', inp: '↑ Arte', tier: 1, s: 6, cast: 60, a: 2, r: 18, dmg: 0, stun: 0, kx: 0, ky: 0, tp: 12, effect: { action: 'heal', shape: 'single', at: 'ally', power: 260 } },
    { id: 'ward', name: 'Ward Song', inp: '→ Arte', tier: 1, s: 6, cast: 90, a: 2, r: 20, dmg: 0, stun: 0, kx: 0, ky: 0, tp: 16, effect: { action: 'buff', shape: 'area', at: 'self', radius: 260, buff: { stat: 'def', pct: 25, frames: 600 } } },
    { id: 'circle', name: 'Healing Circle', inp: 'Learned', tier: 1, s: 8, cast: 120, a: 2, r: 20, dmg: 0, stun: 0, kx: 0, ky: 0, tp: 24, effect: { action: 'heal', shape: 'area', at: 'ally', radius: 140, power: 140, pulses: 3, every: 30 } },
    { id: 'lance', name: 'Spark Lance', inp: 'Learned', tier: 1, s: 6, cast: 55, a: 2, r: 16, dmg: 75, stun: 26, kx: 2, ky: -4, tp: 12, effect: { action: 'damage', shape: 'single', at: 'target' } },
    // Arcane arte: stars fall on the target's area, four times.
    { id: 'starfall', name: 'Starfall', inp: 'Arcane', tier: 2, s: 10, cast: 110, a: 6, r: 24, dmg: 40, stun: 30, kx: 1, ky: -3, tp: 30, effect: { action: 'damage', shape: 'area', at: 'target', radius: 180, pulses: 4, every: 8 }, crush: true },
  ],
  slots: {
    base: {
      ground: { n: 'staff1', up: 'overhead', down: 'poke', side: 'push' },
      air: { ...noSlots(), n: 'airStaff' },
    },
    arte: { n: 'ember', up: 'mend', down: 'frost', side: 'ward' },
  },
};
