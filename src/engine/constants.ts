import type { Strategy } from './types';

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
/** Past the juggle time limit (feel.airTime), hits' lift fades to nothing over this many frames. */
export const JUGGLE_FADE = 45;
/** A lob (ProjDef.arc) with no target lands this far ahead; its forward speed is at least this. */
export const ARC_DEFAULT_DIST = 260;
export const ARC_MIN_SPEED = 0.5;
export const GROUND_FRICTION = 0.82;

/** Share of the way air velocity moves toward the held direction each frame. 0: jumps are committed arcs. */
export const AIR_STEER = 0;
/**
 * Frames a guard + away tap waits before it becomes a backstep, so a guard + up-and-back
 * diagonal (pressed a frame apart) jumps back instead.
 */
export const BACKSTEP_JUMP_GRACE = 2;
/** How far from the stage edges a body's centre stays, per team. */
export const STAGE_MARGIN = { party: 20, enemy: 22 } as const;
/** Wall push only moves an attacker this close to the one it pushed into the wall (not a shooter across the stage). */
export const WALL_PUSH_REACH = 170;
/** Width two grounded bodies keep between their centres. */
export const BODY_GAP = 44;

/** Backstep: a hop back (about 15 frames in the air, 65 px at normal gravity), invulnerable for its first frames, then a few frames of landing. */
export const BACKSTEP = { vx: 4.3, vy: -4.9, invuln: 12, land: 5 };
/** Frames between two taps of a direction that make the second one a run (hold it to keep running). */
export const RUN_DOUBLE_TAP = 14;
/** Party AI runs (instead of walking) to targets further than this. */
export const PARTY_RUN_FROM = 160;
/** Frames a juggled target lies down after landing. */
export const KNOCKDOWN_FRAMES = 42;

/** Frames a defeated fighter lies there fading before it's removed. */
export const KO_FADE = 40;
/** TP every party member gets back when an enemy is defeated (battle mode). */
export const TP_ON_KILL = 5;
/** Enemies chase whoever hurt them most within this many frames, switching only for a clear lead. */
/** Enemy reactions vary by this share either way, rolled per attack seen (the same every time felt robotic). */
export const REACTION_SPREAD = 0.25;
export const AGGRO_WINDOW = 180;
export const AGGRO_SWITCH = 1.25;
/** The training room's stage edges. */
export const TRAINING_STAGE = { l: STAGE_L, r: STAGE_R };

/** Training room regen, per frame, for party members. */
export const TRAINING_TP_REGEN = 0.12;
export const TRAINING_HP_REGEN = 1;

/** Guard: blockstun is this share of the move's hitstun unless the move sets `bs`; pushback is kx × this unless it sets `bpush`. */
export const BLOCKSTUN_FRACTION = 0.6;
export const BLOCK_PUSH = 1.3;
/** Counter hits (hitting a target during its own move) stretch hitstun. */
export const COUNTER_STUN = 1.3;
/**
 * Hitstun decay: from hit `from` of a combo on one fighter, each hit's stun
 * shrinks by `per`, down to `min` of its value, so long strings open gaps the
 * defender can guard or hit back through. An enemy's own `decay` overrides it.
 */
export const HITSTUN_DECAY = { from: 5, per: 0.08, min: 0.35 };

/** Battle intro: frames before the fight starts, of which the first INTRO_WALK_FRAMES walk everyone INTRO_WALK px in. */
export const INTRO_FRAMES = 50;
export const INTRO_WALK_FRAMES = 45;
export const INTRO_WALK = 150;
/** Victory or defeat: simulated frames of the slow-motion beat (played at half speed) before the results. */
export const OUTCOME_BEAT = 70;
/** Opacity of a KO'd party member lying on the floor. */
export const PARTY_KO_ALPHA = 0.55;


/** Holding the target button this long (ms, real time) pauses the battle to pick a target; a shorter tap cycles it. */
export const TARGET_HOLD_MS = 220;
/** Semi-auto: frames a press keeps running toward a target out of reach before giving up (a target that runs away). */
export const SEMI_APPROACH_FRAMES = 180;
/** Semi-auto fires this far inside a move's estimated reach, so it doesn't whiff at the very edge. */
export const SEMI_REACH_MARGIN = 24;

