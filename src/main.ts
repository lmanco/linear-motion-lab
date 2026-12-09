import './style.css';
import { Battle, type BattleSetup } from './battle/battle';
import type { Fighter } from './battle/fighter';
import { DummyController } from './control/ai/dummy';
import { EnemyAI } from './control/ai/enemy';
import type { Controller } from './control/intent';
import type { EnemyDef } from './data/defs';
import { ENCOUNTERS } from './data/encounters';
import { HumanController } from './control/human';
import { partyConfig } from './data/party.config';
import { CHARACTERS, ENEMIES } from './data/roster';
import { loadBindings, loadMoves, loadMute } from './data/storage';
import { Sfx } from './engine/audio';
import { STEP_MS, TRAINING_STAGE } from './engine/constants';
import { Input } from './engine/input';
import type { LabOptions, TrainingSettings } from './engine/types';
import { Renderer } from './render/renderer';
import { Panel } from './ui/panel';
import { ResultsPanel } from './ui/results';

const canvas = document.getElementById('cv') as HTMLCanvasElement;
const opt: LabOptions = { box: false, slow: false, whiff: false, freeChain: false, mute: loadMute() };
const training: TrainingSettings = { dummyMode: 'stand' };
const input = new Input(loadBindings());
const sfx = new Sfx(() => opt.mute);
const human = new HumanController(input);

// Training room (default) or a battle (#battle). The party is the first configured member that exists, for now.
const mode: 'training' | 'battle' = location.hash === '#battle' ? 'battle' : 'training';
const lead = partyConfig().find((s) => CHARACTERS[s.char])!;
const encounter = ENCOUNTERS[0];
const setup: BattleSetup =
  mode === 'training'
    ? {
        party: [{ char: CHARACTERS[lead.char], name: lead.name, x: 330 }],
        enemies: [{ char: ENEMIES.dummy, x: 600 }],
        training: true,
        stage: TRAINING_STAGE,
      }
    : {
        party: [{ char: CHARACTERS[lead.char], name: lead.name, x: encounter.partyX }],
        enemies: encounter.enemies.map((e) => ({ char: ENEMIES[e.char], x: e.x })),
        training: false,
        stage: encounter.stage,
      };
const dummyAi = new DummyController(training);
const controllerFor = (f: Fighter, b: Battle): Controller => {
  if (f === b.controlled) return human;
  const be = (f.char as EnemyDef).behaviour;
  return be ? new EnemyAI(be, f.uid) : dummyAi;
};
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

let paused = false;
let stepOnce = false;
const setPaused = (v: boolean) => {
  paused = v;
  panel.setPaused(v);
};
const panel = new Panel(game, input, { togglePause: () => setPaused(!paused), reset: () => game.reset() });

input.onPress = () => sfx.unlock();
input.onPadChange = (connected) => game.note(connected ? 'Gamepad connected' : 'Gamepad disconnected');
input.attach(window, document.getElementById('touch'));
canvas.addEventListener('pointerdown', () => {
  canvas.focus({ preventScroll: true });
  sfx.unlock();
});

/** Turns newly pressed buttons into lab commands or buffered battle actions. */
function handlePresses(): void {
  for (const b of input.poll()) {
    if (results.press(b)) continue;
    switch (b) {
      case 'pause': setPaused(!paused); break;
      case 'step': if (paused) stepOnce = true; break;
      case 'reset': game.reset(); break;
      case 'boxes': opt.box = !opt.box; panel.syncHitboxToggle(); break;
      case 'mute': panel.setMute(!opt.mute); break;
      default: human.press(game, game.controlled, b);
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
  // The results panel opens when the battle ends, and closes if the battle is reset from the lab panel.
  if (game.phase === 'results' && !results.open) results.show(game.won === true, game.stats);
  else if (game.phase !== 'results' && results.open) results.hide();
  if (!paused) {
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
  renderer.draw(game);
  panel.readout();
  requestAnimationFrame(frame);
}
requestAnimationFrame(frame);
