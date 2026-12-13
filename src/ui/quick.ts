import type { RandomOptions } from '../data/random';
import { enemy, MAX_ENEMIES, setInParty, type TrainingSetup } from '../data/training';
import type { SetupChange } from './setup';

export interface QuickHooks {
  t: TrainingSetup;
  roster: { id: string; name: string }[];
  enemies: { id: string; name: string }[];
  presets: { room(): void; battle(): void; random(): void; iterate(): void; newRandom(): void };
  /** Saves and applies the change (main redraws the other setup views). */
  changed(what: SetupChange): void;
  /** Random battle options: keep the party or the enemy group across rolls (saved by changed(); used at the next roll). */
  random: { opts: RandomOptions; changed(): void };
}

const esc = (s: string) => s.replace(/[&<>"]/g, (c) => `&#${c.charCodeAt(0)};`);

/**
 * The quick settings above the arena, next to the sound button: the
 * presets, whether random battles keep the party or the enemies, who's in
 * the party, and how many of each enemy type. The Training card (and the
 * menu) have the rest, such as each enemy's behaviour.
 */
export class QuickBar {
  constructor(
    private root: HTMLElement,
    private h: QuickHooks,
  ) {
    this.root.addEventListener('click', (e) => this.click(e));
    this.render();
  }

  render(): void {
    const { t, roster, enemies } = this.h;
    const count = (id: string) => t.enemies.filter((e) => e.id === id).length;
    const full = t.enemies.length >= MAX_ENEMIES;
    this.root.innerHTML = `
<div class="qgroup" role="group" aria-label="Presets"><span class="qlbl">Preset</span><button data-q="room">Training</button><button data-q="battle">Battle</button><button data-q="random" title="A random party and enemies, by the Random battle options on the Training card">Random battle</button><button data-q="iterate" title="Random battles with a feedback form when each ends">Iterate</button></div>
<div class="qgroup" role="group" aria-label="Random battles keep"><span class="qlbl">Random keeps</span><button data-keep="party" aria-pressed="${this.h.random.opts.lock === 'party'}" title="Random battles keep the party as it is">Party</button><button data-keep="enemies" aria-pressed="${this.h.random.opts.lockEnemies}" title="Random battles keep the enemy group as it is">Enemies</button></div>
<div class="qgroup" role="group" aria-label="Party"><span class="qlbl">Party</span>${roster
      .map((r) => {
        const on = t.party.includes(r.id);
        // The last one in the party can't be taken out.
        const only = on && t.party.length === 1;
        return `<button data-party="${r.id}" aria-pressed="${on}"${only ? ' disabled' : ''}>${esc(r.name)}</button>`;
      })
      .join('')}</div>
<div class="qgroup" role="group" aria-label="Enemies"><span class="qlbl">Enemies</span>${enemies
      .map((e) => {
        const n = count(e.id);
        return `<span class="qcount"><button data-less="${e.id}" aria-label="One fewer ${esc(e.name)}"${n ? '' : ' disabled'}>−</button><span>${esc(e.name)} <b>${n}</b></span><button data-more="${e.id}" aria-label="One more ${esc(e.name)}"${full ? ' disabled' : ''}>+</button></span>`;
      })
      .join('')}</div>`;
  }

  private click(e: MouseEvent): void {
    const el = (e.target as HTMLElement).closest('button');
    if (!el || el.disabled) return;
    const { t } = this.h;
    const d = el.dataset;
    if (d.q === 'room') this.h.presets.room();
    else if (d.q === 'battle') this.h.presets.battle();
    else if (d.q === 'random') this.h.presets.random();
    else if (d.q === 'iterate') this.h.presets.iterate();
    else if (d.keep) {
      // Used at the next roll; nothing restarts.
      const o = this.h.random.opts;
      if (d.keep === 'party') o.lock = o.lock === 'party' ? 'none' : 'party';
      else o.lockEnemies = !o.lockEnemies;
      this.h.random.changed();
      this.render();
      return;
    } else if (d.party) setInParty(t, d.party, !t.party.includes(d.party));
    else if (d.more) {
      if (t.enemies.length >= MAX_ENEMIES) return;
      // Another of that type behaves like the last one of it (or on its own AI).
      const like = [...t.enemies].reverse().find((x) => x.id === d.more);
      t.enemies.push(like ? { ...like } : enemy(d.more));
    } else if (d.less) {
      const i = t.enemies.map((x) => x.id).lastIndexOf(d.less);
      if (i < 0) return;
      t.enemies.splice(i, 1);
    } else return;
    this.h.changed('layout');
  }
}
