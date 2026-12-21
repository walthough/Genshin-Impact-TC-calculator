import {
  ageField,
  aimedArrow,
  aimedFlight,
  countField,
  standardAttacks,
  talentHit,
  within,
  type CombatAdapter,
  type Fact,
} from "./characterCombatDefinition";
const attacks = standardAttacks(4, 7);
export default {
  stats: ["baseAtk", "atk"],
  actions: {
    ...attacks.actions,
    aim: { label: "Aimed shot" },
    charged: { label: "Fully charged shot" },
    skill: { label: "Manifest Gale cast" },
    vortex: { label: "Delayed vortex hit" },
    burst: { label: "Dazzling Polyhedron cast" },
    pulse: { label: "Subsequent pulse" },
    ally: { label: "Active ally deals damage" },
  },
  fields: {
    flight: aimedFlight,
    weakPoint: countField("Arrow weak point", 0, 1),
    gale: ageField("Manifest Gale cast"),
    used: countField("Arrows already consumed", 0, 2),
    benefit: ageField("Last pulse on recipient"),
    bale: ageField("Last Bale on enemy"),
    guard: ageField("Last Hurricane Guard trigger"),
    collapse: ageField("Party C6 trigger"),
    particles: ageField("Last vortex particle generation"),
    active: countField("Faruzan on field", 1, 1),
    enemies: { label: "Enemies hit by vortex", initial: 1, min: 1, step: 1 },
  },
  evaluate(kit, action, s) {
    const n = kit.talent("combat1").parameters,
      e = kit.talent("combat2").parameters,
      q = kit.talent("combat3").parameters;
    const packets = attacks.packets(action, n, "Physical"),
      facts: Fact[] = [];
    const cast = action === "skill",
      burst = action === "burst",
      pulse = burst || action === "pulse",
      vortex = action === "vortex";
    const max = kit.has(1) ? 2 : 1;
    if (s.used > max)
      throw new Error("Too many Hurricane Arrows for this constellation");
    const left = cast ? max : within(s.gale, e.param4) ? max - s.used : 0;
    const hurricane = action === "charged" && left > 0;
    const a1 = kit.talent("passive1").unlocked;
    const benefit = within(s.benefit, q.param3),
      bale = within(s.bale, q.param5);
    const guard = benefit && !within(s.guard, 0.8);
    if (action === "aim")
      packets.push(aimedArrow(s, "Aimed shot", "Physical", n.param5));
    if (action === "charged")
      packets.push(
        aimedArrow(
          s,
          hurricane ? "Hurricane Arrow" : "Charged shot",
          "Anemo",
          n.param6,
        ),
      );
    if (cast) {
      packets.push(talentHit("Manifest Gale", "skill", "Anemo", e.param1));
      facts.push(
        { label: "Gale duration", value: e.param4, unit: "s" },
        { label: "Cooldown", value: e.param5, unit: "s" },
      );
    }
    if (vortex) {
      packets.push(
        talentHit("Pressurized Collapse", "skill", "Anemo", e.param2),
      );
      facts.push(
        {
          label: "Energy restored",
          value: kit.has(4) ? Math.min(4, 2 + 0.5 * (s.enemies - 1)) : 0,
        },
        {
          label: "Anemo particles",
          value: within(s.particles, e.param6) ? 0 : 2,
        },
      );
    }
    if (burst) {
      packets.push(
        talentHit("Dazzling Polyhedron", "burst", "Anemo", q.param1),
      );
      facts.push(
        {
          label: "Polyhedron duration",
          value: q.param6 + (kit.has(2) ? 6 : 0),
          unit: "s",
        },
        { label: "Cooldown", value: q.param7, unit: "s" },
        { label: "Energy cost", value: q.param8 },
      );
    }
    const trigger =
      kit.has(6) &&
      benefit &&
      !within(s.collapse, 3) &&
      (action === "ally" || (!!s.active && packets.length > 0));
    facts.push(
      { label: "Hurricane Arrows remaining", value: left - Number(hurricane) },
      {
        label: "Charge time reduction for this shot",
        value: a1 && hurricane ? 60 : 0,
        unit: "%",
      },
      { label: "C6 Collapse triggered", value: Number(trigger) },
      {
        label: "Anemo bonus after event",
        value: pulse || benefit ? 100 * q.param2 : 0,
        unit: "%",
      },
      {
        label: "Anemo RES reduction after event",
        value: pulse || bale || (vortex && a1) ? 100 * q.param4 : 0,
        unit: "%",
      },
    );
    return {
      packets,
      facts,
      buffs: [
        kit.buff("combat3", {
          id: "prayer",
          target: "team",
          when: (c) => c.element === "Anemo",
          effect: () => ({
            modifiers: {
              extraBonus: benefit ? q.param2 : 0,
              resReduction: bale ? q.param4 : 0,
            },
          }),
        }),
        kit.buff("passive2", {
          id: "guard",
          target: "team",
          when: (c) => guard && c.element === "Anemo",
          effect: () => ({ modifiers: { flatBonus: 0.32 * s.baseAtk } }),
        }),
        kit.buff(6, {
          id: "truth",
          target: "team",
          when: (c) => benefit && c.element === "Anemo",
          effect: () => ({ stats: { critDamage: 0.4 } }),
        }),
      ],
    };
  },
} satisfies CombatAdapter;
