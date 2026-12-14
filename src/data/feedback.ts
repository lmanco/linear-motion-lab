import type { RandomOptions } from './random';
import type { Feel } from '../engine/feel';
import type { ControlMode, LabOptions, Rules } from '../engine/types';
import type { EnemySetup, TrainingSetup } from './training';

/**
 * Iterate feedback: one entry per battle you wrote about, with what was
 * fought, how it went and the lab state it was played with, so the notes can
 * be read back later (exported as JSON). Kept in localStorage.
 */

/** The multiple-choice questions, each with its three answers (low, right, high). */
export const QUESTIONS = {
  pace: { label: 'Pace', answers: ['Too slow', 'About right', 'Too fast'] },
  impact: { label: 'Hit impact', answers: ['Too light', 'About right', 'Too heavy'] },
  enemies: { label: 'Enemies', answers: ['Too passive', 'About right', 'Too aggressive'] },
  control: { label: 'Control', answers: ['Sluggish', 'About right', 'Twitchy'] },
} as const;
export type Question = keyof typeof QUESTIONS;

/** What you write about one battle. */
export interface FeedbackDraft {
  /** 1 (trivial) to 10 (brutal); null: not rated. */
  difficulty: number | null;
  answers: Partial<Record<Question, string>>;
  good: string;
  bad: string;
  notes: string;
}

export const emptyDraft = (): FeedbackDraft => ({ difficulty: null, answers: {}, good: '', bad: '', notes: '' });

/** A draft is worth saving once anything in it is filled in. */
export const draftUsed = (d: FeedbackDraft): boolean =>
  d.difficulty !== null || Object.keys(d.answers).length > 0 || !!(d.good.trim() || d.bad.trim() || d.notes.trim());

/** How the battle went when the entry was saved. */
export interface FeedbackResult {
  outcome: 'won' | 'lost' | 'unfinished';
  /** Fighting time, m:ss. */
  time: string;
  maxCombo: { hits: number; dmg: number };
  /** Each party member's HP left, as "hp / max", by character id. */
  partyHp: Record<string, string>;
  /** Enemies still standing. */
  enemiesLeft: number;
}

export interface FeedbackEntry extends FeedbackDraft {
  /** Entry number in this log (1, 2, ...). */
  n: number;
  /** When it was saved (ISO time). */
  at: string;
  /** Commit the page was built from. */
  build: string;
  setup: {
    /** Character ids in formation order (the first slot is yours), with each slot's control mode. */
    party: { id: string; control: ControlMode }[];
    /** Type and behaviour; the repeat settings only for enemies on "repeat a move". */
    enemies: (Pick<EnemySetup, 'id' | 'mode'> & Partial<EnemySetup>)[];
    stage: TrainingSetup['stage'];
    rules: Rules;
  };
  result: FeedbackResult;
  /** What it was played on and with. */
  played: Played;
  /** The lab state it was played with. */
  feel: Feel;
  lab: Pick<LabOptions, 'whiff' | 'freeChain' | 'slow'>;
  /** Move table values changed from the defaults, by move id. */
  moveEdits: Record<string, Record<string, number>>;
  /** Every setting that differs from its default, one line each ("Run speed: ×1 (default ×2)"). */
  changed: string[];
  /** The random battle's options, its budget and what its enemies cost (null for a setup that wasn't rolled). */
  random: RandomOptions & { budget: number | null; cost: number | null; surrounded: boolean };
}

/** What a battle was played on and with. */
export interface Played {
  /** Battle-button presses per device during the battle (keyboard, gamepad, touch buttons). */
  presses: { keyboard: number; gamepad: number; touch: number };
  /** Player 1's gamepad, as the browser names it ('' if none). */
  gamepad: string;
  /** With two or more players: each player's presses (player 1 first) and gamepad. presses is all of them together. */
  players?: { presses: { keyboard: number; gamepad: number; touch: number }; gamepad: string }[];
  /** A guess from the browser: phone, tablet or desktop. */
  device: 'phone' | 'tablet' | 'desktop';
  touchScreen: boolean;
  /** Browser and system, e.g. "Chrome on macOS". */
  browser: string;
  /** Screen and window size in CSS pixels. */
  screen: string;
  window: string;
}

