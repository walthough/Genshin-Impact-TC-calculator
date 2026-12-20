import {
  ageField,
  countField,
  standardAttacks,
  talentHit,
  type AttackKind,
  type CombatAdapter,
  type Fact,
} from "./characterCombatDefinition";

const attacks = standardAttacks([[1], [2], [3], [4, 5], [6]], 10);

const keqingCombat: CombatAdapter = {
  stats: ["baseAtk", "atk"],
  actions: {
    ...attacks.actions,
    charged: { label: "Charged attack" },
    toss: { label: "Throw Lightning Stiletto" },
    blink: { label: "Blink to Lightning Stiletto" },
    clap: { label: "Consume Lightning Stiletto with Charged Attack" },
    burst: { label: "Starward Sword" },
  },
  fields: {
    infusedAge: ageField("Age of last successful blink"),
    burstAge: ageField("Age of last Starward Sword cast"),
    relatedReactionAge: ageField(
      "Age of Keqing’s last qualifying Electro reaction",
    ),
    nAge: ageField("Age of previous Normal Attack initiation"),
    cAge: ageField("Age of previous Charged Attack initiation"),
    eAge: ageField("Age of previous Elemental Skill initiation"),
    qAge: ageField("Age of previous Elemental Burst initiation"),
    blinkHits: countField("C1 endpoint hits on selected enemy", 1, 2),
    electroAura: countField(
      "Target is affected by Electro before hit (0 or 1)",
      0,
      1,
    ),
    particleAge: ageField("Age of last successful C2 particle generation"),
  },
  evaluate(kit, action, s) {
    const n = kit.talent("combat1").parameters;
    const e = kit.talent("combat2").parameters;
    const q = kit.talent("combat3").parameters;
    const age = action === "blink" ? 0 : s.infusedAge;
    const burstAge = action === "burst" ? 0 : s.burstAge;
    const infused = kit.talent("passive1").unlocked && age >= 0 && age < 5;
    const element = infused ? "Electro" : "Physical";
    const packets = attacks.packets(action, n, element);
    const skill = action === "toss" || action === "blink" || action === "clap";
    const initiated: Partial<Record<AttackKind, number>> = {
      normal: packets[0]?.kind === "normal" ? 0 : s.nAge,
      charged: action === "charged" || action === "clap" ? 0 : s.cAge,
      skill: action === "toss" || action === "blink" ? 0 : s.eAge,
      burst: action === "burst" ? 0 : s.qAge,
    };
    const buffs = [
      kit.buff("passive2", {
        id: "keqing-dignity",
        target: "self",
        duration: 8,
        events: burstAge >= 0 ? [{ time: -burstAge }] : [],
        effect: () => ({ stats: { critRate: 0.15, er: 0.15 } }),
      }),
      kit.buff(4, {
        id: "keqing-attunement",
        target: "self",
        duration: 10,
        timing: "snapshot",
        events:
          s.relatedReactionAge >= 0 ? [{ time: -s.relatedReactionAge }] : [],
        effect: () => ({ stats: { atkPct: 0.25 } }),
      }),
      ...Object.entries(initiated).map(([kind, time]) =>
        kit.buff(6, {
          id: "keqing-star-" + kind,
          target: "self",
          element: "Electro",
          duration: 8,
          events: time >= 0 ? [{ time: -time }] : [],
          effect: () => ({ modifiers: { extraBonus: 0.06 } }),
        }),
      ),
    ];
    const facts: Fact[] = [
      {
        label: "Ascension 4 Energy Recharge bonus",
        value:
          kit.talent("passive2").unlocked && burstAge >= 0 && burstAge < 8
            ? 15
            : 0,
        unit: "%",
      },
    ];
    if (action === "charged" || action === "clap") {
      packets.push(
        talentHit("First charged slash", "charged", element, n.param7),
        talentHit("Second charged slash", "charged", element, n.param8),
      );
      facts.push({ label: "Stamina cost", value: n.param9 });
    }
    if (skill) {
      if (action === "toss")
        packets.push(
          talentHit("Stiletto impact", "skill", "Electro", e.param1),
        );
      if (action === "blink") {
        packets.push(talentHit("Blink slash", "skill", "Electro", e.param2));
        if (kit.has(1)) {
          for (let i = 1; i <= s.blinkHits; i++)
            packets.push(
              talentHit("Thundering Might hit " + i, "skill", "Electro", 0.5),
            );
        }
      }
      if (action === "clap") {
        packets.push(
          talentHit("Thunderclap first slash", "skill", "Electro", e.param3),
          talentHit("Thunderclap second slash", "skill", "Electro", e.param3),
        );
      }
      facts.push({ label: "Skill cooldown", value: e.param4, unit: "s" });
    }
    if (action === "burst") {
      packets.push(
        talentHit("Starward Sword impact", "burst", "Electro", q.param1),
      );
      for (let i = 1; i <= 8; i++)
        packets.push(
          talentHit("Consecutive slash " + i, "burst", "Electro", q.param2),
        );
      packets.push(
        talentHit("Starward Sword final slash", "burst", "Electro", q.param3),
      );
      facts.push(
        { label: "Burst cooldown", value: q.param4, unit: "s" },
        { label: "Burst energy cost", value: q.param5 },
      );
    }
    const eligible = packets.some(
      ({ kind }) => kind === "normal" || kind === "charged",
    );
    if (eligible) {
      const chance =
        kit.has(2) &&
        !!s.electroAura &&
        (s.particleAge < 0 || s.particleAge >= 5)
          ? 50
          : 0;
      facts.push({
        label: "C2 particle chance per eligible hit while ready",
        value: chance,
        unit: "%",
      });
    }
    return { packets, buffs, facts };
  },
};

export default keqingCombat;
