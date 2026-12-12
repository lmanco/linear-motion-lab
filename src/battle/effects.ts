import type { EffectDef, Move } from '../data/moves';
import { AREA_LINGER, GROUND_Y, HEAL_COLOR } from '../engine/constants';
import type { Battle } from './battle';
import { alive, statOf, type Fighter } from './fighter';
import { strike } from './hits';

/**
 * A spell effect on the field: an area that takes effect `pulses` times, or
 * the brief mark of a single-target spell. Drawn as a circle on the ground
 * until it's gone.
 */
export interface Effect {
  move: Move;
  def: EffectDef;
  owner: number;
  /** The owner's move instance, so a late hit can't confirm a newer move. */
  mid: number;
  x: number;
  radius: number;
  /** Pulses still to come, and frames until the next. */
  pulses: number;
  next: number;
  /** Frames left on the field (for drawing). */
  life: number;
  max: number;
}

/** The ally (same side as f, f included) with the lowest HP ratio, KO'd ones left out. */
export function weakestAlly(b: Battle, f: Fighter): Fighter {
  let best = f;
  for (const a of b.fighters)
    if (a.team === f.team && alive(a) && a.hp / a.char.stats.hp < best.hp / best.char.stats.hp) best = a;
  return best;
}

/** Where a spell lands: the caster, its target (or a little ahead without one), or its weakest ally. */
function anchor(b: Battle, f: Fighter, e: EffectDef): Fighter | { x: number } {
  const at = e.at ?? (e.action === 'damage' ? 'target' : 'ally');
  if (at === 'self') return f;
  if (at === 'ally') return weakestAlly(b, f);
  return b.targetOf(f) ?? { x: f.x + f.face * 200 };
}

/** A spell's release: single effects land now; areas go on the field and take their first pulse. */
export function release(b: Battle, f: Fighter, m: Move): void {
  const e = m.effect!;
  const on = anchor(b, f, e);
  if (e.shape === 'single') {
    if ('uid' in on) apply(b, f, m, e, on, on.x);
    // A short mark where it landed.
    b.effects.push({ move: m, def: e, owner: f.uid, mid: f.mid, x: on.x, radius: 34, pulses: 0, next: 0, life: 20, max: 20 });
    return;
  }
  const pulses = e.pulses ?? 1;
  const life = (pulses - 1) * (e.every ?? 0) + AREA_LINGER;
  b.effects.push({ move: m, def: e, owner: f.uid, mid: f.mid, x: on.x, radius: e.radius ?? 100, pulses, next: 0, life, max: life });
}

/** Moves the field's effects on a frame: pulses land on who's inside; spent ones go. Buff timers run down too. */
export function updateEffects(b: Battle): void {
  for (let i = b.effects.length - 1; i >= 0; i--) {
    const fx = b.effects[i];
    if (fx.pulses > 0 && --fx.next <= 0) {
      fx.pulses--;
      fx.next = fx.def.every ?? 0;
      const owner = b.byUid(fx.owner);
      if (owner) pulse(b, owner, fx);
    }
    if (--fx.life <= 0) b.effects.splice(i, 1);
  }
  for (const f of b.fighters) {
    if (!f.buffs.length) continue;
    for (const bf of f.buffs) bf.t--;
    f.buffs = f.buffs.filter((bf) => bf.t > 0);
  }
}

/** One pulse of an area: everyone on the affected side whose body is inside the circle (and not far above it). */
function pulse(b: Battle, owner: Fighter, fx: Effect): void {
  const foes = fx.def.action === 'damage';
  for (const d of [...b.fighters]) {
    if (!alive(d) || (foes ? d.team === owner.team : d.team !== owner.team)) continue;
    if (foes && (d.st === 'down' || d.inv > 0)) continue;
    if (Math.abs(d.x - fx.x) > fx.radius + d.char.body.w / 2 || d.y < GROUND_Y - fx.radius * 1.4) continue;
    apply(b, owner, fx.move, fx.def, d, fx.x, fx.mid === owner.mid);
  }
}

/** The effect's action on one fighter. */
function apply(b: Battle, f: Fighter, m: Move, e: EffectDef, d: Fighter, cx: number, confirms = true): void {
  if (e.action === 'damage') {
    if (d.team === f.team || !alive(d)) return;
    const dir = Math.sign(d.x - cx) || f.face;
    strike(b, f, d, m, dir, null, d.x, d.y - d.char.body.h / 2, confirms, false);
    return;
  }
  if (e.action === 'heal') {
    const amount = Math.round(((e.power ?? 0) * statOf(f, 'matk')) / 100);
    const before = d.hp;
    d.hp = Math.min(d.char.stats.hp, d.hp + amount);
    b.numbers.push({ x: d.x + (b.rng.next() * 24 - 12), y: d.y - 108, v: d.hp - before, t: 42, c: HEAL_COLOR });
    b.spark(d.x, d.y - d.char.body.h / 2, HEAL_COLOR, 8);
    b.sfx.play('heal');
    return;
  }
  const bf = e.buff!;
  d.buffs = d.buffs.filter((x) => x.stat !== bf.stat);
  d.buffs.push({ stat: bf.stat, pct: bf.pct, t: bf.frames, max: bf.frames });
  b.spark(d.x, d.y - d.char.body.h / 2, '#ffcf5a', 6);
}
