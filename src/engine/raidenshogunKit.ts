import {
  ageField,
  countField,
  physicalAttacks,
  talentHit,
  within,
  type CombatAdapter,
  type Fact,
} from "./characterCombatDefinition";
const spear = physicalAttacks([[1], [2], [3], [4, 5], [6]], 9, [7]);
const sword = physicalAttacks([[5], [6], [7], [8, 9], [10]], 14, [11, 12]);
export default {
  stats: ["atk"],
  actions: {
    ...spear.actions,
    skill: { label: "Baleful Omen" },
    eye: { label: "Eye trigger attempt" },
    burst: { label: "Musou no Hitotachi" },
    ally: { label: "Ally Burst" },
    particle: { label: "Orb or particle pickup" },
    swap: { label: "Switch out" },
  },
  fields: {
    er: { label: "Energy Recharge (%)", initial: 100, min: 0 },
    resolve: { label: "Current Resolve", initial: 0, min: 0, max: 60 },
    spent: {
      label: "Resolve spent on current stance",
      initial: 0,
      min: 0,
      max: 60,
    },
    absence: ageField("Uninterrupted absence before action"),
    cost: { label: "Ally Burst Energy cost", initial: 80, min: 0 },
    electro: countField("Ally is Electro", 0, 1),
    pickup: ageField("Last A1 gain"),
    stance: ageField("Isshin since animation end, including hitlag adjustment"),
    end: ageField("Previous Isshin end"),
    refund: ageField("Last Energy proc this stance"),
    refunds: countField("Energy procs this stance", 0, 5),
    cut: ageField("Last C6 proc this stance"),
    cuts: countField("C6 procs this stance", 0, 5),
    eyeAge: ageField("Eye cast"),
    coordinated: ageField("Last coordinated attack"),
    coop: countField("Other player triggers Eye", 0, 1),
    damage: countField("Eye trigger dealt damage", 1, 1),
  },
  evaluate(kit, action, s) {
    const n = kit.talent("combat1").parameters,
      e = kit.talent("combat2").parameters,
      q = kit.talent("combat3").parameters;
    const burst = action === "burst",
      skill = action === "skill",
      swap = action === "swap";
    const stance = within(s.stance, q.param18) && !burst && action !== "ally";
    const eye = skill || within(s.eyeAge, e.param3);
    const bonus = kit.talent("passive2").unlocked
      ? Math.max(0, s.er / 100 - 1)
      : 0;
    const prior = s.absence >= 300 ? 0 : s.resolve;
    const gain =
      action === "ally"
        ? s.cost * q.param4 * (kit.has(1) ? (s.electro ? 1.8 : 1.2) : 1)
        : action === "particle" &&
            kit.talent("passive1").unlocked &&
            !within(s.pickup, 3)
          ? 2
          : 0;
    const facts: Fact[] = [];
    const packets = (stance ? sword : spear).packets(
      action,
      stance ? q : n,
      facts,
    );
    const strike = stance && packets.length > 0;
    if (strike)
      for (const hit of packets) {
        hit.element = "Electro";
        hit.kind = "burst";
        hit.coefficient += s.spent * q.param3;
      }
    if (skill) {
      packets.push(talentHit("Baleful Omen", "skill", "Electro", e.param1));
      facts.push(
        { label: "Eye duration", value: e.param3, unit: "s" },
        { label: "Skill cooldown", value: e.param5, unit: "s" },
      );
    }
    if (action === "eye" && eye && s.damage && !within(s.coordinated, 0.9))
      packets.push(
        talentHit("Eye", "skill", "Electro", e.param2 * (s.coop ? 0.2 : 1)),
      );
    if (burst) {
      packets.push(
        talentHit(
          "Musou no Hitotachi",
          "burst",
          "Electro",
          q.param1 + prior * q.param2,
        ),
      );
      facts.push(
        { label: "Energy cost", value: q.param20 },
        { label: "Burst cooldown", value: q.param19, unit: "s" },
        { label: "Isshin duration", value: q.param18, unit: "s" },
      );
    }
    const ended =
      (swap && stance) ||
      (!burst && s.stance >= q.param18 && s.stance < q.param18 + 10) ||
      within(s.end, 10);
    facts.push(
      {
        label: "Resolve after action",
        value: burst ? 0 : Math.min(60, prior + gain),
      },
      { label: "Resolve consumed", value: burst ? prior : 0 },
      {
        label: "Ally Burst bonus",
        value: eye ? s.cost * e.param4 * 100 : 0,
        unit: "%",
      },
      {
        label: "Energy per member",
        value:
          strike && s.refunds < 5 && !within(s.refund, 1)
            ? q.param17 * (1 + 0.6 * bonus)
            : 0,
      },
      {
        label: "Ally Burst cooldown reduction",
        value: kit.has(6) && strike && s.cuts < 5 && !within(s.cut, 1) ? 1 : 0,
        unit: "s",
      },
      {
        label: "Ally ATK bonus",
        value: kit.has(4) && ended ? 30 : 0,
        unit: "%",
      },
      {
        label: "Stagger and Electro-Charged immunity",
        value: burst || (stance && !swap) ? "Yes" : "No",
      },
    );
    return {
      packets,
      facts,
      buffs: [
        kit.buff("combat2", {
          id: "eye",
          target: "self",
          kind: "burst",
          when: () => eye,
          effect: () => ({ modifiers: { extraBonus: e.param4 * q.param20 } }),
        }),
        kit.buff("passive2", {
          id: "enlightened",
          target: "self",
          element: "Electro",
          effect: () => ({ modifiers: { extraBonus: 0.4 * bonus } }),
        }),
        kit.buff(2, {
          id: "steelbreaker",
          target: "self",
          when: () => burst || stance,
          effect: () => ({ modifiers: { defIgnore: 0.6 } }),
        }),
        kit.buff(4, {
          id: "pledge",
          target: "allies",
          when: () => ended,
          effect: () => ({ stats: { atkPct: 0.3 } }),
        }),
      ],
    };
  },
} satisfies CombatAdapter;
