import type { Battle } from '../battle/battle';
import { alive } from '../battle/fighter';
import type { CharacterDef, Dir } from '../data/defs';
import { artesOf, DIRS, SHORTCUT_DIRS, type Loadout } from '../data/loadout';
import type { Move } from '../data/moves';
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
}

const DIR_LABEL: Record<Dir, string> = { n: 'Neutral', up: '↑', down: '↓', side: '← / →' };
const SC_LABEL = { up: '↑', right: '→', down: '↓', left: '←' } as const;

/** The battle menu's first page. */
export function mainPage(c: MenuContext): MenuPage {
  return {
    title: 'Menu',
    items: () => [
      { label: 'Switch character', run: () => c.menu.push(switchPage(c)) },
      { label: 'Artes', detail: 'Slots, shortcuts, auto use', run: () => c.menu.push(whosePage(c, 'Artes', (i) => c.menu.push(artesPage(c, i)))) },
      { label: 'Close', run: () => c.menu.close() },
    ],
  };
}

const nameOf = (c: MenuContext, id: string) => c.roster.find((r) => r.def.id === id)?.name ?? id;
const arteName = (c: MenuContext, char: string, move: string | null) =>
  move ? (c.roster.find((r) => r.def.id === char)?.def.moves.find((m) => m.id === move)?.name ?? move) : '—';
const arteDetail = (m: Move) =>
  `${m.tier === 2 ? 'Arcane, ' : ''}${m.air === 'only' ? 'air only, ' : m.air ? 'ground and air, ' : ''}${m.tp} TP`;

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

/**
 * One member's artes: the four arte directions and four shortcuts used while
 * you control them, and which artes party AI may use when it plays them.
 */
function artesPage(c: MenuContext, i: number): MenuPage {
  const { def, name } = c.roster[i];
  return {
    title: `${name}: artes`,
    items: () => {
      const set = c.loadout.artes[def.id];
      const scs = c.loadout.shortcuts[def.id];
      const off = c.loadout.off[def.id];
      const all = artesOf(def);
      const slots = DIRS.map((d, k): MenuItem => ({
        section: k === 0 ? 'Arte button (when you control them)' : undefined,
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
      const auto: MenuItem = {
        section: 'Auto (party AI)',
        label: 'Artes it may use',
        detail: `${all.length - off.length} of ${all.length}`,
        run: () => c.menu.push(autoPage(c, i)),
      };
      return [...slots, ...shortcuts, auto];
    },
  };
}

/** Which of a member's artes party AI may use: each one on or off. */
function autoPage(c: MenuContext, i: number): MenuPage {
  const { def, name } = c.roster[i];
  return {
    title: `${name}: auto artes`,
    items: () => {
      const off = c.loadout.off[def.id];
      return artesOf(def).map((m): MenuItem => {
        const on = !off.includes(m.id);
        return {
          label: m.name,
          current: on,
          detail: on ? 'On' : 'Off',
          run: () => {
            if (on) off.push(m.id);
            else off.splice(off.indexOf(m.id), 1);
            c.saveLoadout();
            c.menu.refresh();
          },
        };
      });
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
