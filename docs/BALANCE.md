# Balance log

Every balance change, newest first within each heading. A change gets one
entry, recording:
- every value, as before → after;
- why, with the feedback quoted and the Iterate entry numbers or the note
  that started it;
- the evidence, as numbers before and after, with how they were measured
  so they can be rerun;
- its status:
  - **lab**: a multiplier or rule still being tried in Lab settings;
  - **data**: in the character or enemy files;
  - **baked**: a lab value moved into the data and the lab set back to 1.

Feel (how things move) and balance (who wins, how fast) are tuned in that
order (see CLAUDE.md).

**How the numbers are measured:**
- **Sims** run `Battle` in the dev page's console, with the default feel
  settings, no rendering, and fixed seeds.
- **All-auto** means the whole party on party AI.
- **Duels** are one party member against one enemy, 6 seeds each, 120 s
  cap.
- **Random battle** rates are 80 rolls per difficulty (seed 99), 180 s cap.
- Results move whenever the AI changes, so compare numbers from the same
  setup only.

Default names are used here (Aldren, Pell, Wren, Ysolde); local names stay
out.

---

## Global defaults and rules

### 2026-12-20 · Walk ×1 → ×0.75, run ×2 → ×1.5 (of walk) · lab
- `feel.walk` default ×1 → ×0.75 and `feel.run` ×2 → ×1.5 of walk, for
  everyone (party and enemies). Walking is 25% slower; running is 1.125×
  the data's walk speed instead of 2× (44% slower). Party walking goes from
  3.4-4.2 to 2.6-3.2 px a frame, running from 6.8-8.4 to 3.8-4.7.
- **Why:** "The default move speeds are definitely a bit fast". Tried
  ×0.85 first; set ×0.75 and ×1.5 in play: "it feels kinda more realistic
  to me when thinking about how things would look with full animations"
  (2026-12-20). Stats, equipment and buffs can change move speed later.
- **Evidence:** 18 all-auto fights each (seeds 1-6, the three M13 groups,
  default feel otherwise):

  | Walk, run | Party of 4 | Party of 2 |
  |---|---|---|
  | ×1, ×2 | 18/18 won, 14.1 s, 16% HP lost | 12/18, 19.2 s, 75% |
  | ×0.85, ×2 | 18/18, 14.4 s, 13% | 10/18, 18.9 s, 71% |
  | ×0.75, ×1.5 | 18/18, 14.9 s, 13% | 11/18, 21.7 s, 75% |

  Little change in outcome; random battle budgets left as they are.
- Saved settings: old full saves that still had walk ×1 or run ×2 get the
  new defaults (`PAST_FEEL_DEFAULTS`); values you moved stay as set.

### 2026-12-13 · Enemy HP and damage defaults (M11) · lab
- Enemy HP ×2 → ×1.5. Enemy damage ×1.3 → ×1.4. Pace stays ×1.3.
- **Why:** hit impact was rated "Too light" in entries 6 and 7 (build
  `0eb100a`). With HP doubled, each hit was a small share.
- **Evidence:** with the new budgets (below), fights averaged about 20 s,
  down from 35.
- Saved settings: `saveFeel` now stores only settings that differ from the
  defaults. Old full saves that still had HP ×2 or damage ×1.3 get the new
  defaults.

### 2026-12-13 · Juggle time limit (M11) · lab
- New combo rule `airTime`, set to 150 frames. A fighter juggled longer
  than that gets less lift from each hit, fading to none over 45 frames
  (`JUGGLE_FADE`), so it falls out.
- **Why:** entry 5 said it was "crazy easy to just juggle the hexmoth with
  the brawler ad nauseum".
- **Evidence:** a scripted Pell alternating ↑ Attack and Rising Knee on a
  standing Hexmoth. Rising Knee relaunched it at full strength every time.
  - Before: 540 frames in the air and still going at the end of the run.
  - After: 217 frames.
  - Other scripted juggles were unchanged:

    | Script | Longest in the air |
    |---|---|
    | Jabs into Uppercut | 83 frames |
    | Rising Knee alone | 167 frames |
    | Aldren, launch then arte | 135 frames |

### 2026-12-12 · Enemy difficulty settings (after the first Iterate batch) · lab
- New settings: enemy HP, damage and pace (`ENEMY_SETTINGS`). Defaults
  ×1 → HP ×2, damage ×1.3, pace ×1.3. Iterate's enemy count became the
  party size plus 0 to 2 (it was 1 to 5).
- **Why:** entries 1 and 2 (build `a4e5e45`) were both rated difficulty 1:
  "I barely had to do anything", "still easy".
- **Evidence:** 24 random all-auto battles went from 20 won, 23 s, 33% of
  party HP lost, to 14 won, 35 s, 59% lost.

### 2026-12-12 · Guard lets damage through · lab
- `guardDmg` is 25% of a guarded hit's damage. It never takes the last HP,
  and the attacker gets no TP for it.
