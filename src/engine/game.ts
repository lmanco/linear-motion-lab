import { phaseOf, type Move, type MoveId, type MoveTable } from '../data/moves';
import { updateDummy } from '../entities/dummy';
import { updatePlayer } from '../entities/player';
import type { Sfx } from './audio';
import {
  BACKSTEP, BODY_GAP, BUFFER_FRAMES, CANCEL_RECOVERY_FRACTION, GROUND_Y, HP_MAX,
  JUMP_VY, AIR_DRIFT, STAGE_L, STAGE_R, TP_MAX, TP_REGEN,
} from './constants';
import { hurtbox, overlaps, projectileBox } from './geometry';
import type { Input } from './input';
import type {
  Action, ActionKind, Aim, Combo, DamageNumber, Dummy, MeterCode, Options, Particle, Player, Projectile,
} from './types';

const METER_LENGTH = 120;

/** All battle state, advanced one 60 fps frame per update(). */
export class Game {
  p!: Player;
  d!: Dummy;
  /** Frames simulated, not counting hitstop. */
  frame = 0;
  /** Hitstop frames left: the whole battle freezes. */
  stop = 0;
  shake = 0;
  /** Arcane camera zoom frames left. */
  zoom = 0;
  buffered: Action | null = null;
  combo: Combo = { hits: 0, dmg: 0 };
  lastCombo: Combo | null = null;
  best = 0;
  comboShow = 0;
  message: { text: string; f: number } | null = null;
  particles: Particle[] = [];
  numbers: DamageNumber[] = [];
  projectiles: Projectile[] = [];
  meter: MeterCode[] = [];

  constructor(
    public moves: MoveTable,
    public opt: Options,
    public input: Input,
    public sfx: Sfx,
  ) {
    this.reset();
  }

  reset(): void {
    this.p = {
      x: 330, y: GROUND_Y, vx: 0, vy: 0, face: 1, air: false, flash: 0, sq: 0,
      st: 'free', mv: null, mf: 0, conf: false, last: -99, mid: 0, hp: HP_MAX, tp: TP_MAX, t: 0, inv: 0,
    };
    this.d = {
      x: 600, y: GROUND_Y, vx: 0, vy: 0, face: -1, air: false, flash: 0, sq: 0,
      st: 'idle', t: 0, cd: 0, hitP: false,
    };
    this.projectiles.length = 0;
    this.particles.length = 0;
    this.numbers.length = 0;
    this.combo = { hits: 0, dmg: 0 };
    this.stop = 0;
    this.zoom = 0;
    this.buffered = null;
  }

  note(text: string): void {
    this.message = { text, f: 70 };
  }

  /** Records a button press in the input buffer. */
  queue(act: ActionKind, dir: Aim = null): void {
    this.buffered = { act, dir, t: this.frame };
  }

  /** True while the current move can be cancelled into a higher tier (or its chain follow-up). */
  cancelOpen(): boolean {
    const p = this.p;
    const m = p.mv;
    if (p.st !== 'move' || !m || phaseOf(m, p.mf) === 's') return false;
    if (!(p.conf || this.opt.whiff)) return false;
    return p.mf <= m.s + m.a + Math.ceil(m.r * CANCEL_RECOVERY_FRACTION);
  }

  private pick(act: ActionKind, dir: Aim): MoveId {
    const air = this.p.air;
    if (act === 'atk') return air ? 'air1' : 'base1';
    if (act === 'arc') return 'storm';
    if (air) return dir === 'down' ? 'talon' : 'fang';
    return dir === 'up' ? 'gale' : dir === 'down' ? 'rush' : 'fang';
  }

  private startMove(m: Move): void {
    const p = this.p;
    const h = this.input.hdir();
    if (h) p.face = h > 0 ? 1 : -1;
    p.st = 'move';
    p.mv = m;
    p.mf = 0;
    p.conf = false;
    p.last = -99;
    p.mid++;
    p.tp -= m.tp;
    if (m.tier) this.sfx.play(m.tier === 2 ? 'arcane' : 'arte');
    if (m.tier === 2) {
      this.zoom = 44;
      this.note(m.name);
    }
  }

