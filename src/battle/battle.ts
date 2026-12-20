import type { CharacterDef, EnemyDef } from '../data/defs';
import { leadOf, phaseOf, projOf, type MoveTable } from '../data/moves';
import type { Sfx } from '../engine/audio';
import {
  BODY_GAP, BUFFER_FRAMES, CANCEL_RECOVERY_FRACTION, GROUND_Y, INTRO_FRAMES, INTRO_WALK, INTRO_WALK_FRAMES,
  OUTCOME_BEAT, STAGE_MARGIN, TRAINING_TP_REGEN,
} from '../engine/constants';
import { hurtbox, overlaps, projectileBox } from '../engine/geometry';
import { Rng } from '../engine/rng';
import type {
  ActionKind, Aim, Combo, DamageNumber, LabOptions, MeterCode, Particle, Projectile, Rules,
} from '../engine/types';
import { idleIntent, type Controller } from '../control/intent';
import { stepHop, tryAct } from './actions';
import { alive, createFighter, type Fighter } from './fighter';
import { strike } from './hits';
import { updateEffects, type Effect } from './effects';
import { applyHits, findHits, stepFighter, type PendingHit } from './motion';
import { emptyStats, type BattleStats } from './results';
import type { Loadout } from '../data/loadout';

const METER_LENGTH = 120;

export interface BattleSetup {
  party: { char: CharacterDef; name: string; x: number }[];
  enemies: { char: EnemyDef; x: number }[];
  /** Regen, KO, damage, respawn and win/lose (shared with main, which edits it live). */
  rules: Rules;
  /** Stage edges in arena pixels. */
  stage: { l: number; r: number };
  /** The player's arte slots and shortcuts (shared with main, which edits and saves it). */
  loadout: Loadout;
}

/**
 * intro: everyone walks in, no input. fight: play. victory / defeat: a
 * slow-motion beat with no new actions. results: the fight is over.
 * Without the win / lose rule it's always 'fight'.
 */
export type Phase = 'intro' | 'fight' | 'victory' | 'defeat' | 'results';

/** Hands out a controller for each fighter when the battle (re)starts. */
export type ControllerFactory = (f: Fighter, b: Battle) => Controller;

/** All battle state, advanced one 60 fps frame per update(). */
export class Battle {
  fighters: Fighter[] = [];
  /** The party member player 1 drives (the first formation slot; the camera and frame meter follow it). */
  controlled!: Fighter;
  /**
   * Formation slots held by players: player N plays slot N, so slots below
   * this are players' (main sets it as players join). A player whose device
   * is away keeps the slot.
   */
  seats = 1;
  private controllers = new Map<number, Controller>();
  /** Frames simulated, not counting hitstop. */
  frame = 0;
  /** Battle-wide hitstop frames left (arcane hits): everything freezes. Other hits freeze only the fighters involved (Fighter.stop). */
  stop = 0;
  phase: Phase = 'fight';
  /** The fighter whose player is holding the target button to pick a target: the battle waits (main skips updates) and that target is boxed. */
  picking: Fighter | null = null;
  /** Frames left in the intro or the victory / defeat beat. */
  phaseT = 0;
  /** Totals for the results screen. */
  stats: BattleStats = emptyStats();
  /** Where each fighter walks to during the intro. */
  private home = new Map<number, number>();
  /** Alternates during the slow-motion beat: odd calls are skipped. */
  private slowTick = 0;
  shake = 0;
  /** update() calls, hitstop and the slow beat included: the renderer re-rolls the shake only when this moves. */
  ticks = 0;
  /** Arcane camera zoom frames left, and who it zooms on. */
  zoom = 0;
  zoomOn: Fighter | null = null;
  /** Party combo: hits on enemies while at least one is in hitstun. */
  combo: Combo = { hits: 0, dmg: 0 };
  lastCombo: Combo | null = null;
  best = 0;
  comboShow = 0;
  /** The latest arte anyone started, shown top centre until the next one replaces it. */
  callout: { text: string; enemy: boolean; f: number } | null = null;
  particles: Particle[] = [];
  numbers: DamageNumber[] = [];
  projectiles: Projectile[] = [];
  /** Spell areas and marks on the field (battle/effects.ts). */
  effects: Effect[] = [];
  meter: MeterCode[] = [];
  rng = new Rng(1);

