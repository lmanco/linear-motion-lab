import type { Battle } from '../battle/battle';
import type { Fighter } from '../battle/fighter';

/** What a fighter is holding this frame. Presses go straight into its input buffer (Battle.queue). */
export interface Intent {
  /** -1, 0 or 1. */
  h: number;
  /** -1 up, 0, 1 down. */
  v: number;
  guard: boolean;
  /** Running rather than walking (while moving on the ground). */
  run: boolean;
  /**
   * Facing to turn to while standing or guarding, or 0 to keep the current one.
   * Humans leave it 0: a party member only turns when you move or attack.
   * AI sets it to turn toward its target.
   */
  face: -1 | 0 | 1;
}

export const idleIntent = (): Intent => ({ h: 0, v: 0, guard: false, run: false, face: 0 });

/**
 * A party member on Manual or Semi-auto that nobody is controlling: with no
 * other controller connected, it just stands there.
 */
export const idleController: Controller = {
  think(_b: Battle, f: Fighter) {
    f.intent = idleIntent();
  },
};

/** Drives one fighter: a human on the keyboard or pad, or an AI. */
export interface Controller {
  /** Called once per simulated frame, before the fighter acts. Writes f.intent and may queue presses. */
  think(b: Battle, f: Fighter): void;
  /** Called when the controller takes over a fighter (battle start, or a character switch), to drop stale plans. */
  attach?(): void;
}
