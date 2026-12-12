import type { ControlMode, EnemyMode, Rules } from '../engine/types';
import type { CharacterDef, Dir } from './defs';
import type { EncounterDef } from './encounters';

/**
 * The training room's setup: who fights, against what, where, and by which
 * rules. Relaxed, it's the training room; with every rule real and an
 * encounter's enemies, it's a battle. Saved in localStorage.
 */
export interface TrainingSetup {
  /** Party character ids, in formation order (the first slot is yours). */
  party: string[];
  /** The enemies, in the order they stand (at most MAX_ENEMIES), each with its own behaviour. */
  enemies: EnemySetup[];
  /** Room: one screen wide. Wide: an encounter-sized stage that scrolls. */
  stage: 'room' | 'wide';
  rules: Rules;
}

/** An attack or arte slot by direction: what a "repeat" enemy keeps doing. */
export type MoveSlot = `${'atk' | 'arte'}.${Dir}`;

/** One enemy in the setup: its type and what it does. */
export interface EnemySetup {
  /** Enemy type id (data/enemies). */
  id: string;
  mode: EnemyMode;
  /** Repeat: the move it keeps using. */
  move: MoveSlot;
  /** Repeat: frames it waits (while free) between uses. */
  every: number;
  /** Repeat: walk into the move's reach first (otherwise it stays put and uses it from there). */
  walk: boolean;
}

/** Most enemies in one setup. */
export const MAX_ENEMIES = 8;
/** Repeat interval: range and step in frames. */
export const REPEAT_EVERY = { min: 20, max: 240, step: 10, def: 60 };

export const enemy = (id: string, mode: EnemyMode = 'ai'): EnemySetup => ({ id, mode, move: 'atk.n', every: REPEAT_EVERY.def, walk: false });

/** Iterate: party size, and how many more enemies than party members (so the odds stay similar whatever the party). */
export const ITERATE = { party: [1, 4], extraEnemies: [0, 2] } as const;

/**
 * A random battle for the Iterate preset: a random party (1-4, in random
 * order, so who's in your slot changes too) against as many random enemies
 * plus 0-2 more, on their own AI, with the battle's rules on the wide stage.
 * Not the dummy.
 */
export function iteratePreset(roster: string[], enemyIds: string[], rnd: () => number = Math.random): TrainingSetup {
  const int = (lo: number, hi: number) => lo + Math.floor(rnd() * (hi - lo + 1));
  const pool = [...roster];
  for (let i = pool.length - 1; i > 0; i--) {
    const j = Math.floor(rnd() * (i + 1));
    [pool[i], pool[j]] = [pool[j], pool[i]];
  }
  const party = pool.slice(0, Math.min(pool.length, int(ITERATE.party[0], ITERATE.party[1])));
  const types = enemyIds.filter((id) => id !== 'dummy');
  const count = Math.min(MAX_ENEMIES, party.length + int(ITERATE.extraEnemies[0], ITERATE.extraEnemies[1]));
  const enemies = Array.from({ length: count }, () => enemy(types[int(0, types.length - 1)]));
  return { party, enemies, stage: 'wide', rules: { ...BATTLE_RULES } };
}

export const ROOM_RULES: Rules = { regen: true, partyKo: false, enemyDamage: false, respawn: true, outcome: false };
export const BATTLE_RULES: Rules = { regen: false, partyKo: true, enemyDamage: true, respawn: false, outcome: true };

/** The training room: you alone against the dummy, nobody loses for good (enemies don't lose HP). */
export function roomPreset(lead: string): TrainingSetup {
  return { party: [lead], enemies: [enemy('dummy', 'stand')], stage: 'room', rules: { ...ROOM_RULES } };
}

/** A battle: the whole party against an encounter's enemies, every rule real. */
export function battlePreset(party: string[], e: EncounterDef): TrainingSetup {
  return {
    party: [...party],
    enemies: e.enemies.slice(0, MAX_ENEMIES).map((x) => enemy(x.char)),
    stage: 'wide',
    rules: { ...BATTLE_RULES },
  };
}

/**
 * Starting spots. The room puts the first enemy 270 px from you; the wide
 * stage 600 px, the way an encounter does. Party members stand behind each
 * other, enemies one after another.
 */
export function layout(t: TrainingSetup, partySpacing: number, stageR: number): { party: number[]; enemies: number[] } {
  const px = t.stage === 'room' ? 330 : 300;
  const ex = px + (t.stage === 'room' ? 270 : 600);
  // Closer together when they wouldn't fit before the stage's edge.
  const n = t.enemies.length;
  const gap = n > 1 ? Math.min(ENEMY_SPACING, (stageR - 50 - ex) / (n - 1)) : 0;
  return {
    party: t.party.map((_, i) => px - i * partySpacing),
    enemies: t.enemies.map((_, i) => ex + i * gap),
  };
}

export const ENEMY_SPACING = 140;

const ENEMY_MODES: EnemyMode[] = ['ai', 'stand', 'guard', 'attack', 'repeat'];

