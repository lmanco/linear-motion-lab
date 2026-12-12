import type { Battle } from '../battle/battle';
import { alive } from '../battle/fighter';
import type { CharacterDef, Dir } from '../data/defs';
import { artesOf, DIRS, SHORTCUT_DIRS, type Loadout } from '../data/loadout';
import type { Move } from '../data/moves';
import {
  ENEMY_MODE_LABEL, ENEMY_MODES, MAX_EACH, RULE_LABEL, setEnemyCount, setInParty, STAGE_LABEL,
  type SavedPresets, type TrainingSetup,
} from '../data/training';
import { clampFeel, DEFAULT_FEEL, feel, FEEL_LABEL, FEEL_RANGE, feelText, type Feel } from '../engine/feel';
import type { ControlMode, LabOptions, Rules } from '../engine/types';
import type { SetupChange } from './setup';
import type { BattleMenu, MenuItem, MenuPage } from './menu';

/** What the menu pages need from main. */
export interface MenuContext {
  game: Battle;
  menu: BattleMenu;
  /** Party members that can be set up (all configured ones, even in training), with display names. */
  roster: { def: CharacterDef; name: string }[];
  loadout: Loadout;
  saveLoadout(): void;
  /** After a switch: the formation changed (main saves it). */
  formationChanged(): void;
  /** The training setup, shared with the Training card; changed() saves it and applies it. */
  training: {
    t: TrainingSetup;
    enemies: { id: string; name: string }[];
    presets: { room(): void; battle(): void };
    saved: SavedPresets;
    changed(what: SetupChange): void;
  };
  /** Lab options, shared with the Lab settings card; changed() updates the card. */
  lab: { opt: LabOptions; changed(): void; reset(): void };
  /** A character's formation slot (0 is yours), and its control mode, and setting that mode. */
  slotOf(id: string): number;
  modeOf(id: string): ControlMode;
  setMode(id: string, m: ControlMode): void;
}

const DIR_LABEL: Record<Dir, string> = { n: 'Neutral', up: '↑', down: '↓', side: '← / →' };
const SC_LABEL = { up: '↑', right: '→', down: '↓', left: '←' } as const;

/** The battle menu's first page. */
export function mainPage(c: MenuContext): MenuPage {
  return {
    title: 'Menu',
    items: () => [
      { label: 'Switch character', run: () => c.menu.push(switchPage(c)) },
      { label: 'Artes', detail: 'Control mode, slots, shortcuts', run: () => c.menu.push(whosePage(c, 'Artes', (i) => c.menu.push(artesPage(c, i)))) },
      { label: 'Training', detail: 'Who fights, rules', run: () => c.menu.push(trainingPage(c)) },
      { label: 'Lab settings', detail: 'Hitboxes, cancels, feel', run: () => c.menu.push(labPage(c)) },
      { label: 'Close', run: () => c.menu.close() },
    ],
  };
}

const nameOf = (c: MenuContext, id: string) => c.roster.find((r) => r.def.id === id)?.name ?? id;
const arteName = (c: MenuContext, char: string, move: string | null) =>
  move ? (c.roster.find((r) => r.def.id === char)?.def.moves.find((m) => m.id === move)?.name ?? move) : '—';
const arteDetail = (m: Move) =>
  `${m.tier === 2 ? 'Arcane, ' : ''}${m.air === 'jump' ? 'air (jumps), ' : m.air ? 'ground and air, ' : ''}${m.tp} TP`;

/**
 * Switch: take control of another party member (they trade formation places
 * with you). Who's in the party is set in the Training card.
 */
function switchPage(c: MenuContext): MenuPage {
  const g = c.game;
  return {
    title: 'Switch character',
    items: () => {
      return g.fighters.filter((f) => f.team === 'party').map((f): MenuItem => ({
        label: f.name,
        current: f === g.controlled,
        disabled: !alive(f),
        detail: !alive(f) ? 'KO' : f === g.controlled ? 'Controlling' : `${Math.ceil(f.hp)} HP`,
        run: () => {
          if (f !== g.controlled && g.switchTo(f)) c.formationChanged();
          c.menu.close();
        },
      }));
    },
  };
}

