import type { EnemyDef } from '../defs';
import { noSlots } from '../defs';

/** Slow brute: lots of HP, heavy blows, guards often; its one arte launches. */
export const THORNBACK: EnemyDef = {
  id: 'thornback',
  name: 'Thornback',
  role: 'enemy',
  /** Random battle cost: Skitter and Hexmoth are 1; one alone is about as much trouble as two of them (simulated one-on-ones). */
  cost: 2,
  stats: { hp: 900, tp: 0, atk: 110, def: 120, matk: 60, mdef: 90, agl: 70, luck: 80 },
  motion: { walk: 1.6, jumpVy: 0, jumpVx: 0, weight: 1.4 },
  tpOnHit: 0,
  body: { w: 56, h: 110 },
  look: { light: '#9fb67a', dark: '#4f6a34', weapon: 'club', reach: 58, blade: '#b7a98d', spark: '#f08a5d' },
  moves: [
    { id: 'smash', name: 'Thorn Smash', inp: 'Thornback', tier: 0, s: 20, a: 5, r: 26, dmg: 72, stun: 26, kx: 6, ky: 0, tp: 0, box: [10, -104, 86, 84], next: 'smash2', lunge: 1, iron: 75 },
    { id: 'smash2', name: 'Thorn Smash II', inp: 'Thornback', tier: 0, s: 12, a: 5, r: 30, dmg: 59, stun: 26, kx: 7, ky: 0, tp: 0, box: [10, -96, 90, 80], lunge: 2, iron: 30 },
    // Its arte: from neutral, or cancelled into after a Thorn Smash connects.
    { id: 'heave', name: 'Root Heave', inp: 'Thornback', tier: 1, s: 24, a: 6, r: 30, dmg: 59, stun: 30, kx: 2, ky: -11, tp: 0, box: [6, -132, 72, 120], iron: 80 },
    { id: 'stomp', name: 'Thorn Stomp', inp: 'Thornback ↓', tier: 0, s: 22, a: 6, r: 30, dmg: 55, stun: 28, kx: 2, ky: 0, tp: 0, box: [-20, -32, 120, 32], knock: true, iron: 60 },
    { id: 'charge', name: 'Shoulder Charge', inp: 'Thornback →', tier: 0, s: 20, a: 10, r: 26, dmg: 52, stun: 26, kx: 10, ky: 0, tp: 0, box: [10, -100, 56, 80], self: [7, 0], hold: true, iron: 60 },
  ],
  // Up on its attack is the Root Heave too (an arte, so it can't be cancelled into from it).
  slots: { base: { ground: { n: 'smash', up: 'heave', down: 'stomp', side: 'charge' }, air: noSlots() }, arte: { ...noSlots(), n: 'heave' } },
  behaviour: {
    reaction: 16, think: [30, 60], rest: 50,
    weights: { approach: 3, attack: 4, keepAway: 0, wait: 3 },
    preferred: 90, keepDistance: 0, guardChance: 0.25, chainChance: 0.8, arteChance: 0.35, retaliate: 0.35,
  },
};
