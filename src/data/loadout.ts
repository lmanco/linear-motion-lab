import type { Strategy } from '../engine/types';
import type { CharacterDef, Dir, DirSlots } from './defs';
import type { Move } from './moves';

/** Which arte each direction fires for one character (local move ids), on the ground and in the air alike. */
export type ArteSet = DirSlots;

/** A shortcut fires one character's arte: yours, or an order to an ally. */
export interface Shortcut {
  char: string;
  /** Local move id. */
  move: string;
}

/** Shortcut directions, in the order shortcuts are stored: right stick up, right, down, left (keys 1–4). */
export const SHORTCUT_DIRS = ['up', 'right', 'down', 'left'] as const;
export type ShortcutDir = (typeof SHORTCUT_DIRS)[number];

/**
 * Arte setup per character (keyed by character id, local move ids). Slots and
 * shortcuts apply while you control that character; when party AI plays them
 * it may use any of their artes except those switched off.
 */
export interface Loadout {
  /** What arte + each direction fires. */
  artes: Record<string, ArteSet>;
  /** Right stick up, right, down, left: any party member's arte. */
  shortcuts: Record<string, (Shortcut | null)[]>;
  /** Artes party AI won't use for this character. */
  off: Record<string, string[]>;
  /** How party AI plays this character (when it does). */
  strategy: Record<string, Strategy>;
}

export const STRATEGY_LIST: readonly Strategy[] = ['aggressive', 'defensive', 'support'];
export const STRATEGY_LABEL: Record<Strategy, string> = { aggressive: 'Aggressive', defensive: 'Defensive', support: 'Support' };

export const DIRS: readonly Dir[] = ['n', 'up', 'down', 'side'];

/** A character's artes (base artes and arcanes), in data order. */
export const artesOf = (def: CharacterDef): Move[] => def.moves.filter((m) => m.tier >= 1);

/** The arte slots a character's data file sets up. */
export const defaultArteSet = (def: CharacterDef): ArteSet => ({ ...def.slots.arte });

/** Defaults: each character's own arte slots, shortcut up on their own arcane, every arte on for party AI. */
export function defaultLoadout(party: CharacterDef[]): Loadout {
  const out: Loadout = { artes: {}, shortcuts: {}, off: {}, strategy: {} };
  for (const d of party) {
    out.artes[d.id] = defaultArteSet(d);
    const arcane = artesOf(d).find((m) => m.tier === 2);
    out.shortcuts[d.id] = [arcane ? { char: d.id, move: arcane.id } : null, null, null, null];
    out.off[d.id] = [];
    out.strategy[d.id] = 'aggressive';
  }
  return out;
}

/**
 * Merges a saved loadout over the defaults, dropping anything that no longer
 * names a real character or one of its artes.
 */
export function mergeLoadout(saved: unknown, party: CharacterDef[]): Loadout {
  const out = defaultLoadout(party);
  if (!saved || typeof saved !== 'object') return out;
  const s = saved as { artes?: Record<string, Record<string, unknown>>; shortcuts?: Record<string, unknown>; off?: Record<string, unknown>; strategy?: Record<string, unknown> };
  const byId = new Map(party.map((d) => [d.id, d]));
  const isArte = (def: CharacterDef, id: unknown): id is string => typeof id === 'string' && artesOf(def).some((m) => m.id === id);
  for (const def of party) {
    const a = s.artes?.[def.id];
    if (a && typeof a === 'object')
      for (const d of DIRS) {
        const v = a[d];
        if (v === null || isArte(def, v)) out.artes[def.id][d] = v;
      }
    // Older saves kept one shared shortcut list (an array): those are dropped.
    const sc = s.shortcuts && !Array.isArray(s.shortcuts) ? s.shortcuts[def.id] : undefined;
    if (Array.isArray(sc))
      SHORTCUT_DIRS.forEach((_, i) => {
        const v = sc[i] as Partial<Shortcut> | null | undefined;
        if (v === null) out.shortcuts[def.id][i] = null;
        else if (v && typeof v.char === 'string' && byId.has(v.char) && isArte(byId.get(v.char)!, v.move))
          out.shortcuts[def.id][i] = { char: v.char, move: v.move as string };
      });
    const off = s.off?.[def.id];
    if (Array.isArray(off)) out.off[def.id] = off.filter((id) => isArte(def, id));
    const st = s.strategy?.[def.id];
    if (STRATEGY_LIST.includes(st as Strategy)) out.strategy[def.id] = st as Strategy;
  }
  return out;
}
