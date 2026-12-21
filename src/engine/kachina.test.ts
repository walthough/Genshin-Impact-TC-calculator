import { expect, it } from "vitest";
import { characterCombatAdapter } from "./characterCombat";
import { fact, preview } from "./combatPreviewFixture";
const k = (action: string, c = 6, s = {}, asc = 6) =>
  preview(
    "kachina",
    action,
    c,
    { def: 1000, baseDef: 500, points: 10, ...s },
    asc,
  );
it("applies A4 DEF scaling to both slam modes and A1 only before expiry", () => {
  expect(k("auto", 0, {}, 0).packets[0].base).toBeCloseTo(637.6);
  expect(k("ride", 0, { night: 12 }).packets[0].base).toBeCloseTo(1077.6);
  expect(k("auto", 3, { night: 11.99 }).packets[0].bonusMultiplier).toBe(1.2);
  expect(k("ride", 3, { night: 12 }).packets[0].bonusMultiplier).toBe(1);
  expect(fact(k("auto"), "Nightsoul points remaining")).toBe(0);
  expect(() => k("ride", 0, { points: 0 })).toThrow();
});
it("shares C1 refund timers across pickup and Lunar-Crystallize", () => {
  for (const a of ["mount", "lunar", "shard"]) {
    expect(fact(k(a, 1, { pickup: 1, refund: 5 }), "Energy restored")).toBe(3);
    expect(fact(k(a, 1, { pickup: 1, refund: 4.99 }), "Energy restored")).toBe(
      0,
    );
  }
  expect(fact(k("mount", 1), "Energy restored")).toBe(0);
});
it("caps C2 and checks Transmission separately", () => {
  expect(fact(k("burst", 2, { points: 0 }), "Nightsoul points remaining")).toBe(
    20,
  );
  expect(
    fact(k("burst", 2, { points: 50 }), "Nightsoul points remaining"),
  ).toBe(60);
  expect(
    fact(
      k("swap", 0, { transmission: 10, points: 0 }),
      "Nightsoul points remaining",
    ),
  ).toBe(30);
  expect(
    fact(
      k("swap", 0, { transmission: 9, points: 0 }),
      "Nightsoul points remaining",
    ),
  ).toBe(0);
});
it("restricts C4 to active recipients and C6 to ready shield events", () => {
  const s = { targets: 5, field: 11.99, proc: 5 };
  expect(k("shield", 6, s).packets[0].base).toBe(2200);
  expect(k("shield", 6, { ...s, active: 0 }).packets[0].base).toBe(2000);
  expect(k("shield", 6, { ...s, proc: 4.99 }).packets).toHaveLength(0);
  expect(k("burst", 5, { field: 12 }).packets[0].base).toBeCloseTo(4810);
  expect(k("auto", 4, s).packets[0].base).toBeCloseTo(1096.7);
});
it("evaluates every Kachina action at C6", () => {
  for (const a of Object.keys(characterCombatAdapter("kachina")!.actions))
    k(a, 6, { points: a === "skill" ? 0 : 10 });
});
