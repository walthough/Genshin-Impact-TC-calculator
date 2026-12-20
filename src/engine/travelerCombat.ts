import {
  absorbableElements,
  ageField,
  countField,
  standardAttacks,
  talentHit,
  type CombatAdapter,
  type Element,
  type Fact,
  type Field,
  type Inputs,
} from "./characterCombatDefinition";
import type { Buff } from "./buffs";
type Attunement = Exclude<Element, "Physical">;
const attacks = standardAttacks(5, 9);
export const travelerActions = {
  ...attacks.actions,
  charged: { label: "Charged attack" },
};
const blades = {
  Geo: ["Rockfell", "Shield or construct stacks (1s interval)", 3, 1.2],
  Dendro: ["Verdessence", "Core or Dew stacks (4s per source)", 3, 0.8],
  Anemo: ["Whirlwind", "Distinct elements", 2, 0.6],
  Hydro: ["Tidebound", "5% HP change stacks (4s interval)", 3, 1.5],
  Electro: ["Detonate", "Party Burst stacks", 3, 1],
  Pyro: ["Inferno", "Nightsoul Burst stacks", 2, 2],
  Cryo: [
    "Freezing Ice",
    "Stellar-Conduct or Stellar Swirl stacks (2s interval)",
    3,
    1.4,
  ],
} as const;
export function travelerFields(element: Attunement) {
  const [name, label, max] = blades[element];
  const fields: Record<string, Field> = {
    upgrade: countField("Enhanced Traveler talent unlocked (0 or 1)", 0, 1),
    specialAge: ageField("Time since " + name),
  };
  for (const type of Object.keys(blades))
    fields["res" + type] = countField(
      "Resonated with " + type + " (0 or 1)",
      1,
      1,
    );
  if (element === "Anemo")
    for (const type of absorbableElements)
      fields["blade" + type] = countField(type + " Blade stack", 0, 1);
  else fields.blades = countField(label, 0, max);
  return fields;
}
export function travelerAttack(
  element: Attunement,
  kit: Parameters<CombatAdapter["evaluate"]>[0],
  action: string,
  s: Inputs,
  infusion: Element = "Physical",
) {
  const n = kit.talent("combat1").parameters;
  const packets = attacks.packets(action, n, infusion);
  const facts: Fact[] = [];
  const res = (type: Attunement) => s.upgrade * s["res" + type];
  const hp = s.hp + 0.2 * s.baseHp * res("Hydro");
  const em = s.em + 60 * res("Dendro");
  const er = 20 * res("Electro");
  const buffs: Buff[] = [
    kit.buff("combat1", {
      id: "journeys",
      target: "self",
      when: () => !!s.upgrade,
      effect: () => ({
        stats: {
          critRate: 0.1 * res("Anemo"),
          critDamage: 0.2 * res("Cryo"),
          defPct: 0.2 * res("Geo"),
          atkPct: 0.2 * res("Pyro"),
          hpPct: 0.2 * res("Hydro"),
          em: 60 * res("Dendro"),
          er: er / 100,
        },
      }),
    }),
  ];
  if (s.upgrade)
    facts.push(
      { label: "Resonance ER bonus", value: er, unit: "%" },
      { label: "Resonance DEF bonus", value: 20 * res("Geo"), unit: "%" },
      { label: "Resonance HP bonus", value: 20 * res("Hydro"), unit: "%" },
      { label: "Resonance EM", value: 60 * res("Dendro") },
    );
  const [name, , threshold, extra] = blades[element];
  const winds = absorbableElements.filter((type) => s["blade" + type]);
  const stacks = element === "Anemo" ? winds.length : s.blades;
  const special =
    !!s.upgrade &&
    action === "charged" &&
    stacks >= threshold &&
    (s.specialAge < 0 || s.specialAge >= 15);
  if (action === "charged") {
    facts.push({ label: "Stamina cost", value: n.param8 });
    const pay = element === "Hydro" && s.hpPercent >= 50;
    const bonus = special ? extra + Number(pay) : 0;
    for (const [i, coefficient] of [n.param6, n.param7].entries())
      packets.push(
        talentHit(
          (special ? name : "Charged") + " " + (i + 1),
          "charged",
          special ? element : infusion,
          coefficient + bonus,
        ),
      );
    if (s.upgrade)
      facts.push({ label: "Stacks consumed", value: special ? stacks : 0 });
    if (special) {
      if (element === "Anemo")
        for (const type of winds)
          packets.push(talentHit(type + " Blade Wind", "charged", type, 0.5));
      if (element === "Dendro")
        for (const delay of [4, 8])
          packets.push(
            talentHit("Vinecore at " + delay + "s", "charged", "Dendro", 1.2),
          );
      if (element === "Electro") {
        packets.push(talentHit("Lightning at 3s", "charged", "Electro", 2));
        facts.push({ label: "Abundance Amulets", value: 1 });
      }
      if (element === "Hydro")
        facts.push({
          label: pay ? "HP spent" : "Healing",
          value: pay ? 0.1 * hp : 0.25 * hp * (1 + s.healingBonus / 100),
        });
      if (element === "Cryo")
        facts.push({ label: "Frostglow gained", value: 2 });
    }
  }
  return { packets, buffs, facts, em, hp, er, special };
}
