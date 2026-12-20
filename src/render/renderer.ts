import type { Battle } from '../battle/battle';
import { alive, type Fighter } from '../battle/fighter';
import { castOf, leadOf, phaseOf, projOf } from '../data/moves';
import { feel } from '../engine/feel';
import { CALLOUT_FRAMES, CALLOUT_POP, GROUND_Y, H, KO_FADE, PARTY_KO_ALPHA, W } from '../engine/constants';
import { hitbox, hurtbox, projectileBox } from '../engine/geometry';
import type { Body, MeterCode } from '../engine/types';

const FONT = '"Saira Semi Condensed", sans-serif';
const SCALE = 2;
/** The body size the capsule art is drawn at; other sizes scale it. */
const BASE_BODY = { w: 42, h: 94 };
/** How far past the walls the camera may show. */
const CAM_EDGE = 40;

export const METER_COLORS: Record<MeterCode, string> = {
  i: '#3a3449', s: '#3fcf9b', k: '#b68cff', a: '#ff4d7e', r: '#7c85ff', c: '#ffcf5a', v: '#ffffff', h: '#f08a5d', g: '#7fd8ff',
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
  /** Horizontal scroll: the left edge of the view in arena pixels. */
  private scrollX: number | null = null;
  /** The shake offset, and the battle tick it was rolled on: it holds still while the battle waits (menu, target pick, pause). */
  private shakeAt = -1;
  private shakeX = 0;
  private shakeY = 0;

  constructor(canvas: HTMLCanvasElement) {
    canvas.width = W * SCALE;
    canvas.height = H * SCALE;
    this.ctx = canvas.getContext('2d')!;
  }

  /** letterOf gives each party member's control-mode label for its HUD panel. */
  draw(g: Battle, letterOf: (f: Fighter) => string = () => ''): void {
    const cx = this.ctx;
    // Follow the players' characters (the middle of them) on stages wider than the screen.
    const lo = g.stage.l - CAM_EDGE;
    const hi = g.stage.r + CAM_EDGE - W;
    const xs = players(g).map((f) => f.x);
    const mid = xs.length ? (Math.min(...xs) + Math.max(...xs)) / 2 : g.controlled.x;
    const want = hi <= lo ? (lo + hi) / 2 : Math.max(lo, Math.min(hi, mid - W / 2));
    this.scrollX = this.scrollX === null || g.frame === 0 ? want : this.scrollX + (want - this.scrollX) * 0.15;
    const sx = this.scrollX;
    const z = g.zoom > 0 ? g.zoomOn : null;
    this.camZ += ((z ? 1.12 : 1) - this.camZ) * 0.12;
    this.camX += ((z ? z.x : sx + W / 2) - this.camX) * 0.12;
    this.camY += ((z ? z.y - 70 : 300) - this.camY) * 0.12;

    cx.setTransform(SCALE, 0, 0, SCALE, 0, 0);
    cx.fillStyle = '#14111b';
    cx.fillRect(0, 0, W, H);

    cx.save();
    if (g.ticks !== this.shakeAt) {
      this.shakeAt = g.ticks;
      const sh = g.shake > 0.4 ? g.shake : 0;
      this.shakeX = (Math.random() - 0.5) * sh * 2;
      this.shakeY = (Math.random() - 0.5) * sh * 2;
    }
    cx.translate(this.shakeX, this.shakeY);
    cx.translate(-sx, 0);
    cx.translate(this.camX, this.camY);
    cx.scale(this.camZ, this.camZ);
    cx.translate(-this.camX, -this.camY);

    this.stage(g, sx);
    for (const f of g.fighters) this.shadow(f, f.char.body.w / BASE_BODY.w, koAlpha(f));
    this.drawEffects(g);
    for (const f of g.fighters) this.castCircle(f);
    // Enemies behind, then projectiles, then the party, the controlled fighter on top.
    const order = [...g.fighters].sort((a, b) => rank(g, a) - rank(g, b));
    for (const f of order) {
      if (f.team === 'enemy') this.drawFighter(f);
    }
    this.drawProjectiles(g);
    for (const f of order) {
      if (f.team === 'party') this.drawFighter(f);
    }
    if (g.opt.castBar) for (const f of g.fighters) this.castBar(f);
    this.drawMarkers(g);
    this.drawParticles(g);
    this.drawNumbers(g);
    if (g.opt.box) this.drawBoxes(g);
    cx.restore();

    this.hud(g, letterOf);
  }

  private stage(g: Battle, sx: number): void {
    const cx = this.ctx;
    const { l, r } = g.stage;
    // Everything the view (plus zoom and shake slack) can show.
    const x0 = Math.floor((sx - 80) / 160) * 160;
    const x1 = sx + W + 80;
    const wall = cx.createLinearGradient(0, 0, 0, GROUND_Y);
    wall.addColorStop(0, '#1a1622');
    wall.addColorStop(1, '#262033');
    cx.fillStyle = wall;
    cx.fillRect(x0, -80, x1 - x0, GROUND_Y + 80);

    cx.lineWidth = 1;
    for (let x = x0; x <= x1; x += 40) {
      cx.strokeStyle = x % 160 === 0 ? 'rgba(255,255,255,.07)' : 'rgba(255,255,255,.03)';
      cx.beginPath();
      cx.moveTo(x + 0.5, -80);
      cx.lineTo(x + 0.5, GROUND_Y);
      cx.stroke();
    }
    for (let y = GROUND_Y; y > -80; y -= 40) {
      cx.strokeStyle = (GROUND_Y - y) % 160 === 0 ? 'rgba(255,255,255,.07)' : 'rgba(255,255,255,.03)';
      cx.beginPath();
      cx.moveTo(x0, y + 0.5);
      cx.lineTo(x1, y + 0.5);
      cx.stroke();
    }
    cx.fillStyle = '#100d16';
    cx.fillRect(x0, GROUND_Y, x1 - x0, H);
    cx.fillStyle = '#4a4160';
    cx.fillRect(x0, GROUND_Y, x1 - x0, 2);
    cx.strokeStyle = '#3a3349';
    for (let x = l; x <= r; x += 40) {
      if (x < x0 || x > x1) continue;
      cx.beginPath();
      cx.moveTo(x + 0.5, GROUND_Y + 6);
      cx.lineTo(x + 0.5, GROUND_Y + ((x - l) % 160 === 0 ? 20 : 12));
      cx.stroke();
    }
    cx.fillStyle = 'rgba(255,255,255,.05)';
    cx.fillRect(l - 3, 0, 3, GROUND_Y);
    cx.fillRect(r, 0, 3, GROUND_Y);
    if (this.camZ > 1.01) {
      cx.fillStyle = `rgba(8,5,14,${(this.camZ - 1) * 4})`;
      cx.fillRect(x0, -80, x1 - x0, H + 160);
    }
  }

  private shadow(e: Body, size = 1, alpha = 1): void {
    const cx = this.ctx;
    const k = Math.max(0.35, 1 - (GROUND_Y - e.y) / 300);
    cx.fillStyle = `rgba(0,0,0,${0.45 * alpha})`;
    cx.beginPath();
    cx.ellipse(e.x, GROUND_Y + 3, 30 * k * size, 7 * k, 0, 0, Math.PI * 2);
    cx.fill();
  }

  private roundRect(x: number, y: number, w: number, h: number, r: number): void {
    const cx = this.ctx;
    cx.beginPath();
    if (cx.roundRect) cx.roundRect(x, y, w, h, r);
    else cx.rect(x, y, w, h);
  }

  /** A capsule body with a head and an eye that shows facing. */
  private fighter(e: Body, down: boolean, light: string, dark: string, lean: number, alpha = 1, kw = 1, kh = 1): void {
    const cx = this.ctx;
    cx.save();
    cx.translate(e.x, e.y);
    if (down) {
      cx.translate(0, -21 * kw);
      cx.rotate((-e.face * Math.PI) / 2);
    } else cx.rotate(lean);
    cx.scale(kw, kh);
    cx.globalAlpha = alpha;
    // Landing squash, stepped like poses.
    const sq = feel.pose > 1 ? Math.min(e.sq > 0 ? 7 : 0, Math.ceil(e.sq / feel.pose) * feel.pose) : e.sq;
    const w = 40 + sq;
    const h = 62 - sq;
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
      if (q.kind === 'orb') {
        this.orb(q.x, q.y, q.team === 'enemy' ? '#ff8fc4' : q.move.tier === 2 ? '#ff4d7e' : '#ffb35a');
        continue;
      }
      if (q.kind === 'arrow') {
        this.arrow(q.x, q.y, q.vx, q.vy, q.move.tier === 2 ? '#ff4d7e' : q.move.tier ? '#ffcf5a' : '#f7ecd0');
        continue;
      }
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

  /** A spell bolt: a glowing ball. */
  private orb(x: number, y: number, color: string): void {
    const cx = this.ctx;
    cx.save();
    const g = cx.createRadialGradient(x, y, 2, x, y, 20);
    g.addColorStop(0, '#ffffff');
    g.addColorStop(0.35, color);
    g.addColorStop(1, 'rgba(0,0,0,0)');
    cx.fillStyle = g;
    cx.beginPath();
    cx.arc(x, y, 20, 0, Math.PI * 2);
    cx.fill();
    cx.restore();
  }

  /** Spell colours: damage by side, heals green, buffs gold. */
  private effectColor(g: Battle, owner: number, action: 'damage' | 'heal' | 'buff', tier: number): string {
    if (action === 'heal') return '#7dffa8';
    if (action === 'buff') return '#ffcf5a';
    if (g.byUid(owner)?.team === 'enemy') return '#ff8fc4';
    return tier === 2 ? '#ff4d7e' : '#8fd8ff';
  }

  /** Spell areas: a ring on the ground (brighter on each pulse); single spells: a short column of light. */
  private drawEffects(g: Battle): void {
    const cx = this.ctx;
    for (const fx of g.effects) {
      const c = this.effectColor(g, fx.owner, fx.def.action, fx.move.tier);
      const fade = Math.min(1, fx.life / 10);
      cx.save();
      if (fx.def.shape === 'single') {
        cx.globalAlpha = 0.5 * fade;
        const grad = cx.createLinearGradient(0, GROUND_Y - 160, 0, GROUND_Y);
        grad.addColorStop(0, 'rgba(0,0,0,0)');
        grad.addColorStop(1, c);
        cx.fillStyle = grad;
        cx.fillRect(fx.x - fx.radius / 2, GROUND_Y - 160, fx.radius, 160);
        cx.restore();
        continue;
      }
      // Just pulsed: flash.
      const flash = fx.def.every && fx.next >= (fx.def.every ?? 0) - 4 ? 1 : fx.pulses === 0 && fx.max - fx.life < 6 ? 1 : 0;
      cx.globalAlpha = (0.14 + 0.2 * flash) * fade;
      cx.fillStyle = c;
      cx.beginPath();
      cx.ellipse(fx.x, GROUND_Y, fx.radius, fx.radius * 0.22, 0, 0, Math.PI * 2);
      cx.fill();
      cx.globalAlpha = (0.6 + 0.4 * flash) * fade;
      cx.strokeStyle = c;
      cx.lineWidth = 2;
      cx.stroke();
      cx.restore();
    }
  }

  /** Casting: a ring under the caster that closes in as the cast completes. */
  private castCircle(f: Fighter): void {
    const m = f.st === 'move' ? f.mv : null;
    if (!m?.cast || phaseOf(m, f.mf) !== 'k') return;
    const cx = this.ctx;
    const p = (f.mf - m.s) / castOf(m);
    const r = f.char.body.w * (1.9 - 0.6 * p);
    cx.save();
    cx.strokeStyle = f.team === 'enemy' ? '#ff8fc4' : m.tier === 2 ? '#ff4d7e' : '#b68cff';
    cx.lineWidth = 2.5;
    cx.globalAlpha = 0.85;
    cx.beginPath();
    cx.ellipse(f.x, f.y, r, r * 0.24, 0, 0, Math.PI * 2);
    cx.stroke();
    cx.setLineDash([6, 6]);
    cx.lineDashOffset = -f.mf;
    cx.beginPath();
    cx.ellipse(f.x, f.y, r * 0.7, r * 0.17, 0, 0, Math.PI * 2);
    cx.stroke();
    cx.restore();
  }

  /** Casting: a bar over the caster's head filling up to the release. */
  private castBar(f: Fighter): void {
    const m = f.st === 'move' ? f.mv : null;
    if (!m?.cast || phaseOf(m, f.mf) !== 'k') return;
    const cx = this.ctx;
    const p = (f.mf - m.s) / (leadOf(m) - m.s);
    const w = 48;
    const y = this.overhead(f) - 12;
    cx.save();
    cx.fillStyle = '#2a2435';
    this.roundRect(f.x - w / 2, y, w, 5, 2.5);
    cx.fill();
    cx.fillStyle = f.team === 'enemy' ? '#ff8fc4' : '#b68cff';
    this.roundRect(f.x - w / 2, y, w * p, 5, 2.5);
    cx.fill();
    cx.restore();
  }

  /** An arrow pointing along its flight, with a faint streak behind it. */
  private arrow(x: number, y: number, vx: number, vy: number, color: string): void {
    const cx = this.ctx;
    const a = Math.atan2(vy, vx);
    const dx = Math.cos(a);
    const dy = Math.sin(a);
    cx.save();
    cx.lineCap = 'round';
    cx.strokeStyle = color;
    cx.globalAlpha = 0.25;
    cx.lineWidth = 6;
    cx.beginPath();
    cx.moveTo(x - dx * 18, y - dy * 18);
    cx.lineTo(x - dx * 48, y - dy * 48);
    cx.stroke();
    cx.globalAlpha = 1;
    cx.lineWidth = 3;
    cx.beginPath();
    cx.moveTo(x + dx * 14, y + dy * 14);
    cx.lineTo(x - dx * 18, y - dy * 18);
    cx.stroke();
    cx.fillStyle = color;
    cx.beginPath();
    cx.moveTo(x + dx * 20, y + dy * 20);
    cx.lineTo(x + dx * 10 - dy * 5, y + dy * 10 + dx * 5);
    cx.lineTo(x + dx * 10 + dy * 5, y + dy * 10 - dx * 5);
    cx.closePath();
    cx.fill();
    cx.restore();
  }

  /**
   * A bow look: held out along the shot's aim (its flight angle; up for rain),
   * string drawn back during startup. Other moves hold it by the side.
   */
  private bow(f: Fighter, kw: number, kh: number): void {
    const cx = this.ctx;
    const look = f.char.look;
    const m = f.st === 'move' ? f.mv : null;
    const p = m ? projOf(m) : undefined;
    let a = 0.9;
    let draw = 0;
    if (m && p) {
      a = p.rain ? -1.15 : Math.atan2(p.vy ?? 0, p.speed);
      const pf = this.poseFrame(f);
      draw = pf <= m.s ? pf / m.s : 0;
    } else if (m) a = m.sw?.[0] ?? 0.9;
    else if (f.st === 'guard' || f.st === 'blk') a = -1.2;
    const hx = f.x + f.face * 18 * kw;
    const hy = f.y - 54 * kh;
    // The bow's centre, an arm's length out along the aim (mirrored by facing).
    const ux = Math.cos(a) * f.face;
    const uy = Math.sin(a);
    const bx = hx + ux * 10;
    const by = hy + uy * 10;
    const half = look.reach / 2;
    // Bow limbs run across the aim.
    const px = -uy;
    const py = ux;
    const tipA = [bx + px * half - ux * 6, by + py * half - uy * 6];
    const tipB = [bx - px * half - ux * 6, by - py * half - uy * 6];
    cx.save();
    cx.lineCap = 'round';
    cx.strokeStyle = look.dark;
    cx.lineWidth = 5;
    cx.beginPath();
    cx.moveTo(tipA[0], tipA[1]);
    cx.quadraticCurveTo(bx + ux * 14, by + uy * 14, tipB[0], tipB[1]);
    cx.stroke();
    // String, pulled back while drawing.
    const sx = bx - ux * (6 + 18 * draw);
    const sy = by - uy * (6 + 18 * draw);
    cx.strokeStyle = look.blade;
    cx.lineWidth = 1.5;
    cx.beginPath();
    cx.moveTo(tipA[0], tipA[1]);
    cx.lineTo(sx, sy);
    cx.lineTo(tipB[0], tipB[1]);
    cx.stroke();
    if (draw > 0) {
      cx.strokeStyle = look.blade;
      cx.lineWidth = 2.5;
      cx.beginPath();
      cx.moveTo(sx, sy);
      cx.lineTo(bx + ux * 18, by + uy * 18);
      cx.stroke();
    }
    cx.restore();
  }

  /** A fist look: the lead fist punches out along the move's angle (`sw[0]`) during active frames. */
  private fist(f: Fighter, kw: number, kh: number, trailColor: string, active: boolean): void {
    const cx = this.ctx;
    const m = f.st === 'move' ? f.mv : null;
    const reach = f.char.look.reach;
    let a = 0.5;
    let ext = 0.35;
    if (m) {
      a = m.sw?.[0] ?? 0;
      const pf = this.poseFrame(f);
      ext = pf <= m.s ? 0.1 : pf <= m.s + m.a ? 1 : Math.max(0.35, 1 - (pf - m.s - m.a) / m.r);
    } else if (f.st === 'guard' || f.st === 'blk') {
      a = -1.3;
      ext = 0.5;
    } else if (f.st === 'hit') {
      a = 1.2;
    }
    const hx = f.x + f.face * 10 * kw;
    const hy = f.y - 52 * kh;
    const len = reach + 26 * ext * kw;
    const x = hx + Math.cos(a) * len * ext * f.face;
    const y = hy + Math.sin(a) * len * ext;
    cx.save();
    if (active) {
      cx.strokeStyle = trailColor;
      cx.globalAlpha = 0.45;
      cx.lineWidth = 12;
      cx.lineCap = 'round';
      cx.beginPath();
      cx.moveTo(hx, hy);
      cx.lineTo(x, y);
      cx.stroke();
      cx.globalAlpha = 1;
    }
    // The arm, then the fist.
    cx.strokeStyle = f.char.look.dark;
    cx.lineWidth = 7 * kw;
    cx.lineCap = 'round';
    cx.beginPath();
    cx.moveTo(hx, hy);
    cx.lineTo(x, y);
    cx.stroke();
    cx.fillStyle = f.char.look.blade;
    cx.lineWidth = 2;
    cx.beginPath();
    cx.arc(x, y, 8 * kw, 0, Math.PI * 2);
    cx.fill();
    cx.stroke();
    cx.restore();
  }

  /**
   * The move frame a pose is drawn from. A cast holds the end-of-startup pose
   * (the pose formulas count startup, active and recovery). With pose
   * stepping (feel.pose = N), each phase's pose only changes every N frames,
   * like sprite animation, but always snaps on the first frame of a phase,
   * so the strike shows the frame it comes out.
   */
  private poseFrame(f: Fighter): number {
    const m = f.mv;
    if (!m) return f.mf;
    const c = castOf(m);
    const pf = f.mf <= m.s ? f.mf : f.mf <= m.s + c ? m.s : f.mf - c;
    const n = feel.pose;
    if (n <= 1) return pf;
    const s0 = pf <= m.s ? 0 : pf <= m.s + m.a ? m.s : m.s + m.a;
    return s0 + 1 + Math.floor((pf - s0 - 1) / n) * n;
  }

  /** Weapon angle for a sword look, from the move's swing arc. */
  private swordAngle(f: Fighter): number {
    const m = f.mv;
    if (f.st === 'move' && m) {
      const sw = m.sw ?? [-1.4, 0.8];
      const t = this.poseFrame(f);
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
      const pf = this.poseFrame(f);
      if (pf <= m.s) return 0.9 - 3.1 * (pf / m.s);
      if (pf <= m.s + m.a) return -2.2 + 3.1 * ((pf - m.s) / m.a);
    }
    return 0.9;
  }

  private drawFighter(f: Fighter): void {
    const cx = this.ctx;
    const look = f.char.look;
    const m = f.st === 'move' ? f.mv : null;
    const ph = m ? phaseOf(m, f.mf) : null;
    const club = look.weapon === 'club';
    const kw = f.char.body.w / BASE_BODY.w;
    const kh = f.char.body.h / BASE_BODY.h;
    const lean = f.st === 'hit'
      ? f.face * (club ? -0.18 : -0.2)
      : ph === 's' ? f.face * (club ? -0.12 : -0.08)
      : ph === 'a' ? f.face * (club ? 0.15 : 0.12)
      : ph === 'r' && club ? f.face * 0.15
      // Leaning into a run, or back through a backstep hop.
      : f.st === 'free' && !f.air && f.intent.run && f.vx ? f.face * 0.16
      : f.st === 'back' && f.air ? f.face * -0.12 : 0;
    if (f.st === 'guard' || f.st === 'blk') {
      cx.save();
      cx.strokeStyle = '#7fd8ff';
      cx.lineWidth = 4;
      cx.globalAlpha = 0.8;
      cx.beginPath();
      const c = mirror(0, f.face);
      cx.arc(f.x + f.face * 6 * kw, f.y - 52 * kh, 48 * kh, c - 0.9, c + 0.9);
      cx.stroke();
      cx.restore();
    }
    // Ironstance: a steel outline while the move can shrug off hits.
    if (m && ph !== 'r' && f.iron > 0) {
      cx.save();
      cx.strokeStyle = '#c9d3e0';
      cx.globalAlpha = 0.35 + 0.25 * Math.sin(f.mf / 2);
      cx.lineWidth = 3;
      cx.beginPath();
      cx.ellipse(f.x, f.y - f.char.body.h / 2, f.char.body.w * 0.8, f.char.body.h * 0.62, 0, 0, Math.PI * 2);
      cx.stroke();
      cx.restore();
    }
    const ko = f.st === 'ko';
    const down = f.st === 'down' || ko;
    this.fighter(f, down, look.light, look.dark, lean, ko ? koAlpha(f) : f.inv > 0 ? 0.5 : 1, kw, kh);
    if (!down && look.weapon === 'bow') {
      this.bow(f, kw, kh);
    } else if (!down && look.weapon === 'fist') {
      this.fist(f, kw, kh, m?.tier === 2 ? '#ff4d7e' : m?.tier ? '#ffcf5a' : '#ffffff', ph === 'a');
    } else if (!down) {
      const trailColor = m?.tier === 2 ? '#ff4d7e' : m?.tier ? '#ffcf5a' : club ? (look.spark ?? '#ffffff') : '#ffffff';
      const trail = ph === 'a' && m ? (m.spin ? 2 : 1) : 0;
      const a = club ? this.clubAngle(f) : this.swordAngle(f);
      const a0 = club ? -2.2 : m?.sw?.[0] ?? -1.4;
      this.blade(f.x + f.face * 14 * kw, f.y - 44 * kh, f.face, a, look.reach, look.blade, trail, a0, trailColor);
    }
    // Wind-up warning over enemies.
    if (f.team === 'enemy' && ph === 's') {
      cx.fillStyle = '#ff4d7e';
      cx.font = `700 30px ${FONT}`;
      cx.textAlign = 'center';
      cx.fillText('!', f.x, f.y - f.char.body.h - 24);
    }
  }

  /** Each player's target chevron (in their colour), and HP bars over hurt enemies. */
  private drawMarkers(g: Battle): void {
    const cx = this.ctx;
    const ps = players(g);
    const targets = ps.map((p) => g.targetOf(p));
    // With enemy HP bars on (lab setting): bars over hurt enemies, and always the target.
    if (g.opt.enemyHp)
      for (const f of g.fighters) {
        if (f.team !== 'enemy' || !alive(f)) continue;
        if (!targets.includes(f) && f.hp >= f.maxHp) continue;
        const w = 56;
        const y = this.overhead(f) - 14;
        cx.fillStyle = 'rgba(20,17,27,.8)';
        cx.fillRect(f.x - w / 2 - 1, y - 1, w + 2, 7);
        cx.fillStyle = '#f08a5d';
        cx.fillRect(f.x - w / 2, y, w * (f.hp / f.maxHp), 5);
      }
    if (g.picking) {
      const t = g.targetOf(g.picking);
      if (t) this.pickBox(t, PLAYER_COLORS[g.slotOf(g.picking)] ?? PLAYER_COLORS[0]);
      return;
    }
    const bob = Math.sin(g.frame / 8) * 3;
    ps.forEach((_, i) => {
      const t = targets[i];
      if (!t) return;
      // Players on the same target: their chevrons side by side.
      const same = targets.filter((u) => u === t).length;
      const k = targets.slice(0, i).filter((u) => u === t).length;
      const x = t.x + (k - (same - 1) / 2) * 26;
      // Just over its head, or over its HP bar when those are on.
      const barred = g.opt.enemyHp && t.team === 'enemy';
      const y = this.overhead(t) - (barred ? 22 : 14) + bob;
      cx.fillStyle = PLAYER_COLORS[i];
      cx.strokeStyle = '#14111b';
      cx.lineWidth = 3;
      cx.beginPath();
      cx.moveTo(x - 11, y - 10);
      cx.lineTo(x + 11, y - 10);
      cx.lineTo(x, y + 2);
      cx.closePath();
      cx.stroke();
      cx.fill();
      if (g.seats > 1) {
        cx.font = `700 11px ${FONT}`;
        cx.textAlign = 'center';
        cx.lineWidth = 3;
        cx.strokeText(`P${i + 1}`, x, y - 14);
        cx.fillText(`P${i + 1}`, x, y - 14);
      }
    });
  }

  /** The top of a fighter as drawn: its head, or its side when it's down. */
  private overhead(f: Fighter): number {
    return f.st === 'down' ? f.y - 6 - f.char.body.w : f.y - f.char.body.h;
  }

  /** Picking a target: corner brackets around it and its name and HP above. */
  private pickBox(t: Fighter, color: string): void {
    const cx = this.ctx;
    const down = t.st === 'down';
    const w = (down ? t.char.body.h : t.char.body.w) + 28;
    const h = (down ? t.char.body.w : t.char.body.h) + 24;
    const x0 = t.x - w / 2;
    const y0 = t.y - h + 6;
    const c = 14;
    cx.save();
    cx.strokeStyle = color;
    cx.lineWidth = 3;
    cx.beginPath();
    for (const [x, y, dx, dy] of [[x0, y0, 1, 1], [x0 + w, y0, -1, 1], [x0, y0 + h, 1, -1], [x0 + w, y0 + h, -1, -1]]) {
      cx.moveTo(x + dx * c, y);
      cx.lineTo(x, y);
      cx.lineTo(x, y + dy * c);
    }
    cx.stroke();
    const label = t.name;
    const hp = `${Math.ceil(t.hp)} / ${t.maxHp}`;
    cx.font = `600 13px ${FONT}`;
    const hpW = cx.measureText(hp).width;
    cx.font = `700 16px ${FONT}`;
    const bw = Math.max(110, hpW + 24, cx.measureText(label).width + 24);
    const by = y0 - 52;
    // Keep the label on screen when the target is at the edge.
    const sx = this.scrollX ?? 0;
    const lx = Math.max(sx + bw / 2 + 8, Math.min(sx + W - bw / 2 - 8, t.x));
    cx.fillStyle = 'rgba(20,17,27,.88)';
    this.roundRect(lx - bw / 2, by, bw, 44, 6);
    cx.fill();
    cx.textAlign = 'center';
    cx.fillStyle = '#eee9f3';
    cx.fillText(label, lx, by + 18);
    cx.font = `600 13px ${FONT}`;
    cx.fillStyle = '#a69fb5';
    cx.fillText(hp, lx, by + 36);
    cx.restore();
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
      const b = projectileBox(q.x, q.y, q.kind);
      cx.strokeRect(b.x, b.y, b.w, b.h);
    }
  }

  /**
   * One panel per party member along the bottom: name, control-mode letter,
   * HP and TP. The one you control is outlined; a KO'd one is greyed.
   */
  private partyPanels(g: Battle, letterOf: (f: Fighter) => string): void {
    const cx = this.ctx;
    const party = g.fighters.filter((f) => f.team === 'party');
    const w = 200;
    const y = GROUND_Y + 14;
    party.forEach((p, i) => {
      const x = 24 + i * (w + 10);
      const ko = !alive(p);
      cx.save();
      cx.globalAlpha = ko ? 0.55 : 1;
      cx.fillStyle = 'rgba(20,17,27,.85)';
      this.roundRect(x, y, w, 46, 8);
      cx.fill();
      if (i < g.seats) {
        cx.strokeStyle = PLAYER_COLORS[i];
        cx.lineWidth = 2;
        cx.stroke();
      }
      cx.textAlign = 'left';
      cx.font = `700 15px ${FONT}`;
      cx.fillStyle = '#eee9f3';
      cx.fillText(p.name, x + 10, y + 16);
      cx.textAlign = 'right';
      cx.font = `600 12px ${FONT}`;
      cx.fillStyle = '#a69fb5';
      cx.fillText(letterOf(p), x + w - 10, y + 15);
      const bar = (by: number, h: number, v: number, max: number, color: string) => {
        cx.fillStyle = '#2a2435';
        this.roundRect(x + 10, by, w - 72, h, h / 2);
        cx.fill();
        cx.fillStyle = color;
        this.roundRect(x + 10, by, (w - 72) * Math.max(0, v / max), h, h / 2);
        cx.fill();
        cx.textAlign = 'right';
        cx.font = `600 11px ${FONT}`;
        cx.fillStyle = '#d8d0e4';
        cx.fillText(String(Math.floor(v)), x + w - 10, by + h);
      };
      bar(y + 23, 7, p.hp, p.maxHp, ko ? '#5a5368' : '#64b5ff');
      bar(y + 35, 5, p.tp, p.char.stats.tp, '#ffcf5a');
      // Buffs: a small tag per stat after the name, its underline running down with the timer.
      cx.font = `700 15px ${FONT}`;
      let bx = x + 14 + cx.measureText(p.name).width;
      cx.font = `700 10px ${FONT}`;
      cx.textAlign = 'left';
      for (const bf of p.buffs) {
        const label = `${bf.stat.toUpperCase()}${bf.pct > 0 ? '↑' : '↓'}`;
        const tw = cx.measureText(label).width + 8;
        cx.fillStyle = bf.pct > 0 ? '#ffcf5a' : '#b68cff';
        cx.fillText(label, bx + 4, y + 14);
        cx.fillRect(bx + 4, y + 17, (tw - 8) * (bf.t / bf.max), 1.5);
        bx += tw;
      }
      cx.restore();
    });
  }

  /** Victory or Defeat once the fight is decided. */
  private banner(g: Battle): void {
    const cx = this.ctx;
    let title = '';
    let color = '#ffcf5a';
    if (g.phase === 'victory') {
      title = 'Victory';
    } else if (g.phase === 'defeat') {
      title = 'Defeat';
      color = '#f08a5d';
    }
    if (!title) return;
    cx.save();
    cx.textAlign = 'center';
    cx.fillStyle = 'rgba(20,17,27,.6)';
    cx.fillRect(0, H / 2 - 56, W, 84);
    cx.font = `700 64px ${FONT}`;
    cx.fillStyle = color;
    cx.fillText(title, W / 2, H / 2 + 8);
    cx.restore();
  }

  /** The latest arte's name, top centre: pops in over the last one, fades at the end. Enemy artes in red. */
  private callout(g: Battle): void {
    const c = g.callout;
    if (!c) return;
    const cx = this.ctx;
    const age = CALLOUT_FRAMES - c.f;
    const pop = age < CALLOUT_POP ? 1 + 0.25 * (1 - age / CALLOUT_POP) : 1;
    cx.save();
    cx.globalAlpha = Math.min(1, c.f / 12, (age + 2) / 4);
    cx.font = `700 22px ${FONT}`;
    const tw = cx.measureText(c.text).width;
    cx.translate(W / 2, 30);
    cx.scale(pop, pop);
    cx.fillStyle = c.enemy ? 'rgba(70,14,24,.85)' : 'rgba(20,17,27,.75)';
    this.roundRect(-tw / 2 - 16, -17, tw + 32, 34, 8);
    cx.fill();
    cx.textAlign = 'center';
    cx.textBaseline = 'middle';
    cx.fillStyle = c.enemy ? '#ff6b6b' : '#eee9f3';
    cx.fillText(c.text, 0, 1);
    cx.restore();
  }

  private hud(g: Battle, letterOf: (f: Fighter) => string): void {
    const cx = this.ctx;
    this.partyPanels(g, letterOf);

    this.callout(g);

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
    this.banner(g);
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

/** Defeated enemies fade out; KO'd party members stay, dimmed. */
const koAlpha = (f: Fighter): number =>
  f.st !== 'ko' ? 1 : f.team === 'party' ? PARTY_KO_ALPHA : Math.max(0, f.t / KO_FADE);

/** Draw order inside a team: the controlled fighter last, so on top. */
const rank = (g: Battle, f: Fighter): number => (f === g.controlled ? 2 : g.isPlayer(f) ? 1 : 0);

/** Each player's colour: HUD outline, target chevron and pick box. */
export const PLAYER_COLORS = ['#ffcf5a', '#5ad1ff', '#ff7ab8', '#8be36b'];

/** The fighters players play, by player. */
const players = (g: Battle): Fighter[] => {
  const out: Fighter[] = [];
  for (let p = 0; p < g.seats; p++) {
    const f = g.playerFighter(p);
    if (f) out.push(f);
  }
  return out;
};
