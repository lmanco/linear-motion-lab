import { clock, type BattleStats } from '../battle/results';
import {
  draftUsed, emptyDraft, logBytes, playedWith, QUESTIONS, saveFeedback, saveIterate, STORAGE_BYTES,
  type FeedbackEntry, type IterateState, type Question,
} from '../data/feedback';
import type { Btn } from '../engine/input';

export interface IterateHooks {
  state: IterateState;
  log: FeedbackEntry[];
  /** "Aldren, Pell vs Skitter ×2" for the current setup. */
  summary(): string;
  /** Everything about the current battle and lab state, for an entry. */
  snapshot(): Omit<FeedbackEntry, 'n' | 'at' | keyof ReturnType<typeof emptyDraft>>;
  /** Every setting that differs from its default, one line each. */
  changes(): string[];
  /** Rolls a new random setup and restarts the fight. */
  next(): void;
  /** The same battle again. */
  retry(): void;
  /** Turns iterating on (with a fresh random setup) or off. */
  setOn(on: boolean): void;
  /** Gives the arena the keyboard back. */
  refocus(): void;
}

const esc = (s: string) => s.replace(/[&<>"]/g, (c) => `&#${c.charCodeAt(0)};`);
const QS = Object.keys(QUESTIONS) as Question[];

/**
 * Iterate: random battles, each ending (in victory or defeat) on a feedback
 * form over the arena: difficulty 1-10, a few multiple-choice questions, what
 * felt good or bad, other notes. Save and next logs it with the setup and lab
 * state and rolls the next battle. A strip under the arena says which battle
 * it is and holds the log (download or copy as JSON, clear), which stays in
 * localStorage until cleared.
 */
export class IteratePanel {
  /** The form over the arena, shown when an iterate battle ends. */
  private form: HTMLElement;
  /** The end-of-battle line at the top of the form. */
  private ending = '';
  /** Shown in the strip after a save, copy or error. */
  private status = '';

  constructor(
    private strip: HTMLElement,
    arena: HTMLElement,
    private h: IterateHooks,
  ) {
    this.form = document.createElement('div');
    this.form.className = 'bmenu iform';
    this.form.hidden = true;
    arena.append(this.form);
    for (const el of [strip, this.form]) {
      el.addEventListener('click', (e) => this.click(e));
      el.addEventListener('input', (e) => this.input(e));
    }
    this.render();
  }

  get formOpen(): boolean {
    return !this.form.hidden;
  }

  /** The battle ended: the form over the arena, focused on its first question. */
  openForm(won: boolean, s: BattleStats): void {
    const combo = s.maxHits ? ` Max combo: ${s.maxHits} hits, ${s.maxDmg} damage.` : '';
    this.ending = `${won ? 'Won' : 'Lost'} in ${clock(s.frames)}.${combo}`;
    this.form.hidden = false;
    this.renderForm();
    this.form.querySelector<HTMLButtonElement>('[data-q]')?.focus({ preventScroll: true });
  }

  closeForm(): void {
    this.form.hidden = true;
  }

  /** While the form is open the battle buttons do nothing (mute and pause still work). True if it took the button. */
  press(b: Btn): boolean {
    return this.formOpen && b !== 'mute' && b !== 'pause' && b !== 'boxes';
  }

  /** Redraws the strip under the arena (and the form, if it's open). */
  render(): void {
    const { state, log } = this.h;
    // Hidden unless iterating or there's a log to export.
    this.strip.hidden = !state.on && !log.length;
    if (!this.strip.hidden) {
      const kb = Math.ceil(logBytes(log) / 1024);
      const pct = Math.max(1, Math.round((100 * logBytes(log)) / STORAGE_BYTES));
      const logPart = `<span class="muted">${log.length} saved${log.length ? ` · ${kb} KB, about ${pct}% of what the browser keeps` : ''}</span>${
        log.length ? '<button data-i="download">Download log (JSON)</button><button data-i="copy">Copy log</button><button data-i="clear">Clear log</button>' : ''
      }`;
      const head = state.on
        ? `<strong>Iterating</strong><span class="muted">battle ${log.length + 1} · ${esc(this.h.summary())}</span><button data-i="skip">Skip to next battle</button><button data-i="stop">Stop iterating</button>`
        : `<strong>Iterate</strong><span class="muted">random battles with a note after each</span><button data-i="start">Start iterating</button>`;
      this.strip.innerHTML = `<div class="row">${head}</div><div class="row">${logPart}</div>${this.status ? `<p class="note" role="status">${esc(this.status)}</p>` : ''}`;
    }
    if (this.formOpen) {
      if (state.on) this.renderForm();
      else this.closeForm();
    }
  }

  private renderForm(): void {
    const d = this.h.state.draft;
    const pick = (q: string, values: readonly (string | number)[], cur: string | number | null | undefined) =>
      values.map((v) => `<button data-q="${q}" data-v="${v}" aria-pressed="${v === cur}">${v}</button>`).join('');
    this.form.innerHTML = `<div class="bbox ibox" role="dialog" aria-label="How did that battle feel?">
<h2>${esc(this.ending)}</h2>
<p class="note">Battle ${this.h.log.length + 1} · ${esc(this.h.summary())}. Played on ${esc(this.played())}. Answer what you like; clicking an answer again clears it.</p>
${this.changedLine()}
<div class="iq"><span class="qlbl">Difficulty</span><div class="seg" role="group" aria-label="Difficulty, 1 to 10">${pick('difficulty', [1, 2, 3, 4, 5, 6, 7, 8, 9, 10], d.difficulty)}</div></div>
${QS.map((q) => `<div class="iq"><span class="qlbl">${QUESTIONS[q].label}</span><div class="seg" role="group" aria-label="${QUESTIONS[q].label}">${pick(q, QUESTIONS[q].answers, d.answers[q])}</div></div>`).join('')}
<div class="inotes">
<label>Felt good<textarea data-f="good" rows="2">${esc(d.good)}</textarea></label>
<label>Felt bad<textarea data-f="bad" rows="2">${esc(d.bad)}</textarea></label>
<label>Other notes<textarea data-f="notes" rows="2">${esc(d.notes)}</textarea></label>
</div>
<div class="row"><button data-i="save" class="primary">Save and next battle</button><button data-i="skip">Skip</button><button data-i="retry">Retry this battle</button><button data-i="savestop">Save and stop</button><button data-i="stop">Stop without saving</button></div>
</div>`;
  }

  /** The settings changed from their defaults, as they'll be logged (they change how a battle plays). */
  private changedLine(): string {
    const c = this.h.changes();
    return c.length
      ? `<p class="note ichanged"><strong>Changed from defaults:</strong> ${c.map(esc).join('; ')}.</p>`
      : '<p class="note ichanged">All settings at their defaults.</p>';
  }

  /** "desktop with the keyboard" for the battle that just ended, as it'll be logged. */
  private played(): string {
    const p = this.h.snapshot().played;
    return `${p.device} with ${playedWith(p)}`;
  }

  private input(e: Event): void {
    const el = e.target as HTMLTextAreaElement;
    const f = el.dataset.f as 'good' | 'bad' | 'notes' | undefined;
    if (!f) return;
    this.h.state.draft[f] = el.value;
    saveIterate(this.h.state);
  }

  private click(e: MouseEvent): void {
    const el = (e.target as HTMLElement).closest('button');
    if (!el) return;
    const { state, log } = this.h;
    const q = el.dataset.q;
    if (q) {
      // Clicking the chosen answer again clears it.
      if (q === 'difficulty') {
        const v = Number(el.dataset.v);
        state.draft.difficulty = state.draft.difficulty === v ? null : v;
      } else {
        const k = q as Question;
        if (state.draft.answers[k] === el.dataset.v) delete state.draft.answers[k];
        else state.draft.answers[k] = el.dataset.v!;
      }
      saveIterate(state);
      this.renderForm();
      this.form.querySelector<HTMLButtonElement>(`[data-q="${q}"][data-v="${el.dataset.v}"]`)?.focus({ preventScroll: true });
      return;
    }
    this.status = '';
    switch (el.dataset.i) {
      case 'start':
        this.h.setOn(true);
        break;
      case 'stop':
        // Nothing logged; a draft stays for the next time.
        this.status = draftUsed(state.draft)
          ? "Stopped iterating. This battle wasn't logged; what you filled in is kept for next time."
          : "Stopped iterating. This battle wasn't logged.";
        this.closeForm();
        this.h.setOn(false);
        break;
      case 'save':
      case 'savestop': {
        const saved = this.logDraft();
        if (saved === false) return;
        const stop = el.dataset.i === 'savestop';
        this.status = `${saved ? `Saved battle ${saved}.` : 'Nothing was filled in, so nothing was logged.'}${stop ? ' Stopped iterating.' : ''}`;
        if (stop) {
          state.draft = emptyDraft();
          saveIterate(state);
          this.closeForm();
          this.h.setOn(false);
        } else this.toNext();
        break;
      }
      case 'skip':
        this.toNext();
        break;
      case 'retry':
        // The same fight again; the draft stays for when it ends.
        this.closeForm();
        this.h.retry();
        break;
      case 'download': {
        const blob = new Blob([JSON.stringify(this.exported(), null, 2)], { type: 'application/json' });
        const a = document.createElement('a');
        a.href = URL.createObjectURL(blob);
        a.download = `lml-feedback-${new Date().toISOString().slice(0, 10)}.json`;
        a.click();
        setTimeout(() => URL.revokeObjectURL(a.href), 1000);
        break;
      }
      case 'copy':
        navigator.clipboard.writeText(JSON.stringify(this.exported(), null, 2)).then(
          () => this.setStatus(`Copied ${log.length} entries.`),
          () => this.setStatus("Couldn't copy here: use Download instead."),
        );
        return;
      case 'clear':
        if (!confirm(`Delete all ${log.length} logged entries? Download them first if you want to keep them.`)) return;
        log.length = 0;
        saveFeedback(log);
        this.status = 'Log cleared.';
        break;
      default:
        return;
    }
    this.render();
    if (!this.formOpen) this.h.refocus();
  }

  /**
   * Logs the form as an entry. Returns its number, 0 if nothing was filled in
   * (nothing logged), or false if storage is full (the status says so).
   */
  private logDraft(): number | false {
    const { state, log } = this.h;
    if (!draftUsed(state.draft)) return 0;
    const entry: FeedbackEntry = { n: (log[log.length - 1]?.n ?? 0) + 1, at: new Date().toISOString(), ...this.h.snapshot(), ...structuredClone(state.draft) };
    log.push(entry);
    if (saveFeedback(log)) return entry.n;
    log.pop();
    this.status = "Couldn't save: the browser's storage is full. Download the log, then clear it.";
    this.render();
    return false;
  }

  /** A fresh form and the next random battle. */
  private toNext(): void {
    this.h.state.draft = emptyDraft();
    saveIterate(this.h.state);
    this.closeForm();
    this.h.next();
  }

  private setStatus(s: string): void {
    this.status = s;
    this.render();
  }

  /** The file you hand back: what it is, then the entries. */
  private exported() {
    return {
      about: 'Linear Motion Lab iterate feedback: one entry per battle, with the setup, how it went, and the lab state (feel, combo and guard rules, move table edits) it was played with.',
      exported: new Date().toISOString(),
      entries: this.h.log,
    };
  }
}
