import { expect, it } from "vitest";
import { characterCombatAdapter } from "./characterCombat";
import { fact, preview } from "./combatPreviewFixture";
const p = (a: string, c = 6, s = {}, asc = 6) =>
  preview("mona", a, c, { atk: 1000, ...s }, asc);
it("applies Omen and C4 to the pop before C1", () => {
  const v = p("pop", 4, { er: 200 });
  const hit = v.packets[0];
  expect(hit.base).toBe(5530);
  expect(hit.bonusMultiplier).toBeCloseTo(1.88);
  expect(hit.rate).toBe(0.2);
  expect(fact(v, "C1 reaction bonus before hit")).toBe(0);
  expect(fact(v, "C1 reaction bonus after hit")).toBe(15);
  expect(p("tick", 4, { omen: 4.5 }).packets[0].rate).toBe(0.05);
  expect(p("tick", 4, { bubble: 7.99 }).packets[0].rate).toBe(0.2);
});
it("checks nearby Torrent threshold and A1 scaling", () => {
  expect(p("sprint", 5, { sprintTime: 1.99 }).packets).toHaveLength(0);
  const v = p("sprint", 5, { sprintTime: 2 });
  expect(v.packets[0].base).toBe(830);
  expect(fact(v, "Stamina cost")).toBe(40);
  expect(p("sprint", 0, { sprintTime: 2 }, 0).packets).toHaveLength(0);
});
it("resolves automatic C2 as a separate stamina-free hit", () => {
  const s = { hexerei: 1, guarantee: 4.99, c2: 5 };
  const label = "Resolve C2 charged hit separately";
  expect(fact(p("n1", 2, s), label)).toBe(1);
  expect(fact(p("n1", 2, { ...s, c2: 4.99 }), label)).toBe(0);
  expect(fact(p("n1", 2, { roll: 1 }), label)).toBe(1);
  expect(fact(p("auto", 2, s), "Stamina cost")).toBe(0);
  expect(fact(p("auto", 2, s), "Party EM after hit")).toBe(80);
  expect(() => p("auto", 1)).toThrow();
});
it("tracks independent extension and Mercury gates", () => {
  const s = {
    hexerei: 1,
    omen: 1,
    extensions: 3,
    extend: 0.5,
    first: 0.1,
    second: 7.99,
    third: 8,
  };
  const v = p("n2", 6, s);
  expect(fact(v, "Post-pop duration")).toBe(12.5);
  expect(fact(v, "Mercury stacks after event")).toBe(3);
  const early = p("n2", 6, { ...s, extend: 0.49, first: 0.09 });
  expect(fact(early, "Post-pop duration")).toBe(10.5);
  expect(fact(early, "Mercury stacks after event")).toBe(2);
  expect(fact(p("vape", 6, s), "Mercury Vaporize bonus")).toBe(10);
  expect(fact(p("vape", 6, s), "Mercury stacks after event")).toBe(0);
});
it("separates C6 additive and Rite multiplier", () => {
  const s = { hexerei: 1, omen: 1, torrentAge: 7.99, seconds: 3 };
  const v = p("charged", 6, s).packets[0];
  expect(v.base).toBeCloseTo(2994.4);
  expect(v.bonusMultiplier).toBeCloseTo(3.48);
  expect(v.critical).toBeCloseTo(v.normal * 1.65);
  const plain = p("charged", 6, { ...s, torrentAge: 8, hexerei: 0 }).packets[0];
  expect(plain.base).toBeCloseTo(1497.2);
  expect(plain.bonusMultiplier).toBeCloseTo(1.68);
});
it("evaluates every Mona action at C6", () => {
  for (const a of Object.keys(characterCombatAdapter("mona")!.actions)) p(a);
});

it("keeps shared DMG bonus independent of Torrent age", () => {
  expect(
    p("charged", 6, { bonus: 30, torrentAge: 8, seconds: 3 }).packets[0]
      .bonusMultiplier,
  ).toBeCloseTo(1.5);
});
