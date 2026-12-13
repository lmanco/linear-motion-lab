import type { EnemyDef } from '../defs';
import { noSlots } from '../defs';

/** Fast striker: little HP, quick jabs, darts in and backs off. */
export const SKITTER: EnemyDef = {
  id: 'skitter',
  name: 'Skitter',
  role: 'enemy',
  /** Random battle cost: Skitter and Hexmoth are 1. */
  cost: 1,
  stats: { hp: 600, tp: 0, atk: 90, def: 80, matk: 60, mdef: 80, agl: 140, luck: 110 },
  motion: { walk: 4.2, jumpVy: 0, jumpVx: 0, weight: 0.8 },
  tpOnHit: 0,
  body: { w: 36, h: 72 },
  look: { light: '#c79bf0', dark: '#6a3ea8', weapon: 'club', reach: 30, blade: '#e2d2f5', spark: '#f08a5d' },
  moves: [
    { id: 'jab', name: 'Skitter Jab', inp: 'Skitter', tier: 0, s: 8, a: 3, r: 14, dmg: 35, stun: 16, kx: 2, ky: 0, tp: 0, box: [8, -62, 52, 30], next: 'jab2' },
    { id: 'jab2', name: 'Skitter Jab II', inp: 'Skitter', tier: 0, s: 8, a: 3, r: 16, dmg: 40, stun: 18, kx: 3.5, ky: 0, tp: 0, box: [8, -62, 56, 30] },
    { id: 'dart', name: 'Dart', inp: 'Skitter →', tier: 0, s: 12, a: 8, r: 20, dmg: 50, stun: 20, kx: 6, ky: 0, tp: 0, box: [8, -62, 48, 34], self: [9, 0], hold: true },
    { id: 'flip', name: 'Flip Kick', inp: 'Skitter ↑', tier: 0, s: 11, a: 4, r: 20, dmg: 40, stun: 22, kx: 1, ky: -10, tp: 0, box: [4, -112, 52, 100] },
    { id: 'rake', name: 'Shin Rake', inp: 'Skitter ↓', tier: 0, s: 10, a: 3, r: 18, dmg: 38, stun: 20, kx: 2, ky: 0, tp: 0, box: [8, -30, 62, 28], knock: true },
  ],
  slots: { base: { ground: { n: 'jab', up: 'flip', down: 'rake', side: 'dart' }, air: noSlots() }, arte: noSlots() },
  behaviour: {
    reaction: 10, think: [24, 48], rest: 40,
    weights: { approach: 3, attack: 3, keepAway: 3, wait: 3 },
    preferred: 70, keepDistance: 120, guardChance: 0.15, chainChance: 0.6, retaliate: 0.35,
  },
};