/**
 * Party AI, aggressive strategy: reaction before guarding (frames), guard
 * chance per attack seen, rest between combos (frames), base presses per
 * combo, chance to cancel into an arte (any of the character's that's on and
 * reaches) and then an arcane, and how far inside its base attack's reach it closes in.
 */
export const PARTY_AI = {
  reaction: 14,
  reachMargin: 16,
  /** Ranged characters back off only with this much stage behind them. */
  keepRoom: 60,
  /**
   * Ranged characters, between combos: stand (facing the target) when it's
   * within keep plus this, rather than walking back in; the band stops them
   * turning around every frame at the keep line.
   */
  keepHold: 80,
  /** Casters: no spell with an enemy closer than this. */
  castSafe: 150,
  /** Defensive: a target this far past its reach, in recovery, ends the rest (a punish). */
  punishRange: 60,
};

/** What each party AI strategy changes. Aggressive is how party AI played before strategies. */
export interface StrategyTuning {
  /** Chance to guard an attack seen coming. */
  guardChance: number;
  /** Chance, when guarding, to backstep out instead. */
  backstep: number;
  /** Frames between combos. */
  rest: [number, number];
  /** Base hits per combo. */
  chain: [number, number];
  /** Chance a combo ends in an arte, and in the arcane after that. */
  arteChance: number;
  arcaneChance: number;
  /** Share of max TP kept back: artes and non-heal spells only when this much is left after paying. */
  tpReserve: number;
  /** Between combos, stand this far outside its base reach from the target (backing off to it); 0 stays in. */
  standoff: number;
  /** Starts a combo only when the target isn't attacking, and goes in early when it's in recovery nearby. */
  punish: boolean;
  /** Heal an ally below this HP ratio; chance a lull goes to a spell. */
  healBelow: number;
  spellChance: number;
}

export const STRATEGIES: Record<Strategy, StrategyTuning> = {
  // Close in to the leader's target, chain into artes and arcanes, guard rarely, spend freely.
  aggressive: { guardChance: 0.15, backstep: 0, rest: [20, 45], chain: [2, 4], arteChance: 0.85, arcaneChance: 0.5, tpReserve: 0, standoff: 0, punish: false, healBelow: 0.55, spellChance: 0.5 },
  // Wait at the edge of reach for an opening, guard and backstep, keep a TP reserve; goes after whoever attacks it.
  defensive: { guardChance: 0.6, backstep: 0.25, rest: [45, 80], chain: [1, 3], arteChance: 0.6, arcaneChance: 0.15, tpReserve: 0.35, standoff: 70, punish: true, healBelow: 0.55, spellChance: 0.35 },
  // Stay back, heal early and often, save TP for heals; attacks the enemy nearest the weakest ally, briefly.
  support: { guardChance: 0.4, backstep: 0.4, rest: [100, 160], chain: [1, 2], arteChance: 0.35, arcaneChance: 0, tpReserve: 0.5, standoff: 260, punish: true, healBelow: 0.75, spellChance: 0.8 },
};
/**
 * An air arte used on the ground: a straight-up hop at this fraction of the
 * character's jump, and the arte starts this many frames into it.
 */
export const AIR_ARTE_HOP = { vy: 0.75, frames: 7 };
/** How long an arte's name stays at the top of the screen (frames), and how long it takes to pop in. */
export const CALLOUT_FRAMES = 75;
export const CALLOUT_POP = 6;
/** Battle starting spots: each party member after the first stands this far behind the one before. */
export const PARTY_SPACING = 70;

/** Rain projectiles (arrows on an area): how high above the floor they start, and their sideways drift per frame. */
export const RAIN_HEIGHT = 420;
export const RAIN_DRIFT = 1.5;

/** Spells: the spark when a cast is broken, heal numbers, and how long an area's circle lingers after its last pulse. */
export const CAST_BREAK = '#b68cff';
export const HEAL_COLOR = '#7dffa8';
export const AREA_LINGER = 24;
