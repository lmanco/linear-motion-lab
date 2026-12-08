import { SWORD } from './characters/sword';
import type { CharacterDef, EnemyDef } from './defs';
import { DUMMY } from './enemies/dummy';
import type { Move } from './moves';

/** Every playable character, by id. Adding a character means adding its file here. */
export const CHARACTERS: Record<string, CharacterDef> = { [SWORD.id]: SWORD };

/** Every enemy type, by id. */
export const ENEMIES: Record<string, EnemyDef> = { [DUMMY.id]: DUMMY };

/** A def's moves with namespaced ids ('sword.base1'), chain links included. */
export const namespacedMoves = (def: CharacterDef): Move[] =>
  def.moves.map((m) => ({ ...m, id: `${def.id}.${m.id}`, next: m.next && `${def.id}.${m.next}` }));

/** Default moves of every character and enemy, in table order. */
export const ALL_DEFAULT_MOVES: readonly Move[] = [
  ...Object.values(CHARACTERS).flatMap(namespacedMoves),
  ...Object.values(ENEMIES).flatMap(namespacedMoves),
];
