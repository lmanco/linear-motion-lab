import type { Battle } from '../battle/battle';
import type { Fighter } from '../battle/fighter';
import type { Btn, Input } from '../engine/input';
import type { Controller } from './intent';

/** Keyboard, gamepad and touch, through the bindings in Input. */
export class HumanController implements Controller {
  constructor(private input: Input) {}

  think(_b: Battle, f: Fighter): void {
    const i = this.input;
    f.intent.h = i.hdir();
    f.intent.v = i.held('up') ? -1 : i.held('down') ? 1 : 0;
    f.intent.guard = i.held('guard');
  }

  /** A newly pressed battle button, buffered right away (even while paused, as before). */
  press(b: Battle, f: Fighter, btn: Btn): void {
    switch (btn) {
      case 'atk': b.queue(f, 'atk'); break;
      case 'arte': b.queue(f, 'arte', this.input.aim()); break;
      case 'arc': b.queue(f, 'arc'); break;
      case 'jump': b.queue(f, 'jump'); break;
      case 'left':
      case 'right':
        // Tap away from the target while guarding to backstep.
        if (this.input.held('guard') && (btn === 'left' ? -1 : 1) === -f.face) b.queue(f, 'back');
        break;
    }
  }
}
