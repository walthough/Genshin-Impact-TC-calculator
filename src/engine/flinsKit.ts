import {
  ageField,
  countField,
  physicalAttacks,
  talentHit,
  within,
  type CombatAdapter,
  type Fact,
} from "./characterCombatDefinition";
const attacks = physicalAttacks([[1], [2], [3], [4, 4], [5]], 8, [6]);
export default {
  stats: ["baseAtk", "atk", "em"],
  actions: {
    ...attacks.actions,
    skill: { label: "Enter Manifest Flame" },
    spear: { label: "Northland Spearstorm" },
    burst: { label: "Burst (automatic Symphony replacement)" },
    reaction: { label: "Party Lunar-Charged trigger" },
  },
  fields: {
    gleam: countField("Ascendant Gleam", 0, 1),
    cloud: countField("Thundercloud nearby", 0, 1),
    age: ageField("Manifest Flame cast"),
    left: countField("Swapped out since Skill", 0, 1),
    storm: ageField("Previous Spearstorm"),
    used: countField("Symphony already used", 0, 1),
    normal: countField("Normal already connected since Spearstorm", 0, 1),
    electro: ageField("Prior on-field Electro hit on target"),
    refund: ageField("Last C1 Energy recovery"),
    particle: ageField("Previous Electro Normal particle"),
    generated: countField("Particles generated this stance", 0, 5),
    excludedAtk: {
      label: "ATK excluded from ATK to EM conversion",
      initial: 0,
      min: 0,
    },
    lunar: { label: "Other Lunar-Charged bonus (%)", initial: 0, min: 0 },
  },
  evaluate(kit, action, s) {
    const n = kit.talent("combat1").parameters,
      e = kit.talent("combat2").parameters,
      q = kit.talent("combat3").parameters;
    const enter = action === "skill",
      stance = enter || (!s.left && within(s.age, e.param9));
    const facts: Fact[] = [],
      packets = attacks.packets(action, n, facts);
    if (stance && packets.length) {
      if (packets[0].kind === "plunge") {
        packets.length = 0;
        facts.push({ label: "Plunge", value: "Unavailable in Manifest Flame" });
      } else
        for (const p of packets) {
          p.element = "Electro";
          p.coefficient =
            e["param" + (action === "charged" ? 6 : action.slice(1))];
        }
    }
    const cooldown = kit.has(1) ? 4 : e.param8;
    const spear = action === "spear" && stance && !within(s.storm, cooldown);
    if (spear)
      packets.push(
        talentHit("Northland Spearstorm", "skill", "Electro", e.param7),
      );
    else if (action === "spear")
      facts.push({
        label: "Spearstorm",
        value: stance ? "On cooldown" : "Requires Manifest Flame",
      });
    const window = within(s.storm, 6),
      short = window && !s.used;
    const atk = s.atk + (kit.has(4) ? 0.2 * s.baseAtk : 0);
    if (s.excludedAtk > s.atk)
      throw RangeError("Excluded ATK exceeds total ATK before kit effects");
    const eligible = atk - s.excludedAtk;
    const em = kit.talent("passive2").unlocked
      ? kit.has(4)
        ? Math.min(220, 0.1 * eligible)
        : Math.min(160, 0.08 * eligible)
      : 0;
    const baseBonus = Math.min(0.14, atk * 0.00007);
    const bonus = s.gleam && kit.talent("passive1").unlocked ? 0.2 : 0;
    const team = kit.has(6) && s.gleam ? 0.1 : 0,
      elevation = kit.has(6) ? 0.35 + team : 0;
    function lunar(label: string, coefficient: number) {
      packets.push({
        ...talentHit(label, "proc", "Electro", coefficient),
        direct: {
          event: { name: "Lunar-Charged" },
          baseBonus,
          reactionBonus: bonus + s.lunar / 100,
          elevation,
        },
      });
    }
    const normal = packets[0]?.kind === "normal";
    const particle =
      stance && normal && !within(s.particle, 2) && s.generated < 5;
    if (kit.has(2) && normal && window && !s.normal) lunar("C2 spear", 0.5);
    if (action === "burst") {
      const extra = s.gleam && s.cloud;
      if (short) {
        lunar("Thunderous Symphony", q.param6);
        if (extra) lunar("Additional Symphony", q.param7);
      } else {
        packets.push(
          talentHit("Cometh the Night", "burst", "Electro", q.param1),
        );
        for (let i = 1; i <= (extra ? 4 : 2); i++)
          lunar("Middle phase " + i, q.param2);
        lunar("Final phase", q.param3);
      }
      facts.push(
        { label: "Energy cost", value: short ? q.param8 : q.param4 },
        { label: "Burst cooldown", value: short ? 0 : q.param5, unit: "s" },
      );
    }
    const first = packets.find((p) => p.element === "Electro");
    const prior = within(s.electro, 7);
    facts.push(
      {
        label: "Manifest Flame and interruption resistance",
        value: stance ? "Active" : "Inactive",
      },
      { label: "Stance duration", value: e.param9, unit: "s" },
      { label: "Skill cooldown", value: e.param10, unit: "s" },
      { label: "Spearstorm cooldown", value: cooldown, unit: "s" },
      {
        label: "Symphony remaining",
        value: spear ? 6 : short && action !== "burst" ? 6 - s.storm : 0,
        unit: "s",
      },
      { label: "Electro particles gained", value: Number(particle) },
      {
        label: "C1 Energy restored",
        value:
          kit.has(1) && action === "reaction" && !within(s.refund, 5.5) ? 8 : 0,
      },
      {
        label: "Electro RES reduction after action",
        value: kit.has(2) && s.gleam && (prior || first) ? 25 : 0,
        unit: "%",
      },
      { label: "ATK", value: atk },
      { label: "EM added", value: em },
      { label: "Moonsign levels added", value: 1 },
      { label: "Electro-Charged conversion", value: "Lunar-Charged" },
      {
        label: "Party Lunar-Charged base increase",
        value: baseBonus * 100,
        unit: "%",
      },
      { label: "Personal Lunar-Charged bonus", value: bonus * 100, unit: "%" },
      { label: "Flins elevation", value: elevation * 100, unit: "%" },
      { label: "Ally elevation", value: team * 100, unit: "%" },
    );
    return {
      facts,
      packets,
      buffs: [
        kit.buff("passive2", {
          id: "whisper",
          target: "self",
          effect: () => ({ stats: { em } }),
        }),
        kit.buff(4, {
          id: "attack",
          target: "self",
          effect: () => ({ stats: { atkPct: 0.2 } }),
        }),
        kit.buff(2, {
          id: "res",
          target: "team",
          element: "Electro",
          when: ({ actor, kind, kindIndex = 0 }) =>
            !!s.gleam &&
            (prior ||
              (!!first &&
                (actor !== "flins" || kind !== first.kind || kindIndex > 0))),
          effect: () => ({ modifiers: { resReduction: 0.25 } }),
        }),
      ],
    };
  },
} satisfies CombatAdapter;
