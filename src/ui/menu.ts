import type { Btn } from '../engine/input';

export interface MenuItem {
  label: string;
  /** Right-hand text: the current setting, HP, and so on. */
  detail?: string;
  disabled?: boolean;
  /** Marks the current choice in a list. */
  current?: boolean;
  /** Shown dimmed (still selectable): an option that's switched off. */
  off?: boolean;
  /** A heading shown above this item, starting a section of the list. */
  section?: string;
  /** Laid out in a two-column grid with the cells next to it. */
  cell?: boolean;
  /** A setting: left / right change it (the detail shows ‹ value ›). Attack still runs \`run\`. */
  adjust?(d: -1 | 1): void;
  run(): void;
}

/** A list page: built fresh each time it's shown, so it always reflects the current state. */
export interface MenuPage {
  title: string;
  items(): MenuItem[];
}

/**
 * The battle menu over the arena: a stack of list pages. Up / down move,
 * attack (or Enter, or a click) picks, arte (or Esc) goes back a page, and
 * the menu button closes it. Plain lab styling on purpose.
 */
export class BattleMenu {
  private root: HTMLElement;
  private stack: MenuPage[] = [];
  /** Per page below the top: which item had focus, to return to it. */
  private focusAt: number[] = [];
  private buttons: HTMLButtonElement[] = [];
  private items: MenuItem[] = [];
  onClose: () => void = () => {};

  constructor(arena: HTMLElement) {
    this.root = document.createElement('div');
    this.root.className = 'bmenu';
    this.root.hidden = true;
    this.root.setAttribute('role', 'dialog');
    this.root.setAttribute('aria-label', 'Battle menu');
    this.root.addEventListener('keydown', (e) => {
      if (e.code === 'Escape') {
        e.preventDefault();
        this.back();
      }
    });
    arena.append(this.root);
  }

  get open(): boolean {
    return !this.root.hidden;
  }

  show(page: MenuPage): void {
    this.stack = [page];
    this.focusAt = [];
    this.root.hidden = false;
    this.render(0);
  }

  /** Opens a page on top of the current one. */
  push(page: MenuPage): void {
    this.focusAt[this.stack.length - 1] = Math.max(0, this.focused());
    this.stack.push(page);
    this.render(0);
  }

  /** Back one page, or close from the first. */
  back(): void {
    if (this.stack.length > 1) {
      this.stack.pop();
      this.render(this.focusAt[this.stack.length - 1] ?? 0);
    } else this.close();
  }

  /** Back to the previous page and redraw it (after a choice changed something it shows). */
  pop(): void {
    const keep = this.stack.length > 1 ? this.stack.length - 2 : 0;
    this.stack.length = keep + 1;
    this.render(this.focusAt[keep] ?? 0);
  }

  /** Redraws the current page in place, keeping focus where it was (after a toggle). */
  refresh(): void {
    this.render(Math.max(0, this.focused()), true);
  }

  private focused(): number {
    return this.buttons.indexOf(document.activeElement as HTMLButtonElement);
  }

  close(): void {
    if (!this.open) return;
    this.root.hidden = true;
    this.root.replaceChildren();
    this.stack = [];
    this.onClose();
  }

