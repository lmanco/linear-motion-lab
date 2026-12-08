import type { Battle } from '../battle/battle';
import type { Fighter } from '../battle/fighter';
import { BACKSTEP_JUMP_GRACE } from '../engine/constants';
import type { Btn, Input } from '../engine/input';
import type { Controller } from './intent';

/** Keyboard, gamepad and touch, through the bindings in Input. */
export class HumanController implements Controller {
  /** Frames left before a guard + away tap turns into a backstep (0: none pending). */
  private pendingBack = 0;

  constructor(private input: Input) {}

  think(b: Battle, f: Fighter): void {
    const i = this.input;
    f.intent.h = i.hdir();
    f.intent.v = i.held('up') ? -1 : i.held('down') ? 1 : 0;
    f.intent.guard = i.held('guard');
    if (this.pendingBack > 0) {
      if (i.held('up')) {
        this.pendingBack = 0;
        b.queue(f, 'jump');
      } else if (--this.pendingBack === 0 && i.held('guard')) {
        b.queue(f, 'back');
      }
    }
  }

  /** A newly pressed battle button, buffered right away (even while paused, as before). */
  press(b: Battle, f: Fighter, btn: Btn): void {
    const i = this.input;
    switch (btn) {
      case 'atk': b.queue(f, 'atk', i.aim()); break;
      case 'arte': b.queue(f, 'arte', i.aim()); break;
      case 'arc': b.queue(f, 'arc'); break;
      case 'target': b.cycleTarget(f); break;
      // Jump is guard + up, in either order.
      case 'up': if (i.held('guard')) this.jump(b, f); break;
      case 'guard': if (i.held('up')) this.jump(b, f); break;
      case 'left':
      case 'right':
        // Tap backward (away from where you face) while guarding to backstep (unless up follows: that's a back jump).
        if (i.held('guard') && (btn === 'left' ? -1 : 1) === -f.face) {
          if (i.held('up')) this.jump(b, f);
          else if (BACKSTEP_JUMP_GRACE) this.pendingBack = BACKSTEP_JUMP_GRACE;
          else b.queue(f, 'back');
        }
        break;
    }
  }

  private jump(b: Battle, f: Fighter): void {
    this.pendingBack = 0;
    b.queue(f, 'jump');
  }
}
