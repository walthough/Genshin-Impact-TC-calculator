import { expect, it } from "vitest";
import { defaults, evaluate } from "../data/build";
import { fact, preview } from "./combatPreviewFixture";

const klee = (a: string, s = {}) => preview("klee", a, 4, { proc: 1, ...s });
it("checks Klee C1 once per qualifying input and tracks failures", () => {
  for (const a of ["n1", "n2", "n3", "charged", "skill", "burst"])
    expect(klee(a).packets.at(-1)?.label).toBe("Chain spark");
  for (const a of ["low", "mine", "bounce", "spark", "swap"])
    expect(klee(a, { burstAge: 1 }).packets).toHaveLength(1);
  const miss = klee("skill", { proc: 0, misses: 11 });
  expect(fact(miss, "C1 chance")).toBe(98);
  expect(fact(miss, "C1 failures after input")).toBe(12);
  const forced = klee("burst", { proc: 0, misses: 12 });
  expect(fact(forced, "C1 chance")).toBe(100);
  expect(fact(forced, "C1 failures after input")).toBe(0);
  expect(forced.packets).toHaveLength(1);
  expect(() => klee("burst", { misses: 13 })).toThrow();
});
it("separates Klee random Spark timing, cast grants and untyped C4", () => {
  for (const a of ["n1", "mine", "bounce"]) {
    const sparks = (lastRoll: number) =>
      fact(klee(a, { gain: 1, lastRoll }), "Sparks remaining");
    expect(sparks(3.99)).toBe(0);
    expect(sparks(4)).toBe(1);
  }
  expect(fact(klee("skill", { homework: 1, lastRoll: 0 }), "Sparks remaining")).toBe(1);
  expect(klee("swap", { burstAge: 9 }).packets[0].kind).toBe("proc");
  expect(klee("end", { homework: 1 }).packets[0].kind).toBe("proc");
  expect(klee("end", { homework: 1, left: 1 }).packets).toHaveLength(0);
});
it("Mavuika returns to Ring on leaving with points and loses Crucible", () => {
  const leave = (points: number) =>
    preview("mavuika", "leave", 2, { form: 2, points, burstAge: 2 });
  expect(fact(leave(1), "Form")).toBe("Ring");
  expect(fact(leave(1), "Crucible remaining")).toBe(0);
  expect(fact(leave(1), "DEF reduction")).toBe(20);
  expect(fact(leave(0), "Form")).toBe("Inactive");
});
it("depletion ends Armaments unless Phlogiston sustains riding", () => {
  const spend = (s = {}) => preview("mavuika", "spend", 2, {
    form: 2, own: 1, points: 5, spent: 5, baseAtk: 500, ...s,
  });
  expect(fact(spend(), "Form")).toBe("Inactive");
  expect(fact(spend(), "Base ATK")).toBe(500);
  expect(fact(spend({ spent: 4 }), "Form")).toBe("Flamestrider");
  expect(fact(spend({ fuel: 1 }), "Form")).toBe("Flamestrider");
  expect(fact(spend({ form: 1, fuel: 1 }), "Form")).toBe("Inactive");
  expect(fact(spend({ own: 0 }), "Nightsoul")).toBe(5);
  expect(fact(spend({ burstAge: 1 }), "Nightsoul")).toBe(5);
});
it("keeps Durin reaction effects from a replaced Dragon until individual expiry", () => {
  const hit = (s = {}) => preview("durin", "dragon", 2, {
    dark: 1, burstAge: 1, previousAge: 21, overload: 5.99, ...s,
  });
  expect(fact(hit(), "Reduced RES")).toBe("Pyro, Electro");
  expect(fact(hit({ previousDark: 1 }), "Reduced RES")).toBe("None");
  expect(fact(hit({ previousDark: 1 }), "Team +50% after action")).toBe("Pyro, Electro");
  expect(fact(hit({ overload: 6 }), "Team +50% after action")).toBe("None");
  expect(fact(hit({ overload: 1.1, previousAge: 21.1 }), "Reduced RES")).toBe("None");
  expect(fact(hit({ overload: 1 }), "Reduced RES")).toBe("None");
});
it("Hu Tao loses infusion and starts A1 immediately on early exit", () => {
  const end = (skillEndAge: number, skillAge = 8) =>
    evaluate({ ...defaults, skill: 10, action: 7, constellation: 1, skillAge, skillEndAge }).character;
  expect(end(0).stamina).toBe(25);
  expect(end(0).active).toBe(false);
  expect(end(0).appliesBlossom).toBe(false);
  expect(end(7.99, 10).allyBuffs).toHaveLength(1);
  expect(end(8, 10).allyBuffs).toHaveLength(0);
  expect(end(1, 10).allyBuffs).toHaveLength(1);
  expect(() => end(0.99, 10)).toThrow(RangeError);
  expect(() => end(9)).toThrow();
  expect(() => end(-1)).toThrow();
});
