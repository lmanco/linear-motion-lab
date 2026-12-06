# Linear Motion Lab

A greybox Tales-style (Linear Motion Battle System) action battle engine in TypeScript + Vite, rendered to a 2D canvas. It's a play project: the goal is satisfying combat feel, tuned like a fighting game.

## Commands

- `npm run dev`: dev server
- `npm run typecheck`: strict type check; run after every change
- `npm run build`: type check + production build to `dist/`

## Architecture

- Fixed 60 fps simulation (`main.ts` loop, `Game.update()`); rendering is separate and reads state only.
- Every timing is in frames. Moves are data in `src/data/moves.ts` (startup `s`, active `a`, recovery `r`, hitbox, knockback, flags). Add new moves there first, then wire input in `Game.pick()`.
- `Game` owns all battle state. Entity logic lives in plain functions (`updatePlayer`, `updateDummy`) that take the `Game`.
- Hitstop (`game.stop`) freezes the simulation but not input buffering. The buffer is stamped with `game.frame`, which doesn't advance during hitstop.
- Cancel rules: chain to `move.next` with attack, or to a higher tier with arte/arcane, during the active frames or early recovery, only after a hit unless "cancel on whiff" is on.
- Tunables belong in `src/engine/constants.ts` or the move data, not inline.
- `render/renderer.ts` is the only place that draws. Art is placeholder shapes on purpose; keep gameplay independent of art so sprites can be swapped in later.

## Conventions

- No runtime dependencies. Keep it a static site that deploys to GitHub Pages.
- Original names and shapes only: no assets, names or characters from the Tales series or other games.
- Coordinates: arena 960×540, floor at `GROUND_Y`, +x forward when facing right, negative y is up. Hitbox offsets are relative to the feet and mirrored by facing.
- When changing feel, describe the frame-data change in the commit message (for example "Rising Gale startup 8 → 7").
