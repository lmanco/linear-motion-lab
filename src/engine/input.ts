import type { Aim } from './types';

/** Logical buttons. Keys and gamepad buttons are bound to these, never read directly. */
export type Btn =
  | 'left' | 'right' | 'up' | 'down'
  | 'atk' | 'arte' | 'guard' | 'target' | 'menu'
  | 'scUp' | 'scRight' | 'scDown' | 'scLeft'
  | 'pause' | 'step' | 'reset' | 'boxes' | 'mute';

export const BUTTONS: readonly { id: Btn; label: string; lab?: true }[] = [
  { id: 'left', label: 'Left' },
  { id: 'right', label: 'Right' },
  { id: 'up', label: 'Up' },
  { id: 'down', label: 'Down' },
  { id: 'atk', label: 'Base attack' },
  { id: 'arte', label: 'Arte' },
  { id: 'guard', label: 'Guard (+ up: jump)' },
  { id: 'target', label: 'Target (tap: next; hold: pick with ← →)' },
  { id: 'menu', label: 'Battle menu' },
  { id: 'scUp', label: 'Shortcut ↑ (right stick ↑)' },
  { id: 'scRight', label: 'Shortcut → (right stick →)' },
  { id: 'scDown', label: 'Shortcut ↓ (right stick ↓)' },
  { id: 'scLeft', label: 'Shortcut ← (right stick ←)' },
  { id: 'pause', label: 'Pause', lab: true },
  { id: 'step', label: 'Frame step', lab: true },
  { id: 'reset', label: 'Reset', lab: true },
  { id: 'boxes', label: 'Hitboxes', lab: true },
  { id: 'mute', label: 'Mute', lab: true },
];

/** Keyboard slots per action. */
export const KEY_SLOTS = 2;

export interface Bindings {
  /** KeyboardEvent.code values, up to KEY_SLOTS per action ('' = empty slot). */
  keys: Record<Btn, string[]>;
  /** Standard-mapping gamepad button index, or -1 for unbound. */
  pad: Record<Btn, number>;
}

/**
 * Standard gamepad mapping, named for a PlayStation-style pad:
 * ✕ bottom, ○ right, □ left, △ top.
 */
export const PAD_NAMES = [
  '✕', '○', '□', '△', 'L1', 'R1', 'L2', 'R2', 'Share', 'Options', 'L3', 'R3',
  '↑', '↓', '←', '→', 'PS', 'Touchpad',
];
export const padName = (i: number): string => (i < 0 ? '—' : PAD_NAMES[i] ?? `Button ${i}`);

const KEY_NAMES: Record<string, string> = {
  ArrowLeft: '←', ArrowRight: '→', ArrowUp: '↑', ArrowDown: '↓', Space: 'Space',
  ShiftLeft: 'L Shift', ShiftRight: 'R Shift', ControlLeft: 'L Ctrl', ControlRight: 'R Ctrl',
  AltLeft: 'L Alt', AltRight: 'R Alt', Semicolon: ';', Quote: "'", Comma: ',', Period: '.',
  Slash: '/', Backslash: '\\', BracketLeft: '[', BracketRight: ']', Minus: '-', Equal: '=', Backquote: '`',
};
export const keyName = (code: string): string =>
  !code ? '—' : KEY_NAMES[code] ?? code.replace(/^Key|^Digit/, '').replace(/^Numpad/, 'Num ');

export const defaultBindings = (): Bindings => ({
  keys: {
    left: ['KeyA', 'ArrowLeft'], right: ['KeyD', 'ArrowRight'], up: ['KeyW', 'ArrowUp'], down: ['KeyS', 'ArrowDown'],
    atk: ['KeyJ', ''], arte: ['KeyK', ''], guard: ['KeyL', ''], target: ['Space', ''], menu: ['KeyU', 'Enter'],
    scUp: ['Digit1', ''], scRight: ['Digit2', ''], scDown: ['Digit3', ''], scLeft: ['Digit4', ''],
    pause: ['KeyP', ''], step: ['KeyO', ''], reset: ['KeyR', ''], boxes: ['KeyH', ''], mute: ['KeyM', ''],
  },
  pad: {
    left: 14, right: 15, up: 12, down: 13,
    atk: 0, arte: 1, guard: 2, target: 5, menu: 3,
    // Shortcuts come from the right stick; a pad button can be bound to them too.
    scUp: -1, scRight: -1, scDown: -1, scLeft: -1,
    pause: 9, step: -1, reset: -1, boxes: -1, mute: -1,
  },
});

