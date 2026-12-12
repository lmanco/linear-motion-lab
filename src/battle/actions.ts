import type { Dir } from '../data/defs';
import { nextOf, usableIn, type Move } from '../data/moves';
import { AIR_ARTE_HOP, BACKSTEP, CALLOUT_FRAMES } from '../engine/constants';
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
  // Every arte's name pops in at the top, replacing the last one.
  if (m.tier >= 1) b.callout = { text: m.name, enemy: f.team === 'enemy', f: CALLOUT_FRAMES };
  if (m.tier === 2) {
    b.zoom = 44;
    b.zoomOn = f;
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
    // A short hop back, invulnerable at first; a few frames of landing after it touches down.
    f.st = 'back';
    f.t = BACKSTEP.land;
    f.inv = BACKSTEP.invuln;
    f.air = true;
    f.vy = BACKSTEP.vy;
    f.vx = -f.face * BACKSTEP.vx;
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
  // A ground arte pressed in the air doesn't come out.
  if (m.tier >= 1 && !usableIn(m, f.air)) return true;
  if (f.tp < m.tp) {
    if (mine) b.sfx.play('nope');
    return true;
  }
  if (m.tier >= 1 && m.air === 'jump' && !f.air) {
    // An air arte from the ground: hop straight up, then do it (stepHop).
    f.st = 'free';
    f.mv = null;
    f.vx = 0;
    f.vy = f.char.motion.jumpVy * AIR_ARTE_HOP.vy;
    f.air = true;
    f.hop = { move: id, face: a.face, t: AIR_ARTE_HOP.frames };
    b.sfx.play('swing');
    return true;
  }
  startMove(b, f, m, a.face);
  return true;
}

/**
 * A fighter hopping into an air arte: counts down, then starts it (TP is
 * checked again then). Getting hit, or landing, calls it off. Returns true
 * while hopping, so buffered presses wait.
 */
export function stepHop(b: Battle, f: Fighter): boolean {
  const h = f.hop;
  if (!h) return false;
  if (f.st !== 'free' || !f.air) {
    f.hop = null;
    return false;
  }
  if (--h.t > 0) return true;
  f.hop = null;
  const m = b.moves[h.move];
  if (f.tp >= m.tp) startMove(b, f, m, h.face);
  return true;
}
