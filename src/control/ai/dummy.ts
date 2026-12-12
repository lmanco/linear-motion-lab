import type { Battle } from '../../battle/battle';
import type { Fighter } from '../../battle/fighter';
import { DUMMY_SWING_DELAY, DUMMY_SWING_RANGE } from '../../engine/constants';
import type { DummyMode, TrainingSettings } from '../../engine/types';
import type { Controller } from '../intent';

/** The training dummy: stands, guards, or swings back when you stay in range. */
export class DummyController implements Controller {
  /** Frames spent in range while free, toward the next swing. */
  private cd = 0;
  private mode: DummyMode | null = null;

  constructor(private settings: TrainingSettings) {}

  think(b: Battle, f: Fighter): void {
    const mode = this.settings.dummyMode;
    if (mode !== this.mode) {
      this.mode = mode;
      this.cd = 0;
    }
    f.intent.h = 0;
    f.intent.v = 0;
    f.intent.guard = mode === 'guard';
    const t = b.targetOf(f);
    f.intent.face = t ? (t.x >= f.x ? 1 : -1) : 0;
    if (mode !== 'swing' || f.st !== 'free') return;
    if (t && Math.abs(t.x - f.x) < DUMMY_SWING_RANGE) {
      if (++this.cd > DUMMY_SWING_DELAY) {
        this.cd = 0;
        b.queue(f, 'atk');
      }
    } else this.cd = 0;
  }
}

/**
 * A real enemy told to hold still (training setting): faces its target and
 * stands, or guards, without attacking.
 */
export class HoldController implements Controller {
  constructor(private guard: boolean) {}

  think(b: Battle, f: Fighter): void {
    const t = b.targetOf(f);
    f.intent.h = 0;
    f.intent.v = 0;
    f.intent.guard = this.guard;
    f.intent.face = t ? (t.x >= f.x ? 1 : -1) : 0;
  }
}
