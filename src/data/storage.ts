import { clampFeel, DEFAULT_FEEL, feel, type Feel } from '../engine/feel';
import { EDITABLE, editGet, editSet, minFor, type Move, type MoveTable } from './moves';
import { ALL_DEFAULT_MOVES } from './roster';
import { BUTTONS, KEY_SLOTS, defaultBindings, type Bindings } from '../engine/input';
import type { ControlMode } from '../engine/types';
import type { CharacterDef } from './defs';
import { mergeLoadout, type Loadout } from './loadout';
import { mergePresets, mergeSetup, type SavedPreset, type TrainingSetup } from './training';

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
        // A cast only on moves that have one (it makes a move a spell).
        if (!(k in o) || editGet(d, k) === undefined) continue;
        const v = Math.round(Number(o[k]));
        if (Number.isFinite(v)) editSet(m, k, clamp(v, minFor(k), 999));
      }
    }
    table[d.id] = m;
  }
  return table;
}

/** The move table edits as saved (values that differ from the defaults, by move id). */
export function loadMoveEdits(): Record<string, Record<string, number>> {
  try {
    const v = JSON.parse(localStorage.getItem(KEY) ?? '{}');
    return v && typeof v === 'object' ? v : {};
  } catch {
    return {};
  }
}

/** Saves only the values that differ from the defaults. */
export function saveMoves(table: MoveTable): void {
  const out: Record<string, Record<string, number>> = {};
  for (const d of ALL_DEFAULT_MOVES) {
    const diff: Record<string, number> = {};
    for (const k of EDITABLE) {
      const v = editGet(table[d.id], k);
      if (v !== undefined && v !== editGet(d, k)) diff[k] = v;
    }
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

/** Control mode per formation slot (index; unset: the defaults in main). */
export function loadControl(): (ControlMode | null)[] {
  try {
    const saved = JSON.parse(localStorage.getItem(CONTROL_KEY) ?? '[]');
    // Older saves kept modes per character (an object): back to the defaults.
    if (Array.isArray(saved)) return saved.map((v) => (v === 'manual' || v === 'semi' || v === 'auto' ? v : null));
  } catch {
    /* storage unavailable or corrupt */
  }
  return [];
}

export function saveControl(c: (ControlMode | null)[]): void {
  try {
    localStorage.setItem(CONTROL_KEY, JSON.stringify(c));
  } catch {
    /* ignore */
  }
}

const SETUP_KEY = 'lml-setup';

/** The training setup (party, enemies, stage, rules), over the room defaults. */
/** The saved training setup, or fresh() when there's none. */
export function loadSetup(roster: string[], enemyIds: string[], fresh: () => TrainingSetup): TrainingSetup {
  let saved: unknown = null;
  try {
    saved = JSON.parse(localStorage.getItem(SETUP_KEY) ?? 'null');
  } catch {
    /* storage unavailable or corrupt: defaults */
  }
  if (!saved || typeof saved !== 'object') return fresh();
  return mergeSetup(saved, roster, enemyIds);
}

export function saveSetup(t: TrainingSetup): void {
  try {
    localStorage.setItem(SETUP_KEY, JSON.stringify(t));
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

const PRESETS_KEY = 'lml-presets';

/** Training setups saved as presets. */
export function loadPresets(roster: string[], enemyIds: string[]): SavedPreset[] {
  try {
    return mergePresets(JSON.parse(localStorage.getItem(PRESETS_KEY) ?? '[]'), roster, enemyIds);
  } catch {
    return [];
  }
}

export function savePresets(p: SavedPreset[]): void {
  try {
    localStorage.setItem(PRESETS_KEY, JSON.stringify(p));
  } catch {
    /* ignore */
  }
}

const FEEL_KEY = 'lml-feel';

/** Loads saved feel settings into the live object (anything missing or out of range falls back). */
/**
 * Defaults that have since changed. Saves before only-changes saving (no
 * `v`) kept every value, so one of these there means "never moved": it's
 * dropped and the current default applies.
 */
const PAST_FEEL_DEFAULTS: Partial<Record<keyof Feel, number[]>> = { enemyHp: [2], enemyDmg: [1.3], walk: [1], run: [2] };
const FEEL_VERSION = 2;

export function loadFeel(): void {
  try {
    const saved = JSON.parse(localStorage.getItem(FEEL_KEY) ?? '{}') as Record<string, unknown>;
    const old = saved.v !== FEEL_VERSION;
    for (const k of Object.keys(DEFAULT_FEEL) as (keyof Feel)[]) {
      const v = Number(saved[k]);
      const unmoved = old && PAST_FEEL_DEFAULTS[k]?.includes(v);
      feel[k] = Number.isFinite(v) && saved[k] !== undefined && !unmoved ? clampFeel(k, v) : DEFAULT_FEEL[k];
    }
  } catch {
    /* defaults */
  }
}

/** Saves only the settings that differ from their defaults, so a changed default reaches anyone who never moved it. */
export function saveFeel(): void {
  try {
    const moved = Object.fromEntries((Object.keys(DEFAULT_FEEL) as (keyof Feel)[]).filter((k) => feel[k] !== DEFAULT_FEEL[k]).map((k) => [k, feel[k]]));
    localStorage.setItem(FEEL_KEY, JSON.stringify({ v: FEEL_VERSION, ...moved }));
  } catch {
    /* ignore */
  }
}