/** Stick input below this radius is ignored. */
const STICK_DEADZONE = 0.35;
/** Share of the stick direction needed on an axis to count as pressed (0.4 gives clean diagonals). */
const STICK_AXIS = 0.4;
/** The right stick fires a shortcut past this, in its strongest direction. */
const RIGHT_STICK = 0.6;
/** Analog buttons and triggers count as pressed past this value. */
const BUTTON_THRESHOLD = 0.5;

const isPressed = (b: GamepadButton | undefined): boolean => !!b && (b.pressed || b.value > BUTTON_THRESHOLD);

export interface PadInfo {
  id: string;
  index: number;
  mapping: string;
  /** Indices of buttons held right now. */
  held: number[];
  axes: number[];
  connected: number;
  /** The player it belongs to (0 is player 1). */
  player: number;
}

/** A pending rebind: the next key or pad button goes to `onKey` / `onPad`. */
export interface Capture {
  device: 'key' | 'pad';
  done(value: string | number | null): void;
}

/** Players at most: one per party slot. */
export const MAX_PLAYERS = 4;

/** Presses per device. */
export type Usage = { keyboard: number; gamepad: number; touch: number };
const noUsage = (): Usage => ({ keyboard: 0, gamepad: 0, touch: 0 });

/** What a controller reads: held buttons and directions. */
export interface HeldInput {
  held(b: Btn): boolean;
  hdir(): number;
  aim(): Aim;
}

/**
 * One player's buttons. Player 1 has the keyboard, the touch buttons and the
 * first gamepad; every other player has one gamepad of their own.
 */
export class PlayerInput implements HeldInput {
  /** Keyboard and touch buttons held (player 1 only). */
  down = new Set<Btn>();
  /** Gamepad buttons held. */
  pad = new Set<Btn>();
  taps = new Set<Btn>();
  padPrev: boolean[] = [];
  /** Its gamepad's index, or -1 for none. */
  padIndex = -1;
  /** Its gamepad disconnected and hasn't come back (players 2 and up: the AI stands in). */
  away = false;
  /** Battle-button presses per device since clearUsage. */
  usage = noUsage();
  /** Its gamepad, as the browser names it, once it pressed something ('' if none). */
  padUsed = '';

  constructor(readonly index: number) {}

  held(b: Btn): boolean {
    return this.down.has(b) || this.pad.has(b);
  }

  /** -1, 0 or 1 from left/right. */
  hdir(): number {
    return (this.held('right') ? 1 : 0) - (this.held('left') ? 1 : 0);
  }

  /** Direction for a move: up and down win over side on diagonals. */
  aim(): Aim {
    return this.held('up') ? 'up' : this.held('down') ? 'down' : this.hdir() ? 'side' : null;
  }

  /** It has a device now: player 1 always (the keyboard), others while their pad is connected. */
  get present(): boolean {
    return this.index === 0 || this.padIndex >= 0;
  }
}

/** A newly pressed button and whose it is. */
export interface Press {
  player: number;
  b: Btn;
}

/**
 * Every player's input. The keyboard, the touch buttons and the first gamepad
 * to press anything are player 1. Another gamepad joins as the next player
 * when it presses a button; a disconnected one keeps its player's place, and
 * the next gamepad to press something takes the first place left empty.
 */
