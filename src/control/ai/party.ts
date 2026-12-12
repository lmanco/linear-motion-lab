import type { Battle } from '../../battle/battle';
import type { Fighter } from '../../battle/fighter';
import { artesOf } from '../../data/loadout';
import { nextOf, phaseOf, reachOf, usableIn, type Move } from '../../data/moves';
import { alive } from '../../battle/fighter';
import { PARTY_AI, SEMI_APPROACH_FRAMES, SEMI_REACH_MARGIN, PARTY_RUN_FROM } from '../../engine/constants';
import type { Controller } from '../intent';

/** The combo this AI means to land: base presses, then maybe an arte, then maybe an arcane (namespaced ids). */
interface ComboPlan {
  base: number;
  arte: string | undefined;
  arc: string | undefined;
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
  /** Rolled once per rest: below PARTY_AI.spellChance, this lull goes to a spell (heals don't wait for it). */
  private castRoll = 0;
  /** An arte the player ordered from a shortcut (namespaced id), and frames left to get it out. */
  private ordered: { move: string; t: number } | null = null;

  constructor(seed: number) {
    // Stagger the first attack so allies don't move in lockstep.
    this.rest = (seed * 7) % PARTY_AI.rest[1];
  }

  /** A shortcut ordered this arte: do it as soon as it can (closing in first if it's out of reach). */
  order(move: string): void {
    this.ordered = { move, t: SEMI_APPROACH_FRAMES };
  }

  attach(): void {
    this.backing = false;
    this.ordered = null;
    this.plan = null;
    this.threat = '';
    this.guarding = false;
  }

  /** Ranged: backing off from a close enemy (see think). */
  private backing = false;

