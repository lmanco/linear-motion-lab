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
  arcReq: boolean;
  mute: boolean;
}

export type DummyMode = 'stand' | 'guard' | 'swing';

/** Settings of the training room. */
export interface TrainingSettings {
  dummyMode: DummyMode;
}

export type ActionKind = 'atk' | 'arte' | 'arc' | 'jump' | 'back';
export type Aim = 'up' | 'down' | null;

export interface Action {
  act: ActionKind;
  dir: Aim;
  /** Frame it was pressed, for the input buffer. */
  t: number;
}

/** One cell of the frame meter. */
export type MeterCode = 'i' | 's' | 'a' | 'r' | 'c' | 'v' | 'h' | 'g';
