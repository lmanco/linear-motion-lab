import { clock, type BattleStats } from '../battle/results';
import type { Btn } from '../engine/input';

/**
 * The small panel shown over the arena when a battle ends: the outcome, time,
 * max combo and a Retry button. Attack (or Enter, or a click) retries.
 */
export class ResultsPanel {
  private root: HTMLElement;
  private retryBtn: HTMLButtonElement;
  private text: HTMLElement;

  constructor(arena: HTMLElement, retry: () => void) {
    this.root = document.createElement('div');
    this.root.className = 'endp';
    this.root.hidden = true;
    this.text = document.createElement('p');
    this.retryBtn = document.createElement('button');
    this.retryBtn.type = 'button';
    this.retryBtn.textContent = 'Retry';
    this.retryBtn.addEventListener('click', retry);
    this.root.append(this.text, this.retryBtn);
    arena.append(this.root);
  }

  get open(): boolean {
    return !this.root.hidden;
  }

  show(won: boolean, s: BattleStats): void {
    const combo = s.maxHits ? ` Max combo: ${s.maxHits} hits, ${s.maxDmg} damage.` : '';
    this.text.textContent = `${won ? 'Won' : 'Lost'} in ${clock(s.frames)}.${combo}`;
    this.root.hidden = false;
    this.retryBtn.focus({ preventScroll: true });
  }

  hide(): void {
    this.root.hidden = true;
  }

  /** Attack retries while it's showing; the other battle buttons do nothing. True if it used the button. */
  press(b: Btn): boolean {
    if (!this.open) return false;
    if (b === 'atk') this.retryBtn.click();
    return b !== 'mute' && b !== 'pause' && b !== 'boxes';
  }
}
