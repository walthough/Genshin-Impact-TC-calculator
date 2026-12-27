import {
  ageField,
  countField,
  physicalAttacks,
  talentHit,
  within,
  type CombatAdapter,
  type Fact,
} from "./characterCombatDefinition";
const attacks = physicalAttacks(4, 7, [5]);
export default {
  stats: ["atk"],
  actions: {
    ...attacks.actions,
    skill: { label: "Fragrance Extraction" },
    puff: { label: "Puredew volley" },
    burn: { label: "Nearby Burning tick for Scent" },
    extra: {
      label: "Party triggers Burning or hits Burning target with Dendro",
    },
    collect: { label: "Collect one waiting Scent" },
    burst: { label: "Aromatic Explication" },
    dew: { label: "Scented Dew targeting" },
    restore: { label: "Burst ends and Case returns" },
  },
  fields: {
    burning: countField("Target is Burning (1 yes)", 0, 1),
    age: ageField("Deployed Case age before event or stow"),
    levelTwo: countField("Case reached level 2 (1 yes)", 0, 1),
    last: ageField("Time on field since last collection"),
    queued: countField("Observed Scents collected on Case return", 0, 9),
    stock: countField("Unspent Scent in Case", 0, 1),
    burnAge: ageField("Previous Burning Scent"),
    extraAge: ageField("Previous C1 Scent"),
    burstAge: ageField("Since Burst"),
    drop: ageField("Since last drop anywhere"),
    target: ageField("Since last selection of this target"),
    thorn: ageField("Previous Pneuma thorn"),
    shred: ageField("Previous C2 hit on target"),
    fragrance: ageField("Previous Abiding Fragrance activation"),
    used: countField("Scents already made by C6", 0, 4),
  },
  evaluate(kit, action, s) {
    const n = kit.talent("combat1").parameters,
      e = kit.talent("combat2").parameters,
      q = kit.talent("combat3").parameters;
    const facts: Fact[] = [];
    const packets = attacks.packets(action, n, facts);
    const duration = q.param2 + (kit.has(4) ? 2 : 0),
      interval = kit.has(4) ? 0.4 : 0.7;
    const cast = action === "burst",
      restore = action === "restore";
    const burst = cast || (!restore && within(s.burstAge, duration));
    const skill = action === "skill" && !burst;
    const existing = within(s.age, e.param4);
    const deployed = existing || restore || skill;
    const upgraded =
      existing && !skill && s.levelTwo === 1 && within(s.last, 8);
    const activate = kit.has(6) && (skill || cast) && !within(s.fragrance, 12);
    const infused =
      kit.has(6) &&
      within(s.fragrance, 5) &&
      s.used < 4 &&
      (packets[0]?.kind === "normal" || packets[0]?.kind === "charged");
    if (infused) {
      packets[0].element = "Dendro";
      packets[0].additionalScaling = [{ coefficient: 3 }];
    }
    if (skill) {
      packets.push(
        talentHit("Fragrance Extraction", "skill", "Dendro", e.param1),
      );
      if (!within(s.thorn, e.param6))
        packets.push(talentHit("Pneuma thorn", "skill", "Dendro", e.param5));
      facts.push({ label: "Cooldown", value: e.param7, unit: "s" });
    }
    if (skill || restore)
      facts.push({ label: "Case duration", value: e.param4, unit: "s" });
    if (action === "puff" && deployed && !burst) {
      for (let i = 1; i <= (upgraded ? 2 : 1); i++)
        packets.push(
          talentHit(
            "Puredew " + i,
            "skill",
            "Dendro",
            upgraded ? e.param3 : e.param2,
          ),
        );
    }
    if (cast)
      facts.push(
        { label: "Burst duration", value: duration, unit: "s" },
        { label: "Cooldown", value: q.param3, unit: "s" },
        { label: "Energy cost", value: q.param4 },
      );
    if (
      action === "dew" &&
      burst &&
      !within(s.target, interval) &&
      !within(s.drop, 0.3)
    )
      packets.push(talentHit("Scented Dew", "burst", "Dendro", q.param1));
    const generated =
      infused ||
      (action === "extra" && kit.has(1) && !within(s.extraAge, 2.9)) ||
      (action === "burn" && (deployed || burst) && !within(s.burnAge, 2));
    const collect = deployed && !burst && (generated || action === "collect");
    const stock = skill || !existing || s.last >= 8 ? 0 : s.stock;
    const total = stock + (restore ? s.queued : Number(collect));
    const pairs = Math.floor(total / 2);
    const colognes = pairs - Number(!upgraded && pairs > 0);
    if (kit.talent("passive1").unlocked)
      for (let i = 0; i < colognes; i++)
        packets.push(talentHit(i ? "Cleardew Cologne " + (i + 1) : "Cleardew Cologne", "proc", "Dendro", 6));
    const level = burst ? 3 : !deployed ? 0 : upgraded || pairs ? 2 : 1;
    const trigger = packets.some(
      (p) => p.kind === "skill" || p.kind === "burst" || p.kind === "proc",
    );
    facts.push(
      { label: "Case level after event", value: level },
      { label: "New Scents", value: Number(generated) },
      { label: "Unspent Scents", value: total % 2 },
      { label: "Burning Pyro RES bonus", value: level ? 85 : 0, unit: "%" },
      {
        label: "C2 applied or refreshed",
        value: kit.has(2) && trigger ? "Yes" : "No",
      },
      {
        label: "C6 uses remaining",
        value: activate
          ? 4
          : kit.has(6) && within(s.fragrance, 5)
            ? 4 - s.used - Number(infused)
            : 0,
      },
    );
    return {
      packets,
      facts,
      buffs: [
        kit.buff("passive2", {
          id: "rectification",
          target: "self",
          when: () => !!s.burning,
          effect: () => ({
            modifiers: { extraBonus: Math.min(0.36, s.atk * 0.00015) },
          }),
        }),
        kit.buff(1, {
          id: "fragrance",
          target: "self",
          when: (c) => c.kind === "skill" || c.kind === "proc",
          effect: () => ({ modifiers: { extraBonus: 0.2 } }),
        }),
        kit.buff(2, {
          id: "lakelight",
          target: "team",
          element: "Dendro",
          when: (c) =>
            within(s.shred, 10) ||
            (c.actor === "emilie" &&
              (c.kind === "skill" || c.kind === "proc") &&
              (c.kindIndex ?? 0) > 0),
          effect: () => ({ modifiers: { resReduction: 0.3 } }),
        }),
      ],
    };
  },
} satisfies CombatAdapter;
