import './style.css';
import { loadBindings, loadMoves } from './data/storage';
import { Sfx } from './engine/audio';
import { STEP_MS } from './engine/constants';
import { Game } from './engine/game';
import { Input } from './engine/input';
import type { Options } from './engine/types';
import { Renderer } from './render/renderer';
import { Panel } from './ui/panel';

const canvas = document.getElementById('cv') as HTMLCanvasElement;
const opt: Options = { box: false, slow: false, whiff: false, arcReq: true, mute: false, mode: 'stand' };
const input = new Input(loadBindings());
const sfx = new Sfx(() => opt.mute);
const game = new Game(loadMoves(), opt, input, sfx);
const renderer = new Renderer(canvas);

let paused = false;
let stepOnce = false;
const setPaused = (v: boolean) => {
  paused = v;
  panel.setPaused(v);
};
const panel = new Panel(game, { togglePause: () => setPaused(!paused), reset: () => game.reset() });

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
      case 'atk': game.queue('atk'); break;
      case 'arte': game.queue('arte', input.aim()); break;
      case 'arc': game.queue('arc'); break;
      case 'jump': game.queue('jump'); break;
      case 'left':
      case 'right':
        // Tap away from the dummy while guarding to backstep.
        if (input.held('guard') && (b === 'left' ? -1 : 1) === -game.p.face) game.queue('back');
        break;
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
