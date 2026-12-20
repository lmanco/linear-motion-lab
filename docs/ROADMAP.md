# Roadmap: from lab to MVP party battle

Status: **draft 2**, revised after the first review (stats, AoE heals, names
config, TP, cancel rules, gamepad). No game code has changed yet.

Terms used below, as in the series: a **base attack** is the plain attack
chain, a **base arte** is a normal arte, and an **arcane arte** is the top tier.

The goal of the MVP is a fully playable four-character party battle against
several enemies, greybox art kept. The lab stays: every lab tool keeps working
and the training room becomes one mode beside the real battle.

This document has four parts:

1. [What in the current code won't scale](#1-what-wont-scale-and-should-change-first)
2. [Target architecture](#2-target-architecture): data model, code layout, frame loop
3. [Design decisions](#3-design-decisions) for each MVP feature
4. [Milestones](#4-milestones): small steps, each ending runnable, typechecked and committed

---

## 1. What won't scale, and should change first

The current code is tidy for one player and one dummy. These spots assume
exactly that pair, and they block almost every MVP feature:

| Where | Today | Problem | Change |
| --- | --- | --- | --- |
| `Game.p`, `Game.d` | Two fields, two different types (`Player`, `Dummy`) | Can't have 4 + N fighters; the dummy can't use moves | One `Fighter` type, `battle.fighters: Fighter[]`, a `team` field |
| `updatePlayer`, `Game.startMove`, `Game.tryAct` | Read `g.input` directly | AI and party members can't drive a fighter | Fighters read an **Intent** each frame; a controller (human or AI) writes it |
| `Game.buffered` | One global input buffer | Every fighter needs its own | Buffer lives on the fighter |
| `Game.pick()` | Hard-coded move ids per direction | A second character needs a second `pick` | Per-character **slot table** in data |
| `MoveId` union, `MoveTable = Record<MoveId, Move>` | Closed list of ten ids | A new character means editing a type | `MoveId` becomes a string, namespaced `char.move` |
| `Game.strike()` | Always hits `this.d`; sets `this.p.conf` | One victim, one attacker | `strike(attacker, defender, move, ...)` |
| `Player.last` | One "last hit frame" per move | A sweep can only hit one of three enemies | Per-target hit log on the move instance |
| `Game.combo` + juggle gravity | Global combo drives juggle gravity | Two juggled enemies share a gravity ramp | Juggle count per defender; party combo counter separate |
| `Game.stop` | Global hitstop freezes everything | With four fighters landing hits, the whole screen stutters constantly and your character freezes on hits it didn't make | Per-fighter hitstop (attacker + defender); see [3.1](#31-hitstop-goes-per-fighter) |
| `separate()` | Pushes exactly two bodies apart | N bodies | Sort by x, push apart only opposing teams |
| `DUMMY` constants, `dummySwingBox`, `swingHits` | Enemy attack is special-cased code | Enemies need real move lists | Dummy swing becomes a move in data (s 27, a 5, r 29: the same timing; the old wind-up counted its start frame) |
| `updateProjectiles` | Only checks the dummy, confirms only the player's move | Enemy and ally projectiles | Projectiles carry owner + team |
| `HP_MAX`, `TP_MAX`, `TP_REGEN`, `WALK_SPEED`, `JUMP_VY` | Global constants | Characters differ | Per-character stats; constants keep only world physics |
| `updatePlayer` | `hp + 1` every frame | Fine for a lab, wrong for a battle | HP regen only in training mode |
| `Renderer.drawPlayer/drawDummy`, `swordAngle` checks `m.id === 'storm'` | Look tied to two entities and one move id | Four weapons, enemy shapes | Per-fighter `look` data; move render hints (`spin`) in data |
| `Options` | Lab toggles and dummy mode mixed | Battle settings are different | Split `LabOptions` and battle settings |
| `Math.random()` in the sim (sparks, number jitter) | Non-deterministic | AI and replays get hard to debug | Seeded RNG owned by the battle; render may still use `Math.random` |
| `Panel` move table | Lists `DEFAULT_MOVES` of one character | Many characters and enemies | Character picker above the table |

The first milestone fixes the top half of this table without changing how the
game feels.

---

## 2. Target architecture

### 2.1 Everything a fighter is, is data

A character is one file that exports a `CharacterDef`. Adding a fifth character
means adding one file and listing it in `data/roster.ts`; no engine code changes.

```ts
// data/characters/sword.ts (sketch, field names are final-ish)
export const SWORD: CharacterDef = {
  id: 'sword',                         // stable id; moves are 'sword.base1' etc.
  name: 'Aldren',                      // default display name; the party config overrides it (2.2)
  role: 'sword',                       // used by AI defaults and the HUD icon
  stats: {                             // battle stats, 100 = baseline (2.5)
    hp: 1000, tp: 100,
    atk: 100, def: 100,                // physical: base attacks and physical artes
    matk: 60, mdef: 80,                // spells and elemental artes
    agl: 100,                          // movement speed and evasion (backstep)
    luck: 100,                         // crits and other chance rolls
  },
  motion: {                            // feel, not stats: tuned like frame data
    walk: 3.4, jumpVy: -13, jumpVx: 3, // committed jump arc (3.3)
    weight: 1,                         // scales knockback received
  },
  tpOnHit: 1,                          // TP gained per base attack hit (3.9)
  body: { w: 42, h: 94 },              // hurtbox
  look: { light: '#8fcaff', dark: '#2f6fc0', weapon: 'sword', reach: 54 },
  moves: [ /* MoveDef[] with local ids: 'base1', 'fang', ... */ ],
  // Which move each input uses. Artes listed here are the defaults;
  // the battle menu can reassign any learned arte to any slot.
  slots: {
    ground: {
      base: { n: 'base1', up: 'rise', down: 'low', side: 'lunge' },  // chain starters (3.4)
      arte: { n: 'fang', up: 'gale', down: 'rush', side: 'sever' },
      arcane: 'storm',
    },
    air: {
      base: { n: 'air1', up: null, down: 'airLow', side: null },
      arte: { n: 'fang', up: null, down: 'talon', side: null },
      arcane: 'storm',
    },
  },
  ai: { range: 'close', preferred: 90 }, // hints for party AI (3.7)
};
```

The id is the role (`sword`, `brawler`, `caster`, `bow`), not a name, so
names stay pure display text and can be changed anywhere without touching
move ids or saved data.

Enemies use the same shape (`EnemyDef = CharacterDef + behaviour`), so enemy
attacks are frame data in the move table too, editable in the lab:

```ts
export const THORNBACK: EnemyDef = {
  id: 'thornback', name: 'Thornback', /* stats, body, look, moves, slots */
  behaviour: {
    sight: 400, reaction: 14,          // frames before it reacts to a threat
    weights: { approach: 3, attack: 4, guard: 2, keepAway: 0 },
    guardChance: 0.35, keepDistance: null,
  },
};
```

Encounters are data as well:

```ts
export const ENCOUNTERS: EncounterDef[] = [
  { id: 'glade', name: 'Mossy Glade', stage: 1440, par: 90,
    enemies: [{ def: 'thornback', x: 900 }, { def: 'skitter', x: 1050 }, { def: 'skitter', x: 1200 }] },
];
```

**Moves.** `Move` keeps every current field (`s a r dmg stun kx ky tp box next
lunge hang proj self hold every land fin crush sw`) and gains a few:

| Field | Purpose |
| --- | --- |
| `id: string` | Namespaced at load: `sword.base1` |
| `next` (extended) | Still a single move id; can also be per direction, `{ n, up, down, side }`, so each hit of a base chain can branch on the held direction (3.4) |
| `elem?: 'phys' \| 'magic'` | Which attack and defence stats apply (2.5); default `phys` |
| `reach?: number` | How far it hits, for AI and semi-auto. Derived from `box`/`proj` when absent |
| `proj` (extended) | Still accepts a speed number; also `{ speed, vy, pierce, range, count, gap }` for arrows: angled shots, piercing, volleys |
| `cast?: number` | Spell cast phase between startup and effect (3.5) |
| `effect?: EffectDef` | What a spell spawns: an action (damage, heal, buff) on a shape (single, area, projectile); see 3.5 |
| `spin?: boolean` | Render hint, replaces the `id === 'storm'` check |
| `item?: true` | Marks the generic "use item" animation move |

Lab move-table edits are stored by namespaced id. Old saves (`base1`) migrate to
`sword.base1` on load.

### 2.2 Party config and local names

Which characters are in the party, and what they're called, comes from one
committed config file with an optional local override:

```ts
// src/data/party.config.ts (committed defaults)
export const PARTY: PartySlot[] = [
  { char: 'sword',   name: 'Aldren' },
  { char: 'brawler', name: 'Pell' },
  { char: 'caster',  name: 'Ysolde' },
  { char: 'bow',     name: 'Wren' },
];
```

```sh
# .env.local (gitignored, read by Vite at dev and build time)
VITE_PARTY_NAMES=Ash,,Bryn,Cole
```

- `VITE_PARTY_NAMES` renames the slots in order; a blank entry keeps the default.
  Slot order: sword, brawler, caster, bow. Local names stay out of commits.
- Inside the game everything goes by fighter `uid` and character id, never by
  name, so duplicate or changed names can't break anything.
- `.env.local` is in `.gitignore` (`*.local`), so the deployed site, built in CI,
  shows the defaults. A local `npm run build` bakes your names into `dist/`,
  which only matters if you upload `dist/` by hand.
- A later `VITE_PARTY` could also pick which characters fill the slots; the
  config shape already allows it.

**Items** are data in `data/items.ts`: `{ id, name, kind: 'hp' | 'tp' | 'revive', amount, count }`.

### 2.3 The Fighter model

One runtime type for party members, enemies and the training dummy:

```ts
interface Fighter extends Body {
  uid: number; def: CharacterDef | EnemyDef; team: 'party' | 'enemy';
  stats: Stats; hp: number; tp: number;
  st: 'free' | 'guard' | 'move' | 'back' | 'hit' | 'down' | 'ko' | 'item';
  mv: Move | null; mf: number; conf: boolean; mid: number;
  hitLog: Map<number, number>;    // defender uid -> frame of last hit (replaces `last`)
  juggle: number;                 // hits taken in the current juggle (drives juggle gravity)
  stop: number;                   // own hitstop frames
  clock: number;                  // frames this fighter has simulated (buffer stamps use it)
  buffer: Action | null;
  intent: Intent;                 // written by its controller each frame
  control: 'manual' | 'semi' | 'auto';
  target: number | null;          // uid
  slots: SlotTable;               // copied from def, overridable by the menu
  buffs: Buff[];
  inv: number; t: number; flash: number; sq: number;
}
```

### 2.4 Controllers and intents

A controller turns *something* into the same `Intent` a keyboard would produce.
Fighters never see where it came from.

```ts
interface Intent {
  h: -1 | 0 | 1;  v: -1 | 0 | 1;  // held direction
  guard: boolean;                  // held
  press: ActionKind[];             // new this frame: 'atk' | 'arte' | 'arc' | 'jump' | 'back'
}
```

- `HumanController` reads `Input` (manual), plus the approach logic for semi-auto.
- `PartyAI` and `EnemyAI` read the battle state and write intents.
- `DummyController` is today's stand / guard / swing modes.

Because AI presses virtual buttons, it obeys the same buffer, cancel windows and
TP costs as you. There is no AI-only path into a move.

### 2.5 Stats and damage

The first draft had only `atk`, `def` and `mag`, mixed in with movement values.
Draft 2 separates **battle stats** (what levels and gear would change later) from
**motion** values (feel, tuned like frame data):

| Stat | Used for |
| --- | --- |
| HP, TP | Pools |
| ATK / DEF | Physical damage dealt and taken: base attacks and physical artes |
| M.ATK / M.DEF | Spell and elemental damage, and heal strength (M.ATK) |
| AGL | Mobility and evasion: walk speed (`motion.walk × agl / 100`), backstep distance, backstep invulnerable frames (±1 per 25 AGL from 100, clamped) and knockdown wake-up time |
| LUCK | Chance rolls: critical hits (`luck / 2000` per hit, 5 % at 100, ×1.5 damage, no extra hitstun) now; item drops, steals and status-effect chances once those exist |

`damage = round(move.dmg × atk / def)` with the stat pair picked by the move's
`elem`, then buffs and crits. 100 is the baseline for every stat: Aldren and the
dummy both sit at 100 ATK / DEF, so every current number lands unchanged in
training. Crits use the seeded RNG and are off in training by default, so lab
numbers stay exact. The lab table keeps showing raw `dmg`.

Evasion stays deterministic: AGL buys a faster, safer backstep rather than a
random chance to dodge, and there's no accuracy stat. Random misses fight
against a frame-data game, where whiffs should come from spacing. Cast time and
item use time are frame data on the move, not stats.

All chance rolls go through one `luckRoll(base, luck)` helper on the seeded RNG,
so drops and steals can use it later without new plumbing.

### 2.6 Code layout

```
src/
  main.ts                 boot: pick mode, build the battle, run the loop
  engine/                 generic, no game rules
    constants.ts          world physics and global tunables only
    geometry.ts  rng.ts  input.ts  audio.ts
  data/                   all content; no logic beyond lookups
    moves.ts              Move type + helpers (phaseOf, reachOf, ...)
    characters/*.ts       one file per party member
    enemies/*.ts          one file per enemy type (+ dummy)
    roster.ts             registry: id -> def, default party
    items.ts  encounters.ts  storage.ts
  battle/                 the simulation; no DOM, no canvas
    battle.ts             Battle: fighters, effects, clock, update order, mode
    fighter.ts            createFighter(def), stat helpers
    actions.ts            buffer, slot lookup, cancel rules (from Game.tryAct/pick)
    motion.ts             per-fighter state step + physics (from updatePlayer/Dummy)
    hits.ts               hit pass, strike(), guard, counter, damage, KO
    effects.ts            projectiles, spell effects, buffs
    targeting.ts          target cycle, auto-retarget, aggro
    combo.ts              party combo counter and results stats
    flow.ts               intro, fight, victory, defeat, results
    items.ts              item use
  control/
    intent.ts  human.ts
    ai/common.ts          range queries, move picking, threat detection
    ai/party.ts  ai/enemy.ts  ai/dummy.ts
  render/                 reads state only
    renderer.ts  camera.ts  fighters.ts (looks per weapon)  effects.ts  hud.ts
  ui/                     DOM around and over the canvas
    lab.ts                today's Panel: readout, lab settings, move table
    menu.ts               pause battle menu (DOM overlay on the arena)
    results.ts            results screen
```

`battle/` imports nothing from `render/`, `ui/` or the DOM. That keeps the
render/sim split CLAUDE.md asks for and allows a headless sim run later (see
[open questions](#5-open-questions)).

### 2.7 One frame

```
for each fighter:  controller writes intent          (AI reads last frame's state)
for each fighter not in hitstop:
    clock++; buffer intent presses; tryAct(buffer)
    step state (move frames, hitstun, cast, ...); physics; landing
hit pass:          every active hitbox vs every opposing hurtbox, all at once
effects:           projectiles, spell zones, heals, buffs
separate():        opposing bodies only; allies pass through each other
flow:              deaths, auto-retarget, win / lose
cosmetics:         particles, numbers, shake, frame meter (controlled fighter)
```

Resolving hits in one pass after everyone has moved makes trades fair:
today the player's hit check runs before the dummy moves, so order decides
who wins a same-frame exchange.

---

## 3. Design decisions

### 3.1 Hitstop goes per fighter

Today hitstop freezes the whole battle, which is right for one-on-one. With
four party members hitting things, a global freeze would fire several times a
second and freeze your character on hits it didn't make.

- Attacker and defender each get `stop` frames; others keep moving.
- A projectile or spell effect freezes only its defender.
- Arcane artes still use a short global freeze + camera zoom (the "moment").
- The input buffer is stamped with the fighter's own `clock`, which doesn't
  advance during its hitstop. So the rule in CLAUDE.md ("the buffer doesn't
  expire during hitstop") still holds, per fighter.
- Screen shake only for hits the controlled character makes or takes, plus arcanes.

### 3.2 Targeting and the line

- Every fighter has a `target`: what its moves aim at, what the marker shows,
  and what semi-auto and AI turn toward.
- Facing is not automatic. A party member you control keeps facing the way you
  last moved or attacked, standing or guarding; backstep goes away from where
  you face. AI (party AI, enemies, the dummy) turns toward its target through
  its intent; semi-auto turns toward the target when it attacks.
- Getting hit turns enemies toward the attacker, not party members.
- The controlled character's target gets a marker (a downward chevron above
  its head) and its HP bar at the top of the HUD.
- Target button: a tap steps to the next living enemy by x (wrapping). Holding
  it (`TARGET_HOLD_MS`) pauses the battle, boxes the target with its name and
  HP, and left / right step through enemies until it's let go.
- When a target dies or is KO'd, everyone targeting it retargets to the nearest
  living opponent on the same frame.
- Enemies target by aggro: whoever dealt them the most damage in the last
  ~3 seconds, else the nearest; a switch needs a margin so they don't flicker.

### 3.3 Jump is guard + up, no air control

- Jump is queued when up is pressed while guard is held. Pressing guard with up
  already held just guards. The Space jump goes away.
- Jump direction is fixed at takeoff from the held horizontal direction:
  up-left, straight up, or up-right (guard + up plus a side), at the character's
  `jumpVx`. Air drift code is
  removed; `AIR_DRIFT` goes.
- Air moves keep their own `self` velocity and `hang` exactly as now, so
  Falling Talon and air chains feel the same.
- Up + arte stays the up arte (no guard held), so there is no conflict.
- `AIR_STEER` (default 0) allows a little drift if committed arcs feel too stiff
  in play; it's a tunable, not a mode.

### 3.4 Four directions for artes and base attacks

- Arte input reads the held direction at the press: up, down, side (left or
  right held), or neutral. Up and down win over side when diagonals are held.
- "Side" is one slot fired by either horizontal direction. In manual mode the
  fighter turns to the held direction, as moves do today, so holding away fires
  it away from the target. In semi-auto and auto it always faces the target.
- Each character has a slot table for ground and air (2.1). An empty air slot
  falls back to the air neutral arte.
- Each character learns more artes than it has slots (5 to 6 for 4 slots), so
  assignment in the menu is a real choice.

**Base attacks are directional too**, and what each direction does depends on
the character's weapon:

- The same four directions (neutral, up, down, side) pick a different base
  attack. For example, the sword's up is a rising anti-air slash, down a low
  sweep, side a lunging thrust; the brawler's side is a dashing punch; the
  archer's up is an angled shot at airborne targets.
- Direction is read on **every** press, not only the first: a chain step's
  `next` can be a single id or a per-direction map, so J, J, ↑J can end a chain
  in a launcher and J, J, ↓J in a sweep. A direction with no entry falls back
  to neutral.
- Air base attacks work the same way (for example a downward air slash).
- Base attacks are part of the character, not assignable in the menu; only
  artes are.
- Side follows the same rule as artes: in manual mode it turns to the held
  direction, in semi-auto and auto it faces the target.
- Party AI and semi-auto pick directional base attacks like any other move,
  using each move's `reach` and launch values.

### 3.5 Spells: cast time, interrupt, effect

A spell is a base arte (tier 1) with `cast` and `effect`:

```
startup (s) → cast (cast.frames, cast circle + bar) → release frame → recovery (r)
```

- Cast circle on the ground under the caster; cast bar above its head.
- Taking a hit (not a guarded one) during cast interrupts: the move ends, TP
  spent is lost, a "Broken" note shows. Guarding is not possible while casting.
- On release, the spell spawns an **effect** in `battle/effects.ts`. An effect
  is an **action** applied over a **shape**, so the two combine freely:

  | Shape | Who it reaches |
  | --- | --- |
  | `single` | One fighter: the caster's target, or the chosen ally for heals and buffs |
  | `area` | Everyone on the affected side inside a radius, centred on the caster, the target, or an ally; can pulse every N frames |
  | `proj` | A projectile like Fang Wave; affects the first fighter it touches |

  | Action | Affects | Effect |
  | --- | --- | --- |
  | `damage` | Opponents | A hit with the move's frame data: stun, knockback, `every` |
  | `heal` | Allies (and KO'd allies only if `revive`) | Restores HP scaled by M.ATK |
  | `buff` | Allies | Timed stat change (for example DEF +25 % for 10 s) |

  So an AoE heal is `{ action: 'heal', shape: 'area', at: 'ally', radius: 200 }`:
  centred on a party target and catching allies near them,
  a single heal is `shape: 'single'`, and a healing zone that pulses three times
  is an area heal with `every`. Area effects draw their circle on the ground
  for their whole duration.
- Single heals and buffs target the ally with the lowest HP ratio by default
  (see 3.6).
- Spells can be cancelled into from base attacks like any base arte, and follow
  the same cancel rules (3.17).
- The frame meter gets a new code for cast frames.
- Enemies use the same system: the Hexmoth enemy casts, and you can interrupt it.

### 3.6 Party, control modes, switching

- Four party members on the field. You control one; the other three are AI.
- Switch the controlled character with a button (next living member) or
  directly from the battle menu. The one you leave goes to its control mode's
  AI immediately; the camera follows the new one.
- Control mode per character, set in the menu:
  - **Manual**: full control, as now.
  - **Semi-auto**: attack and arte presses face the target, and if the target is
    beyond the slotted move's `reach`, the fighter runs toward it and fires the
    move on arrival (giving up after ~1 s or when you move or guard). Movement,
    guard, jump and backstep stay yours. Cancels and chains are unchanged.
  - **Auto**: the party AI drives it even while you "control" it; useful
    for watching or for one-handed play.
- Healing target for a player-cast heal: the ally with the lowest HP ratio.
  (A pick-target step can come after the MVP.)

### 3.7 Party AI

One AI shared by all party members, parameterised by the character's `ai`
hints and the party **strategy**:

| Strategy | Range | Offence | Defence | TP |
| --- | --- | --- | --- | --- |
| Aggressive | Close in to `preferred` | Chains into artes, cancels into arcanes | Guards rarely | Spends freely |
| Defensive | Stays at the edge of its reach | Punishes recovery frames | Guards and backsteps when threatened | Keeps a reserve |
| Support | Stays back | Ranged artes only | Retreats when targeted | Saves TP for heals and buffs |

- Decisions run every ~10 frames with a per-character reaction delay, plus an
  immediate threat check (an enemy move in startup whose reach covers it).
- Heals trigger when an ally is under 50 % HP (support) or 30 % (others).
- AI targets: the leader's target for aggressive, the enemy attacking it for
  defensive, the enemy nearest the weakest ally for support.
- Strategy is per character (M13), with a whole-party setting in the menu.

### 3.8 Enemies

Simple behaviour from weighted choices, re-evaluated every ~20 frames:
**approach**, **attack** (a move whose reach covers the target),
**guard** (chance when a threat is seen), **keep distance** (back off to a range).

| Enemy | Role | Notes |
| --- | --- | --- |
| Dummy | Training | Today's stand / guard / swing modes, unchanged |
| Thornback | Slow brute | High HP, heavy two-hit attack, guards often, launches |
| Skitter | Fast striker | Low HP, quick jab, darts in and backs off |
| Hexmoth | Caster | Keeps distance, casts a projectile and an AoE; interruptible |

Hexmoth comes with the spell milestone. Party members can now be launched,
juggled and knocked down by enemy moves: the hit model is shared.

### 3.9 Resources, KO and revive

- HP and TP per character from stats.
- **TP doesn't recover over time in battle.** Constant passive regen makes TP
  behave like a soft per-combo meter without the rules of one. In battle, TP
  comes back from:
  - landing base attacks (`tpOnHit` per hit, per character: the brawler gets
    more, the caster less),
  - items (Blue Syrup),
  - a small refund when an enemy dies (tunable, 0 to turn it off).

  So base attacks have a job besides starting combos, and artes cost something.
- Training mode keeps today's regen so the lab never runs dry.
- A CC-style rule (a per-combo budget that refills when you stop attacking)
  could be a later battle-rules option. It would change the cancel rules too
  (3.17), so it's out of the MVP.
- HP regen only in training mode.
- HP 0: `ko` state, lying down, not targetable, no AI, TP frozen.
- Revive: the revive item, or a caster's revive spell if we add one after the MVP.
  Revived at 25 % HP with a short invulnerability.
- Lose when all four are KO'd. Win when all enemies are dead.

### 3.10 Items

| Item | Effect |
| --- | --- |
| Green Salve | Restore 30 % HP |
| Blue Syrup | Restore 40 TP |
| Rousing Bell | Revive a KO'd ally at 25 % HP |

- Shared party stock, set per encounter (for example 4 / 3 / 2).
- Used from the menu: choose item, choose who uses it, choose the target ally.
- The user plays a short item move (`s 20, r 16`) that a hit interrupts (item
  not consumed). The effect lands on the release frame.
- A party-wide item cooldown (~3 s) keeps it from being spammed.

### 3.11 Battle flow and results

`intro` (enemies and party walk in, ~1 s, no input) → `fight` → `victory` or
`defeat` (slow-motion beat) → `results`.

Results screen: time, max combo (hits and damage), total damage dealt, damage
taken, KOs, and a grade:

```
score = 100 + maxComboHits − 15 × partyKOs − max(0, seconds − encounter.par) / 2
grade: S ≥ 140, A ≥ 110, B ≥ 80, C otherwise   (all tunable in constants)
```

Then: retry, or back to the mode select.

**Party combo counter:** hits by any party member on any enemy add to one
counter. It continues while at least one enemy is in hitstun or juggled by a
party hit; it ends when none is. Max combo is tracked for results.

### 3.12 Modes and lab tools

- **Training**: one party member vs the dummy, as today. HP regen on.
- **Battle**: party vs an encounter.
- A mode select shows on load (and from the results screen); the URL hash keeps it
  (`#training`, `#battle`) so reloads stay put.
- Lab tools work in both modes: frame meter (for the controlled fighter),
  hitboxes, half speed, pause + frame step, cancel on whiff, free arte chaining
  (3.17), move table (with a character picker), and a gamepad readout (3.18). A **Lab** toggle shows the frame meter and
  panel in battle mode; in training it's on by default.

### 3.13 Stage and camera

Four party members plus three or four enemies don't fit 880 px. Stage width
becomes encounter data (training keeps 880, battles start at about 1440). The
camera follows the controlled fighter, clamped to the stage, and still does the
arcane zoom. The arena size stays 960 × 540 on screen.

### 3.14 Controls

The gamepad is the main way to play, laid out for a PlayStation-style pad
(the same positions on any standard pad: ✕ bottom, ○ right, □ left, △ top).
Every action can be rebound for keyboard and gamepad from the lab panel (M0),
and bindings are saved in the browser.

| Action | Keyboard | Gamepad (default) |
| --- | --- | --- |
| Move | A / D or arrows | Left stick or d-pad |
| Base attack | J | ✕ |
| Arte (neutral, ↑, ↓, ← / →) | K + direction | ○ + direction |
| Battle menu | U or Enter | △ |
| Shortcuts ↑ → ↓ ← | 1 2 3 4 | Right stick |
| Guard / backstep | L, then tap away | □, then tap away |
| Jump | L + W (guard + up) | □ + up |
| Target (tap: next; hold: pause and pick) | Space | R1 |
| Battle menu | Esc or Enter | Options |
| Lab pause / step / reset / hitboxes | P / O / R / H | Touchpad pauses; others unbound |

The separate jump button (Space / L1) was removed in M2.

Touch: the Jump button goes; Target, Switch and Menu buttons come in. Menu
navigation works with arrows / WASD, J or Enter to confirm, K or Esc to go back,
and the d-pad, ✕ and ○ on a gamepad.

### 3.15 Battle menu

Pressing menu pauses the battle and opens a DOM overlay on the arena with four
tabs: **Items**, **Artes** (assign any learned arte to each ground and air slot,
per character), **Control** (manual / semi-auto / auto per character, and who
you control), **Strategy** (party-wide). Arte assignments and control modes are
saved in `localStorage`. The DOM overlay keeps `render/` canvas-only and gets
real text and focus handling for free; a small menu controller drives focus from
`Input` so the gamepad works.

### 3.16 The roster

Default names (original); your local names come from `.env.local` (2.2).

| Id (default name) | Role | Stats lean | Base | Artes (default slot) | Arcane |
| --- | --- | --- | --- | --- | --- |
| `sword` (Aldren) | Sword fighter | Balanced | Today's 3-hit chain; ↑ rising slash (anti-air), ↓ low sweep, side lunging thrust; air: 2 hits, ↓ downward slash | Fang Wave (n), Rising Gale (↑), Piercing Rush (↓), Sever Step (side: advancing slash, new), Falling Talon (air ↓); learns Cross Edge | Crescent Storm |
| `brawler` (Pell) | Fast brawler | Low HP, high AGL, fast startup, short reach, most TP per hit | 4-hit fist chain; ↑ uppercut, ↓ low kick, side dashing punch | Palm Burst (n), Rising Knee (↑ launcher), Sweep Kick (↓ knockdown), Dash Elbow (side, gap closer); learns Hook Flurry | Thousand Sparrows |
| `caster` (Ysolde) | Caster | Low HP and ATK, high M.ATK, M.DEF and TP | 2-hit staff; ↑ overhead swing, ↓ low poke, side push-away strike (makes room to cast) | Ember Bolt (n, short cast projectile), Frost Ring (↓, damage area at target), Mending Light (↑, single heal), Ward Song (side, area DEF buff); learns Healing Circle (area heal centred on a party target) and Spark Lance | Starfall (big damage area) |
| `bow` (Wren) | Archer, long range | Medium HP, high AGL and LUCK, low DEF; prefers distance | Quick Shot, Quick Shot, Snap Kick (two arrows, then a close kick for when rushed); ↑ angled shot at air targets, ↓ low shot, side hop-back shot; air: downward angled shot | Twin Shot (n, two arrows), Arc Volley (↑, arrows rain on an area at the target), Leg Shot (↓, low arrow, knockdown), Piercing Arrow (side, passes through everyone in line), Dive Shot (air ↓); learns Backflip Shot (leaps back while firing) | Skyfall Barrage |

The `sword` character keeps every current move and number, so training mode
feels identical after the refactor.

### 3.17 Cancel rules

Today's code makes arcane artes usable only as a cancel from an arte. That's
dropped: arcane artes can be used freely from neutral, like any arte, as long as
there's TP.

Default cancel rules, during the active frames or early recovery, after a hit
(or always with "cancel on whiff"):

| From | Into | Allowed |
| --- | --- | --- |
| Base attack | Next base attack in its chain | Yes |
| Base attack | Base arte or arcane arte | Yes |
| Base arte | Arcane arte | Yes |
| Base arte | Another base arte | **No** (default) |
| Arcane arte | Anything | No |

That is the existing "go up a tier" rule; only the arcane gate goes away.

The lab gets a **free arte chaining** toggle (replacing "arcane only from an
arte"): any arte can cancel into a *different* arte, the way the CC-based games
allow. It's off by default, and worth trying once there are four move lists, to
see whether the limit makes combos more interesting or just shorter.

### 3.18 Gamepad

Gamepad support exists in `engine/input.ts` but needs work. Things that can
stop it working today:

- It only reads `navigator.getGamepads()[0]`. Many setups put the controller
  at index 1 or later (after a virtual or previously connected device), or
  leave slot 0 null.
- Browsers hide gamepads until a button is pressed with the page focused, and
  there's no on-screen sign of whether a pad is seen.
- Buttons are read with `pressed` only. Some pads and browsers report
  triggers or non-standard mappings through `value` or `mapping: ''`.
- The stick threshold is a fixed 0.5 with no deadzone.

Fix (milestone M0):

- Scan every connected pad each frame; use the last one that pressed something.
- `gamepadconnected` / `gamepaddisconnected` listeners and a small on-screen
  "Gamepad: name" indicator, plus a "press any button" hint.
- Read buttons by `pressed || value > 0.5`; radial deadzone on the stick.
- If the mapping isn't `standard`, warn in the lab panel and fall back to the
  common layout.
- A lab readout of raw buttons and axes so a mapping problem can be seen.
- New actions (target, switch, menu, jump as guard + up) and menu navigation
  get gamepad bindings as they land, per 3.14.

---

## 4. Milestones

Every milestone ends with: the game runnable (`npm run dev`), `npm run
typecheck` and `npm run build` clean, the README and in-page controls updated if
controls changed, and one commit (feel changes described in frame-data terms,
as CLAUDE.md asks). Each has a short manual check list to play through before
committing.

The suggested first milestone (refactor + jump + side arte) is split into M1
and M2 so the pure refactor can be checked for "nothing changed" on its own.

### M0. Gamepad fix and rebinding

- Everything in 3.18 except the new actions: pad scanning, connect indicator,
  `value`-based buttons, deadzone, raw readout in the lab panel.
- Input reads logical actions (attack, arte, guard, ...) instead of letters.
- PlayStation-style default pad layout (3.14).
- Rebinding for keyboard and gamepad in the lab panel: click an action, press
  the key or button; saved in the browser; reset to defaults. The Controls card
  is generated from the live bindings.
- First, so every later milestone can be checked on a pad.

**Check:** rebinding a key works and survives a reload; today's full combo,
guard and backstep still work on the keyboard. When a pad is connected: the
indicator shows its name and the combo works from the pad alone.

### M1. One Fighter model, driven by data (no feel change)

- `Fighter` type; `battle.fighters[]`; `team`; the player and the dummy are both fighters.
- `CharacterDef` / `EnemyDef` with the 2.5 stat set; `sword.ts` holds today's
  moves and stats; the dummy's file holds the swing as a move (27 / 5 / 29, 90 dmg).
- Party config and `VITE_PARTY_NAMES` (2.2): the controlled character shows its
  configured name.
- Controllers + `Intent`; `HumanController` and `DummyController`. Fighters no
  longer read `Input`.
- Per-fighter buffer, slot lookup replaces `pick()`, generic `strike(attacker, defender)`,
  per-target hit log, per-defender juggle count, N-body separation, projectiles with owners.
- Seeded RNG in the sim. Split `Options` into lab options and dummy mode.
- Move ids namespaced; saved table edits migrate.
- `Game` becomes `Battle`; files move toward the 2.6 layout (only what this
  milestone touches).

**Check:** J J J → ↑K → U still lands the same combo with the same damage; all
three dummy modes work (guard crush, counter hit on the wind-up); frame meter,
hitboxes, half speed, step, and saved edits all still work. The dummy swing now
shows in the move table.

### M2. Jump rework, four-direction artes and base attacks, cancel rules

- Guard + up jumps (keyboard and pad); Space jump removed; fixed forward /
  neutral / back arc from takeoff; air drift removed.
- Arte directions neutral / up / down / side; ground and air slot tables in data.
- Directional base attacks with per-direction chain branches (3.4); the sword
  gets rising, low and lunging base attacks plus an air down slash.
- The sword character gets Sever Step on side.
- Arcane artes usable from neutral; the "arcane only from an arte" option
  becomes the "free arte chaining" lab toggle (3.17). Tier names become
  Base attack / Base arte / Arcane arte in the table.
- Controls table, README, touch buttons and aria-label updated.

**Check:** J, J, ↑J ends in the rising slash and J, J, ↓J in the sweep;
jumping can't be steered after takeoff; air chains and Falling Talon
still work; side arte fires from both directions and turns to the held one; U
from neutral fires Crescent Storm; ↑K can't cancel into ↓K unless free chaining
is on.

### M3. Enemies, several at once, targeting

- Thornback and Skitter with HP, death, and the approach / attack / guard /
  keep-distance AI; enemy aggro.
- Per-fighter hitstop (3.1); one hit pass per frame (2.7).
- Target per fighter, target marker, Space / A cycles, auto-retarget on death.
- Mode select: Training (today) or Battle (Aldren vs one encounter). Encounter
  data, wider stage, following camera.
- Party combo counter rules (3.11). Party members can be launched and knocked down.

**Check:** Aldren alone can fight three enemies; a Piercing Rush through two
enemies hits both; killing the target moves the marker; combo counter is right
across targets; training mode unchanged.

**Shipped:** as above. The mode select is two links (`#training`, `#battle`)
that reload the page. Cycle target is Space / R1 (not A). Enemies rest after
each attack (`Behaviour.rest`). Party HP only clamps at 0 until KO and defeat
land (M4, M15). Small known difference in training: a projectile hit no longer
freezes its shooter.

**Added after play-testing:** enemies couldn't get a hit in during your
combos. Now hitstun decays from the 5th hit of a combo on one enemy (×0.08 per
hit, down to 35 %); enemy moves can carry ironstance (Thornback's smash 150,
follow-up 60, Root Heave 160); enemies watch while stunned and, the moment
they're free, guard or hit back (`Behaviour.retaliate`). No break-out: it
would cut combo potential.

### M4. Battle flow and results

- Intro, victory, defeat, results screen (time, max combo, damage dealt and
  taken, KOs, grade), retry and back to mode select.
- KO state for party members (a solo Aldren KO is a loss for now).
- HP and TP regen off in battle; TP from base attack hits and enemy deaths (3.9).
- Battle HUD v1: controlled character HP/TP, target name and HP, combo.

**Check:** a full fight from intro to results both ways (win and lose).

**Shipped, trimmed to lab scope:** the engine side is in, the game
presentation isn't. A battle has phases: a short walk-in (50 frames, no input,
no banner), the fight, then a 70-frame half-speed beat when a side has nobody
standing (moves in progress finish, nothing new starts), then a small panel
over the arena: won or lost, time, max combo, and Retry. Party members at 0 HP
are KO'd and stay down; a solo KO is a loss. In training party HP stops at 1.
HUD: HP and TP numbers and a KO tag. HP/TP regen rules and TP gain were
already in from M3.

Left out until there's game design around them: the mode select screen (the
Training / Battle links stay), the grade and score, par times, and the fuller
results (damage dealt and taken, KO counts).

### Done early: semi-auto and target picking

Asked for before M5. Semi-auto from 3.6 for the controlled character, set per
character in the lab panel (Control: Manual / Semi-auto, saved in the
browser); auto waits for party AI. Attack, arte and arcane presses face the
target (side slots too); from neutral on the ground, a press out of the move's
`reachOf` runs toward the target and fires once it's `SEMI_REACH_MARGIN`
(24 px) inside that reach, giving up after `SEMI_APPROACH_FRAMES` (180) or when
you press a direction, guard or jump. (The first cut gave up after 60 frames
and fired at the edge of reach, so it often stopped short.)
Chains and cancels are unchanged. Target picking: tap to cycle, hold to pause
and pick with left / right (3.2). M6 keeps the archer and auto mode.

### M5. A second party member, party AI, switching

- Pell's character file (proves "new character = data").
- Party AI with the aggressive behaviour only; ally passes through allies.
- Switch the controlled character (Tab / LB), camera follows.
- HUD: a panel per party member (name, HP, TP, control-mode letter, controlled
  highlight, KO greyed).
- Lab: move table gets a character picker; frame meter follows the controlled fighter.

**Check:** Aldren and Pell beat an encounter with you switching mid-combo; the
AI ally chains and cancels through the same rules as you.

**Shipped:** Pell (`brawler`) is one data file plus a `fist` look in the
renderer: 4-hit jab chain, uppercut, low kick, dashing punch, Palm Burst,
Rising Knee, Sweep Kick, Dash Elbow, Drop Knee (air), Thousand Sparrows. Party
AI (`control/ai/party.ts`, tunables in `PARTY_AI`): follows the leader's
target, closes to its base reach, chains 2–4 base hits, cancels into an arte
(85 %) and the arcane (50 %) when it has the TP, rests 20–45 frames, guards
15 % of attacks it sees. Switch is Tab / L1; the one you leave gets party AI
at once, and when your character is KO'd control moves on by itself (no
longer, since 2026-12-13: a KO'd character stays yours until you switch from
the menu). In
training, switch changes who you train with (saved). HUD: a panel per party
member along the bottom (name, Manual / Semi / AI, HP, TP, outline on the one
you control, greyed when KO'd); the old top-left bars are gone. The move table
has a character picker and follows switches. Pell is teal so he doesn't read
as the clay dummy.

### Done early: battle menu, arte slots and shortcuts

Asked for before more characters. Corrects two assumptions above: the arcane
arte has no button of its own, and △ opens the menu (there's no switch button).

- Everything is set per character, and the slots and shortcuts apply while
  you control that character.
- Arcanes are artes: they go in an arte direction or on a shortcut. The
  default direction layout keeps each character's four base artes; each
  character's shortcut ↑ starts on their own arcane.
- Shortcuts: right stick ↑ → ↓ ← (keys 1–4), each any party member's arte.
  Your own character does it like an arte press (semi-auto runs in first);
  an ally gets an order: it closes in if needed and fires as soon as its
  state or the cancel rules allow, giving up after 180 frames.
- Party AI ignores the slots: it may use any of the character's artes
  (picking ones that reach) except those switched off for auto in the menu.
- Artes are one set of four directions per character, the same on the ground
  and in the air (base attacks keep separate air slots). Each arte says where
  it's done: on the ground (default; pressed in the air it doesn't come out),
  in the air (`air: 'jump'`: Falling Talon, Drop Knee; used from the ground,
  you hop straight up and it starts 7 frames in, `AIR_ARTE_HOP`), or either
  (`air: 'also'`: Fang Wave, Palm Burst, the arcanes). No arte is air only.
- Battle menu (△ / U / Enter), pauses the battle, plain DOM list pages:
  Switch character (the chosen member trades formation places with you, so
  the one you control stays first in the HUD and on a retry; in training it
  picks who you train with), Artes (per member: the four arte directions, the four shortcuts, and
  which artes auto may use). Attack picks, arte goes back, menu closes; going
  back returns to the item you came from.
- Saved in `localStorage` (`lml-loadout`), merged over defaults and checked
  against the roster.
- Tab / L1 switching is gone; Items, Control and Strategy tabs (3.15) can join
  the menu later.

### Done early: control modes, arte callouts, Root Heave

- Control mode per formation slot (the first slot, yours, Semi-auto, the
  rest Auto by default), changed at the top of the Artes page of whoever is
  in it, and shown in the HUD. Switching (from the menu, or when the one you
  control is KO'd) swaps formation places, so the new one takes slot 1's
  mode. On
  Manual or Semi-auto the page sets arte directions and shortcuts; on Auto
  it lists every arte in a grid to switch on or off for the AI. Auto plays
  even the one you control; Manual or Semi-auto on someone you aren't
  controlling leaves them idle (a second controller would drive them). The
  HUD shows each member's mode (no KO label). The lab panel's control select
  is gone.
- Arte names pop in top centre as anyone uses one, replacing the last;
  enemy artes in red. The target is just the arrow over it; enemy HP bars
  are a lab setting, off by default. The other text notes (Counter hit,
  Guard, Guard crush, Stance broken, Evaded, Not enough TP, gamepad
  connected) are gone.
- Thornback's Root Heave is an arte: from neutral, or cancelled into after a
  Thorn Smash connects (enemy `arteChance`, 35 % when it doesn't chain).

### Done early: one configurable training mode

Asked for before M6. Replaces the Training / Battle modes (3.10's two links):
there's one training mode, and its setup can be tuned all the way to a battle.

- The Training card (saved as `lml-setup`): party members in formation order,
  how many of each enemy, stage (room: one screen; wide: the encounter's
  scrolling stage), enemy behaviour (their own AI, stand still, always guard,
  attack only), the dummy's mode, and rules: party HP and TP regen, party KO,
  enemies take damage, KO'd enemies come back, and win or lose (walk-in,
  victory or defeat, results).
- Presets: Training room (the first party member against the dummy, relaxed
  rules) and Battle (the whole party against Mossy Glade's enemies, every rule
  real). Old `#battle` links load the Battle preset.
- Who's in the party moves from the menu's Switch page to the card; a menu
  switch saves the new formation. The target arrow now shows in every setup.
- TP from hits and kills now always applies (the room had it off; regen
  covers it there).
- The battle menu has Training and Lab settings pages with everything from
  the two cards, so a controller is enough to set up and test: left / right
  change a setting (shown as ‹ value ›), attack steps it too. The cards and
  the menu share the same settings and stay in step.
- Saved presets (`lml-presets`): the current setup plus the party slots'
  control modes, under a name. The card saves (named), loads, saves over and
  deletes; the menu lists them (picking one opens Load, Save over and
  Delete, which asks first) and saves new ones as "Preset n".

### M6. Archer and control modes

- The archer's file, with the extended projectiles (angle, pierce, volleys).
- Semi-auto for ranged characters (fire from where they stand). Manual /
  semi-auto / auto and the semi-auto approach are done (see above).

**Check:** Piercing Arrow hits two enemies in a row; Arc Volley lands on the
target's area; semi-auto brawler runs in and punches a far target, stops
approaching when you walk, and semi-auto archer fires from where it stands; auto mode keeps fighting while "controlled".

**Shipped:** Wren (`bow`) is one data file plus a `bow` look and arrow
drawing: Quick Shot ×2 then Snap Kick, Rising Shot (↑, angled up), Low Shot
(↓), Hop-back Shot (side), air shots and Plunging Shot; Twin Shot, Arc Volley,
Leg Shot, Piercing Arrow, Dive Shot (air), Backflip Shot (learned), Skyfall
Barrage. Projectiles gained `ProjDef` (angle, height, range, pierce, volley
count and gap, rain on the target's area). A base shot can chain or cancel
before it lands. Party AI keeps an archer's distance (`keep`, backing off
between combos while there's room) and only chains into a step that reaches
(no Snap Kick from range). Semi-auto needed no change: a shot's reach is its
flight distance, so it fires from where it stands.
Checked in a sim: Piercing Arrow hits two Skitters in a row, Quick Shot only
the first; Arc Volley lands across the target; semi-auto Wren fires without
moving; semi-auto Pell runs in and punches a far target and stops when you
walk; auto Wren backs off a Thornback while shooting it down.

### M7. Casting and Ysolde

- Cast phase, cast circle and bar, interrupt on hit, effects as
  action × shape (damage / heal / buff over single / area / proj), buff timers
  and their HUD icons, meter cast code.
- Ysolde's file. The Hexmoth enemy using the same spell code.
- Party AI learns to heal and to avoid casting while threatened.

**Check:** full four-member party; interrupting a Hexmoth cast works; Ysolde's
single heal lands on the weakest ally; Healing Circle heals the chosen ally and
everyone near them; Frost Ring hits a group.

**Shipped:** Ysolde (`caster`) and the Hexmoth enemy are data files on the
same spell code. Moves gained `cast` (frames of a cast phase after startup, editable in the move table: cast circle
under the caster, bar over its head, meter code `k`, broken by any unguarded
hit with a burst and no release) and `effect` (`battle/effects.ts`): damage,
heal or buff over `single` or `area`, at the caster, its target or the
weakest ally, with pulses; spell bolts are `proj` with an orb look. Spells
use M.ATK against M.DEF; buffs are timed stat changes (`statOf`) with a tag
on the party panel. Ysolde: staff chain, overhead, low poke, push strike;
Ember Bolt, Frost Ring, Mending Light, Ward Song (DEF +25 % for 10 s),
Healing Circle and Spark Lance (learned), Starfall. Casts were first 18–48 frames, which felt
far too quick; they're now about 2.5× that: Ember Bolt 45, Spark Lance 55,
Mending Light 60, Frost Ring 75, Ward Song 90, Healing Circle 120, Starfall
110, Hex Bolt 60, Gloom Pool 100. Hexmoth: Wing Swipe,
Hex Bolt, Gloom Pool; it joins the Mossy Glade encounter. Party AI: casts
from neutral when no enemy is within 150 px and no attack is coming, heals
an ally below 55 % first (an area heal when several are hurt), otherwise
half its lulls go to a damage spell that reaches or a buff nobody has; it
doesn't cancel into spells in melee. "Broken" is a burst, not a text note.
Checked in a sim: hitting a casting Hexmoth breaks it (no bolt); Mending
Light heals only the weakest ally; Healing Circle heals the weakest and the
ally next to them, not one far off; Frost Ring hits three bunched Skitters
and not a far one; Ward Song buffs allies in range, who take less damage;
auto Ysolde heals a hurt ally and keeps to her staff with a Skitter close.

### Feel, then balance (lab)

Asked for after M7: everything moved fast and bounced around next to 2D
Tales' held-pose choppiness, and spells cast too quickly. Rather than guess
at fixes, the lab gets feel settings, tried while playing and expected to
take a lot of back and forth:

- Pose stepping: each fighter's pose changes only every N frames (snapping
  on each phase's first frame), like sprite animation; the game stays at 60.
- Multipliers over the data: game speed, knockback, launch height, gravity,
  walk speed, cast time. Saved (`lml-feel`), in the Lab settings card
  (sliders) and the menu's Lab settings page (left / right).

Once a mix feels right, its values go into the data files and the
multipliers go back to 1. Then a balance pass: damage per second, damage per
TP and range compared across the characters, as a lab readout.

### Done early: the dummy is an enemy; one party height

- No more dummy special cases: it's an enemy type like the others, set
  apart only by its data (heavy, can't walk, one slow swing, its own AI
  swings back when you're close, `decay` that never kicks in). It loses HP
  under the same "enemies take damage" rule; the separate Dummy setting is
  gone, and "Enemy behaviour" applies to every enemy. The Training room
  preset has enemies standing still and not losing HP.
- Party members are all 90 px tall (widths still differ).

### Done early: per-enemy settings, repeat a move

- Up to eight enemies, each set on its own (type and behaviour) in the
  Training card and the menu (an Enemy n page). "All of them" sets one
  behaviour on every enemy.
- New behaviour, Repeat a move: one ground attack or arte slot, every 20 to
  240 frames spent free, walking into reach first or using it from where
  it stands. For feeling each kind of hit over and over and fighting back.
- Every enemy type has neutral, up, down and side attacks: up launches,
  down knocks down, side knocks back. New: Dummy Uppercut / Sweep / Shove,
  Skitter Flip Kick / Shin Rake (Dart now knocks back further, kx 3 → 6),
  Thornback Stomp / Shoulder Charge (up is Root Heave), Hexmoth Updraft /
  Dust Sweep / Wing Buffet.

### Done early: combo rules

- Lab settings (card and menu, saved with the feel settings): wall push,
  combo memory, wake-up invulnerability and a post-combo pause, each off
  at 0. They stop the wall loops (a chain or Rising Slash looping on a
  cornered enemy with 1 to 5 free frames between loops). Defaults: wall
  push ×1, memory 20, wake-up 20, pause 15 frames.

### Done early: guard damage, backstep hop, running

- Guard lets a share of the damage through (lab setting, 25%), never the
  last HP; it shows as a number in the guard colour. No TP for the attacker.
- The backstep is a short hop back (65 px, 14 frames in the air, 11
  invulnerable) instead of a slide.
- Double-tap a direction and hold it to run (run speed ×2 walk, a lab
  setting); semi-auto runs in to reach its move, and party AI runs to
  targets more than 160 px away.

### Done early: quick settings, Battle by default

- Next to the sound button: Training / Battle presets, party toggles, and
  a − / + count per enemy type (a new one copies the last of its type's
  behaviour). They stay in step with the Training card and the menu.
- With no saved setup, the lab starts on the Battle preset.

### Done early: Wren toned down; projectile range in the move table

- Wren was too strong when played: Skyfall spam, shot rate and range.
  Skyfall TP 20 → 30, recovery 26 → 36; TP per hit 2 → 1; Quick Shot I / II
  startup 5 → 7, recovery 12 / 13 → 17 / 18, hitstun 18 → 15; arrow range
  (frames) 30-34 → 22 for base shots, 24 for Twin Shot, Leg Shot and
  Backflip Shot (base shot reach 448 → 308 px). Piercing Arrow keeps its
  range. Scripted Skyfall spam: 15 → 8 a minute.
- The move table has a Range column (projectile flight frames).

### Done early: Iterate

- A preset (quick bar, Training card, menu) that rolls a random battle,
  fought to victory or defeat; then a feedback form over the arena (in
  place of the results panel; battle buttons wait while it's open):
  difficulty 1-10, pace, hit impact, enemies, control, felt good / felt
  bad / notes. Retry replays the same battle. Save and next logs an entry
  (setup with control modes, outcome, time, max combo, HP left, what it
  was played on and with: presses per keyboard / gamepad / touch, the
  gamepad's name, phone / tablet / desktop, browser, sizes; feel and combo rules, lab toggles, move table edits, build commit)
  and rolls again; Skip rolls without logging. A strip under the arena
  shows the battle and the log, downloaded or copied as JSON to hand back.
- Too easy in play (the first log: difficulty 1, "barely had to do
  anything"). Enemy HP, damage and pace settings in the lab, defaulting to
  ×2 / ×1.3 / ×1.3; Iterate's enemy count follows the party (party size
  plus 0-2). Simulated all-auto random battles: 20 of 24 won in 23 s
  with a third of party HP lost before, 14 of 24 in 35 s with 59% lost
  after.
- The mage's party AI turned around every frame or so while waiting to cast:
  backing off from an enemy inside its keep distance and walking back in
  met at the line. Ranged party AI now backs off until it's half the new
  hold band (keepHold 80) clear, then stands facing the target within the
  band. Simulated: mage quick turns 429 → 3, archer 70 → 2; casts about the
  same. Cast bars are a lab toggle, off by default.

### From Iterate feedback (2026-12-12)

Eight logged battles. Six were on the tougher enemy defaults, rated 1, 9,
3, 6, 10 and 9. The level is closer, but the spread comes from the setup
rather than from playing well or badly:
- 5 enemies against 3 was "too many enemies... setups like this probably
  aren't realistic". Getting caught between enemies with no way out
  "makes a HUGE difference", and "you need to be able to sprint PAST
  enemies".
- Thornbacks' ironstance decides more than the rest of the group.
- A Hexmoth could be juggled by the brawler indefinitely.
- Wren ran out of TP very fast, and her up attack should arc.
- In a loss with the mage under control, the party "needed more healing".
  Party AI heals only when it runs the healer.
- Hit impact was "too light" twice in the bigger fights.
- Entries 2-8 ran with run speed ×1 instead of the default ×2. The log has
  it, but nothing points it out.

### M8. Iterate log: complete and comparable (done)

- Stopping keeps what's filled in. Today Stop iterating logs nothing: the
  draft is kept and comes back the next time Iterate starts. The form gets
  **Save and stop**, which logs and says so ("Saved battle 9. Stopped
  iterating."). Stop on the strip mid-battle says the draft is kept, not
  logged.
- Each entry records what differs from the defaults: feel, combo and enemy
  settings, lab toggles (hitboxes, half speed, HP and cast bars, cancel on
  whiff, free chaining), move table edits, control modes and rebound
  buttons. The form shows it in a line ("Changed from defaults: run ×1"),
  so a skewed battle is visible before saving.
- Entries record the random battle's options and its budget (M9), so
  results can be compared like for like.

**Check:** start iterating with run ×1. The form and the entry list it.
Save and stop logs that battle, and Stop on the strip logs nothing and
says so.

Done: the form has Save and stop and Stop without saving; the entry's
`changed` lists feel, combo and enemy settings, lab toggles, your control
mode, move edits and rebound keys or pad buttons; `random` has the options,
budget, cost and whether it started surrounded.

### M9. Random battle and encounter budget (done)

- Each enemy type gets a weight: Thornback, with ironstance, costs more
  than Skitter or Hexmoth. Each party size gets a budget. The generator
  fills the budget with some spread and caps the heavy types, so a lopsided
  group like 5 against 3 doesn't come up unless asked for. Weights and
  budgets live in data, set from simulated all-auto rolls so each budget
  lands in a win-rate band.
- Quick-bar presets:
  - **Battle:** the fixed encounter.
  - **Random battle:** Iterate without the form.
  - **Iterate:** Random battle plus the form.
- Random battle options (the Training card and menu; shared with Iterate):
  - lock the party, or only your character;
  - lock the enemy group;
  - party size range;
  - difficulty: low, normal or high budget;
  - allow starting surrounded.
- Reroll and Retry are both on the results panel.

**Check:** over 200 simulated rolls per budget, all-auto win rates stay
within their bands. A locked party survives rerolls. Iterate entries carry
the options.

Done: enemy costs Skitter 1, Hexmoth 1, Thornback 1.75 (heavy: at most half
the party size of them). Budget per party member: low 1.2, normal 1.55,
high 1.95, ±15%. All-auto win rates over 80 simulated rolls each on default
settings: 95%, 76%, 39%. Surrounded starts put about a third of the group on
the other side, the party mid-stage, 380 px from each group; a battle can
start surrounded half the time with the option on. Results offer New random
battle (left / right picks, attack uses).

### M10. Moving through a crowd (feel) (done)

- Running passes through enemies, as in free-run Tales battles. Bodies
  don't block while running, and hits still land. It's a lab toggle, on by
  default, until it's settled. Walking still pushes.
- Getting caught between enemies stays as it is: it's part of the
  difficulty (decided 2026-12-13). Running through is the way out.
- Starting positions don't put you between enemies unless "start
  surrounded" is on (done in M9).

**Check:** caught between two Thornbacks, running gets you out in under a
second.

Done: `Battle.separate` skips a party member running on the ground
(`opt.runThrough`, "Run through enemies" in Lab settings, on by default)
and keeps skipping (`Fighter.passing`) until it's clear of every enemy, so
stopping on top of one doesn't snap it back. Between two Thornbacks 60 px
away, running clears the far one in 15 frames whether they stand or attack
(off: still pinned after 5 s, pushing it to the wall).

### M11. Balance from the feedback (after M10's feel) (done)

- **Juggles:** a limit on air combos. Each extra air hit adds gravity or
  shortens the hitstun, and the target falls out after a set amount. Air
  weight is set per enemy, so the brawler can't loop a Hexmoth for good.
- **Thornback ironstance:** how much it absorbs and how often it has it,
  compared against the other types.
- **Wren:**
  - TP costs and TP gain on hit, so she lasts a fight.
  - Her up base attack becomes an arc shot: a lob that lands on the
    target's area, not a straight diagonal.
- **Hit impact:** with enemy HP ×2 each hit counts for less. Weigh hitstop,
  knockback and damage per hit against HP, and move some of the difficulty
  from HP into damage and pace.
- **Healing when the healer is yours:** for now, ordering a heal is a
  shortcut; check party AI handles an ordered heal well. Items come in M15.
- **Bake it in:** once settled, bake the enemy and feel multipliers into the
  data and set them back to 1 (CLAUDE.md).

**Check:** an Iterate batch of at least 10 battles at normal budget
averages difficulty 4 to 6, with a narrower spread than this batch. No
infinite juggle is found in Repeat tests against each enemy type.

Done (the Iterate batch check waits for your next batch):
- Juggle time limit (`feel.airTime`, 150 frames; a combo rule in the lab):
  past it, each hit lifts less, fading over 45 frames. A scripted brawler
  looping Rising Knee kept a Hexmoth up 540 frames and counting; now 217.
  Ordinary juggles (up to 167 frames in the tests) are unchanged.
- Thornback: it beat every party member one-on-one even with ironstance off
  (lost 0 of 24), while a Skitter or Hexmoth cost them 1-44% HP. Now HP
  1400 → 900, damage ×0.65 (Thorn Smash 110 → 72, Smash II 90 → 59, Root
  Heave 90 → 59, Stomp 85 → 55, Charge 80 → 52), iron pools halved (150 → 75,
  60 → 30, 160 → 80, 120 → 60, 120 → 60), guard chance 0.45 → 0.25,
  retaliate 0.6 → 0.35. One-on-one it costs the swordsman, brawler and
  archer 77/73/48% HP, like two Skitters or Hexmoths (57-81%); cost 2.
- Wren: out of TP in 10-24 s against 36-46 for the swordsman. TP per base hit
  1 → 2; Arc Volley, Piercing Arrow and Backflip Shot 12 → 10 TP. Rising Shot
  became Arc Shot: a lob (`ProjDef.arc` 0.5, up at 8, startup 7 → 8) that
  lands on the target from 60 to 550 px in about 32 frames.
- Hit impact: enemy HP ×2 → ×1.5 and damage ×1.3 → ×1.4. Random battle
  budgets per member to 1.5 / 2 / 2.8; all-auto wins 95% / 79% / 38%, about
  20 s a fight, with Thornback groups no harder than others.
- Healing: casting Mending Light yourself heals the lowest ally anywhere on
  the stage; an auto mage heals you unasked and casts an ordered heal within
  37 frames. No change needed.
- Not yet: baking the multipliers into the data, after more play.

### M12. Local co-op (done)

- Input per device: each gamepad and touch are separate sources, and a
  player joins by pressing a button on theirs. The keyboard always belongs
  to player 1, together with the first gamepad: they never make a second
  player. Player N plays party slot N, in manual or semi-auto. Other slots
  stay on the AI.
- Each player has their own target picking and switching. A player
  switching can't take a character someone else is playing.
- The menu pauses for everyone and belongs to whoever opened it.
- The HUD marks P1 and P2. When a device disconnects, party AI drives its
  character until it reconnects, but the slot's control mode (manual or
  semi-auto) is left as it was: nothing switches it to Auto.
- The Iterate log records presses per player and device.

**Check:** two DualSense pads move and attack as two characters
independently, with no shared presses. Unplugging one hands its character
to the AI mid-fight, with its control mode unchanged, and plugging it back
in takes it back. With one pad, the keyboard and the pad both play
player 1.

Done (the check on real DualSense pads waits for you; tested with simulated
pads in the browser):
- Two pads: the first pressed is player 1 with the keyboard; the second
  joins as player 2 and its slot goes from Auto to Semi-auto. Holding right
  on pad 2 set only slot 2's intent; attacks from pad 1, pad 2 and the
  keyboard each went to their own character.
- Unplugging pad 2: party AI took slot 2, its mode stayed Semi-auto, and the
  HUD read "P2 away · AI". A pad pressing next took player 2's place back.
- The menu opened by player 2 ignored the keyboard. Its Switch page showed
  player 1's character disabled, and switching moved player 2's new
  character into slot 2.
- Slots on Manual or Semi-auto with no player now get party AI instead of
  standing idle.
- Touch buttons are player 1's, like the keyboard.

### M13. Party AI strategies (done)

- Aggressive / defensive / support from 3.7, set per character (saved
  with the loadout) on that character's Artes page in the battle menu,
  next to control mode. Each character can be set differently.
- A way to set everyone's strategy at once, for example a "Whole party" item
  on the menu. Whether that becomes a battle shortcut is still open.
- Enemy AI polish: reaction delays, guard chance by type.

**Check:** the three strategies look clearly different while you watch a full
auto fight, and two characters set to different strategies in the same fight
each behave by their own.

Done (numbers in docs/BALANCE.md):
- `loadout.strategy` per character (default aggressive, which plays exactly
  as party AI did before), tuned by `STRATEGIES` in constants.ts. The menu
  has a Strategy page (Whole party, then each member) and a Strategy item on
  each Artes page; changes apply mid-fight.
- Defensive: waits at the edge of its reach, goes in on an enemy's recovery,
  doesn't walk into an attack, guards 60% and backsteps out of a quarter of
  those, keeps 35% TP back, targets whoever is after it.
- Support: runs back out between combos, rests longer, heals from 75% HP
  without waiting out its rest, keeps half its TP for heals, targets the
  enemy nearest the weakest ally.
- 12 all-auto fights each (four seeds, three groups): with the whole party
  on one strategy, members guarded 0-3% of the time on aggressive against
  11-15% on defensive, with 0 backsteps against 45. In a mixed party,
  aggressive Aldren stood 90 px from the nearest enemy and guarded 1%,
  defensive Pell 123 px and 15% with 11 backsteps, and support Ysolde
  398 px back with 20 heals.
- Enemy AI: reaction delays and guard chance per type were already in the
  data (M7). Each reaction now varies by ±25%, rolled per attack seen.

### M14. Battle menu

- Pause overlay with Artes, Control and Strategy tabs (Items arrives in M15),
  keyboard and gamepad navigation, saved settings. The lab-panel stand-ins from
  M6 and M13 go.

**Check:** reassign Pell's up arte mid-battle and use it on resume; switch
Ysolde to auto and the party to defensive from the menu, with a gamepad only.

Started (the menu pages, saving and pad navigation were already in from M6
and M13):
- The first page is a row of icons about two-thirds up the arena, with no
  panel behind it, in the
  usual order for this kind of battle menu: Artes, Equipment, Strategy,
  Items, Switch. The selected icon grows, with its name above it.
  Equipment and Items show dimmed with "Not yet" until they exist.
- Training and Lab settings sit apart at the right under a "Lab" caption,
  since they're lab tools, not part of a game's menu.
- No Close entry: arte (or Esc) closes, with a hint in the bottom-right
  corner. Left and right wrap round the bar; up and down do nothing.

### M15. Items, KO and revive

- Three items, shared stock per encounter, item cooldown, item use move with
  interrupt; Items tab in the menu.
- Full KO / revive rules; lose only when all four are down; results count KOs.

**Check:** revive a KO'd ally with a Rousing Bell; an item use interrupted by
a hit keeps the item.

### M16. MVP pass

- Balance pass on one or two encounters (HP, damage, TP, AI timings), all in data.
- Touch controls for the new buttons; HUD layout check at small widths.
- README, CLAUDE.md (new layout, per-fighter hitstop rule, "a character is
  one data file"), in-page text. Push to `main` deploys.

**MVP done when:** from a fresh load you can pick Battle, fight a mixed group
with four characters, switch and re-assign mid-fight, use items, and reach a
graded results screen, while training mode still has every lab tool.

### Later (after the MVP, wanted eventually)

Not scheduled yet; noted so the earlier milestones leave room for them.

- **Items, in full:** M15 brings three items with a shared stock. Later
  comes a proper item list: healing, TP, revive, cures for each ailment,
  stat boosts, items thrown at enemies. Party AI uses them too, and
  strategy covers when it does.
- **Equipment:** a weapon, armour and accessories per character, changing
  the battle stats. Move speed can be one of them (boots, buffs and
  slows), on top of the walk and run defaults. Draft 2 keeps battle stats apart from base stats for
  this. Accessories with effects, such as ailment resistance, TP gain and
  guard damage, are part of it.
- **Weakness and resistance:** elements on artes and spells, and per-enemy
  (later per-character) weak, resistant, immune or absorb. A weak hit shows
  as such, and it may count for more stagger or hitstun as well as damage.
- **Status ailments:** for example poison, paralysis (slower, with missed
  inputs), stun (can't act), seal (no artes) and slow. Each has a chance
  (LUCK counts), a duration, a cure, resistance, and a visible marker.
  Enemies can give them and get them.
- **Buffs and debuffs:** buffs exist (`fighter.buffs`, read through
  `statOf`). Debuffs on enemies come next, with stacking rules, durations
  and markers over the fighter, and dispel or cure items and spells.

---

## 5. Open questions

1. **Headless sim check.** Once `battle/` is DOM-free (M1), a small script could
   run an all-AI battle for a few thousand frames and fail on NaN positions or a
   battle that never ends. Node 22+ can run it without new dependencies if
   imports use `.ts` extensions (`allowImportingTsExtensions`). Worth adding at M5?
2. **Ally body collision.** Allies passing through each other (Tales-like) is
   the plan; say if you want them to block.
3. **Keys.** Space for target and Tab for switch are proposals; easy to change.
4. **Gamepad.** No pad connected yet. M0 still goes first since the fixes are
   standard; its check waits until one is connected, and the lab readout will
   show right away whether the pad is seen.

Settled in review: side artes fire away from the target in manual only;
default names are original, with local names from `.env.local`; arcane artes
are usable freely; the pad (PlayStation-style) is the main input and
every binding can be changed (M0); TP doesn't regenerate in battle; stat set as in 2.5 (AGL is
mobility and evasion, LUCK is chance rolls); the third character is an archer;
jumps go up-left, up or up-right.
