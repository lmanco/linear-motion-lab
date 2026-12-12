import {
  DUMMY_MODE_LABEL, DUMMY_MODES, ENEMY_MODE_LABEL, ENEMY_MODES, MAX_EACH, RULE_LABEL, setEnemyCount, setInParty, STAGE_LABEL,
  type SavedPresets, type TrainingSetup,
} from '../data/training';
import type { DummyMode, EnemyMode, Rules } from '../engine/types';

/** What changed: who fights or where (restarts the fight), enemy behaviour, or something that applies live. */
export type SetupChange = 'layout' | 'enemyMode' | 'live';

export interface SetupHooks {
  t: TrainingSetup;
  roster: { id: string; name: string }[];
  enemies: { id: string; name: string }[];
  presets: { room(): void; battle(): void };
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
    const count = (id: string) => t.enemies.filter((e) => e === id).length;
    const sel = (id: string, opts: [string, string][], v: string) =>
      `<select id="${id}">${opts.map(([k, l]) => `<option value="${k}"${k === v ? ' selected' : ''}>${esc(l)}</option>`).join('')}</select>`;
    this.root.innerHTML = `
<div class="row"><span class="lbl">Presets</span><button id="sRoom">Training room</button><button id="sBattle">Battle</button><button id="sSave">Save as preset</button></div>
${this.h.saved
      .names()
      .map(
        (n, i) =>
          `<div class="row saved"><span class="name">${esc(n)}</span><button data-load="${i}">Load</button><button data-over="${i}">Save over</button><button data-del="${i}">Delete</button></div>`,
      )
      .join('')}
<fieldset><legend>Party</legend><div class="opts">${roster
      .map((r) => {
        const slot = t.party.indexOf(r.id);
        const only = slot >= 0 && t.party.length === 1;
        return `<label><input type="checkbox" data-party="${r.id}"${slot >= 0 ? ' checked' : ''}${only ? ' disabled' : ''}>${esc(r.name)}${slot >= 0 ? ` <span class="muted">slot ${slot + 1}</span>` : ''}</label>`;
      })
      .join('')}</div></fieldset>
<fieldset><legend>Enemies</legend><div class="counts">${enemies
      .map(
        (e) =>
          `<label>${esc(e.name)}${sel(`sE-${e.id}`, Array.from({ length: MAX_EACH + 1 }, (_, n) => [String(n), String(n)]), String(count(e.id)))}</label>`,
      )
      .join('')}</div></fieldset>
<div class="row"><label for="sStage">Stage</label>${sel('sStage', Object.entries(STAGE_LABEL), t.stage)}</div>
<div class="row"><label for="sAi">Enemies</label>${sel('sAi', ENEMY_MODES.map((m) => [m, ENEMY_MODE_LABEL[m]]), t.enemyMode)}</div>
<div class="row"><label for="sDummy">Dummy</label>${sel('sDummy', DUMMY_MODES.map((m) => [m, DUMMY_MODE_LABEL[m]]), t.dummyMode)}</div>
<fieldset><legend>Rules</legend><div class="opts">${RULES.map(
      ([k, l]) =>
        `<label><input type="checkbox" data-rule="${k}"${t.rules[k] ? ' checked' : ''}${k === 'respawn' && t.rules.outcome ? ' disabled' : ''}>${esc(l)}</label>`,
    ).join('')}</div></fieldset>`;
    this.wire();
  }

  private wire(): void {
    const { t, enemies } = this.h;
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
    for (const e of enemies) {
      const el = $<HTMLSelectElement>(`sE-${e.id}`);
      el.addEventListener('change', () => {
        setEnemyCount(t, e.id, Number(el.value));
        done('layout');
      });
    }
    $<HTMLSelectElement>('sStage').addEventListener('change', (ev) => {
      t.stage = (ev.target as HTMLSelectElement).value as TrainingSetup['stage'];
      done('layout');
    });
    $<HTMLSelectElement>('sAi').addEventListener('change', (ev) => {
      t.enemyMode = (ev.target as HTMLSelectElement).value as EnemyMode;
      done('enemyMode');
    });
    $<HTMLSelectElement>('sDummy').addEventListener('change', (ev) => {
      t.dummyMode = (ev.target as HTMLSelectElement).value as DummyMode;
      done('live');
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