/** Pick a party member, then do something with their roster index. */
function whosePage(c: MenuContext, title: string, then: (i: number) => void): MenuPage {
  return {
    title,
    items: () => c.roster.map((r, i): MenuItem => ({ label: r.name, run: () => then(i) })),
  };
}

export const MODE_LABEL: Record<ControlMode, string> = { manual: 'Manual', semi: 'Semi-auto', auto: 'Auto' };
const MODES: ControlMode[] = ['manual', 'semi', 'auto'];

/**
 * One member's artes. Their control mode is at the top (attack cycles it). On
 * Manual or Semi-auto you set the arte directions and shortcuts; on Auto it
 * lists every arte, and attack switches one on or off for the AI.
 */
function artesPage(c: MenuContext, i: number): MenuPage {
  const { def, name } = c.roster[i];
  return {
    title: `${name}: artes`,
    items: () => {
      const mode = c.modeOf(def.id);
      const control: MenuItem = {
        // The mode belongs to the formation slot they're in, not to them.
        label: `Control (slot ${c.slotOf(def.id) + 1})`,
        detail: MODE_LABEL[mode],
        run: () => {
          c.setMode(def.id, MODES[(MODES.indexOf(mode) + 1) % MODES.length]);
          c.menu.refresh();
        },
      };
      if (mode === 'auto') {
        const off = c.loadout.off[def.id];
        const grid = artesOf(def).map((m, k): MenuItem => {
          const on = !off.includes(m.id);
          return {
            section: k === 0 ? 'Artes it uses (attack: on / off)' : undefined,
            cell: true,
            label: m.name,
            detail: on ? `${m.tp} TP` : 'Off',
            off: !on,
            run: () => {
              if (on) off.push(m.id);
              else off.splice(off.indexOf(m.id), 1);
              c.saveLoadout();
              c.menu.refresh();
            },
          };
        });
        return [control, ...grid];
      }
      const set = c.loadout.artes[def.id];
      const scs = c.loadout.shortcuts[def.id];
      const slots = DIRS.map((d, k): MenuItem => ({
        section: k === 0 ? 'Arte button' : undefined,
        label: `Arte ${DIR_LABEL[d]}`,
        detail: arteName(c, def.id, set[d]),
        run: () =>
          c.menu.push(
            pickArte(c, def, `${name}: arte ${DIR_LABEL[d]}`, set[d], (id) => {
              set[d] = id;
              c.game.applyLoadout();
              c.saveLoadout();
            }),
          ),
      }));
      const shortcuts = SHORTCUT_DIRS.map((d, k): MenuItem => {
        const sc = scs[k];
        return {
          section: k === 0 ? 'Shortcuts (right stick / 1–4)' : undefined,
          label: `Shortcut ${SC_LABEL[d]} (${k + 1})`,
          detail: sc ? `${sc.char === def.id ? '' : nameOf(c, sc.char) + ': '}${arteName(c, sc.char, sc.move)}` : '—',
          run: () =>
            c.menu.push(
              whosePage(c, `${name}: shortcut ${SC_LABEL[d]}, whose arte`, (j) => {
                const who = c.roster[j];
                c.menu.push(
                  pickArte(c, who.def, `${name}: shortcut ${SC_LABEL[d]}, ${who.name}`, sc?.char === who.def.id ? sc.move : null, (id) => {
                    scs[k] = id ? { char: who.def.id, move: id } : null;
                    c.saveLoadout();
                    // Back to this page (past the character pick).
                    c.menu.pop();
                  }),
                );
              }),
            ),
        };
      });
      return [control, ...slots, ...shortcuts];
    },
  };
}

