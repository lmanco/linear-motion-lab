import './style.css';
import { Battle, type BattleSetup } from './battle/battle';
import type { Fighter } from './battle/fighter';
import { HoldController } from './control/ai/hold';
import { EnemyAI } from './control/ai/enemy';
import { PartyAI } from './control/ai/party';
import { RepeatController } from './control/ai/repeat';
import { idleController, type Controller } from './control/intent';
import type { Behaviour, EnemyDef } from './data/defs';
import { ENCOUNTERS } from './data/encounters';
import { HumanController } from './control/human';
import { partyConfig } from './data/party.config';
import { CHARACTERS, ENEMIES } from './data/roster';
import { loadBindings, loadControl, loadLoadout, loadFeel, loadMoves, loadMoveEdits, loadMute, loadPresets, loadSetup, saveControl, saveFeel, saveLoadout, savePresets, saveSetup } from './data/storage';
import { battlePreset, layout, roomPreset, type SavedPresets, type TrainingSetup } from './data/training';
import { deviceInfo, loadFeedback, loadIterate, saveIterate } from './data/feedback';
import { IteratePanel } from './ui/iterate';
import { loadRandom, randomBattle, saveRandom } from './data/random';
import { changedFromDefaults } from './data/changes';
import { clock } from './battle/results';
import { SetupPanel, type SetupChange } from './ui/setup';
import { QuickBar } from './ui/quick';
import { SHORTCUT_DIRS } from './data/loadout';
import { Sfx } from './engine/audio';
import { PARTY_SPACING, STEP_MS, TARGET_HOLD_MS, TRAINING_STAGE } from './engine/constants';
import { feel } from './engine/feel';
import { Input } from './engine/input';
import type { ControlMode, LabOptions } from './engine/types';
import { MODE_LABEL } from './ui/menuPages';
import { Renderer } from './render/renderer';
import { Panel } from './ui/panel';
import { ResultsPanel } from './ui/results';
import { BattleMenu } from './ui/menu';
import { mainPage } from './ui/menuPages';

const canvas = document.getElementById('cv') as HTMLCanvasElement;
loadFeel();
const opt: LabOptions = { box: false, slow: false, whiff: false, freeChain: false, mute: loadMute(), enemyHp: false, castBar: false, runThrough: true };
const input = new Input(loadBindings());
const sfx = new Sfx(() => opt.mute);
// Control mode per formation slot: whoever stands in it gets it. Defaults:
// your slot (the first) on Semi-auto, the others on Auto.
const control = loadControl();
const slotMode = (i: number): ControlMode => control[i] ?? (i <= 0 ? 'semi' : 'auto');
const human = new HumanController(input, (f) => slotMode(game.slotOf(f)));

// The roster: every configured party member whose character exists.
const roster = partyConfig().filter((s) => CHARACTERS[s.char]);
const rosterIds = roster.map((s) => s.char);
const nameOf = (id: string) => roster.find((s) => s.char === id)?.name ?? id;
const encounter = ENCOUNTERS[0];
// Arte slots and shortcuts, for every configured member (first is the lead).
const loadout = loadLoadout(roster.map((s) => CHARACTERS[s.char]));

// Training is the only mode: its setup (party, enemies, stage, rules) runs
// from the training room to a full battle; with nothing saved it starts as the
// battle preset. Old #battle links load the battle preset.
const t: TrainingSetup = loadSetup(rosterIds, Object.keys(ENEMIES), () => battlePreset(rosterIds, encounter));
if (location.hash === '#battle') {
  usePreset(battlePreset(rosterIds, encounter));
  history.replaceState(null, '', location.pathname + location.search);
}
const setup: BattleSetup = { party: [], enemies: [], rules: t.rules, stage: TRAINING_STAGE, loadout };
buildSetup();

