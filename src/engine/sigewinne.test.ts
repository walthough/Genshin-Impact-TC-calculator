import { expect, it } from "vitest";
import { characterCombatAdapter } from "./characterCombat";
import { fact, preview } from "./combatPreviewFixture";
const p = (a: string, c = 6, s = {}, asc = 6) =>
  preview("sigewinne", a, c, { hp: 50000, ...s }, asc);
it("retains Hold through the fourth C1 impact and separates Ousia", () => {
  const v = p("bounce", 1, { tier: 2, index: 4, blade: 10 });
  expect(v.packets.map((x) => x.base)).toEqual([
    expect.closeTo(1254),
    expect.closeTo(342),
  ]);
  expect(fact(v, "Other member healing")).toBeCloseTo(1669.6314 * 1.1);
  expect(
    p("bounce", 1, { tier: 2, index: 5, blade: 9.99 }).packets.map(
      (x) => x.base,
    ),
  ).toEqual([expect.closeTo(1197)]);
  expect(() => p("bounce", 0, { index: 6 })).toThrow();
});
it("heals even without a target and applies capped party Bonds", () => {
  const v = p("bounce", 3, { index: 8, enemy: 0, partyBond: 12000 });
  expect(v.packets).toHaveLength(0);
  expect(fact(v, "Self healing")).toBe(32500);
  expect(fact(v, "Other member healing")).toBeCloseTo(2107.2738 * 1.3);
  expect(fact(p("bounce", 0, { index: 4 }), "Self healing")).toBe(0);
  expect(
    fact(p("bounce", 0, { index: 5, partyBond: 12000 }, 0), "Self healing"),
  ).toBe(25000);
});
it("uses a shared quota only on other off-field Skill damage", () => {
  const s = { rest: 17.99, stacks: 10, hp: 70000 };
  expect(fact(p("ally", 0, s), "Ally Skill additive damage")).toBe(2800);
  expect(fact(p("ally", 1, s), "Ally Skill additive damage")).toBe(3500);
  expect(fact(p("ally", 1, s), "Stacks after event")).toBe(9);
  expect(fact(p("bounce", 1, s), "Stacks after event")).toBe(11);
  for (const t of [{ off: 0 }, { stacks: 0 }, { rest: 18 }, { hp: 30000 }])
    expect(
      fact(p("ally", 1, { ...s, ...t }), "Ally Skill additive damage"),
    ).toBe(0);
});
it("caps droplet pickup, Bond refunds and C2 shield absorption", () => {
  const v = p("burst", 4, { drops: 3 });
  expect(fact(v, "Bond gained")).toBe(10000);
  expect(fact(v, "Against Hydro")).toBe(37500);
  expect(fact(v, "Duration")).toBe(5.5);
  expect(fact(p("clear", 0, { cleared: 9999 }), "Energy restored")).toBe(4);
  expect(fact(p("clear", 0, { cleared: 12000 }), "Energy restored")).toBe(5);
});
it("uses prior hits and healing for each wave", () => {
  const v = p("wave", 6, { shred: 8, heal: 14.99, rest: 1 });
  const hit = v.packets[0];
  expect(hit.base).toBeCloseTo(7356.75);
  expect(hit.bonusMultiplier).toBe(1.08);
  expect(hit.effectiveResistance).toBe(0.1);
  expect(fact(v, "Hydro RES reduction after hit")).toBe(35);
  expect(hit.rate).toBeCloseTo(0.25);
  expect(hit.critical).toBeCloseTo(hit.normal * 2.6);
  const next = p("wave", 6, { shred: 0, heal: 15 }).packets[0];
  expect(next.rate).toBe(0.05);
  expect(next.effectiveResistance).toBeCloseTo(-0.25);
});
it("evaluates every Sigewinne action at C6", () => {
  for (const a of Object.keys(characterCombatAdapter("sigewinne")!.actions))
    p(a);
});
it("refunds each complete 2000 Bond and reaches A1 caps at 65000 HP", () => {
  for (let energy = 0; energy <= 5; energy++)
    expect(
      fact(p("clear", 0, { cleared: energy * 2000 }), "Energy restored"),
    ).toBe(energy);
  for (const [hp, base, enhanced] of [
    [31000, 80, 100],
    [64000, 2720, 3400],
    [65000, 2800, 3500],
  ]) {
    const s = { hp, rest: 0, stacks: 1 };
    expect(fact(p("ally", 0, s), "Ally Skill additive damage")).toBe(base);
    expect(fact(p("ally", 1, s), "Ally Skill additive damage")).toBe(enhanced);
  }
});
