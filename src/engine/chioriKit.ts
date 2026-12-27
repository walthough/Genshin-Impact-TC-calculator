import {
  ageField,
  countField,
  standardAttacks,
  talentHit,
  within,
  type CombatAdapter,
  type Fact,
  type Packet,
} from "./characterCombatDefinition";

const attacks = standardAttacks([[1], [2], [3, 4], [5]], 9);
export default {
  stats: ["atk", "def"],
  actions: {
    ...attacks.actions,
    charged: { label: "Charged double slash" },
    skill: { label: "Fluttering Hasode" },
    doll: { label: "Tamoto strikes on target" },
    trigger: { label: "Active character attack hits (A1 and C4)" },
    burst: { label: "Hiyoku: Twin Blades" },
    kinu: { label: "C2 Kinu first hit on a nearby target" },
  },
  fields: {
    geoAlly: countField("Other Geo party member (0 or 1)", 0, 1),
    skillAge: ageField("Time since dash ended"),
    constructAge: ageField("Latest Geo Construct creation"),
    extraAge: ageField("Extra Tamoto summoned by a construct"),
    follow: countField("Follow-up (0 none, 1 Tapestry, 2 Tailoring)", 0, 2),
    followAge: ageField("Time since follow-up"),
    coordinated: countField("Previous coordinated attacks this Tapestry", 0, 2),
    lastCoord: ageField("Previous coordinated attack"),
    priorWindow: ageField("Previous C4 activation at start of this follow-up"),
    kinuCount: countField("C4 dolls used this window", 0, 3),
    lastKinu: ageField("Previous C4 summon"),
    burstAge: ageField("Time since Burst"),
    summons: countField("Earlier C2 summons before selected doll", 0, 3),
  },
  evaluate(kit, action, s) {
    const n = kit.talent("combat1").parameters,
      e = kit.talent("combat2").parameters,
      q = kit.talent("combat3").parameters;
    const facts: Fact[] = [];

    const dash = action === "skill" ? 0 : s.skillAge;
    const second = kit.has(1) && s.geoAlly;
    const follow =
      kit.talent("passive1").unlocked && s.followAge >= 0 && s.follow;
    const infusion = follow === 2 && s.followAge < 5;
    const element = infusion ? "Geo" : "Physical";
    const packets: Packet[] = attacks.packets(action, n, element);
    const mixed = (
      label: string,
      atk: number,
      def: number,
      kind: "burst" | "skill" = "skill",
    ) =>
      packets.push({
        ...talentHit(label, kind, "Geo", atk),
        additionalScaling: [{ stat: "def", coefficient: def }],
      });
    const kinu = (source: string) =>
      mixed(source + " Kinu", 1.7 * e.param1, 1.7 * e.param2);
    if (kit.has(6) && action.startsWith("n"))
      for (const p of packets)
        p.additionalScaling = [{ stat: "def", coefficient: 2.35 }];
    if (action === "charged") {
      packets.push(
        talentHit("First cut", "charged", element, n.param6),
        talentHit("Second cut", "charged", element, n.param7),
      );
      facts.push({ label: "Stamina cost", value: n.param8 });
    }
    if (action === "skill") mixed("Upward sweep", e.param5, e.param6);
    if (action === "doll") {
      if (dash >= 0 && dash < e.param3) mixed("Tamoto", e.param1, e.param2);
      const extra = second ? dash : s.extraAge;
      if (extra >= 0 && extra < e.param3)
        mixed("Additional Tamoto", e.param1, e.param2);
    }
    if (action === "trigger" && follow && s.followAge < 8) {
      if (
        follow === 1 &&
        s.coordinated < 2 &&
        (s.lastCoord < 0 || s.lastCoord >= 2)
      )
        mixed("Coordinated attack", e.param5, e.param6);
      if (
        kit.has(4) &&
        (s.priorWindow < 0 || s.priorWindow >= 15) &&
        s.kinuCount < 3 &&
        (s.lastKinu < 0 || s.lastKinu >= 1)
      )
        kinu("C4");
    }
    if (action === "burst") {
      mixed("Twin Blades", q.param1, q.param2, "burst");
      facts.push(
        { label: "Burst cooldown", value: q.param3, unit: "s" },
        { label: "Energy cost", value: q.param4 },
      );
    }
    if (
      action === "kinu" &&
      kit.has(2) &&
      s.summons < 3 &&
      // The last doll can still attack after the summon window closes.
      within(s.burstAge - 3 * (1 + s.summons), 3)
    )
      kinu("C2");
    facts.push(
      {
        label: "Skill cooldown after selected follow-up",
        value: e.param7 - (follow && kit.has(6) ? 12 : 0),
        unit: "s",
      },
      { label: "Tamoto interval", value: e.param4, unit: "s" },
      { label: "Additional Tamoto AoE", value: kit.has(1) ? 50 : 0, unit: "%" },
    );
    const age = [s.constructAge, second ? dash : -1].filter((a) => a >= 0);
    return {
      packets,
      facts,
      buffs: [
        kit.buff("passive2", {
          id: "finishing-touch",
          target: "self",
          element: "Geo",
          duration: 20,
          events: age.length ? [{ time: -Math.min(...age) }] : [],
          effect: () => ({ modifiers: { extraBonus: 0.2 } }),
        }),
      ],
    };
  },
} satisfies CombatAdapter;
