import type { Move } from './moves';

/** Input direction for a move slot. Side means left or right held. */
export type Dir = 'n' | 'up' | 'down' | 'side';
/** A local move id per direction; null falls back to neutral. */
export type DirSlots = Record<Dir, string | null>;

/**
 * What each input fires, per direction. Base attacks differ on the ground and
 * in the air; artes are one set used in both (each arte's `air` says where
 * it works). Arcane artes are artes like any other: they go in an arte slot or
 * on a shortcut (data/loadout.ts). The arte set here is the default layout.
 */
export interface Slots {
  base: { ground: DirSlots; air: DirSlots };
  arte: DirSlots;
}

/** Battle stats. 100 is the baseline for every one but the pools. */
export interface Stats {
  hp: number;
  tp: number;
  /** Physical attack and defence. */
  atk: number;
  def: number;
  /** Spell and elemental attack and defence; M.ATK also scales heals. */
  matk: number;
  mdef: number;
  /** Mobility and evasion: walk speed, backstep (from M2 on). */
  agl: number;
  /** Chance rolls: crits, later drops and steals. */
  luck: number;
}

/** Feel values, tuned like frame data rather than levelled like stats. */
export interface Motion {
  walk: number;
  jumpVy: number;
  /** Horizontal speed of a forward or back jump (used from M2). */
  jumpVx: number;
  /** Scales knockback received (used from M3). */
  weight: number;
}

export type Weapon = 'sword' | 'club' | 'fist' | 'bow' | 'staff';

export interface Look {
  /** Body gradient. */
  light: string;
  dark: string;
  weapon: Weapon;
  /** Weapon length and colour. */
  reach: number;
  blade: string;
  /** Hit spark colour for base attacks; tiers above use the arte colours. */
  spark?: string;
}

export type Role = 'sword' | 'brawler' | 'caster' | 'bow' | 'enemy';

export interface CharacterDef {
  /** Stable id; moves are namespaced with it ('sword.base1'). */
  id: string;
  /** Default display name; the party config can override it. */
  name: string;
  role: Role;
  stats: Stats;
  motion: Motion;
  /** TP gained per base attack hit in battle (used from M4). */
  tpOnHit: number;
  /** Standing hurtbox size. */
  body: { w: number; h: number };
  /** Ranged: party AI backs off when an enemy is closer than this. */
  keep?: number;
  look: Look;
  /** Moves with local ids. */
  moves: Move[];
  slots: Slots;
}

/** How an enemy's AI plays. Frames are at 60 fps; distances in arena pixels. */
export interface Behaviour {
  /** Frames between seeing an attack start and being able to guard it. */
  reaction: number;
  /** Frames between decisions, picked at random in this range. */
  think: [number, number];
  /** Frames at least before deciding again after an attack ends. */
  rest: number;
  /** Relative weights of what to do at each decision. */
  weights: { approach: number; attack: number; keepAway: number; wait: number };
  /** Distance it likes to fight at. */
  preferred: number;
  /** Backs off when the target is closer than this (0: never). */
  keepDistance: number;
  /** Chance to guard an attack it reacted to in time. */
  guardChance: number;
  /** Chance to press on into its chain after a hit. */
  chainChance: number;
  /** Chance to cancel into an arte after a base attack connects, when it doesn't chain (default 0). */
  arteChance?: number;
  /** Chance to attack the moment it gets out of hitstun, knockdown or blockstun (when not guarding). */
  retaliate: number;
}

export interface EnemyDef extends CharacterDef {
  /** Its AI ("their own AI" in training). */
  behaviour?: Behaviour;
  /** What it costs in a random battle's budget (data/random.ts); without one it's never rolled. */
  cost?: number;
  /** Hitstun decay for this enemy, overriding HITSTUN_DECAY. */
  decay?: { from: number; per: number; min: number };
}

/** Slots with nothing in them, to fill in per direction. */
export const noSlots = (): DirSlots => ({ n: null, up: null, down: null, side: null });
