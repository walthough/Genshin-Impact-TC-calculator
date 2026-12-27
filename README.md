# Genshin TC

Genshin TC is a browser calculator for Genshin Impact players and theorycrafters. The goal is to compare builds and teams over a full rotation while making the assumptions behind each result clear, from enemy resistance to which hits trigger reactions.

## What you can do today

Calculate one Hu Tao hit at a time across C0–C6, 13 attack choices and all 43 polearms. Adjust artifacts, buffs and enemy stats to see how they affect damage.

For example, does White Tassel R5 or Dragon’s Bane R1 give Hu Tao the higher average Vaporize charged attack? Activate Guide to Afterlife, set elapsed time to 1 second and choose Hydro as the enemy aura. Check **Average** with each weapon at the same level, keeping HP percentage, artifacts and enemy stats fixed.

The [character reference](docs/mechanics/characters.md) covers talent scaling and unlocks for 145 kits. Its combat previews and the standalone reaction calculators use their own inputs, independent of Hu Tao’s build.

## Planned rotation comparisons

You’ll be able to list each teammate’s attacks, specify hit counts, buffs and reactions, and enter the rotation duration. Then you can compare total damage, DPS and each character’s contribution as you swap builds or teammates.

## Local setup

Before running the app or tests, place `genshin-7.2-with-prerelease.sqlite` in the project root alongside `package.json`. Git excludes this local archive and the data generated from it.

Use Node 22.21 or later with node:sqlite. Run npm ci, then npm run dev. Run npm run check for Vitest, type checking and the production build. If npm 10 fails with edgesOut during installation, use npm ci --legacy-peer-deps.

The data script opens the local 7.2 SQLite file read-only and writes the supported subset to src/data/generated. Regenerate it with npm run data after database changes. Level selectors distinguish ascension stages (A0–A6). Percent inputs are fractions inside the engine.

## Mechanics

[Weapon effects](docs/mechanics/weapons.md) covers conditional bonuses and proc damage. The default [reference hit](src/engine/damage.test.ts) uses White Tassel R5 with Hu Tao’s skill, artifacts, additional buffs and reactions off. See the [KQM damage formulas](https://library.keqingmains.com/combat-mechanics/damage/damage-formula) and [original workspace mockup](docs/mockup/workspace.html).

[Damage and reaction specification](docs/mechanics/README.md) · [Validation record](docs/mechanics/validation.md)

The [character combat previews](docs/mechanics/characters.md#combat-previews) in the reference panel use independent build stats and combat assumptions.

The [Lunar and Stellar calculator](docs/mechanics/advanced.md) uses independent manual inputs. Choose direct talent damage or a contributor event to inspect weighted CRIT outcomes. Use Reset to restore all example values.

[Artifact inputs and set coverage](docs/mechanics/artifacts.md) describes the optional artifact editor, KQMS roll budgets, mixed rarities and modeled effects.
