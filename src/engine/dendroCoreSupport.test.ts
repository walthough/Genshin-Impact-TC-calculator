import { expect, it } from "vitest";
import catalog from "../data/generated/kits.json?raw";
import {
  characterCombatAdapter,
  evaluateCharacterCombat,
} from "./characterCombat";
import type { Kit } from "./talents";

const kits: Kit[] = JSON.parse(catalog);

function preview(
  slug: string,
  action: string,
  constellation: number,
  inputs = {},
  ascension = 6,
) {
  const kit = kits.find((entry) => entry.slug === slug)!;
  return evaluateCharacterCombat(
    kit,
    { ascension, constellation, trained: {} },
    action,
    inputs,
  );
}

function fact(result: ReturnType<typeof preview>, label: string) {
  return result.facts.find((row) => row.label === label)?.value;
}
const b = (action: string, c = 6, s = {}, asc = 6) =>
  preview("baizhu", action, c, { atk: 1000, hp: 50000, ...s }, asc);
const k = (action: string, c = 6, s = {}, asc = 6) =>
  preview("kaveh", action, c, { atk: 1000, dome: 1, ...s }, asc);
it("splits Baizhu N3 and switches from healing to Dendro at half HP", () => {
  const v = b("n3", 0, { activeHp: 50 });
  expect(v.packets.map((x) => x.base)).toEqual([225.416, 225.416]);
  expect(v.packets[0].bonusMultiplier).toBe(1.25);
  expect(b("n3", 0, { activeHp: 49 }).packets[0].bonusMultiplier).toBe(1);
  expect(b("n3", 0, {}, 0).packets[0].bonusMultiplier).toBe(1);
  const r = b("skill", 1, { hits: 0, activeHp: 49 });
  expect(r.packets).toHaveLength(0);
  expect(fact(r, "Charges")).toBe(2);
  expect(fact(r, "Healing per party member")).toBeCloseTo(4770.3755 * 1.2);
});
it("creates one C6 shield per Sprite and checks Splice cooldown", () => {
  const v = b("skill", 6, { shield: 1 });
  expect(v.packets.map((x) => x.base)).toEqual([990, 990, 990, 5213.3]);
  expect(fact(v, "Against Dendro")).toBeCloseTo(602.0782 * 2.5);
  expect(fact(b("skill", 6, { hits: 0 }), "Shield absorption")).toBeUndefined();
  expect(b("splice", 6, { previous: 4.999 }).packets).toHaveLength(0);
  const hit = b("splice", 6, { previous: 5 });
  expect(hit.packets[0].base).toBe(2500);
  expect(fact(hit, "Healing per party member")).toBeCloseTo(6020.78235 * 0.2);
  expect(() => b("skill", 6, { hits: 4 })).toThrow();
});
it("releases once at refresh and skips previously shattered shields", () => {
  const v = b("pulse", 3, { pulse: 5, shield: 2.5 });
  expect(fact(v, "Time since Burst")).toBe(12.5);
  expect(fact(v, "Active shield healing")).toBeCloseTo(3913.50854);
  expect(v.packets[0].base).toBeCloseTo(1213.3);
  expect(b("pulse").packets).toHaveLength(0);
  expect(b("break", 0, { shield: 2.49 }).packets[0].base).toBeCloseTo(970.64);
  expect(b("expiry", 0, { shield: 2.5 }).packets).toHaveLength(1);
  expect(b("break", 0, { shield: 2.5 }).packets).toHaveLength(0);
});
it("separates the healed recipient timer and team EM", () => {
  const v = b("n1", 4, { favor: 5.99, burstAge: 14.99, hp: 60000 });
  expect(fact(v, "Party EM bonus")).toBe(80);
  expect(fact(v, "Lunar-Bloom bonus")).toBe(35);
  expect(fact(v, "Aggravate and Spread bonus")).toBe(40);
  const end = b("n1", 4, { favor: 6, burstAge: 15 });
  expect(fact(end, "Party EM bonus")).toBe(0);
  expect(fact(end, "Lunar-Bloom bonus")).toBe(0);
  expect(fact(b("break", 0, { shield: 1 }, 3), "Lunar-Bloom bonus")).toBe(0);
});
it("retains Bloom ownership and limits C4 to Kaveh", () => {
  const base = 2 * 1446.853458 * 0.9;
  expect(fact(k("core"), "Core damage")).toBeCloseTo(base * 1.9436);
  expect(
    fact(k("core", 6, { ally: 1, allyEm: 500 }), "Core damage"),
  ).toBeCloseTo(base * (1.3436 + 3.2));
  expect(fact(k("core", 6, { dome: 12 }), "Core damage")).toBeCloseTo(
    base * 1.6,
  );
  expect(fact(k("core", 0), "Core damage")).toBeCloseTo(base * 1.27488);
  expect(k("burst").packets[0].base).toBe(2000);
  expect(k("skill").packets[0].base).toBe(2550);
});
it("gates Light and EM independently on converted hits", () => {
  const v = k("spin", 6, { gain: 0.1, light: 3, stacks: 3 });
  expect(v.packets.map((x) => x.base)).toEqual([expect.closeTo(531.48), 618]);
  expect(fact(v, "EM after action")).toBe(100);
  expect(fact(k("high", 6, { stacks: 4 }), "EM after action")).toBe(100);
  const early = k("finish", 6, { gain: 0.099, light: 2.99 });
  expect(early.packets).toHaveLength(1);
  expect(fact(early, "EM after action")).toBe(0);
  expect(k("n1").packets[0].element).toBe("Dendro");
  const end = k("n1", 6, { dome: 12, stacks: 4 });
  expect(end.packets[0].element).toBe("Physical");
  expect(fact(end, "EM after action")).toBe(0);
  expect(fact(end, "Normal ATK speed bonus")).toBe(0);
});
it("applies incoming healing additively and respects core damage ICD", () => {
  const s = { skillAge: 2.99, heal: 0.5, em: 200, healingBonus: 10, stacks: 4 };
  expect(fact(k("damage", 1, s), "Self healing")).toBeCloseTo(1215);
  expect(
    fact(k("damage", 1, { ...s, skillAge: 3 }), "Self healing"),
  ).toBeCloseTo(990);
  expect(fact(k("damage", 1, { ...s, heal: 0.49 }), "Self healing")).toBe(0);
  expect(fact(k("damage", 0, s, 0), "Self healing")).toBe(0);
});
it.each(["baizhu", "kaveh"])(
  "evaluates every catalog action for %s at C6",
  (slug) => {
    for (const action of Object.keys(characterCombatAdapter(slug)!.actions))
      preview(slug, action, 6);
  },
);

