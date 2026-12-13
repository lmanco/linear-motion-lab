import type { EnemyDef } from '../defs';
import { noSlots } from '../defs';

/**
 * Caster: keeps its distance, casts a slow bolt and a pool that pulses at
 * its target. Same spell code as the party: hit it during a cast to break it.
 */
export const HEXMOTH: EnemyDef = {
  id: 'hexmoth',
  name: 'Hexmoth',
  role: 'enemy',
  /** Random battle cost: Skitter and Hexmoth are 1. */
  cost: 1,
  stats: { hp: 700, tp: 0, atk: 80, def: 70, matk: 110, mdef: 120, agl: 100, luck: 100 },
  motion: { walk: 3.2, jumpVy: 0, jumpVx: 0, weight: 0.9 },
  tpOnHit: 0,
  body: { w: 40, h: 80 },
  look: { light: '#f5a9cf', dark: '#8a3a6a', weapon: 'staff', reach: 48, blade: '#ffd9ec', spark: '#f08a5d' },
  moves: [
    { id: 'swipe', name: 'Wing Swipe', inp: 'Hexmoth', tier: 0, s: 9, a: 3, r: 16, dmg: 32, stun: 18, kx: 5, ky: 0, tp: 0, box: [8, -70, 56, 36], sw: [-0.8, 0.6] },
    { id: 'gust', name: 'Updraft', inp: 'Hexmoth ↑', tier: 0, s: 14, a: 4, r: 20, dmg: 40, stun: 24, kx: 1, ky: -9, tp: 0, box: [6, -112, 58, 100] },
    { id: 'dust', name: 'Dust Sweep', inp: 'Hexmoth ↓', tier: 0, s: 12, a: 4, r: 20, dmg: 36, stun: 22, kx: 2, ky: 0, tp: 0, box: [8, -30, 64, 30], knock: true },
    { id: 'buffet', name: 'Wing Buffet', inp: 'Hexmoth →', tier: 0, s: 14, a: 5, r: 22, dmg: 40, stun: 24, kx: 9, ky: 0, tp: 0, box: [8, -80, 60, 50] },
    { id: 'bolt', name: 'Hex Bolt', inp: 'Hexmoth', tier: 1, s: 8, cast: 60, a: 2, r: 22, dmg: 55, stun: 22, kx: 3, ky: 0, tp: 0, proj: { speed: 7, h: 60, range: 80, kind: 'orb' } },
    { id: 'gloom', name: 'Gloom Pool', inp: 'Hexmoth', tier: 1, s: 8, cast: 100, a: 2, r: 26, dmg: 30, stun: 24, kx: 1, ky: 0, tp: 0, effect: { action: 'damage', shape: 'area', at: 'target', radius: 90, pulses: 3, every: 16 } },
  ],
  slots: { base: { ground: { n: 'swipe', up: 'gust', down: 'dust', side: 'buffet' }, air: noSlots() }, arte: { ...noSlots(), n: 'bolt', side: 'gloom' } },
  behaviour: {
    reaction: 14, think: [30, 60], rest: 50,
    weights: { approach: 1, attack: 3, keepAway: 4, wait: 2 },
    preferred: 320, keepDistance: 220, guardChance: 0.05, chainChance: 0.3, retaliate: 0.2,
  },
};
