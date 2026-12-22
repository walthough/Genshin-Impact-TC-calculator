import { expect, it } from "vitest";
import { characterCombatAdapter } from "./characterCombat";
import { fact, preview } from "./combatPreviewFixture";
const p = (a: string, c = 6, s = {}, asc = 6) =>
  preview("lanyan", a, c, { atk: 1000, em: 200, ...s }, asc);
it("converts the shield only after A1 and checks charges", () => {
  const v = p("skill", 0, { absorbed: 2 });
  expect(fact(v, "Matching absorption")).toBeCloseTo(3920.3629 * 2.5);
  expect(fact(v, "Efficient element")).toBe("Hydro");
  expect(fact(p("skill", 0, { absorbed: 2 }, 0), "Efficient element")).toBe(
    "Anemo",
  );
  expect(fact(p("skill", 5), "Charges")).toBe(1);
  expect(fact(p("skill"), "Charges")).toBe(2);
});
it("splits C1 rings into Anemo and half-strength converted contacts", () => {
  const v = p("rings", 1, { absorbed: 3 });
  expect(v.packets).toHaveLength(12);
  expect(v.packets[0].base).toBeCloseTo(1580.56);
  expect(v.packets[1].base).toBeCloseTo(790.28);
  expect(p("rings", 1).packets).toHaveLength(3);
  expect(p("rings", 0, { absorbed: 3 }).packets).toHaveLength(6);
  expect(p("rings", 0, { absorbed: 3 }, 1).packets[1].base).toBeCloseTo(481.28);
  expect(() => p("rings", 1, { contacts: 4 })).toThrow();
});
it("repairs only live shields with cast stats, capped at original strength", () => {
  const s = {
    shield: 12.49,
    remaining: 30,
    restoreAge: 2,
    castAtk: 1000,
    atk: 2000,
  };
  expect(fact(p("restore", 2, s), "Restored absorption")).toBeCloseTo(
    3920.3629 * 0.4,
  );
  expect(
    fact(p("n2", 2, { ...s, remaining: 90 }), "Shield after event"),
  ).toBeCloseTo(3920.3629);
  for (const t of [{ shield: 12.5 }, { remaining: 0 }, { restoreAge: 1.99 }]) {
    expect(fact(p("restore", 2, { ...s, ...t }), "Restored absorption")).toBe(
      0,
    );
  }
});
it("checks all Burst hits and expires C4 at twelve seconds", () => {
  expect(p("burst", 5).packets.map((x) => x.base)).toEqual(
    Array(3).fill(expect.closeTo(3013.3 + 2012.4)),
  );
  expect(p("rings", 4, { burstAge: 11.99 }).packets[0].base).toBeCloseTo(
    2006.6,
  );
  expect(p("rings", 4, { burstAge: 12 }).packets[0].base).toBeCloseTo(1821.2);
});
it("evaluates every Lan Yan action at C6", () => {
  for (const a of Object.keys(characterCombatAdapter("lanyan")!.actions)) p(a);
});
it("distinguishes Anemo capacity and applies an observed reset only across casts", () => {
  const s = { remaining: 20, shield: 0.5, restoreAge: 1, absorbed: 1 };
  const value = (t = {}) =>
    fact(p("restore", 2, { ...s, ...t }), "Anemo absorption");
  expect(value()).toBeCloseTo(3920.3629 * 0.2);
  expect(value({ absorbed: 0 })).toBeCloseTo(3920.3629 * 0.5);
  expect(value({ reset: 1 })).toBeCloseTo(3920.3629 * 0.6);
  expect(value({ reset: 1, restoreAge: 0.5 })).toBeCloseTo(3920.3629 * 0.2);
  expect(value({ reset: 1, restoreAge: 0.1 })).toBeCloseTo(3920.3629 * 0.2);
});
