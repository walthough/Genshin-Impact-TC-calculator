# Genshin TC

Before running the app or tests, place `genshin-7.2-with-prerelease.sqlite` in the project root alongside `package.json`. Git excludes this local archive and the data generated from it.

Use Node 22.21 or later with node:sqlite. Run npm ci, then npm run dev. Run npm run check for Vitest, type checking and the production build. If npm 10 fails with edgesOut during installation, use npm ci --legacy-peer-deps.

The data script opens the local 7.2 SQLite file read-only and writes the supported subset to src/data/generated. Regenerate it with npm run data after database changes. Level selectors distinguish ascension stages (A0–A6). Percent inputs are fractions inside the engine.

The calculator supports Hu Tao C0–C6 with 13 individual attack choices and all 43 polearms. The [character reference](docs/mechanics/characters.md) shows talent scaling and unlocks for 145 kits independently of the active build. White Tassel R5 remains the default. See [weapon effects](docs/mechanics/weapons.md) for conditional inputs and proc damage. Guide to Afterlife infuses normal, charged and plunging attacks with Pyro and adds ATK based on Max HP at activation, capped at four times base ATK. Current HP, time since skill activation, Hydro Resonance and Yelan’s Burst are adjustable under Buffs at evaluation. Select Hydro, Cryo or Electro to trigger Vaporize, Melt or Overloaded on an infused hit. The standalone transformative calculator previews all nine reactions with independent owner inputs. The Quicken reference shows Aggravate and Spread separately. The default fixture leaves the skill and manual bonuses off. See [KQM damage formulas](https://library.keqingmains.com/combat-mechanics/damage/damage-formula) and the regression fixture in src/engine/damage.test.ts. This isolated reference hit excludes artifacts, additional buffs and reactions. The [original workspace mockup](docs/mockup/workspace.html) is a design reference.

## Mechanics

[Damage and reaction specification](docs/mechanics/README.md) · [Validation record](docs/mechanics/validation.md)

The [character combat previews](docs/mechanics/characters.md#combat-previews) in the reference panel use independent build stats and combat assumptions.

The [Lunar and Stellar calculator](docs/mechanics/advanced.md) uses independent manual inputs. Choose direct talent damage or a contributor event to inspect weighted CRIT outcomes. Use Reset to restore all example values.

[Artifact inputs and set coverage](docs/mechanics/artifacts.md) describes the optional artifact editor, KQMS roll budgets, mixed rarities and modeled effects.
