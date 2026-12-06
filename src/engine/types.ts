import type { Move } from '../data/moves';

export type Facing = 1 | -1;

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

export type PlayerState = 'free' | 'guard' | 'move' | 'back' | 'hit';

export interface Player extends Body {
  st: PlayerState;
  mv: Move | null;
  /** Current frame of the move, starting at 1. */
  mf: number;
  /** The current move has hit, so its cancel window is open. */
  conf: boolean;
  /** Frame of the move's last hit, for multi-hit timing. */
  last: number;
  /** Increments per move started, so a late projectile can't confirm a newer move. */
  mid: number;
  hp: number;
  tp: number;
  /** Generic state timer. */
  t: number;
  /** Invulnerable frames left. */
  inv: number;
}

export type DummyState = 'idle' | 'hit' | 'down' | 'blk' | 'wind';
export type DummyMode = 'stand' | 'guard' | 'swing';

export interface Dummy extends Body {
  st: DummyState;
  t: number;
  /** Countdown toward the next swing in swing mode. */
  cd: number;
  /** This swing already connected. */
  hitP: boolean;
}

export interface Projectile {
  x: number;
  y: number;
  vx: number;
  move: Move;
  life: number;
  hit: boolean;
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

export interface Options {
  box: boolean;
  slow: boolean;
  whiff: boolean;
  arcReq: boolean;
  mute: boolean;
  mode: DummyMode;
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
