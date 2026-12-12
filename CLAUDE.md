# Linear Motion Lab

A greybox Tales-style (Linear Motion Battle System) action battle engine in TypeScript + Vite, rendered to a 2D canvas. It's a play project: the goal is satisfying combat feel, tuned like a fighting game.

## Commands

- `npm run dev`: dev server
- `npm run typecheck`: strict type check; run after every change
- `npm run build`: type check + production build to `dist/`

## Architecture

- Fixed 60 fps simulation (`main.ts` loop, `Battle.update()`); rendering is separate and reads state only. `battle/` never touches the DOM.
- Every timing is in frames. Moves are data: each character and enemy is one file in `src/data/characters/` or `src/data/enemies/` (stats, motion, look, moves with startup `s`, active `a`, recovery `r`, hitbox, knockback, flags, and a slot table of which move each input uses). Register new ones in `src/data/roster.ts`. Adding a character should need no engine code.
- Move ids are namespaced by character id once loaded (`sword.base1`); data files use local ids.
- `Battle` (`battle/battle.ts`) owns all battle state: `fighters[]` (party and enemies share the `Fighter` model in `battle/fighter.ts`) and `controlled`, the party member the player drives.
- Fighters never read input. A controller (`control/`: `HumanController`, AI controllers) writes `fighter.intent` each frame and queues presses into the fighter's own input buffer with `Battle.queue`. AI goes through the same buffer, cancel rules and TP costs as the player.
- Per-frame logic: `battle/actions.ts` (buffered actions, slot lookup, cancels), `battle/motion.ts` (states, physics, move frames, hit checks), `battle/hits.ts` (`strike`: guard, counter, damage, knockback).
- Hitstop is per fighter (`fighter.stop`): a hit freezes its attacker and defender only (the defender alone for projectiles); arcane artes use the battle-wide `battle.stop`. A frozen fighter skips think, actions and physics but still buffers input; buffers are stamped with its own `fighter.clock`, which doesn't advance during its hitstop.
- Hits are found for every fighter first, then applied in one pass, so trades land both ways.
- Hitstun decays over a combo on one fighter (`HITSTUN_DECAY`, per-enemy `decay`; the dummy is exempt). Moves can have ironstance (`iron`): hits during startup and active frames that deal less than what's left are absorbed (damage still lands), bigger ones and `crush` moves break it.
- One mode: training, set up by `TrainingSetup` (`data/training.ts`, saved as `lml-setup`; the Training card is `ui/setup.ts`): party, enemies, stage, enemy behaviour (`TrainingSettings.enemyMode`: own AI from `control/ai/enemy.ts`, or `HoldController`) and `Rules` (regen, partyKo, enemyDamage, respawn, outcome), which the battle reads live. Presets: the training room and a battle (an encounter from `src/data/encounters.ts`), plus saved ones (`SavedPreset`: a setup and the slots' control modes, `lml-presets`). Main builds the `BattleSetup` from it. Enemies at 0 HP go to `ko`, fade and are removed (or respawn); party members at 0 HP stay `ko`; targets move on.
- A battle runs through `Battle.phase`: `intro` (walk in, no input) → `fight` → `victory` / `defeat` (half-speed beat, no new actions) → `results` (`battle/results.ts` totals; main shows the small `ui/results.ts` panel with Retry). Without the `outcome` rule it's always `fight`. It's a lab: no game presentation (title cards, grades) until there's design for it; the battle menu is plain lists.
- The roster is every member in `party.config.ts` whose character exists; the setup picks who's in the party. The controlled one gets `HumanController`; the others get `PartyAI` (`control/ai/party.ts`). `Battle.switchControl` hands control over and re-attaches controllers through `switchTo`, which also swaps formation places so the one you control stays in the first slot (the menu and a KO'd controlled member both use it).
- Arcanes have no button. The loadout (`data/loadout.ts`, saved as `lml-loadout`) is per character: arte slots and four shortcuts (any party member's arte), used while you control them, applied to fighters by `Battle.applyLoadout`; and `off`, the artes party AI won't use (otherwise it picks from all of them, ignoring slots). Base attacks have ground and air slots; artes are one set of four directions, and each arte's `air` flag says where it's done (an air arte used on the ground hops up first: `Fighter.hop`, `stepHop`). A shortcut queues an `Action.move`; for an ally it's a `PartyAI.order`. The battle menu (`ui/menu.ts`, pages in `ui/menuPages.ts`) pauses the battle like target picking; besides Switch and Artes it has Training (the same setup as the card, via `setupChanged`) and Lab settings pages, whose settings are `MenuItem.adjust` items changed with left / right.
- Control mode per formation slot (`lml-control`; defaults: the first slot, yours, semi-auto, the rest auto), set on the Artes page of whoever is in the slot; `Battle.slotOf`. Auto gets a `PartyAI`, even the one you control. On manual or semi-auto, the one you control gets `HumanController` and the others `idleController` (they'd need a second controller). `Battle.reassign` on change. Semi-auto queues presses with `Action.face` toward the target and walks into reach first. Holding the target button sets `Battle.picking`, and main stops updating the battle until it's released.
- Cancel rules: chain to `move.next` with attack, or to a higher tier with arte/arcane, during the active frames or early recovery, only after a hit unless "cancel on whiff" is on; a base shot (tier 0 with `proj`) doesn't wait for its hit, since it's still in flight.
- Projectiles: `move.proj` is a speed (a wave) or a `ProjDef` (`projOf`): angle (`vy`), height, range, `pierce`, volleys (`count` every `gap` active frames) and `rain` (falls on the target's area). Spawned by `fireShots` in motion.ts, moved and hit in `Battle.updateProjectiles`. A ranged character's `keep` makes party AI back off when enemies get close.
- Spells: a move with `cast` (frames; editable in the move table, only for moves that have one) has a cast phase (`phaseOf` 'k', meter code `k`) between startup and release; `leadOf(m)` is startup plus cast, and everything timed from the active frames uses it. A hit during the cast breaks it. On release, `effect` (`battle/effects.ts`) does damage, heal or buff over a single fighter or an area (at the caster, its target, or the weakest ally; areas can pulse). Buffs are `fighter.buffs`, read through `statOf`. Party AI casts from neutral only when no enemy is within `PARTY_AI.castSafe`, heals allies below `healBelow` first, and doesn't cancel into spells.
- Damage is `move.dmg × attacker ATK / defender DEF` (spells: M.ATK / M.DEF), buffs included; 100 is the baseline stat, so the lab's raw numbers land unchanged at baseline.
- Tunables belong in `src/engine/constants.ts` or the data files, not inline.
- Feel settings (`engine/feel.ts`, the live `feel` object, saved as `lml-feel`): lab multipliers over the data (speed, knockback, launch, gravity, walk, cast via `castOf`) and pose stepping (`Renderer.poseFrame`), changed from the Lab settings card and menu page. They're for finding the feel; once it settles, bake the values into the data and set them back to 1. Order: feel first, then a balance pass (damage per second, per TP, range across characters).
- `render/renderer.ts` is the only place that draws. Art is placeholder shapes on purpose; each fighter's `look` picks colours and weapon drawing, so sprites can be swapped in later.
- Party names come from `src/data/party.config.ts`, overridable with `VITE_PARTY_NAMES` in `.env.local` (gitignored); local names stay out of commits.
- `docs/ROADMAP.md` is the plan toward the MVP party battle; milestones end runnable, typechecked and committed.

## Conventions

- No runtime dependencies. Keep it a static site that deploys to GitHub Pages.
- Original names and shapes only: no assets, names or characters from the Tales series or other games.
- Coordinates: arena 960×540, floor at `GROUND_Y`, +x forward when facing right, negative y is up. Hitbox offsets are relative to the feet and mirrored by facing.
- When changing feel, describe the frame-data change in the commit message (for example "Rising Gale startup 8 → 7").
