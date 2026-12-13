import { feel } from '../engine/feel';
import type { CharacterDef, DirSlots, EnemyDef, Slots } from '../data/defs';
import type { Move, Stat } from '../data/moves';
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
  /** Hopping up to do an air arte that was used on the ground: the arte (namespaced), its facing, and frames until it starts. */
  hop: { move: string; face?: -1 | 1; t: number } | null;
  /** Recent damage taken, newest last (enemies use it to pick who to chase). */
  hurtBy: Hurt[];
  /** Timed stat changes from spells. */
  buffs: Buff[];
  /** Enemies: which entry of the setup's enemy list it is (respawns keep it); -1 for the party. */
  spot: number;
  /** Most HP: the character's, times the enemy HP setting for enemies (when it was made). */
  maxHp: number;
  /** Frame it last got out of hitstun or knockdown (combo memory, post-combo pause). */
  /** Frame a juggle on it started (its last hit on the ground), for the juggle time limit. */
  airSince: number;
  /** Running through enemies: bodies don't push it until it's clear of every one (see Battle.separate). */
  passing: boolean;
  freeAt: number;
  /** Uid of whoever hit it last, guarded or not (wall push moves them back). */
  hitBy: number;
}

/** A timed stat change: pct percent on one stat, frames left, and how long it was cast for (for the HUD). */
export interface Buff {
  stat: Stat;
  pct: number;
  t: number;
  max: number;
}

/** A stat with buffs applied. */
export const statOf = (f: Fighter, s: Stat): number =>
  f.char.stats[s] * (1 + f.buffs.reduce((sum, b) => (b.stat === s ? sum + b.pct : sum), 0) / 100);

/** Still in the fight: not defeated or on the way out. */
export const alive = (f: Fighter): boolean => !f.dying && f.st !== 'ko';

/** Copies a def's slot table with namespaced move ids. */
function namespaceSlots(def: CharacterDef): Slots {
  const ns = (id: string | null) => (id ? `${def.id}.${id}` : null);
  const dirs = (s: DirSlots): DirSlots => ({ n: ns(s.n), up: ns(s.up), down: ns(s.down), side: ns(s.side) });
  return { base: { ground: dirs(def.slots.base.ground), air: dirs(def.slots.base.air) }, arte: dirs(def.slots.arte) };
}

export function createFighter(uid: number, char: CharacterDef | EnemyDef, team: Team, name: string, x: number): Fighter {
  const maxHp = Math.round(char.stats.hp * (team === 'enemy' ? feel.enemyHp : 1));
  return {
    uid, char, team, name,
    x, y: GROUND_Y, vx: 0, vy: 0, face: team === 'party' ? 1 : -1, air: false, flash: 0, sq: 0,
    hp: maxHp, maxHp, tp: char.stats.tp,
    st: 'free', mv: null, mf: 0, conf: false, mid: 0, hitLog: new Map(), juggle: 0, t: 0, inv: 0,
    buffer: null, intent: idleIntent(), target: null,
    slots: namespaceSlots(char),
    stop: 0, clock: 0, iron: 0, dying: false, hurtBy: [], hop: null, buffs: [], spot: -1, freeAt: -1e9, hitBy: -1, passing: false, airSince: 0,
  };
}