- **Why:** guarding nullified everything.
- **Evidence:** Slash does 50 unguarded and 13 guarded.

### 2026-12-12 · Combo rules · lab
- Wall push ×1, combo memory 20 frames, wake-up invulnerability 20
  frames, post-combo pause 15 frames.
- **Why:** loops on a cornered enemy. A three-hit chain looped with 1 to 5
  free frames between loops, and Rising Slash relaunched off every
  wake-up.
- **Evidence:**

  | Loop | Before | After |
  |---|---|---|
  | Gaps between wall loops | 1-5 frames | up to 35 frames |
  | Rising Slash wall loop | 21 hits | 7 hits |
  | Gaps after a knockdown | 19 frames | 45 frames |

### 2026-12-07 · Hitstun decay · data
- From the 5th hit of a combo on one fighter, each hit's stun shrinks 8%,
  down to 35% (`HITSTUN_DECAY`; the dummy is exempt).
- **Why:** enemies couldn't fight back out of long strings.
- **Evidence:** the training reference combo was unchanged (8 hits, 385
  damage).

### 2026-12-19 · Enemy reaction spread (M13) · data
- Enemy reactions vary by ±25% (`REACTION_SPREAD`), rolled per attack
  seen. Before, every enemy of a type reacted after exactly its `reaction`
  frames (Thornback 16, Skitter 10, Hexmoth 14, before pace).
- **Why:** the roadmap's enemy AI polish (M13): the same delay every time
  is predictable to the frame.
- **Evidence:** none separately; the averages are unchanged.

---

## Party AI strategies

### 2026-12-19 · Strategies (M13) · data
- Each character has a strategy (`loadout.strategy`, default aggressive,
  which is party AI exactly as before). Tuning (`STRATEGIES`):

  | | Aggressive | Defensive | Support |
  |---|---|---|---|
  | Guard chance | 0.15 | 0.6 | 0.4 |
  | Backstep instead (of guards) | 0 | 0.25 | 0.4 |
  | Rest between combos (frames) | 20-45 | 45-80 | 100-160 |
  | Base hits per combo | 2-4 | 1-3 | 1-2 |
  | Arte / arcane chance | 0.85 / 0.5 | 0.6 / 0.15 | 0.35 / 0 |
  | TP kept back (share of max) | 0 | 0.35 | 0.5 (not for heals) |
  | Stands off between combos (px past reach) | 0 | 70 | 260 (runs) |
  | Waits out attacks, punishes recovery | no | yes | yes |
  | Heals allies below | 55% | 55% | 75%, without waiting |
  | Spell chance in a lull | 0.5 | 0.35 | 0.8 |
  | Target | leader's | whoever is after it | nearest the weakest ally |

- **Why:** M13; the user asked for strategy per character.
- **Evidence:** 12 all-auto fights per setup (seeds 1-4; groups Thornback
  + 2 Skitters, 2 Hexmoths + 2 Skitters, Thornback + Hexmoth + 2 Skitters;
  default feel), measuring each member's distance to the nearest enemy and
  share of frames guarding:

  | Whole party on | Won | Time | Party HP lost | Guarding | Backsteps |
  |---|---|---|---|---|---|
  | Aggressive | 12/12 | 13.9 s | 13% | 0-3% | 0 |
  | Defensive | 10/12 | 27.5 s | 31% | 11-15% | 45 |
  | Support | 4/12 | 28.5 s | 72% | 6-8% | 66 |

  A whole party on support loses: nobody holds the enemies, so they chase
  the back line. Mixed (Aldren and Wren aggressive, Pell defensive, Ysolde
  support): 12/12, 17.3 s, 4% HP lost. Aldren 90 px from the nearest enemy,
  guarding 1%; Pell 123 px, 15%, 11 backsteps; Ysolde 398 px, 20 heals.

---

## Random battles

### 2026-12-13 · Budgets after M11 (M11) · data
- Budget per party member:

  | Difficulty | Before | After |
  |---|---|---|
  | Low | 1.2 | 1.5 |
  | Normal | 1.55 | 2 |
  | High | 1.95 | 2.8 |

- **Why:** the lighter Thornback and enemy HP ×1.5 made battles easy.
  Normal was won 95% of the time on the old budgets.
- **Evidence:** all-auto win rates are now 95%, 79% and 38%, about 20 s a
  fight. At normal, battles with a Thornback were won 51 of 65 times
  against 12 of 15 without one, so Thornback groups are no harder.

### 2026-12-13 · Thornback cost 1.75 → 2 (M11) · data
- See the Thornback entry below.

### 2026-12-12 · First budgets (M9) · data
- Costs: Skitter 1, Hexmoth 1, Thornback 1.75. Heavy types (cost 1.5 or
  more) are capped at half the party size. Budget per member: low 1.2,
  normal 1.55, high 1.95, give or take 15%.
