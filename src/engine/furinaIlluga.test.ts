import { it, expect } from "vitest";
import { preview, fact } from "./combatPreviewFixture";
import { resolveBuffs } from "./buffs";
const f = (action: string, c = 0, s = {}, asc = 6) =>
  preview(
    "furina",
    action,
    c,
    { atk: 1000, hp: 20000, baseHp: 10000, ...s },
    asc,
  );
const i = (action: string, c = 0, s = {}, asc = 6) =>
  preview("illuga", action, c, { atk: 1000, def: 1000, em: 500, ...s }, asc);
it("tracks separate Blade and Thorn intervals and inherits guest time", () => {
  expect(f("n1", 0, { blade: 6 }).packets.map((p) => p.base)).toEqual([
    483.862, expect.closeTo(94.6),
  ]);
  expect(f("n1", 0, { blade: 5.99 }).packets).toHaveLength(1);
  expect(f("n1", 0, { blade: 1, pneuma: 1 }).packets[1].label).toBe(
    "Spiritbreath Thorn",
  );
  const p = f("charged", 0, { salon: 27 });
  expect(fact(p, "Salon time left")).toBe(3);
  expect(fact(p, "Alignment after action")).toBe("Pneuma");
});
it("scales each guest before applying A4 and gates guest presence", () => {
  expect(f("skill").packets[0].base).toBeCloseTo(1572.8);
  expect(f("skill", 0, { pneuma: 1 }).packets).toHaveLength(0);
  for (const [action, base, drain] of [
    ["usher", 1192, 2.4],
    ["chevalmarin", 646.4, 1.6],
    ["crabaletta", 1657.6, 3.6],
  ] as const) {
    const p = f(action, 0, { salon: 0, eligible: 2 });
    expect(p.packets[0].base).toBeCloseTo(base * 1.2);
    expect(p.packets[0].totalBonus).toBeCloseTo(0.14);
    expect(fact(p, "Drain per eligible member")).toBeCloseTo(drain);
    expect(f(action, 0, { salon: 30 }).packets).toHaveLength(0);
    expect(f(action, 0, { salon: 1, pneuma: 1 }).packets).toHaveLength(0);
    expect(
      f(action, 0, { salon: 0, eligible: 0 }, 3).packets[0].totalBonus,
    ).toBe(0);
  }
});
it("resets on recast before C1 and clears C2 at expiry", () => {
  const p = f("burst", 3, { revelry: 17, changes: 500 });
  expect(p.packets[0].base).toBeCloseTo(2851.6);
  expect(p.packets[0].totalBonus).toBeCloseTo(0.195);
  expect(fact(f("skill", 2, { revelry: 0, changes: 100 }), "Max HP")).toBe(
    23500,
  );
  const capped = f("skill", 2, { revelry: 17, changes: 200 });
  expect(fact(capped, "Fanfare")).toBe(400);
  expect(capped.packets[0].base).toBeCloseTo(2673.76);
  expect(fact(f("skill", 2, { revelry: 18, changes: 200 }), "Max HP")).toBe(
    20000,
  );
});
it("heals even at full health and shares C4 refund clock", () => {
  const p = f("singer", 5, {
    salon: 1,
    pneuma: 1,
    refund: 5,
    revelry: 0,
    hp: 50000,
  });
  expect(fact(p, "Active healing")).toBeCloseTo(3612.4694 * 1.06);
  expect(fact(p, "Singer interval reduction")).toBe(16);
  expect(fact(p, "Energy restored")).toBe(4);
  expect(
    fact(f("usher", 4, { salon: 1, refund: 4.99 }), "Energy restored"),
  ).toBe(0);
  expect(
    fact(f("overflow"), "Party healing per recipient every 2s for 4s"),
  ).toBe(320);
  expect(
    fact(
      f("overflow", 0, {}, 0),
      "Party healing per recipient every 2s for 4s",
    ),
  ).toBe(0);
});
it("limits Center to six triggers, excludes collisions and extends Ousia healing", () => {
  const p = f("n1", 6, { salon: 1, used: 5, remaining: 2, trigger: 0.1 });
  expect(fact(p, "Party healing duration")).toBeCloseTo(4.9);
  expect(fact(p, "Center triggers left")).toBe(0);
  expect(p.packets[0].base).toBeCloseTo(4083.862);
  expect(f("high", 6, { salon: 1, pneuma: 1 }).packets[0].base).toBeCloseTo(
    10196.762,
  );
  for (const s of [{ salon: 10 }, { salon: 1, used: 6 }])
    expect(f("n1", 6, s).packets[0].element).toBe("Physical");
  for (const action of ["collision", "n2"])
    expect(
      fact(f(action, 6, { salon: 1, pneuma: 1, trigger: 0.09 }), "Party drain"),
    ).toBe(0);
  expect(() => f("n1", 6, { used: 7 })).toThrow();
});
it("splits Illuga N3 and scales both skill modes and Burst", () => {
  expect(i("n3").packets.map((p) => p.base)).toEqual([314.33, 314.33]);
  expect(i("tap").packets[0].base).toBeCloseTo(4825.6);
  expect(i("hold", 5).packets[0].base).toBeCloseTo(7540);
  expect(i("burst", 3).packets[0].base).toBeCloseTo(10340);
});
it("caps construct grants and cannot revive an exhausted Song", () => {
  expect(fact(i("burst", 0, { constructs: 3 }), "Stacks remaining")).toBe(36);
  expect(
    fact(i("construct", 0, { song: 1, constructs: 2 }), "Stacks remaining"),
  ).toBe(36);
  for (const s of [{ song: 1, spent: 21 }, { song: 20 }])
    expect(fact(i("construct", 0, s), "Stacks remaining")).toBe(0);
  expect(() => i("geo", 0, { song: 1, spent: 22 })).toThrow();
});
it("uses distinct direct lunar and ordinary quotas per target, includes Illuga in A4", () => {
  const s = { song: 1, spent: 19, team: 4, targets: 4 };
  expect(fact(i("geo", 0, s), "Targets enhanced")).toBe(2);
  expect(fact(i("geo", 0, s), "Flat bonus per enhanced target")).toBeCloseTo(
    288,
  );
  expect(fact(i("lunar", 0, s), "Flat bonus per enhanced target")).toBeCloseTo(
    1929.6,
  );
  expect(fact(i("geo", 0, { ...s, off: 1 }), "Targets enhanced")).toBe(0);
  expect(fact(i("geo", 0, { song: 0 }), "Next Geo bonus")).toBeCloseTo(203);
});
it("emits separate C2 birds and only spends for on-field followups", () => {
  const p = i("geo", 4, { song: 1, spent: 6, targets: 8 });
  expect(p.packets.map((x) => x.base)).toEqual([4000, 4000]);
  expect(fact(p, "Stacks remaining")).toBe(7);
  const self = i("tap", 4, { song: 1, spent: 6 });
  expect(self.packets[1].base).toBeCloseTo(4645);
  expect(fact(self, "Stacks remaining")).toBe(13);
});
it("gates C1 by actor and cooldown and upgrades Oath only on other characters", () => {
  expect(fact(i("reaction", 1, { refund: 15 }), "Energy restored")).toBe(12);
  for (const s of [{ off: 1 }, { refund: 14.99 }])
    expect(fact(i("reaction", 1, s), "Energy restored")).toBe(0);
  const p = i("tap", 6, { gleam: 1 });
  const ctx = {
    actor: "ally",
    active: "ally",
    kind: "skill",
    element: "Geo",
    hp: 1,
    time: 0,
  };
  expect(resolveBuffs(p.buffs, ctx).sources).toMatchObject([
    { critRate: 0.1, critDamage: 0.3 },
    { em: 80 },
  ]);
  expect(resolveBuffs(p.buffs, { ...ctx, actor: "illuga" }).sources).toEqual(
    [],
  );
  expect(fact(i("geo", 6, { skill: 20, gleam: 1 }), "Ally EM")).toBe(0);
  expect(fact(i("tap", 6, { gleam: 1 }, 0), "Ally EM")).toBe(0);
});
