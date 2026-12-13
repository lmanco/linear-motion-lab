import { phaseOf, type Move } from '../data/moves';
import { CAST_BREAK } from '../engine/constants';
import { feel } from '../engine/feel';
import {
  AGGRO_WINDOW, BLOCK_PUSH, BLOCKSTUN_FRACTION, COUNTER_STUN, HITSTUN_DECAY, JUGGLE_FADE, KNOCKDOWN_FRAMES, TP_ON_KILL,
} from '../engine/constants';
import type { EnemyDef } from '../data/defs';
import type { Battle } from './battle';
import { alive, statOf, type Fighter } from './fighter';

const TIER_SPARK = ['#ffffff', '#ffcf5a', '#ff4d7e'];
const GUARD_SPARK = '#7fd8ff';
const PARTY_HURT = '#f08a5d';
const IRON_SPARK = '#c9d3e0';

/**
 * Damage from a move: base × attacker ATK / defender DEF (spells, moves with
 * a cast: M.ATK / M.DEF), buffs included; enemies' times the enemy damage setting.
 */
export const damageOf = (m: Move, att: Fighter, def: Fighter): number =>
  Math.round(
    ((m.cast ? (m.dmg * statOf(att, 'matk')) / statOf(def, 'mdef') : (m.dmg * statOf(att, 'atk')) / statOf(def, 'def'))) *
      (att.team === 'enemy' ? feel.enemyDmg : 1),
  );

/**
 * Hitstop for a hit: tier 2 freezes the whole battle; otherwise only the
 * fighters involved freeze (the attacker not for projectiles), so other
 * fights on the field keep going.
 */
function hitstop(b: Battle, att: Fighter, def: Fighter, frames: number, m: Move, freeze: boolean): void {
  if (m.tier === 2) {
    b.stop = Math.max(b.stop, frames);
    return;
  }
  def.stop = Math.max(def.stop, frames);
  if (freeze) att.stop = Math.max(att.stop, frames);
}

/**
 * Applies a hit (or a guarded hit) of move m from att to def.
 * dir is the direction of the hit (+1 pushes right); (hx, hy) is where the spark goes.
 * freeze: the attacker shares the hitstop (false for projectiles).
 */
