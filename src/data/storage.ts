import { DEFAULT_MOVES, EDITABLE, minFor, type Move, type MoveTable } from './moves';

const KEY = 'lml-moves';
const clamp = (v: number, lo: number, hi: number) => Math.max(lo, Math.min(hi, v));

/** Defaults merged with any edits saved in this browser. */
export function loadMoves(): MoveTable {
  let saved: Record<string, Record<string, unknown>> = {};
  try {
    const raw = localStorage.getItem(KEY);
    if (raw) saved = JSON.parse(raw) ?? {};
  } catch {
    /* storage unavailable or corrupt: use defaults */
  }
  const table = {} as MoveTable;
  for (const d of DEFAULT_MOVES) {
    const m: Move = { ...d };
    const o = saved[d.id];
    if (o && typeof o === 'object') {
      for (const k of EDITABLE) {
        if (!(k in o)) continue;
        const v = Math.round(Number(o[k]));
        if (Number.isFinite(v)) m[k] = clamp(v, minFor(k), 999);
      }
    }
    table[d.id] = m;
  }
  return table;
}

/** Saves only the values that differ from the defaults. */
export function saveMoves(table: MoveTable): void {
  const out: Record<string, Record<string, number>> = {};
  for (const d of DEFAULT_MOVES) {
    const diff: Record<string, number> = {};
    for (const k of EDITABLE) if (table[d.id][k] !== d[k]) diff[k] = table[d.id][k];
    if (Object.keys(diff).length) out[d.id] = diff;
  }
  try {
    localStorage.setItem(KEY, JSON.stringify(out));
  } catch {
    /* ignore */
  }
}

export function clearMoves(): void {
  try {
    localStorage.removeItem(KEY);
  } catch {
    /* ignore */
  }
}