/** Choose one of a character's artes (or none) for a slot. */
function pickArte(c: MenuContext, def: CharacterDef, title: string, current: string | null, set: (id: string | null) => void): MenuPage {
  return {
    title,
    items: () => [
      ...artesOf(def).map((m): MenuItem => ({
        label: m.name,
        current: m.id === current,
        detail: arteDetail(m),
        run: () => {
          set(m.id);
          c.menu.pop();
        },
      })),
      {
        label: 'Empty',
        current: current === null,
        run: () => {
          set(null);
          c.menu.pop();
        },
      },
    ],
  };
}

/** Steps through a list of values: d is -1 or 1, wrapping round. */
const step = <T>(list: readonly T[], cur: T, d: number): T => list[(list.indexOf(cur) + d + list.length) % list.length];
const onOff = (v: boolean) => (v ? 'On' : 'Off');

/**
 * The training setup, as the Training card has it: presets, who fights,
 * where, how enemies behave, and the rules. Left / right (or attack) change
 * a setting; changing who fights or where restarts the fight.
 */
function trainingPage(c: MenuContext): MenuPage {
  const tr = c.training;
  return {
    title: 'Training',
    items: () => {
      const t = tr.t;
      const apply = (what: SetupChange) => {
        tr.changed(what);
        c.menu.refresh();
      };
      const choice = <T extends string>(section: string | undefined, label: string, list: readonly T[], cur: T, names: Record<T, string>, set: (v: T) => void, what: SetupChange): MenuItem => {
        const change = (d: -1 | 1) => {
          set(step(list, cur, d));
          tr.changed(what);
        };
        return { section, label, detail: names[cur], adjust: change, run: () => (change(1), c.menu.refresh()) };
      };
      const presets: MenuItem[] = [
        { section: 'Presets', label: 'Training room', detail: 'You and the dummy', run: () => (tr.presets.room(), apply('layout')) },
        { label: 'Battle', detail: 'Whole party, real rules', run: () => (tr.presets.battle(), apply('layout')) },
        ...tr.saved.names().map((n, i): MenuItem => ({ label: n, detail: 'Saved', run: () => c.menu.push(presetPage(c, i)) })),
        {
          label: 'Save current setup as preset',
          detail: `Preset ${tr.saved.names().length + 1}`,
          run: () => {
            tr.saved.save();
            // The card lists it too.
            tr.changed('live');
            c.menu.refresh();
          },
        },
      ];
      const party = c.roster.map((r, k): MenuItem => {
        const slot = t.party.indexOf(r.def.id);
        const toggle = () => {
          setInParty(t, r.def.id, slot < 0);
          tr.changed('layout');
        };
        return {
          section: k === 0 ? 'Party' : undefined,
          label: r.name,
          detail: slot >= 0 ? `Slot ${slot + 1}` : 'Out',
          // The last one in can't leave.
          disabled: slot >= 0 && t.party.length === 1,
          adjust: toggle,
          run: () => (toggle(), c.menu.refresh()),
        };
      });
      const enemies = tr.enemies.map((e, k): MenuItem => {
        const n = t.enemies.filter((x) => x === e.id).length;
        const set = (m: number) => {
          setEnemyCount(t, e.id, m);
          tr.changed('layout');
        };
        return {
          section: k === 0 ? 'Enemies' : undefined,
          label: e.name,
          detail: String(n),
          adjust: (d) => set((n + d + MAX_EACH + 1) % (MAX_EACH + 1)),
          run: () => (set((n + 1) % (MAX_EACH + 1)), c.menu.refresh()),
        };
      });
      const where: MenuItem[] = [
        choice('Stage and behaviour', 'Stage', ['room', 'wide'] as const, t.stage, STAGE_LABEL, (v) => (t.stage = v), 'layout'),
        choice(undefined, 'Enemy behaviour', ENEMY_MODES, t.enemyMode, ENEMY_MODE_LABEL, (v) => (t.enemyMode = v), 'enemyMode'),
      ];
      const rules = (Object.keys(RULE_LABEL) as (keyof Rules)[]).map((k, i): MenuItem => {
        const toggle = () => {
          t.rules[k] = !t.rules[k];
          // Win / lose changes how the fight starts and ends: start it over.
          tr.changed(k === 'outcome' ? 'layout' : 'live');
        };
        return {
          section: i === 0 ? 'Rules' : undefined,
          label: RULE_LABEL[k],
          detail: onOff(t.rules[k]),
          // Respawning only matters without win / lose.
          disabled: k === 'respawn' && t.rules.outcome,
          adjust: toggle,
          run: () => (toggle(), c.menu.refresh()),
        };
      });
      return [...presets, ...party, ...enemies, ...where, ...rules];
    },
  };
}

