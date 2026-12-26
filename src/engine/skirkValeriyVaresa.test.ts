import { it, expect } from "vitest";
import { preview, fact } from "./combatPreviewFixture";
const run =
  (slug: string) =>
  (a: string, c = 0, s = {}, asc = 6) =>
    preview(slug, a, c, { atk: 1000, baseAtk: 500, ...s }, asc);
const sk = run("skirk"),
  v = run("valeriy"),
  va = run("varesa");
const mode = { mode: 3, points: 10 };
it("splits Skirk hits and adds a team Skill level before conversion", () => {
  expect(sk("charged").packets).toHaveLength(2);
  expect(sk("charged", 0, mode).packets).toHaveLength(3);
  expect(sk("n1", 0, { ...mode, team: 1 }).packets[0].base).toBeCloseTo(
    1436.357,
  );
  expect(sk("n1", 0, { mode: 12.5, points: 10 }).packets[0].element).toBe(
    "Physical",
  );
});
it("gates Rift creation and grants a blade per absorption", () => {
  expect(fact(sk("reaction", 0, { last: 2.49 }), "Rifts left")).toBe(0);
  expect(fact(sk("reaction", 0, { last: 2.5 }), "Rifts left")).toBe(1);
  expect(sk("hold", 1, { rifts: 2 }, 0).packets).toHaveLength(0);
  const p = sk("hold", 2, { rifts: 3 });
  expect(p.packets.map((x) => x.base)).toEqual([5000, 5000, 5000]);
  expect(fact(p, "Subtlety left")).toBe(79);
});
it("caps Ruin overpayment on all six hits and expires Sever independently", () => {
  expect(sk("burst", 0, { points: 49 }).packets).toHaveLength(0);
  expect(sk("burst", 0, { points: 80 }).packets[5].base).toBeCloseTo(
    2046 + 12 * 193.233,
  );
  const p = sk("burst", 6, {
    points: 100,
    one: 15,
    two: 14,
    first: 1,
    second: 2,
    third: 3,
  });
  expect(p.packets).toHaveLength(7);
  expect(p.packets[0].base).toBeCloseTo(1200 * 1.6 * (1.5345 + 22 * 0.241542));
  expect(p.packets[6].base).toBe(9000);
});
it("limits Wither by split spacing and remaining quota", () => {
  const s = { ...mode, ext: 1, absorbed: 3, first: 1, second: 2, third: 20 };
  const p = sk("n4", 5, s);
  expect(p.packets[0].base).toBeCloseTo(1450 * 1.03015 * 1.2);
  expect(p.packets.map((x) => x.totalBonus)).toEqual([0.14, 0]);
  expect(fact(sk("n4", 5, { ...s, gap: 0.1 }), "Wither remaining")).toBe(8);
  expect(
    fact(sk("n4", 5, { ...s, gap: 0.1, used: 9 }), "Wither remaining"),
  ).toBe(0);
});
it("consumes one Sever for an eligible combo or counter", () => {
  const s = { ...mode, one: 1, two: 2 };
  expect(sk("n3", 6, s).packets).toHaveLength(5);
  expect(sk("n4", 6, s).packets).toHaveLength(2);
  expect(fact(sk("damage", 6, s), "Damage reduction")).toBe(80);
  expect(fact(sk("damage", 6, s), "Sever left")).toBe(1);
});
it("converts Valeriy’s next normal inside the quick window only", () => {
  expect(v("charged", 0, { momentum: 39 }).packets[0].element).toBe("Physical");
  expect(
    v("n2", 0, { momentum: 40, skillAge: 0.799 }).packets[0].base,
  ).toBeCloseTo(2292);
  expect(v("n2", 0, { momentum: 40, burstAge: 0.8 }).packets[0].kind).toBe(
    "normal",
  );
  expect(() => v("skill", 3, { momentum: 101 })).toThrow();
});
it("limits A1 to sixteen hits and applies C4 charging", () => {
  const s = { burstAge: 11, hits: 15 };
  expect(fact(v("ally", 4, s), "Momentum left")).toBe(6.5);
  expect(fact(v("ally", 4, { ...s, hits: 16 }), "Momentum left")).toBe(0);
  expect(fact(v("ally", 0, s, 0), "Momentum left")).toBe(0);
  expect(fact(v("skill", 4, { opening: 1 }), "Momentum left")).toBe(130);
});
it("checks mortar refund, rank and Directive scaling", () => {
  const s = { momentum: 130, field: 1, refund: 15 };
  const p = v("charged", 6, s);
  expect(fact(p, "Refund")).toBe(15);
  expect(fact(p, "Next eligible flat bonus")).toBeCloseTo(2082);
  expect(p.packets[0].normal).toBeCloseTo(2865 * 0.9);
  expect(fact(v("charged", 6, { ...s, refund: 14.99 }), "Refund")).toBe(0);
});
it("consumes a quota per enemy and gates Field eligibility and on-field shells", () => {
  const s = { directive: 17, spent: 13, targets: 4, field: 1 };
  expect(fact(v("ally", 0, s), "Stacks consumed")).toBe(0);
  expect(fact(v("ally", 0, { ...s, stellar: 1 }), "Stacks consumed")).toBe(2);
  const shell = { directive: 1, burstAge: 1 };
  expect(v("shell", 0, shell).packets[0].base).toBeCloseTo(315.2 + 243.2 + 120);
  expect(v("shell", 6, { ...shell, off: 1 }).packets[0].base).toBeCloseTo(
    315.2,
  );
  expect(v("shell", 0, { burstAge: 12 }).packets).toHaveLength(0);
});
it("caps C2 excess and expires EM independently of shield loss", () => {
  const s = { momentum: 130, excess: 19, skillAge: 1, burstAge: 1 };
  expect(fact(v("ally", 5, s), "Shield capacity")).toBeCloseTo(
    2611.2 + 1735.33 + 1600,
  );
  expect(fact(v("ally", 5, { ...s, shield: 0 }), "Party EM")).toBe(100);
  expect(fact(v("ally", 5, { ...s, skillAge: 18 }), "Party EM")).toBe(0);
});
it("converts Varesa Follow-Up to a free charged hit", () => {
  expect(va("n1", 0, { rush: 4 }).packets[0].base).toBeCloseTo(892.8);
  expect(va("n1", 0, { rush: 5 }).packets[0].kind).toBe("normal");
  expect(fact(va("charged", 0, { rush: 2 }), "Stamina cost")).toBe(0);
});
it("enters Passion only via landing or kick and spends points on enhanced impact", () => {
  expect(fact(va("skill", 0, { points: 20 }), "Fiery Passion after")).toBe(0);
  expect(fact(va("low", 0, { points: 15 }), "Fiery Passion after")).toBe(1);
  const p = va("high", 0, { passion: 14, points: 40, rush: 2 });
  expect(p.packets[0].base).toBeCloseTo(2794.334 + 1800);
  expect(fact(p, "Nightsoul left")).toBe(0);
  expect(fact(p, "Apex after")).toBe(1);
});
it("expires Crash and independent Nightsoul bonuses", () => {
  expect(
    va("high", 0, { rush: 4, first: 11, second: 12 }).packets[0].base,
  ).toBeCloseTo(1175 * 2.362889);
  expect(va("high", 1, { rush: 5 }).packets[0].base).toBeCloseTo(1862.889);
  expect(va("collision", 1, { rush: 1 }).packets[0].base).toBeCloseTo(745.878);
});
it("allows C2 Apex outside Passion and consumes C1 Crash on Kablam", () => {
  const s = { apex: 1, fromPassion: 0 };
  expect(fact(va("burst", 1, s), "Energy cost")).toBe(70);
  const p = va("burst", 4, s);
  expect(p.packets[0].base).toBeCloseTo(5033 + 1800);
  expect(p.packets[0].totalBonus).toBe(1);
  expect(fact(p, "Energy restored")).toBe(11.5);
});
it("caps Refinement and distinguishes C6 entry from ordinary hit recovery", () => {
  const p = va("low", 6, { atk: 5000, refine: 14 });
  expect(p.packets[0].base).toBeCloseTo(5000 * 1.907656 + 20000);
  expect(p.packets[0].critical).toBeCloseTo(p.packets[0].normal * 2.5);
  expect(fact(p, "Energy restored")).toBe(41.5);
  expect(fact(va("hold", 6), "Nightsoul left")).toBe(40);
  expect(fact(va("transmit", 0, { last: 10 }), "Nightsoul left")).toBe(20);
});

it("filters expired Rifts before Subtlety, blades and Sever", () => {
  const ages = { rift1: 18, rift2: 14, rift3: 1 };
  const p = sk("hold", 6, ages);
  expect(fact(p, "Rifts absorbed")).toBe(2);
  expect(fact(p, "Rifts left")).toBe(0);
  expect(fact(p, "Subtlety left")).toBe(71);
  expect(fact(p, "Sever left")).toBe(2);
  expect(p.packets).toHaveLength(2);
  expect(
    fact(sk("burst", 0, { ...mode, ...ages, rift1: 17.99 }), "Rifts absorbed"),
  ).toBe(3);
  expect(fact(sk("charged", 0, ages), "Rifts left")).toBe(2);
});
it("includes nearby Rift ages in creation lockout and cap checks", () => {
  expect(fact(sk("reaction", 0, { rift1: 2.49 }), "Rifts left")).toBe(1);
  expect(fact(sk("reaction", 0, { rift1: 2.5, rift2: 18 }), "Rifts left")).toBe(
    2,
  );
  expect(() => sk("hold", 0, { rifts: 3, rift1: 1 })).toThrow(/three/);
});
