import type { Battle } from '../battle/battle';
import type { Fighter } from '../battle/fighter';
import { phaseOf } from '../data/moves';
import { GROUND_Y, H, STAGE_L, STAGE_R, W } from '../engine/constants';
import { hitbox, hurtbox, projectileBox } from '../engine/geometry';
import type { Body, MeterCode } from '../engine/types';

const FONT = '"Saira Semi Condensed", sans-serif';
const SCALE = 2;

export const METER_COLORS: Record<MeterCode, string> = {
  i: '#3a3449', s: '#3fcf9b', a: '#ff4d7e', r: '#7c85ff', c: '#ffcf5a', v: '#ffffff', h: '#f08a5d', g: '#7fd8ff',
};

/** Canvas angle for a swing angle, mirrored by facing. */
const mirror = (a: number, face: number) => (face > 0 ? a : Math.PI - a);

/**
 * Draws the arena, both fighters, effects and HUD. Everything here is
 * placeholder art made of shapes: swap fighter() and blade() for sprites later.
 */
export class Renderer {
  private ctx: CanvasRenderingContext2D;
  private camZ = 1;
  private camX = W / 2;
  private camY = 300;

  constructor(canvas: HTMLCanvasElement) {
    canvas.width = W * SCALE;
    canvas.height = H * SCALE;
    this.ctx = canvas.getContext('2d')!;
  }

  draw(g: Battle): void {
    const cx = this.ctx;
    const z = g.zoom > 0 ? g.zoomOn : null;
    this.camZ += ((z ? 1.12 : 1) - this.camZ) * 0.12;
    this.camX += ((z ? z.x : W / 2) - this.camX) * 0.12;
    this.camY += ((z ? z.y - 70 : 300) - this.camY) * 0.12;

    cx.setTransform(SCALE, 0, 0, SCALE, 0, 0);
    cx.fillStyle = '#14111b';
    cx.fillRect(0, 0, W, H);

    cx.save();
    const sh = g.shake > 0.4 ? g.shake : 0;
    cx.translate((Math.random() - 0.5) * sh * 2, (Math.random() - 0.5) * sh * 2);
    cx.translate(this.camX, this.camY);
    cx.scale(this.camZ, this.camZ);
    cx.translate(-this.camX, -this.camY);

    this.stage();
    for (const f of g.fighters) this.shadow(f);
    // Enemies behind, then projectiles, then the party, the controlled fighter on top.
    const order = [...g.fighters].sort((a, b) => rank(g, a) - rank(g, b));
    for (const f of order) {
      if (f.team === 'enemy') this.drawFighter(f);
    }
    this.drawProjectiles(g);
    for (const f of order) {
      if (f.team === 'party') this.drawFighter(f);
    }
    this.drawParticles(g);
    this.drawNumbers(g);
    if (g.opt.box) this.drawBoxes(g);
    cx.restore();

    this.hud(g);
  }

  private stage(): void {
    const cx = this.ctx;
    const wall = cx.createLinearGradient(0, 0, 0, GROUND_Y);
    wall.addColorStop(0, '#1a1622');
    wall.addColorStop(1, '#262033');
    cx.fillStyle = wall;
    cx.fillRect(-80, -80, W + 160, GROUND_Y + 80);

    cx.lineWidth = 1;
    for (let x = 0; x <= W; x += 40) {
      cx.strokeStyle = x % 160 === 0 ? 'rgba(255,255,255,.07)' : 'rgba(255,255,255,.03)';
      cx.beginPath();
      cx.moveTo(x + 0.5, -80);
      cx.lineTo(x + 0.5, GROUND_Y);
      cx.stroke();
    }
    for (let y = GROUND_Y; y > -80; y -= 40) {
      cx.strokeStyle = (GROUND_Y - y) % 160 === 0 ? 'rgba(255,255,255,.07)' : 'rgba(255,255,255,.03)';
      cx.beginPath();
      cx.moveTo(-80, y + 0.5);
      cx.lineTo(W + 80, y + 0.5);
      cx.stroke();
    }
    cx.fillStyle = '#100d16';
    cx.fillRect(-80, GROUND_Y, W + 160, H);
    cx.fillStyle = '#4a4160';
    cx.fillRect(-80, GROUND_Y, W + 160, 2);
    cx.strokeStyle = '#3a3349';
    for (let x = STAGE_L; x <= STAGE_R; x += 40) {
      cx.beginPath();
      cx.moveTo(x + 0.5, GROUND_Y + 6);
      cx.lineTo(x + 0.5, GROUND_Y + ((x - STAGE_L) % 160 === 0 ? 20 : 12));
      cx.stroke();
    }
    cx.fillStyle = 'rgba(255,255,255,.05)';
    cx.fillRect(STAGE_L - 3, 0, 3, GROUND_Y);
    cx.fillRect(STAGE_R, 0, 3, GROUND_Y);
    if (this.camZ > 1.01) {
      cx.fillStyle = `rgba(8,5,14,${(this.camZ - 1) * 4})`;
      cx.fillRect(-80, -80, W + 160, H + 160);
    }
  }

