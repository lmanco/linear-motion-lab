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
import { feel } from '../engine/feel';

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
  /**
   * A spell's cast phase in frames, between startup and release: the cast circle and
   * bar show, guarding isn't possible, and a hit (not a guarded one) breaks
   * it (TP already spent is lost). Spells deal M.ATK against M.DEF.
   */
  cast?: number;
  /** What a spell does on release, besides a projectile (`proj`): see EffectDef. */
  effect?: EffectDef;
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
  /**
   * A lob: gravity per frame on the shot. It leaves at `vy` (negative) and
   * its forward speed is set so it comes down on the target (at most `speed`;
   * 260 px ahead with no target).
   */
  arc?: number;
  /** Render hint (default 'arrow'; a plain speed is a 'wave'; 'orb' for spells). */
  kind?: 'wave' | 'arrow' | 'orb';
}

export type Stat = 'atk' | 'def' | 'matk' | 'mdef';

/**
 * A spell's effect: an action over a shape. Damage uses the move's own
 * frame data (dmg, stun, knockback) against opponents; heal and buff reach
 * allies. A projectile spell uses `proj` instead.
 */
export interface EffectDef {
  action: 'damage' | 'heal' | 'buff';
  /** single: one fighter; area: everyone on the affected side within `radius`. */
  shape: 'single' | 'area';
  /**
   * Who it's on, or where an area is centred: the caster, its target, or the
   * ally with the lowest HP ratio (default: target for damage, ally otherwise).
   */
  at?: 'self' | 'target' | 'ally';
  radius?: number;
  /** Heal: HP restored at M.ATK 100 (scaled by the caster's M.ATK). */
  power?: number;
  /** Buff: a stat raised by pct percent for this many frames. */
  buff?: { stat: Stat; pct: number; frames: number };
  /** Areas: how many times they take effect (default 1), every this many frames. */
  pulses?: number;
  every?: number;
}

/** A move's projectile as a ProjDef, if it fires one. */
export const projOf = (m: Move): ProjDef | undefined => (typeof m.proj === 'number' ? { speed: m.proj, kind: 'wave' } : m.proj);

export type MoveTable = Record<string, Move>;

/** Fields the move table in the page lets you edit. */
/** 'cast' only for spells (moves that have one): it's left out of the others. */
export const EDITABLE = ['s', 'cast', 'a', 'r', 'dmg', 'stun', 'tp', 'range'] as const;
export type EditableKey = (typeof EDITABLE)[number];
export const minFor = (k: EditableKey): number => (k === 's' || k === 'a' || k === 'cast' || k === 'range' ? 1 : 0);

/** Frames a projectile flies when its data gives no range. */
export const PROJ_RANGE = 70;

/** An editable value of a move: its own field, or for range its projectile's flight frames (undefined: the move doesn't have it). */
export function editGet(m: Move, k: EditableKey): number | undefined {
  if (k !== 'range') return m[k];
  const p = projOf(m);
  return p ? (p.range ?? PROJ_RANGE) : undefined;
}

/** Sets an editable value (range gets a new projectile object, so the defaults stay untouched). */
export function editSet(m: Move, k: EditableKey, v: number): void {
  if (k !== 'range') m[k] = v;
  else {
    const p = projOf(m);
    if (p) m.proj = { ...p, range: v };
  }
}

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
  const e = m.effect;
  // Heals and buffs aren't aimed at the target: cast from anywhere.
  if (e && e.action !== 'damage') return 9999;
  if (e) return (e.at ?? 'target') === 'self' ? (e.radius ?? 0) + 10 : 520;
  const p = projOf(m);
  if (p) return p.rain ? 520 : Math.min(600, p.speed * (p.range ?? 70));
  const box = m.box ? m.box[0] + m.box[2] : 0;
  const lunge = m.lunge ? m.lunge * 1.6 * 4 : 0;
  const dash = m.self && m.hold ? m.self[0] * m.a : m.self ? m.self[0] * 4 : 0;
  return box + lunge + dash + 20;
}

/** Whether an arte can be used in the air (air true) or on the ground (always: air artes hop first). */
export const usableIn = (m: Move, air: boolean): boolean => !air || !!m.air;

/** s: startup, k: casting, a: active (from the release), r: recovery. */
export type Phase = 's' | 'k' | 'a' | 'r';
/** Frames before the move goes active (or a spell is released): startup plus any cast. */
export const leadOf = (m: Move): number => m.s + castOf(m);
/** A spell's cast frames with the lab's cast-time setting applied. */
export const castOf = (m: Move): number => (m.cast ? Math.max(1, Math.round(m.cast * feel.cast)) : 0);
export const phaseOf = (m: Move, f: number): Phase => (f <= m.s ? 's' : f <= leadOf(m) ? 'k' : f <= leadOf(m) + m.a ? 'a' : 'r');
export const totalFrames = (m: Move): number => leadOf(m) + m.a + m.r;
