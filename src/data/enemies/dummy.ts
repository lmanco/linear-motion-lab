import type { EnemyDef } from '../defs';
import { noSlots } from '../defs';

/**
 * The training dummy. Its swing is ordinary frame data: 27 frames of wind-up
 * (hit it here for a counter hit), 5 active, 29 recovery.
 */
export const DUMMY: EnemyDef = {
  id: 'dummy',
  name: 'Dummy',
  role: 'enemy',
  dummy: true,
  stats: { hp: 1000, tp: 0, atk: 100, def: 100, matk: 100, mdef: 100, agl: 100, luck: 100 },
  motion: { walk: 0, jumpVy: 0, jumpVx: 0, weight: 1 },
  tpOnHit: 0,
  body: { w: 42, h: 94 },
  look: { light: '#f6a47e', dark: '#b8573a', weapon: 'club', reach: 40, blade: '#c9b6a8', spark: '#f08a5d' },
  moves: [
    // Guarding it doesn't lock you in blockstun (bs 0); it just pushes you back.
    { id: 'swing', name: 'Dummy Swing', inp: 'Dummy', tier: 0, s: 27, a: 5, r: 29, dmg: 90, stun: 24, kx: 5, ky: 0, tp: 0, box: [8, -82, 72, 52], stop: 6, bs: 0, bpush: 4 },
  ],
  slots: {
    ground: { base: { ...noSlots(), n: 'swing' }, arte: noSlots(), arcane: null },
    air: { base: noSlots(), arte: noSlots(), arcane: null },
  },
};