  private shadow(e: Body): void {
    const cx = this.ctx;
    const k = Math.max(0.35, 1 - (GROUND_Y - e.y) / 300);
    cx.fillStyle = 'rgba(0,0,0,.45)';
    cx.beginPath();
    cx.ellipse(e.x, GROUND_Y + 3, 30 * k, 7 * k, 0, 0, Math.PI * 2);
    cx.fill();
  }

  private roundRect(x: number, y: number, w: number, h: number, r: number): void {
    const cx = this.ctx;
    cx.beginPath();
    if (cx.roundRect) cx.roundRect(x, y, w, h, r);
    else cx.rect(x, y, w, h);
  }

  /** A capsule body with a head and an eye that shows facing. */
  private fighter(e: Body, down: boolean, light: string, dark: string, lean: number, alpha = 1): void {
    const cx = this.ctx;
    cx.save();
    cx.translate(e.x, e.y);
    if (down) {
      cx.translate(0, -21);
      cx.rotate((-e.face * Math.PI) / 2);
    } else cx.rotate(lean);
    cx.globalAlpha = alpha;
    const w = 40 + e.sq;
    const h = 62 - e.sq;
    const grad = cx.createLinearGradient(-w / 2, -h, w / 2, 0);
    grad.addColorStop(0, light);
    grad.addColorStop(1, dark);
    cx.fillStyle = grad;
    this.roundRect(-w / 2, -h, w, h, w / 2);
    cx.fill();
    cx.beginPath();
    cx.arc(0, -h - 17, 15, 0, Math.PI * 2);
    cx.fill();
    cx.strokeStyle = 'rgba(255,255,255,.35)';
    cx.lineWidth = 2;
    cx.beginPath();
    cx.arc(0, -h - 17, 13, 3.6, 4.9);
    cx.stroke();
    cx.fillStyle = '#fff';
    cx.fillRect(e.face > 0 ? 3 : -11, -h - 20, 8, 4);
    if (e.flash) {
      cx.fillStyle = 'rgba(255,255,255,.85)';
      this.roundRect(-w / 2, -h, w, h, w / 2);
      cx.fill();
      cx.beginPath();
      cx.arc(0, -h - 17, 15, 0, Math.PI * 2);
      cx.fill();
    }
    cx.restore();
  }

  /** A weapon line from the hand, with an optional swing trail (1 = arc, 2 = full circle). */
  private blade(x: number, y: number, face: number, a: number, len: number, color: string, trail: 0 | 1 | 2, a0: number, trailColor: string): void {
    const cx = this.ctx;
    cx.save();
    cx.lineCap = 'round';
    if (trail) {
      cx.strokeStyle = trailColor;
      cx.lineWidth = 14;
      cx.globalAlpha = 0.45;
      cx.beginPath();
      if (trail === 2) cx.arc(x, y, len, 0, Math.PI * 2);
      else {
        const s = mirror(a0, face);
        const e = mirror(a, face);
        cx.arc(x, y, len * 0.92, s, e, e < s);
      }
      cx.stroke();
      cx.globalAlpha = 1;
    }
    cx.strokeStyle = color;
    cx.lineWidth = 5;
    cx.beginPath();
    cx.moveTo(x, y);
    cx.lineTo(x + Math.cos(a) * len * face, y + Math.sin(a) * len);
    cx.stroke();
    cx.restore();
  }

