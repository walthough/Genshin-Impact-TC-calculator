import { it, expect } from "vitest";
import { preview, fact } from "./combatPreviewFixture";
const l = (a: string, c = 0, s = {}, asc = 6) =>
  preview("linnea", a, c, { def: 1000, baseDef: 400, lumi: 1, ...s }, asc);
it("distinguishes combat arrows and Quick Arrow", () => {
  expect(
    l("quick", 0, { atk: 1000, flight: 1.15 }).packets[0].base,
  ).toBeCloseTo(24.8);
  expect(l("aim", 0, { atk: 1000 }).packets[0].base).toBeCloseTo(438.6);
});
it("checks Lumi forms, expiration, and nearby reductions", () => {
  expect(l("pound", 0, { gleam: 1 }).packets.map((p) => p.normal)).toEqual([
    528, 528,
  ]);
  expect(l("pound", 0, { near: 0 }).packets[0].normal).toBeCloseTo(432);
  for (const s of [{ standard: 1 }, { lumi: 25 }, { drift: 0 }])
    expect(l("hammer", 6, s).packets).toHaveLength(0);
  expect(fact(l("burst", 0, { standard: 1 }), "Lumi form after action")).toBe(
    "Standard",
  );
  expect(
    fact(l("burst", 0, { standard: 1, lumi: 25 }), "Lumi form after action"),
  ).toBe("Super");
});
it("checks healing and separate DEF and CRIT windows", () => {
  expect(
    fact(
      l("burst", 4, { last: 4, healingBonus: 10 }),
      "Party healing per member",
    ),
  ).toBeCloseTo((770.3755 + 1920) * 1.1);
  expect(
    fact(l("tick", 5, { last: 5, heal: 11 }), "Active healing"),
  ).toBeCloseTo(604.15646);
  expect(fact(l("tick", 6, { heal: 12 }), "Active healing")).toBe(0);
  const p = l("hammer", 4, { away: 1, moon: 1, last: 4 }).packets[0];
  expect(p.base).toBeCloseTo(1.6 * 1375 * 1.077);
  expect(p.critical).toBeCloseTo(p.normal * 1.9);
  expect(
    fact(l("hammer", 4, { last: 8 }), "Hydro and Geo CRIT DMG bonus"),
  ).toBe(0);
});
it("calculates direct damage, Catalog spending, then Harmony", () => {
  const p = l("crush", 2, { gain: 9, catalog: 6, gleam: 1 });
  expect(p.packets[0].normal).toBeCloseTo(
    (6400 * 1.07 * (1 + 300 / 2050) + 7500) * 1.1,
  );
  expect(p.packets[0].critical).toBeCloseTo(p.packets[0].normal * 3);
  expect(fact(p, "Catalog remaining")).toBe(7);
  expect(
    fact(l("ally", 1, { catalog: 6, gain: 10 }), "Catalog flat damage"),
  ).toBe(0);
  expect(
    fact(l("skill", 1, { catalog: 15, gain: 0 }), "Catalog remaining"),
  ).toBe(18);
});
it("doubles C6 spending and caps Moonsign conversion", () => {
  const p = l("hammer", 6, { def: 2500, catalog: 18, gain: 0, gleam: 1 }, 0);
  expect(p.packets[0].normal).toBeCloseTo((5000 * 1.14 + 2812.5) * 0.9 * 1.25);
  expect(fact(p, "Catalog remaining")).toBe(18);
  expect(
    fact(l("crush", 6, { catalog: 18, gain: 0 }), "Catalog remaining"),
  ).toBe(8);
});
const h = (a: string, c = 0, s = {}, asc = 6) =>
  preview("lohen", a, c, { atk: 1000, baseAtk: 500, mode: 1, ...s }, asc);
it("checks Masterstroke splits, conversion and Joy ICD", () => {
  expect(h("n3").packets.map((p) => p.base)).toEqual([
    381.298, 381.298, 381.298,
  ]);
  expect(h("n5", 0, { mode: 13 }).packets[1].base).toBeCloseTo(552.868);
  expect(fact(h("charged", 0, { lastJoy: 0.1 }), "Joy")).toBe(34);
  expect(fact(h("n1", 0, { lastJoy: 0.099 }), "Joy")).toBe(0);
  expect(fact(h("charged", 0, { uses: 3 }), "Joy")).toBe(0);
});
it("uses effective talent levels and checks both durations", () => {
  expect(fact(h("skill", 3, { allyLevel: 4 }), "High Spirits granted")).toBe(
    15,
  );
  expect(fact(h("skill", 3, { spirits: 17 }), "High Spirits granted")).toBe(0);
  expect(h("n1", 3, { spirits: 9, allyLevel: 4 }).packets[0].base).toBeCloseTo(
    1101.807,
  );
  expect(h("n1", 3, { spirits: 9, allyLevel: 3 }).packets[0].base).toBeCloseTo(
    1035.887,
  );
});
it("checks ally damage thresholds and independent cooldown", () => {
  for (const [damage, value] of [
    [4999, 1],
    [5000, 20],
    [14999, 20],
    [15000, 80],
  ])
    expect(fact(h("ally", 0, { damage }), "Will to Win")).toBe(value);
  expect(fact(h("ally", 0, { damage: 15000 }, 0), "Will to Win")).toBe(20);
  expect(
    fact(h("ally", 1, { damage: 15000, lastWill: 0.1 }), "Will to Win"),
  ).toBe(300);
  expect(
    fact(h("ally", 1, { damage: 15000, lastWill: 0.09 }), "Will to Win"),
  ).toBe(0);
});
it("requires full Joy and Revelation and scopes the follow-up", () => {
  expect(h("etched", 0, { joy: 99 }).packets).toHaveLength(0);
  const p = h("etched", 0, { joy: 100, will: 50, revelation: 1 });
  expect(p.packets).toHaveLength(4);
  expect(p.packets[0].base).toBeCloseTo(720);
  expect(fact(p, "Normal and charged bonus granted")).toBe(6);
  expect(fact(p, "Will to Win")).toBe(0);
  const b = h("charged", 2, {
    blade: 3,
    follow: 4,
    empower: 5,
    revelation: 1,
    reaction: 7,
  });
  expect(b.packets.map((x) => x.totalBonus)).toEqual([0.4, 0.4, 0]);
  expect(b.packets[2].base).toBe(5375);
  expect(h("n1", 2, { blade: 4, empower: 1 }).packets[0].totalBonus).toBe(0);
});
it("maxes Will before Judgment and gates C6 reset separately", () => {
  const p = h("burst", 6, { full: 1, reset: 7 });
  expect(p.packets).toHaveLength(6);
  expect(p.packets[0].critical).toBeCloseTo(1485 * 2.2 * 0.45 * 3.25);
  expect(fact(p, "Masterstroke remaining")).toBeCloseTo(13.65);
  expect(fact(p, "Will to Win")).toBe(300);
  expect(fact(p, "Energy restored")).toBe(15);
  expect(fact(h("skill", 4), "Energy restored")).toBe(15);
  const e = h("etched", 6, {
    joy: 100,
    uses: 3,
    pending: 1,
    reset: 6.99,
    will: 100,
  });
  expect(fact(e, "Joy")).toBe(0);
  expect(fact(e, "Masterstroke remaining")).toBeCloseTo(13.25);
});
