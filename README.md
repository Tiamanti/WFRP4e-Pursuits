# [WFRP4e] Pursuits

[![GitHub release](https://img.shields.io/github/v/release/Tiamanti/WFRP4e-Pursuits)](https://github.com/Tiamanti/WFRP4e-Pursuits/releases/latest)

A [Foundry VTT](https://foundryvtt.com) module for the [Warhammer Fantasy Roleplay 4th Edition](https://github.com/moo-man/WFRP4e-FoundryVTT) system that runs Simple and Complex Pursuits as chat-based encounter cards.

<table style="border:none"><tr style="border:none">
<td style="border:none;vertical-align:top"><img src="https://raw.githubusercontent.com/Tiamanti/WFRP4e-Pursuits/master/.github/assets/simple-setup.png" alt="Simple Setup" width="100%"></td>
<td style="border:none;vertical-align:top"><img src="https://raw.githubusercontent.com/Tiamanti/WFRP4e-Pursuits/master/.github/assets/simple-flow.png" alt="Simple Flow" width="100%"></td>
<td style="border:none;vertical-align:top"><img src="https://raw.githubusercontent.com/Tiamanti/WFRP4e-Pursuits/master/.github/assets/complex-setup.png" alt="Complex Setup" width="100%"></td>
<td style="border:none;vertical-align:top"><img src="https://raw.githubusercontent.com/Tiamanti/WFRP4e-Pursuits/master/.github/assets/complex-flow.png" alt="Complex Flow" width="100%"></td>
</tr></table>

As GM, start a pursuit with the running figure button in the token controls on the left, the chat command `/pursuit [simple|complex]`, or a [macro](#macros). A chat card lets you populate Quarry and Pursuers from selected/targeted tokens, set the starting distance and (for complex) the environment, then play it out round by round with per-participant skill rolls.

## Features

### Simple Pursuits

A single Distance value tracks the chase from `0` (caught) to `10` (escaped).

- Quarry and Pursuers joined via selected/targeted tokens; per-participant skill (Athletics / Ride / Drive) and Move Rating override for mounts and vehicles
- Movement bonus SL applied automatically, measured against the slowest character in the pursuit
- Resolution compares the worst Quarry roll against the best Pursuer roll (per the SPEC)
- **Resolve Round** stays disabled until every participant has either rolled, pressed **Skip**, or been skipped via Stand Up / Untangle
- **Skip** counts as SL 0; the participant can still roll before the round is resolved
- Multi-quarry catchup: when Distance hits `0` with more than one Quarry, the GM picks which member to sacrifice — each option shows the Distance that would result without that member's roll (always at least `1`), or **All captured** to end the pursuit
- After a sacrifice the Pursuers can decide who stops to catch the abandoned member (subset selection) or ignore them
- Player rerolls (Fate Points, etc.) flow back to the GM via socket and update the tracked SL automatically
- Round log shows per-round SL and movement bonuses

### Complex Pursuits

Per-character position tracking, initiative-ordered turns, individual catches.

- Each participant has their own `position`; Distance is the gap between the closest Quarry and the lead Pursuer
- Environment-driven escape distance: Busy city (`3`), Woodland (`5`), Village (`7`, default), Meadow (`10`), Desert (`13`)
- Initiative-ordered rolls; only the currently-active participant shows a roll button, and the server-side roll handler rejects out-of-turn attempts
- Character Progress Table encoded in `_complexDistanceMoved`: `floor(Move × 4 / 10)` adjusted by SL band, `+1` on a sprint, `-1` on a stumble, `0` on `−3..−4`, `0` plus auto-applied Prone on `−5` or worse
- Move-based difficulty applied at roll time: Move ≤1 Very Hard, ≤2 Hard, ≤3 Challenging, otherwise Average. This applies to Athletics only, not to mounts and vehicles
- Mid-round catches: when a Pursuer rolls past a Quarry's position, a catch dialog posts with three options — **Exclude pair** (engage in combat, remove both), **Ignore quarry** (race past, recorded so the same Pursuer auto-ignores them next round), **End pursuit**
- Individual Quarry escape and "left behind" notifications when they pull beyond the escape distance or drop behind every Pursuer
- Per-pursuer status text reflects their closest *non-ignored* Quarry — so an Ignored pair stops showing "has caught up" once the GM resolves it
- Round auto-advances when every active participant has rolled or been skipped
- **Skip** ends the participant's turn without moving them. The turn still counts towards exhaustion, as do Stand Up and Untangle

### Obstacles (complex only)

A library of 15 pre-built obstacle types drawn from the SPEC table, plus a free-form custom entry.

- GM places an obstacle from the **Create Obstacle** button in the active-turn footer; the dialog shows a name, its perceived description, navigation test, consequences, and a relative-distance offset from the current lead Quarry
- The Quarry can **Drop Obstacle** once per turn, right behind them: a Perception Test to find one (harder in emptier environments) or a trapping they carry, then a Challenging (+0) Athletics Test to deploy it. Failing that test costs the turn
- Riders and drivers test Ride or Drive instead of the Athletics or Climb in the table. Custom obstacles always use the skill the GM chose
- A character who fails can still reroll with Fortune or a Dark Deal, or add +1 SL, in a dialog or from the chat menu. The consequences apply once their player accepts the result. If they take too long, the GM can press **Skip** for them
- A Pursuer left Prone or Entangled by an obstacle does not catch anyone in that move, and ends one step short of the nearest Quarry they would have reached
- Some obstacles change when someone fails: a cart full of cabbages becomes a cart and a mound of cabbages, and a bucket of fish guts becomes a slick
- Obstacles appear as nodes in the position diagram at their fixed position
- When a participant reaches an obstacle they have not yet perceived, a **Perception** button replaces their roll button; the perception test result is stored per-participant
- When a participant moves across an obstacle position, a navigation test is triggered automatically; on failure, participants with `blocksProgress: true` obstacles are halted at the obstacle's position and consequences are posted to chat
- Obstacle rerolls (Fate Points, etc.) are tracked via the same reroll-capture hook as movement rolls and correctly update the obstacle's perception state
- Obstacles are pruned from the flags once every active participant has navigated past them

#### Divergences from SPEC

**Large Log — Drive failure blocks progress instead of applying Prone.** SPEC states that failing the Large Log obstacle applies the Prone condition to "the participant or their mount" regardless of skill used. A vehicle cannot fall Prone, so a Drive failure instead posts that the driver stops to clear the log from the road and blocks their progress for that round. Ride failure correctly applies Prone to the mount rather than the rider.

#### Consequence automation

Anyone who falls into a Filthy Puddle or a Slick of Fish Guts gets a **Filthy** effect: −2 SL to Fellowship Tests until it is removed from their sheet.

Where there is no automation, the consequences are posted to chat for the GM.

| Obstacle | Athletics | Ride | Drive |
|---|---|---|---|
| Large Log | [x] | [x] | [x] |
| Haystack | [x] | [ ] | [ ] |
| Filthy Puddle | [x] | [ ] | [ ] |
| Crates of Merchandise | [x] | [x] | [ ] |
| Closed Gate | [x] | [ ] | [ ] |
| Pothole | [x] | [ ] | [ ] |
| Quicksand | [x] | [ ] | [ ] |
| Passing Goat Herd | [x] | [ ] | [ ] |
| Bucket Full of Fish Guts | [x] | [ ] | [ ] |
| Slick of Fish Guts | [x] | [ ] | [ ] |
| Rotten Floorboards | [x] | [ ] | [ ] |
| Workman on Ladder | [x] | [ ] | [ ] |
| Unattended Cart | [ ] | [ ] | [ ] |
| Unattended Cart Full of Cabbages | [x] | [ ] | [ ] |
| Scattered Mound of Cabbages | [x] | [ ] | [ ] |

### Exhaustion (complex only)

Implements the full SPEC threshold table (action counts 10 / 15 / 18 / 20 / 21 / 22 / 23 / 24 / 25 / 26).

- **Athletics participants**: when the threshold is reached, an Endurance test dialog opens automatically at the correct difficulty (Very Easy +60 down to Even More Impossible −60); a failed roll (SL < 0) applies the `fatigued` condition to the actor
- **Ride / Drive participants**: a chat notification names the participant and the required modifier so the GM can prompt the mount or draft-animal's Endurance test; a second line reminds the GM of the Challenging (+0) Charm Animal test the rider may attempt to keep a struggling mount running

### Falling from a mount (complex only)

A rider who gets SL −5 or worse, or whose mount is knocked Prone by an obstacle, falls 2 yards (Up in Arms, "Falling from a Mount"). The GM applies the damage with a button in chat, so a player can reroll first.

### Both modes

- Prone / Entangled participants show **Stand Up** / **Untangle** in place of their roll button. Clicking it removes the condition and skips that participant's roll for the round. For riders this also covers their mount.
- Rerolls by the GM or a player update movement rolls and obstacle Perception tests, whether from Fortune or a Dark Deal. So does spending Fortune for +1 SL. Rerolls of other tests, such as Endurance or Untangle, do not change the outcome.
- Setup, round, and catch cards localize via `languages/en.json`.

## Macros

Create a macro of type **Script** with:

```js
game.modules.get("wfrp4e-pursuits").api.startPursuit()
```

This asks for the type of pursuit. Pass `"simple"` or `"complex"` to skip the question. A macro of type **Chat** containing `/pursuit simple` works too.

## Design notes

**Stand Up is a single click, not a test. So is Untangle in simple pursuits.** In complex pursuits, Untangle is a Strength Test opposed by the Strength of the entanglement. SPEC §"Impeded Movement" says a Prone or Entangled character "potentially" needs to make a test to free themselves. The module skips that participant's roll for the round and exposes a one-click condition-removal button. In complex mode the skip is treated as SL `−3` (the "halts" band in the Character Progress Table); in simple mode the participant is omitted from the SL comparison, which is equivalent to contributing SL `0`. Rolling any required test is left to the GM to enforce outside the pursuit card — the wfrp4e system's own condition handling already covers the mechanics.

**Quarry are always tracked individually in complex mode.** SPEC permits collapsing a tight group into a single Distance until one member leads by more than 16 yards. The module skips that simplification — every Quarry has its own position. Collapsing a group on the card would mostly add visual noise to the per-participant view.

**Breaking-from-Combat head starts are entered manually.** SPEC lists method-specific starting distances (Using Advantage / Using Dodge / Fleeing, plus an optional Athletics test on the flee path). The module exposes a free-form starting-distance input on the setup card and trusts the GM to pick the right value, rather than embedding the entire combat-disengage flow.

## Requirements

| Dependency | Minimum version |
|---|---|
| Foundry VTT | 14 (verified 14.371) |
| WFRP4e system | — |
| Up in Arms (complex only) | — |

## Installation

**Via Foundry VTT module manager (recommended):**

Search for "[WFRP4e] Pursuits" in the Add-on Modules browser, or paste the manifest URL directly:

```
https://github.com/Tiamanti/WFRP4e-Pursuits/releases/latest/download/module.json
```

**Manual install:**

Download `module.zip` from the [latest release](https://github.com/Tiamanti/WFRP4e-Pursuits/releases/latest) and extract it into your `Data/modules/` directory.

## Development

See [DEVELOPMENT.md](DEVELOPMENT.md) for the build / test / release workflow, project layout, and pointers to the design docs in `docs/`.

## Contributing

Pull requests are welcome.

## License

This module is released under the [MIT License](LICENSE) and is free for anyone to use, modify, or maintain.  
This work is licensed under Foundry Virtual Tabletop [EULA - Limited License for Package Development from March 2, 2023](https://foundryvtt.com/article/license/).
