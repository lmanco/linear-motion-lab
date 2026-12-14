import type { Battle } from '../battle/battle';
import { EDITABLE, editGet, editSet, TIER_NAMES, minFor, phaseOf, totalFrames, type EditableKey } from '../data/moves';
import { partyConfig } from '../data/party.config';
import { clampFeel, COMBO_RULES, DEFAULT_FEEL, ENEMY_SETTINGS, feel, FEEL_LABEL, FEEL_RANGE, feelText, type Feel } from '../engine/feel';
import { ALL_DEFAULT_MOVES, CHARACTERS, ENEMIES } from '../data/roster';
import { clearBindings, clearMoves, loadMoves, saveBindings, saveFeel, saveMoves, saveMute } from '../data/storage';
import { BUTTONS, KEY_SLOTS, defaultBindings, keyName, padName, type Btn, type Input } from '../engine/input';
import type { LabOptions } from '../engine/types';

const $ = <T extends HTMLElement = HTMLElement>(id: string) => document.getElementById(id) as T;

const PHASE_NAMES = { s: 'Startup', k: 'Casting', a: 'Active', r: 'Recovery' } as const;
const STATE_NAMES = { free: 'Neutral', guard: 'Guard', blk: 'Blockstun', back: 'Backstep', hit: 'Hitstun', down: 'Knocked down', ko: 'Defeated', move: '' } as const;

export interface PanelHooks {
  togglePause(): void;
  reset(): void;
}

/** The HTML around the arena: readout, lab settings and the editable move table. */
export class Panel {
  private canvas = $<HTMLCanvasElement>('cv');
  private out = {
    move: $('rMove'), frame: $('rFrame'), phase: $('rPhase'), cancel: $('rCancel'),
    tp: $('rTp'), last: $('rLast'), best: $('rBest'),
  };
  private pad = { st: $('padSt'), held: $('padHeld'), axes: $('padAxes'), warn: $('padWarn') };
  private charPick = $<HTMLSelectElement>('oChar');
  /** The controlled fighter last time the readout ran, to follow switches. */
  private shown: string;

  constructor(private g: Battle, private input: Input, hooks: PanelHooks) {
    const opt = g.opt;
    const bind = (id: string, key: keyof LabOptions) => {
      const el = $<HTMLInputElement>(id);
      el.checked = opt[key];
      el.addEventListener('change', () => {
        opt[key] = el.checked;
        this.refocus();
      });
    };
    bind('oBox', 'box');
    bind('oSlow', 'slow');
    bind('oEnemyHp', 'enemyHp');
    bind('oCast', 'castBar');
    bind('oRunThrough', 'runThrough');
    bind('oWhiff', 'whiff');
    bind('oChain', 'freeChain');
    const mute = $<HTMLInputElement>('oMute');
    mute.checked = opt.mute;
    mute.addEventListener('change', () => {
      this.setMute(mute.checked);
      this.refocus();
    });
    $('bMute').addEventListener('click', () => {
      this.setMute(!opt.mute);
      this.refocus();
    });
    this.setMute(opt.mute);
    $('bPause').addEventListener('click', () => {
      hooks.togglePause();
      this.refocus();
    });
    this.renderFeel();
    $('feel').addEventListener('input', (e) => {
      const el = e.target as HTMLInputElement;
      const k = el.dataset.feel as keyof Feel | undefined;
      if (!k) return;
      feel[k] = clampFeel(k, Number(el.value));
      el.nextElementSibling!.textContent = feelText(k, feel[k]);
      saveFeel();
    });
    $('feel').addEventListener('change', () => this.refocus());
    $('bFeel').addEventListener('click', () => {
      Object.assign(feel, DEFAULT_FEEL);
      saveFeel();
      this.renderFeel();
      this.refocus();
    });
    $('bReset').addEventListener('click', () => {
      hooks.reset();
      this.refocus();
    });
    $('bData').addEventListener('click', () => {
      clearMoves();
      g.moves = loadMoves();
      this.renderTable();
    });
    $('tb').addEventListener('input', (e) => this.onEdit(e.target as HTMLInputElement));
    // The move table shows one character (or enemy) at a time; it starts on, and follows, the one you control.
    this.charPick.innerHTML = [...Object.values(CHARACTERS), ...Object.values(ENEMIES)]
      .map((d) => `<option value="${d.id}">${d.id in CHARACTERS ? this.nameOf(d.id) : `${d.name} (enemy)`}</option>`).join('');
    this.shown = g.controlled.char.id;
    this.charPick.value = this.shown;
    this.charPick.addEventListener('change', () => this.renderTable());
    this.renderTable();

    $('binds').addEventListener('click', (e) => {
      const el = (e.target as HTMLElement).closest<HTMLButtonElement>('button.bind');
      if (el) this.startRebind(el);
    });
    $('bBinds').addEventListener('click', () => {
      clearBindings();
      this.input.capture = null;
      this.input.bindings = defaultBindings();
      this.renderBinds();
    });
    this.renderBinds();
  }