export function strike(
  b: Battle, att: Fighter, def: Fighter, m: Move, dir: number, fin: [number, number] | null,
  hx: number, hy: number, confirms: boolean, freeze = true,
): void {
  const seen = att === b.controlled || def === b.controlled;
  const guarding = !def.air && (def.st === 'guard' || def.st === 'blk') && def.face === -dir;
  if (confirms) att.conf = true;
  def.hitBy = att.uid;

  if (guarding && !m.crush) {
    const bs = m.bs ?? Math.round(m.stun * BLOCKSTUN_FRACTION);
    if (bs > 0) {
      def.st = 'blk';
      def.t = bs;
    }
    def.vx = dir * (m.bpush ?? m.kx * BLOCK_PUSH) * feel.knock;
    def.flash = 3;
    // Some of the damage gets through guard (never the last HP).
    const chip = Math.round(damageOf(m, att, def) * feel.guardDmg);
    if (chip > 0) {
      const party = def.team === 'party';
      if (party || b.rules.enemyDamage) def.hp = Math.max(1, def.hp - chip);
      def.hurtBy.push({ uid: att.uid, dmg: chip, f: b.frame });
      b.numbers.push({ x: def.x + (b.rng.next() * 24 - 12), y: def.y - def.char.body.h - 14, v: chip, t: 36, c: GUARD_SPARK });
    }
    hitstop(b, att, def, 4, m, freeze);
    b.spark(hx, hy, GUARD_SPARK, 6);
    b.sfx.play('block');
    return;
  }

  // Ironstance: a move with stance points shrugs off hits until their damage uses the points up.
  const own = def.st === 'move' ? def.mv : null;
  if (own && def.iron > 0 && phaseOf(own, def.mf) !== 'r') {
    const dmg = damageOf(m, att, def);
    if (dmg < def.iron && !m.crush) {
      def.iron -= dmg;
      if (def.team === 'enemy') {
        if (!b.fighters.some((e) => e.team === 'enemy' && e.st === 'hit')) b.combo = { hits: 0, dmg: 0 };
        b.combo.hits++;
        b.combo.dmg += dmg;
      }
      hurt(b, att, def, m, dmg);
      def.flash = 3;
      hitstop(b, att, def, 4, m, freeze);
      b.spark(hx, hy, IRON_SPARK, 8);
      b.numbers.push({ x: def.x + (b.rng.next() * 24 - 12), y: def.y - def.char.body.h - 14, v: dmg, t: 42, c: def.team === 'party' ? PARTY_HURT : IRON_SPARK });
      b.sfx.play('block');
      if (def.hp <= 0 && !def.dying) defeat(b, def);
      return;
    }
    def.iron = 0;
  }

  // A hit during a cast breaks it (the hitstun below ends the move; the TP is gone).
  if (own && phaseOf(own, def.mf) === 'k') {
    b.spark(def.x, def.y - def.char.body.h / 2, CAST_BREAK, 14);
    b.sfx.play('break');
  }
  let stun = m.stun;
  if (def.st === 'move') {
    stun = Math.round(stun * COUNTER_STUN);
  }
  const dmg = damageOf(m, att, def);
  if (def.team === 'enemy') {
    if (!b.fighters.some((e) => e.team === 'enemy' && e.st === 'hit')) b.combo = { hits: 0, dmg: 0 };
    b.combo.hits++;
    b.combo.dmg += dmg;
  }
  // A new combo, unless it was hit again soon after getting free (combo memory).
  if (def.st !== 'hit' && b.frame - def.freeAt > feel.comboMemory) def.juggle = 0;
  def.juggle++;
  const ed = def.char as EnemyDef;
  const d = ed.decay ?? HITSTUN_DECAY;
  stun = Math.max(1, Math.round(stun * Math.max(d.min, 1 - Math.max(0, def.juggle - d.from) * d.per)));
  hurt(b, att, def, m, dmg);

  def.st = 'hit';
  def.mv = null;
  def.t = stun;
  const kx = (fin ? fin[0] : m.kx) * feel.knock;
  const ky = (fin ? fin[1] : m.ky) * (m.ky < 0 || (fin && fin[1] < 0) ? feel.launch : 1);
  def.vx = dir * kx;
  // Juggle time limit: kept up past it, hits lift it less and less until it falls out.
  const upFor = b.frame - def.airSince;
  const lift = !def.air || !feel.airTime ? 1 : Math.max(0, Math.min(1, 1 - (upFor - feel.airTime) / JUGGLE_FADE));
  if (!def.air) def.airSince = b.frame;
  if (ky < 0) {
    if (!def.air) def.vy = ky;
    else if (lift > 0) def.vy = Math.min(def.vy, ky * lift);
    def.air = true;
  } else if (def.air && lift > 0) {
    def.vy = Math.min(def.vy, -3.2 * lift);
  }
  // Enemies turn to face whoever hit them; party members keep the facing you gave them.
  if (def.team === 'enemy') def.face = dir > 0 ? -1 : 1;
  def.flash = 6;
  if (m.knock && !def.air) {
    // Swept off their feet: straight to knockdown, which ends the juggle.
    def.st = 'down';
    def.t = KNOCKDOWN_FRAMES;
    b.dust(def.x);
    b.leftHitstun(def);
  }
  // Defeated at 0 HP: enemies fade out, party members lie KO'd (revives come in M10).
  if (def.hp <= 0 && !def.dying) defeat(b, def);

  hitstop(b, att, def, m.stop ?? Math.min(12, 4 + Math.round(dmg / 20)), m, freeze);
  if (seen || m.tier === 2) b.shake = Math.max(b.shake, m.tier === 2 ? 9 : 3 + dmg / 30);
  b.spark(hx, hy, m.tier === 0 && att.char.look.spark ? att.char.look.spark : TIER_SPARK[m.tier], 10 + m.tier * 5);
  const hurtParty = def.team === 'party';
  b.numbers.push({ x: def.x + (b.rng.next() * 24 - 12), y: def.y - 108, v: dmg, t: 42, c: hurtParty ? PARTY_HURT : undefined });
  b.sfx.play('hit', hurtParty ? 0.8 : m.tier ? 1.3 : 1);
}

/** HP ran out: knocked into the air, then KO once it lands and gets up no more. */
function defeat(b: Battle, def: Fighter): void {
  def.iron = 0;
  def.dying = true;
  if (def.st !== 'down') {
    def.st = 'hit';
    def.air = true;
    def.vy = Math.min(def.vy, -6);
  }
  b.retarget(def);
  // Your character KO'd stays yours (lying down) until you switch from the
  // menu; the party AI fights on.
  if (def.team === 'party') return;
  for (const p of b.fighters)
    if (p.team === 'party' && alive(p)) p.tp = Math.min(p.char.stats.tp, p.tp + TP_ON_KILL);
}

/** HP loss, the aggro log and TP gain for a hit that landed (staggering or not). */
function hurt(b: Battle, att: Fighter, def: Fighter, m: Move, dmg: number): void {
  // Enemies lose HP only with that rule on; party HP stops at 1 unless they can be KO'd.
  const party = def.team === 'party';
  if (party || b.rules.enemyDamage)
    def.hp = Math.max(party && !b.rules.partyKo ? 1 : 0, def.hp - dmg);
  def.hurtBy.push({ uid: att.uid, dmg, f: b.frame });
  while (def.hurtBy.length && b.frame - def.hurtBy[0].f > AGGRO_WINDOW) def.hurtBy.shift();
  if (att.team === 'party' && m.tier === 0) att.tp = Math.min(att.char.stats.tp, att.tp + att.char.tpOnHit);
}