  constructor(
    public moves: MoveTable,
    public opt: LabOptions,
    public sfx: Sfx,
    private setup: BattleSetup,
    private makeController: ControllerFactory,
  ) {
    this.reset();
  }

  /** Next fighter uid (respawned enemies get new ones). */
  private nextUid = 1;
  /** Where each enemy started, by uid: respawns come back there. */
  private spawns = new Map<number, { char: EnemyDef; x: number; spot: number }>();

  reset(): void {
    this.nextUid = 1;
    this.spawns.clear();
    this.fighters = [
      ...this.setup.party.map((p) => createFighter(this.nextUid++, p.char, 'party', p.name, p.x)),
      ...this.setup.enemies.map((e, spot) => {
        const f = createFighter(this.nextUid++, e.char, 'enemy', e.char.name, e.x);
        f.spot = spot;
        this.spawns.set(f.uid, { ...e, spot });
        return f;
      }),
    ];
    this.controlled = this.fighters[0];
    this.picking = null;
    // Enemies face the party, from whichever side they start.
    for (const f of this.fighters) if (f.team === 'enemy') f.face = f.x < this.controlled.x ? 1 : -1;
    this.applyLoadout();
    for (const f of this.fighters) f.target = this.nearestOpponent(f)?.uid ?? null;
    this.controllers.clear();
    for (const f of this.fighters) this.assign(f);
    this.projectiles.length = 0;
    this.effects.length = 0;
    this.particles.length = 0;
    this.numbers.length = 0;
    this.combo = { hits: 0, dmg: 0 };
    this.stop = 0;
    this.zoom = 0;
    this.zoomOn = null;
    this.rng = new Rng(1);
    this.frame = 0;
    this.callout = null;
    this.won = null;
    this.stats = emptyStats();
    this.home.clear();
    this.slowTick = 0;
    if (!this.rules.outcome) {
      this.phase = 'fight';
      this.phaseT = 0;
    } else {
      // Start off to the sides and walk in.
      this.phase = 'intro';
      this.phaseT = INTRO_FRAMES;
      // Enemies behind the party come in from their own side.
      const lead = this.fighters[0].x;
      for (const f of this.fighters) {
        this.home.set(f.uid, f.x);
        f.x += f.team === 'party' || f.x < lead ? -INTRO_WALK : INTRO_WALK;
      }
    }
  }

  /** Who won, once the fight is decided (null while it's on, and without win / lose). */
  won: boolean | null = null;

  /** The fight is on: controllers think and buffered presses act. */
  get acting(): boolean {
    return this.phase === 'fight';
  }

  private setPhase(p: Phase, frames = 0): void {
    this.phase = p;
    this.phaseT = frames;
    if (p === 'fight') return;
    // Nobody starts anything new from here: moves already going play out.
    for (const f of this.fighters) {
      f.intent = idleIntent();
      f.buffer = null;
    }
    if (p === 'results') this.endCombo();
  }

  /** Ends the fight once a side has nobody left standing. */
  private checkOutcome(): void {
    if (!this.rules.outcome || this.phase !== 'fight') return;
    if (!this.fighters.some((f) => f.team === 'enemy' && alive(f))) {
      this.won = true;
      this.setPhase('victory', OUTCOME_BEAT);
      this.sfx.play('victory');
    } else if (!this.fighters.some((f) => f.team === 'party' && alive(f))) {
      this.won = false;
      this.setPhase('defeat', OUTCOME_BEAT);
      this.sfx.play('defeat');
    }
  }

  /** Counts down the intro and the outcome beat. */
  private tickPhase(): void {
    if (this.phaseT <= 0 || --this.phaseT > 0) return;
    if (this.phase === 'intro') {
      this.setPhase('fight');
    } else if (this.phase === 'victory' || this.phase === 'defeat') {
      this.setPhase('results');
    }
  }

