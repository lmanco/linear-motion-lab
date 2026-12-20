# Linear Motion Lab

A greybox action battle engine inspired by the Tales series' Linear Motion Battle System. It's one training mode with a frame meter, hitbox overlay and editable frame data, whose setup runs from the classic training room (you against a dummy) to a full battle against a group of enemies on a wider, scrolling stage.

**Play it:** https://lmanco.github.io/linear-motion-lab/

All art is placeholder shapes and all sounds are synthesized in code, so there are no asset files.

## What's in it

- Directional base attacks (neutral, up, down, side) whose chains branch on the held direction, base artes and an arcane arte per character, assigned to arte directions or shortcuts
- Tier cancels: base attack → base arte → arcane arte, on hit by default; arcane artes also work from neutral; a lab toggle allows free arte-to-arte chaining
- Committed jumps (guard + up): up-back, straight up or up-forward, no steering in the air
- An eight-frame input buffer, hitstop scaled to damage, screen shake, launchers and juggles with gravity that grows with combo length, knockdowns
- Guard (a share of the damage still gets through, but never the last HP), a backstep hop with invulnerable frames, and walking or running (double-tap and hold a direction)
- A dummy: an enemy like the others (same behaviour settings), heavy, can't walk, slow swings (hit its wind-up for a counter hit), and combos on it don't decay
- Feel settings (saved, also in the in-game menu): pose stepping (hold each pose a few frames, like sprite animation) and multipliers for game speed, knockback, launch height, gravity, walk speed, run speed and cast time, to try how the battle moves before baking numbers into the data. Combo and guard rules next to them: damage through guard, wall push (knockback a cornered target can't take pushes you back), combo memory (a hit soon after the target got free carries on the combo, so hitstun decay and juggle gravity keep counting), wake-up invulnerability after a knockdown, a post-combo pause in which enemies guard with no reaction delay, and a juggle time limit (kept in the air longer than that, hits lift the target less and less until it falls out). Enemy settings for difficulty: enemy HP (from the next fight), the damage they deal, and their pace (how quickly they react, decide and attack again); by default they're tougher than their data: HP ×1.5, damage ×1.4, pace ×1.3. Only settings you've moved are saved, so changed defaults reach you
- Training setup (saved): which party members fight, up to eight enemies (dummy, Thornback, Skitter, Hexmoth), each with its own behaviour (their own AI, stand still, always guard, attack only, or repeat one move: neutral, up, down or side attack, or an arte, every so many frames, walking in first or from where it stands, to feel each kind of hit: knockback, knockdown, launch), room or wide stage, and the rules: party regen, party KO, enemies take damage, KO'd enemies come back, and win or lose (walk-in, victory or defeat, results with retry). Two presets, Training room and Battle, and your own: save the current setup (with the party slots' control modes) as a named preset to load later. All of it, and the lab toggles, can be changed from the in-game menu too, so a controller is enough to set up and test. Random battle: a preset that rolls a party (1 to 4 in random order, the others on Auto) and an enemy group to a budget (each enemy type has a cost; low, normal or high difficulty), fought to victory or defeat, with New random battle next to Retry when it ends. Its options: keep your character or the whole party, party size, keep the enemy group, and whether some battles start surrounded. Iterate: random battles by the same options; when it ends, a form in the game window asks about it: difficulty 1 to 10, pace, hit impact, enemies and control, what felt good or bad, and notes. Save and next logs it with the setup, how it went, what it was played on and with (keyboard, gamepad and which one, touch buttons; phone, tablet or desktop, browser, screen size) and the lab state, then rolls the next battle (or skip, retry the same one, or save and stop). Each entry also lists every setting changed from its default, which the form shows before you save, and the random battle's options and budget. A strip under the arena shows the battle and the log, which stays in the browser until you download or copy it as JSON and clear it. Quick settings above the arena: the presets, whether random battles keep the party or the enemies (to compare enemy groups against one party, or parties against one group), who's in the party and how many of each enemy. With nothing saved it starts as the Battle preset
- Enemies: a brute (Thornback), a quick striker (Skitter) and a caster (Hexmoth, whose casts you can break) with HP and their own AI (approach, attack, guard what they see coming, keep their distance, chase whoever hurts them most); a target you cycle, with a marker, that moves on when its enemy falls
- Enemies can fight back: hitstun shrinks over a long combo (from the 5th hit), opening gaps they guard or hit back through, and heavy enemy moves have ironstance (they absorb hits until the damage breaks the stance; a steel outline shows it)
- A party of four: Aldren (sword), Pell (brawler, fast fists, more TP per hit), Ysolde (caster: spells with a cast you can be hit out of; bolts, a frost ring, heals, a DEF buff) and Wren (archer: arrows, angled and low shots, piercing shots, volleys that rain on the target's area). The one you don't control fights on its own (chains, cancels into artes and arcanes, follows your target); switch any time, even mid-combo
- A battle menu (pauses the fight): a row of icons about two-thirds up the arena (Artes, Equipment, Strategy, Items, Switch; the selected one grows and shows its name above it; Equipment and Items aren't built yet), with the lab's Training and Lab settings set apart at the right, and arte or Esc to close. From it: switch who you control (they trade places in the formation), and per character: the artes on each direction, four shortcuts to any party member's artes (using an ally's tells them to do it), and which artes party AI may use (it can use all of them otherwise)
- Control mode per formation slot, set in the menu for whoever is in it: Manual, Semi-auto (the default for the first slot, yours: attack, arte and shortcut presses face the target and run to it when it's out of reach) or Auto (the other slots' default: party AI plays them; the Artes page then lists every arte to switch on or off). Manual or Semi-auto on a slot you aren't controlling leaves its member idle, waiting for a second controller
- Arte names pop in at the top as they're used (enemy artes in red); no other on-screen text messages. Enemy HP bars and cast bars (over a caster's head, filling to the release) are lab settings, off by default. Running passes through enemies (walking still pushes); "Run through enemies" in Lab settings turns it off
- Hitstop per fighter: only the attacker and defender freeze, except for arcane artes
- Lab tools: frame meter, hitbox overlay, half speed, pause and frame step, live move-data editing saved in the browser
- Keyboard, gamepad and touch controls, all rebindable
- Party AI strategy per character, from the battle menu (Strategy, or each member's Artes page): aggressive (closes in and spends freely), defensive (waits for openings, guards and backsteps, keeps TP back) or support (stays back, heals early, saves TP for heals). Whole party sets everyone at once.
- Local co-op, up to four players: the keyboard, touch buttons and the first gamepad are player 1; another gamepad joins as player 2 (then 3, 4) by pressing any button. Player N plays party slot N, with their own targeting, shortcuts and Switch (another player's character can't be taken). A slot on Auto changes to Semi-auto when its player joins. The menu pauses everyone and only its opener drives it. The HUD outlines each player's character in their colour, marked P1, P2. If a player's gamepad disconnects, party AI plays their character, with the slot's control mode left as it was, until a gamepad presses a button again and takes the empty place back. The Iterate log records each player's presses and gamepad.

## Controls

Made for a PlayStation-style gamepad; any standard pad works with the same button positions. Every action can be rebound for keyboard and gamepad in the **Controls** card under the arena, and bindings are saved in the browser.

| Action | Keyboard | Gamepad |
| --- | --- | --- |
| Move | A / D or arrows | Left stick or d-pad |
| Base attack (chain ×3; up, down or side changes it) | J | ✕ |
| Base arte (neutral, up, down or side) | K | ○ |
| Battle menu | U or Enter | △ |
| Shortcuts ↑ → ↓ ← (default ↑: your character's arcane) | 1 2 3 4 | Right stick |
| Guard / backstep | L, then tap backward | □, then tap backward |
| Run | Double-tap A or D and hold | Double-tap left or right and hold |
| Jump (add a side for forward or back) | L + W | □ + up |
| Target: tap for the next one; hold to pause and pick with left / right | Space | R1 |
| Pause / step / reset | P / O / R | Options pauses |
| Mute (also the Sound button above the arena) | M | |
| Hitboxes | H | |

The **Gamepad** card shows whether a pad is detected (browsers only report one after you press a button), whose it is, and which buttons and stick values it reads.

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
  data/characters/     one file per playable character: stats, look, moves, slots
  data/enemies/        one file per enemy type: stats, moves, AI behaviour
  data/encounters.ts   battles: stage width, who stands where
  data/roster.ts       registry of characters and enemies
  data/party.config.ts party members and names (override names in .env.local)
  data/moves.ts        the Move type: frame data fields
  data/storage.ts      saves move-table edits and bindings in localStorage
  battle/battle.ts     battle state, fighters, update order, projectiles
  battle/fighter.ts    the Fighter model shared by party and enemies
  battle/actions.ts    input buffer, move slots, cancel rules
  battle/motion.ts     fighter states, physics, move frames, the hit pass
  battle/hits.ts       guard, counter hits, damage, knockback
  control/             controllers: human input, party AI, enemy AI, hold still
  engine/constants.ts  physics, buffer, cancel and AI tuning
  engine/input.ts      keyboard, gamepad and touch input, bindings
  engine/audio.ts      synthesized sound effects
  render/renderer.ts   all canvas drawing (swap this for sprites later)
  battle/results.ts    end-of-battle totals
  ui/panel.ts          readout, controls, lab settings and the move table
  ui/results.ts        the end-of-battle panel over the arena
  main.ts              wiring and the fixed 60 fps loop
```

The plan toward a four-character party battle is in [docs/ROADMAP.md](docs/ROADMAP.md).

## Deploying

Every push to `main` builds the site and publishes it to GitHub Pages through `.github/workflows/deploy.yml`. One-time setup: in the repo's **Settings → Pages**, set **Source** to **GitHub Actions**.

---

This is a fan-made project and is not affiliated with Bandai Namco or the Tales series.