  /** Tries to perform a buffered action. Returns true when the action is used up. */
  private tryAct(a: Action): boolean {
    const p = this.p;
    const neutral = (p.st === 'free' || p.st === 'guard') && !p.air;
    if (a.act === 'jump') {
      if (!neutral) return false;
      p.st = 'free';
      p.vy = JUMP_VY;
      p.air = true;
      p.vx = this.input.hdir() * AIR_DRIFT;
      this.sfx.play('swing');
      return true;
    }
    if (a.act === 'back') {
      if (!neutral) return false;
      p.st = 'back';
      p.t = BACKSTEP.frames;
      p.inv = BACKSTEP.invuln;
      p.vx = -p.face * BACKSTEP.speed;
      this.sfx.play('swing');
      return true;
    }

    let id: MoveId;
    if (p.st === 'move') {
      if (!this.cancelOpen()) return false;
      const cur = p.mv!;
      if (a.act === 'atk') {
        if (!cur.next) return false;
        id = cur.next;
      } else {
        id = this.pick(a.act, a.dir);
        const t = this.moves[id];
        if (t.tier <= cur.tier) return false;
        if (t.tier === 2 && this.opt.arcReq && cur.tier !== 1) return false;
      }
    } else if (p.st === 'free' || p.st === 'guard') {
      id = this.pick(a.act, a.dir);
      if (this.moves[id].tier === 2 && this.opt.arcReq) {
        this.note('Arcane artes cancel from an arte');
        this.sfx.play('nope');
        return true;
      }
    } else {
      return false;
    }

    const m = this.moves[id];
    if (p.tp < m.tp) {
      this.note('Not enough TP');
      this.sfx.play('nope');
      return true;
    }
    this.startMove(m);
    return true;
  }

  /** Applies a hit (or a guarded hit) from move m to the dummy. */
  strike(m: Move, dir: number, fin: [number, number] | null, hx: number, hy: number, confirms: boolean): void {
    const d = this.d;
    const guarding = this.opt.mode === 'guard' && !d.air && (d.st === 'idle' || d.st === 'blk') && d.face === -dir;
    if (confirms) this.p.conf = true;

    if (guarding && !m.crush) {
      d.st = 'blk';
      d.t = Math.round(m.stun * 0.6);
      d.vx = dir * m.kx * 1.3;
      d.flash = 3;
      this.stop = 4;
      this.spark(hx, hy, '#7fd8ff', 6);
      this.sfx.play('block');
      this.note('Guarded');
      return;
    }
    if (guarding) this.note('Guard crush');

    let stun = m.stun;
    if (d.st === 'wind') {
      this.note('Counter hit');
      stun = Math.round(stun * 1.3);
    }
    if (d.st !== 'hit') this.combo = { hits: 0, dmg: 0 };
    this.combo.hits++;
    this.combo.dmg += m.dmg;

    d.st = 'hit';
    d.t = stun;
    const kx = fin ? fin[0] : m.kx;
    const ky = fin ? fin[1] : m.ky;
    d.vx = dir * kx;
    if (ky < 0) {
      d.vy = ky;
      d.air = true;
    } else if (d.air) {
      d.vy = Math.min(d.vy, -3.2);
    }
    d.face = dir > 0 ? -1 : 1;
    d.flash = 6;

    this.stop = Math.min(12, 4 + Math.round(m.dmg / 20));
    this.shake = Math.max(this.shake, m.tier === 2 ? 9 : 3 + m.dmg / 30);
    this.spark(hx, hy, m.tier === 2 ? '#ff4d7e' : m.tier ? '#ffcf5a' : '#ffffff', 10 + m.tier * 5);
    this.numbers.push({ x: d.x + (Math.random() * 24 - 12), y: d.y - 108, v: m.dmg, t: 42 });
    this.sfx.play('hit', m.tier ? 1.3 : 1);
  }

