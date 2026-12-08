import { phaseOf, type Move } from '../data/moves';
import { AIR_DRIFT, BACKSTEP, GRAVITY, GROUND_FRICTION, GROUND_Y, HP_MAX, WALK_SPEED } from '../engine/constants';
import type { Game } from '../engine/game';
import { hitbox, hurtbox, overlaps } from '../engine/geometry';

export function updatePlayer(g: Game): void {
  const p = g.p;
  const input = g.input;
  const h = input.hdir();
  const towardDummy = g.d.x >= p.x ? 1 : -1;

  if (p.inv > 0) p.inv--;
  if (p.flash > 0) p.flash--;
  if (p.sq > 0) p.sq--;
  p.hp = Math.min(HP_MAX, p.hp + 1);

  if (p.st === 'hit') {
    if (--p.t <= 0) p.st = 'free';
  } else if (p.st === 'back') {
    if (--p.t <= 0) p.st = input.held('guard') ? 'guard' : 'free';
  } else if (p.st === 'move' && p.mv) {
    stepMove(g, p.mv);
  } else if (!p.air && input.held('guard')) {
    p.st = 'guard';
    p.vx *= 0.6;
    p.face = towardDummy;
  } else {
    p.st = 'free';
    if (!p.air) {
      p.vx = h * WALK_SPEED;
      p.face = h ? (h > 0 ? 1 : -1) : towardDummy;
    } else if (h) {
      p.vx += (h * AIR_DRIFT - p.vx) * 0.08;
    }
  }

  // Physics
  const mv = p.mv;
  const inMove = p.st === 'move' && mv !== null;
  const hang = inMove && !!mv.hang && p.air && phaseOf(mv, p.mf) !== 'r';
  if (p.air) {
    if (hang) p.vy *= 0.5;
    else p.vy += GRAVITY;
  }
  if (!p.air && p.st !== 'free' && p.st !== 'guard') {
    const dashing = inMove && !!mv.hold && phaseOf(mv, p.mf) === 'a';
    p.vx *= p.st === 'back' ? BACKSTEP.friction : dashing ? 1 : GROUND_FRICTION;
  }
  p.x += p.vx;
  p.y += p.vy;

  if (p.y >= GROUND_Y) {
    p.y = GROUND_Y;
    if (p.air) {
      p.air = false;
      p.vy = 0;
      p.sq = 7;
      g.sfx.play('land');
      if (inMove && mv.land) {
        g.shake = Math.max(g.shake, 6);
        g.dust(p.x);
      } else if (inMove && mv.hang) {
        // Air moves end when you touch down.
        p.st = 'free';
        p.mv = null;
      }
    }
  }
}

function stepMove(g: Game, m: Move): void {
  const p = g.p;
  p.mf++;
  const ph = phaseOf(m, p.mf);

  if (p.mf === m.s + 1) {
    if (m.lunge && !p.air) p.vx = m.lunge * p.face * 1.6;
    if (m.self) {
      p.vx = m.self[0] * p.face;
      if (m.self[1]) {
        p.vy = m.self[1];
        p.air = true;
      }
    }
    if (m.proj) g.projectiles.push({ x: p.x + p.face * 34, y: p.y - 60, vx: m.proj * p.face, move: m, life: 70, hit: false, mid: p.mid });
    g.sfx.play('swing');
  }
  if (ph === 'a' && m.hold && m.self) p.vx = m.self[0] * p.face;
  if (m.land && ph === 'a') {
    // Stay active until landing, then jump straight to recovery.
    if (p.air && p.mf === m.s + m.a) p.mf--;
    else if (!p.air && p.mf > m.s + 1) p.mf = m.s + m.a;
  }
  if (ph === 'a') hitCheck(g, m);
  if (p.mf >= m.s + m.a + m.r) {
    p.st = 'free';
    p.mv = null;
  }
}

function hitCheck(g: Game, m: Move): void {
  const { p, d } = g;
  const box = hitbox(p, m);
  if (!box || d.st === 'down') return;
  if (m.every ? p.mf - p.last < m.every : p.last > 0) return;
  if (!overlaps(box, hurtbox(d))) return;
  p.last = p.mf;
  const isFinal = !!m.fin && p.mf > m.s + m.a - (m.every ?? 0);
  g.strike(m, p.face, isFinal ? m.fin! : null, d.x - p.face * 12, d.y - 58, true);
}
