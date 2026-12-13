import { BATTLE_RULES, enemy, MAX_ENEMIES, type EnemySetup, type TrainingSetup } from './training';

/**
 * Random battles (the Random battle and Iterate presets): a party and an
 * enemy group rolled to a budget. Each enemy type with a `cost` in its data
 * can be rolled; the budget is the party size times a share per member, set
 * by the difficulty, give or take a spread. Saved as `lml-random`.
 */

export type Difficulty = 'low' | 'normal' | 'high';

export interface RandomOptions {
  /** none: a random party. lead: your character stays in the first slot, the rest are rolled. party: the party stays as it is. */
  lock: 'none' | 'lead' | 'party';
  /** Keep the enemy group as it is (only the party is rolled). */
  lockEnemies: boolean;
  /** Party size range, 1 to 4 (when the party isn't locked). */
  size: [number, number];
  difficulty: Difficulty;
  /** Some battles start with enemies on both sides of the party. */
  surround: boolean;
}

export const DEFAULT_RANDOM: RandomOptions = { lock: 'none', lockEnemies: false, size: [1, 4], difficulty: 'normal', surround: false };

/**
 * Budget per party member by difficulty, and how far one battle's budget can
 * stray from it (a share either way). Heavy types (cost of `heavy` or more)
 * are capped at `heavyShare` of the party size (at least one). Set from
 * simulated all-auto battles: see ROADMAP M9.
 */
export const BUDGET = {
  // All-auto win rates over 80 simulated rolls each, default settings: 95%, 79%, 38%
  // (after M11's lighter Thornback and enemy HP ×1.5 / damage ×1.4).
  per: { low: 1.5, normal: 2, high: 2.8 } as Record<Difficulty, number>,
  spread: 0.15,
  heavy: 1.5,
  heavyShare: 0.5,
};

export const LOCK_LABEL: Record<RandomOptions['lock'], string> = { none: 'Random', lead: 'Keep your character', party: 'Keep the party' };
export const DIFFICULTY_LABEL: Record<Difficulty, string> = { low: 'Low', normal: 'Normal', high: 'High' };

/** What was rolled: the setup, its budget and what the enemies cost. */
export interface Rolled {
  setup: TrainingSetup;
  budget: number;
  cost: number;
  surrounded: boolean;
}

/** One random battle. `current` is the setup now, for whatever is locked. */
export function randomBattle(
  current: TrainingSetup,
  roster: string[],
  types: { id: string; cost: number }[],
  o: RandomOptions,
  rnd: () => number = Math.random,
): Rolled {
  const int = (lo: number, hi: number) => lo + Math.floor(rnd() * (hi - lo + 1));
  const shuffle = <T>(a: T[]) => {
    for (let i = a.length - 1; i > 0; i--) {
      const j = Math.floor(rnd() * (i + 1));
      [a[i], a[j]] = [a[j], a[i]];
    }
    return a;
  };
  const lo = Math.max(1, Math.min(o.size[0], o.size[1], roster.length));
  const hi = Math.max(lo, Math.min(Math.max(o.size[0], o.size[1]), roster.length));
  let party: string[];
  if (o.lock === 'party') party = [...current.party];
  else if (o.lock === 'lead') {
    const lead = current.party[0];
    party = [lead, ...shuffle(roster.filter((c) => c !== lead))].slice(0, int(lo, hi));
  } else party = shuffle([...roster]).slice(0, int(lo, hi));

  const costOf = (id: string) => types.find((x) => x.id === id)?.cost ?? 1;
  const budget = party.length * BUDGET.per[o.difficulty] * (1 + BUDGET.spread * (2 * rnd() - 1));
  let enemies: EnemySetup[];
  let surrounded = false;
  if (o.lockEnemies && current.enemies.length) enemies = current.enemies.map((e) => ({ ...e }));
  else {
    enemies = [];
    let left = budget;
    const heavyCap = Math.max(1, Math.floor(party.length * BUDGET.heavyShare));
    const cheapest = Math.min(...types.map((x) => x.cost));
    while (enemies.length < MAX_ENEMIES) {
      const heavies = enemies.filter((e) => costOf(e.id) >= BUDGET.heavy).length;
      // Affordable (rounding a little in the battle's favour), heavy types only under the cap.
      const fits = types.filter((x) => x.cost <= left + 0.2 && (x.cost < BUDGET.heavy || heavies < heavyCap));
      if (!fits.length) break;
      const pick = fits[int(0, fits.length - 1)];
      enemies.push(enemy(pick.id));
      left -= pick.cost;
    }
    if (!enemies.length) enemies.push(enemy(types.find((x) => x.cost === cheapest)!.id));
    // Surrounded: about a third of them (at least one) start on the other side.
    if (o.surround && enemies.length >= 2 && rnd() < 0.5) {
      surrounded = true;
      const n = Math.max(1, Math.round(enemies.length / 3));
      for (const i of shuffle(enemies.map((_, k) => k)).slice(0, n)) enemies[i].behind = true;
    }
  }
  const cost = enemies.reduce((a, e) => a + costOf(e.id), 0);
  return {
    setup: { party, enemies, stage: 'wide', rules: { ...BATTLE_RULES } },
    budget: Math.round(budget * 100) / 100,
    cost: Math.round(cost * 100) / 100,
    surrounded: surrounded || enemies.some((e) => e.behind),
  };
}

/** Random battle mode: whether it's on (rerolls on offer), its options, and the last roll. */
export interface RandomState {
  on: boolean;
  opts: RandomOptions;
  last: { budget: number; cost: number; surrounded: boolean } | null;
}

const KEY = 'lml-random';

export function loadRandom(): RandomState {
  const out: RandomState = { on: false, opts: structuredClone(DEFAULT_RANDOM), last: null };
  try {
    const v = JSON.parse(localStorage.getItem(KEY) ?? 'null');
    if (!v || typeof v !== 'object') return out;
    out.on = v.on === true;
    const o = v.opts ?? {};
    if (o.lock in LOCK_LABEL) out.opts.lock = o.lock;
    if (typeof o.lockEnemies === 'boolean') out.opts.lockEnemies = o.lockEnemies;
    if (Array.isArray(o.size) && o.size.length === 2 && o.size.every((n: unknown) => Number.isInteger(n) && (n as number) >= 1 && (n as number) <= 4))
      out.opts.size = [Math.min(o.size[0], o.size[1]), Math.max(o.size[0], o.size[1])];
    if (o.difficulty in DIFFICULTY_LABEL) out.opts.difficulty = o.difficulty;
    if (typeof o.surround === 'boolean') out.opts.surround = o.surround;
    if (v.last && typeof v.last.budget === 'number') out.last = v.last;
  } catch {
    /* corrupt or unavailable: defaults */
  }
  return out;
}

export function saveRandom(s: RandomState): void {
  try {
    localStorage.setItem(KEY, JSON.stringify(s));
  } catch {
    /* storage full or unavailable */
  }
}
