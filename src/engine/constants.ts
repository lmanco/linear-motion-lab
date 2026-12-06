/** Arena size in logical pixels. The canvas is drawn at 2x for sharpness. */
export const W = 960;
export const H = 540;
export const GROUND_Y = 430;
export const STAGE_L = 40;
export const STAGE_R = 920;

export const STEP_MS = 1000 / 60;
/** How long a pressed button waits to be used, in frames. */
export const BUFFER_FRAMES = 8;
/** Share of a move's recovery during which a cancel is still allowed. */
export const CANCEL_RECOVERY_FRACTION = 0.7;

export const GRAVITY = 0.65;
/** Gravity on a juggled target; it grows with combo length so juggles can't last forever. */
export const JUGGLE_GRAVITY = 0.5;
export const JUGGLE_GRAVITY_PER_HIT = 0.012;
export const JUGGLE_GRAVITY_MAX = 0.35;
export const GROUND_FRICTION = 0.82;

export const WALK_SPEED = 3.4;
export const AIR_DRIFT = 3.6;
export const JUMP_VY = -13;
/** Width two grounded bodies keep between their centres. */
export const BODY_GAP = 44;

export const BACKSTEP = { frames: 20, invuln: 12, speed: 7.5, friction: 0.9 };
export const TP_MAX = 100;
export const TP_REGEN = 0.12;
export const HP_MAX = 1000;

export const DUMMY = {
  swingRange: 170,
  swingDelay: 80,
  windup: 26,
  activeEnd: 31,
  total: 60,
  damage: 90,
  knockdownFrames: 42,
};
