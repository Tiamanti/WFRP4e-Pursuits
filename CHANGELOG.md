# Changelog

All notable changes to this project will be documented in this file.

The format is based on [Keep a Changelog](https://keepachangelog.com/en/1.1.0/),
and this project adheres to [Semantic Versioning](https://semver.org/spec/v2.0.0.html).

## [Unreleased]

### Added
- **Skip** button next to the roll button. In a simple pursuit it counts as SL 0; in a complex pursuit the participant does not move.
- Mounted characters join a pursuit with the Ride skill and their mount's Move already filled in. Both can be changed before the start.
- Large Log: a failed Ride knocks the mount Prone, and a failed Drive stops the vehicle at the log for that round.

### Changed
- Roll buttons show a d20 icon instead of text.
- Foundry 14 is now the minimum version. Verified with 14.371.

### Fixed
- Very Easy and Very Hard tests were rolled at +0: Move 1 characters, unseen Rotten Floorboards and the round 10 and 23 exhaustion tests.
- Ride and Drive now use the character's specialisation, such as Ride (Horse), instead of the bare characteristic.
- Untangling was easier against stronger entanglements. It is now a normal opposed Strength Test.
- Movement bonuses in simple pursuits are measured against the slowest character in the pursuit, not the slowest opponent.
- A marginal failure (-0 SL) now counts as a failure for exhaustion, cabbages and rerolled Perception tests.
- Rerolling an obstacle's Perception test no longer causes an error.
- Closed Gate causes a fall at -4 SL instead of -3, and falls knock Prone when they cause more Wounds than the Toughness Bonus.
- Slow mounts and vehicles no longer make Ride and Drive tests harder.
- The GM's Create Obstacle button no longer disappears after a player's action.
- A Prone or Entangled mount now stops its rider until they use Stand Up / Untangle.
- Stand Up and Untangle no longer avoid the exhaustion test due that turn.
- Automatic obstacle consequences now depend on the participant's pursuit skill, so riders and drivers no longer suffer those meant for characters on foot.

## [1.1.0] - 2026-12-19

### Added
- Start a pursuit from a button in the token controls or from a macro.

## [1.0.1] - 2026-05-24

### Fixed
- `templates/` directory missing from the release zip, causing an ENOENT error on fresh installs.

## [1.0.0] - 2026-05-20

### Added
- Simple pursuit: skill-test-based chase with quarry/pursuer groups, start distance, move bonuses, and caught/escaped resolution.
- Complex pursuit: initiative-order turns, per-character position tracking, environment escape distances, catch/escape detection, and catch resolution dialog (Exclude Pair / Ignore Quarry / End Pursuit).
- Obstacles: quarry can place obstacles; pursuers roll to overcome them or suffer consequences.
- Exhaustion: Endurance tests after a configurable number of rounds of running.
- Condition handling: Prone and Entangled participants get Stand Up / Untangle buttons instead of a roll.
- Socket delegation so non-GM players can join/leave groups and roll without needing GM permissions.
- Initiative rolling support for custom initiative rules (non-default `initiativeRule` system setting).
- Reroll tracking: Fate Point rerolls during an active complex pursuit update the stored SL and recompute positions.

[Unreleased]: https://github.com/Tiamanti/WFRP4e-Pursuits/compare/v1.1.0...HEAD
[1.1.0]: https://github.com/Tiamanti/WFRP4e-Pursuits/compare/v1.0.1...v1.1.0
[1.0.1]: https://github.com/Tiamanti/WFRP4e-Pursuits/compare/v1.0.0...v1.0.1
[1.0.0]: https://github.com/Tiamanti/WFRP4e-Pursuits/releases/tag/v1.0.0