/** A saved setup over the room defaults, keeping only characters and enemies that exist. */
export function mergeSetup(saved: unknown, roster: string[], enemyIds: string[]): TrainingSetup {
  const out = roomPreset(roster[0]);
  if (!saved || typeof saved !== 'object') return out;
  const s = saved as Partial<TrainingSetup>;
  if (Array.isArray(s.party)) {
    const party = s.party.filter((c, i, a) => roster.includes(c) && a.indexOf(c) === i);
    if (party.length) out.party = party;
  }
  // Older saves listed enemy ids, with one behaviour for all of them.
  const oldMode = ENEMY_MODES.includes((s as { enemyMode?: EnemyMode }).enemyMode as EnemyMode) ? (s as { enemyMode: EnemyMode }).enemyMode : 'ai';
  if (Array.isArray(s.enemies))
    out.enemies = (s.enemies as unknown[])
      .map((e): EnemySetup | null => {
        if (typeof e === 'string') return enemyIds.includes(e) ? enemy(e, oldMode) : null;
        if (!e || typeof e !== 'object') return null;
        const o = e as Partial<EnemySetup>;
        if (!enemyIds.includes(o.id as string)) return null;
        const x = enemy(o.id as string, ENEMY_MODES.includes(o.mode as EnemyMode) ? (o.mode as EnemyMode) : 'ai');
        if (typeof o.move === 'string' && /^(atk|arte)\.(n|up|down|side)$/.test(o.move)) x.move = o.move as MoveSlot;
        if (typeof o.every === 'number' && Number.isFinite(o.every))
          x.every = Math.min(REPEAT_EVERY.max, Math.max(REPEAT_EVERY.min, Math.round(o.every)));
        if (typeof o.walk === 'boolean') x.walk = o.walk;
        return x;
      })
      .filter((e): e is EnemySetup => !!e)
      .slice(0, MAX_ENEMIES);
  if (s.stage === 'room' || s.stage === 'wide') out.stage = s.stage;
  if (s.rules && typeof s.rules === 'object')
    for (const k of Object.keys(out.rules) as (keyof Rules)[])
      if (typeof s.rules[k] === 'boolean') out.rules[k] = s.rules[k];
  return out;
}


/** Puts a party member in (at the back of the formation) or takes one out; there's always at least one. */
export function setInParty(t: TrainingSetup, id: string, on: boolean): void {
  if (on && !t.party.includes(id)) t.party.push(id);
  else if (!on && t.party.length > 1) t.party = t.party.filter((c) => c !== id);
}

export const ENEMY_MODE_LABEL: Record<EnemyMode, string> = {
  ai: 'Their own AI',
  stand: 'Stand still',
  guard: 'Always guard',
  attack: 'Attack only',
  repeat: 'Repeat a move',
};

const DIR_MARK: Record<Dir, string> = { n: '', up: '↑ ', down: '↓ ', side: '→ ' };

/** The moves an enemy type can repeat: its ground attack and arte slots that hold something, labelled with direction and name. */
export function repeatMoves(def: CharacterDef): { slot: MoveSlot; label: string }[] {
  const out: { slot: MoveSlot; label: string }[] = [];
  const byId = (id: string) => def.moves.find((m) => m.id === id)?.name ?? id;
  for (const [act, slots] of [['atk', def.slots.base.ground], ['arte', def.slots.arte]] as const)
    for (const d of ['n', 'up', 'down', 'side'] as const) {
      const id = slots[d];
      if (id) out.push({ slot: `${act}.${d}`, label: `${DIR_MARK[d]}${act === 'arte' ? 'Arte: ' : ''}${byId(id)}` });
    }
  return out;
}

/** What one enemy's setting reads as in a list: its behaviour, and for repeat which move how often. */
export function enemySummary(def: CharacterDef, e: EnemySetup): string {
  if (e.mode !== 'repeat') return ENEMY_MODE_LABEL[e.mode];
  const m = repeatMoves(def).find((x) => x.slot === e.move)?.label ?? '—';
  return `${m} every ${e.every}${e.walk ? ', walks in' : ''}`;
}
export const STAGE_LABEL: Record<TrainingSetup['stage'], string> = { room: 'Room (one screen)', wide: 'Wide (scrolls)' };
export const RULE_LABEL: Record<keyof Rules, string> = {
  regen: 'Party HP and TP regen',
  partyKo: "Party members can be KO'd",
  enemyDamage: 'Enemies take damage',
  respawn: "KO'd enemies come back",
  outcome: 'Win or lose (walk-in, victory or defeat, results)',
};
export { ENEMY_MODES };

/** A setup you saved under a name, with the party slots' control modes (they decide who stands idle). */
export interface SavedPreset {
  name: string;
  setup: TrainingSetup;
  control: (ControlMode | null)[];
}

/** What the Training card and the menu can do with saved presets (main keeps and stores them). */
export interface SavedPresets {
  names(): string[];
  load(i: number): void;
  /** Saves the current setup as a new preset (named "Preset n" if no name is given). */
  save(name?: string): void;
  /** Saves the current setup over preset i, keeping its name. */
  overwrite(i: number): void;
  remove(i: number): void;
}

const MODES: ControlMode[] = ['manual', 'semi', 'auto'];

/** Saved presets, keeping only the ones that still make sense with this roster. */
export function mergePresets(saved: unknown, roster: string[], enemyIds: string[]): SavedPreset[] {
  if (!Array.isArray(saved)) return [];
  return saved
    .filter((p): p is SavedPreset => !!p && typeof p === 'object' && typeof p.name === 'string')
    .map((p) => ({
      name: p.name,
      setup: mergeSetup(p.setup, roster, enemyIds),
      control: Array.isArray(p.control) ? p.control.map((m) => (MODES.includes(m as ControlMode) ? (m as ControlMode) : null)) : [],
    }));
}
