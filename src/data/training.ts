import type { ControlMode, DummyMode, EnemyMode, Rules } from '../engine/types';
import type { EncounterDef } from './encounters';

/**
 * The training room's setup: who fights, against what, where, and by which
 * rules. Relaxed, it's the training room; with every rule real and an
 * encounter's enemies, it's a battle. Saved in localStorage.
 */
export interface TrainingSetup {
  /** Party character ids, in formation order (the first slot is yours). */
  party: string[];
  /** Enemy ids, in the order they stand. */
  enemies: string[];
  /** Room: one screen wide. Wide: an encounter-sized stage that scrolls. */
  stage: 'room' | 'wide';
  rules: Rules;
  enemyMode: EnemyMode;
  dummyMode: DummyMode;
}

export const ROOM_RULES: Rules = { regen: true, partyKo: false, enemyDamage: true, respawn: true, outcome: false };
export const BATTLE_RULES: Rules = { regen: false, partyKo: true, enemyDamage: true, respawn: false, outcome: true };

/** The training room: you alone against the dummy, nobody gets KO'd for good. */
export function roomPreset(lead: string): TrainingSetup {
  return { party: [lead], enemies: ['dummy'], stage: 'room', rules: { ...ROOM_RULES }, enemyMode: 'ai', dummyMode: 'stand' };
}

/** A battle: the whole party against an encounter's enemies, every rule real. */
export function battlePreset(party: string[], e: EncounterDef): TrainingSetup {
  return {
    party: [...party],
    enemies: e.enemies.map((x) => x.char),
    stage: 'wide',
    rules: { ...BATTLE_RULES },
    enemyMode: 'ai',
    dummyMode: 'stand',
  };
}

/**
 * Starting spots. The room puts the first enemy 270 px from you; the wide
 * stage 600 px, the way an encounter does. Party members stand behind each
 * other, enemies one after another.
 */
export function layout(t: TrainingSetup, partySpacing: number): { party: number[]; enemies: number[] } {
  const px = t.stage === 'room' ? 330 : 300;
  const ex = px + (t.stage === 'room' ? 270 : 600);
  return {
    party: t.party.map((_, i) => px - i * partySpacing),
    enemies: t.enemies.map((_, i) => ex + i * ENEMY_SPACING),
  };
}

export const ENEMY_SPACING = 140;

const ENEMY_MODES: EnemyMode[] = ['ai', 'stand', 'guard', 'attack'];
const DUMMY_MODES: DummyMode[] = ['stand', 'guard', 'swing'];

/** A saved setup over the room defaults, keeping only characters and enemies that exist. */
export function mergeSetup(saved: unknown, roster: string[], enemyIds: string[]): TrainingSetup {
  const out = roomPreset(roster[0]);
  if (!saved || typeof saved !== 'object') return out;
  const s = saved as Partial<TrainingSetup>;
  if (Array.isArray(s.party)) {
    const party = s.party.filter((c, i, a) => roster.includes(c) && a.indexOf(c) === i);
    if (party.length) out.party = party;
  }
  if (Array.isArray(s.enemies)) out.enemies = s.enemies.filter((e) => enemyIds.includes(e));
  if (s.stage === 'room' || s.stage === 'wide') out.stage = s.stage;
  if (s.rules && typeof s.rules === 'object')
    for (const k of Object.keys(out.rules) as (keyof Rules)[])
      if (typeof s.rules[k] === 'boolean') out.rules[k] = s.rules[k];
  if (ENEMY_MODES.includes(s.enemyMode as EnemyMode)) out.enemyMode = s.enemyMode!;
  if (DUMMY_MODES.includes(s.dummyMode as DummyMode)) out.dummyMode = s.dummyMode!;
  return out;
}

/** Most of one enemy type at once. */
export const MAX_EACH = 4;

/** Puts a party member in (at the back of the formation) or takes one out; there's always at least one. */
export function setInParty(t: TrainingSetup, id: string, on: boolean): void {
  if (on && !t.party.includes(id)) t.party.push(id);
  else if (!on && t.party.length > 1) t.party = t.party.filter((c) => c !== id);
}

/** Sets how many of one enemy type fight: extras join at the back, fewer drops the last of that kind. */
export function setEnemyCount(t: TrainingSetup, id: string, n: number): void {
  const want = Math.max(0, Math.min(MAX_EACH, n));
  let have = t.enemies.filter((x) => x === id).length;
  while (have < want) {
    t.enemies.push(id);
    have++;
  }
  while (have > want) {
    t.enemies.splice(t.enemies.lastIndexOf(id), 1);
    have--;
  }
}

export const ENEMY_MODE_LABEL: Record<EnemyMode, string> = { ai: 'Their own AI', stand: 'Stand still', guard: 'Always guard', attack: 'Attack only' };
export const DUMMY_MODE_LABEL: Record<DummyMode, string> = { stand: 'Stands', guard: 'Guards', swing: 'Swings back' };
export const STAGE_LABEL: Record<TrainingSetup['stage'], string> = { room: 'Room (one screen)', wide: 'Wide (scrolls)' };
export const RULE_LABEL: Record<keyof Rules, string> = {
  regen: 'Party HP and TP regen',
  partyKo: "Party members can be KO'd",
  enemyDamage: 'Enemies take damage',
  respawn: "KO'd enemies come back",
  outcome: 'Win or lose (walk-in, victory or defeat, results)',
};
export { ENEMY_MODES, DUMMY_MODES };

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