/** The battle's starting line-up from the training setup. */
function buildSetup(): void {
  setup.stage = t.stage === 'room' ? TRAINING_STAGE : encounter.stage;
  const pos = layout(t, PARTY_SPACING, setup.stage.r, setup.stage.l);
  setup.party = t.party.map((c, i) => ({ char: CHARACTERS[c], name: nameOf(c), x: pos.party[i] }));
  setup.enemies = t.enemies.map((e, i) => ({ char: ENEMIES[e.id], x: pos.enemies[i] }));
}

/** Copies a preset into the setup (the rules object stays the same one, which the battle holds). */
function usePreset(p: TrainingSetup): void {
  Object.assign(t.rules, p.rules);
  t.party = p.party;
  t.enemies = p.enemies;
  t.stage = p.stage;
  saveSetup(t);
}

// Setups you saved as presets, with the slots' control modes.
const saved = loadPresets(rosterIds, Object.keys(ENEMIES));
const savedPresets: SavedPresets = {
  names: () => saved.map((p) => p.name),
  load: (i) => {
    const p = saved[i];
    if (!p) return;
    endIterating();
    endRandom();
    usePreset(structuredClone(p.setup));
    control.length = 0;
    control.push(...p.control);
    saveControl(control);
  },
  save: (name) => {
    saved.push({ name: name?.trim() || `Preset ${saved.length + 1}`, setup: structuredClone(t), control: [...control] });
    savePresets(saved);
  },
  overwrite: (i) => {
    if (!saved[i]) return;
    saved[i] = { name: saved[i].name, setup: structuredClone(t), control: [...control] };
    savePresets(saved);
  },
  remove: (i) => {
    saved.splice(i, 1);
    savePresets(saved);
  },
};

/** "Attack only": its own AI without guarding, backing off or waiting around. */
const relentless = (be: Behaviour): Behaviour => ({
  ...be,
  guardChance: 0,
  retaliate: 1,
  keepDistance: 0,
  weights: { approach: Math.max(1, be.weights.approach), attack: be.weights.attack, keepAway: 0, wait: 0 },
});

const controllerFor = (f: Fighter, b: Battle): Controller => {
  // On Auto, party AI plays the one you control too.
  if (f.team === 'party') {
    // On Auto party AI plays them, even the one you control. On Manual or
    // Semi-auto you play the one you control; the others wait for a
    // controller that isn't there yet.
    if (slotMode(b.slotOf(f)) === 'auto') return new PartyAI(f.uid);
    return f === b.controlled ? human : idleController;
  }
  const be = (f.char as EnemyDef).behaviour;
  if (!be) return new HoldController(false);
  // Each enemy's own setting, by its place in the setup's list.
  const es = t.enemies[f.spot];
  switch (es?.mode ?? 'ai') {
    case 'repeat': return new RepeatController(() => t.enemies[f.spot]);
    case 'stand': return new HoldController(false);
    case 'guard': return new HoldController(true);
    case 'attack': return new EnemyAI(relentless(be), f.uid);
    default: return new EnemyAI(be, f.uid);
  }
};

/**
 * A character's formation slot: where they stand in the party. Training has
 * only the trainee, in the first slot; the others follow in roster order.
 */
function slotOf(id: string): number {
  const inBattle = game.fighters.filter((p) => p.team === 'party').map((p) => p.char.id);
  const order = [...inBattle, ...roster.map((s) => s.char).filter((c) => !inBattle.includes(c))];
  return order.indexOf(id);
}

/** Keeps the saved formation in step after a switch (the one you control moved to the first slot). */
function formationChanged(): void {
  const order = game.fighters.filter((f) => f.team === 'party').map((f) => f.char.id);
  t.party = order;
  saveSetup(t);
}

/**
 * A shortcut (right stick or 1–4): its arte for the character it names. Your
 * own character does it like an arte press; an ally is ordered to do it.
 */
