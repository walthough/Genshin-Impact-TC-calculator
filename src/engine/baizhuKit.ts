import { recipientDamage, recipientFields } from "./dendroRecipient";
import {
  ageField,
  countField,
  standardAttacks,
  talentHit,
  within,
  type CombatAdapter,
  type Fact,
} from "./characterCombatDefinition";
const attacks = standardAttacks([[1], [2], [3, 3], [4]], 7);
export default {
  stats: ["atk", "hp", "healingBonus"],
  actions: {
    ...attacks.actions,
    charged: { label: "Charged attack" },
    skill: { label: "Gossamer Sprite and return" },
    splice: { label: "Active character hits an opponent" },
    burst: { label: "Holistic Revivification" },
    pulse: { label: "Scheduled shield generation" },
    break: { label: "Shield shatters" },
    expiry: { label: "Shield expires" },
    lunar: { label: "Selected character’s Lunar-Bloom hit" },
    harvest: { label: "Gather healing item" },
  },
  fields: {
    activeHp: {
      label: "Active character HP (%)",
      initial: 100,
      min: 0,
      max: 100,
    },
    hits: countField("Sprite contacts before return", 3, 3),
    previous: ageField("Since Splice"),
    burstAge: ageField("Since Burst"),
    pulse: countField("Scheduled shield number after cast", 1, 5),
    shield: ageField("Age of intact shield before event"),
    ...recipientFields,
    favor: ageField("Since selected character’s last shield heal"),
  },
  evaluate(kit, action, s) {
    const n = kit.talent("combat1").parameters,
      e = kit.talent("combat2").parameters,
      q = kit.talent("combat3").parameters;
    const packets = attacks.packets(action, n, "Dendro"),
      facts: Fact[] = [];
    const a1 = kit.talent("passive1").unlocked,
      low = s.activeHp < 50;
    const healing = 1 + s.healingBonus / 100 + (a1 && low ? 0.2 : 0);
    if (action === "charged") {
      packets.push(talentHit("Charged attack", "charged", "Dendro", n.param5));
      facts.push({ label: "Stamina cost", value: n.param6 });
    }
    if (action === "harvest")
      facts.push({
        label: "Active recovery",
        value: kit.talent("passive3").unlocked ? 0.025 * s.hp * healing : 0,
      });
    const skill = action === "skill",
      splice = action === "splice" && kit.has(2) && !within(s.previous, 5);
    if (skill || splice) {
      const hits = splice ? 1 : s.hits;
      for (let i = 0; i < hits; i++)
        packets.push(
          talentHit(
            splice ? "Splice" : "Sprite " + (i + 1),
            "skill",
            "Dendro",
            splice ? 2.5 : e.param1,
          ),
        );
      facts.push({
        label: "Healing per party member",
        value: (e.param2 * s.hp + e.param3) * healing * (splice ? 0.2 : 1),
      });
      if (skill)
        facts.push(
          { label: "Charges", value: kit.has(1) ? 2 : 1 },
          { label: "Charge cooldown", value: e.param4, unit: "s" },
        );
    }
    const cast = action === "burst",
      pulse = action === "pulse";
    if (pulse && s.pulse === 0)
      throw RangeError("Use Burst for the first shield");
    const age = cast ? 0 : pulse ? s.pulse * q.param4 : s.burstAge;
    if (cast)
      facts.push(
        { label: "Duration", value: q.param8, unit: "s" },
        { label: "Cooldown", value: q.param9, unit: "s" },
        { label: "Energy cost", value: q.param10 },
      );
    if (pulse) facts.push({ label: "Time since Burst", value: age, unit: "s" });
    const generate =
      cast ||
      (pulse && age < q.param8) ||
      (kit.has(6) && (splice || (skill && s.hits > 0)));
    const intact = within(s.shield, q.param3);
    const release =
      ((generate || action === "break") && intact) ||
      ((action === "expiry" || generate) && s.shield === q.param3);
    if (generate) {
      const shield = q.param1 * s.hp + q.param2;
      facts.push(
        { label: "Shield absorption", value: shield },
        { label: "Against Dendro", value: 2.5 * shield },
        { label: "Shield duration", value: q.param3, unit: "s" },
      );
    }
    if (release) {
      packets.push({
        ...talentHit("Spiritvein", "burst", "Dendro", q.param7),
        additionalScaling: kit.has(6)
          ? [{ stat: "hp", coefficient: 0.08 }]
          : [],
      });
      facts.push({
        label: "Active shield healing",
        value: (q.param5 * s.hp + q.param6) * healing,
      });
    }
    const units =
      kit.talent("passive2").unlocked && (release || within(s.favor, 6))
        ? Math.min(s.hp / 1000, 50)
        : 0;
    const share = within(age, 15) && kit.has(4) ? 80 : 0;
    facts.push(
      { label: "Party EM bonus", value: share },
      {
        label: "Burning, Bloom, Hyperbloom and Burgeon bonus",
        value: 2 * units,
        unit: "%",
      },
      { label: "Lunar-Bloom bonus", value: 0.7 * units, unit: "%" },
      { label: "Aggravate and Spread bonus", value: 0.8 * units, unit: "%" },
    );
    return {
      standaloneReactionFacts: recipientDamage(s, action, false, units),
      packets,
      facts,
      buffs: [
        kit.buff("passive1", {
          id: "five-fortunes",
          target: "self",
          element: "Dendro",
          when: () => !low,
          effect: () => ({ modifiers: { extraBonus: 0.25 } }),
        }),
        kit.buff(4, {
          id: "perception",
          target: "team",
          effect: () => ({ stats: { em: share } }),
        }),
        kit.buff("passive2", {
          id: "favor",
          target: "team",
          recipient: "recipient",
          duration: 6,
          events: release ? [{ time: 0 }] : s.favor >= 0 ? [{ time: -s.favor }] : [],
          effect: () => ({
            directBonuses: { "Lunar-Bloom": 0.007 * units },
            reactionBonuses: {
              Burning: 0.02 * units,
              Bloom: 0.02 * units,
              Hyperbloom: 0.02 * units,
              Burgeon: 0.02 * units,
              Aggravate: 0.008 * units,
              Spread: 0.008 * units,
            },
          }),
        }),
      ],
    };
  },
} satisfies CombatAdapter;
