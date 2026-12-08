import type { Battle } from '../../battle/battle';
import type { Fighter } from '../../battle/fighter';
import type { Behaviour, Dir } from '../../data/defs';
import { nextOf, phaseOf, reachOf } from '../../data/moves';
import { AGGRO_SWITCH, AGGRO_WINDOW } from '../../engine/constants';
import type { Aim } from '../../engine/types';
import type { Controller } from '../intent';

type Plan = 'approach' | 'attack' | 'keepAway' | 'wait';
const DIRS: Dir[] = ['n', 'up', 'down', 'side'];

/**
 * A real enemy, driven by its def's Behaviour: chase whoever hurt it most,
 * close to its preferred distance, attack with a move that reaches, back off
 * if it likes room, guard attacks it sees coming (after its reaction time).
 * Goes through the same buffer and cancel rules as the player.
 */
export class EnemyAI implements Controller {
  private plan: Plan = 'wait';
  /** Frames until the next decision. */
  private next: number;
  /** The attack being watched (attacker uid and move instance), when it was first seen, and whether guarding it was rolled. */
  private threat = '';
  private threatSeen = 0;
  private guardRolled = false;
  private guarding = false;
  /** Move instance whose chain was already rolled. */
  private chainRolled = -1;
  /** Last move instance seen finishing, to rest after each attack. */
  private restedAfter = 0;
  /** Was in hitstun, knockdown or blockstun last frame. */
  private wasStuck = false;

  constructor(private be: Behaviour, seed: number) {
    // Stagger first decisions so a group doesn't move in lockstep.
    this.next = be.think[0] + (seed * 11) % (be.think[1] - be.think[0] + 1);
  }

  think(b: Battle, f: Fighter): void {
    const it = f.intent;
    it.h = 0;
    it.v = 0;
    const t = this.pickTarget(b, f);
    if (!t) {
      it.guard = false;
      it.face = 0;
      return;
    }
    f.target = t.uid;
    const toward = t.x >= f.x ? 1 : -1;
    it.face = toward;
    const dist = Math.abs(t.x - f.x);

    if (f.st === 'move') {
      // Press on into the chain after a hit, sometimes.
      const m = f.mv!;
      if (f.conf && nextOf(m, 'n') && this.chainRolled !== f.mid && b.cancelOpen(f)) {
        this.chainRolled = f.mid;
        if (b.rng.next() < this.be.chainChance) b.queue(f, 'atk');
      }
      return;
    }

    // Guard what it sees coming, once it has had time to react. While stuck in
    // hitstun it watches the next attack: when the stun runs out (combo gaps,
    // from hitstun decay) it can come out guarding with no reaction delay.
    const stuck = f.st !== 'free' && f.st !== 'guard';
    const key = this.threatKey(b, f);
    if (key !== this.threat) {
      this.threat = key;
      this.threatSeen = f.clock;
      this.guardRolled = false;
      this.guarding = false;
    }
    if (key && !this.guardRolled && (stuck || f.clock - this.threatSeen >= this.be.reaction)) {
      this.guardRolled = true;
      this.guarding = b.rng.next() < this.be.guardChance;
    }
    it.guard = !!key && this.guarding;
    if (stuck) {
      this.wasStuck = true;
      return;
    }
    if (this.wasStuck) {
      // Just got free (out of hitstun, knockdown or blockstun): hit back right away, sometimes
      // (an ironstance move can plough through the next hit).
      this.wasStuck = false;
      if (!it.guard && b.rng.next() < this.be.retaliate) {
        const dir = this.attackFor(b, f, dist);
        if (dir !== undefined) {
          b.queue(f, 'atk', dir);
          return;
        }
      }
    }
    if (f.mid !== this.restedAfter) {
      // Just finished an attack: catch its breath before the next decision.
      this.restedAfter = f.mid;
      this.plan = 'wait';
      this.next = Math.max(this.next, this.be.rest);
    }
    if (it.guard) return;

    if (--this.next <= 0) this.decide(b, dist);
    switch (this.plan) {
      case 'approach':
        if (dist > this.be.preferred) it.h = toward;
        else this.plan = 'wait';
        break;
      case 'keepAway':
        if (dist < this.be.keepDistance) it.h = -toward;
        else this.plan = 'wait';
        break;
      case 'attack': {
        const dir = this.attackFor(b, f, dist);
        if (dir !== undefined) b.queue(f, 'atk', dir);
        else if (dist > this.be.preferred) {
          // Nothing reaches yet: walk in and try again next frame.
          it.h = toward;
          return;
        }
        this.plan = 'wait';
        break;
      }
    }
  }

  private decide(b: Battle, dist: number): void {
    const [lo, hi] = this.be.think;
    this.next = lo + Math.floor(b.rng.next() * (hi - lo + 1));
    const w = this.be.weights;
    const options: [Plan, number][] = [
      ['approach', dist > this.be.preferred ? w.approach : 0],
      ['attack', w.attack],
      ['keepAway', this.be.keepDistance && dist < this.be.keepDistance ? w.keepAway : 0],
      ['wait', w.wait],
    ];
    let r = b.rng.next() * options.reduce((s, o) => s + o[1], 0);
    for (const [p, wt] of options) {
      if ((r -= wt) < 0) {
        this.plan = p;
        return;
      }
    }
    this.plan = 'wait';
  }

  /** A ground base-attack direction whose move reaches dist, picked at random; undefined if none does. */
  private attackFor(b: Battle, f: Fighter, dist: number): Aim | undefined {
    const slots = f.slots.ground.base;
    const ok = DIRS.filter((d) => slots[d] && reachOf(b.moves[slots[d]!]) >= dist);
    if (!ok.length) return undefined;
    const d = ok[Math.floor(b.rng.next() * ok.length)];
    return d === 'n' ? null : d;
  }

  /** The attack coming at f right now (startup or active, facing it, in reach), as a key; '' if none. */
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

  /** Whoever dealt it the most damage lately (switching only for a clear lead), else the nearest. */
  private pickTarget(b: Battle, f: Fighter): Fighter | undefined {
    const foes = b.opponents(f);
    if (!foes.length) return undefined;
    const dmg = new Map<number, number>();
    for (const h of f.hurtBy) if (b.frame - h.f <= AGGRO_WINDOW) dmg.set(h.uid, (dmg.get(h.uid) ?? 0) + h.dmg);
    const cur = foes.find((o) => o.uid === f.target);
    let best = cur;
    let bestDmg = cur ? (dmg.get(cur.uid) ?? 0) : -1;
    for (const o of foes) {
      const d = dmg.get(o.uid) ?? 0;
      if (d > 0 && d > bestDmg * AGGRO_SWITCH) {
        best = o;
        bestDmg = d;
      }
    }
    return best ?? b.nearestOpponent(f);
  }
}
