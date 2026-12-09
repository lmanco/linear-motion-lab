import type { Battle } from '../../battle/battle';
import type { Fighter } from '../../battle/fighter';
import type { Dir } from '../../data/defs';
import { nextOf, phaseOf, reachOf } from '../../data/moves';
import { PARTY_AI } from '../../engine/constants';
import type { Aim } from '../../engine/types';
import type { Controller } from '../intent';

/** The combo this AI means to land: base presses, then maybe an arte, then maybe the arcane. */
interface ComboPlan {
  base: number;
  arte: Aim | undefined;
  arc: boolean;
}

/**
 * A party member you aren't controlling, playing the aggressive strategy:
 * go after the leader's target, close in to base-attack range, chain base
 * attacks, cancel into an arte and sometimes the arcane, then catch its
 * breath. Guards rarely. Goes through the same buffer, cancel rules and TP
 * costs as the player.
 */
export class PartyAI implements Controller {
  private rest: number;
  private plan: ComboPlan | null = null;
  private basePressed = 0;
  /** Move instance this AI already pressed a follow-up for. */
  private pressedFor = -1;
  /** Move instance of the last attack it rested after. */
  private restedAfter = 0;
  private threat = '';
  private threatSeen = 0;
  private guarding = false;

  constructor(seed: number) {
    // Stagger the first attack so allies don't move in lockstep.
    this.rest = (seed * 7) % PARTY_AI.rest[1];
  }

  attach(): void {
    this.plan = null;
    this.threat = '';
    this.guarding = false;
  }

  think(b: Battle, f: Fighter): void {
    const it = f.intent;
    it.h = 0;
    it.v = 0;
    it.guard = false;
    const t = this.targetFor(b, f);
    if (!t) {
      it.face = 0;
      return;
    }
    f.target = t.uid;
    const toward = t.x >= f.x ? 1 : -1;
    it.face = toward;
    const dist = Math.abs(t.x - f.x);

    if (f.st === 'move') {
      this.followUp(b, f, toward);
      return;
    }
    if (f.st !== 'free' && f.st !== 'guard') return;

    // Guard, rarely, an attack seen coming after the reaction time.
    const key = this.threatKey(b, f);
    if (key !== this.threat) {
      this.threat = key;
      this.threatSeen = f.clock;
      this.guarding = false;
      if (key) this.guarding = b.rng.next() < PARTY_AI.guardChance;
    }
    if (key && this.guarding && f.clock - this.threatSeen >= PARTY_AI.reaction) {
      it.guard = true;
      return;
    }
    if (f.air) return;

    if (f.mid !== this.restedAfter) {
      this.restedAfter = f.mid;
      this.plan = null;
      const [lo, hi] = PARTY_AI.rest;
      this.rest = lo + Math.floor(b.rng.next() * (hi - lo + 1));
    }
    const reach = this.baseReach(b, f);
    if (dist > reach) {
      it.h = toward;
      return;
    }
    if (this.rest > 0) {
      this.rest--;
      return;
    }
    this.plan = this.makePlan(b, f, dist);
    this.basePressed = 1;
    b.queue(f, 'atk', null, toward);
  }

  /** During its own move: once the hit confirms and the cancel window opens, press the next step of the plan. */
  private followUp(b: Battle, f: Fighter, toward: -1 | 1): void {
    const m = f.mv;
    const p = this.plan;
    if (!m || !p || this.pressedFor === f.mid || !b.cancelOpen(f)) return;
    this.pressedFor = f.mid;
    const arcane = f.slots[f.air ? 'air' : 'ground'].arcane;
    const arcTp = arcane ? b.moves[arcane].tp : Infinity;
    if (m.tier === 0 && this.basePressed < p.base && nextOf(m, 'n')) {
      this.basePressed++;
      b.queue(f, 'atk', null, toward);
    } else if (m.tier === 0 && p.arte !== undefined && f.tp >= this.arteTp(b, f, p.arte)) {
      b.queue(f, 'arte', p.arte, toward);
    } else if (m.tier <= 1 && p.arc && f.tp >= arcTp) {
      b.queue(f, 'arc', null, toward);
    }
  }

  private makePlan(b: Battle, f: Fighter, dist: number): ComboPlan {
    const [lo, hi] = PARTY_AI.chain;
    const base = lo + Math.floor(b.rng.next() * (hi - lo + 1));
    // An arte that still reaches after the base hits push the target back a little.
    const slots = f.slots.ground.arte;
    const dirs = PARTY_AI.arteDirs.filter((d) => slots[d] && reachOf(b.moves[slots[d]!]) >= dist + 20);
    const d = b.rng.next() < PARTY_AI.arteChance && dirs.length ? dirs[Math.floor(b.rng.next() * dirs.length)] : undefined;
    return { base, arte: d === undefined ? undefined : d === 'n' ? null : d, arc: b.rng.next() < PARTY_AI.arcaneChance };
  }

  private arteTp(b: Battle, f: Fighter, aim: Aim): number {
    const slots = f.slots.ground.arte;
    const id = slots[(aim ?? 'n') as Dir] ?? slots.n;
    return id ? b.moves[id].tp : Infinity;
  }

  /** How close it closes in before attacking: inside its neutral base attack's reach. */
  private baseReach(b: Battle, f: Fighter): number {
    const id = f.slots.ground.base.n;
    return id ? reachOf(b.moves[id]) - PARTY_AI.reachMargin : 80;
  }

  /** Aggressive: the leader's target, else the nearest enemy. */
  private targetFor(b: Battle, f: Fighter): Fighter | undefined {
    const lead = b.controlled;
    return (lead !== f ? b.targetOf(lead) : undefined) ?? b.nearestOpponent(f);
  }

  /** An attack coming at f right now (startup or active, facing it, in reach), as a key; '' if none. */
  private threatKey(b: Battle, f: Fighter): string {
    for (const o of b.opponents(f)) {
      const m = o.mv;
      if (o.st !== 'move' || !m || phaseOf(m, o.mf) === 'r') continue;
      if (o.face !== (f.x >= o.x ? 1 : -1)) continue;
      if (Math.abs(f.x - o.x) > reachOf(m) + 30) continue;
      return `${o.uid}:${o.mid}`;
    }
    return '';
  }
}
