import type { Battle } from '../battle/battle';
import type { Fighter } from '../battle/fighter';

/** What a fighter is holding this frame. Presses go straight into its input buffer (Battle.queue). */
export interface Intent {
  /** -1, 0 or 1. */
  h: number;
  /** -1 up, 0, 1 down. */
  v: number;
  guard: boolean;
}

export const idleIntent = (): Intent => ({ h: 0, v: 0, guard: false });

/** Drives one fighter: a human on the keyboard or pad, or an AI. */
export interface Controller {
  /** Called once per simulated frame, before the fighter acts. Writes f.intent and may queue presses. */
  think(b: Battle, f: Fighter): void;
}
