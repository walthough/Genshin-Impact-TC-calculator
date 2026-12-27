import {
  ageField,
  countField,
  standardAttacks,
  talentHit,
  type CombatAdapter,
  type Fact,
  type Packet,
} from "./characterCombatDefinition";

const attacks = standardAttacks(5, 9);
const live = (age: number, duration: number) => age >= 0 && age < duration;
export default {
  stats: ["atk", "def", "baseDef"],
  actions: {
    ...attacks.actions,
    charged: { label: "Charged double slash" },
    skill: { label: "Solar Isotoma cast hit" },
    flower: { label: "Eligible damage in field (Transient Blossom)" },
    burst: { label: "Tectonic Tide" },
    jump: { label: "Jump near Silver Isotoma" },
  },
  fields: {
    homework: countField(
      "Witch’s Homework enhancements unlocked (0 or 1)",
      0,
      1,
    ),
    hexerei: countField(
      "Secret Rite active (quest and two Hexerei, 0 or 1)",
      0,
      1,
    ),
    skillAge: ageField("Latest Skill cast"),
    flowerDef: {
      label: "Transient Blossom total DEF at cast (0 uses current DEF)",
      initial: 0,
      min: 0,
    },
    autoHits: countField("Off-field C2 blossoms hitting this target", 3, 3),
    broken: countField("Solar Isotoma destroyed (0 or 1)", 0, 1),
    inside: countField("Active character in Solar field (0 or 1)", 1, 1),
    protected: countField(
      "Crystallize shield or Moondrifts in field (0 or 1)",
      0,
      1,
    ),
    silverAge: ageField("Last Silver creation (even if destroyed)"),
    first: ageField("First surviving Silver"),
    second: ageField("Second surviving Silver"),
    jumpAge: ageField("Silver jump by current character"),
    impactAge: ageField("First landing after that jump"),
    last: ageField("Previous Transient Blossom"),
    enemy: { label: "Enemy HP (%)", initial: 100, min: 0, max: 100 },
    off: countField("Albedo off field for Transient Blossom (0 or 1)", 0, 1),
    stacks: countField("Fatal Reckoning before event", 0, 4),
    stackAge: ageField("Last stack refresh"),
    hits: countField("Fatal Blossoms hitting this target", 1, 7),
    emAge: ageField("Previous A4 trigger"),
    destroyAge: ageField("Previous C6 Burst consuming Silver"),
  },
  evaluate(kit, action, s) {
    const n = kit.talent("combat1").parameters,
      e = kit.talent("combat2").parameters,
      q = kit.talent("combat3").parameters;
    const facts: Fact[] = [];

    const packets: Packet[] = attacks.packets(action, n, "Physical");
    const enhanced = !!(s.homework || s.hexerei);
    const cast = action === "skill",
      burst = action === "burst";
    const age = cast ? 0 : s.skillAge;
    const solar = live(age, e.param3) && !s.broken;
    const silver = s.hexerei
      ? [s.first, s.second].filter((t) => live(t, 10))
      : [];
    const riteAge = Math.min(
      ...silver,
      s.silverAge < 0 ? Infinity : s.silverAge,
    );
    const onField = action !== "flower" || !s.off;
    const flower =
      action === "flower" && (solar || silver.length > 0) && !live(s.last, 2);
    const consume = burst && kit.has(6) && silver.length > 0;
    if (kit.has(2) && s.stacks > 0 && s.stackAge < 0)
      throw new RangeError("Enter the last refresh age for Fatal Reckoning stacks");
    let stacks = kit.has(2) && live(s.stackAge, 30) ? s.stacks : 0;
    if (flower && kit.has(2)) stacks = Math.min(stacks + 1, 4);
    const auto = flower && !onField && enhanced && stacks === 4;
    const c6 =
      kit.has(6) && s.hexerei && (consume || live(s.destroyAge, 20)) ? 2.5 : 0;
    const defense =
      s.def + (enhanced && kit.has(1) && live(age, 20) ? 0.5 * s.baseDef : 0);
    const a1 = kit.talent("passive1").unlocked;
    const a4 = kit.talent("passive2").unlocked;
    const em = burst || auto ? 0 : s.emAge;
    if (action === "charged") {
      packets.push(
        talentHit("Cut 1", "charged", "Physical", n.param6),
        talentHit("Cut 2", "charged", "Physical", n.param7),
      );
      facts.push({ label: "Stamina cost", value: n.param8 });
    }
    if (cast) {
      packets.push(talentHit("Placement", "skill", "Geo", e.param1));
      facts.push(
        { label: "Skill cooldown", value: e.param4, unit: "s" },
        { label: "Solar duration", value: e.param3, unit: "s" },
      );
    }
    if (flower) {
      packets.push(
        talentHit(
          "Transient Blossom",
          "skill",
          "Geo",
          (e.param2 + (a1 && silver.length ? 2.4 : 0)) * (s.flowerDef || 1),
          s.flowerDef ? "fixed" : "def",
        ),
      );
      if (auto) {
        facts.push({ label: "C2 Fatal Blossoms generated", value: 3 });
        for (let i = 1; i <= s.autoHits; i++)
          packets.push(
            talentHit("C2 Fatal Blossom " + i, "burst", "Geo", 3 + c6, "def"),
          );
      }
    }
    if (burst) {
      const extra = 0.3 * (consume ? 4 : stacks);
      packets.push({
        ...talentHit("Tectonic Tide", "burst", "Geo", q.param1),
        additionalScaling: [{ stat: "def", coefficient: extra }],
      });
      if (solar)
        for (let i = 1; i <= s.hits; i++)
          packets.push({
            ...talentHit("Fatal Blossom " + i, "burst", "Geo", q.param2),
            additionalScaling: [{ stat: "def", coefficient: extra + c6 }],
          });
      facts.push(
        { label: "Energy cost", value: q.param4 },
        { label: "Burst cooldown", value: q.param3, unit: "s" },
        { label: "Fatal Blossoms generated", value: solar ? 7 : 0 },
      );
    }
    const generated = s.hexerei && (cast || flower) && live(age, 20);
    const jump = action === "jump" && kit.has(4) && silver.length;
    facts.push(
      { label: "Energy restored", value: flower && kit.has(1) ? 1.2 : 0 },
      { label: "Remaining Fatal Reckoning", value: burst || auto ? 0 : stacks },
      { label: "Team EM", value: a4 && live(em, 10) ? 125 : 0 },
      {
        label: "Silver count after action",
        value: consume
          ? 0
          : Math.min(2, silver.length + Number(!!generated)) - Number(!!jump),
      },
    );
    const rate = Math.min(3, defense / 1000);
    return {
      packets,
      facts,
      onField,
      buffs: [
        kit.buff("passive1", {
          id: "calcite",
          target: "self",
          kind: "skill",
          when: () => flower && s.enemy < 50,
          effect: () => ({ modifiers: { extraBonus: 0.25 } }),
        }),
        kit.buff("passive2", {
          id: "homuncular",
          target: "team",
          duration: 10,
          events: em >= 0 ? [{ time: -em }] : [],
          effect: () => ({ stats: { em: 125 } }),
        }),
        kit.buff(1, {
          id: "eden",
          target: "self",
          when: () => enhanced && live(age, 20),
          effect: () => ({ stats: { defPct: 0.5 } }),
        }),
        kit.buff(4, {
          id: "divinity",
          target: "active",
          kind: "plunge",
          when: () => solar && !!s.inside,
          effect: () => ({ modifiers: { extraBonus: 0.3 } }),
        }),
        kit.buff(4, {
          id: "silver-jump",
          target: "active",
          kind: "plunge",
          when: () =>
            !!s.hexerei &&
            live(s.jumpAge, 3) &&
            s.impactAge < 0.1 &&
            action !== "collision",
          effect: () => ({ modifiers: { extraBonus: 0.3 } }),
        }),
        kit.buff(6, {
          id: "purification",
          target: "active",
          when: () => solar && !!s.inside && !!s.protected,
          effect: () => ({ modifiers: { extraBonus: 0.17 } }),
        }),
        kit.buff("combat2", {
          id: "solar-rite",
          target: "team",
          when: ({ kind }) =>
            !!s.hexerei && live(age, 20) && kind !== "reaction",
          effect: () => ({ modifiers: { extraBonus: 0.04 * rate } }),
        }),
        kit.buff("combat2", {
          id: "silver-rite",
          target: "team",
          when: ({ kind, hexerei }) =>
            !!s.hexerei && !!hexerei && riteAge < 20 && kind !== "reaction",
          effect: () => ({ modifiers: { extraBonus: 0.1 * rate } }),
        }),
      ],
    };
  },
} satisfies CombatAdapter;