function useShortcut(k: number): void {
  // The shortcuts of whoever you're controlling.
  const sc = loadout.shortcuts[game.controlled.char.id]?.[k];
  if (!sc || !game.acting) return;
  const f = game.fighters.find((p) => p.team === 'party' && p.char.id === sc.char);
  if (!f || f.st === 'ko' || f.dying) return;
  const move = `${sc.char}.${sc.move}`;
  if (f === game.controlled) human.shortcut(game, f, move);
  else {
    const c = game.controllerOf(f);
    if (c instanceof PartyAI) c.order(move);
  }
}
const game = new Battle(loadMoves(), opt, sfx, setup, controllerFor);
const renderer = new Renderer(canvas);
// Dev server only: the battle, for poking at it from the console.
if (import.meta.env.DEV) (window as unknown as { lml: unknown }).lml = { game, input };
const results = new ResultsPanel(
  document.getElementById('arena')!,
  () => {
    results.hide();
    game.reset();
    canvas.focus({ preventScroll: true });
  },
  () => {
    results.hide();
    menuContext.training.presets.newRandom();
    setupChanged('layout');
    setupPanel.render();
    canvas.focus({ preventScroll: true });
  },
);

const menu = new BattleMenu(document.getElementById('arena')!);
menu.onClose = () => canvas.focus({ preventScroll: true });
const menuContext = {
  game,
  menu,
  roster: roster.map((s) => ({ def: CHARACTERS[s.char], name: s.name })),
  loadout,
  saveLoadout: () => saveLoadout(loadout),
  formationChanged,
  training: {
    t,
    enemies: Object.values(ENEMIES).map((e) => ({ id: e.id, name: e.name })),
    enemyDef: (id: string) => ENEMIES[id],
    presets: {
      room: () => (endIterating(), endRandom(), usePreset(roomPreset(t.party[0]))),
      battle: () => (endIterating(), endRandom(), usePreset(battlePreset(rosterIds, encounter))),
      random: () => {
        endIterating();
        randState.on = true;
        rollRandom();
      },
      iterate: () => {
        iterState.on = true;
        saveIterate(iterState);
        randState.on = true;
        rollRandom();
      },
      newRandom: () => {
        randState.on = true;
        rollRandom();
      },
    },
    random: {
      get opts() {
        return randState.opts;
      },
      changed: () => {
        saveRandom(randState);
        setupPanel.render();
        quickBar.render();
      },
    },
    saved: savedPresets,
    changed: (what: SetupChange) => {
      setupChanged(what);
      setupPanel.render();
    },
  },
  lab: {
    opt,
    changed: () => {
      saveFeel();
      panel.syncOptions();
    },
    reset: () => game.reset(),
  },
  slotOf,
  modeOf: (id: string) => slotMode(slotOf(id)),
  setMode: (id: string, m: ControlMode) => {
    const i = slotOf(id);
    while (control.length <= i) control.push(null);
    control[i] = m;
    saveControl(control);
    const f = game.fighters.find((p) => p.team === 'party' && p.char.id === id);
    if (f) game.reassign(f);
  },
};

let paused = false;
let stepOnce = false;
const setPaused = (v: boolean) => {
  paused = v;
  panel.setPaused(v);
};
const panel = new Panel(game, input, {
  togglePause: () => setPaused(!paused),
  reset: () => game.reset(),
});

/**
 * The training setup changed (from the Training card or the menu): save it.
 * Changes to who fights or where rebuild and restart the fight; the rest
 * apply live.
 */
function setupChanged(what: SetupChange): void {
  saveSetup(t);
  quickBar.render();
  iteratePanel.render();
  if (what === 'enemyMode') {
    game.reassignEnemies();
  } else if (what === 'layout') {
    buildSetup();
    game.reset();
  }
}

// Random battles (and Iterate: random battles, each with a note, logged to hand back later).
const randState = loadRandom();
const iterState = loadIterate();
const feedbackLog = loadFeedback();
const enemyCosts = Object.values(ENEMIES).flatMap((e) => (e.cost ? [{ id: e.id, cost: e.cost }] : []));

/** A new random battle by the options; the other formation slots go on Auto so the party fights (yours keeps its mode). */
function rollRandom(): void {
  const r = randomBattle(t, rosterIds, enemyCosts, randState.opts);
  usePreset(r.setup);
  randState.last = { budget: r.budget, cost: r.cost, surrounded: r.surrounded };
  saveRandom(randState);
  for (let i = 1; i < 4; i++) control[i] = 'auto';
  saveControl(control);
}