  /** The intro walk: everyone steps toward their starting spot at the same pace. */
  private stepIntro(): void {
    const pace = INTRO_WALK / INTRO_WALK_FRAMES;
    for (const f of this.fighters) {
      const d = (this.home.get(f.uid) ?? f.x) - f.x;
      const step = Math.sign(d) * Math.min(Math.abs(d), pace);
      f.x += step;
      f.vx = step;
    }
  }

  get loadout(): Loadout {
    return this.setup.loadout;
  }

  /** Puts the loadout's arte slots on the party (after reset, and whenever it's edited). */
  applyLoadout(): void {
    for (const f of this.fighters) {
      const set = f.team === 'party' ? this.setup.loadout.artes[f.char.id] : undefined;
      if (!set) continue;
      for (const d of ['n', 'up', 'down', 'side'] as const) f.slots.arte[d] = set[d] ? `${f.char.id}.${set[d]}` : null;
    }
  }

  get stage(): { l: number; r: number } {
    return this.setup.stage;
  }

  get rules(): Rules {
    return this.setup.rules;
  }

  byUid(uid: number | null): Fighter | undefined {
    return uid === null ? undefined : this.fighters.find((f) => f.uid === uid);
  }

  /** Opponents still in the fight. */
  opponents(f: Fighter): Fighter[] {
    return this.fighters.filter((o) => o.team !== f.team && alive(o));
  }

  nearestOpponent(f: Fighter): Fighter | undefined {
    let best: Fighter | undefined;
    for (const o of this.opponents(f)) if (!best || Math.abs(o.x - f.x) < Math.abs(best.x - f.x)) best = o;
    return best;
  }

  /** The fighter f faces and aims at. */
  targetOf(f: Fighter): Fighter | undefined {
    const t = this.byUid(f.target);
    return t && alive(t) ? t : this.nearestOpponent(f);
  }

  /** Everyone aiming at a defeated fighter picks the nearest opponent instead. */
  retarget(gone: Fighter): void {
    for (const f of this.fighters) if (f.target === gone.uid) f.target = this.nearestOpponent(f)?.uid ?? null;
  }

  /** A KO'd enemy back at its starting spot, fresh, with a new uid. */
  private respawn(old: Fighter): void {
    const s = this.spawns.get(old.uid);
    this.spawns.delete(old.uid);
    if (!s) return;
    const f = createFighter(this.nextUid++, s.char, 'enemy', s.char.name, s.x);
    f.spot = s.spot;
    this.spawns.set(f.uid, s);
    f.target = this.nearestOpponent(f)?.uid ?? null;
    this.fighters.push(f);
    this.assign(f);
    // Whoever had nothing to aim at picks it up.
    for (const p of this.fighters) if (p.team === 'party' && !this.byUid(p.target)) p.target = f.uid;
  }

  /** Every enemy gets a fresh controller (after their behaviour setting changed). */
  reassignEnemies(): void {
    for (const f of this.fighters) if (f.team === 'enemy') this.reassign(f);
  }

  /** Gives f a fresh controller from the factory (after its control mode changed), dropping held input. */
  reassign(f: Fighter): void {
    f.buffer = null;
    f.intent = idleIntent();
    this.assign(f);
  }

  /** Gives f the controller the factory picks for it now (human for the controlled fighter, AI otherwise). */
  private assign(f: Fighter): void {
    const c = this.makeController(f, this);
    c.attach?.();
    this.controllers.set(f.uid, c);
  }

  /** The controller driving a fighter right now. */
  controllerOf(f: Fighter): Controller | undefined {
    return this.controllers.get(f.uid);
  }

  /** The fighter player p plays (in formation slot p), if there is one. */
  playerFighter(p: number): Fighter | undefined {
    return p < this.seats ? this.fighters.filter((f) => f.team === 'party')[p] : undefined;
  }

