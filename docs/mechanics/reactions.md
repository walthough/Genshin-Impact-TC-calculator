# Classic elemental reactions

[Shared notation](README.md) · [Lunar and Stellar replacements](advanced.md) · [Validation](validation.md)

Use the triggering character's EM in points, a reaction-specific bonus b as a fraction and the player level coefficient L. L is a lookup value, not the character's level. For worked examples use L(90) ≈ 1446.85. The [local curve](../../src/engine/reactionLevels.ts) uses the published player column of the [level table](https://genshin-impact.fandom.com/wiki/Elemental_Reaction/Level_Scaling) for the applicable patch. Do not interpolate, cap at 90 or substitute the enemy/environment curve.

## Amplifying and additive

[KQM general equations](https://library.keqingmains.com/combat-mechanics/damage/damage-formula) and [additive mechanics](https://library.keqingmains.com/combat-mechanics/elemental-effects/additive-reactions).

| Existing aura | Trigger | Reaction | Operation |
| --- | --- | --- | --- |
| Pyro | Hydro | Vaporize | Multiply by 2 × A |
| Hydro | Pyro | Vaporize | Multiply by 1.5 × A |
| Cryo | Pyro | Melt | Multiply by 2 × A |
| Pyro | Cryo | Melt | Multiply by 1.5 × A |
| Dendro or Electro | Electro or Dendro respectively | Quicken | Establish aura, zero extra damage |
| Quicken | Electro | Aggravate | Add 1.15 × L × Q |
| Quicken | Dendro | Spread | Add 1.25 × L × Q |

~~~text
A = 1 + 2.78 × EM / (1400 + EM) + b
Q = 1 + 5 × EM / (1200 + EM) + b
~~~

Amplify the eligible hit once. Unreacted hits have amplification 1 even with EM. Add Aggravate or Spread after talent base multiplication and before ordinary bonuses, CRIT, DEF and RES. Only qualifying applications receive it. A Quicken state can support multiple subsequent applications.

### Implemented conventional hit path

[Reaction resolver](../../src/engine/reactions.ts) · [Integration tests](../../src/engine/reactions.test.ts)

Supply reaction.trigger, reaction.aura, reaction.em and optional reaction.bonuses keyed by reaction name. EM is the triggering unit's resolved EM. Bonuses are fractions, scoped to a reaction and added to the EM term. For example, 1400 EM and a 15% Vaporize bonus give Pyro on Hydro a factor of 1.5 × (1 + 1.39 + 0.15) = 3.81. The damage result exposes the coefficient, level term, EM contribution and applied bonus. Pass an aura of None for hits that do not apply an element.

Player level entries are available for 1–90, 95 and 100. Other levels raise an error for Aggravate and Spread. The character selector currently exports through 90. No interpolation is used.

The Hu Tao editor assumes a single qualifying Pyro application while infused. Physical hits retain their damage regardless of the selected aura. The Quicken reference uses the same level and EM for hypothetical Electro and Dendro hits, independent of Hu Tao's damage. Quicken establishment is reported without a separate damage amount. Set the aura explicitly for each subsequent hit. None means no change to the conventional packet. Independent packets are handled by the transformative resolver below. The conventional resolver does not simulate gauges or ICD.

## Transformative damage

[KQM reaction mechanics](https://library.keqingmains.com/combat-mechanics/elemental-effects/transformative-reactions), [independent summary](https://genshin-impact.fandom.com/wiki/Damage) and [official 5.2 balance changes](https://genshin.hoyoverse.com/en/news/detail/126992). The patch notes identify the four changed reactions. The numerical coefficients below come from the formula references.

~~~text
preRES = k × L × (1 + 16 × EM / (2000 + EM) + b)
damage per permitted event = preRES × RES(damage type)
~~~

| Reaction | Input | k | Damage and ownership |
| --- | --- | ---: | --- |
| Burning | Dendro + Pyro | 0.25 | Pyro per tick, roughly every 0.25 s. Track the most recent responsible trigger. |
| Swirl | Anemo onto Pyro, Electro, Hydro or Cryo | 0.6 | Swirled element. Use the Anemo trigger's stats. |
| Superconduct | Cryo + Electro | 1.5 | Cryo. Also reduces Physical RES by 40 points, normally for 12 s. |
| Electro-Charged | Hydro + Electro | 2 | Electro per permitted tick. Track ownership changes as both auras are refreshed. |
| Bloom | Hydro + Dendro | 2 | Dendro on core rupture. Use the core creator. |
| Overloaded | Pyro + Electro | 2.75 | Pyro even when Electro triggered it. |
| Shatter | Qualifying blunt hit on Frozen | 3 | Physical, owned by the shattering source. |
| Hyperbloom | Electro on core | 3 | Dendro, owned by Electro trigger. |
| Burgeon | Pyro on core | 3 | Dendro, owned by Pyro trigger. |

- A core detonated by Electro or Pyro does not also pay normal rupture damage. Ordinary cores expire after roughly six seconds, with a five-core field limit and early rupture on overflow. Bountiful Cores use Bloom scaling with their specific bonuses and cannot become Hyperbloom or Burgeon. Treat self-damage separately from enemy totals.
- Respect target and source damage limits. Bloom-family damage commonly permits two instances per target in a 0.5 s window for the same owner. Do not multiply seed count blindly. Electro-Charged ticks roughly every second, with ownership, gauge and hitlag exceptions. Applying Electro once does not specify a tick count.
- Generic DMG%, DEF and ordinary CRIT do not enter this pathway. Explicit exceptions such as Nahida C2 supply their own CRIT eligibility and stats. Use the applicable kit rule for special transformative bonuses.
- [Swirl](https://genshin-impact.fandom.com/wiki/Swirl) can spread an aura and create additional events. Hydro spread does not deal the same surrounding AoE damage as Pyro, Cryo or Electro spread. For a secondary Melt or Vaporize, amplify the qualifying Swirl packet. For an Aggravated Electro Swirl add the Aggravate term to Swirl preRES, then apply Electro RES once. Preserve the transformative pathway. Resolve separate secondary reactions with their actual owner and target.
- [Freeze](https://genshin-impact.fandom.com/wiki/Frozen) from Hydro + Cryo creates a state with zero separate damage. Resolve any later Shatter separately. Coexisting auras can produce more than one reaction, for example Vaporize and Overloaded on an Electro-Charged target. Count the talent hit once.

### Implemented packet and ownership API

[Packet and event resolver](../../src/engine/transformative.ts) · [Coefficients](../../src/engine/reactionData.ts) · [Regression tests](../../src/engine/transformative.test.ts)

Use calculatePacket for a single confirmed player-owned instance. Supply the owner's ID, level, resolved EM, reaction-specific bonuses and any explicitly enabled reaction CRIT stats. Supply effective resistances as fractions by damage type. Missing resistance entries mean zero. The result includes the owner, level coefficient, EM term, base, optional secondary reaction, RES and damage. Normal CRIT stats never carry over automatically.

Use resolveEvents for ordered, manually confirmed triggers in seconds. Use one stable owner ID per player and a target ID per enemy. Each invocation starts a new timeline. Equal times use input order. Pass an optional end time to include natural ruptures beyond the last event.

| Event | Ownership and timing |
| --- | --- |
| direct | The triggering source owns Overloaded, Superconduct or a confirmed blunt Shatter. Apply any Physical RES debuff separately to subsequent hits. |
| swirl | Supply the Anemo owner, swirled element and optional secondary aura for the target. For a separate reaction triggered by the spread element, submit its own event with the actual spreading owner. |
| refresh, tick, end | Burning and Electro-Charged retain the most recent qualifying owner per target. A refresh with applies=false preserves ownership. Submit each tick and end explicitly. |
| spreadEC | Copy the source target's Electro-Charged owner onto another target and attempt a tick there. |
| core, rupture, detonate | Allocate a unique core ID. Ordinary rupture uses creator stats. Detonation consumes that core and uses the Pyro or Electro applier's stats. Bountiful rupture timing is explicit. |

A shared five-core pool ruptures the oldest core on overflow. Ordinary expiry is six seconds. Explicit ruptures at that timestamp replace automatic ones. Spent or unknown core IDs are rejected. Damage suppression keeps a trace entry with zero damage. The manual model uses rolling half-second windows per owner, family and target, with one Overloaded or two Bloom-family, Swirl, Shatter or Superconduct instances. Electro-Charged allows one per target across owners. Burning uses the supplied tick list.

The application adds a separate Overloaded packet for Hu Tao's infused attack on Electro and shows its combined average. The standalone calculator previews one event at a time. The event API does not infer gauge, hitlag, spatial spread, incoming self-damage or an automatic rotation. One invocation uses a common resistance profile and supplied owner stat snapshots. Supply confirmed victim events and qualifying applications, not every hit indiscriminately.

## Crystallize

Geo onto Pyro, Hydro, Electro or Cryo normally creates a shard rather than a damage packet. Use the triggering Geo unit's level and EM, and the receiving unit's shield strength. [Crystallize table](https://genshin-impact.fandom.com/wiki/Crystallize) · [KQM shield mechanics](https://library.keqingmains.com/combat-mechanics/damage/shields).

~~~text
shield HP = crystal lookup(level) × (1 + 4.44 × EM / (1400 + EM))
effective absorption = shield HP × (1 + shield strength) × matching factor
~~~

At level 90 the base is about 1851.0603. Use 2.5 for matching incoming elemental damage and 1 otherwise. Do not add independent shields as consecutive health pools. A Lunar-Crystallize event has its own rules.