/** Picking a fixed preset ends random battles (no more rerolls on offer). */
function endRandom(): void {
  if (!randState.on) return;
  randState.on = false;
  saveRandom(randState);
}

/** Everything set differently from its default, for the iterate form and log. */
const changes = () => changedFromDefaults(opt, input.bindings, slotMode(0), loadMoveEdits());

/** Picking another preset ends iterating (the log stays). */
function endIterating(): void {
  if (!iterState.on) return;
  iterState.on = false;
  saveIterate(iterState);
}

const iteratePanel = new IteratePanel(document.getElementById('iter')!, document.getElementById('arena')!, {
  state: iterState,
  log: feedbackLog,
  summary: () => {
    const counts = new Map<string, number>();
    for (const e of t.enemies) counts.set(e.id, (counts.get(e.id) ?? 0) + 1);
    const foes = [...counts].map(([id, n]) => `${ENEMIES[id].name}${n > 1 ? ` ×${n}` : ''}`).join(', ');
    return `${t.party.map(nameOf).join(', ')} vs ${foes || 'no one'}`;
  },
  snapshot: () => {
    const ended = game.won !== null;
    return {
      build: __BUILD__,
      setup: { party: t.party.map((id, i) => ({ id, control: slotMode(i) })), enemies: t.enemies.map((e) => (e.mode === 'repeat' ? { ...e } : { id: e.id, mode: e.mode })), stage: t.stage, rules: { ...t.rules } },
      result: {
        outcome: ended ? (game.won ? 'won' : 'lost') : 'unfinished',
        time: clock(game.stats.frames),
        maxCombo: { hits: game.stats.maxHits, dmg: game.stats.maxDmg },
        partyHp: Object.fromEntries(game.fighters.filter((f) => f.team === 'party').map((f) => [f.char.id, `${Math.round(f.hp)} / ${f.maxHp}`])),
        enemiesLeft: game.fighters.filter((f) => f.team === 'enemy' && !f.dying && f.st !== 'ko').length,
      },
      played: { presses: { ...input.usage }, gamepad: input.padUsed, ...deviceInfo() },
      feel: { ...feel },
      lab: { whiff: opt.whiff, freeChain: opt.freeChain, slow: opt.slow },
      moveEdits: loadMoveEdits(),
      changed: changes(),
      random: { ...randState.opts, budget: randState.last?.budget ?? null, cost: randState.last?.cost ?? null, surrounded: randState.last?.surrounded ?? false },
    };
  },
  retry: () => {
    game.reset();
    canvas.focus({ preventScroll: true });
  },
  changes,
  next: () => {
    rollRandom();
    setupChanged('layout');
    setupPanel.render();
  },
  setOn: (on) => {
    if (on) menuContext.training.presets.iterate();
    else endIterating();
    setupChanged(on ? 'layout' : 'live');
    setupPanel.render();
  },
  refocus: () => canvas.focus({ preventScroll: true }),
});

const quickBar = new QuickBar(document.getElementById('quick')!, {
  t,
  roster: roster.map((s) => ({ id: s.char, name: s.name })),
  enemies: menuContext.training.enemies,
  presets: menuContext.training.presets,
  random: {
    get opts() {
      return randState.opts;
    },
    changed: () => {
      saveRandom(randState);
      setupPanel.render();
    },
  },
  changed: (what) => {
    setupChanged(what);
    setupPanel.render();
    canvas.focus({ preventScroll: true });
  },
});

const setupPanel = new SetupPanel(document.getElementById('setup')!, {
  t,
  roster: roster.map((s) => ({ id: s.char, name: s.name })),
  enemies: menuContext.training.enemies,
  enemyDef: (id) => ENEMIES[id],
  presets: menuContext.training.presets,
  random: {
    get opts() {
      return randState.opts;
    },
    get last() {
      return randState.last;
    },
    changed: () => {
      saveRandom(randState);
      quickBar.render();
    },
  },
  saved: savedPresets,
  changed: (what) => {
    setupChanged(what);
    canvas.focus({ preventScroll: true });
  },
});

