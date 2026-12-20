import {
  ageField,
  countField,
  standardAttacks,
  talentHit,
  type CombatAdapter,
  type Fact,
  type Element,
} from "./characterCombatDefinition";

const attacks = standardAttacks([[1], [2], [3, 3], [4]], 8);
const common = {
  ...attacks.actions,
  charged: { label: "Charged double slash" },
};
export function manekinCombat(
  element?: Exclude<Element, "Physical">,
): CombatAdapter {
  return {
    stats: ["atk"],
    actions: element
      ? {
          ...common,
          skill: { label: "Punishing Barrage" },
          burst: { label: "No Entry" },
          entry: { label: "Opponent enters Restricted Area" },
          leave: { label: "Leave field" },
          recover: { label: "Combat Readiness tick" },
        }
      : common,
    fields: element
      ? {
          skillAge: ageField("Punishing Barrage age"),
          burstAge: ageField("Restricted Area age"),
          lastEntry: ageField("Last successful trespass hit in this area"),
          swapped: countField("Left field since entered casts (0 or 1)", 0, 1),
          energy: { label: "Energy before tick", initial: 0, min: 0, max: 60 },
          offSeconds: {
            label: "Continuous time off field (s)",
            initial: 0,
            min: 0,
          },
        }
      : {},
    evaluate(kit, action, s) {
      const n = kit.talent("combat1").parameters;
      const e = element ? kit.talent("combat2").parameters : undefined;
      const type =
        element && e && !s.swapped && s.skillAge >= 0 && s.skillAge < e.param2
          ? element
          : "Physical";
      const packets = attacks.packets(action, n, type);
      const facts: Fact[] = [];
      if (action === "charged") {
        packets.push(
          talentHit("First slash", "charged", type, n.param5),
          talentHit("Second slash", "charged", type, n.param6),
        );
        facts.push({ label: "Stamina cost", value: n.param7 });
      }
      if (!element || !e) return { packets, facts };
      const q = kit.talent("combat3").parameters;
      const area = !s.swapped && s.burstAge >= 0 && s.burstAge < q.param3;
      if (action === "skill") {
        packets.push(
          talentHit("Punishing Barrage", "skill", element, e.param1),
        );
        facts.push(
          { label: "Conversion duration", value: e.param2, unit: "s" },
          { label: "Skill cooldown", value: e.param3, unit: "s" },
        );
      }
      if (action === "burst") {
        packets.push(talentHit("Area summon", "burst", element, q.param1));
        facts.push(
          { label: "Area duration", value: q.param3, unit: "s" },
          { label: "Burst cooldown", value: q.param4, unit: "s" },
          { label: "Energy cost", value: q.param5 },
        );
      }
      if (action === "entry" && area && (s.lastEntry < 0 || s.lastEntry >= 0.5))
        packets.push(talentHit("Trespass", "burst", element, q.param2));
      if (action === "leave" && area && kit.talent("passive1").unlocked)
        packets.push(talentHit("Battlelines Redrawn", "proc", element, 2));
      if (action === "recover") {
        const ticks = kit.talent("passive2").unlocked
          ? Math.min(
              Math.floor(s.offSeconds),
              Math.max(0, Math.ceil((q.param5 * 0.3 - s.energy) / 2)),
            )
          : 0;
        facts.push(
          { label: "Energy restored", value: 2 * ticks },
          { label: "Final energy", value: s.energy + 2 * ticks },
        );
      }
      return { packets, facts, onField: action !== "recover" };
    },
  };
}