const nilou = (action: string, c = 6, s = {}, asc = 6) =>
  preview("nilou", action, c, { hp: 50000, ...s }, asc);
it("ends Pirouette on the selected third step and distinguishes Prayer repeats", () => {
  const s = { pirouette: 9.99, step: 3 };
  const v = nilou("n1", 6, s);
  expect(v.packets[0].base).toBeCloseTo(4480.5);
  expect(v.packets[0].bonusMultiplier).toBe(1.65);
  expect(fact(v, "Energy restored")).toBe(15);
  const repeat = nilou("n3", 6, { prayer: 7.99 });
  expect(fact(repeat, "Energy restored")).toBe(0);
  expect(repeat.packets[0].kind).toBe("skill");
  expect(nilou("charged", 6, s).packets).toHaveLength(0);
  expect(nilou("charged", 6, { prayer: 8 }).packets).toHaveLength(2);
  expect(() => nilou("n1", 6, { ...s, prayer: 1 })).toThrow();
});
it("creates Aura on completion even without C4 hit", () => {
  const v = nilou("wheel", 6, { pirouette: 2, step: 3, miss: 1 });
  expect(fact(v, "Tranquility Aura remaining")).toBe(18);
  expect(fact(v, "Energy restored")).toBe(0);
  expect(fact(v, "Bountiful Cores")).toMatch(/^Yes/);
  expect(nilou("wheel", 6, { pirouette: 10 }).packets).toHaveLength(0);
  expect(
    nilou("wheel", 0, { pirouette: 2, step: 3 }).packets[0].base,
  ).toBeCloseTo(2530.8);
  expect(fact(nilou("n1", 1, { aura: 18 }), "Tranquility Aura remaining")).toBe(
    0,
  );
});
it("uses the Bloom creator's EM and Nilou's continuous capped HP scaling", () => {
  const s = { bounty: 29.99, ally: 1, allyEm: 400, mastery: 9.99, bloom: 9 };
  expect(fact(nilou("core", 6, s), "Core damage")).toBeCloseTo(
    2 * 1446.853458 * (1 + 3.2 + 1.8) * 1.125,
  );
  const bonus = (hp: number) =>
    fact(nilou("core", 0, { ...s, hp }), "Bountiful Core bonus");
  expect(bonus(30000)).toBe(0);
  expect(bonus(30500)).toBeCloseTo(4.5);
  expect(bonus(74445)).toBe(400);
  for (const input of [{ valid: 0 }, { bounty: 30 }])
    expect(
      fact(nilou("core", 6, { ...s, ...input }), "Bountiful Core bonus"),
    ).toBe(0);
  expect(fact(nilou("dendro", 0, s, 0), "Party EM bonus")).toBe(0);
  expect(fact(nilou("dendro", 0, { bounty: 1 }), "Party EM bonus")).toBe(100);
});
it("checks independent Hydro reduction, C4 and C6 on delayed Aeon", () => {
  const v = nilou("burst", 6, { hydro: 9.9, third: 7.99, hp: 60000 })
    .packets[0];
  expect(v.base).toBeCloseTo(13824);
  expect(v.effectiveResistance).toBeCloseTo(-0.25);
  expect(v.bonusMultiplier).toBe(1.5);
  expect(v.rate).toBeCloseTo(0.35);
  expect(v.critical).toBeCloseTo(v.normal * 2.1);
  const end = nilou("aeon", 6, { hydro: 10, third: 8 }).packets[0];
  expect(end.base).toBeCloseTo(14080);
  expect(end.effectiveResistance).toBe(0.1);
  expect(end.bonusMultiplier).toBe(1);
  for (const action of Object.keys(characterCombatAdapter("nilou")!.actions))
    nilou(action);
});