- **Why:** entry 7 said "too many enemies that overall were too powerful
  ... setups like this probably aren't realistic", and setups swung
  between difficulty 1 and 10.
- **Evidence:** all-auto win rates of 95%, 76% and 39% (80 rolls each).

---

## Enemies

### Thornback

#### 2026-12-13 · Lighter all round (M11) · data
- HP 1400 → 900.
- Damage ×0.65:

  | Move | Before | After |
  |---|---|---|
  | Thorn Smash | 110 | 72 |
  | Thorn Smash II | 90 | 59 |
  | Root Heave | 90 | 59 |
  | Thorn Stomp | 85 | 55 |
  | Shoulder Charge | 80 | 52 |

- Iron pools halved:

  | Move | Before | After |
  |---|---|---|
  | Thorn Smash | 150 | 75 |
  | Thorn Smash II | 60 | 30 |
  | Root Heave | 160 | 80 |
  | Thorn Stomp | 120 | 60 |
  | Shoulder Charge | 120 | 60 |

- Guard chance 0.45 → 0.25. Retaliate 0.6 → 0.35. Random battle cost
  1.75 → 2.
- **Why:** entry 6 said "difficulty is biased a lot toward the thornbacks
  because of their ironstance".
- **Evidence:** duels at the then-defaults (HP ×2, damage ×1.3).
  - Before:
    - A Thornback won all 24 duels against the four party members, and
      still won every duel against Aldren, Pell and Ysolde with ironstance
      off. Ironstance wasn't the main cause.
    - A Skitter or Hexmoth cost them 1-44% of their HP and lost every
      time.
    - Two Skitters or Hexmoths together cost Aldren, Pell and Wren 57-81%.
  - After: a Thornback costs Aldren, Pell and Wren 77%, 73% and 48%, about
    the same as two cost-1 enemies. Ysolde, a caster, still loses
    one-on-one.

#### 2026-12-07 · Ironstance and retaliation · data
- Iron: Thorn Smash 150, Thorn Smash II 60, Root Heave 160. Retaliate 0.6.
- **Why:** enemies needed to be able to fight back.

### Skitter

#### 2026-12-07 · Retaliation · data
- Retaliate 0.35.

---

## Party

### Wren

#### 2026-12-13 · TP and Arc Shot (M11) · data
- TP per base hit 1 → 2.
- TP cost 12 → 10: Arc Volley, Piercing Arrow and Backflip Shot.
- Rising Shot becomes **Arc Shot**, a lob (`ProjDef.arc`):
  - before: angled straight up (vy -7, speed 11, range 34);
  - after: arc 0.5, vy -8, speed up to 13, range 90;
  - startup 7 → 8, recovery 14 → 15.
- **Why:** entry 7 said "wren ran out of tp REALLY fast" and "wren's
  upward normal attack is dumb and should be an arc shot not just a
  diagonal up".
- **Evidence:**
  - Auto Wren against a Skitter and a Hexmoth that respawn ran out of TP
    in 10-24 s, against 36-46 s for Aldren. She had 72 TP a minute coming
    in, and artes that cost up to 12. Faster gain alone didn't help,
    because party AI just spends it.
  - Arc Shot hits standing targets from 60 to 550 px away, about 32
    frames after it leaves the bow.

#### 2026-12-12 · Toned down · data
- Skyfall Barrage: TP 20 → 30, recovery 26 → 36.
- TP per hit 2 → 1. This was raised back to 2 on 2026-12-13, with cheaper
  artes.
- Quick Shot I and II: startup 5 → 7, recovery 12 / 13 → 17 / 18, hitstun
  18 → 15.
- Arrow range in flight frames:

  | Moves | Before | After |
  |---|---|---|
  | Base shots (quick, low, hop-back, air) | 30-32 | 22 |
  | Twin Shot | 34 | 24 |
  | Leg Shot | 32 | 24 |
  | Backflip Shot | 30 | 24 |

  Base shot reach went from 448 to 308 px. Piercing Arrow is unchanged.
- **Why:** in play, "the archer is crazy op": Skyfall spam, attack rate,
  and doing it all from range.
- **Evidence:** scripted Skyfall spam went from 15 to 8 a minute. Auto
  Wren's damage went from 73 to 56 a second, against Aldren's 102.

### Ysolde

#### 2026-12-13 · Healing checked, no change (M11)
- **Why:** entry 4, a loss while playing her, said "needed more healing".
- **Evidence:** casting Mending Light (↑ Arte) yourself heals the lowest
  ally anywhere on the stage (Aldren 400 → 751, 500 px away). On Auto she
  heals unasked, and casts an ordered heal within 37 frames. The healing
  is yours to do when you play her.

#### 2026-12-12 · Party AI spacing (not balance, noted for its effect)
- Ranged party AI holds a band (`keepHold` 80) instead of turning around
  at its keep distance. Her casts went 9 → 8 in the same fights.