  /** Whether a player plays f (its slot is a player's). */
  isPlayer(f: Fighter): boolean {
    const s = this.slotOf(f);
    return s >= 0 && s < this.seats;
  }

  /**
   * The player in \`from\`'s slot (player 1 by default) switches to \`to\`, or
   * to the next living member no player has, giving both fresh controllers.
   * They trade places in the formation, so each player stays in their own
   * slot: in the HUD, on a retry, and for the slot's control mode. Returns
   * false if nobody can take over (another player's character can't be taken).
   */
  switchTo(to?: Fighter, from: Fighter = this.controlled): boolean {
    const party = this.fighters.filter((f) => f.team === 'party');
    const k = party.indexOf(from);
    to ??= [...party.slice(k + 1), ...party.slice(0, k)].find((f) => alive(f) && !this.isPlayer(f));
    if (!to || to === from || !alive(to) || this.isPlayer(to)) return false;
    // Swap places first: control modes go with the formation slot, so the
    // controllers handed out next see who is in which slot now.
    const i = this.fighters.indexOf(from);
    const j = this.fighters.indexOf(to);
    [this.fighters[i], this.fighters[j]] = [this.fighters[j], this.fighters[i]];
    const p = this.setup.party;
    const a = p.findIndex((s) => s.char === from.char);
    const c = p.findIndex((s) => s.char === to.char);
    if (a >= 0 && c >= 0) {
      // Starting spots stay with the slot: only who stands in it changes.
      [p[a], p[c]] = [{ ...p[c], x: p[a].x }, { ...p[a], x: p[c].x }];
    }
    if (from === this.controlled) {
      this.controlled = to;
      this.meter.length = 0;
    }
    if (this.picking === from) this.picking = null;
    for (const f of [from, to]) {
      f.buffer = null;
      f.intent = idleIntent();
      this.assign(f);
    }
    this.sfx.play('target');
    return true;
  }

  /** f's place in the formation (0 is the first party slot), or -1 if it isn't in the party. */
  slotOf(f: Fighter): number {
    return this.fighters.filter((p) => p.team === 'party').indexOf(f);
  }

  /** Moves f's target to the next opponent to the right (step 1) or left (-1), wrapping around. */
  cycleTarget(f: Fighter, step: 1 | -1 = 1): void {
    const list = this.opponents(f).sort((a, c) => a.x - c.x || a.uid - c.uid);
    if (!list.length) return;
    const cur = this.targetOf(f);
    const i = list.findIndex((o) => o === cur);
    f.target = list[(Math.max(i, step > 0 ? -1 : 0) + step + list.length) % list.length].uid;
    this.sfx.play('target');
  }

  /** Records a button press in a fighter's input buffer. */
  queue(f: Fighter, act: ActionKind, dir: Aim = null, face?: -1 | 1, move?: string): void {
    f.buffer = { act, dir, t: f.clock, face, move };
  }

  /** True while f's current move can be cancelled into a higher tier (or its chain follow-up). */
  cancelOpen(f: Fighter): boolean {
    const m = f.mv;
    const ph = f.st === 'move' && m ? phaseOf(m, f.mf) : 's';
    if (!m || ph === 's' || ph === 'k') return false;
    // A base shot is still in flight when the window closes, so it doesn't wait for its hit.
    if (!(f.conf || this.opt.whiff || (m.tier === 0 && projOf(m)))) return false;
    return f.mf <= leadOf(m) + m.a + Math.ceil(m.r * CANCEL_RECOVERY_FRACTION);
  }

  /** A fighter left hitstun or landed from a juggle: the party combo ends once no enemy is still in hitstun. */
  leftHitstun(f: Fighter): void {
    if (f.team === 'enemy' && !this.fighters.some((e) => e.team === 'enemy' && e.st === 'hit')) this.endCombo();
  }

