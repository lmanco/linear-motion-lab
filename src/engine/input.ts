import type { Aim } from './types';

/** Logical buttons. Movement uses a/d/w/s, the rest are actions and lab keys. */
export type Key = 'a' | 'd' | 'w' | 's' | ' ' | 'j' | 'k' | 'u' | 'l' | 'p' | 'o' | 'r' | 'h';

const KEYMAP: Record<string, Key> = {
  arrowleft: 'a', arrowright: 'd', arrowup: 'w', arrowdown: 's',
  a: 'a', d: 'd', w: 'w', s: 's', ' ': ' ',
  j: 'j', k: 'k', u: 'u', l: 'l', p: 'p', o: 'o', r: 'r', h: 'h',
};

/** Standard gamepad layout: A jump, X attack, B arte, Y arcane, shoulders guard, Start pause. */
const PAD_BUTTONS: [number, Key][] = [
  [0, ' '], [2, 'j'], [1, 'k'], [3, 'u'], [5, 'l'], [4, 'l'],
  [12, 'w'], [13, 's'], [14, 'a'], [15, 'd'], [9, 'p'],
];

export class Input {
  private down = new Set<Key>();
  private pad = new Set<Key>();
  private taps = new Set<Key>();
  /** Called on any press, so audio can unlock on a user gesture. */
  onPress: () => void = () => {};

  attach(win: Window, touchRoot: HTMLElement | null): void {
    win.addEventListener('keydown', (e) => {
      const t = e.target as Element | null;
      if (t?.matches?.('input[type=number], select')) return;
      const k = KEYMAP[e.key.toLowerCase()];
      if (!k || e.ctrlKey || e.metaKey) return;
      e.preventDefault();
      this.onPress();
      if (!e.repeat) this.taps.add(k);
      this.down.add(k);
    });
    win.addEventListener('keyup', (e) => {
      const k = KEYMAP[e.key.toLowerCase()];
      if (k) this.down.delete(k);
    });
    win.addEventListener('blur', () => this.down.clear());

    touchRoot?.querySelectorAll<HTMLButtonElement>('button[data-k]').forEach((b) => {
      const k = b.dataset.k as Key;
      b.addEventListener('pointerdown', (e) => {
        e.preventDefault();
        this.onPress();
        this.down.add(k);
        this.taps.add(k);
      });
      for (const ev of ['pointerup', 'pointercancel', 'pointerleave'])
        b.addEventListener(ev, () => this.down.delete(k));
    });
  }

  /** Reads the gamepad and returns the buttons newly pressed since the last call. */
  poll(): Key[] {
    this.pollPad();
    const out = [...this.taps];
    this.taps.clear();
    return out;
  }

  held(k: Key): boolean {
    return this.down.has(k) || this.pad.has(k);
  }

  /** -1, 0 or 1 from left/right. */
  hdir(): number {
    return (this.held('d') ? 1 : 0) - (this.held('a') ? 1 : 0);
  }

  aim(): Aim {
    return this.held('w') ? 'up' : this.held('s') ? 'down' : null;
  }

  private pollPad(): void {
    let g: Gamepad | null = null;
    try {
      g = navigator.getGamepads?.()[0] ?? null;
    } catch {
      return;
    }
    if (!g) return;
    const now = new Set<Key>();
    for (const [i, k] of PAD_BUTTONS) if (g.buttons[i]?.pressed) now.add(k);
    const ax = g.axes[0] ?? 0;
    const ay = g.axes[1] ?? 0;
    if (ax < -0.5) now.add('a');
    if (ax > 0.5) now.add('d');
    if (ay < -0.5) now.add('w');
    if (ay > 0.5) now.add('s');
    for (const k of now) if (!this.pad.has(k)) this.taps.add(k);
    this.pad = now;
  }
}
