# Weapon effects

The [weapon engine](../../src/engine/weapons.ts) resolves all five classes using the local 7.2 archive, including prerelease and quest entries. The [passive rules](../../src/engine/weaponRules.ts) use the archive descriptions and per-rank parameters. Secondary references include KQM's [weapon evidence](https://library.keqingmains.com/evidence/equipment/weapons), [bows](https://library.keqingmains.com/equipment/weapons/bows), [catalysts](https://library.keqingmains.com/equipment/weapons/catalysts), [claymores](https://library.keqingmains.com/equipment/weapons/claymores), [swords](https://library.keqingmains.com/equipment/weapons/swords) and [polearms](https://library.keqingmains.com/equipment/weapons/polearms).

| Class | Records | Passives | Refinement rows |
| --- | ---: | ---: | ---: |
| Bow | 50 | 48 | 236 |
| Catalyst | 56 | 54 | 270 |
| Claymore | 45 | 43 | 215 |
| Sword | 62 | 60 | 280 |
| Polearm | 43 | 41 | 205 |
| Total | 256 | 246 | 1,206 |

The three records marked unobtainable_archive_entry have no passive definitions and are excluded. Ten weapons have no passive and six have a single fixed refinement. Rank is one-based. Level index is zero-based in the ordered level and ascension pairs. Percentage tables such as Mistsplitter retain all tiers. Exaiphanes Blade gains its resonance mechanic from R2 and the exporter restores the fixed 8s and 5s timers absent from its later parameter arrays.

## Evaluating other characters

The browser currently models Hu Tao and loads only polearm data. Other character adapters can call the full engine directly. This example evaluates a charged shot with three prior distinct Polar Star triggers.

```ts
import { weapons, weaponEffect, weaponHit } from "./src/engine/weapons"

const bow = weapons.find(w => w.slug === "polarstar")!
const index = bow.levels.length - 1
const character = { characterAtk: 300, hp: 13000, def: 750, critRate: .05, critDamage: .5 }
const effect = weaponEffect(bow.slug, 2, index, {
  kind: "charged", element: "Hydro", ownerElement: "Hydro",
  baseAtk: character.characterAtk + bow.levels[index].base_atk
}, { normal: [3], skill: [2], burst: [1] })
const result = weaponHit(effect, character, {
  level: 90, enemyLevel: 100, talent: 1.5, resistance: .1
})
```

Supply pre-weapon stats. Use the actual hit element and owner element for infused attacks. The returned fields describe applicable inputs for this snapshot. Value and flag fields use a single number in an array. Event histories contain seconds before impact. Pass prior qualifying events only. Hit counters, random songs, shield state, energy, movement bonus fractions, platform and party composition are manual assumptions. The engine does not simulate rotations or infer whether event histories are attainable.

Use the allies option of weaponHit for other wielders' effects. Each entry supplies an effect and, for stat-based shares, the donor's scaledTeam amount. Set switchedToRecipient for Thrilling Tales. Shared Millennial Movement attributes use the strongest applicable value. Stackable EM and stat transfers add per source. Only supply buffs applicable to the selected recipient and element. For reactions, pass the recipient's weaponEffect and partyWeapons from the hit's party result. Key of Khaj-Nisut requires final maxHp for its EM conversion. Avoid adding the same weapon stats manually.

The generic hit helper evaluates one ATK-based attack. It reports extra Physical hits separately and weights them by proc probability and the assumed number of hits on the target. For other talent scalings use the stat and modifier outputs with the conventional damage engine. Healing, resource changes, speed, cooldowns and party effects are reported as amounts or rates. They do not update a later event automatically. Timed proc hits use the supplied snapshot. These rules are tested against the archive and fixed examples, without independent in-game verification of every interaction.

[Cross-class regression tests](../../src/engine/armory.test.ts) exercise all rank and level endpoints, activation examples, cooldowns, party effects, and reaction scope.

## Hu Tao editor

Select the polearm, level including ascension, and rank. The two polearms without passives use a single unrefinable option. Rank parameters come directly from weapon_refinement_parameter. The exporter normalizes integer strings with a trailing decimal point for Ballad of the Fjords. The editor clears event assumptions when changing weapons.

Enter prior qualifying events as seconds before this hit, separated by commas. Press Enter or leave the field to apply them. Include the current skill only through Guide to Afterlife. Leave other histories empty for a fresh encounter. A zero is an earlier event at the same timestamp. The engine sorts events before filtering cooldowns. Buff windows expire at their exact duration. Blackcliff stacks expire independently. Jade Spear refreshes the group.

## Damage and resources

- Homa increases HP before the skill snapshot. Its extra conversion requires strictly less than half HP. Scarlet Sands reads EM. Engulfing reads ER above 100% including its own Burst buff. These conversions read pre-conversion stats.
- Weapon procs use their own Physical hit, including Physical bonuses and separate CRIT averaging. The displayed expected contribution multiplies average proc damage by the trigger probability. The preview assumes the same enemy, resistance input, and impact conditions for both hits. Delays, extra targets and follow-up events are outside the preview.
- Supply weaponEffect for the relevant owner in the transformative and advanced APIs, with pre-weapon stats. Use partyWeapons for a teammate receiving Fractured Halo. The standalone reaction panels have independent inputs.
- Utility totals summarize the supplied timeline. Enter successful Favonius triggers, actual Bond of Life and party facts manually. Energy changes assume enough energy to pay costs and room to receive gains. No automatic rotation, particle distribution or team state simulation runs here.

[Regression tests](../../src/engine/weapons.test.ts) exercise all legal ranks and both level extremes.
