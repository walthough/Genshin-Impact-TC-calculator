import { expect, it } from "vitest";
import { characterCombatAdapter } from "./characterCombat";
import { fact, preview } from "./combatPreviewFixture";
const e = (action: string, c = 6, s = {}, asc = 6) =>
  preview("escoffier", action, c, { atk: 1000, ...s }, asc);
const ch = (action: string, c = 6, s = {}, asc = 6) =>
  preview("charlotte", action, c, { atk: 1000, baseAtk: 500, ...s }, asc);
it("applies seasoning after the initial hit and checks team thresholds", () => {
  const v = e("skill", 3, { blade: 10 });
  expect(v.packets.map((x) => x.base)).toEqual([630, 420]);
  expect(v.packets[0].effectiveResistance).toBe(0.1);
  expect(v.packets[1].effectiveResistance).toBeCloseTo(-0.45);
  const p = e("parfait", 1, { cast: 14.99, mek: 15, shred: 12 }).packets[0];
  expect(p.critical).toBeCloseTo(p.normal * 2.1);
  expect(p.effectiveResistance).toBe(0.1);
  expect(e("parfait", 6, { mek: 20 }).packets).toHaveLength(0);
  expect(
    e("parfait", 1, { mek: 1, shred: 1, team: 2 }).packets[0]
      .effectiveResistance,
  ).toBeCloseTo(-0.05);
  expect(e("skill", 1, { blade: 9.99 }, 3).packets).toHaveLength(1);
  expect(e("hold").packets).toHaveLength(0);
});
it("consumes dishes per target only for active allies", () => {
  const v = e("ally", 2, { mek: 14.99, targets: 4, spent: 3, ability: 1 });
  expect(fact(v, "Buffed opponents")).toBe(2);
  expect(fact(v, "Added base damage per buffed opponent")).toBe(2400);
  expect(fact(v, "Cold Dish stacks remaining")).toBe(0);
  expect(fact(e("ally", 2, { mek: 15 }), "Buffed opponents")).toBe(0);
  expect(fact(e("n3", 2, { mek: 1 }), "Cold Dish stacks remaining")).toBe(5);
});
it("limits Diet rolls and scales the party heal separately", () => {
  const s = { tick: 15, wins: 6, critRate: 50, roll: 49.9 };
  const v = e("heal", 4, s);
  expect(fact(v, "Active healing")).toBeCloseTo(2764.8);
  expect(fact(v, "Expected healing this tick")).toBeCloseTo(2073.6);
  expect(fact(v, "Energy restored")).toBe(2);
  expect(fact(e("heal", 4, { ...s, roll: 50 }), "Energy restored")).toBe(0);
  expect(fact(e("heal", 4, { ...s, wins: 7 }), "Active healing")).toBeCloseTo(
    1382.4,
  );
  expect(fact(e("heal", 0, { tick: 10 }), "Active healing")).toBe(0);
  expect(fact(e("heal", 0, {}, 0), "Active healing")).toBe(0);
  expect(fact(e("burst"), "Healing per party member")).toBeCloseTo(3579.495);
  expect(() => e("heal", 4, { wins: 1 })).toThrow();
});
it("fires a single special Parfait on split attacks", () => {
  const s = { mek: 19.99, last: 0.5, count: 5 };
  expect(e("n3", 6, s).packets.map((x) => x.base)).toEqual([
    expect.closeTo(329.995),
    expect.closeTo(403.327),
    5000,
  ]);
  for (const input of [{ count: 6 }, { last: 0.49 }, { ability: 1 }])
    expect(e("ally", 6, { ...s, ...input }).packets).toHaveLength(0);
});
it("distinguishes Charlotte photos, Lens mode and marked defeats", () => {
  expect(ch("press", 5).packets[0].base).toBeCloseTo(840);
  expect(ch("hold", 0).packets[0].base).toBeCloseTo(1392);
  expect(ch("finish", 5, { lens: 1 }).packets).toHaveLength(0);
  expect(fact(ch("finish", 5, { targets: 5 }), "New ATK bonus")).toBe(30);
  expect(ch("charged", 0, { thorn: 6 }).packets[1].base).toBeCloseTo(111.68);
  const s = { mark: 11.99, focused: 1, defeats: 3 };
  expect(fact(ch("defeat", 0, s), "Skill cooldown reduction")).toBe(2);
  for (const input of [{ mark: 12 }, { defeats: 4 }, { focused: 0 }])
    expect(
      fact(ch("defeat", 0, { ...s, ...input }), "Skill cooldown reduction"),
    ).toBe(0);
});
it("snapshots C2 for field hits but uses current ATK for Verification", () => {
  const s = {
    buff: 13,
    prior: 3,
    field: 2,
    mark: 1,
    other: 1,
    fontaine: 2,
    refunds: 5,
  };
  const v = ch("field", 4, s);
  expect(v.packets[0].base).toBeCloseTo(0.08085 * 1150);
  expect(v.packets[0].bonusMultiplier).toBeCloseTo(1.15);
  expect(fact(v, "Energy restored")).toBe(0);
  expect(fact(ch("verify", 4, s), "Verification healing")).toBeCloseTo(880);
  expect(ch("field", 4, { ...s, buff: 1 }).packets[0].base).toBeCloseTo(80.85);
  expect(ch("tick", 5, { ...s, focused: 1 }).packets[0].base).toBeCloseTo(
    507.5,
  );
  expect(fact(ch("burst", 3, s), "Healing per party member")).toBeCloseTo(
    (3207.168 + 2131.317) * 1.1,
  );
  expect(() => ch("press", 4, { other: 2, fontaine: 2 })).toThrow();
});
it("restricts coordinated healing and C4 to marked targets", () => {
  const s = { mark: 7, focused: 1, previous: 6, refunds: 4 };
  const v = ch("ally", 6, s);
  expect(v.packets[0].base).toBe(1800);
  expect(fact(v, "Active healing")).toBe(420);
  expect(fact(v, "Energy restored")).toBe(2);
  expect(ch("ally", 6, { ...s, previous: 5.99 }).packets).toHaveLength(0);
  expect(ch("ally", 6, { ...s, focused: 0 }).packets).toHaveLength(0);
  expect(ch("low", 6, s).packets).toHaveLength(1);
});
it.each(["charlotte", "escoffier"])("evaluates every %s action", (slug) => {
  for (const action of Object.keys(characterCombatAdapter(slug)!.actions))
    preview(slug, action, 6);
});
