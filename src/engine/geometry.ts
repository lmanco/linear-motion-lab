import type { Move } from '../data/moves';
import type { Body, Player } from './types';

export interface Rect {
  x: number;
  y: number;
  w: number;
  h: number;
}

export const overlaps = (a: Rect, b: Rect): boolean =>
  a.x < b.x + b.w && b.x < a.x + a.w && a.y < b.y + b.h && b.y < a.y + a.h;

/** Standing or knocked-down hurtbox. */
export const hurtbox = (e: Body, down = false): Rect =>
  down ? { x: e.x - 46, y: e.y - 34, w: 92, h: 34 } : { x: e.x - 21, y: e.y - 94, w: 42, h: 94 };

/** World-space hitbox of the player's move, mirrored by facing. */
export function hitbox(p: Player, m: Move): Rect | null {
  if (!m.box) return null;
  const [ox, oy, w, h] = m.box;
  return { x: p.face > 0 ? p.x + ox : p.x - ox - w, y: p.y + oy, w, h };
}

export const projectileBox = (x: number, y: number): Rect => ({ x: x - 20, y: y - 15, w: 40, h: 30 });
