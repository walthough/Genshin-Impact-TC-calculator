import { it, expect } from "vitest";
import { preview, fact } from "./combatPreviewFixture";
const o = (a: string, c = 0, s = {}, asc = 6) =>
  preview("odette", a, c, { atk: 1000, baseAtk: 500, summon: 4, ...s }, asc);
it("splits sword and Burst hits and resets Splendor", () => {
  expect(o("n3").packets.map((p) => p.base)).toEqual([326.112, 382.786]);
  const p = o("burst", 5, { away: 4 });
  expect(p.packets).toHaveLength(4);
  expect(p.packets[3].base).toBeCloseTo(1210 * 2.1284);
  expect(fact(p, "Party Splendor")).toBe(0);
  expect(fact(o("skill", 1, {}, 0), "Splendor")).toBe(0);
});
it("transfers at full seconds and keeps C6 personal stacks", () => {
  expect(fact(o("plume", 0, { away: 2 }), "Splendor")).toBe(2);
  expect(fact(o("wing", 2, { away: 2 }), "Ally ATK bonus")).toBe(28);
  const p = o("wing", 6, { away: 3, dream: 1 });
  expect(fact(p, "Splendor")).toBe(6);
  expect(fact(p, "Ally Stellar bonus")).toBeCloseTo(103);
  expect(fact(p, "Ally elevation")).toBe(25);
  expect(o("wing", 6, { summon: 20 }).packets).toHaveLength(0);
});
it("checks Coda cooldown, duet and C1 encore", () => {
  for (const s of [{ summon: 6 }, { last: 14.99 }])
    expect(o("coda", 1, s).packets).toHaveLength(0);
  const p = o("coda", 1, { ticks: 2, last: 15, swirlAge: 7 });
  expect(p.packets).toHaveLength(4);
  expect(p.packets[2].base).toBeCloseTo(4586.4 * 1.07);
  expect(p.packets[3].normal).toBeCloseTo(4500 * 1.07 * 1.9 * 0.9);
});
it("requires Coda this summon and Conduct takes priority", () => {
  for (const s of [
    { last: 5, field: 1 },
    { last: 2, swirlAge: 8 },
  ])
    expect(o("plume", 0, s).packets).toHaveLength(1);
  const p = o("plume", 0, { last: 1, field: 1, swirlAge: 1, dream: 2 });
  expect(p.packets[1].normal).toBeCloseTo(270.24 * 1.07 * 1.74 * 0.9);
  expect(o("wing", 0, { last: 1, swirlAge: 7 }).packets[1].base).toBeCloseTo(
    484.64 * 1.07,
  );
});
it("caps A4 and applies C2 shred and C6 elevation to C4", () => {
  expect(o("join", 4, { coord: 3.49 }).packets).toHaveLength(0);
  const p = o("join", 6, { coord: 3.5, atk: 3000, field: 1 });
  expect(p.packets[0].normal).toBeCloseTo(
    3210 * 0.66 * 1.3 * 1.14 * 1.9 * 1.05 * 1.45,
  );
});
const d = (a: string, c = 0, s = {}, asc = 6) =>
  preview("sandrone", a, c, { atk: 1000, field: 1, ...s }, asc);
it("enforces Overdrive hysteresis and C1 Decoding rate", () => {
  expect(fact(d("sweep", 1, { power: 90, gain: 20 }), "Power Overdrive")).toBe(
    1,
  );
  expect(d("beam", 1, { hot: 1, power: 50 }).packets).toHaveLength(0);
  expect(d("overdrive", 0, { power: 100 }).packets[0].base).toBeCloseTo(430);
  expect(
    d("beam", 0, { hot: 1, power: 49, field: 0 }).packets[0].base,
  ).toBeCloseTo(1225.5);
  expect(() => d("beam", 6, { power: 101 })).toThrow();
});
it("gates Prism strictly above 50 and caps EM", () => {
  expect(d("skill", 0, { power: 50 }).packets[1].base).toBeCloseTo(216 * 1.07);
  expect(
    d("skill", 0, { power: 51, field: 0, swirlAge: 1 }).packets[1].base,
  ).toBeCloseTo(1296 * 1.07);
  expect(d("skill", 0, { power: 51 }, 0).packets[1].base).toBeCloseTo(
    216 * 1.07,
  );
  expect(fact(d("skill", 0, { atk: 2500 }), "Bonus EM")).toBe(160);
  expect(d("skill", 6, { near: 0 }).packets).toHaveLength(0);
});
it("tracks repair carry, cap and Tactics consumption", () => {
  const p = d("repair", 0, {
    power: 65,
    lost: 20,
    partial: 5,
    tactics: 9,
    last: 59,
    hot: 1,
  });
  expect(fact(p, "Refined Tactics remaining")).toBe(10);
  expect(fact(p, "Power Overdrive")).toBe(0);
  expect(fact(p, "Loss toward next stack")).toBe(5);
  const b = d("burst", 5, { last: 59, tactics: 10, cannon: 2 });
  expect(b.packets).toHaveLength(4);
  expect(b.packets[3].base).toBeCloseTo(2756.667 * 2 * 1.07);
  expect(fact(b, "Refined Tactics remaining")).toBe(0);
  expect(d("burst", 0, { last: 60, tactics: 10 }).packets[3].base).toBeCloseTo(
    2205.333 * 1.07,
  );
});
it("isolates beam CRIT from coordinated cannon and checks C4 cooldown", () => {
  const p = d("beam", 4, { beams: 4, cannon: 4 });
  expect(p.packets[0].critical).toBeCloseTo(p.packets[0].normal * 2.5);
  expect(p.packets[1].critical).toBeCloseTo(p.packets[1].normal * 1.5);
  expect(d("beam", 4, { cannon: 3.99 }).packets).toHaveLength(1);
  expect(d("beam", 2).packets[0].normal).toBeCloseTo(
    817 * 1.07 * (1.3 + 480 / 2080) * 0.9,
  );
});
it("starts clusters after three regular beams and switches all elements of the formula", () => {
  expect(d("beam", 6, { beams: 2 }).packets).toHaveLength(2);
  const p = d("beam", 6, { field: 0, swirlAge: 2, beams: 3 });
  expect(p.packets).toHaveLength(6);
  expect(p.packets[4].critical).toBeCloseTo(p.packets[4].normal * 2.5);
  expect(p.packets[4].normal).toBeCloseTo(
    1200 * 1.07 * (1.3 + 480 / 2080) * 0.9 * 1.2,
  );
  expect(p.packets[5].base).toBeCloseTo(1875 * 1.07);
  expect(
    d("beam", 6, { field: 0, beams: 3, extras: 2 }).packets.map((p) => p.base),
  ).toEqual([1567.5, 1000, 1000]);
});
