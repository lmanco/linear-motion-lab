import { DIFFICULTY_LABEL, LOCK_LABEL, type RandomOptions } from '../data/random';
import type { Battle } from '../battle/battle';
import { alive } from '../battle/fighter';
import type { CharacterDef, Dir } from '../data/defs';
import { artesOf, DIRS, SHORTCUT_DIRS, STRATEGY_LABEL, STRATEGY_LIST, type Loadout } from '../data/loadout';
import type { Move } from '../data/moves';
import {
  enemy, enemySummary, ENEMY_MODE_LABEL, ENEMY_MODES, MAX_ENEMIES, REPEAT_EVERY, repeatMoves, RULE_LABEL, setInParty, STAGE_LABEL,
  type SavedPresets, type TrainingSetup,
} from '../data/training';
import { clampFeel, COMBO_RULES, DEFAULT_FEEL, ENEMY_SETTINGS, feel, FEEL_LABEL, FEEL_RANGE, feelText, type Feel } from '../engine/feel';
import type { ControlMode, LabOptions, Rules } from '../engine/types';
import type { SetupChange } from './setup';
import type { BattleMenu, MenuItem, MenuPage } from './menu';

/** What the menu pages need from main. */
export interface MenuContext {
  game: Battle;
  menu: BattleMenu;
  /** The player who opened the menu (0 is player 1): Switch acts for them. */
  player: number;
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
    enemyDef(id: string): CharacterDef;
    presets: { room(): void; battle(): void; random(): void; iterate(): void; newRandom(): void };
    random: { opts: RandomOptions; changed(): void };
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

/**
 * The battle menu's first page: a bar of icons, in the order a battle menu
 * of this kind usually has them (Equipment and Items aren't built yet, so
 * they're shown dimmed and do nothing). Training and Lab settings are lab
 * tools, not part of a game's menu, so they sit apart at the right.
 */
export function mainPage(c: MenuContext): MenuPage {
  // Shown dimmed with "Not yet" under them; picking one does nothing.
  const soon = { off: true, detail: 'Not yet', run: () => {} };
  return {
    title: 'Menu',
    bar: true,
    items: () => [
      { label: 'Artes', icon: 'artes', run: () => c.menu.push(whosePage(c, 'Artes', (i) => c.menu.push(artesPage(c, i)))) },
      { label: 'Equipment', icon: 'equipment', ...soon },
      { label: 'Strategy', icon: 'strategy', run: () => c.menu.push(strategyPage(c)) },
      { label: 'Items', icon: 'items', ...soon },
      { label: 'Switch', icon: 'switch', run: () => c.menu.push(switchPage(c)) },
      { label: 'Training', icon: 'training', apart: 'Lab', run: () => c.menu.push(trainingPage(c)) },
      { label: 'Lab settings', icon: 'lab', run: () => c.menu.push(labPage(c)) },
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
      const me = g.playerFighter(c.player) ?? g.controlled;
      return g.fighters.filter((f) => f.team === 'party').map((f): MenuItem => ({
        label: f.name,
        current: f === me,
        // Another player's character can't be taken.
        disabled: !alive(f) || (f !== me && g.isPlayer(f)),
        detail: !alive(f) ? 'KO' : f === me ? 'Controlling' : g.isPlayer(f) ? `Player ${g.slotOf(f) + 1}` : `${Math.ceil(f.hp)} HP`,
        run: () => {
          if (f !== me && g.switchTo(f, me)) c.formationChanged();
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

/** A member's strategy as a setting: left / right (or attack) cycles it. */
function strategyItem(c: MenuContext, id: string, label: string): MenuItem {
  const change = (d: -1 | 1) => {
    c.loadout.strategy[id] = step(STRATEGY_LIST, c.loadout.strategy[id], d);
    c.saveLoadout();
  };
  return { label, detail: STRATEGY_LABEL[c.loadout.strategy[id]], adjust: change, run: () => (change(1), c.menu.refresh()) };
}

/**
 * Strategy: how party AI plays each member (whenever it does: on Auto, or
 * with no player in the slot). "Whole party" sets everyone at once.
 */
function strategyPage(c: MenuContext): MenuPage {
  return {
    title: 'Strategy',
    items: () => {
      const ids = c.roster.map((r) => r.def.id);
      const first = c.loadout.strategy[ids[0]];
      const same = ids.every((id) => c.loadout.strategy[id] === first);
      const all = (d: -1 | 1) => {
        const v = step(STRATEGY_LIST, first, same ? d : 0);
        for (const id of ids) c.loadout.strategy[id] = v;
        c.saveLoadout();
      };
      return [
        { label: 'Whole party', detail: same ? STRATEGY_LABEL[first] : 'Mixed', adjust: all, run: () => (all(1), c.menu.refresh()) },
        ...c.roster.map((r, k) => ({ ...strategyItem(c, r.def.id, r.name), section: k === 0 ? 'Each member' : undefined })),
      ];
    },
  };
}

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
      const strategy = strategyItem(c, def.id, 'Strategy (AI)');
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
        return [control, strategy, ...grid];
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
      return [control, strategy, ...slots, ...shortcuts];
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
        { label: 'Random battle', detail: 'By the options below', run: () => (tr.presets.random(), apply('layout')) },
        { label: 'Iterate', detail: 'Random battles, a note after each', run: () => (tr.presets.iterate(), apply('layout')) },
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
      // Random battle options: saved, used at the next roll.
      const ro = tr.random.opts;
      const sizes = [1, 2, 3, 4] as const;
      const sizeItem = (label: string, i: 0 | 1): MenuItem => {
        const change = (d: -1 | 1) => {
          const v = Math.min(4, Math.max(1, ro.size[i] + d));
          ro.size = i === 0 ? [v, Math.max(v, ro.size[1])] : [Math.min(v, ro.size[0]), v];
          tr.random.changed();
        };
        return { label, detail: String(ro.size[i]), adjust: change, run: () => (change(ro.size[i] === sizes[3] ? -1 : 1), c.menu.refresh()) };
      };
      const toggle = (label: string, on: boolean, flip: () => void, yes: string, no: string): MenuItem => {
        const change = () => (flip(), tr.random.changed());
        return { label, detail: on ? yes : no, adjust: change, run: () => (change(), c.menu.refresh()) };
      };
      const random: MenuItem[] = [
        { section: 'Random battle', label: 'New random battle', detail: 'Rolls by these', run: () => (tr.presets.newRandom(), apply('layout')) },
        {
          label: 'Party',
          detail: LOCK_LABEL[ro.lock],
          adjust: (d) => ((ro.lock = step(['none', 'lead', 'party'] as const, ro.lock, d)), tr.random.changed()),
          run: () => ((ro.lock = step(['none', 'lead', 'party'] as const, ro.lock, 1)), tr.random.changed(), c.menu.refresh()),
        },
        ...(ro.lock === 'party' ? [] : [sizeItem('Smallest party', 0), sizeItem('Largest party', 1)]),
        {
          label: 'Difficulty',
          detail: DIFFICULTY_LABEL[ro.difficulty],
          adjust: (d) => ((ro.difficulty = step(['low', 'normal', 'high'] as const, ro.difficulty, d)), tr.random.changed()),
          run: () => ((ro.difficulty = step(['low', 'normal', 'high'] as const, ro.difficulty, 1)), tr.random.changed(), c.menu.refresh()),
        },
        toggle('Enemy group', ro.lockEnemies, () => (ro.lockEnemies = !ro.lockEnemies), 'Keep', 'Random'),
        toggle('Start surrounded', ro.surround, () => (ro.surround = !ro.surround), 'Sometimes', 'Never'),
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
      // One item per enemy (opens its settings), then add, and a quick "all of them" behaviour.
      const enemies: MenuItem[] = t.enemies.map((e, k) => ({
        section: k === 0 ? `Enemies (up to ${MAX_ENEMIES})` : undefined,
        label: `${k + 1}. ${tr.enemies.find((x) => x.id === e.id)?.name ?? e.id}`,
        detail: enemySummary(tr.enemyDef(e.id), e),
        run: () => c.menu.push(enemyPage(c, k)),
      }));
      enemies.push({
        section: t.enemies.length ? undefined : `Enemies (up to ${MAX_ENEMIES})`,
        label: 'Add enemy',
        detail: 'A copy of the last one',
        disabled: t.enemies.length >= MAX_ENEMIES,
        run: () => {
          const last = t.enemies[t.enemies.length - 1];
          t.enemies.push(last ? { ...last } : enemy('dummy', 'stand'));
          apply('layout');
        },
      });
      if (t.enemies.length > 1) {
        // Cycles every enemy to the same behaviour: the one after the first enemy's.
        const all = (d: -1 | 1) => {
          const v = step(ENEMY_MODES, t.enemies[0].mode, d);
          for (const e of t.enemies) e.mode = v;
          tr.changed('enemyMode');
        };
        const same = t.enemies.every((e) => e.mode === t.enemies[0].mode);
        enemies.push({ label: 'All of them', detail: same ? ENEMY_MODE_LABEL[t.enemies[0].mode] : 'Mixed', adjust: all, run: () => (all(1), c.menu.refresh()) });
      }
      const where: MenuItem[] = [choice('Stage', 'Stage', ['room', 'wide'] as const, t.stage, STAGE_LABEL, (v) => (t.stage = v), 'layout')];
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
      return [...presets, ...random, ...party, ...enemies, ...where, ...rules];
    },
  };
}

/**
 * One enemy's settings: its type, its behaviour, and for "repeat a move"
 * which move, how often, and whether it walks in first. Remove takes it out.
 */
function enemyPage(c: MenuContext, i: number): MenuPage {
  const tr = c.training;
  const t = tr.t;
  return {
    title: `Enemy ${i + 1}`,
    items: () => {
      const e = t.enemies[i];
      if (!e) return [];
      const types = tr.enemies.map((x) => x.id);
      const name = (id: string) => tr.enemies.find((x) => x.id === id)?.name ?? id;
      const moves = repeatMoves(tr.enemyDef(e.id));
      const item = (label: string, detail: string, change: (d: -1 | 1) => void): MenuItem => ({
        label,
        detail,
        adjust: change,
        run: () => (change(1), c.menu.refresh()),
      });
      const out: MenuItem[] = [
        item('Type', name(e.id), (d) => {
          e.id = step(types, e.id, d);
          if (!repeatMoves(tr.enemyDef(e.id)).some((m) => m.slot === e.move)) e.move = 'atk.n';
          tr.changed('layout');
        }),
        item('Behaviour', ENEMY_MODE_LABEL[e.mode], (d) => {
          e.mode = step(ENEMY_MODES, e.mode, d);
          tr.changed('enemyMode');
        }),
      ];
      if (e.mode === 'repeat') {
        const slots = moves.map((m) => m.slot);
        out.push(
          { ...item('Move', moves.find((m) => m.slot === e.move)?.label ?? '—', (d) => {
            e.move = step(slots, e.move, d);
            tr.changed('live');
          }), section: 'Repeat' },
          item('Every', `${e.every} frames`, (d) => {
            const r = REPEAT_EVERY;
            const v = e.every + d * r.step;
            e.every = v > r.max ? r.min : v < r.min ? r.max : v;
            tr.changed('live');
          }),
          item('Walk in first', onOff(e.walk), () => {
            e.walk = !e.walk;
            tr.changed('live');
          }),
        );
      }
      out.push({
        section: ' ',
        label: 'Remove',
        run: () => {
          t.enemies.splice(i, 1);
          tr.changed('layout');
          c.menu.pop();
        },
      });
      return out;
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
    ['castBar', 'Cast bars'],
    ['runThrough', 'Run through enemies'],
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
          section: i === 0 ? 'Feel' : k === COMBO_RULES[0] ? 'Combo and guard rules' : k === ENEMY_SETTINGS[0] ? 'Enemies' : undefined,
          label: FEEL_LABEL[k],
          detail: feelText(k, feel[k]),
          adjust: (d) => set(d),
          run: () => (set(1), c.menu.refresh()),
        };
      }),
      {
        label: 'Reset feel, rules and enemies',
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
