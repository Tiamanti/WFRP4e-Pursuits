# Changelog

All notable changes to this project will be documented in this file.

The format is based on [Keep a Changelog](https://keepachangelog.com/en/1.1.0/),
and this project adheres to [Semantic Versioning](https://semver.org/spec/v2.0.0.html).

## [Unreleased]

### Added
- When a participant switches to the Ride skill, their mount's Move rating is automatically read from the actor and pre-filled into the Move Rating field (editable if a manual override is needed).

### Fixed
- Incorrect Impressive Blow (IB) computation in obstacle handling.
- Obstacle consequence keys resolving to wrong entries (Quicksand, Unattended Cart entries were mapped to `"Climb"` instead of `"Athletics"`).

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

[Unreleased]: https://github.com/Tiamanti/WFRP4e-Pursuits/compare/v1.0.1...HEAD
[1.0.1]: https://github.com/Tiamanti/WFRP4e-Pursuits/compare/v1.0.0...v1.0.1
[1.0.0]: https://github.com/Tiamanti/WFRP4e-Pursuits/releases/tag/v1.0.0
