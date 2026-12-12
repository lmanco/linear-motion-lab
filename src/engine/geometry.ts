import type { Move } from '../data/moves';
import type { Body } from './types';

export interface Rect {
  x: number;
  y: number;
  w: number;
  h: number;
}

export const overlaps = (a: Rect, b: Rect): boolean =>
  a.x < b.x + b.w && b.x < a.x + a.w && a.y < b.y + b.h && b.y < a.y + a.h;

/** Standing hurtbox of a body of the given size, or the knocked-down one. */
export const hurtbox = (e: Body, size: { w: number; h: number }, down = false): Rect =>
  down ? { x: e.x - 46, y: e.y - 34, w: 92, h: 34 } : { x: e.x - size.w / 2, y: e.y - size.h, w: size.w, h: size.h };

/** World-space hitbox of a move, mirrored by facing. */
export function hitbox(e: Body, m: Move): Rect | null {
  if (!m.box) return null;
  const [ox, oy, w, h] = m.box;
  return { x: e.face > 0 ? e.x + ox : e.x - ox - w, y: e.y + oy, w, h };
}

export const projectileBox = (x: number, y: number, kind: 'wave' | 'arrow' | 'orb' = 'wave'): Rect =>
  kind === 'arrow' ? { x: x - 16, y: y - 9, w: 32, h: 18 } : { x: x - 20, y: y - 15, w: 40, h: 30 };
