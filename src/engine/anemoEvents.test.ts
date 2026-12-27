import { expect, it } from "vitest";
import { fact, preview } from "./combatPreviewFixture";

it("breaks Jahoda enhancement ties in Electro's favor over Cryo", () => {
  const s = { Electro: 1, Cryo: 1, gleam: 1 };
  expect(fact(preview("jahoda", "burst", 0, s), "Robots deployed")).toBe(3);
  expect(fact(preview("jahoda", "burst", 2, s), "Enhancements")).toBe(
    "Electro, Cryo",
  );
});

it("checks auras at each conversion and preserves previously absorbed elements", () => {
  const s = { gleam: 1, burstAge: 1, auraCryo: 1, auraElectro: 1 };
  const j = (a: string, extra = {}) =>
    preview("jahoda", a, 4, { ...s, ...extra });
  expect(fact(j("full"), "Absorbed element")).toBe("Electro");
  expect(fact(j("convert", { auraHydro: 1 }), "Absorbed element")).toBe(
    "Hydro",
  );
  expect(
    fact(j("convert", { converted: 1, auraPyro: 1 }), "Absorbed element"),
  ).toBe("Pyro");
  expect(fact(j("convert", { converted: 2 }), "C4 Energy")).toBe(0);
  expect(j("robot", { converted: 1, element: 2 }).packets[0].element).toBe(
    "Hydro",
  );
  expect(j("ball", { flask: 1, filled: 3 }).packets[0].element).toBe("Pyro");
});

it("checks all six Chasca shells but awards C4 only on landed Radiant hits", () => {
  const burst = (s = {}, c = 4) =>
    preview("chasca", "burst", c, {
      first: 1,
      second: 2,
      soul1: 0,
      soul2: 2,
      soul5: 1,
      landed: 3,
      ...s,
    });
  expect(burst().packets.map((p) => p.element)).toEqual([
    "Anemo",
    "Anemo",
    "Hydro",
    "Hydro",
    "Hydro",
  ]);
  expect(burst().packets[3].base).toBe(4800);
  expect(fact(burst(), "Energy restored")).toBe(3);
  expect(fact(burst({ landed: 2 }), "Energy restored")).toBe(1.5);
  expect(burst({ landed: 1 }).packets).toHaveLength(2);
  expect(fact(burst({}, 3), "Energy restored")).toBe(0);
  expect(() => burst({ soul5: 0 })).toThrow(/two Radiant/);
  expect(() => burst({ soul6: 3 })).toThrow(/present/);
});

it("ranks all four Stellar contributions anew for each independent CRIT outcome", () => {
  const team = {
    stellar1: 90,
    stellar2: 90,
    stellar3: 90,
    stellar1Rate: 50,
    stellar1Damage: 300,
    stellar2Rate: 0,
    stellar3Rate: 0,
    stellar2Bonus: 100,
    stellar3Em: 400,
    critRate: 0,
    em: 0,
  };
  const value = (s = {}) =>
    fact(
      preview("yumemizukimizuki", "stellar", 0, { ...team, ...s }),
      "Initial Stellar Swirl average (team)",
    );
  const base = 1446.853458 * 0.75 * 0.9;
  expect(value()).toBeCloseTo((base * (1.9 + 3.15)) / 2, 2);
  expect(() => value({ stellar2: 91 })).toThrow(/multiplier/);
});

it("shares drift bonuses and C6 with allies while applying C1 to Mizuki once", () => {
  const v = preview("yumemizukimizuki", "stellar", 6, {
    age: 1,
    em: 400,
    critRate: 90,
    critDamage: 50,
    revelation: 1,
    stellar1: 90,
    stellar1Em: 400,
    stellar1Rate: 90,
    stellar1Damage: 50,
  });
  const base = 1446.853458 * 0.75 * (1 + 2640 / 2440 + 0.108);
  expect(fact(v, "Initial Stellar Swirl average (team)")).toBeCloseTo(
    (0.9 * base + 0.6 * 2420) * 1.7 * 1.05,
    1,
  );
});

it("isolates Lan Yan's assumed half EM scaling at fixed ATK", () => {
  const ring = (em: number, asc = 6) =>
    preview("lanyan", "rings", 0, { atk: 1000, em, absorbed: 1 }, asc).packets;
  const before = ring(0);
  const after = ring(100);
  expect(after[0].base - before[0].base).toBeCloseTo(309);
  expect(after[1].base - before[1].base).toBeCloseTo(154.5);
  expect(ring(100, 3)[1].base).toBeCloseTo(ring(0, 3)[1].base);
});
