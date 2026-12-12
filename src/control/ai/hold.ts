import type { Battle } from '../../battle/battle';
import type { Fighter } from '../../battle/fighter';
import type { Controller } from '../intent';

/**
 * An enemy told to hold still (training setting): faces its target and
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
