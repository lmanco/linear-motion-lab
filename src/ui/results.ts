import { clock, type BattleStats } from '../battle/results';
import type { Btn } from '../engine/input';

/**
 * The small panel shown over the arena when a battle ends: the outcome, time,
 * max combo, Retry, and after a random battle New random battle. Left / right
 * pick a button, attack (or Enter, or a click) uses it.
 */
export class ResultsPanel {
  private root: HTMLElement;
  private retryBtn: HTMLButtonElement;
  private rerollBtn: HTMLButtonElement;
  private text: HTMLElement;

  constructor(arena: HTMLElement, retry: () => void, reroll: () => void) {
    this.root = document.createElement('div');
    this.root.className = 'endp';
    this.root.hidden = true;
    this.text = document.createElement('p');
    this.retryBtn = document.createElement('button');
    this.retryBtn.type = 'button';
    this.retryBtn.textContent = 'Retry';
    this.retryBtn.addEventListener('click', retry);
    this.rerollBtn = document.createElement('button');
    this.rerollBtn.type = 'button';
    this.rerollBtn.textContent = 'New random battle';
    this.rerollBtn.addEventListener('click', reroll);
    this.root.append(this.text, this.retryBtn, this.rerollBtn);
    arena.append(this.root);
  }

  get open(): boolean {
    return !this.root.hidden;
  }

  /** reroll: offer a new random battle too (after a random one). */
  show(won: boolean, s: BattleStats, reroll = false): void {
    this.rerollBtn.hidden = !reroll;
    const combo = s.maxHits ? ` Max combo: ${s.maxHits} hits, ${s.maxDmg} damage.` : '';
    this.text.textContent = `${won ? 'Won' : 'Lost'} in ${clock(s.frames)}.${combo}`;
    this.root.hidden = false;
    this.retryBtn.focus({ preventScroll: true });
  }

  hide(): void {
    this.root.hidden = true;
  }

  /** Left / right pick a button and attack uses it while it's showing; the other battle buttons do nothing. True if it used the button. */
  press(b: Btn): boolean {
    if (!this.open) return false;
    const on = [this.retryBtn, this.rerollBtn].filter((x) => !x.hidden);
    const at = Math.max(0, on.indexOf(document.activeElement as HTMLButtonElement));
    if (b === 'left' || b === 'right') on[(at + (b === 'right' ? 1 : on.length - 1)) % on.length].focus({ preventScroll: true });
    if (b === 'atk') on[at].click();
    return b !== 'mute' && b !== 'pause' && b !== 'boxes';
  }
}
