import type { Move } from './moves';

/** Input direction for a move slot. Side means left or right held. */
export type Dir = 'n' | 'up' | 'down' | 'side';
/** A local move id per direction; null falls back to neutral. */
export type DirSlots = Record<Dir, string | null>;

export interface SlotSet {
  base: DirSlots;
  arte: DirSlots;
  arcane: string | null;
}

export interface Slots {
  ground: SlotSet;
  air: SlotSet;
}

/** Battle stats. 100 is the baseline for every one but the pools. */
export interface Stats {
  hp: number;
  tp: number;
  /** Physical attack and defence. */
  atk: number;
  def: number;
  /** Spell and elemental attack and defence; M.ATK also scales heals. */
  matk: number;
  mdef: number;
  /** Mobility and evasion: walk speed, backstep (from M2 on). */
  agl: number;
  /** Chance rolls: crits, later drops and steals. */
  luck: number;
}

/** Feel values, tuned like frame data rather than levelled like stats. */
export interface Motion {
  walk: number;
  jumpVy: number;
  /** Horizontal speed of a forward or back jump (used from M2). */
  jumpVx: number;
  /** Scales knockback received (used from M3). */
  weight: number;
}

export type Weapon = 'sword' | 'club';

export interface Look {
  /** Body gradient. */
  light: string;
  dark: string;
  weapon: Weapon;
  /** Weapon length and colour. */
  reach: number;
  blade: string;
  /** Hit spark colour for base attacks; tiers above use the arte colours. */
  spark?: string;
}

export type Role = 'sword' | 'brawler' | 'caster' | 'bow' | 'enemy';

export interface CharacterDef {
  /** Stable id; moves are namespaced with it ('sword.base1'). */
  id: string;
  /** Default display name; the party config can override it. */
  name: string;
  role: Role;
  stats: Stats;
  motion: Motion;
  /** TP gained per base attack hit in battle (used from M4). */
  tpOnHit: number;
  /** Standing hurtbox size. */
  body: { w: number; h: number };
  look: Look;
  /** Moves with local ids. */
  moves: Move[];
  slots: Slots;
}

export interface EnemyDef extends CharacterDef {
  /** Training dummy: takes hits but never loses HP. */
  dummy?: true;
}

/** Slots with nothing in them, to fill in per direction. */
export const noSlots = (): DirSlots => ({ n: null, up: null, down: null, side: null });
