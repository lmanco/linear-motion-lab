import { DEFAULT_FEEL, feel, FEEL_LABEL, feelText, type Feel } from '../engine/feel';
import { BUTTONS, defaultBindings, type Bindings } from '../engine/input';
import type { ControlMode, LabOptions } from '../engine/types';

/** Lab toggles and their defaults (mute isn't a setting that changes play). */
const OPTS: [keyof LabOptions, string, boolean][] = [
  ['box', 'Show hitboxes', false],
  ['slow', 'Half speed', false],
  ['enemyHp', 'Enemy HP bars', false],
  ['castBar', 'Cast bars', false],
  ['whiff', 'Cancel on whiff', false],
  ['freeChain', 'Free arte chaining', false],
  ['runThrough', 'Run through enemies', true],
];
const MODE: Record<ControlMode, string> = { manual: 'Manual', semi: 'Semi-auto', auto: 'Auto' };

/**
 * Every setting that differs from its default, as lines such as
 * "Run speed: ×1 (default ×2)": feel, combo and enemy settings, lab toggles
 * (not mute), your slot's control mode, move table edits and rebound
 * buttons. The iterate form shows them and each log entry keeps them, so a
 * battle played on unusual settings stands out.
 */
export function changedFromDefaults(opt: LabOptions, bindings: Bindings, yourMode: ControlMode, moveEdits: Record<string, Record<string, number>>): string[] {
  const out: string[] = [];
  for (const k of Object.keys(DEFAULT_FEEL) as (keyof Feel)[])
    if (feel[k] !== DEFAULT_FEEL[k]) out.push(`${FEEL_LABEL[k]}: ${feelText(k, feel[k])} (default ${feelText(k, DEFAULT_FEEL[k])})`);
  for (const [k, label, def] of OPTS) if (opt[k] !== def) out.push(`${label}: ${opt[k] ? 'on' : 'off'}`);
  if (yourMode !== 'semi') out.push(`Your control mode: ${MODE[yourMode]} (default Semi-auto)`);
  const moves = Object.entries(moveEdits).filter(([, v]) => v && Object.keys(v).length);
  if (moves.length)
    out.push(`Move table: ${moves.map(([id, v]) => `${id} (${Object.entries(v).map(([f, n]) => `${f} ${n}`).join(', ')})`).join('; ')}`);
  const def = defaultBindings();
  const keys: string[] = [];
  const pad: string[] = [];
  for (const b of BUTTONS) {
    if (bindings.keys[b.id].join() !== def.keys[b.id].join()) keys.push(b.label);
    if (bindings.pad[b.id] !== def.pad[b.id]) pad.push(b.label);
  }
  if (keys.length) out.push(`Keys rebound: ${keys.join(', ')}`);
  if (pad.length) out.push(`Gamepad buttons rebound: ${pad.join(', ')}`);
  return out;
}