  endCombo(): void {
    if (this.combo.hits > 0) {
      this.lastCombo = { ...this.combo };
      this.best = Math.max(this.best, this.combo.dmg);
      this.comboShow = 100;
    }
    this.combo = { hits: 0, dmg: 0 };
  }

  spark(x: number, y: number, c: string, n: number): void {
    for (let i = 0; i < n; i++) {
      const a = Math.random() * Math.PI * 2;
      const s = 3 + Math.random() * 7;
      this.particles.push({ x, y, vx: Math.cos(a) * s, vy: Math.sin(a) * s, l: 16 + Math.random() * 8, ml: 24, c });
    }
    this.particles.push({ ring: true, x, y, vx: 0, vy: 0, r: 8, l: 14, ml: 14, c });
  }

  dust(x: number): void {
    for (let i = 0; i < 10; i++)
      this.particles.push({ x: x + (Math.random() - 0.5) * 50, y: GROUND_Y - 2, vx: (Math.random() - 0.5) * 4, vy: -Math.random() * 2.5, l: 20, ml: 20, c: '#8d84a0' });
  }

  update(): void {
    if (this.stop > 0) {
      this.stop--;
      this.shake *= 0.9;
      return;
    }
    this.frame++;
    if (this.buffered && this.frame - this.buffered.t > BUFFER_FRAMES) this.buffered = null;
    if (this.buffered && this.tryAct(this.buffered)) this.buffered = null;

    updatePlayer(this);
    updateDummy(this);
    this.updateProjectiles();
    this.separate();
    this.updateEffects();
    this.pushMeter();

    if (this.p.st !== 'move') this.p.tp = Math.min(TP_MAX, this.p.tp + TP_REGEN);
    if (this.zoom > 0) this.zoom--;
    if (this.message && --this.message.f <= 0) this.message = null;
    if (this.comboShow > 0) this.comboShow--;
    this.shake *= 0.85;
  }

  private updateProjectiles(): void {
    const d = this.d;
    for (let i = this.projectiles.length - 1; i >= 0; i--) {
      const q = this.projectiles[i];
      q.x += q.vx;
      q.life--;
      if (!q.hit && d.st !== 'down' && overlaps(projectileBox(q.x, q.y), hurtbox(d))) {
        q.hit = true;
        q.life = 0;
        this.strike(q.move, Math.sign(q.vx), null, q.x, q.y, q.mid === this.p.mid);
      }
      if (q.life <= 0 || q.x < STAGE_L - 40 || q.x > STAGE_R + 40) this.projectiles.splice(i, 1);
    }
  }

  /** Keeps grounded bodies from overlapping and both inside the stage. */
  private separate(): void {
    const { p, d } = this;
    const clampD = (x: number) => Math.max(STAGE_L + 22, Math.min(STAGE_R - 22, x));
    d.x = clampD(d.x);
    if (!p.air && !d.air && d.st !== 'down') {
      const dx = d.x - p.x;
      const s = dx >= 0 ? 1 : -1;
      const o = BODY_GAP - Math.abs(dx);
      if (o > 0) {
        d.x = clampD(d.x + (s * o) / 2);
        p.x = d.x - s * BODY_GAP;
      }
    }
    p.x = Math.max(STAGE_L + 20, Math.min(STAGE_R - 20, p.x));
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

  private pushMeter(): void {
    const p = this.p;
    let code: MeterCode = 'i';
    if (p.st === 'move' && p.mv) {
      const ph = phaseOf(p.mv, p.mf);
      code = ph === 'r' ? (this.cancelOpen() ? 'c' : 'r') : ph;
    } else if (p.st === 'back') code = p.inv > 0 ? 'v' : 'r';
    else if (p.st === 'hit') code = 'h';
    else if (p.st === 'guard') code = 'g';
    this.meter.push(code);
    if (this.meter.length > METER_LENGTH) this.meter.shift();
  }
}
