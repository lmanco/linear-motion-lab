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
}

export type DummyMode = 'stand' | 'guard' | 'swing';

/** Settings of the training room. */
export interface TrainingSettings {
  dummyMode: DummyMode;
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

/** One cell of the frame meter. */
export type MeterCode = 'i' | 's' | 'a' | 'r' | 'c' | 'v' | 'h' | 'g';
