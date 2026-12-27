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
const elements = ["Dendro", "Electro", "Anemo", "Geo", "Hydro", "Cryo"];
export default {
  stats: ["atk", "em"],
  actions: {
    ...attacks.actions,
    purity: { label: "Skill → Confirmation of Purity" },
    darkness: { label: "Skill → Denial of Darkness" },
    burst: { label: "Burst opening hits" },
    dragon: { label: "Periodic Dragon hit" },
    ally: { label: "Active ally talent hit" },
  },
  fields: {
    hexerei: countField("Secret Rite active", 0, 1),
    denial: ageField("Denial of Darkness at new Burst (−1 for Purity)"),
    burstAge: ageField("Existing Dragon"),
    previousAge: ageField("Replaced Dragon since cast"),
    previousDark: countField("Replaced Dragon was Dark Decay", 0, 1),
    dark: countField("Existing Dragon is Dark Decay", 0, 1),
    active: countField("Durin on field for Dragon hit", 0, 1),
    combat: countField("In combat", 1, 1),
    refund: ageField("Last Skill Energy refund"),
    spent: countField("Fusion stacks spent", 0, 10),
    cycle: countField("Cycle remaining for selected recipient", 20, 20),
    free1: countField("C4 saved first consumption", 0, 1),
    free2: countField("C4 saved second consumption", 0, 1),
    free3: countField("C4 saved third consumption", 0, 1),
    burning: ageField("Last eligible Burning trigger or damage"),
    overload: ageField("Last Overloaded"),
    swirl: ageField("Last Pyro Swirl"),
    geo: ageField("Last Pyro Crystallize"),
    vape: ageField("Last Vaporize"),
    melt: ageField("Last Melt"),
    white: ageField("Previous white Burst hit on target"),
    first: countField("Pyro hit 1 reaction (0 none, 1 Vaporize, 2 Melt)", 0, 2),
    second: countField("Pyro hit 2 reaction (same codes)", 0, 2),
    third: countField("Pyro hit 3 reaction (same codes)", 0, 2),
  },
  evaluate(kit, action, s) {
    const n = kit.talent("combat1").parameters,
      e = kit.talent("combat2").parameters,
      q = kit.talent("combat3").parameters;
    const facts: Fact[] = [],
      packets = attacks.packets(action, n, facts);
    const cast = action === "burst",
      dark = cast ? within(s.denial, 30) : !!s.dark;
    const duration = dark ? q.param10 : q.param9,
      live = cast || within(s.burstAge, duration);
    const tick = action === "dragon" && live,
      ally = action === "ally";
    const fusion =
      live && kit.talent("passive2").unlocked ? 10 - (cast ? 0 : s.spent) : 0;
    const multiplier = tick && fusion ? 1 + Math.min(0.75, s.atk * 0.0003) : 1;
    if (action === "purity" || action === "darkness") {
      const white = action === "purity";
      for (const i of white ? [1] : [2, 3, 4])
        packets.push(
          talentHit(
            white ? "Confirmation" : "Denial " + (i - 1),
            "skill",
            "Pyro",
            e["param" + i],
          ),
        );
      facts.push(
        { label: "Next form (30s)", value: white ? "Purity" : "Darkness" },
        {
          label: "Energy restored",
          value: s.combat && !within(s.refund, 6) ? e.param5 : 0,
        },
        { label: "Skill cooldown", value: e.param6, unit: "s" },
      );
    }
    if (cast) {
      for (let i = 1; i <= 3; i++)
        packets.push(
          talentHit(
            (dark ? "Darkness " : "Purity ") + i,
            "burst",
            "Pyro",
            q["param" + (i + (dark ? 3 : 0))],
          ),
        );
      facts.push(
        { label: "Energy cost", value: q.param12 },
        { label: "Burst cooldown", value: q.param11, unit: "s" },
      );
    }
    if (tick)
      packets.push(
        talentHit(
          dark ? "Dark Decay" : "White Flame",
          "burst",
          "Pyro",
          (dark ? q.param8 : q.param7) * multiplier,
        ),
      );
    packets.forEach((p, i) => {
      const a = [s.first, s.second, s.third][i];
      if (p.element === "Pyro" && a) p.aura = a === 1 ? "Hydro" : "Cryo";
    });
    const rite = s.hexerei ? 1.75 : 1;
    const amplify =
      live && dark && kit.talent("passive1").unlocked ? 0.4 * rite : 0;
    const ages = [s.burning, s.overload, s.swirl, s.geo, s.vape, s.melt];
    // Prior effects can linger after a Dragon disappears.
    const prior = ages.map((t) => {
      if (!within(t, 6) || s.burstAge < 0) return undefined;
      if (t <= s.burstAge)
        return within(s.burstAge - t, 20) ? s.dark : undefined;
      return within(s.previousAge - t, 20) ? s.previousDark : undefined;
    });
    const shred = elements.slice(0, 4).filter((_, i) => prior[i] === 0);
    const boosted = (index: number) =>
      elements.filter(
        (el, i) =>
          prior[i] !== undefined ||
          (live && packets.slice(0, index).some((p) => p.aura === el)),
      );
    let cycle = live && kit.has(1) ? (cast ? 20 : s.cycle) : 0;
    const cost = dark ? 2 : 1;
    const uses = dark
      ? packets.filter((p) => p.kind === "burst").length
      : Number(ally);
    const available = cycle >= cost;
    for (let i = 0; i < uses && cycle >= cost; i++)
      if (!kit.has(4) || ![s.free1, s.free2, s.free3][i]) cycle -= cost;
    const boostedAfter = boosted(packets.length);
    facts.push(
      {
        label: "Dragon",
        value: live ? (dark ? "Dark Decay" : "White Flame") : "None",
      },
      { label: "Dragon duration", value: duration, unit: "s" },
      { label: "Attack interval", value: dark ? 1.25 : 1, unit: "s" },
      { label: "Fusion remaining", value: fusion - Number(tick && fusion > 0) },
      { label: "Cycle recipient", value: dark ? "Durin" : "Each other ally" },
      { label: "Cycle remaining", value: cycle },
      {
        label: "Active ally flat damage added",
        value: !dark && available ? s.atk * 0.6 : 0,
      },
      { label: "Cycle save chance", value: kit.has(4) ? 30 : 0, unit: "%" },
      { label: "Melt and Vaporize bonus", value: amplify * 100, unit: "%" },
      {
        label: "Reduced RES",
        value:
          shred.length && kit.talent("passive1").unlocked
            ? ["Pyro", ...shred].join(", ")
            : "None",
      },
      {
        label: "Team +50% after action",
        value:
          kit.has(2) && boostedAfter.length
            ? ["Pyro", ...boostedAfter].join(", ")
            : "None",
      },
      {
        label: "Enemy DEF reduction after action",
        value:
          kit.has(6) && (within(s.white, 6) || (!dark && (cast || tick)))
            ? 30
            : 0,
        unit: "%",
      },
    );
    return {
      facts,
      packets,
      onField: !ally && (action !== "dragon" || !!s.active),
      buffs: [
        kit.buff("passive1", {
          id: "white",
          target: "team",
          when: ({ element }) =>
            !!shred.length && (element === "Pyro" || shred.includes(element)),
          effect: () => ({ modifiers: { resReduction: 0.2 * rite } }),
        }),
        kit.buff("passive1", {
          id: "dark",
          target: "self",
          when: () => !!amplify,
          effect: () => ({
            reactionBonuses: { Melt: amplify, Vaporize: amplify },
          }),
        }),
        kit.buff(1, {
          id: "cycle",
          target: dark ? "self" : "allies",
          when: ({ actor, active, kind }) =>
            available &&
            (dark
              ? kind === "burst"
              : actor === active &&
                ["normal", "charged", "plunge", "skill", "burst"].includes(
                  kind,
                )),
          effect: () => ({
            modifiers: { flatBonus: s.atk * (dark ? 1.5 : 0.6) },
          }),
        }),
        kit.buff(2, {
          id: "elements",
          target: "team",
          when: ({ element, kindIndex = 0, actor }) => {
            const list = boosted(
              actor === "durin" ? kindIndex : packets.length,
            );
            return (
              !!list.length && (element === "Pyro" || list.includes(element))
            );
          },
          effect: () => ({ modifiers: { extraBonus: 0.5 } }),
        }),
        kit.buff(4, {
          id: "burst",
          target: "self",
          kind: "burst",
          effect: () => ({ modifiers: { extraBonus: 0.4 } }),
        }),
        kit.buff(6, {
          id: "ignore",
          target: "self",
          kind: "burst",
          effect: () => ({ modifiers: { defIgnore: dark ? 0.7 : 0.3 } }),
        }),
        kit.buff(6, {
          id: "defense",
          target: "team",
          when: ({ kindIndex = 0, actor }) =>
            within(s.white, 6) ||
            (!dark && (cast || tick) && (actor !== "durin" || kindIndex > 0)),
          effect: () => ({ modifiers: { defReduction: 0.3 } }),
        }),
      ],
    };
  },
} satisfies CombatAdapter;
