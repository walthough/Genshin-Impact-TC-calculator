import {
  ageField,
  countField,
  standardAttacks,
  talentHit,
  within,
  type CombatAdapter,
  type Fact,
} from "./characterCombatDefinition";
const attacks = standardAttacks([[1], [2], [3, 4]], 7);
const priority = ["Pyro", "Hydro", "Electro", "Cryo"];
export default {
  stats: ["atk", "baseAtk"],
  actions: {
    ...attacks.actions,
    charged: { label: "Charged attack" },
    skill: { label: "Cast or end Windfavored" },
    dash: { label: "Accelerate in air" },
    burst: { label: "Five Ceremonial Plays" },
  },
  fields: {
    points: {
      label: "Current Kuugoryoku (0 grounded)",
      initial: 0,
      min: 0,
      max: 120,
    },
    Pyro: countField("Pyro contact", 0, 1),
    Hydro: countField("Hydro contact", 0, 1),
    Electro: countField("Electro contact", 0, 1),
    Cryo: countField("Cryo contact", 0, 1),
    random: countField(
      "C4 choice among remaining elements in priority order",
      1,
      3,
    ),
    energy: ageField("Last Electro refund"),
    failures: countField("Failed rolls since Descent", 0, 7),
    last: ageField("Last Descent check"),
    roll: { label: "Descent roll (%)", initial: 50, min: 0, max: 99.999 },
    ready: countField("Descent ready", 0, 1),
    during: countField("Descent gained during dash", 0, 1),
    frames: countField("Frames since takeoff (60 fps)"),
    movement: { label: "Observed unassisted dash cost", initial: 0, min: 0 },
    restore: ageField("Last C6 restoration"),
    restores: countField("C6 restorations this flight", 0, 5),
  },
  evaluate(kit, action, s) {
    const n = kit.talent("combat1").parameters,
      e = kit.talent("combat2").parameters,
      q = kit.talent("combat3").parameters;
    const flying = s.points > 0,
      skill = action === "skill",
      dash = action === "dash",
      burst = action === "burst",
      charged = action === "charged",
      normal = action.startsWith("n");
    const elements =
      (flying || skill) && kit.talent("passive1").unlocked
        ? priority.filter((x) => s[x]).slice(0, 2)
        : [];
    if (elements.length && kit.has(4)) {
      const extra = priority.filter((x) => !elements.includes(x))[s.random - 1];
      if (!extra) throw new RangeError("C4 choice exceeds remaining elements");
      elements.push(extra);
    }
    const cap = e.param4 + (elements.includes("Hydro") ? 20 : 0);
    if (s.points > cap) throw new RangeError("Kuugoryoku exceeds current cap");
    if (dash && !flying) throw new RangeError("Air dash requires Windfavored");
    const facts: Fact[] = [],
      packets = attacks.packets(action, n, "Anemo");
    if (flying && packets.some((hit) => hit.kind === "plunge"))
      throw new RangeError("Cannot plunge during Windfavored");
    const enhanced = flying && (normal || charged);
    if (enhanced && normal) {
      for (const hit of packets) hit.coefficient *= e.param2;
      if (kit.has(6))
        for (const hit of [...packets])
          packets.push({
            ...hit,
            label: "C6 " + hit.label,
            coefficient: hit.coefficient * 0.4,
          });
    }
    if (charged) {
      packets.push(
        talentHit(
          "Charged",
          "charged",
          "Anemo",
          n.param5 * (flying ? e.param3 : 1),
        ),
      );
      facts.push({ label: "Stamina cost", value: flying ? 0 : n.param6 });
    }
    if (skill && !flying)
      packets.push(talentHit("Song of the Wind", "skill", "Anemo", e.param1));
    const a4 = kit.talent("passive2").unlocked;
    const check = a4 && enhanced && !s.ready && !within(s.last, 0.1);
    const chance = check ? Math.min(100, 16 + 12 * s.failures) : 0;
    const ready = a4 && flying && (s.ready || s.roll < chance);
    const free = dash && ready;
    if (dash && a4 && (ready || s.during) && s.frames <= 590) {
      for (let i = 1; i <= 4; i++)
        packets.push(
          talentHit(
            "Wind arrow " + i,
            "proc",
            "Anemo",
            kit.has(1) ? 0.6 : 0.35,
          ),
        );
    }
    if (burst) {
      for (let i = 1; i <= 5; i++)
        packets.push(
          talentHit("Ceremonial Play " + i, "burst", "Anemo", q.param1),
        );
      facts.push(
        { label: "Energy cost", value: q.param3 },
        { label: "Burst cooldown", value: q.param2, unit: "s" },
      );
    }
    const restore =
      kit.has(6) &&
      normal &&
      flying &&
      s.points < 40 &&
      s.restores < 5 &&
      !within(s.restore, 0.2);
    const points = skill
      ? flying
        ? 0
        : cap
      : burst
        ? 0
        : Math.max(
            0,
            s.points + (restore ? 4 : 0) - (dash && !free ? s.movement : 0),
          );
    facts.push(
      { label: "Jade-Claimed Flower", value: elements.join(", ") || "None" },
      { label: "Kuugoryoku remaining", value: points },
      { label: "Skill cooldown after landing", value: e.param5, unit: "s" },
      {
        label: "Energy restored",
        value:
          enhanced && elements.includes("Electro") && !within(s.energy, 0.2)
            ? 0.8
            : 0,
      },
      {
        label: "Kuugo ATK SPD bonus",
        value: kit.has(1) && (flying || skill) ? 10 : 0,
        unit: "%",
      },
      { label: "Descent chance this action", value: chance, unit: "%" },
      {
        label: "Descent ready after action",
        value: ready && points && !dash ? "Yes" : "No",
      },
      { label: "Free acceleration", value: free ? "Yes" : "No" },
    );
    return {
      packets,
      facts,
      buffs: [
        kit.buff("passive1", {
          id: "pyro",
          target: "self",
          when: () => flying && elements.includes("Pyro"),
          effect: () => ({ stats: { atkPct: 0.3 } }),
        }),
        kit.buff("passive1", {
          id: "cryo",
          target: "self",
          when: () => flying && elements.includes("Cryo"),
          effect: () => ({ stats: { critRate: 0.2 } }),
        }),
        kit.buff(2, {
          id: "plays",
          target: "self",
          kind: "burst",
          when: () => flying,
          effect: () => ({
            modifiers: { extraBonus: Math.min(2, (cap - s.points) * 0.04) },
          }),
        }),
      ],
    };
  },
} satisfies CombatAdapter;
