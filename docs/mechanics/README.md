# Player damage reference · Genshin Impact 7.2

Reviewed 18 December 2026 for the local 7.2 archive. This is a specification for player attacks and reaction events against an enemy. It covers the general damage families, including the three Lunar and two Stellar reactions identified in this archive. It does not certify every kit, enemy script or environmental hazard. Use [the source audit and checks](validation.md) before implementing a family.

- [Ordinary hits and shared multipliers](#ordinary-hits)
- [Classic reactions, secondary Swirls and shields](reactions.md)
- [Lunar and Stellar damage, contributor ranking and field states](advanced.md)
- [Source reconciliation, examples and validation status](validation.md)

## Choose the event first

| Event | Starting quantity | Ordinary DMG bonus and DEF | CRIT | Target RES |
| --- | --- | --- | --- | --- |
| Talent or ordinary proc | Talent terms and eligible flat additions | Both | Normally yes | Hit element or Physical |
| Vaporize or Melt on a talent | Same hit, amplified | Both | Same roll | Hit element |
| Aggravate or Spread on a talent | Added to hit base | Both | Same roll | Electro or Dendro |
| Transformative | Owner level table | Neither | Only by explicit rule | Reaction damage type |
| Direct Lunar or Stellar | Tagged talent scaling | Neither | Yes | Actual damage type |
| Contributor-based Lunar or Stellar | Individual level tables | Neither | Per contributor | Actual damage type |
| Freeze, Quicken, ordinary Crystallize | State or shield | Neither | None | No damage packet |

One action may produce several events. An Electro attack detonating a core can produce a talent hit and a Hyperbloom projectile. An amplified hit is one hit. An independent weapon proc is a new hit with its own tags and eligibility. Never multiply every event by the attacker's entire buff list.

## Ordinary hits

Sources: [KQM equations and examples](https://library.keqingmains.com/combat-mechanics/damage/damage-formula), [HoYoWiki damage reference](https://wiki.hoyolab.com/pc/genshin/entry/5654), [community damage tables](https://genshin-impact.fandom.com/wiki/Damage).

Use fractions for percentages, raw points for EM and positive integer levels. Preserve input precision until display. Use the actual ascension stage at a level boundary. A 150% talent coefficient is 1.5. A 15% bonus is 0.15.

~~~text
ATK = (character base ATK + weapon base ATK) × (1 + ATK%) + flat ATK
HP  = character base HP  × (1 + HP%)  + flat HP
DEF = character base DEF × (1 + DEF%) + flat DEF
EM  = sum of eligible EM points after conversions

T = sum over terms (source stat × talent coefficient × eligible base multiplier)
B = T + eligible additive base bonuses + additive reaction
D = B × (1 + sum of eligible DMG bonuses − target DMG reduction)
      × elevation factor × CRIT factor × enemy DEF factor × RES factor × amplification
~~~

Include fixed talent constants once at their specified stage. Evaluate each term independently for mixed scaling. A buff based on another unit's stat must use that unit's eligible value and cap. Distinguish a talent coefficient change, a multiplicative base modifier, a Shenhe-style flat addition, a bonus like Pyro DMG and an explicit elevation. They act at different stages. Default additional amounts to zero and absent multipliers to one. Use elevation only for explicitly eligible events, e.g. a single 12% elevation gives 1.12. Resolve multiple sources from their stacking text before passing the final factor. Never assume a bonus affects its own conversion input.

### Shared factors

~~~text
CRIT factor    = 1 (non-crit) or 1 + CD (crit)
Expected CRIT  = 1 + clamp(CR, 0, 1) × CD
a              = attacker level + 100
e              = enemy level + 100
Enemy DEF      = a / (a + e × (1 − reduction) × (1 − ignore))
r              = target resistance to this damage type after buffs and reductions
RES(r)         = 1 − r/2      for r < 0
                 1 − r        for 0 ≤ r < 0.75
                 1/(1 + 4r)   for r ≥ 0.75
~~~

The DEF expression assumes ordinary enemy base DEF. Combine applicable DEF changes first, observing the [90% reduction limit](https://genshin-impact.fandom.com/wiki/DEF). Keep attacker-specific ignore separate. For 90 versus 100, 30% reduction and 20% ignore give 190 / 302. A 40-point RES reduction against 10% gives −30% and a 1.15 multiplier. An immunity flag or invulnerable phase needs a separate check. Mark effects with fixed CRIT stats or no CRIT explicitly. The expectation above assumes damage does not change with the CRIT outcome except for its multiplier.

### Buffs and timing

Use [KQM snapshot research](https://library.keqingmains.com/combat-mechanics/snapshot-and-dynamic) and [application ICD](https://library.keqingmains.com/combat-mechanics/internal-cooldown). Each effect needs a source, recipient, event filter, duration, stacks, cap, consumption, refresh policy and evaluation time. Record snapshot values when the ability captures them. Re-evaluate dynamic modifiers and target debuffs at their applicable time. A snapshotting talent does not automatically snapshot transformative EM. Separate the time a reaction takes ownership of a delayed event from the time its parent ability was cast.

A registered hit, an elemental application, a reaction trigger and an allowed damage instance are distinct. Standard application ICD often uses a three-hit or 2.5-second rule, with ability-specific groups and exceptions. Do not apply it globally. In manual mode request actual hit, reaction and landed tick counts per target. Split rows when buffs, owners or eligibility change. Sum expected event damage and divide by elapsed rotation seconds. Record assumptions about enemy count, aura uptime and hit timing.

### Reference hit

Hu Tao N1, C0, skill off, talent 10, level 90, White Tassel 90 R5, no artifacts or teammates, level 100 target, 10% Physical RES. The local archive provides the following inputs.

~~~text
ATK = 106.4343801 + 401.2935898
Non-crit = ATK × 0.836496 × 1.48 × (190/390) × 0.90 = 275.60568774
CR = 0.05 + 0.234294       CD = 0.50 + 0.384
Crit = 519.24111570        Expected = 344.86977810
~~~

The [current test](../../src/engine/damage.test.ts) checks these values. The [engine](../../src/engine/damage.ts) implements the conventional stages above. See [conventional regression tests](../../src/engine/conventional.test.ts).

### Calling the conventional engine

Use calculateConventionalHit for an array of resolved scaling terms. Supply a stat label, its value, the coefficient as a fraction and an optional full base multiplier per term. For a fixed amount inside the scaled talent, use a fixed term with coefficient 1. Use flatBonus for an addition after all terms. The single-ATK calculateHit entry point delegates to the same evaluator.

Percent bonuses, reductions, DEF ignore and elevation use fractions. The engine floors the net DMG bonus multiplier at zero, caps DEF reduction at 0.9 and accepts DEF ignore from zero through one. Pass resistance before resReduction. For a non-critting event use canCrit=false. The critical and average outputs then equal normal damage. Supply reaction inputs for [amplifying and additive reactions](reactions.md), or pass precomputed additiveReaction in damage points or amplification as a full factor. Combining the input forms raises an error.

The calculator offers manual modifiers for Hu Tao's first hit. They are hypothetical inputs, with no automatic check that a particular buff can affect that hit.

### Implemented stat pass

[Stat engine](../../src/engine/stats.ts) · [Tests](../../src/engine/stats.test.ts)

The engine keeps each stat source and reports base, pre-conversion and final values. ATK, HP and DEF percentages scale only the corresponding base. EM starts at zero and ER at 1. CRIT Rate stays uncapped until the hit calculation. UI percentage inputs are divided by 100 at the build boundary.

For each independent conversion, apply max(0, pre-conversion value − threshold) × rate, then enforce any fixed or base-relative limit. Add all contributions to their destinations. This pass assumes simultaneous conversions. Effects requiring explicit dependencies, other party members or historical snapshots need separate handling.

Hu Tao's combat2 param2 in the 7.2 archive gives 0.06256 at level 10. For the reference build that adds 15552.3066196 × 0.06256 ATK, limited to 4 × 507.7279699. Use Pyro RES for the infused normal hit. The calculator assumes the entered HP bonuses were present at activation and current HP remains above half.
## Buffs and hit timing

[Resolver](../../src/engine/buffs.ts) · [Integration](../../src/engine/hutao.ts) · [Tests](../../src/engine/buffs.test.ts)

Resolve one actor and hit at a time. Pass only effects from the relevant party and enemy. Each rule has a unique ID, owner, recipient policy, optional element and attack filters, a condition and an effect. Team includes the owner, allies excludes the owner, active follows the on-field actor and self checks the owner. Distinct rule IDs add their applicable stats and additive damage modifiers. Represent repeated applications of one effect with a single rule and a chronological event list. Duplicate IDs are rejected.

- Time is in seconds. Application is inclusive, expiry exclusive. Omitted events mean an application at time zero. An empty list means no applications.
- Each application grants one stack. The default cap is one. Reapplication at cap replaces the oldest stack. Shared timers refresh all existing stacks. Independent timers retain individual expiries. Consumption removes the oldest active stack. Events with equal timestamps execute in list order before the evaluated hit.
- The effect callback receives the live stack count and elapsed time since the newest active application. It computes the total effect, including any stack scaling. The caller supplies trigger and consumption events. No attack automatically spends a charge.
- Snapshot rules use the supplied cast context and dynamic rules use the hit context. Supply the same actor for both. Without a separate cast context all rules use the hit. Keep callbacks pure and pass captured source values for teammate conversions. This does not infer a teammate's build.
- The resolver returns active contributions and reasons for inactivity. Enemy debuffs can be expressed as hit modifiers scoped by the caller to a particular target. Source-specific replacement and exclusivity between different rules require explicit eligibility logic.

### Hu Tao N1 controls

The manual calculator assumes Hu Tao stays on field. Time zero is skill activation. Enter current HP as the percentage at impact, including costs and healing. The skill captures pre-conversion Max HP on entry. Its ATK conversion and infusion end at 9 seconds in this model. Normal attacks evaluate live effects. Static inputs, including Hydro Resonance (+25% HP), apply at both times. The editor does not reconstruct historical HP percentages or infer switches, hitlag or team composition.

Sanguine Rouge grants 33% Pyro DMG at ascension 4 or higher and at most half HP. Yelan's Adapt With Ease assumes the passive is unlocked, starts at 1%, increases by 3.5 percentage points per whole second and caps at 50%. The burst control uses a nominal 15-second window. The two time controls are independent elapsed times at impact. See the local archive's passive descriptions, [Hu Tao guide](https://keqingmains.com/hu-tao/) and [Yelan mechanics](https://library.keqingmains.com/yelan/).

### Single-action previews

In the character reference, Diona’s Total ATK controls attack damage. Her field healing uses Max HP and healing modifiers. Master of Weaponry adds one Normal Attack level once, including for Tartaglia himself. Hu Tao’s build has its own Master of Weaponry selector, independent of the reference.

The character evaluator and equipped Hu Tao evaluator accept an optional final `ActionContext`. Supply hit time in seconds, active actor, target, external buffs and an optional cast time, active actor and HP fraction. Hit HP remains a percentage in the build inputs. An explicit cast overrides the adapter’s cast age for snapshot rules. Hu Tao’s Skill still captures Max HP at Skill entry. Use a common clock when sharing grants. Without a time override, previews use zero and the equipped build uses elapsed Skill time.

Use `grants` for the source’s rules. Rule identity includes owner, source instance, rule ID and recipient. Supply the healed or buffed actor as `recipient` for Baizhu or Sara. Sara defaults to herself and Baizhu to a separate selected recipient. For multiple recipients, include shared rules once and each recipient’s timed rules separately. Timers include the start and exclude the end. Changing active actor does not transfer a grant. Only explicit event histories advance with time. Re-evaluate manual kit conditions for each action.

Each `events` entry records owner, target, damage type and expected damage. `combinedAverage` adds conventional hits and weighted procs to separate reaction damage, including direct Lunar and Stellar packets. A direct packet can also appear in the hit table. Count it once. Amplification and additive damage stay in the triggering hit. Display alternatives and utility values do not contribute. Manual recipient projections use the entered owner stats and bonuses. Do not enter the same effect manually and through a grant. Aura application, ownership, stacking restrictions and cooldown history remain manual.
