import {
  within,
  ageField,
  countField,
  standardAttacks,
  talentHit,
  type CombatAdapter,
  type Fact,
  type Packet,
} from "./characterCombatDefinition";

const attacks = standardAttacks([[1], [2, 3], [4]], 9);
export default {
  stats: ["atk", "hp", "healingBonus"],
  actions: {
    ...attacks.actions,
    spin: { label: "Charged spin" },
    final: { label: "Spin finisher" },
    skill: { label: "Troubleshooter Shot and rounds" },
    burst: { label: "Summon Jinni" },
    beam: { label: "Connector contact" },
    heal: { label: "Jinni healing tick" },
    reaction: {
      label: "Connected character triggers qualifying Electro reaction",
    },
  },
  fields: {
    er: { label: "Dori ER before kit bonuses (%)", initial: 100, min: 0 },
    skillAge: ageField("Time since Skill"),
    lastC6: ageField("Previous C6 heal"),
    burstAge: ageField("Jinni age"),
    linked: countField("Active character connected (0 or 1)", 1, 1),
    self: countField("Dori is connected recipient (0 or 1)", 0, 1),
    health: { label: "Recipient HP (%)", initial: 100, min: 0, max: 100 },
    energy: { label: "Recipient Energy (%)", initial: 100, min: 0, max: 100 },
    lastBeam: ageField("Previous contact hit"),
    lastHeal: ageField("Previous Jinni heal"),
    combat: countField("In combat (0 or 1)", 1, 1),
    lastCd: ageField("Previous reaction reduction"),
  },
  evaluate(kit, action, s) {
    const n = kit.talent("combat1").parameters,
      e = kit.talent("combat2").parameters,
      q = kit.talent("combat3").parameters;
    const facts: Fact[] = [];

    const infused = kit.has(6) && within(s.skillAge, 3);
    const type = infused ? "Electro" : "Physical";
    const packets: Packet[] = attacks.packets(action, n, type);
    const connected = !!s.linked && within(s.burstAge, q.param5);
    const incoming = connected && kit.has(4) && s.health < 50 ? 0.5 : 0;
    const er = connected && kit.has(4) && s.energy < 50 ? 0.3 : 0;
    const factor = 1 + s.healingBonus / 100;
    if (action === "spin" || action === "final") {
      packets.push(
        talentHit(
          "Charged",
          "charged",
          type,
          action === "spin" ? n.param5 : n.param6,
        ),
      );
      facts.push(
        { label: "Stamina per second", value: n.param7 },
        { label: "Max duration", value: n.param8, unit: "s" },
      );
    }
    if (infused && action.startsWith("n") && !within(s.lastC6, 0.1)) {
      facts.push(
        { label: "Party healing per member", value: 0.04 * s.hp * factor },
        {
          label: "Connected member healing",
          value: 0.04 * s.hp * (factor + incoming),
        },
      );
    }
    if (action === "skill") {
      packets.push(talentHit("Shot", "skill", "Electro", e.param1));
      for (let i = 1; i <= (kit.has(1) ? 3 : 2); i++)
        packets.push(
          talentHit("Service round " + i, "skill", "Electro", e.param2),
        );
      facts.push(
        {
          label: "Dori Energy restored",
          value: kit.talent("passive2").unlocked
            ? Math.min(15, 5 * (s.er / 100 + (s.self ? er : 0)))
            : 0,
        },
        { label: "Skill cooldown", value: e.param3, unit: "s" },
      );
    }
    if (action === "burst")
      facts.push(
        { label: "Jinni duration", value: q.param5, unit: "s" },
        { label: "Burst cooldown", value: q.param6, unit: "s" },
        { label: "Energy cost", value: q.param7 },
      );
    if (action === "beam" && connected && !within(s.lastBeam, 0.4))
      packets.push(talentHit("Connector", "burst", "Electro", q.param1));
    if (action === "heal" && connected && !within(s.lastHeal, 2)) {
      facts.push(
        {
          label: "Jinni healing",
          value: (q.param2 * s.hp + q.param3) * (factor + incoming),
        },
        { label: "Recipient Energy", value: q.param4 },
      );
      if (kit.has(2) && s.combat)
        packets.push(talentHit("Jinni Toop", "proc", "Electro", 0.5));
    }
    if (action === "reaction")
      facts.push({
        label: "Skill cooldown reduction",
        value:
          connected && kit.talent("passive1").unlocked && !within(s.lastCd, 3)
            ? 1
            : 0,
        unit: "s",
      });
    facts.push({ label: "Recipient ER bonus", value: 100 * er, unit: "%" });
    return {
      packets,
      facts,
      buffs: [
        kit.buff(4, {
          id: "supplement",
          target: "active",
          when: ({ actor }) => (actor === "dori") === !!s.self,
          effect: () => ({ stats: { er } }),
        }),
      ],
    };
  },
} satisfies CombatAdapter;