export class Input {
  players: PlayerInput[] = [new PlayerInput(0)];
  private info: PadInfo | null = null;
  capture: Capture | null = null;
  /** Called on any press, so audio can unlock on a user gesture. */
  onPress: () => void = () => {};
  /** Called when a gamepad connects or disconnects. */
  onPadChange: (connected: boolean, id: string) => void = () => {};
  /** Called when a player joins, comes back or goes away (player 2 and up). */
  onPlayers: (player: number, what: 'join' | 'back' | 'away') => void = () => {};

  constructor(public bindings: Bindings) {}

  private get p1(): PlayerInput {
    return this.players[0];
  }

  private keyLookup(code: string): Btn | null {
    for (const id of Object.keys(this.bindings.keys) as Btn[]) if (this.bindings.keys[id].includes(code)) return id;
    return null;
  }

  attach(win: Window, touchRoot: HTMLElement | null): void {
    win.addEventListener('keydown', (e) => {
      if (this.capture?.device === 'key' || (this.capture && e.code === 'Escape')) {
        e.preventDefault();
        const c = this.capture;
        this.capture = null;
        if (e.code === 'Escape') c.done(null);
        else c.done(e.code === 'Backspace' || e.code === 'Delete' ? '' : e.code);
        return;
      }
      const t = e.target as Element | null;
      if (t?.matches?.('input[type=number], input[type=text], textarea, select')) return;
      // A focused page button keeps Space and Enter; every other bound key still plays.
      if (t?.matches?.('button') && (e.code === 'Space' || e.code === 'Enter')) return;
      const b = this.keyLookup(e.code);
      if (!b || e.ctrlKey || e.metaKey) return;
      e.preventDefault();
      this.onPress();
      if (!e.repeat) {
        this.p1.taps.add(b);
        this.p1.usage.keyboard++;
      }
      this.p1.down.add(b);
    });
    win.addEventListener('keyup', (e) => {
      const b = this.keyLookup(e.code);
      if (b) this.p1.down.delete(b);
    });
    win.addEventListener('blur', () => this.p1.down.clear());
    win.addEventListener('gamepadconnected', (e) => this.onPadChange(true, (e as GamepadEvent).gamepad.id));
    win.addEventListener('gamepaddisconnected', (e) => {
      this.lose((e as GamepadEvent).gamepad.index);
      this.onPadChange(false, (e as GamepadEvent).gamepad.id);
    });

    touchRoot?.querySelectorAll<HTMLButtonElement>('button[data-b]').forEach((el) => {
      const b = el.dataset.b as Btn;
      el.addEventListener('pointerdown', (e) => {
        e.preventDefault();
        this.onPress();
        this.p1.down.add(b);
        this.p1.taps.add(b);
        this.p1.usage.touch++;
      });
      for (const ev of ['pointerup', 'pointercancel', 'pointerleave'])
        el.addEventListener(ev, () => this.p1.down.delete(b));
    });
  }

  /** Reads the gamepads and returns the buttons newly pressed since the last call, with whose they are. */
  poll(): Press[] {
    this.pollPads();
    const out: Press[] = [];
    for (const p of this.players) {
      for (const b of p.taps) out.push({ player: p.index, b });
      p.taps.clear();
    }
    return out;
  }

  /** Player 1's buttons (the keyboard, touch and the first gamepad). */
  held(b: Btn): boolean {
    return this.p1.held(b);
  }

  /** The gamepad that last pressed something, as last polled, for the lab readout. */
  padInfo(): PadInfo | null {
    return this.info;
  }

  /** A gamepad went away: its player keeps their place (player 2 and up are away until one comes back). */
  private lose(index: number): void {
    const p = this.players.find((q) => q.padIndex === index);
    if (!p) return;
    p.padIndex = -1;
    p.pad = new Set();
    p.padPrev = [];
    if (this.info?.index === index) this.info = null;
    if (p.index > 0) {
      p.away = true;
      this.onPlayers(p.index, 'away');
    }
  }

  /** Who a gamepad that just pressed something belongs to now, or null if there's no room. */
  private seat(): PlayerInput | null {
    if (this.p1.padIndex < 0) return this.p1;
    const empty = this.players.find((q) => q.away);
    if (empty) return empty;
    if (this.players.length >= MAX_PLAYERS) return null;
    const p = new PlayerInput(this.players.length);
    this.players.push(p);
    return p;
  }

