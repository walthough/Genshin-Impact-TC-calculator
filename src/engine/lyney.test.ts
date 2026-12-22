import { expect, it } from "vitest";
import { characterCombatAdapter } from "./characterCombat";
import { fact, preview } from "./combatPreviewFixture";
const l = (action: string, c = 6, s = {}, asc = 6) =>
  preview("lyney", action, c, { atk: 1000, hp: 20000, ...s }, asc);
it("limits arrow HP loss and separates C1 stacks", () => {
  const v = l("prop", 1, { hpPercent: 63, double: 15 });
  expect(fact(v, "HP consumed")).toBe(600);
  expect(fact(v, "Prop Surplus after action")).toBe(2);
  expect(fact(v, "New Hats with A1")).toBe(2);
  expect(
    fact(l("prop", 1, { hpPercent: 60 }), "Prop Surplus after action"),
  ).toBe(1);
  expect(fact(l("prop", 1, { double: 14.99 }), "Hats summoned")).toBe(1);
  expect(fact(l("prop", 1, { stacks: 4 }), "Prop Surplus after action")).toBe(
    5,
  );
  expect(fact(l("prop", 1, { taunt: 4.99 }), "Can taunt")).toBe("No");
});
it("detonates live Hats with independent A1 eligibility", () => {
  const s = { first: 3.99, second: 1, paid: 1, stacks: 5 };
  const v = l("skill", 1, s);
  expect(v.packets.map((x) => x.base)).toEqual([
    expect.closeTo(4332),
    2920,
    2120,
  ]);
  expect(fact(v, "Healing")).toBe(20000);
  expect(fact(v, "Energy restored")).toBe(3);
  expect(fact(l("skill", 1, { ...s, first: 4 }), "Energy restored")).toBe(0);
  expect(fact(l("skill", 1, { ...s, idle: 30 }), "Healing")).toBe(0);
  expect(() => l("skill", 0, s)).toThrow();
  expect(l("strike", 0, { paid: 1 }, 0).packets[0].base).toBe(2120);
});
it("limits weak point and distance to direct arrow and applies C4 afterward", () => {
  const v = l("prop", 6, {
    flight: 0.8,
    weakPoint: 1,
    shred: 6,
    pyro: 1,
    allies: 3,
    thorn: 6,
  });
  expect(v.packets[0].base).toBeCloseTo(2160 * 0.8);
  expect(v.packets[0].rate).toBe(1);
  expect(v.packets[0].effectiveResistance).toBe(0.1);
  expect(v.packets[2].base).toBeCloseTo(2120);
  expect(v.packets[2].rate).toBe(0.05);
  expect(v.packets[2].effectiveResistance).toBeCloseTo(-0.1);
  expect(v.packets[2].bonusMultiplier).toBe(2);
});
it("limits Cat contact and caps Focus after six seconds", () => {
  const v = l("burst", 5, { focus: 6 });
  expect(v.packets.map((x) => x.base)).toEqual([1925, 5175]);
  expect(v.packets[0].critical).toBeCloseTo(v.packets[0].normal * 2.1);
  expect(l("burst", 5, { contact: 0 }).packets).toHaveLength(1);
  expect(fact(v, "Prop Surplus after action")).toBe(1);
});
it("evaluates every lyney action at C6", () => {
  for (const action of Object.keys(characterCombatAdapter("lyney")!.actions))
    preview("lyney", action, 6);
});

it("counts only live Hats displaced by single and double summons", () => {
  const key = "Live Hats replaced";
  expect(fact(l("prop", 0, { first: 3.99 }), key)).toBe(1);
  expect(fact(l("prop", 1, { first: 3, second: 2 }), key)).toBe(2);
  expect(fact(l("prop", 1, { first: 4, second: 2, double: 14 }), key)).toBe(0);
  expect(fact(l("burst", 1, { first: 2, second: 1 }), key)).toBe(1);
});
it("refreshes C4 on the Hat hit and leaves Skill damage at prior RES", () => {
  const key = "Pyro RES reduction remaining after action";
  const v = l("skill", 4, { first: 2, second: 1 });
  expect(v.packets.map((p) => p.effectiveResistance)).toEqual([0.1, 0.1, -0.1]);
  expect(fact(v, key)).toBe(6);
  expect(fact(l("aim", 4, { shred: 5 }), key)).toBe(1);
  expect(fact(l("fire", 3), key)).toBeUndefined();
});