  private drawProjectiles(g: Battle): void {
    const cx = this.ctx;
    for (const q of g.projectiles) {
      const f = Math.sign(q.vx);
      cx.save();
      cx.lineCap = 'round';
      cx.strokeStyle = '#ffcf5a';
      cx.lineWidth = 6;
      cx.beginPath();
      cx.arc(q.x - f * 10, q.y, 22, f > 0 ? -1.1 : Math.PI - 1.1, f > 0 ? 1.1 : Math.PI + 1.1, f < 0);
      cx.stroke();
      cx.globalAlpha = 0.35;
      cx.lineWidth = 12;
      cx.beginPath();
      cx.moveTo(q.x - f * 16, q.y);
      cx.lineTo(q.x - f * 70, q.y);
      cx.stroke();
      cx.restore();
    }
  }

  /** Weapon angle for a sword look, from the move's swing arc. */
  private swordAngle(f: Fighter): number {
    const m = f.mv;
    if (f.st === 'move' && m) {
      const sw = m.sw ?? [-1.4, 0.8];
      const t = f.mf;
      if (m.spin && t > m.s) return -1.4 + (t - m.s) * 0.9;
      if (t <= m.s) return sw[0] - 0.7 * (t / m.s);
      if (t <= m.s + m.a) return sw[0] + (sw[1] - sw[0]) * ((t - m.s) / m.a);
      return sw[1];
    }
    return f.st === 'guard' || f.st === 'blk' ? -1.2 : f.st === 'hit' ? 1.4 : 0.9;
  }

  /** Weapon angle for a club look: a big overhead wind-up, then a chop. */
  private clubAngle(f: Fighter): number {
    const m = f.mv;
    if (f.st === 'move' && m) {
      if (f.mf <= m.s) return 0.9 - 3.1 * (f.mf / m.s);
      if (f.mf <= m.s + m.a) return -2.2 + 3.1 * ((f.mf - m.s) / m.a);
    }
    return 0.9;
  }

  private drawFighter(f: Fighter): void {
    const cx = this.ctx;
    const look = f.char.look;
    const m = f.st === 'move' ? f.mv : null;
    const ph = m ? phaseOf(m, f.mf) : null;
    const club = look.weapon === 'club';
    const lean = f.st === 'hit'
      ? f.face * (club ? -0.18 : -0.2)
      : ph === 's' ? f.face * (club ? -0.12 : -0.08)
      : ph === 'a' ? f.face * (club ? 0.15 : 0.12)
      : ph === 'r' && club ? f.face * 0.15 : 0;
    if (f.st === 'guard' || f.st === 'blk') {
      cx.save();
      cx.strokeStyle = '#7fd8ff';
      cx.lineWidth = 4;
      cx.globalAlpha = 0.8;
      cx.beginPath();
      const c = mirror(0, f.face);
      cx.arc(f.x + f.face * 6, f.y - 52, 48, c - 0.9, c + 0.9);
      cx.stroke();
      cx.restore();
    }
    const down = f.st === 'down';
    this.fighter(f, down, look.light, look.dark, lean, f.inv > 0 ? 0.5 : 1);
    if (!down) {
      const trailColor = m?.tier === 2 ? '#ff4d7e' : m?.tier ? '#ffcf5a' : club ? (look.spark ?? '#ffffff') : '#ffffff';
      const trail = ph === 'a' && m ? (m.spin ? 2 : 1) : 0;
      const a = club ? this.clubAngle(f) : this.swordAngle(f);
      const a0 = club ? -2.2 : m?.sw?.[0] ?? -1.4;
      this.blade(f.x + f.face * 14, f.y - 44, f.face, a, look.reach, look.blade, trail, a0, trailColor);
    }
    // Wind-up warning over enemies.
    if (f.team === 'enemy' && ph === 's') {
      cx.fillStyle = '#ff4d7e';
      cx.font = `700 30px ${FONT}`;
      cx.textAlign = 'center';
      cx.fillText('!', f.x, f.y - 118);
    }
  }

  private drawParticles(g: Battle): void {
    const cx = this.ctx;
    cx.lineWidth = 3;
    for (const q of g.particles) {
      cx.globalAlpha = Math.max(0, q.l / q.ml);
      cx.strokeStyle = q.c;
      cx.beginPath();
      if (q.ring) cx.arc(q.x, q.y, q.r ?? 0, 0, Math.PI * 2);
      else {
        cx.moveTo(q.x, q.y);
        cx.lineTo(q.x - q.vx * 2.2, q.y - q.vy * 2.2);
      }
      cx.stroke();
    }
    cx.globalAlpha = 1;
  }

