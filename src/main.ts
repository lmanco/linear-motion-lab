import './style.css';
import { Battle, type BattleSetup } from './battle/battle';
import type { Fighter } from './battle/fighter';
import { DummyController } from './control/ai/dummy';
import { EnemyAI } from './control/ai/enemy';
import { PartyAI } from './control/ai/party';
import { idleController, type Controller } from './control/intent';
import type { EnemyDef } from './data/defs';
import { ENCOUNTERS } from './data/encounters';
import { HumanController } from './control/human';
import { partyConfig } from './data/party.config';
import { CHARACTERS, ENEMIES } from './data/roster';
import { loadBindings, loadControl, loadLoadout, loadMoves, loadMute, loadTrainee, saveControl, saveLoadout, saveTrainee } from './data/storage';
import { SHORTCUT_DIRS } from './data/loadout';
import { Sfx } from './engine/audio';
import { PARTY_SPACING, STEP_MS, TARGET_HOLD_MS, TRAINING_STAGE } from './engine/constants';
import { Input } from './engine/input';
import type { ControlMode, LabOptions, TrainingSettings } from './engine/types';
import { MODE_LABEL } from './ui/menuPages';
import { Renderer } from './render/renderer';
import { Panel } from './ui/panel';
import { ResultsPanel } from './ui/results';
import { BattleMenu } from './ui/menu';
import { mainPage } from './ui/menuPages';

const canvas = document.getElementById('cv') as HTMLCanvasElement;
const opt: LabOptions = { box: false, slow: false, whiff: false, freeChain: false, mute: loadMute(), enemyHp: false };
const training: TrainingSettings = { dummyMode: 'stand' };
const input = new Input(loadBindings());
const sfx = new Sfx(() => opt.mute);
// Control mode per formation slot: whoever stands in it gets it. Defaults:
// your slot (the first) on Semi-auto, the others on Auto.
const control = loadControl();
const slotMode = (i: number): ControlMode => control[i] ?? (i <= 0 ? 'semi' : 'auto');
const human = new HumanController(input, (f) => slotMode(game.slotOf(f)));

// Training room (default) or a battle (#battle). The party is every configured member whose character exists.
const mode: 'training' | 'battle' = location.hash === '#battle' ? 'battle' : 'training';
const roster = partyConfig().filter((s) => CHARACTERS[s.char]);
const encounter = ENCOUNTERS[0];
// Training is one member at a time (the switch button changes who).
let trainee = Math.min(loadTrainee(), roster.length - 1);
// Arte slots and shortcuts, for every configured member (first is the lead).
const loadout = loadLoadout(roster.map((s) => CHARACTERS[s.char]));
const trainingParty = () => [{ char: CHARACTERS[roster[trainee].char], name: roster[trainee].name, x: 330 }];
const setup: BattleSetup =
  mode === 'training'
    ? {
        party: trainingParty(),
        enemies: [{ char: ENEMIES.dummy, x: 600 }],
        training: true,
        stage: TRAINING_STAGE,
        loadout,
      }
    : {
        party: roster.map((s, i) => ({ char: CHARACTERS[s.char], name: s.name, x: encounter.partyX - i * PARTY_SPACING })),
        enemies: encounter.enemies.map((e) => ({ char: ENEMIES[e.char], x: e.x })),
        training: false,
        stage: encounter.stage,
        loadout,
      };
const dummyAi = new DummyController(training);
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
  return be ? new EnemyAI(be, f.uid) : dummyAi;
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

/** Training: train with roster member i. */
function train(i: number): void {
  trainee = i;
  saveTrainee(trainee);
  setup.party = trainingParty();
  game.reset();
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
const game = new Battle(loadMoves(), opt, training, sfx, setup, controllerFor);
document.body.dataset.mode = mode;
for (const el of document.querySelectorAll<HTMLAnchorElement>('[data-mode]'))
  el.setAttribute('aria-current', String(el.dataset.mode === mode));
window.addEventListener('hashchange', () => location.reload());
const renderer = new Renderer(canvas);
const results = new ResultsPanel(document.getElementById('arena')!, () => {
  results.hide();
  game.reset();
  canvas.focus({ preventScroll: true });
});

const menu = new BattleMenu(document.getElementById('arena')!);
menu.onClose = () => canvas.focus({ preventScroll: true });
const menuContext = {
  game,
  menu,
  roster: roster.map((s) => ({ def: CHARACTERS[s.char], name: s.name })),
  loadout,
  saveLoadout: () => saveLoadout(loadout),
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
  train,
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
function frame(now: number): void {
  const dt = Math.min(100, now - last);
  last = now;
  handlePresses();
  updateTargeting(dt);
  // The results panel opens when the battle ends, and closes if the battle is reset from the lab panel.
  if (game.phase === 'results' && !results.open) results.show(game.won === true, game.stats);
  else if (game.phase !== 'results' && results.open) results.hide();
  if (game.picking || menu.open) {
    // The battle waits while a target is picked or the menu is open.
    acc = 0;
  } else if (!paused) {
    acc += dt * (opt.slow ? 0.5 : 1);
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
