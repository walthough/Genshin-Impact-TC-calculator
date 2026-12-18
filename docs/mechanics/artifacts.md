# Artifact inputs · game data 7.2

[Stat calculator](../../src/engine/artifacts.ts) · [Set catalog](../../src/engine/sets.ts) · [Artifact tests](../../src/engine/artifacts.test.ts) · [Set tests](../../src/engine/sets.test.ts)

The 7.2 SQLite archive has no artifact or reliquary tables. The local catalog matches the 63 names in [KQM's equipment library](https://library.keqingmains.com/equipment/artifacts). Main stats use published max-level values at the precision in [GachaData](https://gacha-data.com/genshin-impact/artifact_main_stats/) and the [scaling table](https://genshin-impact.fandom.com/wiki/Artifact/Scaling). Internal percentage values are fractions. In-game totals may differ slightly with hidden precision.

## Input methods

- With artifacts disabled, the reference hit is unchanged. Manual bonuses still work and add to any equipped gear.
- KQMS mode uses the [KQM Calculation Standard](https://compendium.keqingmains.com/) average five-star rolls. Each of ten substats gets two fixed rolls. Each substat can receive at most two assigned rolls for each piece with a different main stat. Flat ATK and ATK% are distinct. With n four-star pieces, the assignable budget is 20 − 2n and all roll values are multiplied by (5 − 0.2n) / 5. Main stats use actual rarity values. This models manual distribution and does not certify an optimal allocation.
- Custom mode removes the fixed rolls, retains the same total budget, and caps a stat at six rolls per eligible five-star piece or five per eligible four-star piece. Aggregate allocations do not prove the existence of five individual pieces.
- Individual mode accepts up to four manually supplied substats per piece. It excludes the main stat. Use three-, four- or five-star pieces at maximum level. Inputs are measured totals. Exact roll tiers and item attainability are not checked.

Changing main stats removes conflicting substats and returns excess rolls. If rarity reduces the budget, earlier rows keep their rolls first. The ER target compares the complete build, including manual bonuses and modeled set effects. Neither ER status nor partial rolls prevent previews. Each input method retains its own configuration until reset or reload.

## Set coverage

Assign a set per slot. The four Prayer sets are restricted to circlets. Adventurer, Lucky Dog and Traveling Doctor require individual mode. Five matching pieces activate each applicable threshold once. Two independent pairs can both contribute. The artifact totals table excludes set bonuses, which are resolved through the buff system.

The [set evaluator](../../src/engine/setEffects.ts) covers the four circlets and both thresholds of the other 59 sets. See the [effect tests](../../src/engine/setEffects.test.ts) and [KQM evidence](https://library.keqingmains.com/evidence/equipment/artifacts) for examples of stack refresh, cooldowns and trigger ordering.

## Working with a single hit

The editor evaluates Hu Tao's first normal attack. Skill level and elapsed time determine the current cast and infusion. Current HP, target aura and weapon come from the hit. Enter other qualifying events in seconds before impact, then press Enter or leave the field. For example, entering 1, 2, 5 for Marechaussee Hunter gives two stacks and 24% CRIT Rate. The five-second stack has expired. Enter any HP loss from casting the skill yourself. Only include completed events, including any earlier event at the same timestamp. Unchecked conditions and empty histories represent no trigger.

- Cooldowns filter attempts from oldest to newest. A duration ends exactly at its boundary. Crimson Witch and Pale Flame refresh the group. Long Night's Oath tracks three separate cooldowns. Shimenawa checks energy at cast and locks out recasts for ten seconds.
- Echoes reports the chance for the next eligible roll. Choose the proc outcome for this hit. A guaranteed roll applies automatically. The added base damage uses final ATK. It does not increase Overloaded.
- Healing records include overflow. For Song, supply the healing and hit count for the latest completed record. Clam reports its separate Physical packet in the interval from 3 to 3.5 seconds after foam creation. It bypasses DEF and uses the specified Physical RES. Do not sum repeated previews of the same packet.
- Enter qualifying off-field ticks for Husk and the starting bonus and current uninterrupted combat interval for Reverie. For target debuffs and reaction buffs enter events matching the selected element. Party eligibility, shield state, Witch's Homework, Moonsign and resource history are supplied assumptions.

## Engine use and limits

Call equipmentEffects for the recipient and damage element, passing the attack kind, weapon, total ER for Emblem and other relevant hit facts. Select ally for another character receiving the wearer's effects. Use a single history for each non-stacking team effect. The evaluator reports energy, healing, shields, resistance, cooldown and speed changes separately. It does not simulate rotations, verify the feasibility of histories, or mutate later HP and energy.

The direct and contributor Lunar and Stellar APIs accept setEffects per participant alongside pre-set stats. They use EM, CRIT, applicable reaction bonuses and matching RES reduction. The standalone reaction panels still use independent inputs. The normal-hit editor does not simulate another character's attacks or automatically populate a team.