/** The device half of Played, from the browser. */
export function deviceInfo(): Pick<Played, 'device' | 'touchScreen' | 'browser' | 'screen' | 'window'> {
  const ua = navigator.userAgent;
  const touchScreen = navigator.maxTouchPoints > 0;
  // iPads report a Mac user agent; touch gives them away.
  const tablet = /iPad|Tablet/i.test(ua) || (/Android/i.test(ua) && !/Mobile/i.test(ua)) || (/Macintosh/.test(ua) && touchScreen);
  const device = tablet ? 'tablet' : /Mobi|iPhone|Android/i.test(ua) ? 'phone' : 'desktop';
  const name = /Edg\//.test(ua) ? 'Edge' : /Firefox\//.test(ua) ? 'Firefox' : /Chrome\//.test(ua) ? 'Chrome' : /Safari\//.test(ua) ? 'Safari' : 'a browser';
  const os = /iPhone|iPad/.test(ua) || (/Macintosh/.test(ua) && touchScreen) ? 'iOS' : /Android/.test(ua) ? 'Android' : /Mac OS X/.test(ua) ? 'macOS' : /Windows/.test(ua) ? 'Windows' : /Linux/.test(ua) ? 'Linux' : 'another system';
  return {
    device,
    touchScreen,
    browser: `${name} on ${os}`,
    screen: `${screen.width}×${screen.height}`,
    window: `${innerWidth}×${innerHeight}`,
  };
}

/** "keyboard", "gamepad (Xbox Wireless Controller)", "touch and keyboard"...: what was pressed most first. */
export function playedWith(p: Played): string {
  const names: Record<keyof Played['presses'], string> = { keyboard: 'keyboard', gamepad: p.gamepad ? `gamepad (${p.gamepad.replace(/\s*\(.*$/, '')})` : 'gamepad', touch: 'touch buttons' };
  const used = (Object.keys(p.presses) as (keyof Played['presses'])[]).filter((k) => p.presses[k] > 0).sort((a, b) => p.presses[b] - p.presses[a]);
  const what = used.length ? used.map((k) => names[k]).join(' and ') : 'nothing pressed (watched)';
  return p.players ? `${what}, ${p.players.length} players` : what;
}

const KEY = 'lml-feedback';
const STATE_KEY = 'lml-iterate';

export function loadFeedback(): FeedbackEntry[] {
  try {
    const v = JSON.parse(localStorage.getItem(KEY) ?? '[]');
    return Array.isArray(v) ? v : [];
  } catch {
    return [];
  }
}

/** Saves the log; false if storage is full or unavailable. */
export function saveFeedback(log: FeedbackEntry[]): boolean {
  try {
    localStorage.setItem(KEY, JSON.stringify(log));
    return true;
  } catch {
    return false;
  }
}

/** Iterating or not, and the draft being written (so a reload doesn't lose it). */
export interface IterateState {
  on: boolean;
  draft: FeedbackDraft;
}

export function loadIterate(): IterateState {
  try {
    const v = JSON.parse(localStorage.getItem(STATE_KEY) ?? 'null') as Partial<IterateState> | null;
    if (v && typeof v === 'object') return { on: !!v.on, draft: { ...emptyDraft(), ...(v.draft ?? {}) } };
  } catch {
    /* defaults */
  }
  return { on: false, draft: emptyDraft() };
}

export function saveIterate(s: IterateState): void {
  try {
    localStorage.setItem(STATE_KEY, JSON.stringify(s));
  } catch {
    /* storage unavailable */
  }
}

/** Characters the log takes in storage (what browsers count against the limit). */
export const logBytes = (log: FeedbackEntry[]): number => JSON.stringify(log).length;
/** Roughly what browsers allow a page in localStorage, in characters. */
export const STORAGE_BYTES = 5 * 1024 * 1024;
