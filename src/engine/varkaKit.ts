import {
  absorbableElements,
  ageField,
  countField,
  elementField,
  physicalAttacks,
  talentHit,
  within,
  type CombatAdapter,
  type Fact,
} from "./characterCombatDefinition";
const sources = ["Varka", "Ally 1", "Ally 2", "Ally 3"];
const plain = physicalAttacks(
  [[1], [3, 2], [5, 4], [6, 7], [8, 9]],
  13,
  [10, 11],
);
const storm = physicalAttacks(
  [[3], [5, 4], [7, 6], [8, 9], [10, 11]],
  13,
  [12, 13],
);
export default {
  stats: ["atk"],
  actions: {
    ...plain.actions,
    skill: { label: "Windbound Execution" },
    hold: { label: "Leap" },
    winds: { label: "Four Winds’ Ascension" },
    azure: { label: "Azure Devour" },
    burst: { label: "Northwind Avatar" },
  },
  fields: {
    mode: ageField("Active Sturm und Drang"),
    ally1: elementField("First ally"),
    ally2: elementField("Second ally"),
    ally3: elementField("Third ally"),
    anemo: countField("Additional Anemo among empty slots", 0, 3),
    hex: countField("Secret Rite active", 0, 1),
    hits: countField("Previous cooldown reductions this mode", 0, 15),
    spent: countField("Charges spent this mode", 0, 3),
    chain: countField("Perform immediate C6 follow-up", 0, 1),
    saved: { label: "External special recharge saved (s)", initial: 0, min: 0 },
    ...Object.fromEntries(
      sources.flatMap((source, i) => [
        ["trigger" + i, countField(source + " Swirl before hit", 0, 1)],
        ["grant" + i, ageField(source + " previous Oath grant")],
      ]),
    ),
    ...Object.fromEntries(
      absorbableElements.map((el) => [
        "age" + el,
        ageField("Varka C4 " + el + " Swirl"),
      ]),
    ),
    first: ageField("First Oath"),
    second: ageField("Second Oath"),
    third: ageField("Third Oath"),
    fourth: ageField("Fourth Oath"),
    swirled: elementField("Varka’s Swirl element"),
    swirlAge: ageField("Varka’s Swirl"),
    mond: countField("Mondstadt members outside Domains", 0, 4),
  },
  evaluate(k, a, s) {
    const n = k.talent("combat1").parameters,
      e = k.talent("combat2").parameters,
      q = k.talent("combat3").parameters;
    const allies = [s.ally1, s.ally2, s.ally3].filter(Boolean);
    if (allies.length + s.anemo > 3) throw RangeError("Too many allies");
    const element = [1, 2, 4, 3].find((x) => allies.includes(x)) ?? 0,
      right = absorbableElements[element - 1] ?? "Anemo";
    const live = within(s.mode, e.param2),
      special = a === "winds" || a === "azure";
    const facts: Fact[] = [],
      packets = live
        ? ["collision", "low", "high"].includes(a)
          ? []
          : storm.packets(a, e, [])
        : plain.packets(a, n, facts);
    const normal = packets[0]?.kind === "normal",
      basic =
        packets.length > 0 && ["normal", "charged"].includes(packets[0].kind);
    if (live && basic) {
      const reverse = a === "n2" || a === "n3";
      for (const [i, p] of packets.entries())
        p.element = i === Number(reverse) ? right : "Anemo";
      if (!normal) facts.push({ label: "Stamina cost", value: n.param12 });
    }
    const pairs =
      Number(s.anemo > 0) + Number(new Set(allies).size < allies.length);
    const a1 = k.talent("passive1").unlocked,
      scale = live && a1 ? [1, 1.4, 2.2][pairs] : 1;
    if (live && basic) for (const p of packets) p.coefficient *= scale;
    const previous = k.talent("passive2").unlocked
      ? [s.first, s.second, s.third, s.fourth].filter((x) => within(x, 8))
          .length
      : 0;
    const grants = k.talent("passive2").unlocked
      ? sources.filter((_, i) => s["trigger" + i] && !within(s["grant" + i], 1))
      : [];
    const stacks = Math.min(4, previous + grants.length);
    facts.push({
      label: "Eligible Oath sources",
      value: grants.join(", ") || "None",
    });
    const cut = s.hex ? 1 : 0.5,
      elapsed = live ? s.mode + s.saved + s.hits * cut : 0;
    const earned =
      live && element
        ? Math.min(2, Math.floor(elapsed / e.param18)) + Number(k.has(1))
        : 0;
    if (live && s.spent > earned)
      throw new RangeError("Charges spent exceed charges earned before this attack");
    const available = live ? earned - s.spent : 0;
    const use = special && available > 0;
    function unleash(azure: boolean, double: boolean) {
      const m = scale * (double ? 2 : 1);
      for (let i = 0; i < (azure ? 2 : 1); i++) {
        packets.push(
          talentHit(
            azure ? "Azure right" : "Winds right",
            azure ? "charged" : "skill",
            right,
            m * (azure ? e.param16 : e.param14),
          ),
          talentHit(
            azure ? "Azure left" : "Winds left",
            azure ? "charged" : "skill",
            "Anemo",
            m * (azure ? e.param17 : e.param15),
          ),
        );
      }
      if (k.has(2))
        packets.push(talentHit("Additional strike", "proc", "Anemo", 8));
    }
    if (use) {
      unleash(a === "azure", k.has(1) && !s.spent);
      if (k.has(6) && s.chain) unleash(a !== "azure", false);
    }
    if (a === "skill")
      packets.push(talentHit("Slash", "skill", "Anemo", e.param1));
    if (a === "burst")
      packets.push(
        talentHit("Right", "burst", right, q.param1),
        talentHit("Left", "burst", "Anemo", q.param2),
      );
    const reduction =
      live && element && normal
        ? Math.min(15 - s.hits, packets.length) * cut
        : 0;
    const boosted = new Set<string>(
      absorbableElements.filter(
        (el, i) =>
          k.has(4) &&
          (within(s["age" + el], 10) ||
            (s.swirled === i + 1 && within(s.swirlAge, 10))),
      ),
    );
    const party = boosted.size ? 0.2 : 0;
    facts.push({
      label: "C4 elements",
      value: [...boosted].join(", ") || "None",
    });
    facts.push(
      { label: "Right blade", value: right },
      {
        label: "Charges after",
        value:
          a === "skill"
            ? Number(!!element && k.has(1))
            : available -
              Number(use) +
              Number(
                !!reduction &&
                  elapsed < 2 * e.param18 &&
                  Math.floor((elapsed + reduction) / e.param18) >
                    Math.floor(elapsed / e.param18),
              ),
      },
      { label: "Cooldown reduction", value: reduction, unit: "s" },
      { label: "Party Anemo and Swirl bonus", value: party * 100, unit: "%" },
      { label: "Oath stacks", value: stacks },
      { label: "Tap cooldown", value: e.param19, unit: "s" },
      {
        label: "Hold cooldown",
        value: e.param20 * (1 - 0.05 * s.mond),
        unit: "s",
      },
      { label: "Burst cooldown", value: q.param3, unit: "s" },
      { label: "Energy cost", value: q.param4 },
    );
    return {
      packets,
      facts,
      buffs: [
        k.buff("combat2", {
          id: "winds",
          target: "self",
          effect: ({ kind, element: el }) => ({
            stats: { critDamage: k.has(6) ? 0.2 * stacks : 0 },
            modifiers: {
              extraBonus:
                (a1 && element && (el === "Anemo" || el === right)
                  ? Math.min(0.25, s.atk * 0.0001)
                  : 0) +
                ((basic || special) && kind !== "proc" ? 0.075 * stacks : 0) +
                (el === "Anemo" || boosted.has(el) ? party : 0),
            },
          }),
        }),
      ],
    };
  },
} satisfies CombatAdapter;
