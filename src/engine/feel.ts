/**
 * Feel settings: lab multipliers over the data, for trying out how the
 * battle moves before anything is baked into the data files. 1 (and pose 1)
 * leaves the data as it is. Shared and live: the battle, the renderer and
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
  /** Spell cast time. */
  cast: number;
}

export const DEFAULT_FEEL: Readonly<Feel> = { pose: 1, speed: 1, knock: 1, launch: 1, gravity: 1, walk: 1, cast: 1 };

/** Each setting's range and step, for the lab controls. */
export const FEEL_RANGE: Record<keyof Feel, { min: number; max: number; step: number }> = {
  pose: { min: 1, max: 8, step: 1 },
  speed: { min: 0.5, max: 1.25, step: 0.05 },
  knock: { min: 0.25, max: 1.5, step: 0.05 },
  launch: { min: 0.25, max: 1.5, step: 0.05 },
  gravity: { min: 0.5, max: 2, step: 0.05 },
  walk: { min: 0.5, max: 1.5, step: 0.05 },
  cast: { min: 0.5, max: 3, step: 0.1 },
};

export const FEEL_LABEL: Record<keyof Feel, string> = {
  pose: 'Pose stepping',
  speed: 'Game speed',
  knock: 'Knockback',
  launch: 'Launch height',
  gravity: 'Gravity',
  walk: 'Walk speed',
  cast: 'Cast time',
};

/** The live feel settings. */
export const feel: Feel = { ...DEFAULT_FEEL };

/** A setting clamped to its range and rounded to its step. */
export function clampFeel(k: keyof Feel, v: number): number {
  const r = FEEL_RANGE[k];
  const n = Math.round(v / r.step) * r.step;
  return Math.min(r.max, Math.max(r.min, Number(n.toFixed(2))));
}

/** How a setting reads: "Every frame" / "Held 4 frames" for poses, "×0.85" for the rest. */
export const feelText = (k: keyof Feel, v: number): string =>
  k === 'pose' ? (v <= 1 ? 'Every frame' : `Held ${v} frames`) : `×${v.toFixed(2).replace(/0$/, '')}`;
