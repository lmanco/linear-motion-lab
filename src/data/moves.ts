/**
 * Frame data for every move. This is the file you tune.
 *
 * All timings are in frames at 60 fps. Distances are in arena pixels
 * (the arena is 960x540, the floor is at y = 430). Hitbox offsets are
 * relative to the attacker's feet, mirrored by facing: x grows forward,
 * y is negative upward.
 */

export type MoveId =
  | 'base1' | 'base2' | 'base3'
  | 'air1' | 'air2'
  | 'fang' | 'gale' | 'rush' | 'talon'
  | 'storm';

/** 0 = base attack, 1 = arte, 2 = arcane arte. Cancels must go up a tier. */
export type Tier = 0 | 1 | 2;

/** [forward offset, vertical offset, width, height] */
export type Box = [ox: number, oy: number, w: number, h: number];

export interface Move {
  id: MoveId;
  name: string;
  /** How the move is entered, for display. */
  inp: string;
  tier: Tier;
  /** Startup frames before the hitbox appears. */
  s: number;
  /** Active frames the hitbox is out. */
  a: number;
  /** Recovery frames after the hitbox goes away. */
  r: number;
  dmg: number;
  /** Frames the target is stuck in hitstun (on the ground). */
  stun: number;
  /** Knockback applied to the target: x is forward, negative y launches. */
  kx: number;
  ky: number;
  /** TP cost. */
  tp: number;
  box?: Box;
  /** The move a further base-attack press chains into. */
  next?: MoveId;
  /** Forward step on the first active frame (grounded only). */
  lunge?: number;
  /** Hover in the air during startup and active frames. */
  hang?: boolean;
  /** Fires a projectile at this speed instead of using a hitbox. */
  proj?: number;
  /** Velocity the attacker gets on the first active frame: [forward, vertical]. */
  self?: [number, number];
  /** Keep the self velocity for every active frame (dashing moves). */
  hold?: boolean;
  /** Multi-hit: can hit again every N frames while active. */
  every?: number;
  /** Active frames last until the attacker lands (dive moves). */
  land?: boolean;
  /** Knockback for the final hit of a multi-hit move. */
  fin?: [number, number];
  /** Breaks guard. */
  crush?: boolean;
  /** Sword swing arc for rendering, in radians: [start, end]. 0 = forward, negative = up. */
  sw?: [number, number];
}

export type MoveTable = Record<MoveId, Move>;

export const DEFAULT_MOVES: readonly Move[] = [
  { id: 'base1', name: 'Slash', inp: 'J', tier: 0, s: 5, a: 3, r: 12, dmg: 40, stun: 20, kx: 2, ky: 0, tp: 0, box: [14, -80, 62, 46], next: 'base2', lunge: 2 },
  { id: 'base2', name: 'Slash II', inp: 'J J', tier: 0, s: 6, a: 3, r: 13, dmg: 45, stun: 20, kx: 2.5, ky: 0, tp: 0, box: [14, -72, 64, 42], next: 'base3', lunge: 2.5, sw: [0.9, -1.2] },
  { id: 'base3', name: 'Thrust', inp: 'J J J', tier: 0, s: 7, a: 4, r: 16, dmg: 60, stun: 24, kx: 5, ky: 0, tp: 0, box: [14, -62, 80, 26], lunge: 4, sw: [0, 0] },
  { id: 'air1', name: 'Air Slash', inp: 'J in air', tier: 0, s: 4, a: 3, r: 12, dmg: 35, stun: 22, kx: 1.5, ky: -4, tp: 0, box: [6, -88, 66, 60], next: 'air2', hang: true },
  { id: 'air2', name: 'Air Slash II', inp: 'J J in air', tier: 0, s: 5, a: 3, r: 14, dmg: 40, stun: 24, kx: 2, ky: -3, tp: 0, box: [6, -84, 68, 64], hang: true, sw: [0.9, -1.2] },
  { id: 'fang', name: 'Fang Wave', inp: 'K', tier: 1, s: 10, a: 2, r: 18, dmg: 70, stun: 26, kx: 3, ky: 0, tp: 8, proj: 9, hang: true, sw: [-1.6, 1] },
  { id: 'gale', name: 'Rising Gale', inp: '↑ K', tier: 1, s: 8, a: 8, r: 20, dmg: 80, stun: 32, kx: 1, ky: -12.5, tp: 10, box: [4, -118, 60, 118], self: [1, -9.5], sw: [1, -1.7] },
  { id: 'rush', name: 'Piercing Rush', inp: '↓ K', tier: 1, s: 9, a: 12, r: 16, dmg: 28, stun: 22, kx: 3, ky: 0, tp: 10, box: [10, -72, 58, 42], every: 4, self: [10, 0], hold: true, sw: [0, 0] },
  { id: 'talon', name: 'Falling Talon', inp: '↓ K in air', tier: 1, s: 6, a: 24, r: 14, dmg: 70, stun: 30, kx: 2, ky: -5, tp: 10, box: [-6, -56, 66, 62], self: [4, 14], land: true, sw: [0.6, 1.3] },
  { id: 'storm', name: 'Crescent Storm', inp: 'U after an arte', tier: 2, s: 12, a: 18, r: 28, dmg: 40, stun: 30, kx: 1.5, ky: -6, tp: 20, box: [-70, -175, 200, 175], every: 5, fin: [8, -9], crush: true, hang: true },
];

/** Fields the move table in the page lets you edit. */
export const EDITABLE = ['s', 'a', 'r', 'dmg', 'stun', 'tp'] as const;
export type EditableKey = (typeof EDITABLE)[number];
export const minFor = (k: EditableKey): number => (k === 's' || k === 'a' ? 1 : 0);

export const TIER_NAMES = ['Base', 'Arte', 'Arcane'] as const;

export type Phase = 's' | 'a' | 'r';
export const phaseOf = (m: Move, f: number): Phase => (f <= m.s ? 's' : f <= m.s + m.a ? 'a' : 'r');
export const totalFrames = (m: Move): number => m.s + m.a + m.r;
