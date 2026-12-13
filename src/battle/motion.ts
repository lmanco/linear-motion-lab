import { leadOf, phaseOf, PROJ_RANGE, projOf, type Move } from '../data/moves';
import { release } from './effects';
import { feel } from '../engine/feel';
import {
  AIR_STEER, ARC_DEFAULT_DIST, ARC_MIN_SPEED, GRAVITY, GROUND_FRICTION, GROUND_Y, JUGGLE_GRAVITY, JUGGLE_GRAVITY_MAX,
  JUGGLE_GRAVITY_PER_HIT, KNOCKDOWN_FRAMES, KO_FADE, RAIN_DRIFT, RAIN_HEIGHT, STAGE_MARGIN, TRAINING_HP_REGEN, WALL_PUSH_REACH,
} from '../engine/constants';
import { hitbox, hurtbox, overlaps } from '../engine/geometry';
import type { Battle } from './battle';
import type { Fighter } from './fighter';
import { strike } from './hits';

/** Leaves hitstun, blockstun or knockdown: straight into guard if guard is held, or KO if defeated. */
function recover(b: Battle, f: Fighter): void {
  const wasHit = f.st === 'hit';
  const wasDown = f.st === 'down';
  if (wasHit || wasDown) f.freeAt = b.frame;
  // Getting up from a knockdown: a moment no one can hit it (wake-up invulnerability).
  if (wasDown && !f.dying) f.inv = Math.max(f.inv, feel.wakeInv);
  if (f.dying) {
    f.st = 'ko';
    f.t = KO_FADE;
    f.vx = 0;
  } else f.st = !f.air && f.intent.guard ? 'guard' : 'free';
  if (wasHit) b.leftHitstun(f);
}

/** One frame of a fighter: its state, its move, physics and landing. */
export function stepFighter(b: Battle, f: Fighter): void {
  const h = f.intent.h;
  const turn = f.intent.face;

  if (f.inv > 0) f.inv--;
  if (f.flash > 0) f.flash--;
  if (f.sq > 0) f.sq--;
  if (b.rules.regen && f.team === 'party' && f.st !== 'ko') f.hp = Math.min(f.maxHp, f.hp + TRAINING_HP_REGEN);
  if (f.st === 'ko') {
    f.t--;
    return;
  }

  // States the fighter acts in run before physics.
  if (f.st === 'back') {
    // A hop back: its short landing counts down once it's on the ground.
    if (!f.air && --f.t <= 0) f.st = f.intent.guard ? 'guard' : 'free';
  } else if (f.st === 'move' && f.mv) {
    stepMove(b, f, f.mv);
  } else if (f.st === 'free' || f.st === 'guard') {
    if (!f.air && f.intent.guard) {
      f.st = 'guard';
      if (f.char.motion.walk) f.vx *= 0.6;
      if (turn) f.face = turn;
    } else {
      f.st = 'free';
      if (!f.air) {
        // Fighters that can't walk (the dummy) keep sliding off knockback instead of stopping dead.
        if (f.char.motion.walk) f.vx = h * f.char.motion.walk * feel.walk * (f.intent.run ? feel.run : 1);
        if (h) f.face = h > 0 ? 1 : -1;
        else if (turn) f.face = turn;
      } else if (h && AIR_STEER) {
        f.vx += (h * f.char.motion.jumpVx - f.vx) * AIR_STEER;
      }
    }
  }

  // Physics
  const mv = f.mv;
  const inMove = f.st === 'move' && mv !== null;
  const sliding = f.st === 'hit' || f.st === 'down' || f.st === 'blk' || ((f.st === 'free' || f.st === 'guard') && !f.char.motion.walk);
  const hang = inMove && !!mv.hang && f.air && phaseOf(mv, f.mf) !== 'r';
  if (f.air) {
    if (f.st === 'hit') f.vy += (JUGGLE_GRAVITY + Math.min(JUGGLE_GRAVITY_MAX, f.juggle * JUGGLE_GRAVITY_PER_HIT)) * feel.gravity;
    else if (hang) f.vy *= 0.5;
    else f.vy += GRAVITY * feel.gravity;
  }
  if (!f.air && (inMove || f.st === 'back')) {
    const dashing = inMove && !!mv.hold && phaseOf(mv, f.mf) === 'a';
    f.vx *= dashing ? 1 : GROUND_FRICTION;
  }
  f.x += f.vx;
  f.y += f.vy;
  wallPush(b, f);
  // Knockback slides: full speed on the first frame, then friction.
  if (!f.air && sliding) f.vx *= GROUND_FRICTION;

  if (f.y >= GROUND_Y) {
    f.y = GROUND_Y;
    if (f.air) {
      f.air = false;
      f.vy = 0;
      if (f.st === 'hit') {
        // A juggled fighter that lands is knocked down, which ends the combo.
        f.st = 'down';
        f.t = KNOCKDOWN_FRAMES;
        b.shake = Math.max(b.shake, 4);
        b.sfx.play('land');
        b.dust(f.x);
        b.leftHitstun(f);
      } else {
        f.sq = 7;
        b.sfx.play('land');
        // A backstep hop stops where it lands.
        if (f.st === 'back') f.vx = 0;
        if (inMove && mv.land) {
          b.shake = Math.max(b.shake, 6);
          b.dust(f.x);
        } else if (inMove && mv.hang) {
          // Air moves end when you touch down.
          f.st = 'free';
          f.mv = null;
        }
      }
    }
  }

  // States the fighter is stuck in count down after physics.
  if (f.st === 'hit') {
    if (!f.air && --f.t <= 0) recover(b, f);
  } else if (f.st === 'blk' || f.st === 'down') {
    if (--f.t <= 0) recover(b, f);
  }
}

