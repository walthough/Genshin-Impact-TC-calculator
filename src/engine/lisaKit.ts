import {
  ageField,
  countField,
  standardAttacks,
  talentHit,
  type CombatAdapter,
  type Fact,
  type Packet,
} from "./characterCombatDefinition";

const attacks = standardAttacks(4, 7);

const lisaCombat: CombatAdapter = {
  stats: ["atk", "baseDef", "def"],
  actions: {
    ...attacks.actions,
    charged: { label: "Charged attack" },
    tap: { label: "Violet Arc tap" },
    channel: { label: "Channel Violet Arc" },
    hold: { label: "Release Violet Arc hold" },
    summon: { label: "Summon Lightning Rose" },
    discharge: { label: "Lightning Rose discharge" },
    swap: { label: "Switch to Lisa" },
  },
  fields: {
    stack1Age: ageField("Age of Conductive stack 1"),
    stack2Age: ageField("Age of Conductive stack 2"),
    stack3Age: ageField("Age of Conductive stack 3"),
    tapStacks: countField(
      "Conductive stacks applied to target by this tap",
      1,
      3,
    ),
    holdTargets: countField("Opponents hit by Violet Arc hold", 1),
    collected: countField(
      "Lisa collects the C1 particle on field (0 or 1)",
      1,
      1,
    ),
    roseAge: ageField("Age of Lightning Rose summon"),
    bolts: countField("Bolts hitting this opponent on this discharge", 1, 3),
    previousBoltAge: ageField(
      "Age of last successful bolt hit on this opponent",
    ),
    switchAge: ageField("Age of last C6 pulse in combat"),
    nearby: countField("Target is within C6 range (0 or 1)", 1, 1),
    inCombat: countField("Lisa switches in during combat (0 or 1)", 1, 1),
  },
  evaluate(kit, action, s) {
    const n = kit.talent("combat1").parameters;
    const e = kit.talent("combat2").parameters;
    const q = kit.talent("combat3").parameters;
    const conductive = [s.stack1Age, s.stack2Age, s.stack3Age].filter(
      (age) => age >= 0 && age < 15,
    ).length;
    const buffs = [
      kit.buff("passive2", {
        id: "lisa-static-electricity",
        target: "team",
        duration: 10,
        events: s.previousBoltAge >= 0 ? [{ time: -s.previousBoltAge }] : [],
        effect: () => ({ modifiers: { defReduction: 0.15 } }),
      }),
    ];
    const packets: Packet[] = [];
    const facts: Fact[] = [];
    packets.push(...attacks.packets(action, n, "Electro"));
    if (action === "charged" || action === "tap") {
      const charged = action === "charged";
      const applied = charged
        ? Number(kit.talent("passive1").unlocked)
        : s.tapStacks;
      if (charged || applied > 0) {
        packets.push(
          talentHit(
            charged ? "Charged lightning" : "Violet Arc orb",
            charged ? "charged" : "skill",
            "Electro",
            charged ? n.param5 : e.param6,
          ),
        );
      }
      facts.push(
        {
          label: "Conductive stacks after hit",
          value: Math.min(3, conductive + applied),
        },
        {
          label: "Duration of newly applied stacks",
          value: applied ? 15 : 0,
          unit: "s",
        },
        charged
          ? { label: "Stamina cost", value: n.param6 }
          : { label: "Tap cooldown", value: e.param7, unit: "s" },
      );
    }
    if (action === "channel") {
      facts.push(
        {
          label: "Lisa DEF while channeling",
          value: s.def + (kit.has(2) ? s.baseDef * 0.25 : 0),
        },
        {
          label: "Extra interruption resistance while channeling",
          value: kit.has(2) ? "Yes" : "No",
        },
      );
    }
    if (action === "hold") {
      if (s.holdTargets)
        packets.push(
          talentHit(
            "Violet Arc lightning",
            "skill",
            "Electro",
            e["param" + (1 + conductive)],
          ),
        );
      facts.push(
        {
          label: "Conductive stacks consumed on target",
          value: s.holdTargets ? conductive : 0,
        },
        { label: "Hold cooldown", value: e.param5, unit: "s" },
        { label: "Electro particles", value: s.holdTargets ? 5 : 0 },
        {
          label: "Direct energy for Lisa from C1",
          value:
            kit.has(1) && s.collected ? Math.min(10, 2 * s.holdTargets) : 0,
        },
      );
    }
    if (action === "summon") {
      packets.push(talentHit("Lightning Rose summon", "burst", "Electro", 0.1));
      facts.push(
        { label: "Burst duration", value: q.param2, unit: "s" },
        { label: "Burst cooldown", value: q.param3, unit: "s" },
        { label: "Burst energy cost", value: q.param4 },
      );
    }
    if (action === "discharge" && s.roseAge >= 0 && s.roseAge < q.param2) {
      for (
        let bolt = 1;
        bolt <= Math.min(s.bolts, kit.has(4) ? 3 : 1);
        bolt++
      ) {
        packets.push(
          talentHit(
            "Lightning Rose bolt " + bolt,
            "burst",
            "Electro",
            q.param1,
          ),
        );
      }
      if (packets.length && kit.talent("passive2").unlocked) {
        facts.push({
          label: "DEF reduction applied or refreshed after hit",
          value: 15,
          unit: "%",
        });
      }
    }
    if (action === "swap") {
      const pulse =
        kit.has(6) &&
        s.nearby &&
        (!s.inCombat || s.switchAge < 0 || s.switchAge >= 5);
      facts.push({
        label: "Conductive stacks after switch",
        value: pulse ? 3 : conductive,
      });
    }
    return { packets, buffs, facts };
  },
};

export default lisaCombat;