  setPaused(paused: boolean): void {
    document.getElementById('arena')?.classList.toggle('p', paused);
    $('bPause').textContent = paused ? 'Resume' : 'Pause';
  }

  /** The keyboard and pad names for an action, for help text. */
  private bound(id: Btn): string {
    const b = this.input.bindings;
    const keys = b.keys[id].filter(Boolean).map(keyName);
    return [...keys, ...(b.pad[id] >= 0 ? [`pad ${padName(b.pad[id])}`] : [])].join(' / ') || 'unbound';
  }

  private renderBinds(): void {
    const b = this.input.bindings;
    const cell = (id: Btn, dev: 'key' | 'pad', slot: number, value: string) =>
      `<td><button class="bind${value === '—' ? ' empty' : ''}" data-a="${id}" data-dev="${dev}" data-slot="${slot}" aria-label="${dev === 'key' ? 'Keyboard' : 'Gamepad'} binding for ${BUTTONS.find((x) => x.id === id)!.label}: ${value === '—' ? 'none' : value}">${value}</button></td>`;
    $('binds').innerHTML = BUTTONS.map(({ id, label, lab }) => {
      const keys = Array.from({ length: KEY_SLOTS }, (_, i) => cell(id, 'key', i, keyName(b.keys[id][i] ?? ''))).join('');
      return `<tr${lab ? ' class="lab"' : ''}><td>${label}</td>${keys}${cell(id, 'pad', 0, padName(b.pad[id]))}</tr>`;
    }).join('');
    const pz = document.querySelector('.pz');
    if (pz) pz.innerHTML = `Paused. <kbd>${this.bound('pause')}</kbd> resumes, <kbd>${this.bound('step')}</kbd> steps one frame`;
    this.canvas.setAttribute('aria-label',
      `Battle arena. Move with ${this.bound('left')} and ${this.bound('right')}, attack with ${this.bound('atk')}, arte with ${this.bound('arte')}, menu with ${this.bound('menu')}; guard with ${this.bound('guard')}, guard and up to jump.`);
  }

  /** Waits for the next key or pad button and binds it to the clicked action. */
  private startRebind(el: HTMLButtonElement): void {
    const input = this.input;
    const id = el.dataset.a as Btn;
    const dev = el.dataset.dev as 'key' | 'pad';
    const slot = Number(el.dataset.slot);
    if (el.classList.contains('wait')) {
      input.capture = null;
      this.renderBinds();
      return;
    }
    this.renderBinds();
    const live = $('binds').querySelector<HTMLButtonElement>(`button[data-a="${id}"][data-dev="${dev}"][data-slot="${slot}"]`)!;
    live.classList.add('wait');
    live.textContent = dev === 'key' ? 'Press a key' : 'Press a button';
    live.focus({ preventScroll: true });
    input.capture = {
      device: dev,
      done: (v) => {
        const b = input.bindings;
        if (v !== null) {
          if (dev === 'key') {
            const code = String(v);
            // A key belongs to one action: take it from wherever it was.
            if (code) for (const k of Object.keys(b.keys) as Btn[]) b.keys[k] = b.keys[k].map((c) => (c === code ? '' : c));
            b.keys[id][slot] = code;
          } else {
            const n = Number(v);
            for (const k of Object.keys(b.pad) as Btn[]) if (b.pad[k] === n) b.pad[k] = -1;
            b.pad[id] = n;
          }
          saveBindings(b);
        }
        this.renderBinds();
      },
    };
  }

  /** Mutes or unmutes sound, keeping the button and checkbox in step, and remembers it. */
  setMute(m: boolean): void {
    this.g.opt.mute = m;
    $<HTMLInputElement>('oMute').checked = m;
    const btn = $('bMute');
    btn.setAttribute('aria-pressed', String(m));
    btn.textContent = m ? 'Sound off' : 'Sound on';
    saveMute(m);
  }

  /** The feel sliders, from the live settings. */
  renderFeel(): void {
    $('feel').innerHTML = (Object.keys(FEEL_RANGE) as (keyof Feel)[])
      .map((k) => {
        const r = FEEL_RANGE[k];
        const head =
          k === COMBO_RULES[0]
            ? `<h3 class="sub">Combo and guard rules</h3><p class="note">How much guard lets through, how a combo ends and what the one hit gets afterwards; 0 turns each off. Damage through guard: the share of a guarded hit's damage that still lands (it never KOs). Wall push: knockback the target can't take at the stage edge pushes you back. Combo memory: a hit this soon after it got free carries on the combo (hitstun decay keeps counting). Wake-up invulnerability: after a knockdown. Post-combo pause: enemies on their own AI guard at once for this long after hitstun or a knockdown.</p>`
            : k === ENEMY_SETTINGS[0]
              ? `<h3 class="sub">Enemies</h3><p class="note">How tough enemies are, for the difficulty: HP (from the next fight), the damage they deal, and their pace (how quickly they react, decide and attack again).</p>`
              : '';
        return `${head}<label><span>${FEEL_LABEL[k]}</span><input type="range" data-feel="${k}" min="${r.min}" max="${r.max}" step="${r.step}" value="${feel[k]}" aria-label="${FEEL_LABEL[k]}"><output>${feelText(k, feel[k])}</output></label>`;
      })
      .join('');
  }