/**
 * Wall push: a fighter knocked (or guard-pushed) into the stage edge stops
 * there, and what's left of its knockback moves whoever hit it back instead,
 * if they're on the ground and close by. Its slide on the ground then fades
 * with friction, as the knockback would have.
 */
function wallPush(b: Battle, f: Fighter): void {
  if (!feel.wallPush || !f.vx || !(f.st === 'hit' || f.st === 'down' || f.st === 'blk' || f.st === 'guard')) return;
  const m = STAGE_MARGIN[f.team];
  const into = f.vx > 0 ? f.x > b.stage.r - m : f.x < b.stage.l + m;
  if (!into) return;
  const a = b.byUid(f.hitBy);
  if (a && a.team !== f.team && !a.air && Math.sign(f.x - a.x) === Math.sign(f.vx) && Math.abs(f.x - a.x) < WALL_PUSH_REACH)
    a.vx = -f.vx * feel.wallPush;
  f.vx = 0;
}

function stepMove(b: Battle, f: Fighter, m: Move): void {
  f.mf++;
  const ph = phaseOf(m, f.mf);

  if (f.mf === leadOf(m) + 1) {
    if (m.lunge && !f.air) f.vx = m.lunge * f.face * 1.6;
    if (m.self) {
      f.vx = m.self[0] * f.face;
      if (m.self[1]) {
        f.vy = m.self[1];
        f.air = true;
      }
    }
    if (m.effect) release(b, f, m);
    b.sfx.play(m.cast ? 'cast' : 'swing');
  }
  if (m.proj) fireShots(b, f, m);
  if (ph === 'a' && m.hold && m.self) f.vx = m.self[0] * f.face;
  if (m.land && ph === 'a') {
    // Stay active until landing, then jump straight to recovery.
    if (f.air && f.mf === leadOf(m) + m.a) f.mf--;
    else if (!f.air && f.mf > leadOf(m) + 1) f.mf = leadOf(m) + m.a;
  }
  if (f.mf >= leadOf(m) + m.a + m.r) {
    f.st = 'free';
    f.mv = null;
  }
}

