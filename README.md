# Linear Motion Lab

A greybox action battle engine inspired by the Tales series' Linear Motion Battle System. It's built as a training room: you fight a dummy on one line, with a frame meter, hitbox overlay and editable frame data.

**Play it:** https://lmanco.github.io/linear-motion-lab/

All art is placeholder shapes and all sounds are synthesized in code, so there are no asset files.

## What's in it

- A three-hit base chain, four artes on the ground and in the air, and an arcane arte
- Tier cancels: base → arte → arcane, on hit by default
- An eight-frame input buffer, hitstop scaled to damage, screen shake, launchers and juggles with gravity that grows with combo length, knockdowns
- Guard, and a backstep with invulnerable frames
- A dummy that can stand still, guard (the arcane arte crushes guard) or swing back (hit its wind-up for a counter hit)
- Lab tools: frame meter, hitbox overlay, half speed, pause and frame step, live move-data editing saved in the browser
- Keyboard, gamepad and touch controls

## Controls

| Action | Keyboard | Gamepad |
| --- | --- | --- |
| Move | A / D or arrows | Left stick or d-pad |
| Jump | Space | A |
| Base attack (chain ×3) | J | X |
| Arte (aim with W or S) | K | B |
| Arcane arte (after an arte) | U | Y |
| Guard / backstep | L, then tap away from the dummy | Shoulder buttons |
| Pause / step / reset | P / O / R | Start pauses |
| Hitboxes | H | |

## Running locally

```sh
npm install
npm run dev        # dev server with hot reload
npm run typecheck
npm run build      # production build into dist/
```

## Project layout

```
src/
  data/moves.ts        frame data for every move: the file you tune
  data/storage.ts      saves move-table edits in localStorage
  engine/constants.ts  physics, buffer, cancel and dummy tuning
  engine/game.ts       battle state, input buffer, cancel rules, hits, combos
  engine/input.ts      keyboard, gamepad and touch input
  engine/audio.ts      synthesized sound effects
  entities/player.ts   player states, moves and physics
  entities/dummy.ts    training dummy behaviour
  render/renderer.ts   all canvas drawing (swap this for sprites later)
  ui/panel.ts          readout, lab settings and the move table
  main.ts              wiring and the fixed 60 fps loop
```

## Deploying

Every push to `main` builds the site and publishes it to GitHub Pages through `.github/workflows/deploy.yml`. One-time setup: in the repo's **Settings → Pages**, set **Source** to **GitHub Actions**.

---

This is a fan-made project and is not affiliated with Bandai Namco or the Tales series.
