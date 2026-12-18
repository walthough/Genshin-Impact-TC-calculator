# Validation record · 7.2

[Specification](README.md) · [Classic reactions](reactions.md) · [Lunar and Stellar](advanced.md) · [Executable checks](reference.test.js)

**Verdict.** The current reference hit agrees with the ordinary equation under its stated assumptions. The other pathways are documented against published mechanics and checked with selected arithmetic examples. They have not been tested end to end against the game. A passing reference check does not imply support in the app.

## Evidence and decisions

| Question | Evidence | Decision |
| --- | --- | --- |
| Where do bonus terms enter? | [KQM equations](https://library.keqingmains.com/combat-mechanics/damage/damage-formula), [HoYoWiki](https://wiki.hoyolab.com/pc/genshin/entry/5654), [Damage](https://genshin-impact.fandom.com/wiki/Damage) | Preserve separate base, addition, bonus, elevation, amplification, CRIT, DEF and RES stages. General KQM equations alone do not describe the new families. |
| Are older transformative constants safe? | [Official 5.2 notes](https://genshin.hoyoverse.com/en/news/detail/126992), [KQM formulas](https://library.keqingmains.com/damage/), numerical comparison below | Use 2.75, 1.5, 2 and 3 for Overloaded, Superconduct, Electro-Charged per tick and Shatter respectively. |
| Do ordinary buffs affect special events? | [Lunar guide](https://keqingmains.com/misc/lunar/), [Stellar guide](https://keqingmains.com/misc/stellar/), [HoYoWiki Lunar](https://wiki.hoyolab.com/pc/genshin/entry/10450) | Use explicit event tags and the separate multipliers in the diagrams. The two Lunar normalization conventions are equivalent for proportional terms. Prefer KQM's diagram for flat additions. |
| How are Stellar hits counted? | [KQM](https://keqingmains.com/misc/stellar/), [Stellar Swirl](https://mobalytics.gg/genshin-impact/guides/stellar-swirl), [Stellar-Conduct](https://mobalytics.gg/genshin-impact/guides/stellar-conduct) | Damage tiers agree after translating trigger count. Use KQM for exact weights. The second guide's CRIT approximation is unsuitable for exact averages. |
| What changes in 7.2? | [Official update](https://genshin.hoyoverse.com/en/news/detail/167187), [Mitya](https://library.keqingmains.com/characters/electro/mitya), local talent data | Model Mitya's replacement resource separately. Treat temporary Abyss shockwaves as encounter effects, never an intrinsic coefficient. |
| Which rules override defaults? | [Nilou](https://keqingmains.com/nilou/), [Nahida](https://keqingmains.com/nahida/), [snapshot evidence](https://library.keqingmains.com/combat-mechanics/snapshot-and-dynamic) | Test altered core behavior, conditional CRIT and dynamic stats individually. |

The local database was read in read-only mode. The character level table extends to 100. The current character exporter stops at 90. The archived talent descriptions mention Lunar-Charged, Lunar-Bloom, Lunar-Crystallize, Stellar-Conduct and Stellar Swirl. In particular, Mitya changes resource creation, Vesna has a tagged Anemo attack and Vodyanitsa changes the Vortex. These descriptions help identify events but cannot independently establish numerical rules. Exclude prerelease records when establishing a live baseline.

## Published numerical cross-check

Take L from [KQM's level table](https://keqingmains.com/misc/lunar/). Compare k × L at zero EM and zero reaction bonus before resistance with the player rows for [Overloaded](https://genshin-impact.fandom.com/wiki/Overloaded), [Superconduct](https://genshin-impact.fandom.com/wiki/Superconduct) and [Hyperbloom](https://genshin-impact.fandom.com/wiki/Bloom). These are separate publications and may share upstream game data.

| Level | Rounded L | Overloaded | Superconduct | Hyperbloom |
| ---: | ---: | ---: | ---: | ---: |
| 90 | 1446.85 | 3978.85 | 2170.28 | 4340.56 |
| 95 | 1561.47 | 4294.04 | 2342.20 | 4684.40 |
| 100 | 1674.81 | 4605.73 | 2512.21 | 5024.43 |

Each published value is rounded to two decimals. The propagated uncertainty is at most 0.005 × (k + 1). For example 1446.85 × 3 gives 4340.55 versus the published 4340.56. Use the actual curve for production.

## Worked boundary cases

The following synthetic inputs isolate one mechanic at a time. Units are internal decimal fractions, except EM and actual point values.

| Case | Expected calculation |
| --- | --- |
| Reverse Vaporize with 1400 EM | 1.5 × (1 + 2.78 / 2) = 3.585 times the eligible hit |
| Aggravate with L = 1000 and EM = 1200 | 1.15 × 1000 × 3.5 = 4025 added before hit bonuses |
| Hyperbloom with L = 1000, EM = 2000, Dendro RES 10% | 3 × 1000 × 9 × 0.9 = 24300 |
| Matching Crystallize shield at 90, EM = 1400, no shield bonus | 1851.0603 × 3.22 × 2.5 = 14901.035415 absorption |
| Direct Lunar-Charged with X = 1000, 10% base bonus, EM = 2000, 20% reaction bonus, flat 100, 100% CD on crit, 10% RES, 10% elevation | (3 × 1000 × 1.1 × 4.2 + 100) × 2 × 0.9 × 1.1 = 27640.8 |
| Stellar-Conduct, six recorded applications | Direct factor 1.70 and ordinary bonus 34% in separate pathways |
| Stellar Swirl with two unscaled values 1000 and 500 | Weighted base 750. Initial 562.5, ordinary explosion 1500, upgraded explosion 2250. |

**CRIT ranking example.** Contributor A deals 100 or 200 with equal probability. B always deals 150. The first outcome gives 0.6 × 150 + 0.3 × 100 = 120. The second gives 0.6 × 200 + 0.3 × 150 = 165. Expected damage is 142.5. Ranking the two means first gives 135, an underestimate.

## Remaining checks before claiming live parity

1. **Timing conflicts.** KQM and the [Superconduct table](https://genshin-impact.fandom.com/wiki/Superconduct) report 12 seconds of Physical reduction. Mobalytics mentions 20 seconds. Prefer 12 provisionally. The Stellar-Conduct guide mentions both four and five seconds of buff duration. Use KQM's four-second windows as the assumption and test expiry separately from refresh. Verify early Vortex detonations and multi-target behavior before simulating them.
2. **Data precision.** Pin the full reaction and crystal curves, test 90/95/100 and verify rounding on raw stats. Treat the KQMS level 90 default as a comparison convention. Keep enemy and environmental curves separate.
3. **Kit and source exceptions.** Check actual buff stacking, eligibility of direct versus contributor flat additions, snapshot moments, contributor retention, CRIT independence, damage cooldown groups and specific conversion priorities. Use separate rules for [fall damage](https://library.keqingmains.com/combat-mechanics/damage/other/fall-damage) and effects like [Ocean-Hued Clam](https://genshin-impact.fandom.com/wiki/Ocean-Hued_Clam). Neither is an ordinary talent hit. Scripted HP loss, incoming player damage, enemy shield gauges and special encounter immunities are outside the player reaction equations.
4. **Reproduction.** For each family capture patch, character and weapon levels, talent, refinement, constellation, raw stats, enemy level and RES, team passives, aura, exact trigger order, field state, CRIT outcome and observed number. Compare individual numbers before rotation totals. Record mismatches and retest after changing one input. Display rounding alone cannot validate a formula. No in-game captures were supplied or recorded in this review.

## Reproduce the checks

Run **npm test** from the project root. [Engine tests](../../src/engine/damage.test.ts) exercise the existing hit implementation. [Reference tests](reference.test.js) check published numbers, examples and algebra independently of the app. When implementing each family, pass these fixtures through its production entry point as well. Keep the independent expected values.