const nahida = (action: string, c = 6, s = {}, asc = 6) =>
  preview(
    "nahida",
    action,
    c,
    { atk: 1000, em: 200, mark: 1, field: 1, ...s },
    asc,
  );
it("applies Shrine tiers and keeps A1 off off-field Nahida", () => {
  const s = {
    pyro: 1,
    electro: 1,
    hydro: 1,
    highest: 1200,
    off: 1,
    last: 2.035,
  };
  const v = nahida("karma", 6, s);
  expect(fact(v, "Shrine duration")).toBeCloseTo(21.27);
  expect(fact(v, "Active EM bonus")).toBe(250);
  expect(v.packets[0].base).toBeCloseTo(1290 + 2.58 * 300);
  expect(v.packets[0].bonusMultiplier).toBeCloseTo(1.379);
  expect(nahida("karma", 6, { ...s, last: 2.034 }).packets).toHaveLength(0);
  expect(nahida("karma", 6, { ...s, off: 0 }).packets[0].base).toBeCloseTo(
    1290 + 2.58 * 550,
  );
  expect(() => nahida("karma", 6, { ...s, pyro: 2 })).toThrow();
});
it("checks C6 charge, cooldown and duration without buffing the trigger", () => {
  const s = { used: 5, previous: 0.2, field: 9.99, em: 1000, others: 3 };
  const v = nahida("charged", 6, s);
  expect(v.packets[0].base).toBe(1320);
  expect(v.packets[0].bonusMultiplier).toBe(1);
  expect(v.packets[1].base).toBe(7640);
  expect(v.packets[1].bonusMultiplier).toBeCloseTo(1.986);
  expect(v.packets[1].rate).toBeCloseTo(0.29);
  for (const input of [
    { used: 6 },
    { previous: 0.199 },
    { field: 10 },
    { mark: 25 },
  ])
    expect(nahida("n1", 6, { ...s, ...input }).packets).toHaveLength(1);
  expect(nahida("high").packets).toHaveLength(1);
});
it("separates C2 mark eligibility from a previously applied DEF reduction", () => {
  const v = nahida("press", 2, { quicken: 7.999, otherRate: 90 });
  expect(v.packets[0].effectiveDefReduction).toBe(0.3);
  expect(fact(v, "Burning, Bloom, Hyperbloom and Burgeon CRIT Rate")).toBe(100);
  expect(fact(v, "Lunar-Bloom CRIT DMG bonus")).toBe(20);
  const end = nahida("hold", 3, { mark: 25, quicken: 8 });
  expect(end.packets[0].effectiveDefReduction).toBe(0);
  expect(end.packets[0].base).toBeCloseTo(1630);
  expect(fact(end, "Lunar-Bloom CRIT DMG bonus")).toBe(0);
  expect(nahida("karma", 0, { mark: 25 }).packets).toHaveLength(0);
  expect(() => nahida("karma", 6, { others: 8 })).toThrow();
});
it("gates Nahida passives and checks all actions", () => {
  expect(nahida("karma", 0, {}, 0).packets[0].base).toBeCloseTo(1444.8);
  expect(nahida("karma", 0, {}, 3).packets[0].bonusMultiplier).toBe(1);
  expect(nahida("karma", 0, { field: 15 }).packets[0].bonusMultiplier).toBe(1);
  for (const action of Object.keys(characterCombatAdapter("nahida")!.actions))
    nahida(action);
});

const al = (action: string, c = 6, s = {}, asc = 6) =>
  preview("alhaitham", action, c, { atk: 1000, em: 200, ...s }, asc);