/** A hit found this frame, applied once every fighter's hits are found (so both sides of a trade land). */
export interface PendingHit {
  att: Fighter;
  def: Fighter;
  m: Move;
  dir: number;
  fin: [number, number] | null;
  hx: number;
  hy: number;
}

/** Finds the hits f's active move lands this frame. */
export function findHits(b: Battle, f: Fighter, out: PendingHit[]): void {
  const m = f.mv;
  if (f.st !== 'move' || !m || phaseOf(m, f.mf) !== 'a') return;
  const box = hitbox(f, m);
  if (!box) return;
  for (const d of b.opponents(f)) {
    if (d.st === 'down') continue;
    const last = f.hitLog.get(d.uid) ?? -99;
    if (m.every ? f.mf - last < m.every : last > 0) continue;
    if (!overlaps(box, hurtbox(d, d.char.body))) continue;
    f.hitLog.set(d.uid, f.mf);
    if (d.inv > 0) continue;
    const isFinal = !!m.fin && f.mf > leadOf(m) + m.a - (m.every ?? 0);
    out.push({ att: f, def: d, m, dir: f.face, fin: isFinal ? m.fin! : null, hx: d.x - f.face * 12, hy: d.y - 58 });
  }
}

/** Applies the hits found this frame, in order. */
export function applyHits(b: Battle, hits: PendingHit[]): void {
  for (const h of hits) if (!h.def.dying) strike(b, h.att, h.def, h.m, h.dir, h.fin, h.hx, h.hy, true);
}

/** A projectile move's shots: the first on the first active frame, then one every `gap` frames. */
function fireShots(b: Battle, f: Fighter, m: Move): void {
  const p = projOf(m)!;
  const k = f.mf - (leadOf(m) + 1);
  const gap = p.gap ?? 6;
  const count = p.count ?? 1;
  if (k < 0 || k % gap !== 0 || k / gap >= count || f.mf > leadOf(m) + m.a) return;
  const base = { move: m, hit: false, owner: f.uid, team: f.team, mid: f.mid, kind: p.kind ?? 'arrow', pierce: !!p.pierce, struck: [], g: 0 };
  if (p.rain) {
    // Rain on the target's area (or ahead), from above, spread evenly with a little jitter.
    const t = b.targetOf(f);
    const cx = t ? t.x : f.x + f.face * 260;
    const x = cx - p.rain / 2 + (p.rain * (k / gap + 0.5)) / count + (b.rng.next() - 0.5) * 24;
    b.projectiles.push({ ...base, x: x - f.face * RAIN_DRIFT * RAIN_HEIGHT / p.speed, y: GROUND_Y - RAIN_HEIGHT, vx: f.face * RAIN_DRIFT, vy: p.speed, life: p.range ?? PROJ_RANGE });
    return;
  }
  const x = f.x + f.face * 34;
  const y = f.y - (p.h ?? 60);
  if (p.arc) {
    // A lob that comes down on the target's middle: time to fall there from the launch, then the speed to cover the distance.
    const t = b.targetOf(f);
    const dist = t ? Math.abs(t.x - x) : ARC_DEFAULT_DIST;
    const aimY = t ? t.y - t.char.body.h / 2 : GROUND_Y - 40;
    const vy = p.vy ?? -8;
    const drop = aimY - y;
    const time = (-vy + Math.sqrt(Math.max(0, vy * vy + 2 * p.arc * drop))) / p.arc;
    const vx = Math.max(ARC_MIN_SPEED, Math.min(p.speed, dist / time));
    b.projectiles.push({ ...base, x, y, vx: vx * f.face, vy, g: p.arc, life: p.range ?? PROJ_RANGE });
    return;
  }
  b.projectiles.push({ ...base, x, y, vx: p.speed * f.face, vy: p.vy ?? 0, life: p.range ?? PROJ_RANGE });
}