/**
 * The target button: a tap cycles to the next target; holding it pauses the
 * battle and boxes the target, and left / right pick another until it's let go.
 * targetHeld is how long it's been down (ms), or -1 when it's up.
 */
let targetHeld = -1;
function updateTargeting(dt: number): void {
  if (targetHeld < 0) return;
  if (input.held('target')) {
    targetHeld += dt;
    if (!game.picking && targetHeld >= TARGET_HOLD_MS && game.acting) {
      game.picking = true;
      sfx.play('target');
    }
    return;
  }
  if (!game.picking && game.acting) game.cycleTarget(game.controlled);
  game.picking = false;
  targetHeld = -1;
}

input.onPress = () => sfx.unlock();
input.attach(window, document.getElementById('touch'));
canvas.addEventListener('pointerdown', () => {
  canvas.focus({ preventScroll: true });
  sfx.unlock();
});

/** Turns newly pressed buttons into lab commands or buffered battle actions. */
function handlePresses(): void {
  for (const b of input.poll()) {
    if (iteratePanel.press(b)) continue;
    if (results.press(b)) continue;
    if (menu.press(b)) continue;
    if (game.picking) {
      // Picking a target: left and right move it, everything else waits.
      if (b === 'left' || b === 'right') game.cycleTarget(game.controlled, b === 'left' ? -1 : 1);
      else if (b === 'mute') panel.setMute(!opt.mute);
      continue;
    }
    switch (b) {
      case 'target': targetHeld = 0; break;
      case 'menu': if (game.acting) menu.show(mainPage(menuContext)); break;
      case 'scUp': case 'scRight': case 'scDown': case 'scLeft':
        useShortcut(SHORTCUT_DIRS.indexOf(b.slice(2).toLowerCase() as (typeof SHORTCUT_DIRS)[number]));
        break;
      case 'pause': setPaused(!paused); break;
      case 'step': if (paused) stepOnce = true; break;
      case 'reset': game.reset(); break;
      case 'boxes': opt.box = !opt.box; panel.syncHitboxToggle(); break;
      case 'mute': panel.setMute(!opt.mute); break;
      default:
        // On Auto the AI has the controls (the target button and menu still work).
        if (slotMode(game.slotOf(game.controlled)) !== 'auto') human.press(game, game.controlled, b);
    }
  }
}

// Fixed 60 fps simulation, rendered every animation frame.
let acc = 0;
let last = performance.now();
// The battle's frame count, to notice it starting over (what it's played with is counted per battle).
let lastBattleFrame = 0;
function frame(now: number): void {
  const dt = Math.min(100, now - last);
  last = now;
  if (game.frame < lastBattleFrame) input.clearUsage();
  lastBattleFrame = game.frame;
  handlePresses();
  updateTargeting(dt);
  // The results panel opens when the battle ends, and closes if the battle is reset from the lab panel.
  // Iterating, the feedback form takes the results panel's place.
  if (game.phase === 'results') {
    if (iterState.on) {
      if (!iteratePanel.formOpen) iteratePanel.openForm(game.won === true, game.stats);
    } else if (!results.open) results.show(game.won === true, game.stats, randState.on);
  } else {
    if (results.open) results.hide();
    if (iteratePanel.formOpen) iteratePanel.closeForm();
  }
  if (game.picking || menu.open) {
    // The battle waits while a target is picked or the menu is open.
    acc = 0;
  } else if (!paused) {
    acc += dt * (opt.slow ? 0.5 : 1) * feel.speed;
    let n = 0;
    while (acc >= STEP_MS && n < 5) {
      game.update();
      acc -= STEP_MS;
      n++;
    }
  } else if (stepOnce) {
    game.update();
    stepOnce = false;
  }
  renderer.draw(game, (f) => MODE_LABEL[slotMode(game.slotOf(f))]);
  panel.readout();
  requestAnimationFrame(frame);
}
requestAnimationFrame(frame);
