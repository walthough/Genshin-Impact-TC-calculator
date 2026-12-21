import { expect, it } from "vitest";
import { characterCombatAdapter } from "./characterCombat";
import { fact, preview } from "./combatPreviewFixture";
const f = (action: string, c = 6, s = {}, asc = 6) =>
  preview("freminet", action, c, { atk: 1000, baseAtk: 500, ...s }, asc);
it.each([
  [0, 2004.8, 0],
  [1, 1002.4, 486.88],
  [2, 701.68, 852.04],
  [3, 400.96, 1217.2],
  [4, 0, 2434.4],
])("releases Pressure %i in separate packets", (pressure, cryo, physical) => {
  const v = f("skill", 2, { pressure, pers: 9.99, shatter: 4.99, cryo: 20 });
  expect(v.packets).toHaveLength(cryo && physical ? 2 : 1);
  for (const p of v.packets) {
    expect(p.base).toBeCloseTo(p.element === "Cryo" ? cryo : physical);
    expect(p.effectiveResistance).toBeCloseTo(p.element === "Cryo" ? 0.3 : 0.1);
    expect(p.bonusMultiplier).toBeCloseTo(1.4);
    expect(p.rate).toBeCloseTo(0.2);
  }
  expect(fact(v, "Energy restored")).toBe(pressure === 4 ? 3 : 2);
  expect(fact(v, "Skill cooldown reduction")).toBe(pressure === 4 ? 0 : 1);
  expect(fact(v, "Pers time remaining")).toBe(0);
});
it("doubles Frost and pressure gain only in Hunter", () => {
  const v = f("n1", 6, { pers: 2, hunter: 9.99, pressure: 1 });
  expect(v.packets[0].base).toBeCloseTo(1077.461);
  expect(v.packets[1].base).toBeCloseTo(179);
  expect(fact(v, "Pressure after action")).toBe(3);
  expect(f("n1", 6, { pers: 2, hunter: 10 }).packets[1].base).toBeCloseTo(89.5);
  const thrust = f("skill", 0, { pers: 10, hunter: 1, thorn: 9 });
  expect(thrust.packets.map((x) => x.base)).toEqual([830.4, 144]);
  expect(fact(thrust, "Skill cooldown")).toBe(3);
  expect(f("skill", 0, { thorn: 8.99 }).packets).toHaveLength(1);
  expect(
    fact(f("burst", 0, { pers: 3, pressure: 2 }), "Pressure after action"),
  ).toBe(2);
});
it("replaces normals at full pressure unless the actor jumped", () => {
  const s = { pers: 5, pressure: 4, shatter: 5 };
  const v = f("n2", 5, s);
  expect(v.packets[0].base).toBeCloseTo(3043);
  expect(v.packets[0].bonusMultiplier).toBe(1);
  expect(f("n2", 5, { ...s, jump: 1 }).packets[0].kind).toBe("normal");
  expect(f("skill", 5, { ...s, jump: 1 }).packets[0].kind).toBe("skill");
  expect(() => f("n2", 5, { pressure: 5 })).toThrow();
});
it("gates reaction stacks and independently caps ATK and CRIT DMG", () => {
  const s = { last: 0.3, stacks: 2 };
  const v = f("shatter", 6, s);
  expect(fact(v, "Shatter damage")).toBeCloseTo(1446.853458 * 3 * 0.9);
  expect(fact(v, "Reaction stacks after event")).toBe(3);
  expect(
    fact(
      f("reaction", 6, { last: 0.299, stacks: 2 }),
      "Reaction stacks after event",
    ),
  ).toBe(2);
  const p = f("burst", 6, { last: 5.99, stacks: 3 }).packets[0];
  expect(p.base).toBeCloseTo(1090 * 3.184);
  expect(p.critical).toBeCloseTo(p.normal * 1.86);
  expect(f("burst", 6, { last: 6, stacks: 3 }).packets[0].base).toBeCloseTo(
    3184,
  );
  expect(fact(f("skill", 0, { pers: 1 }, 0), "Skill cooldown reduction")).toBe(
    0,
  );
  for (const action of Object.keys(characterCombatAdapter("freminet")!.actions))
    f(action);
});
