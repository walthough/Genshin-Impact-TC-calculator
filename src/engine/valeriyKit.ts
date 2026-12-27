import {
  ageField,
  countField,
  physicalAttacks,
  talentHit,
  within,
  type CombatAdapter,
  type Fact,
} from "./characterCombatDefinition";
const attacks = physicalAttacks(3, 11, [4]);
export default {
  stats: ["atk"],
  actions: {
    ...attacks.actions,
    skill: { label: "Bastion Charge" },
    burst: { label: "Lightning Salvo" },
    shell: { label: "Thunderburst Shell" },
    ally: { label: "Other active character’s Electro hit" },
  },
  fields: {
    momentum: { label: "Impact Momentum", initial: 0, min: 0, max: 130 },
    opening: countField("First Skill this combat", 0, 1),
    skillAge: ageField("Bastion Charge"),
    burstAge: ageField("Lightning Salvo"),
    hits: countField("Previous qualifying ally hits this Burst"),
    converted: countField("Quick mortar already used", 0, 1),
    shield: countField("Shield intact", 1, 1),
    excess: { label: "Already converted excess", initial: 0, min: 0, max: 20 },
    refund: ageField("Last C1 refund"),
    field: countField("Inside Polestar Field", 0, 1),
    directive: ageField("Previous mortar"),
    paid: { label: "Momentum paid then", initial: 40, min: 40, max: 130 },
    spent: countField("Directive stacks spent", 0, 15),
    targets: { ...countField("Enemies hit by this attack", 1), min: 1 },
    shieldAtk: {
      label: "ATK at shield creation (0 uses current)",
      initial: 0,
      min: 0,
    },
    stellar: countField("Ally hit is Stellar-Conduct", 0, 1),
    off: countField("Shell while off-field", 0, 1),
    mark: ageField("Last C6 hit on target"),
  },
  evaluate(k, a, s) {
    const n = k.talent("combat1").parameters,
      e = k.talent("combat2").parameters,
      q = k.talent("combat3").parameters;
    const cap = k.has(4) ? 130 : 100;
    if (s.momentum > cap || s.paid > cap)
      throw RangeError("Impact Momentum exceeds " + cap);
    const skill = a === "skill",
      burst = a === "burst",
      shell = a === "shell" && within(s.burstAge, q.param3),
      ally = a === "ally";
    const quick =
      !s.converted && [s.skillAge, s.burstAge].some((x) => within(x, 0.8));
    const mortar =
      s.momentum >= 40 && (a === "charged" || (quick && a.startsWith("n")));
    const facts: Fact[] = [],
      packets = mortar
        ? [talentHit("Point-Blank Bombardment", "charged", "Electro", n.param5)]
        : attacks.packets(a, n, facts);
    if (skill) packets.push(talentHit("Charge", "skill", "Electro", e.param1));
    if (burst) packets.push(talentHit("Salvo", "burst", "Electro", q.param1));
    if (shell) packets.push(talentHit("Shell", "burst", "Electro", q.param2));
    const barrage =
      ally &&
      k.talent("passive1").unlocked &&
      within(s.burstAge, q.param3) &&
      s.hits < 16;
    const gain =
      (skill ? (k.has(1) && s.opening ? 100 : 40) : barrage ? 5 : 0) *
      (k.has(4) ? 1.3 : 1);
    const recent = skill || within(s.skillAge, e.param4),
      shield = skill || (recent && s.shield);
    const extra =
      k.has(2) && shield
        ? Math.min(20, (skill ? 0 : s.excess) + (s.momentum === cap ? gain : 0))
        : 0;
    const shieldAtk = skill ? s.atk : s.shieldAtk || s.atk;
    const absorption = shield
      ? (e.param2 + 0.08 * extra) * shieldAtk + e.param3
      : 0;
    const prior = within(s.directive, n.param10) ? n.param9 - s.spent : 0;
    const flat = (paid: number) =>
      s.atk *
      ((s.field ? n.param8 : n.param7) +
        (k.talent("passive2").unlocked ? paid * (s.field ? 0.009 : 0.003) : 0));
    const self =
      packets[0]?.element === "Electro" && !(shell && s.off) && !s.field;
    const consumed = Math.min(
      prior,
      self || (ally && (!s.field || s.stellar)) ? s.targets : 0,
    );
    const left = mortar ? n.param9 : prior - consumed;
    const mark = k.has(6) && within(s.mark, 7);
    facts.push(
      {
        label: "Momentum left",
        value: mortar ? 0 : Math.min(cap, s.momentum + gain),
      },
      { label: "Converted excess", value: extra },
      { label: "Shield capacity", value: absorption },
      { label: "Against Electro", value: 2.5 * absorption },
      { label: "Party EM", value: k.has(2) && recent ? 100 : 0 },
      {
        label: "Refund",
        value:
          mortar && k.has(1) && !within(s.refund, 15)
            ? Math.min(15, 6 + 1.5 * Math.floor((s.momentum - 40) / 10))
            : 0,
      },
      { label: "Stacks consumed", value: consumed },
      { label: "Directive left", value: left },
      {
        label: "Next eligible flat bonus",
        value: left ? flat(mortar ? s.momentum : s.paid) : 0,
      },
      {
        label: "Current ally bonus per covered target",
        value: ally && consumed ? flat(s.paid) : 0,
      },
      {
        label: "Electro CRIT Rate after",
        value: k.has(6) && (mark || shell || mortar) ? 10 : 0,
        unit: "%",
      },
      {
        label: "Stellar-Conduct Electro CRIT DMG after",
        value: k.has(6) && (mark || shell || mortar) ? 40 : 0,
        unit: "%",
      },
      { label: "Skill cooldown", value: e.param5, unit: "s" },
      { label: "Burst cooldown", value: q.param4, unit: "s" },
      { label: "Energy cost", value: q.param5 },
    );
    return {
      packets,
      facts,
      onField: !ally && !(shell && s.off),
      buffs: [
        k.buff("combat1", {
          id: "directive",
          target: "self",
          element: "Electro",
          effect: () => ({
            modifiers: { flatBonus: self && consumed ? flat(s.paid) : 0 },
          }),
        }),
        k.buff(6, {
          id: "bombardment",
          target: "self",
          element: "Electro",
          effect: () => ({
            stats: { critRate: mark ? 0.1 : 0 },
            modifiers: { extraBonus: mortar || shell ? 1 : 0 },
          }),
        }),
      ],
    };
  },
} satisfies CombatAdapter;
