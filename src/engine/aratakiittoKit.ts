import {
  ageField,
  countField,
  standardAttacks,
  talentHit,
  type CombatAdapter,
  type Fact,
  type Packet,
} from "./characterCombatDefinition";

const attacks = standardAttacks(4, 9);
export default {
  stats: ["atk", "def", "baseAtk", "baseDef", "hp"],
  actions: {
    ...attacks.actions,
    charged: { label: "Charged slash at current stacks" },
    skill: { label: "Ushi impact" },
    damage: { label: "Ushi takes damage" },
    leave: { label: "Ushi departs" },
    burst: { label: "Royal Descent" },
    tick: { label: "Delayed C1 stack grant" },
  },
  fields: {
    stacks: countField("Superstrength before action", 0, 5),
    stackAge: ageField("Time since last stack refresh"),
    chain: countField("Preceding consecutive Kesagiri"),
    save: countField("C6 retained stack roll (0 or 1)", 0, 1),
    burstAge: ageField("Time in current Raging Oni King state"),
    castDef: {
      label: "DEF captured at Burst (−1 uses current)",
      initial: -1,
      min: -1,
    },
    ended: ageField("Time since previous Oni state ended"),
    geo: {
      label: "Geo party members including Itto",
      initial: 1,
      min: 1,
      max: 4,
      step: 1,
    },
    ticks: countField("Delayed grants already received", 0, 3),
    ushiAge: ageField("Time since Ushi deployment"),
    lastHit: ageField("Last stack from Ushi taking damage"),
  },
  evaluate(kit, action, s) {
    const n = kit.talent("combat1").parameters,
      e = kit.talent("combat2").parameters,
      q = kit.talent("combat3").parameters;
    const facts: Fact[] = [];

    const age = action === "burst" ? 0 : s.burstAge;
    const active = age >= 0 && age < q.param4;
    const c4 = kit.has(4) && s.ended >= 0 && s.ended < 10;
    const def = s.def + (c4 ? 0.2 * s.baseDef : 0);
    const captured = action === "burst" || s.castDef < 0 ? def : s.castDef;
    const element = active ? "Geo" : "Physical";
    const packets: Packet[] = attacks.packets(action, n, element);
    let stacks = s.stackAge >= n.param12 ? 0 : s.stacks;
    if (
      action === "n2" ||
      action === "skill" ||
      (active && ["n1", "n3"].includes(action))
    )
      stacks++;
    if (action === "n4") stacks += 2;
    if (
      action === "damage" &&
      s.ushiAge >= 0 &&
      s.ushiAge < e.param3 &&
      (s.lastHit < 0 || s.lastHit >= 2)
    )
      stacks++;
    if (action === "leave" && s.ushiAge >= 0 && s.ushiAge <= e.param3) stacks++;
    if (action === "skill") {
      packets.push(talentHit("Ushi", "skill", "Geo", e.param1));
      facts.push(
        { label: "Ushi HP", value: e.param2 * s.hp },
        { label: "Ushi duration", value: e.param3, unit: "s" },
        { label: "Skill cooldown", value: e.param5, unit: "s" },
      );
    }
    if (action === "burst") {
      if (kit.has(1)) stacks += 2;
      const units = kit.has(2) ? Math.min(s.geo, 3) : 0;
      facts.push(
        { label: "Burst cooldown", value: q.param5 - 1.5 * units, unit: "s" },
        { label: "Energy cost", value: q.param6 },
        { label: "Energy refunded", value: 6 * units },
        { label: "Delayed C1 grants", value: kit.has(1) ? 3 : 0 },
      );
    }
    if (action === "tick" && active && kit.has(1) && s.ticks < 3) stacks++;
    if (action === "charged") {
      const kesagiri = stacks > 0;
      const save = kit.has(6) && !!s.save;
      const final = stacks === 1 && !save;
      const slash = talentHit(
        !kesagiri ? "Saichimonji" : final ? "Final slash" : "Kesagiri",
        "charged",
        element,
        !kesagiri ? n.param5 : final ? n.param7 : n.param6,
      );
      if (kesagiri && kit.talent("passive2").unlocked)
        slash.additionalScaling = [{ stat: "def", coefficient: 0.35 }];
      packets.push(slash);
      const chain = kesagiri && kit.talent("passive1").unlocked;
      facts.push(
        { label: "Stamina cost", value: kesagiri ? 0 : n.param8 },
        {
          label: "A1 slash speed bonus",
          value: chain ? 10 * Math.min(3, s.chain) : 0,
          unit: "%",
        },
        {
          label: "Increased interruption resistance",
          value: chain ? "Yes" : "No",
        },
        {
          label: "Retention chance",
          value: kit.has(6) && kesagiri ? 50 : 0,
          unit: "%",
        },
      );
      if (kesagiri && !save) stacks--;
    }
    facts.push(
      { label: "Superstrength after action", value: Math.min(5, stacks) },
      {
        label: "Normal attack speed bonus",
        value: active ? 100 * q.param1 : 0,
        unit: "%",
      },
      { label: "Itto RES change", value: active ? -20 : 0, unit: "%" },
      { label: "Burst ATK gain", value: active ? captured * q.param2 : 0 },
    );
    return {
      packets,
      facts,
      buffs: [
        kit.buff("combat3", {
          id: "oni-king",
          target: "self",
          when: () => active,
          effect: () => ({
            conversion: {
              from: "def",
              to: "atk",
              rate: q.param2,
              capturedValue: captured,
            },
          }),
        }),
        kit.buff(4, {
          id: "jailhouse-bread",
          target: "team",
          duration: 10,
          events: s.ended >= 0 ? [{ time: -s.ended }] : [],
          effect: () => ({ stats: { atkPct: 0.2, defPct: 0.2 } }),
        }),
        kit.buff(6, {
          id: "warrior-blood",
          target: "self",
          kind: "charged",
          effect: () => ({ stats: { critDamage: 0.7 } }),
        }),
      ],
    };
  },
} satisfies CombatAdapter;
