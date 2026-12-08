import './style.css';
import { Battle, type BattleSetup } from './battle/battle';
import { DummyController } from './control/ai/dummy';
import { HumanController } from './control/human';
import { partyConfig } from './data/party.config';
import { CHARACTERS, ENEMIES } from './data/roster';
import { loadBindings, loadMoves } from './data/storage';
import { Sfx } from './engine/audio';
import { STEP_MS } from './engine/constants';
import { Input } from './engine/input';
import type { LabOptions, TrainingSettings } from './engine/types';
import { Renderer } from './render/renderer';
import { Panel } from './ui/panel';

const canvas = document.getElementById('cv') as HTMLCanvasElement;
const opt: LabOptions = { box: false, slow: false, whiff: false, freeChain: false, mute: false };
const training: TrainingSettings = { dummyMode: 'stand' };
const input = new Input(loadBindings());
const sfx = new Sfx(() => opt.mute);
const human = new HumanController(input);

// Training room: the first configured party member that exists, against the dummy.
const lead = partyConfig().find((s) => CHARACTERS[s.char])!;
const setup: BattleSetup = {
  party: [{ char: CHARACTERS[lead.char], name: lead.name, x: 330 }],
  enemies: [{ char: ENEMIES.dummy, x: 600 }],
  training: true,
};
const dummyAi = new DummyController(training);
const game = new Battle(loadMoves(), opt, training, sfx, setup, (f, b) => (f === b.controlled ? human : dummyAi));
const renderer = new Renderer(canvas);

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
    switch (b) {
      case 'pause': setPaused(!paused); break;
      case 'step': if (paused) stepOnce = true; break;
      case 'reset': game.reset(); break;
      case 'boxes': opt.box = !opt.box; panel.syncHitboxToggle(); break;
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
