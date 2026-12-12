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
}

/** A pending rebind: the next key or pad button goes to `onKey` / `onPad`. */
export interface Capture {
  device: 'key' | 'pad';
  done(value: string | number | null): void;
}

export class Input {
  private down = new Set<Btn>();
  private pad = new Set<Btn>();
  private taps = new Set<Btn>();
  private padPrev: boolean[] = [];
  private padIndex = -1;
  private info: PadInfo | null = null;
  capture: Capture | null = null;
  /** Battle-button presses per device since clearUsage (what a battle was played with). */
  usage = { keyboard: 0, gamepad: 0, touch: 0 };
  /** The gamepad that last pressed a battle button since clearUsage (its id), or ''. */
  padUsed = '';
  /** Called on any press, so audio can unlock on a user gesture. */
  onPress: () => void = () => {};
  /** Called when a gamepad connects or disconnects. */
  onPadChange: (connected: boolean, id: string) => void = () => {};

  constructor(public bindings: Bindings) {}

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
        this.taps.add(b);
        this.usage.keyboard++;
      }
      this.down.add(b);
    });
    win.addEventListener('keyup', (e) => {
      const b = this.keyLookup(e.code);
      if (b) this.down.delete(b);
    });
    win.addEventListener('blur', () => this.down.clear());
    win.addEventListener('gamepadconnected', (e) => this.onPadChange(true, (e as GamepadEvent).gamepad.id));
    win.addEventListener('gamepaddisconnected', (e) => {
      if ((e as GamepadEvent).gamepad.index === this.padIndex) this.padIndex = -1;
      this.onPadChange(false, (e as GamepadEvent).gamepad.id);
    });

    touchRoot?.querySelectorAll<HTMLButtonElement>('button[data-b]').forEach((el) => {
      const b = el.dataset.b as Btn;
      el.addEventListener('pointerdown', (e) => {
        e.preventDefault();
        this.onPress();
        this.down.add(b);
        this.taps.add(b);
        this.usage.touch++;
      });
      for (const ev of ['pointerup', 'pointercancel', 'pointerleave'])
        el.addEventListener(ev, () => this.down.delete(b));
    });
  }

  /** Reads the gamepad and returns the buttons newly pressed since the last call. */
  poll(): Btn[] {
    this.pollPad();
    const out = [...this.taps];
    this.taps.clear();
    return out;
  }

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

  /** The active gamepad as last polled, for the lab readout. */
  padInfo(): PadInfo | null {
    return this.info;
  }

  private pollPad(): void {
    let pads: (Gamepad | null)[];
    try {
      pads = navigator.getGamepads ? [...navigator.getGamepads()] : [];
    } catch {
      return;
    }
    const live = pads.filter((g): g is Gamepad => !!g && g.connected);
    // The pad that last pressed something becomes the active one.
    for (const g of live) if (g.index !== this.padIndex && g.buttons.some(isPressed)) this.padIndex = g.index;
    let g = live.find((p) => p.index === this.padIndex);
    if (!g && live.length) {
      g = live[0];
      this.padIndex = g.index;
    }
    if (!g) {
      this.info = null;
      if (this.pad.size) this.pad = new Set();
      this.padPrev = [];
      return;
    }

    const now = g.buttons.map(isPressed);
    const fresh = now.map((p, i) => p && !this.padPrev[i]);
    this.padPrev = now;
    this.info = {
      id: g.id, index: g.index, mapping: g.mapping, connected: live.length,
      held: now.flatMap((p, i) => (p ? [i] : [])), axes: [...g.axes],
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
    if (next.size && !this.pad.size) this.onPress();
    for (const b of next)
      if (!this.pad.has(b)) {
        this.taps.add(b);
        this.usage.gamepad++;
        this.padUsed = g.id;
      }
    this.pad = next;
  }

  /** Starts counting what's pressed afresh (a new battle). */
  clearUsage(): void {
    this.usage = { keyboard: 0, gamepad: 0, touch: 0 };
    this.padUsed = '';
  }
}
