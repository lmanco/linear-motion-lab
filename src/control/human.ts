import { pick } from '../battle/actions';
import type { Battle } from '../battle/battle';
import type { Fighter } from '../battle/fighter';
import { reachOf } from '../data/moves';
import { BACKSTEP_JUMP_GRACE, BODY_GAP, RUN_DOUBLE_TAP, SEMI_APPROACH_FRAMES, SEMI_REACH_MARGIN } from '../engine/constants';
import type { Btn, HeldInput } from '../engine/input';
import type { ActionKind, Aim, ControlMode } from '../engine/types';
import type { Controller } from './intent';

/** A semi-auto press waiting to get in range: the action, its direction, a shortcut's arte if any, and frames left. */
interface Approach {
  act: ActionKind;
  dir: Aim;
  move?: string;
  t: number;
}

/**
 * One player's keyboard, gamepad or touch buttons, through the bindings in Input.
 * Manual: everything is yours. Semi-auto: attack, arte and shortcut presses
 * face the target, and from neutral run to it first when it's out of the
 * move's reach; moving, guarding or jumping calls the run off.
 */
export class HumanController implements Controller {
  /** Frames left before a guard + away tap turns into a backstep (0: none pending). */
  private pendingBack = 0;
  /** Frames since the last guard + up jump, so the back half of an up-back diagonal doesn't also backstep. */
  private sinceJump = Infinity;
  private approach: Approach | null = null;
  /** Frames counted by think, for the double tap. */
  private clock = 0;
  /** The last left / right press and when, for the double tap. */
  private lastTap = { dir: 0, at: -Infinity };
  /** Running this way (-1 or 1) while the direction stays held; 0: walking. */
  private running = 0;

  constructor(private input: HeldInput, private modeOf: (f: Fighter) => ControlMode) {}

  think(b: Battle, f: Fighter): void {
    const i = this.input;
    f.intent.h = i.hdir();
    f.intent.v = i.held('up') ? -1 : i.held('down') ? 1 : 0;
    f.intent.guard = i.held('guard');
    this.clock++;
    // A run lasts while its direction is held (guarding ends it).
    if (this.running && (f.intent.h !== this.running || f.intent.guard)) this.running = 0;
    f.intent.run = this.running !== 0;
    this.sinceJump++;
    // A pending backstep is cancelled by an up press (see jump), not by up already held.
    if (this.pendingBack > 0 && --this.pendingBack === 0 && i.held('guard')) b.queue(f, 'back');
    if (this.approach) this.runIn(b, f, this.approach);
  }

  /** A newly pressed battle button, buffered right away (even while paused, as before). */
  press(b: Battle, f: Fighter, btn: Btn): void {
    const i = this.input;
    switch (btn) {
      case 'atk': this.attack(b, f, 'atk', i.aim()); break;
      case 'arte': this.attack(b, f, 'arte', i.aim()); break;
      // Jump is pressing up while guarding. Pressing guard with up already held just guards.
      case 'up': if (i.held('guard')) this.jump(b, f); break;
      case 'guard': this.approach = null; break;
      case 'left':
      case 'right': {
        this.approach = null;
        // Double tap (and hold) a direction to run.
        const d = btn === 'left' ? -1 : 1;
        if (!i.held('guard') && this.lastTap.dir === d && this.clock - this.lastTap.at <= RUN_DOUBLE_TAP) this.running = d;
        this.lastTap = { dir: d, at: this.clock };
        // Tap backward (away from where you face) while guarding to backstep (unless an up press follows: that's a back jump).
        if (i.held('guard') && (btn === 'left' ? -1 : 1) === -f.face && this.sinceJump > BACKSTEP_JUMP_GRACE) {
          if (BACKSTEP_JUMP_GRACE) this.pendingBack = BACKSTEP_JUMP_GRACE;
          else b.queue(f, 'back');
        }
        break;
      }
    }
  }

  /** A shortcut for the character you control: that arte, like an arte press. */
  shortcut(b: Battle, f: Fighter, move: string): void {
    this.attack(b, f, 'arte', null, move);
  }

  private attack(b: Battle, f: Fighter, act: ActionKind, dir: Aim, move?: string): void {
    this.approach = null;
    const t = this.modeOf(f) === 'semi' ? b.targetOf(f) : undefined;
    if (!t) {
      b.queue(f, act, dir, undefined, move);
      return;
    }
    const neutral = (f.st === 'free' || f.st === 'guard') && !f.air;
    if (neutral && !this.inReach(b, f, act, dir, move)) {
      this.approach = { act, dir, move, t: SEMI_APPROACH_FRAMES };
      return;
    }
    b.queue(f, act, dir, t.x >= f.x ? 1 : -1, move);
  }

  /** Semi-auto: run toward the target, and fire the pressed move once it's in reach. */
  private runIn(b: Battle, f: Fighter, a: Approach): void {
    const t = b.targetOf(f);
    const free = (f.st === 'free' || f.st === 'guard') && !f.air;
    if (!t || !free || --a.t <= 0) {
      this.approach = null;
      return;
    }
    const face = t.x >= f.x ? 1 : -1;
    if (this.inReach(b, f, a.act, a.dir, a.move)) {
      this.approach = null;
      b.queue(f, a.act, a.dir, face, a.move);
      return;
    }
    // Semi-auto runs to where the move reaches.
    f.intent.h = face;
    f.intent.run = true;
    f.intent.guard = false;
  }

  /** Close enough to fire: a margin inside the move's reach (but never closer than bodies can stand). */
  private inReach(b: Battle, f: Fighter, act: ActionKind, dir: Aim, move?: string): boolean {
    const t = b.targetOf(f);
    const id = move ?? pick(f, act, dir);
    if (!t || !id) return true;
    return Math.abs(t.x - f.x) <= Math.max(BODY_GAP + 4, reachOf(b.moves[id]) - SEMI_REACH_MARGIN);
  }

  attach(): void {
    this.approach = null;
    this.pendingBack = 0;
    this.running = 0;
  }

  private jump(b: Battle, f: Fighter): void {
    this.pendingBack = 0;
    this.sinceJump = 0;
    this.approach = null;
    b.queue(f, 'jump');
  }
}
