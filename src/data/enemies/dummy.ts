import type { EnemyDef } from '../defs';
import { noSlots } from '../defs';

/**
 * The dummy: an enemy like any other, just a heavy one that can't walk and
 * has a single slow swing (27 frames of wind-up: hit it then for a counter
 * hit, 5 active, 29 recovery). Its own AI swings back when you stay close.
 * Combos on it don't decay (its `decay`), so long strings can be practised.
 */
export const DUMMY: EnemyDef = {
  id: 'dummy',
  name: 'Dummy',
  role: 'enemy',
  stats: { hp: 1000, tp: 0, atk: 100, def: 100, matk: 100, mdef: 100, agl: 100, luck: 100 },
  motion: { walk: 0, jumpVy: 0, jumpVx: 0, weight: 1.2 },
  tpOnHit: 0,
  body: { w: 50, h: 100 },
  look: { light: '#f6a47e', dark: '#b8573a', weapon: 'club', reach: 40, blade: '#c9b6a8', spark: '#f08a5d' },
  moves: [
    // Guarding it doesn't lock you in blockstun (bs 0); it just pushes you back.
    { id: 'swing', name: 'Dummy Swing', inp: 'Dummy', tier: 0, s: 27, a: 5, r: 29, dmg: 90, stun: 24, kx: 5, ky: 0, tp: 0, box: [8, -82, 72, 52], stop: 6, bs: 0, bpush: 4 },
    // One of each kind of hit, all slow and readable: a launcher, a knockdown, a big knockback.
    { id: 'upSwing', name: 'Dummy Uppercut', inp: 'Dummy ↑', tier: 0, s: 26, a: 5, r: 30, dmg: 80, stun: 26, kx: 1.5, ky: -11, tp: 0, box: [6, -124, 62, 112], bs: 0, bpush: 3 },
    { id: 'sweep', name: 'Dummy Sweep', inp: 'Dummy ↓', tier: 0, s: 24, a: 5, r: 30, dmg: 70, stun: 24, kx: 2, ky: 0, tp: 0, box: [8, -32, 86, 32], knock: true, bs: 0, bpush: 3 },
    { id: 'shove', name: 'Dummy Shove', inp: 'Dummy →', tier: 0, s: 28, a: 6, r: 30, dmg: 70, stun: 26, kx: 11, ky: 0, tp: 0, box: [8, -90, 74, 64], bs: 0, bpush: 7 },
  ],
  slots: { base: { ground: { n: 'swing', up: 'upSwing', down: 'sweep', side: 'shove' }, air: noSlots() }, arte: noSlots() },
  decay: { from: 999, per: 0, min: 1 },
  behaviour: {
    reaction: 20, think: [50, 90], rest: 50,
    weights: { approach: 0, attack: 1, keepAway: 0, wait: 1 },
    preferred: 0, keepDistance: 0, guardChance: 0, chainChance: 0, retaliate: 0.3,
  },
};
