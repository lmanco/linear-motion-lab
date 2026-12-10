import type { Battle } from '../battle/battle';
import { alive } from '../battle/fighter';
import type { CharacterDef, Dir } from '../data/defs';
import { artesOf, DIRS, SHORTCUT_DIRS, type Loadout } from '../data/loadout';
import type { Move } from '../data/moves';
import type { ControlMode } from '../engine/types';
import type { BattleMenu, MenuItem, MenuPage } from './menu';

/** What the menu pages need from main. */
export interface MenuContext {
  game: Battle;
  menu: BattleMenu;
  /** Party members that can be set up (all configured ones, even in training), with display names. */
  roster: { def: CharacterDef; name: string }[];
  loadout: Loadout;
  saveLoadout(): void;
  /** Training only: train with this roster member instead. */
  train(i: number): void;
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
 * Switch: in a battle, take control of another member (they trade formation
 * places with you); in training, train with another member.
 */
function switchPage(c: MenuContext): MenuPage {
  const g = c.game;
  return {
    title: 'Switch character',
    items: () => {
      if (g.isTraining)
        return c.roster.map((r, i): MenuItem => ({
          label: r.name,
          current: r.def.id === g.controlled.char.id,
          detail: r.def.id === g.controlled.char.id ? 'Training' : '',
          run: () => {
            c.train(i);
            c.menu.close();
          },
        }));
      return g.fighters.filter((f) => f.team === 'party').map((f): MenuItem => ({
        label: f.name,
        current: f === g.controlled,
        disabled: !alive(f),
        detail: !alive(f) ? 'KO' : f === g.controlled ? 'Controlling' : `${Math.ceil(f.hp)} HP`,
        run: () => {
          if (f !== g.controlled) g.switchTo(f);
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
