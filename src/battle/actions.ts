import type { Dir } from '../data/defs';
import type { Move } from '../data/moves';
import { BACKSTEP } from '../engine/constants';
import { AIR_DRIFT } from '../engine/constants';
import type { Action, ActionKind, Aim } from '../engine/types';
import type { Battle } from './battle';
import type { Fighter } from './fighter';

/** The move id f's slots give for an action and direction, or null if the slot is empty. */
function pick(f: Fighter, act: ActionKind, dir: Aim): string | null {
  const set = f.air ? f.slots.air : f.slots.ground;
  if (act === 'arc') return set.arcane;
  const d: Dir = dir ?? 'n';
  const slots = act === 'atk' ? set.base : set.arte;
  return slots[d] ?? slots.n;
}

function startMove(b: Battle, f: Fighter, m: Move): void {
  const h = f.intent.h;
  if (h) f.face = h > 0 ? 1 : -1;
  f.st = 'move';
  f.mv = m;
  f.mf = 0;
  f.conf = false;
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
    f.vx = f.intent.h * AIR_DRIFT;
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
      if (!cur.next) return false;
      id = cur.next;
    } else {
      id = pick(f, a.act, a.dir);
      if (!id) return true;
      const t = b.moves[id];
      if (t.tier <= cur.tier) return false;
      if (t.tier === 2 && b.opt.arcReq && cur.tier !== 1) return false;
    }
  } else if (f.st === 'free' || f.st === 'guard') {
    id = pick(f, a.act, a.dir);
    if (!id) return true;
    if (b.moves[id].tier === 2 && b.opt.arcReq) {
      if (mine) {
        b.note('Arcane artes cancel from an arte');
        b.sfx.play('nope');
      }
      return true;
    }
  } else {
    return false;
  }

  const m = b.moves[id];
  if (f.tp < m.tp) {
    if (mine) {
      b.note('Not enough TP');
      b.sfx.play('nope');
    }
    return true;
  }
  startMove(b, f, m);
  return true;
}
