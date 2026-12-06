import {
  DUMMY, GRAVITY, GROUND_FRICTION, GROUND_Y, JUGGLE_GRAVITY, JUGGLE_GRAVITY_MAX, JUGGLE_GRAVITY_PER_HIT,
} from '../engine/constants';
import type { Game } from '../engine/game';
import { hurtbox, overlaps, type Rect } from '../engine/geometry';

/** The dummy's swing hitbox, also drawn by the hitbox overlay. */
export const dummySwingBox = (g: Game): Rect => {
  const d = g.d;
  return { x: d.face > 0 ? d.x + 8 : d.x - 80, y: d.y - 82, w: 72, h: 52 };
};

export const dummySwingActive = (g: Game): boolean =>
  g.d.st === 'wind' && g.d.t > DUMMY.windup && g.d.t <= DUMMY.activeEnd;

export function updateDummy(g: Game): void {
  const { d, p } = g;
  if (d.flash > 0) d.flash--;

  if (d.air) {
    d.vy += d.st === 'hit'
      ? JUGGLE_GRAVITY + Math.min(JUGGLE_GRAVITY_MAX, g.combo.hits * JUGGLE_GRAVITY_PER_HIT)
      : GRAVITY;
  }
  d.x += d.vx;
  d.y += d.vy;
  if (!d.air) d.vx *= GROUND_FRICTION;

  if (d.y >= GROUND_Y) {
    d.y = GROUND_Y;
    if (d.air) {
      d.air = false;
      d.vy = 0;
      if (d.st === 'hit') {
        // A juggled target that lands is knocked down, which ends the combo.
        d.st = 'down';
        d.t = DUMMY.knockdownFrames;
        g.shake = Math.max(g.shake, 4);
        g.sfx.play('land');
        g.dust(d.x);
        g.endCombo();
      }
    }
  }

  switch (d.st) {
    case 'hit':
      if (!d.air && --d.t <= 0) {
        d.st = 'idle';
        g.endCombo();
      }
      break;
    case 'blk':
    case 'down':
      if (--d.t <= 0) d.st = 'idle';
      break;
    case 'idle':
      d.face = p.x >= d.x ? 1 : -1;
      if (g.opt.mode === 'swing' && Math.abs(p.x - d.x) < DUMMY.swingRange) {
        if (++d.cd > DUMMY.swingDelay) {
          d.st = 'wind';
          d.t = 0;
          d.cd = 0;
          d.hitP = false;
        }
      } else d.cd = 0;
      break;
    case 'wind':
      d.t++;
      if (d.t === DUMMY.windup + 1) g.sfx.play('swing');
      if (dummySwingActive(g) && !d.hitP && overlaps(dummySwingBox(g), hurtbox(p))) {
        d.hitP = true;
        swingHits(g);
      }
      if (d.t >= DUMMY.total) d.st = 'idle';
      break;
  }
}

function swingHits(g: Game): void {
  const { d, p } = g;
  if (p.inv > 0) {
    g.note('Evaded');
  } else if (p.st === 'guard' && p.face === -d.face) {
    p.vx = d.face * 4;
    g.stop = 4;
    g.spark(p.x + p.face * 24, p.y - 56, '#7fd8ff', 6);
    g.sfx.play('block');
    g.note('Guard');
  } else {
    p.st = 'hit';
    p.mv = null;
    p.t = 24;
    p.vx = d.face * 5;
    p.flash = 6;
    p.hp = Math.max(0, p.hp - DUMMY.damage);
    g.stop = 6;
    g.shake = 6;
    g.spark(p.x, p.y - 60, '#f08a5d', 10);
    g.sfx.play('hit', 0.8);
    g.numbers.push({ x: p.x, y: p.y - 108, v: DUMMY.damage, t: 42, c: '#f08a5d' });
  }
}
