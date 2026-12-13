import {
  enemy, ENEMY_MODE_LABEL, ENEMY_MODES, MAX_ENEMIES, REPEAT_EVERY, repeatMoves, RULE_LABEL, setInParty, STAGE_LABEL,
  type MoveSlot, type SavedPresets, type TrainingSetup,
} from '../data/training';
import type { CharacterDef } from '../data/defs';
import { DIFFICULTY_LABEL, LOCK_LABEL, type RandomOptions } from '../data/random';
import type { EnemyMode, Rules } from '../engine/types';

/** What changed: who fights or where (restarts the fight), an enemy's behaviour (new controllers), or something that applies live. */
export type SetupChange = 'layout' | 'enemyMode' | 'live';

export interface SetupHooks {
  t: TrainingSetup;
  roster: { id: string; name: string }[];
  enemies: { id: string; name: string }[];
  /** An enemy type's data, for the moves it can repeat. */
  enemyDef(id: string): CharacterDef;
  presets: { room(): void; battle(): void; random(): void; iterate(): void; newRandom(): void };
  /** Random battle options (saved by changed(); used at the next roll). */
  random: { opts: RandomOptions; readonly last: { budget: number; cost: number; surrounded: boolean } | null; changed(): void };
  saved: SavedPresets;
  changed(what: SetupChange): void;
}

const RULES = Object.entries(RULE_LABEL) as [keyof Rules, string][];

