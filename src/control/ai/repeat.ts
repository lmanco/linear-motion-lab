import { pick } from '../../battle/actions';
import type { Battle } from '../../battle/battle';
import type { Fighter } from '../../battle/fighter';
import type { Dir } from '../../data/defs';
import { reachOf } from '../../data/moves';
import type { EnemySetup } from '../../data/training';
import { SEMI_REACH_MARGIN } from '../../engine/constants';
import type { Controller } from '../intent';

/**
 * An enemy told to repeat one move (training setting): it faces its target
 * and, every `every` frames it spends free, uses the move. With `walk` it
 * first walks into the move's reach; without, it stays put and uses it from
 * where it stands, so it whiffs when you're out of range (as does one that
 * can't walk). Reads its settings
 * live, so changing the move or timing applies at once.
 */
export class RepeatController implements Controller {
  /** Frames spent free since the last use. */
  private wait = 0;

  constructor(private settings: () => EnemySetup | undefined) {}

  think(b: Battle, f: Fighter): void {
    const s = this.settings();
    const it = f.intent;
    it.h = 0;
    it.v = 0;
    it.guard = false;
    const t = b.targetOf(f);
    it.face = t ? (t.x >= f.x ? 1 : -1) : 0;
    if (!s || !t || f.air || (f.st !== 'free' && f.st !== 'guard')) return;
    const [act, d] = s.move.split('.') as ['atk' | 'arte', Dir];
    const dir = d === 'n' ? null : d;
    const id = pick(f, act, dir);
    if (!id) return;
    // One that can't walk (the dummy) uses it from where it stands.
    if (s.walk && f.char.motion.walk > 0 && Math.abs(t.x - f.x) > Math.max(40, reachOf(b.moves[id]) - SEMI_REACH_MARGIN)) {
      it.h = it.face;
      return;
    }
    if (++this.wait < s.every) return;
    this.wait = 0;
    b.queue(f, act, dir, it.face || undefined);
  }

  attach(): void {
    this.wait = 0;
  }
}