  private drawNumbers(g: Battle): void {
    const cx = this.ctx;
    cx.textAlign = 'center';
    cx.font = `700 24px ${FONT}`;
    cx.lineWidth = 4;
    cx.strokeStyle = '#14111b';
    for (const n of g.numbers) {
      cx.globalAlpha = Math.min(1, n.t / 20);
      cx.strokeText(String(n.v), n.x, n.y);
      cx.fillStyle = n.c ?? '#fff';
      cx.fillText(String(n.v), n.x, n.y);
    }
    cx.globalAlpha = 1;
  }

  private drawBoxes(g: Battle): void {
    const cx = this.ctx;
    cx.lineWidth = 1.5;
    for (const f of g.fighters) {
      const hb = hurtbox(f, f.char.body, f.st === 'down');
      cx.strokeStyle = f.inv > 0 ? '#ffffff' : '#3fcf9b';
      cx.strokeRect(hb.x, hb.y, hb.w, hb.h);
    }
    for (const f of g.fighters) {
      const m = f.st === 'move' ? f.mv : null;
      if (!m || phaseOf(m, f.mf) !== 'a') continue;
      const b = hitbox(f, m);
      if (!b) continue;
      const party = f.team === 'party';
      cx.fillStyle = party ? 'rgba(255,77,126,.3)' : 'rgba(240,138,93,.35)';
      cx.fillRect(b.x, b.y, b.w, b.h);
      cx.strokeStyle = party ? '#ff4d7e' : '#f08a5d';
      cx.strokeRect(b.x, b.y, b.w, b.h);
    }
    cx.strokeStyle = '#ff4d7e';
    for (const q of g.projectiles) {
      const b = projectileBox(q.x, q.y);
      cx.strokeRect(b.x, b.y, b.w, b.h);
    }
  }

  private hud(g: Battle): void {
    const cx = this.ctx;
    const p = g.controlled;
    cx.textAlign = 'left';
    cx.font = `700 18px ${FONT}`;
    cx.fillStyle = '#eee9f3';
    cx.fillText(p.name, 24, 26);
    cx.font = `600 15px ${FONT}`;
    const bar = (y: number, label: string, v: number, color: string) => {
      cx.fillStyle = '#a69fb5';
      cx.fillText(label, 24, y + 11);
      cx.fillStyle = '#2a2435';
      this.roundRect(58, y, 220, 12, 6);
      cx.fill();
      cx.fillStyle = color;
      this.roundRect(58, y, 220 * Math.max(0, v), 12, 6);
      cx.fill();
    };
    bar(36, 'HP', p.hp / p.char.stats.hp, '#64b5ff');
    bar(56, 'TP', p.tp / p.char.stats.tp, '#ffcf5a');

    const live = g.combo.hits > 0 && g.fighters.some((f) => f.team === 'enemy' && f.st === 'hit');
    const shown = live ? g.combo : g.comboShow > 0 ? g.lastCombo : null;
    if (shown) {
      cx.globalAlpha = live ? 1 : Math.min(1, g.comboShow / 40);
      cx.textAlign = 'right';
      cx.font = `700 48px ${FONT}`;
      cx.fillStyle = '#fff';
      cx.fillText(String(shown.hits), W - 92, 62);
      cx.font = `700 24px ${FONT}`;
      cx.fillStyle = '#ff4d7e';
      cx.fillText('Hits', W - 28, 62);
      cx.font = `600 16px ${FONT}`;
      cx.fillStyle = '#d8d0e4';
      cx.fillText(`${shown.dmg} damage`, W - 28, 84);
      cx.globalAlpha = 1;
    }
    if (g.message) {
      cx.globalAlpha = Math.min(1, g.message.f / 15);
      cx.textAlign = 'center';
      cx.font = `700 22px ${FONT}`;
      cx.fillStyle = '#ffcf5a';
      cx.fillText(g.message.text, W / 2, 48);
      cx.globalAlpha = 1;
    }
    cx.textAlign = 'left';
    cx.font = `600 14px ${FONT}`;
    cx.fillStyle = '#a69fb5';
    cx.fillText('Frame meter', 24, H - 30);
    g.meter.forEach((code, i) => {
      cx.fillStyle = METER_COLORS[code];
      cx.fillRect(110 + i * 7, H - 41, 6, 14);
    });
  }
}

/** Draw order inside a team: the controlled fighter last, so on top. */
const rank = (g: Battle, f: Fighter): number => (f === g.controlled ? 1 : 0);
