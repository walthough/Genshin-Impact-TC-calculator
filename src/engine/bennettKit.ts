import {
  ageField,
  within,
  talentHit,
  type AttackKind,
  type CombatAdapter,
  type Element,
  type Fact,
  type Packet,
} from "./characterCombatDefinition";

const bennettCombat: CombatAdapter = {
  stats: ["baseAtk", "atk", "hp", "hpPercent", "healingBonus"],
  actions: {
    n1: { label: "Normal 1" },
    n2: { label: "Normal 2" },
    n3: { label: "Normal 3" },
    n4: { label: "Normal 4" },
    n5: { label: "Normal 5" },
    charged: { label: "Charged attack" },
    collision: { label: "Plunge collision" },
    low: { label: "Low plunge" },
    high: { label: "High plunge" },
    press: { label: "Passion Overload tap" },
    hold1: { label: "Passion Overload charge level 1" },
    hold2: { label: "Passion Overload charge level 2" },
    burst: { label: "Fantastic Voyage" },
    field: { label: "Inspiration Field tick" },
  },
  fields: {
    infusionExit: ageField("Exit after receiving C6 infusion"),
    lastAtk: ageField("Last successful ATK grant on this recipient"),
    fieldAge: {
      label: "Field age in seconds (−1 for absent)",
      initial: -1,
      min: -1,
    },
    fieldTick: {
      label: "Recipient received field effect (0 or 1)",
      initial: 1,
      min: 0,
      max: 1,
      step: 1,
    },
    recipientHp: {
      label: "Field recipient HP (%)",
      initial: 100,
      min: 0,
      max: 100,
    },
    followUp: {
      label: "C4 normal input during charge level 1 (0 or 1)",
      initial: 1,
      min: 0,
      max: 1,
      step: 1,
    },
  },
  evaluate(kit, action, s) {
    const n = kit.talent("combat1").parameters;
    const e = kit.talent("combat2").parameters;
    const q = kit.talent("combat3").parameters;
    const fieldAge = action === "burst" ? 0 : s.fieldAge;
    const field =
      action === "burst" ||
      (fieldAge >= 0 && fieldAge < q.param5 && s.fieldTick === 1);
    const receivesAtk = (hp: number) => kit.has(1) || hp > 0.7;
    const atkBonus = s.baseAtk * (q.param4 + (kit.has(1) ? 0.2 : 0));
    // A previous grant can survive a healing-only tick or leaving the circle.
    const lingering = within(s.lastAtk, 2.1);
    const ownFieldAtk = lingering || (field && receivesAtk(s.hpPercent / 100));
    const a4 = kit.talent("passive2").unlocked && ownFieldAtk;
    const buffs = [
      kit.buff("combat3", {
        id: "bennett-field-atk",
        target: "active",
        duration: 2.1,
        events: field ? [{ time: 0 }] : [],
        when: ({ hp }) => receivesAtk(hp),
        effect: () => ({ stats: { atk: atkBonus } }),
      }),
      kit.buff("combat3", {
        id: "bennett-lingering-atk",
        target: "active",
        duration: 2.1,
        events: lingering ? [{ time: -s.lastAtk }] : [],
        when: ({ hp }) => !field || !receivesAtk(hp),
        effect: () => ({ stats: { atk: atkBonus } }),
      }),
      kit.buff(6, {
        id: "bennett-field-pyro",
        target: "active",
        element: "Pyro",
        duration: q.param5,
        events: field ? [{ time: -fieldAge }] : [],
        effect: () => ({ modifiers: { extraBonus: 0.15 } }),
      }),
      kit.buff(2, {
        id: "bennett-low-hp-er",
        target: "self",
        when: ({ hp }) => hp < 0.7,
        effect: () => ({ stats: { er: 0.3 } }),
      }),
    ];
    const pyroInfusion = kit.has(6) && (field || within(s.infusionExit, 2));
    const weaponElement = pyroInfusion ? "Pyro" : "Physical";
    const packets: Packet[] = [];
    const facts: Fact[] = [];
    const hit = (
      label: string,
      kind: AttackKind,
      element: Element,
      coefficient: number,
    ) => packets.push(talentHit(label, kind, element, coefficient));
    if (/^n[1-5]$/.test(action)) {
      hit("Sword strike", "normal", weaponElement, n["param" + action[1]]);
    } else if (action === "charged") {
      hit("First slash", "charged", weaponElement, n.param6);
      hit("Second slash", "charged", weaponElement, n.param7);
      facts.push({ label: "Stamina cost", value: n.param8 });
    } else if (
      action === "collision" ||
      action === "low" ||
      action === "high"
    ) {
      const ratios = { collision: n.param9, low: n.param10, high: n.param11 };
      hit("Plunge", "plunge", weaponElement, ratios[action]);
    } else if (action === "burst") {
      hit("Burst strike", "burst", "Pyro", q.param1);
      facts.push({ label: "Burst cooldown", value: q.param6, unit: "s" });
      facts.push({ label: "Burst energy cost", value: q.param7 });
    } else if (action === "field") {
      facts.push({
        label: "Recipient ATK bonus",
        value:
          lingering || (field && receivesAtk(s.recipientHp / 100))
            ? atkBonus
            : 0,
      });
      const healing = (q.param2 * s.hp + q.param3) * (1 + s.healingBonus / 100);
      facts.push({
        label: "Healing per tick",
        value: field && s.recipientHp <= 70 ? healing : 0,
      });
      facts.push({
        label: "Recipient Pyro DMG Bonus",
        value: field && kit.has(6) ? 15 : 0,
        unit: "%",
      });
      facts.push({
        label: "Infuses swords, claymores and polearms",
        value: pyroInfusion ? "Yes" : "No",
      });
    } else {
      const cooldown =
        action === "press"
          ? e.param7
          : action === "hold1"
            ? e.param8
            : e.param9;
      const reducedCooldown =
        cooldown * (kit.talent("passive1").unlocked ? 0.8 : 1) * (a4 ? 0.5 : 1);
      facts.push({
        label: "Skill cooldown",
        value: reducedCooldown,
        unit: "s",
      });
      if (action === "press") hit("Tap strike", "skill", "Pyro", e.param1);
      if (action === "hold1") {
        hit("First slash", "skill", "Pyro", e.param2);
        hit("Second slash", "skill", "Pyro", e.param3);
        if (kit.has(4) && s.followUp)
          hit("C4 follow-up", "skill", "Pyro", e.param3 * 1.35);
      }
      if (action === "hold2") {
        hit("First slash", "skill", "Pyro", e.param4);
        hit("Second slash", "skill", "Pyro", e.param5);
        hit("Explosion", "skill", "Pyro", e.param6);
        facts.push({
          label: "Self-launch from skill",
          value: a4 ? "Prevented" : "Possible",
        });
      }
    }
    facts.push({
      label: "Bennett C2 Energy Recharge bonus",
      value: kit.has(2) && s.hpPercent < 70 ? 30 : 0,
      unit: "%",
    });
    return { packets, buffs, facts };
  },
};

export default bennettCombat;