  endCombo(): void {
    if (this.combo.hits > 0) {
      this.lastCombo = { ...this.combo };
      this.best = Math.max(this.best, this.combo.dmg);
      this.stats.maxHits = Math.max(this.stats.maxHits, this.combo.hits);
      this.stats.maxDmg = Math.max(this.stats.maxDmg, this.combo.dmg);
      this.comboShow = 100;
    }
    this.combo = { hits: 0, dmg: 0 };
  }

  spark(x: number, y: number, c: string, n: number): void {
    for (let i = 0; i < n; i++) {
      const a = this.rng.next() * Math.PI * 2;
      const s = 3 + this.rng.next() * 7;
      this.particles.push({ x, y, vx: Math.cos(a) * s, vy: Math.sin(a) * s, l: 16 + this.rng.next() * 8, ml: 24, c });
    }
    this.particles.push({ ring: true, x, y, vx: 0, vy: 0, r: 8, l: 14, ml: 14, c });
  }

  dust(x: number): void {
    for (let i = 0; i < 10; i++)
      this.particles.push({ x: x + (this.rng.next() - 0.5) * 50, y: GROUND_Y - 2, vx: (this.rng.next() - 0.5) * 4, vy: -this.rng.next() * 2.5, l: 20, ml: 20, c: '#8d84a0' });
  }

  update(): void {
    this.ticks++;
    if (this.phase === 'results') {
      this.updateEffects();
      return;
    }
    // The victory / defeat beat runs at half speed.
    if ((this.phase === 'victory' || this.phase === 'defeat') && ++this.slowTick % 2) return;
    if (this.phase === 'fight' && this.rules.outcome) this.stats.frames++;
    if (this.stop > 0) {
      this.stop--;
      this.shake *= 0.9;
      return;
    }
    this.frame++;
    if (this.phase === 'intro') {
      this.stepIntro();
      this.updateEffects();
      this.tickPhase();
      if (this.callout && --this.callout.f <= 0) this.callout = null;
      return;
    }
    // Fighters in their own hitstop sit this frame out (their buffered presses wait with them).
    const active = this.fighters.filter((f) => {
      if (f.stop > 0) {
        f.stop--;
        return false;
      }
      f.clock++;
      return true;
    });
    if (this.acting) for (const f of active) this.controllers.get(f.uid)?.think(this, f);
    if (this.acting) for (const f of active) {
      if (f.buffer && f.clock - f.buffer.t > BUFFER_FRAMES) f.buffer = null;
      if (stepHop(this, f)) continue;
      if (f.buffer && tryAct(this, f, f.buffer)) f.buffer = null;
    }
    for (const f of active) stepFighter(this, f);
    const hits: PendingHit[] = [];
    for (const f of active) findHits(this, f, hits);
    applyHits(this, hits);
    this.updateProjectiles();
    updateEffects(this);
    this.separate();
    this.updateEffects();
    if (this.controlled.stop === 0) this.pushMeter();

    if (this.rules.regen)
      for (const f of active)
        if (f.team === 'party' && f.st !== 'move') f.tp = Math.min(f.char.stats.tp, f.tp + TRAINING_TP_REGEN);
    // Defeated enemies fade out, then leave (or, with respawn, come back where they started).
    const gone = this.fighters.filter((f) => f.team === 'enemy' && f.st === 'ko' && f.t <= 0);
    if (gone.length) {
      this.fighters = this.fighters.filter((f) => !gone.includes(f));
      if (this.rules.respawn && !this.rules.outcome) for (const f of gone) this.respawn(f);
    }
    this.checkOutcome();
    this.tickPhase();
    if (this.zoom > 0) this.zoom--;
    if (this.callout && --this.callout.f <= 0) this.callout = null;
    if (this.comboShow > 0) this.comboShow--;
    this.shake *= 0.85;
  }

