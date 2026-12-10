import { EDITABLE, minFor, type Move, type MoveTable } from './moves';
import { ALL_DEFAULT_MOVES } from './roster';
import { BUTTONS, KEY_SLOTS, defaultBindings, type Bindings } from '../engine/input';
import type { ControlMode } from '../engine/types';
import type { CharacterDef } from './defs';
import { mergeLoadout, type Loadout } from './loadout';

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
  for (const d of ALL_DEFAULT_MOVES) {
    const m: Move = { ...d };
    // Saves from before moves were namespaced used bare ids ('base1') for the sword's moves.
    const o = saved[d.id] ?? (d.id.startsWith('sword.') ? saved[d.id.slice('sword.'.length)] : undefined);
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
  for (const d of ALL_DEFAULT_MOVES) {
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

const BIND_KEY = 'lml-bindings';

/** Default bindings merged with any saved in this browser; unknown or malformed entries are ignored. */
export function loadBindings(): Bindings {
  const b = defaultBindings();
  let saved: { keys?: Record<string, unknown>; pad?: Record<string, unknown> } = {};
  try {
    const raw = localStorage.getItem(BIND_KEY);
    if (raw) saved = JSON.parse(raw) ?? {};
  } catch {
    /* storage unavailable or corrupt: use defaults */
  }
  for (const { id } of BUTTONS) {
    const k = saved.keys?.[id];
    if (Array.isArray(k)) {
      const codes = k.filter((c): c is string => typeof c === 'string').slice(0, KEY_SLOTS);
      while (codes.length < KEY_SLOTS) codes.push('');
      b.keys[id] = codes;
    }
    const p = saved.pad?.[id];
    if (typeof p === 'number' && Number.isInteger(p) && p >= -1 && p < 32) b.pad[id] = p;
  }
  return b;
}

export function saveBindings(b: Bindings): void {
  try {
    localStorage.setItem(BIND_KEY, JSON.stringify(b));
  } catch {
    /* ignore */
  }
}

export function clearBindings(): void {
  try {
    localStorage.removeItem(BIND_KEY);
  } catch {
    /* ignore */
  }
}

const MUTE_KEY = 'lml-mute';

export function loadMute(): boolean {
  try {
    return localStorage.getItem(MUTE_KEY) === '1';
  } catch {
    return false;
  }
}

export function saveMute(m: boolean): void {
  try {
    localStorage.setItem(MUTE_KEY, m ? '1' : '0');
  } catch {
    /* ignore */
  }
}

const CONTROL_KEY = 'lml-control';

/** Control mode per character id (unset: the defaults in main). */
export function loadControl(): Record<string, ControlMode> {
  const out: Record<string, ControlMode> = {};
  try {
    const saved = JSON.parse(localStorage.getItem(CONTROL_KEY) ?? '{}');
    if (saved && typeof saved === 'object')
      for (const [k, v] of Object.entries(saved)) if (v === 'manual' || v === 'semi' || v === 'auto') out[k] = v;
  } catch {
    /* storage unavailable or corrupt */
  }
  return out;
}

export function saveControl(c: Record<string, ControlMode>): void {
  try {
    localStorage.setItem(CONTROL_KEY, JSON.stringify(c));
  } catch {
    /* ignore */
  }
}

const TRAINEE_KEY = 'lml-trainee';

/** Which party slot trains in the training room. */
export function loadTrainee(): number {
  try {
    const n = Number(localStorage.getItem(TRAINEE_KEY));
    return Number.isInteger(n) && n >= 0 ? n : 0;
  } catch {
    return 0;
  }
}

export function saveTrainee(i: number): void {
  try {
    localStorage.setItem(TRAINEE_KEY, String(i));
  } catch {
    /* ignore */
  }
}

const LOADOUT_KEY = 'lml-loadout';

/** The saved arte slots and shortcuts, merged over the defaults for these characters (first is the lead). */
export function loadLoadout(party: CharacterDef[]): Loadout {
  let saved: unknown = null;
  try {
    saved = JSON.parse(localStorage.getItem(LOADOUT_KEY) ?? 'null');
  } catch {
    /* storage unavailable or corrupt: defaults */
  }
  return mergeLoadout(saved, party);
}

export function saveLoadout(l: Loadout): void {
  try {
    localStorage.setItem(LOADOUT_KEY, JSON.stringify(l));
  } catch {
    /* ignore */
  }
}

export function clearLoadout(): void {
  try {
    localStorage.removeItem(LOADOUT_KEY);
  } catch {
    /* ignore */
  }
}
