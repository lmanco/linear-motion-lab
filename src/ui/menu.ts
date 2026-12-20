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
  /** On a bar page: the icon (a key of ICONS). */
  icon?: keyof typeof ICONS;
  /** On a bar page: starts a group set apart from the ones before it, under this caption. */
  apart?: string;
  run(): void;
}

/** A list page: built fresh each time it's shown, so it always reflects the current state. */
export interface MenuPage {
  title: string;
  items(): MenuItem[];
  /** A row of icons across the top (the first page), instead of a list in a box. */
  bar?: boolean;
}

/** Placeholder icons for the menu bar: plain line shapes, drawn in the text colour. */
export const ICONS = {
  // A blade with a burst at its tip.
  artes: '<path d="M5 19 15 9"/><path d="M4 16l4 4"/><path d="M17 3v4M15 5h4M20.5 7.5l-2 2M13.5 2.5l2 2"/>',
  // A shield.
  equipment: '<path d="M12 3 5 6v5c0 4.5 3 8 7 10 4-2 7-5.5 7-10V6z"/><path d="M12 7v10"/>',
  // A flag on a pole.
  strategy: '<path d="M6 21V3"/><path d="M6 4h11l-3 4 3 4H6"/>',
  // A round flask.
  items: '<path d="M10 3h4M10 3v5a6 6 0 1 0 4 0V3"/><path d="M7.5 14h9"/>',
  // Two arrows passing each other.
  switch: '<path d="M4 8h14l-4-4"/><path d="M20 16H6l4 4"/>',
  // A target.
  training: '<circle cx="12" cy="12" r="8"/><circle cx="12" cy="12" r="4"/><circle cx="12" cy="12" r=".8"/>',
  // Sliders.
  lab: '<path d="M5 4v16M12 4v16M19 4v16"/><path d="M3 9h4M10 15h4M17 7h4"/>',
} as const;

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
  /**
   * The selected button's index. The menu keeps it itself rather than reading
   * the page's focus: clicking the arena takes focus away, and the selection
   * has to stay where it was.
   */
  private sel = -1;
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
    // A mouse over a bar icon selects it too.
    this.root.addEventListener('focusin', (e) => this.mark(e.target));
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

  /**
   * Focuses a button and marks it selected (the class shows the selection
   * even when the page itself doesn't have focus).
   */
  private select(btn: HTMLButtonElement | undefined): void {
    btn?.focus({ preventScroll: true });
    this.mark(btn);
    this.inView(btn);
  }

  /** Scrolls a list page's box so btn shows (a little past it), without scrolling the page. */
  private inView(btn: HTMLButtonElement | undefined): void {
    const box = btn?.closest<HTMLElement>('.bbox');
    if (!btn || !box) return;
    const r = btn.getBoundingClientRect();
    const v = box.getBoundingClientRect();
    if (r.top < v.top) box.scrollTop -= v.top - r.top + 8;
    else if (r.bottom > v.bottom) box.scrollTop += r.bottom - v.bottom + 8;
  }

  private mark(target: EventTarget | null | undefined): void {
    const k = this.buttons.indexOf(target as HTMLButtonElement);
    if (k < 0) return;
    this.sel = k;
    for (const b of this.buttons) b.classList.toggle('sel', b === target);
  }

  private focused(): number {
    return this.sel;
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
    const i = this.sel;
    const move = (d: number) => {
      const n = this.buttons.length;
      let j = i < 0 ? (d > 0 ? -1 : 0) : i;
      for (let k = 0; k < n; k++) {
        j = (j + d + n) % n;
        if (!this.buttons[j].disabled) {
          this.select(this.buttons[j]);
          return;
        }
      }
    };
    // Up / down / left / right go to the nearest button that way on screen
    // (so grids work); up and down wrap round the list when there's none.
    // On a bar, left and right wrap round it and up and down do nothing.
    const bar = this.stack[this.stack.length - 1]?.bar;
    const go = (dx: number, dy: number) => {
      if (bar) {
        if (dx) move(dx);
        return;
      }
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
      if (best) this.select(best);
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

  /**
   * A bar page: icons in a row across the top of the arena, the focused one
   * scaled up with its label above it; groups marked `apart` sit off to the
   * right after a divider. The way back is a hint in the bottom-right corner.
   */
  private renderBar(page: MenuPage, focus: number): void {
    this.root.classList.add('bar');
    const bar = document.createElement('div');
    bar.className = 'bbar';
    bar.setAttribute('aria-label', page.title);
    const items = page.items();
    this.items = items;
    let group = document.createElement('div');
    group.className = 'bgroup';
    bar.append(group);
    this.buttons = items.map((it) => {
      if (it.apart) {
        group = document.createElement('div');
        group.className = 'bgroup apart';
        const cap = document.createElement('span');
        cap.className = 'bcap';
        cap.textContent = it.apart;
        group.append(cap);
        bar.append(group);
      }
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.disabled = !!it.disabled;
      if (it.off) btn.classList.add('off');
      btn.setAttribute('aria-label', it.detail ? `${it.label}: ${it.detail}` : it.label);
      const label = document.createElement('span');
      label.className = 'blabel';
      label.textContent = it.label;
      const icon = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
      icon.setAttribute('viewBox', '0 0 24 24');
      icon.setAttribute('aria-hidden', 'true');
      icon.innerHTML = ICONS[it.icon ?? 'lab'];
      btn.append(label, icon);
      if (it.detail) {
        const d = document.createElement('span');
        d.className = 'bd';
        d.textContent = it.detail;
        btn.append(d);
      }
      btn.addEventListener('click', () => it.run());
      group.append(btn);
      return btn;
    });
    const hint = document.createElement('p');
    hint.className = 'bcorner';
    hint.textContent = 'Arte: close';
    this.root.replaceChildren(bar, hint);
    const first = this.buttons.slice(focus).find((x) => !x.disabled) ?? this.buttons.find((x) => !x.disabled);
    this.select(first);
  }

  /** Draws the top page, focusing item `focus`; keepScroll (a redraw in place) keeps the list where it was scrolled. */
  private render(focus: number, keepScroll = false): void {
    const page = this.stack[this.stack.length - 1];
    if (!page) return;
    if (page.bar) {
      this.renderBar(page, focus);
      return;
    }
    this.root.classList.remove('bar');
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
      (this.stack.length > 1 ? 'Attack picks, arte goes back' : 'Attack picks, arte closes') +
      (items.some((it) => it.adjust) ? ', left / right change a setting' : '');
    box.append(h, list, hint);
    this.root.replaceChildren(box);
    box.scrollTop = scrolled;
    const first = this.buttons.slice(focus).find((x) => !x.disabled) ?? this.buttons.find((x) => !x.disabled);
    // select keeps it in view inside the box (a page opened deep in its list), without scrolling the page.
    this.select(first);
  }
}
