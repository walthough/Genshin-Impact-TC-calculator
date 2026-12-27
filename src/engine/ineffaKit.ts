import {
  ageField,
  countField,
  physicalAttacks,
  talentHit,
  within,
  type CombatAdapter,
  type Fact,
} from "./characterCombatDefinition";
const attacks = physicalAttacks([[1], [2], [3, 4], [5]], 8, [6]);
export default {
  stats: ["atk", "em"],
  actions: {
    ...attacks.actions,
    skill: { label: "Cleaning Mode" },
    burst: { label: "Cyclonic Exterminator" },
    discharge: { label: "Birgitta Discharge" },
    edict: { label: "Punishment Edict delay elapsed or target defeated" },
    reaction: { label: "Party Lunar-Charged trigger" },
    lightning: { label: "Nearby thundercloud lightning" },
  },
  fields: {
    skillAge: ageField("Skill cast"),
    burstAge: ageField("Burst cast"),
    barrierAtk: {
      label: "ATK at prior shield creation (−1 uses current)",
      initial: -1,
      min: -1,
    },
    permutationAtk: {
      label: "ATK eligible for EM sharing (−1 uses current)",
      initial: -1,
      min: -1,
    },
    last: ageField("Previous Discharge"),
    cloud: countField("Thundercloud near Birgitta", 0, 1),
    particle: countField("Successful particle roll", 0, 1),
    marked: countField("One unspent C2 mark on target", 0, 1),
    refund: ageField("Last C4 recovery"),
    strike: ageField("Last C6 attack"),
    active: countField("Ineffa active during proc", 0, 1),
    lunar: { label: "Other Lunar-Charged bonus (%)", initial: 0, min: 0 },
  },
  evaluate(kit, action, s) {
    const e = kit.talent("combat2").parameters,
      q = kit.talent("combat3").parameters;
    const facts: Fact[] = [],
      packets = attacks.packets(
        action,
        kit.talent("combat1").parameters,
        facts,
      );
    const skill = action === "skill",
      burst = action === "burst",
      onField = skill || burst || !!packets.length || !!s.active;
    const sinceSkill = skill ? 0 : s.skillAge,
      sinceBurst = burst ? 0 : s.burstAge;
    const summon = Math.min(...[sinceSkill, sinceBurst].filter((t) => t >= 0));
    const barrier = kit.has(2) ? summon : sinceSkill;
    const shieldAtk =
      skill || (burst && kit.has(2)) || s.barrierAtk < 0 ? s.atk : s.barrierAtk;
    const shield = within(barrier, e.param6) ? shieldAtk * e.param2 + e.param3 : 0;
    const carrier = kit.has(1) && within(barrier, 20);
    const bonus = carrier ? Math.min(0.5, s.atk * 0.00025) : 0,
      baseBonus = Math.min(0.14, s.atk * 0.00007);
    const em =
      kit.talent("passive2").unlocked && within(sinceBurst, 20)
        ? (s.permutationAtk < 0 ? s.atk : s.permutationAtk) * 0.06
        : 0;
    function lunar(label: string, coefficient: number) {
      packets.push({
        ...talentHit(label, "proc", "Electro", coefficient),
        direct: {
          event: { name: "Lunar-Charged" },
          baseBonus,
          reactionBonus: bonus + s.lunar / 100,
        },
      });
    }
    if (skill)
      packets.push(talentHit("Cleaning Mode", "skill", "Electro", e.param1));
    if (burst)
      packets.push(talentHit("Rocket Punch", "burst", "Electro", q.param1));
    const discharge =
      action === "discharge" && within(summon, e.param5) && !within(s.last, 2);
    if (discharge) {
      packets.push(talentHit("Birgitta", "skill", "Electro", e.param4));
      if (s.cloud && kit.talent("passive1").unlocked)
        lunar("Overclocking Circuit", 0.65);
    }
    if (action === "edict" && kit.has(2) && s.marked)
      lunar("Punishment Edict", 3);
    if (
      action === "lightning" &&
      carrier &&
      kit.has(6) &&
      !within(s.strike, 3.5)
    )
      lunar("C6 lightning", 1.35);
    facts.push(
      {
        label: "Birgitta remaining",
        value: Math.max(0, e.param5 - summon),
        unit: "s",
      },
      { label: "Shield before damage", value: shield },
      { label: "Against Electro", value: shield * 2.5 },
      {
        label: "Shield recipients",
        value: kit.has(2) && barrier === sinceBurst ? "Nearby party" : "Ineffa",
      },
      { label: "Skill cooldown", value: e.param7, unit: "s" },
      { label: "Burst cooldown", value: q.param2, unit: "s" },
      { label: "Burst cost", value: q.param3 },
      { label: "Electro particles", value: discharge ? s.particle : 0 },
      { label: "C2 marks applied", value: Number(burst && kit.has(2)) },
      {
        label: "C4 Energy",
        value:
          kit.has(4) && action === "reaction" && !within(s.refund, 4) ? 5 : 0,
      },
      { label: "Ineffa and active character EM", value: em },
      {
        label: "Carrier remaining",
        value: carrier ? 20 - barrier : 0,
        unit: "s",
      },
      { label: "Party Lunar-Charged bonus", value: bonus * 100, unit: "%" },
      {
        label: "Party Lunar-Charged base increase",
        value: baseBonus * 100,
        unit: "%",
      },
      { label: "Electro-Charged conversion", value: "Lunar-Charged" },
      { label: "Moonsign levels added", value: 1 },
    );
    return {
      facts,
      packets,
      onField,
      buffs: [
        kit.buff("passive2", {
          id: "permutation",
          target: "team",
          when: ({ actor, active }) => actor === "ineffa" || actor === active,
          effect: () => ({ stats: { em } }),
        }),
      ],
    };
  },
} satisfies CombatAdapter;
