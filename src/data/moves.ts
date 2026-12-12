/**
 * The Move type and helpers. The moves themselves live in each character's
 * or enemy's data file (data/characters, data/enemies).
 *
 * All timings are in frames at 60 fps. Distances are in arena pixels
 * (the arena is 960x540, the floor is at y = 430). Hitbox offsets are
 * relative to the attacker's feet, mirrored by facing: x grows forward,
 * y is negative upward.
 */

import type { Dir } from './defs';

/** 0 = base attack, 1 = base arte, 2 = arcane arte. Cancels must go up a tier. */
export type Tier = 0 | 1 | 2;

/** [forward offset, vertical offset, width, height] */
export type Box = [ox: number, oy: number, w: number, h: number];

export interface Move {
  /** Namespaced once loaded: 'sword.base1'. Local ('base1') inside a data file. */
  id: string;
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
  /** Base damage; dealt as dmg × attacker ATK / defender DEF. */
  dmg: number;
  /** Frames the target is stuck in hitstun (on the ground). */
  stun: number;
  /** Knockback applied to the target: x is forward, negative y launches. */
  kx: number;
  ky: number;
  /** TP cost. */
  tp: number;
  box?: Box;
  /**
   * The move a further base-attack press chains into (same character): one id,
   * or one per held direction (a missing direction falls back to neutral).
   */
  next?: string | Partial<Record<Dir, string>>;
  /** Forward step on the first active frame (grounded only). */
  lunge?: number;
  /** Hover in the air during startup and active frames. */
  hang?: boolean;
  /** Fires a projectile instead of using a hitbox: a speed (a wave), or arrows (see ProjDef). */
  proj?: number | ProjDef;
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
  /** Knocks a grounded target straight down (ends the combo). */
  knock?: boolean;
  /** Breaks guard (and ironstance). */
  crush?: boolean;
  /**
   * Ironstance: stance points during startup and active frames. A hit that
   * deals less damage than what's left is absorbed (the damage still lands)
   * and costs that much; a bigger one breaks the stance and staggers.
   */
  iron?: number;
  /**
   * Where an arte is done: on the ground (default; pressed in the air it
   * doesn't come out), in the air ('jump': used from the ground, you hop up
   * and do it), or either ('also'). Base attacks have separate air slots
   * instead.
   */
  air?: 'jump' | 'also';
  /** Hitstop on hit, overriding the damage-scaled default. */
  stop?: number;
  /** Blockstun on the guarding target; default 60 % of stun. 0 leaves it free to act. */
  bs?: number;
  /** Pushback on the guarding target; default 1.3 × kx. */
  bpush?: number;
  /** Render hint: sword swing arc in radians [start, end]. 0 = forward, negative = up. */
  sw?: [number, number];
  /** Render hint: full spinning swing while active. */
  spin?: boolean;
}

/**
 * Projectiles beyond a plain wave: angled shots, piercing, volleys and arrows
 * raining on the target's area. Shots leave on the first active frame and
 * every `gap` frames after, so the active phase must be long enough for them.
 */
export interface ProjDef {
  /** Forward speed per frame; for rain, the fall speed. */
  speed: number;
  /** Vertical speed per frame (negative rises): an angled shot. */
  vy?: number;
  /** Launch height above the feet (default 60). */
  h?: number;
  /** Frames it flies (default 70). */
  range?: number;
  /** Passes through, hitting each fighter once. */
  pierce?: boolean;
  /** Shots fired (default 1), one every `gap` frames (default 6). */
  count?: number;
  gap?: number;
  /** Falls on the target's area from above instead, spread across this many pixels. */
  rain?: number;
  /** Render hint (default 'arrow'; a plain speed is a 'wave'). */
  kind?: 'wave' | 'arrow';
}

/** A move's projectile as a ProjDef, if it fires one. */
export const projOf = (m: Move): ProjDef | undefined => (typeof m.proj === 'number' ? { speed: m.proj, kind: 'wave' } : m.proj);

export type MoveTable = Record<string, Move>;

/** Fields the move table in the page lets you edit. */
export const EDITABLE = ['s', 'a', 'r', 'dmg', 'stun', 'tp'] as const;
export type EditableKey = (typeof EDITABLE)[number];
export const minFor = (k: EditableKey): number => (k === 's' || k === 'a' ? 1 : 0);

export const TIER_NAMES = ['Base attack', 'Base arte', 'Arcane arte'] as const;

/** The chain follow-up for a held direction, if any. */
export function nextOf(m: Move, dir: Dir): string | undefined {
  if (!m.next) return undefined;
  return typeof m.next === 'string' ? m.next : m.next[dir] ?? m.next.n;
}

/**
 * Roughly how far in front of the attacker's centre a move can hit a body's
 * centre: hitbox reach, plus the distance a lunge or dash covers, plus half a
 * body. Used by AI (and later semi-auto) to judge range.
 */
export function reachOf(m: Move): number {
  const p = projOf(m);
  if (p) return p.rain ? 520 : Math.min(600, p.speed * (p.range ?? 70));
  const box = m.box ? m.box[0] + m.box[2] : 0;
  const lunge = m.lunge ? m.lunge * 1.6 * 4 : 0;
  const dash = m.self && m.hold ? m.self[0] * m.a : m.self ? m.self[0] * 4 : 0;
  return box + lunge + dash + 20;
}

/** Whether an arte can be used in the air (air true) or on the ground (always: air artes hop first). */
export const usableIn = (m: Move, air: boolean): boolean => !air || !!m.air;

export type Phase = 's' | 'a' | 'r';
export const phaseOf = (m: Move, f: number): Phase => (f <= m.s ? 's' : f <= m.s + m.a ? 'a' : 'r');
export const totalFrames = (m: Move): number => m.s + m.a + m.r;