  /** Handles a battle button while open; true if it used it. */
  press(b: Btn): boolean {
    if (!this.open) return false;
    const i = this.buttons.indexOf(document.activeElement as HTMLButtonElement);
    const move = (d: number) => {
      const n = this.buttons.length;
      let j = i < 0 ? (d > 0 ? -1 : 0) : i;
      for (let k = 0; k < n; k++) {
        j = (j + d + n) % n;
        if (!this.buttons[j].disabled) {
          this.buttons[j].focus();
          return;
        }
      }
    };
    // Up / down / left / right go to the nearest button that way on screen
    // (so grids work); up and down wrap round the list when there's none.
    const go = (dx: number, dy: number) => {
      const cur = this.buttons[i];
      if (!cur) return move(dy || dx);
      const r = cur.getBoundingClientRect();
      const cx0 = r.left + r.width / 2;
      const cy0 = r.top + r.height / 2;
      let best: HTMLButtonElement | null = null;
      let bestD = Infinity;
      for (const btn of this.buttons) {
        if (btn === cur || btn.disabled) continue;
        const o = btn.getBoundingClientRect();
        const ox = o.left + o.width / 2 - cx0;
        const oy = o.top + o.height / 2 - cy0;
        const along = dx ? ox * dx : oy * dy;
        const across = dx ? Math.abs(oy) : Math.abs(ox);
        if (along <= 4 || (dx && across > 4)) continue;
        const dist = along + across * 2;
        if (dist < bestD) {
          bestD = dist;
          best = btn;
        }
      }
      if (best) best.focus();
      else if (dy) move(dy);
    };
    switch (b) {
      case 'up': go(0, -1); break;
      case 'down': go(0, 1); break;
      case 'left':
      case 'right': {
        const it = this.items[i];
        if (it?.adjust) {
          it.adjust(b === 'left' ? -1 : 1);
          this.refresh();
        } else go(b === 'left' ? -1 : 1, 0);
        break;
      }
      case 'atk': (this.buttons[i] ?? this.buttons.find((x) => !x.disabled))?.click(); break;
      case 'arte': this.back(); break;
      case 'menu': this.close(); break;
      case 'mute': return false;
    }
    return true;
  }

  /** Draws the top page, focusing item `focus`; keepScroll (a redraw in place) keeps the list where it was scrolled. */
  private render(focus: number, keepScroll = false): void {
    const page = this.stack[this.stack.length - 1];
    if (!page) return;
    const scrolled = keepScroll ? this.root.querySelector('.bbox')?.scrollTop ?? 0 : 0;
    const box = document.createElement('div');
    box.className = 'bbox';
    const h = document.createElement('h2');
    h.textContent = page.title;
    const list = document.createElement('div');
    list.className = 'blist';
    const items = page.items();
    this.items = items;
    this.buttons = items.map((it) => {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.disabled = !!it.disabled;
      if (it.current) btn.classList.add('cur');
      if (it.off) btn.classList.add('off');
      const l = document.createElement('span');
      l.textContent = it.label;
      btn.append(l);
      if (it.detail) {
        const d = document.createElement('span');
        d.className = 'bd';
        d.textContent = it.adjust ? `‹ ${it.detail} ›` : it.detail;
        btn.append(d);
      }
      btn.addEventListener('click', () => it.run());
      return btn;
    });
    let grid: HTMLElement | null = null;
    items.forEach((it, k) => {
      if (it.section) {
        const s = document.createElement('h3');
        s.textContent = it.section;
        list.append(s);
        grid = null;
      }
      if (it.cell) {
        if (!grid) {
          grid = document.createElement('div');
          grid.className = 'bgrid';
          list.append(grid);
        }
        grid.append(this.buttons[k]);
      } else {
        grid = null;
        list.append(this.buttons[k]);
      }
    });
    const hint = document.createElement('p');
    hint.className = 'bhint';
    hint.textContent =
      (this.stack.length > 1 ? 'Attack picks, arte goes back' : 'Attack picks, menu or arte closes') +
      (items.some((it) => it.adjust) ? ', left / right change a setting' : '');
    box.append(h, list, hint);
    this.root.replaceChildren(box);
    box.scrollTop = scrolled;
    const first = this.buttons.slice(focus).find((x) => !x.disabled) ?? this.buttons.find((x) => !x.disabled);
    first?.focus({ preventScroll: true });
    // Keep the focused item in view inside the box (a page opened deep in its list), without scrolling the page.
    if (first) {
      const r = first.getBoundingClientRect();
      const v = box.getBoundingClientRect();
      if (r.top < v.top) box.scrollTop -= v.top - r.top + 8;
      else if (r.bottom > v.bottom) box.scrollTop += r.bottom - v.bottom + 8;
    }
  }
}
