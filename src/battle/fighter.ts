import type { CharacterDef, EnemyDef, Slots } from '../data/defs';
import type { Move } from '../data/moves';
import { GROUND_Y } from '../engine/constants';
import type { Action, Body, Team } from '../engine/types';
import { idleIntent, type Intent } from '../control/intent';

/**
 * free: neutral (walking, airborne). guard: holding guard. blk: blockstun.
 * move: performing a move. back: backstep. hit: hitstun (or juggled). down: knocked down.
 * ko: defeated, fading out (enemies are removed when it ends).
 */
export type FighterState = 'free' | 'guard' | 'blk' | 'move' | 'back' | 'hit' | 'down' | 'ko';

/** Damage a fighter took from someone, for enemy aggro. */
export interface Hurt {
  uid: number;
  dmg: number;
  /** Battle frame it happened on. */
  f: number;
}

/** One runtime model for party members, enemies and the training dummy. */
export interface Fighter extends Body {
  uid: number;
  char: CharacterDef | EnemyDef;
  team: Team;
  /** Display name (from the party config for party members). */
  name: string;
  hp: number;
  tp: number;
  st: FighterState;
  mv: Move | null;
  /** Current frame of the move, starting at 1. */
  mf: number;
  /** The current move has hit, so its cancel window is open. */
  conf: boolean;
  /** Increments per move started, so a late projectile can't confirm a newer move. */
  mid: number;
  /** Per target uid: frame of the current move's last hit on it. Cleared per move. */
  hitLog: Map<number, number>;
  /** Hits taken in the current juggle; heavier gravity as it grows. */
  juggle: number;
  /** Generic state timer. */
  t: number;
  /** Invulnerable frames left. */
  inv: number;
  buffer: Action | null;
  intent: Intent;
  /** uid of the opponent this fighter faces and aims at. */
  target: number | null;
  /** Namespaced move ids per input slot. */
  slots: Slots;
  /** Hitstop frames left for this fighter: it's frozen while above 0. */
  stop: number;
  /** Frames this fighter has been simulated (not counting its hitstop); stamps its input buffer. */
  clock: number;
  /** Ironstance left in the current move: hits that deal less don't stagger. */
  iron: number;
  /** HP ran out: on its way to KO, no longer hit or targeted. */
  dying: boolean;
  /** Recent damage taken, newest last (enemies use it to pick who to chase). */
  hurtBy: Hurt[];
}

/** Still in the fight: not defeated or on the way out. */
export const alive = (f: Fighter): boolean => !f.dying && f.st !== 'ko';

/** Copies a def's slot table with namespaced move ids. */
function namespaceSlots(def: CharacterDef): Slots {
  const ns = (id: string | null) => (id ? `${def.id}.${id}` : null);
  const set = (s: Slots['ground']) => ({
    base: { n: ns(s.base.n), up: ns(s.base.up), down: ns(s.base.down), side: ns(s.base.side) },
    arte: { n: ns(s.arte.n), up: ns(s.arte.up), down: ns(s.arte.down), side: ns(s.arte.side) },
    arcane: ns(s.arcane),
  });
  return { ground: set(def.slots.ground), air: set(def.slots.air) };
}

export function createFighter(uid: number, char: CharacterDef | EnemyDef, team: Team, name: string, x: number): Fighter {
  return {
    uid, char, team, name,
    x, y: GROUND_Y, vx: 0, vy: 0, face: team === 'party' ? 1 : -1, air: false, flash: 0, sq: 0,
    hp: char.stats.hp, tp: char.stats.tp,
    st: 'free', mv: null, mf: 0, conf: false, mid: 0, hitLog: new Map(), juggle: 0, t: 0, inv: 0,
    buffer: null, intent: idleIntent(), target: null,
    slots: namespaceSlots(char),
    stop: 0, clock: 0, iron: 0, dying: false, hurtBy: [],
  };
}
