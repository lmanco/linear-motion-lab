/**
 * Feel settings: lab multipliers over the data, for trying out how the
 * battle moves before anything is baked into the data files. 1 (and pose 1)
 * leaves the data as it is. Then the combo rules: how a combo ends and what
 * the one on the receiving end gets afterwards (0 turns each off). Shared and live: the battle, the renderer and
 * the lab controls all read this one object (saved as `lml-feel`).
 */
export interface Feel {
  /** Draw each fighter's pose only every this many frames (1: every frame), like sprite animation; the game still runs at 60. */
  pose: number;
  /** Overall game speed. */
  speed: number;
  /** Knockback (pushback on hit and guard). */
  knock: number;
  /** Launch height of hits that send a fighter up. */
  launch: number;
  /** Gravity (jumps, falls and juggles). */
  gravity: number;
  /** Walk speed. */
  walk: number;
  /** Run speed (double-tap and hold a direction; semi-auto runs in), as a multiple of walk speed. */
  run: number;
  /** Spell cast time. */
  cast: number;
  /** Share of a hit's damage that still lands through guard (it can't KO). */
  guardDmg: number;
  /** Wall push: knockback a fighter can't take because it's against the stage edge moves its attacker back instead, times this (0: off). */
  wallPush: number;
  /** Combo memory: a hit within this many frames of the fighter getting out of hitstun or knockdown carries on the combo (hitstun decay and juggle gravity keep counting). */
  comboMemory: number;
  /** Wake-up invulnerability: frames a fighter can't be hit after getting up from a knockdown. */
  wakeInv: number;
  /** Post-combo pause: for this many frames after hitstun or knockdown, enemies guard what they see coming with no reaction delay. */
  pause: number;
  /**
   * Juggle time limit: frames a juggled fighter can be kept up. After that,
   * hits lift it less and less (over JUGGLE_FADE frames) until it falls out.
   */
  airTime: number;
  /** Enemy HP (from the next fight on). */
  enemyHp: number;
  /** Damage enemies deal. */
  enemyDmg: number;
  /** Enemy pace: how quickly enemies react, decide and attack again (their AI's reaction, thinking and rest times divided by this). */
  enemyPace: number;
}

/** The combo and guard rules (the rest are multipliers); the lab lists them in their own section. */
export const COMBO_RULES: readonly (keyof Feel)[] = ['guardDmg', 'wallPush', 'comboMemory', 'wakeInv', 'pause', 'airTime'];
/** How tough enemies are; the lab lists them in their own section. */
export const ENEMY_SETTINGS: readonly (keyof Feel)[] = ['enemyHp', 'enemyDmg', 'enemyPace'];

export const DEFAULT_FEEL: Readonly<Feel> = {
  pose: 1, speed: 1, knock: 1, launch: 1, gravity: 1, walk: 0.75, run: 1.5, cast: 1,
  guardDmg: 0.25, wallPush: 1, comboMemory: 20, wakeInv: 20, pause: 15, airTime: 150,
  // Tougher than the data by default. HP ×2 made each hit count for too little
  // ("too light" in play), so some of it moved into damage: HP ×1.5, damage ×1.4.
  enemyHp: 1.5, enemyDmg: 1.4, enemyPace: 1.3,
};

/** Each setting's range and step, for the lab controls. */
export const FEEL_RANGE: Record<keyof Feel, { min: number; max: number; step: number }> = {
  pose: { min: 1, max: 8, step: 1 },
  speed: { min: 0.5, max: 1.25, step: 0.05 },
  knock: { min: 0.25, max: 1.5, step: 0.05 },
  launch: { min: 0.25, max: 1.5, step: 0.05 },
  gravity: { min: 0.5, max: 2, step: 0.05 },
  walk: { min: 0.5, max: 1.5, step: 0.05 },
  run: { min: 1, max: 3, step: 0.1 },
  cast: { min: 0.5, max: 3, step: 0.1 },
  guardDmg: { min: 0, max: 1, step: 0.05 },
  wallPush: { min: 0, max: 1.5, step: 0.25 },
  comboMemory: { min: 0, max: 60, step: 5 },
  wakeInv: { min: 0, max: 60, step: 5 },
  pause: { min: 0, max: 40, step: 5 },
  airTime: { min: 0, max: 300, step: 15 },
  enemyHp: { min: 0.5, max: 5, step: 0.25 },
  enemyDmg: { min: 0.5, max: 3, step: 0.1 },
  enemyPace: { min: 0.5, max: 3, step: 0.1 },
};

export const FEEL_LABEL: Record<keyof Feel, string> = {
  pose: 'Pose stepping',
  speed: 'Game speed',
  knock: 'Knockback',
  launch: 'Launch height',
  gravity: 'Gravity',
  walk: 'Walk speed',
  run: 'Run speed (× walk)',
  cast: 'Cast time',
  guardDmg: 'Damage through guard',
  wallPush: 'Wall push',
  comboMemory: 'Combo memory',
  wakeInv: 'Wake-up invulnerability',
  pause: 'Post-combo pause',
  airTime: 'Juggle time limit',
  enemyHp: 'Enemy HP',
  enemyDmg: 'Enemy damage',
  enemyPace: 'Enemy pace',
};

/** The live feel settings. */
export const feel: Feel = { ...DEFAULT_FEEL };

/** A setting clamped to its range and rounded to its step. */
export function clampFeel(k: keyof Feel, v: number): number {
  const r = FEEL_RANGE[k];
  const n = Math.round(v / r.step) * r.step;
  return Math.min(r.max, Math.max(r.min, Number(n.toFixed(2))));
}

/** How a setting reads: "Every frame" / "Held 4 frames" for poses, "20 frames" for frame counts, "×0.85" for the rest; "Off" at 0. */
export const feelText = (k: keyof Feel, v: number): string => {
  if (k === 'pose') return v <= 1 ? 'Every frame' : `Held ${v} frames`;
  if (k === 'guardDmg') return v === 0 ? 'None' : `${Math.round(v * 100)}%`;
  if (COMBO_RULES.includes(k) && v === 0) return 'Off';
  if (k === 'comboMemory' || k === 'wakeInv' || k === 'pause' || k === 'airTime') return `${v} frames`;
  return `×${v.toFixed(2).replace(/0$/, '')}`;
};