it("converts split normal hits and removes only one mirror per interval", () => {
  const v = al("n3", 0, { mirrors: 3, elapsed: 4 });
  expect(v.packets.map((x) => x.base)).toEqual([
    expect.closeTo(341.785),
    expect.closeTo(341.785),
    expect.closeTo(940.8),
    expect.closeTo(940.8),
  ]);
  expect(v.packets[0].element).toBe("Dendro");
  expect(al("n1", 0, { mirrors: 3, elapsed: 12 }).packets[0].element).toBe(
    "Physical",
  );
  expect(al("n1", 0, { mirrors: 3, elapsed: 3.99 }).packets).toHaveLength(4);
  expect(() => al("n1", 0, { mirrors: 4 })).toThrow();
});
it("checks mirror count after A1 and separate C1 timer", () => {
  const s = {
    mirrors: 2,
    a1: 12,
    projection: 1.6,
    reduction: 1,
    first: 7.99,
    second: 8,
  };
  const v = al("low", 3, s);
  expect(v.packets).toHaveLength(4);
  expect(v.packets[1].base).toBeCloseTo(1344);
  expect(v.packets[1].bonusMultiplier).toBeCloseTo(1.3);
  expect(fact(v, "Skill cooldown reduction")).toBe(1.2);
  expect(
    fact(al("low", 3, { ...s, reduction: 0.99 }), "Skill cooldown reduction"),
  ).toBe(0);
  expect(al("low", 3, { ...s, a1: 11.99 }).packets).toHaveLength(3);
  expect(al("low", 3, { ...s, projection: 1.599 }).packets).toHaveLength(1);
  expect(al("high", 0, {}, 0).packets).toHaveLength(1);
});
it("consumes all mirrors before delayed generation and resets C4", () => {
  const v = al("burst", 5, { mirrors: 2, spent: 3, burstAge: 14 });
  expect(v.packets).toHaveLength(8);
  expect(v.packets[0].base).toBeCloseTo(1763.2);
  expect(fact(v, "Mirrors after event")).toBe(0);
  expect(fact(v, "Mirrors generated after 2s")).toBe(1);
  expect(fact(v, "Other party members’ EM bonus")).toBe(60);
  expect(fact(v, "Dendro bonus")).toBe(10);
  expect(fact(al("refund", 5, { spent: 2 }), "Mirrors after event")).toBe(1);
  expect(fact(al("n1", 5, { spent: 2, burstAge: 15 }), "Dendro bonus")).toBe(0);
  expect(al("burst", 6, { mirrors: 3 }).packets).toHaveLength(10);
});
it("extends C6 on overflow and caps independent EM gains", () => {
  const v = al("refund", 6, {
    spent: 3,
    mirrors: 1,
    first: 3,
    second: 5,
    remaining: 2,
  });
  expect(fact(v, "C6 CRIT time remaining")).toBe(8);
  expect(fact(v, "Mirrors after event")).toBe(3);
  expect(fact(v, "C2 EM after event")).toBe(200);
  expect(fact(al("skill", 2), "Mirrors after event")).toBe(2);
  expect(al("skill", 0).packets[0].base).toBeCloseTo(2245.76);
  expect(al("skill", 6, { mirrors: 3 }).packets[0].rate).toBeCloseTo(0.15);
  for (const action of Object.keys(
    characterCombatAdapter("alhaitham")!.actions,
  ))
    al(action);
});

it("starts Nilou C2 after qualifying Hydro damage and refreshes independently", () => {
  const key = "Hydro RES reduction remaining after hit";
  const first = nilou("burst", 2, { bounty: 29.99 });
  expect(first.packets[0].effectiveResistance).toBe(0.1);
  expect(fact(first, key)).toBe(10);
  expect(fact(nilou("aeon", 2, { bounty: 30, hydro: 1 }), key)).toBe(9);
  expect(
    fact(nilou("wheel", 2, { bounty: 1, pirouette: 1, miss: 1 }), key),
  ).toBe(0);
  expect(fact(nilou("burst", 1, { bounty: 1 }), key)).toBeUndefined();
});
it("starts Dendro reduction after Bloom or Lunar-Bloom without changing the triggering core", () => {
  const key = "Dendro RES reduction remaining after hit";
  const first = nilou("core", 2, { bloom: 10 });
  expect(fact(first, "Core damage")).toBeCloseTo(2 * 1446.853458 * 0.9);
  expect(fact(first, key)).toBe(10);
  const lunar = nilou("lunar", 2, { hydro: 6, bloom: 4 });
  expect(fact(lunar, key)).toBe(10);
  expect(fact(lunar, "Hydro RES reduction remaining after hit")).toBe(4);
  expect(lunar.packets).toHaveLength(0);
});
