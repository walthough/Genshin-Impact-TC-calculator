import {
  ageField,
  countField,
  standardAttacks,
  talentHit,
  type CombatAdapter,
  type Fact,
} from "./characterCombatDefinition";

const attacks = standardAttacks([[1], [2], [3], [4, 5], [6]], 9);

const shenheCombat: CombatAdapter = {
  stats: ["atk"],
  actions: {
    ...attacks.actions,
    charged: { label: "Charged attack" },
    press: { label: "Spring Spirit Summoning tap" },
    hold: { label: "Spring Spirit Summoning hold" },
    burst: { label: "Divine Maiden’s Deliverance impact" },
    pulse: { label: "Divine Maiden’s Deliverance pulse" },
  },
  fields: {
    pressAge: ageField("Age of last tap Skill"),
    holdAge: ageField("Age of last hold Skill"),
    targets: { label: "Opponents per hit (preview first)", initial: 1, min: 1, step: 1 },
    quillsUsed: countField("Icy Quill quota spent by this recipient"),
    fieldAge: ageField("Age of Burst field"),
    inField: countField(
      "Active character is in the Burst field (0 or 1)",
      1,
      1,
    ),
    targetInField: countField("Target is in the Burst field (0 or 1)", 1, 1),
    onField: countField("Shenhe is the active character (0 or 1)", 1, 1),
    cryoInfused: countField(
      "Weapon attacks are externally infused with Cryo (0 or 1)",
      0,
      1,
    ),
    mantraStacks: countField("Prior eligible Skyfrost Mantra stacks", 0, 50),
    mantraAge: ageField("Age of active Skyfrost Mantra stacks"),
  },
  evaluate(kit, action, s) {
    const n = kit.talent("combat1").parameters;
    const e = kit.talent("combat2").parameters;
    const q = kit.talent("combat3").parameters;
    const skill = action === "press" || action === "hold";
    const pressAge = action === "press" ? 0 : s.pressAge;
    const holdAge = action === "hold" ? 0 : s.holdAge;
    const hold =
      action === "hold" ||
      (action !== "press" &&
        holdAge >= 0 &&
        (pressAge < 0 || holdAge < pressAge));
    const quillAge = hold ? holdAge : pressAge;
    const quillDuration = hold ? e.param5 : e.param4;
    const quillQuota = hold ? e.param7 : e.param6;
    const used = skill ? 0 : s.quillsUsed;
    const remaining =
      quillAge >= 0 && quillAge < quillDuration
        ? Math.max(0, quillQuota - used)
        : 0;
    const duration = q.param4 + (kit.has(2) ? 6 : 0);
    const field = s.fieldAge >= 0 && s.fieldAge < duration;
    const mantra =
      s.mantraAge >= 0 && s.mantraAge < 60 && kit.has(4) ? s.mantraStacks : 0;
    const quillAmount = e.param3 * s.atk;
    const buffs = [
      kit.buff("combat2", {
        id: "shenhe-icy-quill",
        target: "team",
        element: "Cryo",
        duration: quillDuration,
        events: quillAge >= 0 ? [{ time: -quillAge }] : [],
        when: ({ kind, kindIndex = 0 }) => {
          if (kind === "proc") return false;
          const free = kit.has(6) && (kind === "normal" || kind === "charged");
          return (free ? 0 : kindIndex * s.targets) < Math.max(0, quillQuota - used);
        },
        effect: () => ({ modifiers: { flatBonus: quillAmount } }),
      }),
      kit.buff("passive1", {
        id: "shenhe-deific-embrace",
        target: "active",
        element: "Cryo",
        when: () => field && !!s.inField,
        effect: () => ({ modifiers: { extraBonus: 0.15 } }),
      }),
      kit.buff("passive2", {
        id: "shenhe-spirit-communion-press",
        target: "team",
        duration: 10,
        timing: "snapshot",
        events: pressAge >= 0 ? [{ time: -pressAge }] : [],
        when: ({ kind }) => kind === "skill" || kind === "burst",
        effect: () => ({ modifiers: { extraBonus: 0.15 } }),
      }),
      kit.buff("passive2", {
        id: "shenhe-spirit-communion-hold",
        target: "team",
        duration: 15,
        timing: "snapshot",
        events: holdAge >= 0 ? [{ time: -holdAge }] : [],
        when: ({ kind }) =>
          kind === "normal" || kind === "charged" || kind === "plunge",
        effect: () => ({ modifiers: { extraBonus: 0.15 } }),
      }),
      kit.buff("combat3", {
        id: "shenhe-divine-deliverance",
        target: "team",
        when: ({ element }) =>
          field &&
          !!s.targetInField &&
          (element === "Cryo" || element === "Physical"),
        effect: () => ({ modifiers: { resReduction: q.param2 } }),
      }),
      kit.buff(2, {
        id: "shenhe-centered-spirit",
        target: "active",
        element: "Cryo",
        when: () => field && !!s.inField,
        effect: () => ({ stats: { critDamage: 0.15 } }),
      }),
      kit.buff(4, {
        id: "shenhe-skyfrost-mantra",
        target: "self",
        kind: "skill",
        when: () => skill && mantra > 0,
        effect: () => ({ modifiers: { extraBonus: 0.05 * mantra } }),
      }),
    ];
    const element = s.cryoInfused ? "Cryo" : "Physical";
    const packets = attacks.packets(action, n, element);
    const facts: Fact[] = [
      {
        label: "Icy Quill additive damage per eligible Cryo hit",
        value: remaining ? quillAmount : 0,
      },
      {
        label: "Icy Quill uses remaining before selected hits",
        value: remaining,
      },
      {
        label: "C6 Normal and Charged Attacks preserve active quota",
        value: kit.has(6) ? "Yes" : "No",
      },
    ];
    if (action === "charged") {
      packets.push(talentHit("Charged thrust", "charged", element, n.param7));
      facts.push({ label: "Stamina cost", value: n.param8 });
    }
    if (skill) {
      packets.push(
        talentHit(
          "Spring Spirit Summoning hit",
          "skill",
          "Cryo",
          hold ? e.param2 : e.param1,
        ),
      );
      facts.push(
        { label: "Skill charges", value: kit.has(1) ? 2 : 1 },
        {
          label: "Skill cooldown",
          value: hold ? e.param9 : e.param8,
          unit: "s",
        },
        { label: "Skyfrost Mantra stacks consumed", value: mantra },
      );
    }
    if (action === "burst") {
      packets.push(
        talentHit(
          "Divine Maiden’s Deliverance impact",
          "burst",
          "Cryo",
          q.param1,
        ),
      );
      facts.push(
        { label: "Burst duration", value: duration, unit: "s" },
        { label: "Burst cooldown", value: q.param5, unit: "s" },
        { label: "Burst energy cost", value: q.param6 },
      );
    }
    if (action === "pulse" && field)
      packets.push(
        talentHit("Talisman Spirit pulse", "burst", "Cryo", q.param3),
      );
    const contacts = packets.reduce((total, packet) => {
      if (packet.element !== "Cryo") return total;
      const free = kit.has(6) && ["normal", "charged"].includes(packet.kind);
      return total + (free ? 0 : s.targets);
    }, 0);
    facts.push({
      label: "Icy Quill uses remaining after selected hits",
      value: Math.max(0, remaining - contacts),
    });
    return {
      packets,
      buffs,
      facts,
      onField: !!s.onField,
      castAge: action === "pulse" && field ? s.fieldAge : undefined,
    };
  },
};

export default shenheCombat;
