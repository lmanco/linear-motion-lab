import type { Dir } from '../data/defs';
import { nextOf, usableIn, type Move } from '../data/moves';
import { BACKSTEP } from '../engine/constants';
import type { Action, ActionKind, Aim } from '../engine/types';
import type { Battle } from './battle';
import type { Fighter } from './fighter';

/** The move id f's slots give for an action and direction, or null if the slot is empty. */
export function pick(f: Fighter, act: ActionKind, dir: Aim): string | null {
  const d: Dir = dir ?? 'n';
  const slots = act === 'atk' ? f.slots.base[f.air ? 'air' : 'ground'] : f.slots.arte;
  return slots[d] ?? slots.n;
}

function startMove(b: Battle, f: Fighter, m: Move, face?: -1 | 1): void {
  const h = f.intent.h;
  if (face) f.face = face;
  else if (h) f.face = h > 0 ? 1 : -1;
  else if (f.intent.face) f.face = f.intent.face;
  f.st = 'move';
  f.mv = m;
  f.mf = 0;
  f.conf = false;
  f.iron = m.iron ?? 0;
  f.hitLog.clear();
  f.mid++;
  f.tp -= m.tp;
  if (m.tier) b.sfx.play(m.tier === 2 ? 'arcane' : 'arte');
  if (m.tier === 2) {
    b.zoom = 44;
    b.zoomOn = f;
    b.note(m.name);
  }
}

/** Tries to perform a buffered action. Returns true when the action is used up. */
export function tryAct(b: Battle, f: Fighter, a: Action): boolean {
  const neutral = (f.st === 'free' || f.st === 'guard') && !f.air;
  const mine = f === b.controlled;
  if (a.act === 'jump') {
    if (!neutral) return false;
    f.st = 'free';
    f.vy = f.char.motion.jumpVy;
    f.air = true;
    // The arc is fixed at takeoff: up-back, straight up or up-forward.
    f.vx = Math.sign(f.intent.h) * f.char.motion.jumpVx;
    b.sfx.play('swing');
    return true;
  }
  if (a.act === 'back') {
    if (!neutral) return false;
    f.st = 'back';
    f.t = BACKSTEP.frames;
    f.inv = BACKSTEP.invuln;
    f.vx = -f.face * BACKSTEP.speed;
    b.sfx.play('swing');
    return true;
  }

  let id: string | null;
  if (f.st === 'move') {
    if (!b.cancelOpen(f)) return false;
    const cur = f.mv!;
    if (a.act === 'atk') {
      const next = nextOf(cur, a.dir ?? 'n');
      if (!next) return false;
      id = next;
    } else {
      id = a.move ?? pick(f, a.act, a.dir);
      if (!id) return true;
      const t = b.moves[id];
      // Up a tier (base attack → base arte → arcane arte), or with free chaining any arte into a different arte.
      const free = b.opt.freeChain && cur.tier >= 1 && t.id !== cur.id;
      if (t.tier <= cur.tier && !free) return false;
    }
  } else if (f.st === 'free' || f.st === 'guard') {
    id = a.move ?? pick(f, a.act, a.dir);
    if (!id) return true;
  } else {
    return false;
  }

  const m = b.moves[id];
  // An arte set for the ground does nothing in the air, and the other way round.
  if (m.tier >= 1 && !usableIn(m, f.air)) return true;
  if (f.tp < m.tp) {
    if (mine) {
      b.note('Not enough TP');
      b.sfx.play('nope');
    }
    return true;
  }
  startMove(b, f, m, a.face);
  return true;
}
