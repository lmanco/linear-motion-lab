import { BOW } from './characters/bow';
import { BRAWLER } from './characters/brawler';
import { CASTER } from './characters/caster';
import { SWORD } from './characters/sword';
import type { CharacterDef, EnemyDef } from './defs';
import { DUMMY } from './enemies/dummy';
import { HEXMOTH } from './enemies/hexmoth';
import { SKITTER } from './enemies/skitter';
import { THORNBACK } from './enemies/thornback';
import type { Move } from './moves';

/** Every playable character, by id. Adding a character means adding its file here. */
export const CHARACTERS: Record<string, CharacterDef> = { [SWORD.id]: SWORD, [BRAWLER.id]: BRAWLER, [CASTER.id]: CASTER, [BOW.id]: BOW };

/** Every enemy type, by id. */
export const ENEMIES: Record<string, EnemyDef> = { [DUMMY.id]: DUMMY, [THORNBACK.id]: THORNBACK, [SKITTER.id]: SKITTER, [HEXMOTH.id]: HEXMOTH };

/** A def's moves with namespaced ids ('sword.base1'), chain links included. */
export function namespacedMoves(def: CharacterDef): Move[] {
  const ns = (id: string) => `${def.id}.${id}`;
  return def.moves.map((m) => ({
    ...m,
    id: ns(m.id),
    next: m.next === undefined ? undefined
      : typeof m.next === 'string' ? ns(m.next)
      : Object.fromEntries(Object.entries(m.next).map(([d, id]) => [d, ns(id)])),
  }));
}

/** Default moves of every character and enemy, in table order. */
export const ALL_DEFAULT_MOVES: readonly Move[] = [
  ...Object.values(CHARACTERS).flatMap(namespacedMoves),
  ...Object.values(ENEMIES).flatMap(namespacedMoves),
];