const esc = (s: string) => s.replace(/[&<>"]/g, (c) => `&#${c.charCodeAt(0)};`);

/**
 * The Training card: presets, then who fights, against what, where, and by
 * which rules. Everything is saved; the training room and a battle are just
 * two settings of it.
 */
export class SetupPanel {
  constructor(
    private root: HTMLElement,
    private h: SetupHooks,
  ) {
    this.render();
  }

  render(): void {
    const { t, roster, enemies } = this.h;
    const sel = (id: string, opts: [string, string][], v: string, attrs = '') =>
      `<select${id ? ` id="${id}"` : ''}${attrs}>${opts.map(([k, l]) => `<option value="${k}"${k === v ? ' selected' : ''}>${esc(l)}</option>`).join('')}</select>`;
    const everyOpts: [string, string][] = [];
    for (let v = REPEAT_EVERY.min; v <= REPEAT_EVERY.max; v += REPEAT_EVERY.step) everyOpts.push([String(v), `every ${v} frames`]);
    const enemyRow = (e: TrainingSetup['enemies'][number], i: number) => {
      const at = (k: string) => ` data-e="${k}" data-i="${i}"`;
      const repeat =
        e.mode === 'repeat'
          ? sel('', repeatMoves(this.h.enemyDef(e.id)).map((m) => [m.slot, m.label]), e.move, at('move')) +
            sel('', everyOpts, String(e.every), at('every')) +
            `<label class="walk"><input type="checkbox"${at('walk')}${e.walk ? ' checked' : ''}>Walk in</label>`
          : '';
      return `<div class="enemy"><span class="muted">${i + 1}</span>${sel('', enemies.map((x) => [x.id, x.name]), e.id, at('type'))}${sel('', ENEMY_MODES.map((m) => [m, ENEMY_MODE_LABEL[m]]), e.mode, at('mode'))}${repeat}<button${at('del')} aria-label="Remove enemy ${i + 1}">Remove</button></div>`;
    };
    this.root.innerHTML = `
<div class="row"><span class="lbl">Presets</span><button id="sRoom">Training room</button><button id="sBattle">Battle</button><button id="sRandom">Random battle</button><button id="sIterate">Iterate</button><button id="sSave">Save as preset</button></div>
${this.h.saved
      .names()
      .map(
        (n, i) =>
          `<div class="row saved"><span class="name">${esc(n)}</span><button data-load="${i}">Load</button><button data-over="${i}">Save over</button><button data-del="${i}">Delete</button></div>`,
      )
      .join('')}
${this.randomOptions()}
<fieldset><legend>Party</legend><div class="opts">${roster
      .map((r) => {
        const slot = t.party.indexOf(r.id);
        const only = slot >= 0 && t.party.length === 1;
        return `<label><input type="checkbox" data-party="${r.id}"${slot >= 0 ? ' checked' : ''}${only ? ' disabled' : ''}>${esc(r.name)}${slot >= 0 ? ` <span class="muted">slot ${slot + 1}</span>` : ''}</label>`;
      })
      .join('')}</div></fieldset>
<fieldset><legend>Enemies (up to ${MAX_ENEMIES})</legend>${t.enemies.map(enemyRow).join('')}
<div class="row"><button id="sAdd"${t.enemies.length >= MAX_ENEMIES ? ' disabled' : ''}>Add enemy</button>${
      t.enemies.length > 1 ? `<label for="sAll" class="muted">All of them:</label>${sel('sAll', [['', 'Set behaviour…'], ...ENEMY_MODES.map((m): [string, string] => [m, ENEMY_MODE_LABEL[m]])], '')}` : ''
    }</div></fieldset>
<div class="row"><label for="sStage">Stage</label>${sel('sStage', Object.entries(STAGE_LABEL), t.stage)}</div>
<fieldset><legend>Rules</legend><div class="opts">${RULES.map(
      ([k, l]) =>
        `<label><input type="checkbox" data-rule="${k}"${t.rules[k] ? ' checked' : ''}${k === 'respawn' && t.rules.outcome ? ' disabled' : ''}>${esc(l)}</label>`,
    ).join('')}</div></fieldset>`;
    this.wire();
  }

  /** The Random battle options (Random battle and Iterate roll by them). */
  private randomOptions(): string {
    const o = this.h.random.opts;
    const sel = (k: string, opts: [string, string][], v: string, label: string) =>
      `<select data-r="${k}" aria-label="${label}">${opts.map(([x, l]) => `<option value="${x}"${x === v ? ' selected' : ''}>${esc(l)}</option>`).join('')}</select>`;
    const sizes: [string, string][] = [1, 2, 3, 4].map((n) => [String(n), String(n)]);
    const last = this.h.random.last;
    return `<fieldset><legend>Random battle</legend>
<div class="row"><span class="lbl">Party</span>${sel('lock', Object.entries(LOCK_LABEL), o.lock, 'Party')}${
      o.lock === 'party' ? '' : `<span class="muted">size</span>${sel('min', sizes, String(o.size[0]), 'Smallest party')}<span class="muted">to</span>${sel('max', sizes, String(o.size[1]), 'Largest party')}`
    }</div>
<div class="row"><span class="lbl">Difficulty</span>${sel('difficulty', Object.entries(DIFFICULTY_LABEL), o.difficulty, 'Difficulty')}<label><input type="checkbox" data-r="lockEnemies"${o.lockEnemies ? ' checked' : ''}>Keep the enemy group</label><label><input type="checkbox" data-r="surround"${o.surround ? ' checked' : ''}>Can start surrounded</label></div>
<div class="row"><button id="sReroll">New random battle</button><span class="muted">Random battle and Iterate roll by these.${
      last ? ` Last roll: budget ${last.budget}, enemies cost ${last.cost}${last.surrounded ? ', surrounded' : ''}.` : ''
    }</span></div></fieldset>`;
  }

  private wire(): void {
    const { t } = this.h;
    const $ = <T extends HTMLElement>(id: string) => this.root.querySelector<T>(`#${id}`)!;
    const done = (what: SetupChange) => {
      this.render();
      this.h.changed(what);
    };
    $('sRoom').addEventListener('click', () => {
      this.h.presets.room();
      done('layout');
    });
    $('sBattle').addEventListener('click', () => {
      this.h.presets.battle();
      done('layout');
    });
    $('sRandom').addEventListener('click', () => {
      this.h.presets.random();
      done('layout');
    });
    $('sReroll').addEventListener('click', () => {
      this.h.presets.newRandom();
      done('layout');
    });
    // Random battle options: saved, used at the next roll.
    const ro = this.h.random.opts;
    for (const el of this.root.querySelectorAll<HTMLInputElement | HTMLSelectElement>('[data-r]'))
      el.addEventListener('change', () => {
        const v = el.value;
        switch (el.dataset.r) {
          case 'lock': ro.lock = v as RandomOptions['lock']; break;
          case 'min': ro.size = [Number(v), Math.max(Number(v), ro.size[1])]; break;
          case 'max': ro.size = [Math.min(Number(v), ro.size[0]), Number(v)]; break;
          case 'difficulty': ro.difficulty = v as RandomOptions['difficulty']; break;
          case 'lockEnemies': ro.lockEnemies = (el as HTMLInputElement).checked; break;
          case 'surround': ro.surround = (el as HTMLInputElement).checked; break;
        }
        this.h.random.changed();
        this.render();
      });
    $('sIterate').addEventListener('click', () => {
      this.h.presets.iterate();
      done('layout');
    });
    $('sSave').addEventListener('click', () => {
      const name = prompt('Name this preset', `Preset ${this.h.saved.names().length + 1}`);
      if (name === null) return;
      this.h.saved.save(name);
      this.render();
    });
    const each = (attr: string, act: (i: number) => void) => {
      for (const el of this.root.querySelectorAll<HTMLButtonElement>(`[data-${attr}]`)) el.addEventListener('click', () => act(Number(el.dataset[attr])));
    };
    each('load', (i) => {
      this.h.saved.load(i);
      done('layout');
    });
    each('over', (i) => {
      this.h.saved.overwrite(i);
      this.render();
    });
    each('del', (i) => {
      if (!confirm(`Delete the preset "${this.h.saved.names()[i]}"?`)) return;
      this.h.saved.remove(i);
      this.render();
    });
    for (const el of this.root.querySelectorAll<HTMLInputElement>('[data-party]'))
      el.addEventListener('change', () => {
        setInParty(t, el.dataset.party!, el.checked);
        done('layout');
      });
    // Enemy rows: type and add / remove restart the fight; behaviour gets new controllers; the repeat settings apply live.
    for (const el of this.root.querySelectorAll<HTMLInputElement | HTMLSelectElement | HTMLButtonElement>('[data-e]')) {
      const e = t.enemies[Number(el.dataset.i)];
      const k = el.dataset.e;
      if (k === 'del')
        el.addEventListener('click', () => {
          t.enemies.splice(t.enemies.indexOf(e), 1);
          done('layout');
        });
      else
        el.addEventListener('change', () => {
          const v = el.value;
          if (k === 'type') {
            e.id = v;
            // A move this type doesn't have falls back to its neutral attack.
            if (!repeatMoves(this.h.enemyDef(v)).some((m) => m.slot === e.move)) e.move = 'atk.n';
            done('layout');
          } else if (k === 'mode') {
            e.mode = v as EnemyMode;
            done('enemyMode');
          } else if (k === 'move') {
            e.move = v as MoveSlot;
            done('live');
          } else if (k === 'every') {
            e.every = Number(v);
            done('live');
          } else if (k === 'walk') {
            e.walk = (el as HTMLInputElement).checked;
            done('live');
          }
        });
    }
    $('sAdd').addEventListener('click', () => {
      // A copy of the last one (type and behaviour), or a dummy.
      const last = t.enemies[t.enemies.length - 1];
      t.enemies.push(last ? { ...last } : enemy('dummy', 'stand'));
      done('layout');
    });
    this.root.querySelector<HTMLSelectElement>('#sAll')?.addEventListener('change', (ev) => {
      const v = (ev.target as HTMLSelectElement).value as EnemyMode;
      if (!v) return;
      for (const e of t.enemies) e.mode = v;
      done('enemyMode');
    });
    $<HTMLSelectElement>('sStage').addEventListener('change', (ev) => {
      t.stage = (ev.target as HTMLSelectElement).value as TrainingSetup['stage'];
      done('layout');
    });
    for (const el of this.root.querySelectorAll<HTMLInputElement>('[data-rule]'))
      el.addEventListener('change', () => {
        const k = el.dataset.rule as keyof Rules;
        t.rules[k] = el.checked;
        // Win / lose changes how the fight starts and ends: start it over.
        done(k === 'outcome' ? 'layout' : 'live');
      });
  }
}