  private pollPads(): void {
    let pads: (Gamepad | null)[];
    try {
      pads = navigator.getGamepads ? [...navigator.getGamepads()] : [];
    } catch {
      return;
    }
    const live = pads.filter((g): g is Gamepad => !!g && g.connected);
    // A pad that vanished without the event.
    for (const p of this.players) if (p.padIndex >= 0 && !live.some((g) => g.index === p.padIndex)) this.lose(p.padIndex);

    for (const g of live) {
      const now = g.buttons.map(isPressed);
      let p: PlayerInput | null | undefined = this.players.find((q) => q.padIndex === g.index);
      if (!p) {
        if (!now.some(Boolean)) continue;
        if (this.capture?.device === 'pad') {
          // Rebinding: any pad's button will do.
          const c = this.capture;
          this.capture = null;
          c.done(now.indexOf(true));
          continue;
        }
        p = this.seat();
        if (!p) continue;
        p.padIndex = g.index;
        p.padUsed = g.id;
        if (p.index === 0) {
          // Player 1's first pad: this press counts.
          p.padPrev = [];
        } else {
          // Joining (or coming back) takes the press.
          p.padPrev = now;
          const back = p.away;
          p.away = false;
          this.onPress();
          this.onPlayers(p.index, back ? 'back' : 'join');
          continue;
        }
      }
      this.readPad(p, g, now, live.length);
    }
  }

  private readPad(p: PlayerInput, g: Gamepad, now: boolean[], connected: number): void {
    const fresh = now.map((x, i) => x && !p.padPrev[i]);
    p.padPrev = now;
    if (now.some(Boolean) || !this.info || this.info.index === g.index)
      this.info = {
        id: g.id, index: g.index, mapping: g.mapping, connected, player: p.index,
        held: now.flatMap((x, i) => (x ? [i] : [])), axes: [...g.axes],
      };

    if (this.capture?.device === 'pad') {
      const i = fresh.indexOf(true);
      if (i >= 0) {
        const c = this.capture;
        this.capture = null;
        c.done(i);
        return;
      }
    }

    const next = new Set<Btn>();
    for (const [id, i] of Object.entries(this.bindings.pad) as [Btn, number][]) if (i >= 0 && now[i]) next.add(id);
    const ax = g.axes[0] ?? 0;
    const ay = g.axes[1] ?? 0;
    const mag = Math.hypot(ax, ay);
    if (mag > STICK_DEADZONE) {
      if (ax / mag < -STICK_AXIS) next.add('left');
      if (ax / mag > STICK_AXIS) next.add('right');
      if (ay / mag < -STICK_AXIS) next.add('up');
      if (ay / mag > STICK_AXIS) next.add('down');
    }
    // Right stick: one shortcut, by its strongest direction.
    const rx = g.axes[2] ?? 0;
    const ry = g.axes[3] ?? 0;
    if (Math.hypot(rx, ry) > RIGHT_STICK)
      next.add(Math.abs(rx) > Math.abs(ry) ? (rx > 0 ? 'scRight' : 'scLeft') : ry > 0 ? 'scDown' : 'scUp');
    if (next.size && !p.pad.size) this.onPress();
    for (const b of next)
      if (!p.pad.has(b)) {
        p.taps.add(b);
        p.usage.gamepad++;
        p.padUsed = g.id;
      }
    p.pad = next;
  }

  /** Battle-button presses per device, all players together, since clearUsage. */
  get usage(): Usage {
    const u = noUsage();
    for (const p of this.players) for (const k of Object.keys(u) as (keyof Usage)[]) u[k] += p.usage[k];
    return u;
  }

  /** Starts counting what's pressed afresh (a new battle). */
  clearUsage(): void {
    for (const p of this.players) {
      p.usage = noUsage();
      p.padUsed = p.padIndex >= 0 ? p.padUsed : '';
    }
  }
}
