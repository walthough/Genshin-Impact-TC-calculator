import { it, expect } from "vitest";
import { characterCombatAdapter } from "./characterCombat";
import { preview, fact } from "./combatPreviewFixture";
import { resolveBuffs } from "./buffs";
const p = (a: string, c = 6, s = {}, asc = 6) =>
  preview(
    "yumemizukimizuki",
    a,
    c,
    { atk: 1000, em: 400, element: 1, ...s },
    asc,
  );
it("extends only on live reactions at least 0.3s apart and stops after two", () => {
  const label = "Dreamdrifter remaining";
  expect(fact(p("swirl", 0, { age: 4, last: 0.3 }), label)).toBe(3.5);
  expect(fact(p("stellar", 0, { age: 4, last: 0.299 }), label)).toBe(1);
  expect(fact(p("stellar", 0, { age: 6, extensions: 1 }), label)).toBe(4);
  expect(fact(p("stellar", 0, { age: 8, extensions: 2 }), label)).toBe(2);
  expect(fact(p("swirl", 0, { age: 4 }, 0), label)).toBe(1);
  expect(p("tick", 0, { age: 5 }).packets).toHaveLength(0);
  expect(p("skill", 0, { age: 1 }).packets).toHaveLength(0);
  expect(p("skill", 0).packets[0].base).toBeCloseTo(577.44);
  expect(() => p("n1", 0, { age: 1 })).toThrow();
});
it("adds C1 before resistance, separates C6 fixed CRIT and expires A4", () => {
  const v = p("swirl", 6, {
    age: 2.99,
    ally: 3.99,
    critRate: 100,
    critDamage: 300,
  });
  const raw = 1446.853458 * 0.6 * (1 + (16 * 500) / 2500 + 1.35);
  expect(v.swirl?.normal).toBeCloseTo((raw + 5500) * 0.9, 1);
  expect(v.swirl?.critical).toBeCloseTo((raw + 5500) * 1.8, 1);
  expect(v.swirl?.average).toBeCloseTo((raw + 5500) * 1.17, 1);
  expect(p("swirl", 6, { age: 3, ally: 4 }).swirl?.em).toBe(400);
  expect(p("swirl", 6, { age: 3 }).swirl?.normal).toBeCloseTo(
    1446.853458 * 0.6 * (1 + 16 / 6 + 1.08) * 0.9,
    1,
  );
  expect(fact(p("swirl", 1, { age: 3.5 }), "C1 mark consumed now")).toBe("Yes");
  expect(
    fact(p("swirl", 1, { age: 3.5, consumed: 1 }), "C1 mark consumed now"),
  ).toBe("No");
});
it("keeps C2 entry EM separate from A4 and limits Revelation shred", () => {
  const v = p("tick", 2, { age: 2, entry: 300, ally: 1, revelation: 1 });
  const actor = {
    actor: "ally",
    active: "ally",
    time: 0,
    kind: "normal",
    element: "Hydro",
    hp: 1,
  };
  expect(resolveBuffs(v.buffs, actor).modifiers.extraBonus).toBeCloseTo(0.12);
  expect(
    resolveBuffs(v.buffs, { ...actor, element: "Geo" }).modifiers.resReduction,
  ).toBeUndefined();
  expect(v.packets[0].effectiveResistance).toBeCloseTo(-0.1);
  expect(v.packets[0].totalBonus).toBe(0);
});
it("checks snack threshold, double self healing, expiry and C4 refund quota", () => {
  const heal = "Pickup healing";
  expect(fact(p("snack", 0, { recipient: 70 }), heal)).toBeCloseTo(
    2 * (400 * 1.3056 + 314.57),
  );
  expect(p("snack", 0, { recipient: 70 }).packets).toHaveLength(0);
  expect(fact(p("snack", 0, { recipient: 70.01 }), heal)).toBe(0);
  const v = p("snack", 4, {
    self: 0,
    recipient: 20,
    refunds: 3,
    revelation: 1,
    lower: 1,
  });
  expect(fact(v, heal)).toBeCloseTo(836.81);
  expect(fact(v, "Lower HP ally healing")).toBe(1064);
  expect(v.packets[0].base).toBeCloseTo(705.6);
  expect(fact(v, "Energy restored")).toBe(5);
  expect(fact(p("snack", 4, { refunds: 4 }), "Energy restored")).toBe(0);
  expect(fact(p("expire", 6), heal)).toBe(0);
  expect(p("expire", 6).packets[0].base).toBeCloseTo(882);
});
it("resolves solo Stellar contribution and distinct Radiance attacks", () => {
  const v = p("stellar", 6, { age: 1, critRate: 0, critDamage: 50 });
  const raw = 1446.853458 * 0.75 * (1 + 1 + 0.108) + 2200;
  expect(
    fact(v, "Initial Stellar Swirl average (solo contribution)"),
  ).toBeCloseTo(raw * 0.9 * 1.07 * 0.6, 1);
  const s = { age: 1, revelation: 1, pending: 1, radiance: 7.999 };
  const tick = p("tick", 6, s);
  expect(tick.packets[0].base).toBeCloseTo(561.4 + 4400);
  expect(tick.packets[1].rate).toBeCloseTo(0.15);
  expect(tick.packets[1].normal).toBeCloseTo(
    4400 * (1 + 2640 / 2440 + 0.108) * 1.05,
  );
  expect(p("tick", 6, { ...s, radiance: 8 }).packets).toHaveLength(1);
  expect(p("stellar", 6, s).packets[0].scaled).toBe(1760);
});
it("gates the next periodic hit on Revelation cooldown", () => {
  for (const [age, expected] of [
    [2.499, "No"],
    [2.5, "Yes"],
  ] as const)
    expect(
      fact(
        p("swirl", 0, { age: 3, revelation: 1, enhancement: age }),
        "Next attack enhanced",
      ),
    ).toBe(expected);
});
it("evaluates every Mizuki action", () => {
  for (const a of Object.keys(
    characterCombatAdapter("yumemizukimizuki")!.actions,
  ))
    p(a);
});
