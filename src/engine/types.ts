import type { Move } from '../data/moves';

export type Facing = 1 | -1;
export type Team = 'party' | 'enemy';

export interface Body {
  x: number;
  y: number;
  vx: number;
  vy: number;
  face: Facing;
  air: boolean;
  /** Frames of white hit flash left. */
  flash: number;
  /** Landing squash, in frames. */
  sq: number;
}

export interface Projectile {
  x: number;
  y: number;
  vx: number;
  vy: number;
  /** Gravity per frame (a lob); 0 flies straight. */
  g: number;
  kind: 'wave' | 'arrow' | 'orb';
  /** Passes through; uids it already hit. */
  pierce: boolean;
  struck: number[];
  move: Move;
  life: number;
  hit: boolean;
  /** Fighter that fired it. */
  owner: number;
  team: Team;
  /** The owner's move instance, so a late projectile can't confirm a newer move. */
  mid: number;
}

export interface Particle {
  x: number;
  y: number;
  vx: number;
  vy: number;
  l: number;
  ml: number;
  c: string;
  ring?: boolean;
  r?: number;
}

export interface DamageNumber {
  x: number;
  y: number;
  v: number;
  t: number;
  c?: string;
}

export interface Combo {
  hits: number;
  dmg: number;
}

/** Lab toggles, shared by every mode. */
export interface LabOptions {
  box: boolean;
  slow: boolean;
  whiff: boolean;
  /** Any arte can cancel into a different arte, CC-style, instead of only going up a tier. */
  freeChain: boolean;
  mute: boolean;
  /** HP bars over enemies (off by default). */
  enemyHp: boolean;
  /** A bar over a caster's head filling up to the spell's release. */
  castBar: boolean;
  /** Party members running pass through enemies (on by default). */
  runThrough: boolean;
}

/** What an enemy does: its own AI, stand still, always guard, attack without guarding or holding back, or repeat one move. */
export type EnemyMode = 'ai' | 'stand' | 'guard' | 'attack' | 'repeat';

/** The rules of a fight: the training room has them all relaxed, a battle has them all real. */
export interface Rules {
  /** Party HP and TP refill over time. */
  regen: boolean;
  /** Party members can be KO'd (otherwise HP stops at 1). */
  partyKo: boolean;
  /** Enemies lose HP. */
  enemyDamage: boolean;
  /** KO'd enemies come back where they started (when there's no win or lose). */
  respawn: boolean;
  /** A real fight: walk-in intro, victory or defeat when a side is down, then results. */
  outcome: boolean;
}

export type ActionKind = 'atk' | 'arte' | 'jump' | 'back';
/** Held direction for a move; null is neutral. Side means toward or away, whichever is held. */
export type Aim = 'up' | 'down' | 'side' | null;

export interface Action {
  act: ActionKind;
  dir: Aim;
  /** Frame it was pressed, for the input buffer. */
  t: number;
  /** A specific arte (namespaced id) instead of the slot's, for shortcuts. Same cancel rules as an arte press. */
  move?: string;
  /** Facing to start the move with (semi-auto turns toward the target); otherwise the held direction decides. */
  face?: -1 | 1;
}

/** How the player's character is driven: full control, or attacks that face and run to the target. Auto comes with party AI. */
/** How the character you control is driven: by you, by you with run-in and auto-facing, or by party AI. */
export type ControlMode = 'manual' | 'semi' | 'auto';
/** How party AI plays a character (per character, in the loadout). */
export type Strategy = 'aggressive' | 'defensive' | 'support';

/** One cell of the frame meter. */
/** Frame meter: idle, startup, cast (k), active, recovery, cancel window, invulnerable, hitstun, guard. */
export type MeterCode = 'i' | 's' | 'k' | 'a' | 'r' | 'c' | 'v' | 'h' | 'g';
