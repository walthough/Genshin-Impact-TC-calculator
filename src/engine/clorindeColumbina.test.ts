import { it, expect } from "vitest";
import { preview, fact } from "./combatPreviewFixture";
import { characterCombatAdapter } from "./characterCombat";
import { resolveBuffs } from "./buffs";
const hunt = (a: string, c = 0, s = {}, asc = 6) =>
  preview("clorinde", a, c, { atk: 1000, hp: 10000, ...s }, asc);
const moon = (a: string, c = 0, s = {}, asc = 6) =>
  preview("columbina", a, c, { hp: 20000, ...s }, asc);
it("replaces split normals in Vigil until swap or expiry", () => {
  expect(hunt("n4").packets).toHaveLength(3);
  const shot = hunt("n4", 0, { age: 7.49, bond: 70, blade: 10 });
  expect(shot.packets.map((x) => x.base)).toEqual([
    expect.closeTo(387.86),
    432,
  ]);
  expect(fact(shot, "Bond after action")).toBeCloseTo(105);
  expect(
    hunt("shot", 0, { age: 1, bond: 100, blade: 9 }).packets[0].base,
  ).toBeCloseTo(267.632);
  for (const s of [{ age: 7.5 }, { age: 1, left: 1 }])
    expect(hunt("shot", 0, s).packets).toHaveLength(0);
  expect(hunt("charged", 0, { age: 1 }).packets).toHaveLength(0);
});
it("pays Bond before healing and gains A4 on Pact consumption", () => {
  expect(hunt("impale", 0, { age: 0 }).packets[0].base).toBeCloseTo(329.724);
  expect(
    fact(hunt("impale", 0, { age: 1, bond: 50 }), "Healing after Bond"),
  ).toBeCloseTo(200);
  const p = hunt("impale", 0, { age: 1, bond: 100, a: 14, b: 15 });
  expect(p.packets).toHaveLength(3);
  expect(p.packets[0].base).toBeCloseTo(251.12);
  expect(fact(p, "Healing after Bond")).toBeCloseTo(1000);
  expect(fact(p, "A4 stacks")).toBe(2);
  expect(fact(hunt("heal", 0, { age: 1 }, 3), "Bond after action")).toBeCloseTo(
    8,
  );
  expect(fact(hunt("heal", 0, { age: 1 }), "Bond after action")).toBe(10);
});
it("caps independent reaction stacks and applies them to Shades", () => {
  const s = { age: 1, r1: 0, r2: 14, r3: 15, shade: 1.2 };
  const p = hunt("shot", 1, s);
  expect(p.packets.map((x) => x.base)).toEqual([
    expect.closeTo(787.86),
    432,
    700,
    700,
  ]);
  expect(hunt("shot", 1, { ...s, shade: 1.19 }).packets).toHaveLength(2);
  for (const c of [0, 2])
    expect(
      fact(hunt("shot", c, { ...s, atk: 4000, r3: 0 }), "Flat Electro bonus"),
    ).toBe(c ? 2700 : 1800);
  expect(fact(hunt("shot", 2, s, 0), "Flat Electro bonus")).toBe(0);
});
it("uses granted Bond for all five C4 hits and ranks both talents", () => {
  expect(hunt("shot", 3, { age: 0 }).packets[0].base).toBeCloseTo(496.1);
  const p = hunt("burst", 5, { bond: 150 });
  expect(p.packets).toHaveLength(5);
  expect(p.packets[4].base).toBe(1586);
  expect(p.packets[0].totalBonus).toBe(2);
  expect(fact(p, "Bond after action")).toBe(200);
  expect(hunt("burst", 4).packets[0].totalBonus).toBeCloseTo(1.32);
});
it("shares C6 quota and retains CRIT after leaving", () => {
  const s = { age: 6, used: 5, glim: 1, shade: 0 };
  expect(hunt("incoming", 6, s).packets[0].base).toBe(2000);
  expect(hunt("impale", 6, { ...s, bond: 100 }).packets).toHaveLength(4);
  expect(hunt("incoming", 6, { ...s, glim: 0.99 }).packets).toHaveLength(0);
  for (const glim of [0.99, 1])
    expect(
      fact(hunt("incoming", 6, { ...s, used: 6, glim }), "Damage reduction"),
    ).toBe(glim === 1 ? 0 : 80);
  for (const age of [11, 12]) {
    const p = hunt("n1", 6, { age, left: 1 }).packets[0];
    expect(p.critical / p.normal).toBeCloseTo(age === 12 ? 1.5 : 2.2);
  }
  expect(() => hunt("impale", 0, { bond: 201 })).toThrow();
});
it("uses Verdant before Moonridge and bypasses DEF and conventional bonuses", () => {
  expect(moon("charged").packets[0].base).toBeCloseTo(1392.96);
  const p = moon("charged", 0, { dew: 1, moon: 2, bonus: 100, domain: 19 });
  expect(fact(p, "Verdant Dew remaining")).toBe(0);
  expect(fact(p, "Moonridge Dew remaining")).toBe(2);
  expect(p.packets).toHaveLength(3);
  expect(p.packets[0].normal).toBeCloseTo(302.24 * 1.04 * 1.13 * 0.9);
  expect(fact(moon("charged", 0, { moon: 1 }), "Moonridge Dew remaining")).toBe(
    0,
  );
});
it("requires live Ripple and consumes full Gravity with C2 acceleration", () => {
  expect(moon("tick", 0, { ripple: 25 }).packets).toHaveLength(0);
  expect(moon("tick", 3, { ripple: 24 }).packets[0].base).toBe(2340);
  const s = { points: 34, ripple: 5 };
  expect(fact(moon("gravity", 0, s), "Gravity remaining")).toBe(54);
  const p = moon("gravity", 2, s);
  expect(fact(p, "Gravity remaining")).toBe(0);
  expect(p.packets[0].normal).toBeCloseTo(
    24000 * 0.04704 * 3 * 1.048 * 1.085 * 0.9,
  );
  expect(fact(p, "Lunacy stacks")).toBe(1);
  expect(
    fact(moon("gravity", 0, { ...s, points: 40 }, 0), "Lunacy stacks"),
  ).toBe(0);
});
it("gates Domain effects on ascension and window", () => {
  const s = { domain: 19, type: 2 };
  expect(fact(moon("reaction", 0, s), "Moonridge Dew remaining")).toBe(1);
  for (const patch of [{ domain: 20 }, { grants: 3 }])
    expect(
      fact(moon("reaction", 0, { ...s, ...patch }), "Moonridge Dew remaining"),
    ).toBe(0);
  expect(fact(moon("reaction", 0, s, 3), "Moonridge Dew remaining")).toBe(0);
  for (const type of [1, 3])
    expect(
      fact(
        moon("reaction", 0, { ...s, type }),
        "Extra strike chance per cloud strike or Moondrift",
      ),
    ).toBe(33);
  expect(moon("burst", 5).packets[0].base).toBeCloseTo(8060);
});
it("separates C1 instant, C4 boost and unconditional C4 refund", () => {
  const s = { gleam: 1, instant: 15, boost: 15, type: 2 };
  const p = moon("skill", 4, s);
  expect(p.packets).toHaveLength(6);
  expect(p.packets[0].base).toBeCloseTo(4180);
  expect(p.packets[5].scaled).toBeCloseTo(24000 * (0.0176 + 0.025));
  expect(fact(p, "Active EM added")).toBe(84);
  expect(fact(p, "Active interruption resistance")).toBe(8);
  expect(moon("skill", 4, { ...s, instant: 14 }).packets).toHaveLength(1);
  const next = moon("skill", 4, { ...s, boost: 14, type: 3 });
  expect(next.packets[1].base).toBeCloseTo(24000 * 0.1103 * 1.6 * 1.048);
  expect(fact(next, "Hydro absorption")).toBe(7200);
  expect(fact(next, "Columbina C4 Energy")).toBe(4);
  expect(fact(moon("skill", 1, { gleam: 1 }), "Active Energy")).toBe(6);
});
it("limits active gift and nonstacking C6 element windows", () => {
  const p = moon("gravity", 6, {
    gleam: 1,
    ripple: 1,
    points: 40,
    lc: 7,
    geo: 7,
    lb: 8,
    hp: 40000,
  });
  const hit = p.packets[0];
  expect(hit.normal).toBeCloseTo(
    44000 * (0.0588 + 0.125) * 3 * 1.07 * 1.2 * 0.9,
  );
  expect(hit.critical / hit.normal).toBeCloseTo(2.3);
  const event = {
    actor: "ally",
    active: "ally",
    time: 0,
    hp: 1,
    kind: "normal",
    element: "Hydro",
  };
  expect(
    resolveBuffs(p.buffs, event).sources.map((x) => [x.atk, x.critDamage]),
  ).toEqual([
    [440, undefined],
    [undefined, 0.8],
  ]);
  expect(
    resolveBuffs(p.buffs, { ...event, active: "other", element: "Dendro" })
      .sources,
  ).toHaveLength(0);
  expect(() => moon("gravity", 6, { type: 0 })).toThrow();
});
it("runs all actions at C6", () => {
  for (const slug of ["clorinde", "columbina"])
    for (const action of Object.keys(characterCombatAdapter(slug)!.actions))
      preview(slug, action, 6);
});