  /** Brings the Lab settings checkboxes up to date after the menu changed them. */
  syncOptions(): void {
    this.renderFeel();
    const o = this.g.opt;
    for (const [id, k] of [['oBox', 'box'], ['oSlow', 'slow'], ['oEnemyHp', 'enemyHp'], ['oCast', 'castBar'], ['oRunThrough', 'runThrough'], ['oWhiff', 'whiff'], ['oChain', 'freeChain']] as const)
      $<HTMLInputElement>(id).checked = o[k];
    this.setMute(o.mute);
  }

  syncHitboxToggle(): void {
    $<HTMLInputElement>('oBox').checked = this.g.opt.box;
  }

  /** Called every rendered frame. */
  readout(): void {
    const g = this.g;
    const p = g.controlled;
    if (p.char.id !== this.shown) {
      // Switched character: the move table follows.
      this.shown = p.char.id;
      this.charPick.value = p.char.id;
      this.renderTable();
    }
    const m = p.st === 'move' ? p.mv : null;
    this.out.move.textContent = m ? m.name : p.air && p.st === 'free' ? 'Airborne' : STATE_NAMES[p.st];
    this.out.frame.textContent = m ? `${p.mf} / ${totalFrames(m)}` : '—';
    this.out.phase.textContent = m ? PHASE_NAMES[phaseOf(m, p.mf)] : p.st === 'back' && p.inv > 0 ? 'Invulnerable' : '—';
    this.out.cancel.textContent = !m ? '—' : g.cancelOpen(p) ? 'Open' : p.conf || g.opt.whiff ? 'Closed' : 'Needs a hit';
    this.out.tp.textContent = String(Math.floor(p.tp));
    this.out.last.textContent = g.lastCombo ? `${g.lastCombo.hits} hits, ${g.lastCombo.dmg} damage` : '—';
    this.out.best.textContent = g.best ? `${g.best} damage` : '—';
    this.padReadout();
  }

  private padReadout(): void {
    const info = this.input.padInfo();
    const st = info
      ? `${info.id.replace(/\s*\(.*?Vendor.*$/i, '') || 'Gamepad'}${info.connected > 1 ? ` (pad ${info.index + 1} of ${info.connected}, player ${info.player + 1})` : ''}`
      : 'No gamepad yet. Connect one and press any button.';
    const held = info ? info.held.map(padName).join(' ') || '—' : '—';
    const axes = info ? `${(info.axes[0] ?? 0).toFixed(2)}, ${(info.axes[1] ?? 0).toFixed(2)}` : '—';
    if (this.pad.st.textContent !== st) this.pad.st.textContent = st;
    if (this.pad.held.textContent !== held) this.pad.held.textContent = held;
    if (this.pad.axes.textContent !== axes) this.pad.axes.textContent = axes;
    this.pad.warn.hidden = !info || info.mapping === 'standard';
  }

  private refocus(): void {
    this.canvas.focus({ preventScroll: true });
  }

  /** A party character's display name, from the party config. */
  private nameOf(charId: string): string {
    return partyConfig().find((s) => s.char === charId)?.name ?? CHARACTERS[charId].name;
  }

  private renderTable(): void {
    const t = this.g.moves;
    const prefix = `${this.charPick.value}.`;
    $('tb').innerHTML = ALL_DEFAULT_MOVES.filter(({ id }) => id.startsWith(prefix)).map(({ id }) => {
      const m = t[id];
      const cells = EDITABLE.map((k) => {
        const v = editGet(m, k);
        return v === undefined ? '<td class="muted">—</td>' : `<td><input type="number" inputmode="numeric" min="${minFor(k)}" max="999" data-id="${id}" data-k="${k}" value="${v}" aria-label="${m.name} ${k}"></td>`;
      }).join('');
      return `<tr><td>${m.name}</td><td>${m.inp}</td><td><span class="tier t${m.tier}">${TIER_NAMES[m.tier]}</span></td>${cells}</tr>`;
    }).join('');
  }

  private onEdit(el: HTMLInputElement): void {
    const id = el.dataset.id as string | undefined;
    const k = el.dataset.k as EditableKey | undefined;
    if (!id || !k || !this.g.moves[id] || editGet(this.g.moves[id], k) === undefined) return;
    const v = Math.round(Number(el.value));
    if (!Number.isFinite(v)) return;
    editSet(this.g.moves[id], k, Math.max(minFor(k), Math.min(999, v)));
    saveMoves(this.g.moves);
  }
}
