import { DEFAULT_FEEL, feel, FEEL_LABEL, feelText, type Feel } from '../engine/feel';
import { BUTTONS, defaultBindings, type Bindings } from '../engine/input';
import type { ControlMode, LabOptions } from '../engine/types';

const OPT_LABEL: Partial<Record<keyof LabOptions, string>> = {
  box: 'Show hitboxes',
  slow: 'Half speed',
  enemyHp: 'Enemy HP bars',
  castBar: 'Cast bars',
  whiff: 'Cancel on whiff',
  freeChain: 'Free arte chaining',
};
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
  for (const [k, label] of Object.entries(OPT_LABEL) as [keyof LabOptions, string][]) if (opt[k]) out.push(`${label}: on`);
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
