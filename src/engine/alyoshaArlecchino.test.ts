import { it, expect } from "vitest";
import { characterCombatAdapter } from "./characterCombat";
import { preview, fact } from "./combatPreviewFixture";
import { resolveBuffs } from "./buffs";
const hunter = (a: string, c = 0, s = {}, asc = 6) =>
  preview("alyosha", a, c, { atk: 1000, baseAtk: 500, ...s }, asc);
const red = (a: string, c = 0, s = {}, asc = 6) =>
  preview("arlecchino", a, c, { atk: 1000, hp: 10000, ...s }, asc);
it("applies marks only on the finisher or Skill and caps A4 at 200 ER", () => {
  expect(hunter("n3").packets.map((p) => Math.round(p.base * 100))).toEqual([
    34228, 31820,
  ]);
  expect(fact(hunter("n4"), "Mark remaining")).toBe(15);
  expect(hunter("n4").packets[0].totalBonus).toBe(0);
  expect(hunter("press", 0, { er: 180 }).packets[0].totalBonus).toBeCloseTo(
    0.63,
  );
  expect(hunter("press", 0, { er: 180 }, 3).packets[0].totalBonus).toBe(0);
  const h = hunter("hold", 3, { er: 250 });
  expect(h.packets[0].base).toBe(4480);
  expect(h.packets[0].totalBonus).toBe(0.7);
  expect(fact(h, "Mark remaining")).toBe(15);
  expect(() => hunter("press", 0, { er: 99 })).toThrow();
});
it("checks independent Electro refund and C2 field windows", () => {
  for (const [rank, energy, value] of [
    [0, 18, 0],
    [1, 17.99, 0],
    [1, 18, 15],
  ])
    expect(fact(hunter("reaction", rank, { energy }), "Energy restored")).toBe(
      value,
    );
  expect(hunter("field", 1, { burst: 14 }).packets).toHaveLength(0);
  const field = hunter("field", 5, { burst: 19.99, mark: 3 });
  expect(field.packets[0].base).toBe(937);
  expect(fact(field, "Precision stacks after action")).toBe(0);
  expect(fact(field, "Mark remaining")).toBe(15);
  expect(hunter("maul", 2, { burst: 20 }).packets).toHaveLength(0);
});
it("heals two recipients and consumes a live mark after the maul", () => {
  const m = hunter("maul", 6, {
    burst: 1,
    mark: 14.99,
    precision: 2,
    polar: 1,
    healingBonus: 10,
  });
  expect(m.packets[0].base).toBeCloseTo(627.79);
  expect(m.packets[0].totalBonus).toBe(0.35);
  expect(fact(m, "Mark remaining")).toBe(0);
  expect(fact(m, "Active healing")).toBeCloseTo(1320);
  expect(fact(m, "Lowest HP ratio healing")).toBeCloseTo(660);
  expect(fact(m, "Active ATK after action")).toBeCloseTo(29.68);
  expect(fact(m, "Active Stellar-Conduct bonus after action")).toBe(40);
  expect(fact(m, "Active EM after action")).toBe(100);
  const expired = hunter("maul", 0, { burst: 1, mark: 15 }, 0);
  expect(fact(expired, "Active healing")).toBe(0);
  expect(fact(expired, "Precision stacks after action")).toBe(0);
});
it("restricts pre-existing Precision stacks to active characters", () => {
  const v = hunter("maul", 6, { burst: 1, precision: 1, second: 2, active: 1 });
  const hit = {
    time: 0,
    actor: "ally",
    active: "ally",
    element: "Cryo",
    kind: "normal",
    hp: 1,
  };
  expect(resolveBuffs(v.buffs, hit).sources).toMatchObject([
    { atkPct: 0.2968 },
    { em: 100 },
  ]);
  expect(resolveBuffs(v.buffs, { ...hit, active: "other" }).sources).toEqual(
    [],
  );
  expect(fact(v, "Active healing")).toBeCloseTo(1378.08);
  expect(
    fact(
      hunter("n1", 6, { precision: 15, second: 3 }),
      "Active EM after action",
    ),
  ).toBe(0);
});
it("uses pre-consumption Bond for each N4 hit and checks Masque again", () => {
  const v = red("n4", 1, { bond: 30 });
  expect(v.packets.map((p) => p.element)).toEqual(["Pyro", "Physical"]);
  expect(v.packets[0].base).toBeCloseTo(1032.651);
  expect(v.packets[1].base).toBeCloseTo(371.451);
  expect(fact(v, "Bond after action")).toBeCloseTo(27.75);
  const split = red("n4", 3, { bond: 100 });
  expect(split.packets[1].base).toBeCloseTo(2824.612);
  expect(fact(split, "Skill cooldown reduction")).toBe(1.6);
  expect(
    fact(red("n1", 0, { bond: 100, consume: 0.029 }), "Bond after action"),
  ).toBe(100);
  expect(
    fact(red("n1", 0, { bond: 100, consume: 0.03 }), "Bond after action"),
  ).toBe(92.5);
  expect(red("high", 0, { bond: 30 }).packets[0].totalBonus).toBe(0.4);
  expect(() => red("n1", 0, { bond: 201 })).toThrow();
});
it("applies maturation, defeat and both Bond limits before charged contact", () => {
  for (const [mark, asc, value] of [
    [4.99, 6, 65],
    [5, 6, 130],
    [5, 0, 65],
    [30, 6, 0],
  ])
    expect(fact(red("charged", 0, { mark }, asc), "Bond after action")).toBe(
      value,
    );
  expect(fact(red("defeat", 0, { mark: 1 }), "Bond after action")).toBe(130);
  expect(
    fact(
      red("charged", 0, { mark: 2, targets: 3, spent: 65 }),
      "Bond after action",
    ),
  ).toBe(80);
  const v = red("charged", 2, { mark: 0, bond: 100 });
  expect(v.packets.map((p) => p.kind)).toEqual(["charged", "proc"]);
  expect(v.packets[0].element).toBe("Pyro");
  expect(fact(v, "Bond after action")).toBe(200);
  expect(red("charged", 2, { mark: 0 }, 0).packets).toHaveLength(1);
});
it("resets allowance on recast and schedules only two ticks", () => {
  const v = red("skill", 6, { spent: 145, c6: 3 });
  expect(fact(v, "Directive allowance remaining")).toBe(145);
  expect(v.packets.map((p) => Math.round(p.base * 10))).toEqual([1484, 13356]);
  for (const [mark, ticks, count] of [
    [4.99, 0, 0],
    [5, 0, 1],
    [10, 1, 1],
    [15, 2, 0],
  ])
    expect(red("tick", 0, { mark, ticks }).packets).toHaveLength(count);
});
it("resolves C2 before Burst, consumes debt after C6 damage and refunds C4", () => {
  const v = red("burst", 6, { mark: 1, c6: 19.99, c2: 10, c4: 10 });
  expect(v.packets.map((p) => Math.round(p.base))).toEqual([9000, 13730]);
  expect(v.packets[0].rate).toBe(0.05);
  expect(v.packets[1].rate).toBeCloseTo(0.15);
  expect(v.packets[1].critical / v.packets[1].normal).toBeCloseTo(2.2);
  expect(fact(v, "Healing after Bond")).toBe(8000);
  expect(fact(v, "Bond after action")).toBe(0);
  expect(fact(v, "Energy restored")).toBe(15);
  expect(fact(v, "Burst cooldown")).toBe(13);
  const locked = red("burst", 6, { mark: 1, c2: 9.99, c4: 9.99, c6: 20 });
  expect(locked.packets).toHaveLength(1);
  expect(locked.packets[0].rate).toBe(0.05);
  expect(fact(locked, "Energy restored")).toBe(0);
});
it("expires resistance independently of C6 refresh", () => {
  expect(
    fact(
      red("skill", 6, { atk: 3500, c2: 14.99, c6: 14 }),
      "All RES after action",
    ),
  ).toBe(40);
  expect(
    fact(red("skill", 6, { atk: 1500, c2: 15 }), "All RES after action"),
  ).toBe(5);
  for (const [c6, left] of [
    [14, 6],
    [15, 20],
  ])
    expect(fact(red("skill", 6, { c6 }), "C6 CRIT duration remaining")).toBe(
      left,
    );
});
it("evaluates every action at C6", () => {
  for (const slug of ["alyosha", "arlecchino"])
    for (const action of Object.keys(characterCombatAdapter(slug)!.actions))
      preview(slug, action, 6);
});
it("limits A4 to the first 2000 excess ATK after unlock", () => {
  for (const [atk, res] of [
    [999, 0],
    [1000, 0],
    [1100, 1],
    [2900, 19],
    [3000, 20],
    [3100, 20],
  ])
    expect(fact(red("skill", 0, { atk }, 4), "All RES after action")).toBe(res);
  expect(fact(red("skill", 0, { atk: 3000 }, 3), "All RES after action")).toBe(
    0,
  );
});

it("combines Directive ages before spending one allowance", () => {
  const mixed = { mark: 4.99, otherMark: 5 };
  expect(fact(red("charged", 0, mixed), "Bond after action")).toBe(145);
  expect(fact(red("charged", 0, mixed, 0), "Bond after action")).toBe(130);
  expect(
    fact(red("charged", 0, { ...mixed, spent: 80 }), "Bond after action"),
  ).toBe(65);
  expect(
    fact(
      red("charged", 0, { mark: 30, otherMark: 29.99 }),
      "Bond after action",
    ),
  ).toBe(130);
  expect(
    fact(red("charged", 0, { mark: 2, otherMark: 30 }), "Bond after action"),
  ).toBe(65);
});
it("triggers Bloodfire and refund once, even with only the second group live", () => {
  for (const mark of [0, 30]) {
    const p = red("burst", 4, { mark, otherMark: 1 });
    expect(p.packets.map((x) => x.base)).toHaveLength(2);
    expect(fact(p, "Energy restored")).toBe(15);
  }
  expect(red("tick", 2, { mark: 30, otherMark: 5 }).packets).toHaveLength(0);
});