/** One saved preset: load it, save the current setup over it, or delete it (asks first). */
function presetPage(c: MenuContext, i: number): MenuPage {
  const tr = c.training;
  const name = () => tr.saved.names()[i] ?? '';
  return {
    title: name(),
    items: () => [
      {
        label: 'Load',
        detail: 'Restarts the fight',
        run: () => {
          tr.saved.load(i);
          tr.changed('layout');
          c.menu.pop();
        },
      },
      {
        label: 'Save over',
        detail: 'With the current setup',
        run: () => {
          tr.saved.overwrite(i);
          // The card lists presets too.
          tr.changed('live');
          c.menu.pop();
        },
      },
      {
        label: 'Delete',
        run: () =>
          c.menu.push({
            title: `Delete “${name()}”?`,
            items: () => [
              { label: 'Keep it', run: () => c.menu.pop() },
              {
                label: 'Delete',
                detail: "Can't be undone",
                run: () => {
                  tr.saved.remove(i);
                  tr.changed('live');
                  // Back past this preset's page to the Training page.
                  c.menu.pop();
                  c.menu.pop();
                },
              },
            ],
          }),
      },
    ],
  };
}

/** The Lab settings card's toggles, and a reset. */
function labPage(c: MenuContext): MenuPage {
  const lab = c.lab;
  const OPTS: [keyof LabOptions, string][] = [
    ['box', 'Show hitboxes'],
    ['slow', 'Half speed'],
    ['enemyHp', 'Enemy HP bars'],
    ['whiff', 'Cancel on whiff'],
    ['freeChain', 'Free arte chaining'],
    ['mute', 'Mute'],
  ];
  return {
    title: 'Lab settings',
    items: () => [
      ...OPTS.map(([k, label]): MenuItem => {
        const toggle = () => {
          lab.opt[k] = !lab.opt[k];
          lab.changed();
        };
        return { label, detail: onOff(lab.opt[k]), adjust: toggle, run: () => (toggle(), c.menu.refresh()) };
      }),
      ...(Object.keys(FEEL_RANGE) as (keyof Feel)[]).map((k, i): MenuItem => {
        const r = FEEL_RANGE[k];
        const set = (d: number) => {
          // Wraps round at the ends, like the other settings.
          const v = feel[k] + d * r.step;
          feel[k] = v > r.max + 1e-6 ? r.min : v < r.min - 1e-6 ? r.max : clampFeel(k, v);
          lab.changed();
        };
        return {
          section: i === 0 ? 'Feel' : undefined,
          label: FEEL_LABEL[k],
          detail: feelText(k, feel[k]),
          adjust: (d) => set(d),
          run: () => (set(1), c.menu.refresh()),
        };
      }),
      {
        label: 'Reset feel',
        run: () => {
          Object.assign(feel, DEFAULT_FEEL);
          lab.changed();
          c.menu.refresh();
        },
      },
      {
        section: 'Fight',
        label: 'Reset the fight',
        run: () => {
          lab.reset();
          c.menu.close();
        },
      },
    ],
  };
}