  private updateProjectiles(): void {
    for (let i = this.projectiles.length - 1; i >= 0; i--) {
      const q = this.projectiles[i];
      q.x += q.vx;
      q.y += q.vy;
      q.vy += q.g;
      q.life--;
      if (!q.hit) {
        for (const d of this.fighters) {
          if (d.team === q.team || !alive(d) || d.st === 'down' || d.inv > 0 || q.struck.includes(d.uid)) continue;
          if (!overlaps(projectileBox(q.x, q.y, q.kind), hurtbox(d, d.char.body))) continue;
          q.struck.push(d.uid);
          if (!q.pierce) {
            q.hit = true;
            q.life = 0;
          }
          const owner = this.byUid(q.owner);
          if (owner) strike(this, owner, d, q.move, Math.sign(q.vx) || owner.face, null, q.x, q.y, q.mid === owner.mid, false);
          if (!q.pierce) break;
        }
      }
      // Gone when spent, off the stage, or into the floor.
      if (q.life <= 0 || q.x < this.stage.l - 40 || q.x > this.stage.r + 40 || q.y > GROUND_Y) this.projectiles.splice(i, 1);
    }
  }

  /**
   * Keeps grounded opponents from overlapping and everyone inside the stage.
   * The enemy moves half the overlap and the party member is placed at the
   * full gap, as in the original one-on-one lab. Allies pass through each other.
   * With "run through enemies" on, a party member running on the ground
   * passes through enemies, and keeps passing (even once it stops) until it's
   * clear of all of them, so it doesn't snap back to the side it came from.
   */
  private separate(): void {
    const clamp = (f: Fighter) => {
      const m = STAGE_MARGIN[f.team];
      f.x = Math.max(this.stage.l + m, Math.min(this.stage.r - m, f.x));
    };
    for (const e of this.fighters) if (e.team === 'enemy') clamp(e);
    for (const p of this.fighters) {
      if (p.team !== 'party') continue;
      // A KO'd party member lies where it fell; enemies walk over it.
      if (!alive(p)) {
        clamp(p);
        continue;
      }
      const overlapping = (e: Fighter) => e.team === 'enemy' && !p.air && !e.air && e.st !== 'down' && alive(e) && Math.abs(e.x - p.x) < BODY_GAP;
      const running = p.st === 'free' && !p.air && p.intent.run && p.intent.h !== 0;
      if (this.opt.runThrough && (running || p.passing)) {
        p.passing = this.fighters.some(overlapping);
        if (p.passing) {
          clamp(p);
          continue;
        }
      } else p.passing = false;
      for (const e of this.fighters) {
        if (e.team !== 'enemy' || p.air || e.air || e.st === 'down' || !alive(e)) continue;
        const dx = e.x - p.x;
        const s = dx >= 0 ? 1 : -1;
        const o = BODY_GAP - Math.abs(dx);
        if (o > 0) {
          e.x += (s * o) / 2;
          clamp(e);
          p.x = e.x - s * BODY_GAP;
        }
      }
      clamp(p);
    }
  }

  private updateEffects(): void {
    for (let i = this.particles.length - 1; i >= 0; i--) {
      const q = this.particles[i];
      if (q.ring) q.r = (q.r ?? 0) + 4;
      else {
        q.x += q.vx;
        q.y += q.vy;
        q.vx *= 0.86;
        q.vy *= 0.86;
      }
      if (--q.l <= 0) this.particles.splice(i, 1);
    }
    for (let i = this.numbers.length - 1; i >= 0; i--) {
      this.numbers[i].y -= 1.1;
      if (--this.numbers[i].t <= 0) this.numbers.splice(i, 1);
    }
  }

  /** Frame meter for the controlled fighter. */
  private pushMeter(): void {
    const p = this.controlled;
    let code: MeterCode = 'i';
    if (p.st === 'move' && p.mv) {
      const ph = phaseOf(p.mv, p.mf);
      code = ph === 'r' ? (this.cancelOpen(p) ? 'c' : 'r') : ph;
    } else if (p.st === 'back') code = p.inv > 0 ? 'v' : 'r';
    else if (p.st === 'hit' || p.st === 'down') code = 'h';
    else if (p.st === 'guard' || p.st === 'blk') code = 'g';
    this.meter.push(code);
    if (this.meter.length > METER_LENGTH) this.meter.shift();
  }
}