  think(b: Battle, f: Fighter): void {
    const it = f.intent;
    it.h = 0;
    it.v = 0;
    it.guard = false;
    it.run = false;
    const t = this.targetFor(b, f);
    if (!t) {
      it.face = 0;
      return;
    }
    f.target = t.uid;
    const toward = t.x >= f.x ? 1 : -1;
    it.face = toward;
    const dist = Math.abs(t.x - f.x);

    if (this.ordered && this.carryOut(b, f, this.ordered, toward, dist)) return;
    if (f.st === 'move') {
      this.followUp(b, f, toward, dist);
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
      this.castRoll = b.rng.next();
    }
    // Ranged, between combos: back off from an enemy that got too close (while
    // there's room), on until it's half the hold band clear (so an enemy
    // walking in doesn't make it turn every few frames), then hold there
    // facing it rather than walking back in.
    const keep = f.char.keep;
    if (keep && this.rest > 0 && dist < keep + PARTY_AI.keepHold) {
      const back = f.x - toward * PARTY_AI.keepRoom;
      const room = back > b.stage.l && back < b.stage.r;
      this.backing = room && (dist < keep || (this.backing && dist < keep + PARTY_AI.keepHold / 2));
      if (this.backing) it.h = -toward;
      this.rest--;
      return;
    }
    this.backing = false;
    const reach = this.baseReach(b, f);
    // A caster heals whoever needs it, and casts from range, but not with an attack coming or an enemy close.
    if (this.rest <= 0 && !key) {
      const spell = this.spellFor(b, f, dist);
      if (spell) {
        this.plan = null;
        b.queue(f, 'arte', null, toward, spell);
        return;
      }
    }
    if (dist > reach) {
      // Runs in from afar, walks the last bit.
      it.h = toward;
      it.run = dist > PARTY_RUN_FROM;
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

  /**
   * Works on an ordered arte: fire it from neutral once in reach (walking in
   * first), or cancel into it from a move when the cancel rules allow.
   * Returns true while the order is in charge of this frame.
   */
  private carryOut(b: Battle, f: Fighter, o: { move: string; t: number }, toward: -1 | 1, dist: number): boolean {
    if (--o.t <= 0) {
      this.ordered = null;
      return false;
    }
    const m = b.moves[o.move];
    // An air-only arte ordered on the ground (or the other way round) can't come out: drop it.
    if ((f.st === 'free' || f.st === 'guard') && !usableIn(m, f.air)) {
      this.ordered = null;
      return false;
    }
    if (f.st === 'move') {
      if (f.mv && b.cancelOpen(f) && m.tier > f.mv.tier) {
        b.queue(f, 'arte', null, toward, o.move);
        this.ordered = null;
      }
      return true;
    }
    if (f.st !== 'free' && f.st !== 'guard') return true;
    if (!f.air && dist > Math.max(PARTY_AI.reachMargin, reachOf(m) - SEMI_REACH_MARGIN)) {
      f.intent.h = toward;
      f.intent.run = dist > PARTY_RUN_FROM;
      return true;
    }
    b.queue(f, 'arte', null, toward, o.move);
    this.ordered = null;
    return true;
  }

  /** During its own move: once the hit confirms and the cancel window opens, press the next step of the plan. */
  private followUp(b: Battle, f: Fighter, toward: -1 | 1, dist: number): void {
    const m = f.mv;
    const p = this.plan;
    if (!m || !p || this.pressedFor === f.mid || !b.cancelOpen(f)) return;
    this.pressedFor = f.mid;
    const next = nextOf(m, 'n');
    // Chain on only while the next step reaches (an archer's kick from range would whiff).
    if (m.tier === 0 && this.basePressed < p.base && next && reachOf(b.moves[next]) >= dist) {
      this.basePressed++;
      b.queue(f, 'atk', null, toward);
    } else if (m.tier === 0 && p.arte && f.tp >= b.moves[p.arte].tp) {
      b.queue(f, 'arte', null, toward, p.arte);
    } else if (m.tier <= 1 && p.arc && f.tp >= b.moves[p.arc].tp) {
      b.queue(f, 'arte', null, toward, p.arc);
    }
  }

  private makePlan(b: Battle, f: Fighter, dist: number): ComboPlan {
    const [lo, hi] = PARTY_AI.chain;
    const base = lo + Math.floor(b.rng.next() * (hi - lo + 1));
    // Party AI isn't bound to your arte slots: any of the character's ground
    // artes that aren't switched off, and that still reach after the base hits
    // push the target back a little.
    const off = b.loadout.off[f.char.id] ?? [];
    // Spells are cast from neutral at range (spellFor), not cancelled into up close.
    const usable = artesOf(f.char).filter((a) => !off.includes(a.id) && usableIn(a, false) && !a.cast);
    const ids = (tier: number) => usable.filter((a) => a.tier === tier && reachOf(a) >= dist + 20).map((a) => `${f.char.id}.${a.id}`);
    const pickOne = (list: string[], chance: number) =>
      list.length && b.rng.next() < chance ? list[Math.floor(b.rng.next() * list.length)] : undefined;
    return { base, arte: pickOne(ids(1), PARTY_AI.arteChance), arc: pickOne(ids(2), PARTY_AI.arcaneChance) };
  }

  /**
   * A spell to cast from neutral (namespaced id), if it's safe: no enemy
   * within PARTY_AI.castSafe. A heal when an ally is low comes first;
   * otherwise, sometimes, a damage spell that reaches the target or a buff
   * nobody has yet.
   */
  private spellFor(b: Battle, f: Fighter, dist: number): string | undefined {
    const off = b.loadout.off[f.char.id] ?? [];
    const spells = artesOf(f.char).filter((a) => a.cast && !off.includes(a.id) && usableIn(a, false) && f.tp >= a.tp);
    if (!spells.length) return undefined;
    const near = b.opponents(f).some((o) => Math.abs(o.x - f.x) < PARTY_AI.castSafe);
    if (near) return undefined;
    const id = (m: Move) => `${f.char.id}.${m.id}`;
    const allies = b.fighters.filter((a) => a.team === f.team && alive(a));
    const low = allies.filter((a) => a.hp / a.maxHp < PARTY_AI.healBelow);
    const heals = spells.filter((s) => s.effect?.action === 'heal');
    if (low.length && heals.length) {
      // Several hurt: an area heal if there is one.
      const area = heals.find((h) => h.effect!.shape === 'area');
      return id(low.length > 1 && area ? area : heals[0]);
    }
    if (this.castRoll >= PARTY_AI.spellChance) return undefined;
    const usable = spells.filter((s) => {
      const e = s.effect;
      if (e?.action === 'heal') return false;
      if (e?.action === 'buff') return !allies.some((a) => a.buffs.some((x) => x.stat === e.buff!.stat));
      return reachOf(s) >= dist;
    });
    return usable.length ? id(usable[Math.floor(b.rng.next() * usable.length)]) : undefined;
  }

  /** How close it closes in before attacking: inside its neutral base attack's reach. */
  private baseReach(b: Battle, f: Fighter): number {
    const id = f.slots.base.ground.n;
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
