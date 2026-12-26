import { expect, it } from "vitest";
import { characterCombatAdapter } from "./characterCombat";
import { fact, preview } from "./combatPreviewFixture";
import { resolveBuffs } from "./buffs";
const c = (action: string, rank = 6, s = {}, asc = 6) =>
  preview(
    "chevreuse",
    action,
    rank,
    { baseAtk: 500, atk: 1000, hp: 40000, ...s },
    asc,
  );
it("permits loading without Tactics but limits energy to other active triggers", () => {
  const v = c("overload", 1, { team: 0 });
  expect(fact(v, "Loaded after action")).toBe(1);
  expect(fact(v, "Pyro and Electro RES reduction after event")).toBe(0);
  const refund = "Active ally Energy restored";
  expect(fact(c("overload", 1, { energy: 10 }), refund)).toBe(6);
  for (const s of [{ team: 0 }, { energy: 9.99 }, { ally: 0 }])
    expect(fact(c("overload", 1, s), refund)).toBe(0);
  expect(fact(c("overload", 1, {}, 0), refund)).toBe(0);
});
it("consumes only on Hold with separate chain and Ousia timers", () => {
  const s = { ball: 1, chain: 10, blade: 10, shred: 5.99 };
  const v = c("hold", 3, s);
  expect(v.packets.map((x) => x.base)).toEqual([4236, 432, 1440, 1440]);
  expect(v.packets[0].effectiveResistance).toBeCloseTo(-0.3);
  expect(fact(v, "Loaded after action")).toBe(0);
  expect(fact(c("press", 3, s), "Loaded after action")).toBe(1);
  const plain = c("hold", 3, { blade: 9.99, chain: 9.99, shred: 6 });
  expect(plain.packets).toHaveLength(1);
  expect(plain.packets[0].base).toBe(2160);
  expect(plain.packets[0].effectiveResistance).toBe(0.1);
  expect(c("hold", 0, s, 3).packets[0].base).toBe(2824);
});
it("gates ATK by character element and damage bonuses by hit element", () => {
  const v = c("burst", 6, {
    charged: 29.99,
    hp: 50000,
    first: 1,
    second: 7.99,
    third: 8,
    shells: 8,
  });
  expect(v.packets).toHaveLength(9);
  expect(v.packets[0].base).toBeCloseTo(5522.4);
  expect(v.packets[8].base).toBeCloseTo(736.32);
  expect(v.packets[0].bonusMultiplier).toBeCloseTo(1.4);
  const ctx = {
    actor: "ally",
    actorElement: "Hydro",
    element: "Electro",
    active: "ally",
    kind: "skill",
    hp: 1,
    time: 0,
  };
  expect(resolveBuffs(v.buffs, ctx).sources).toHaveLength(0);
  expect(resolveBuffs(v.buffs, ctx).modifiers.extraBonus).toBeCloseTo(0.4);
  expect(c("burst", 6, { charged: 30 }).packets[0].base).toBeCloseTo(4602);
  expect(() => c("burst", 6, { shells: 9 })).toThrow();
});
it("checks both free shots and the final two healing events", () => {
  const s = { burstAge: 5.99, holds: 1 };
  expect(fact(c("hold", 4, s), "Cooldown")).toBe(0);
  expect(fact(c("press", 4, s), "Cooldown")).toBe(15);
  expect(fact(c("hold", 4, { ...s, holds: 2 }), "Cooldown")).toBe(15);
  expect(fact(c("hold", 4, { ...s, burstAge: 6 }), "Cooldown")).toBe(15);
  const heal = c("heal", 6, { tick: 6, first: 2, second: 4 });
  expect(fact(heal, "Active healing")).toBeCloseTo(1673.58077);
  expect(fact(heal, "Recipient Pyro and Electro bonus after event")).toBe(60);
  expect(
    fact(c("end", 6, { healingBonus: 10 }), "Healing per party member"),
  ).toBeCloseTo(4400);
  for (const action of Object.keys(
    characterCombatAdapter("chevreuse")!.actions,
  ))
    c(action);
});
it("applies A4 before the first Overcharged Ball and refreshes without stacking", () => {
  for (const charged of [-1, 29, 30]) {
    const shot = c("hold", 0, { charged, ball: 1, hp: 25000 });
    expect(shot.packets[0].base).toBeCloseTo(1125 * 2.824);
  }
  expect(c("hold", 0, { ball: 0 }).packets[0].base).toBeCloseTo(1728);
});
it("counts the sixth tick and C6 party heal separately at the same endpoint", () => {
  const bonus = "Recipient Pyro and Electro bonus after event";
  const active = c("final", 6, { first: 8, healingBonus: 10 });
  expect(fact(active, "Time since shot")).toBe(12);
  expect(fact(active, "Active healing")).toBeCloseTo(1673.58077 * 1.1);
  expect(fact(active, "Healing per party member")).toBeCloseTo(4400);
  expect(fact(active, bonus)).toBe(40);
  expect(fact(c("end"), bonus)).toBe(20);
  expect(fact(c("final", 6, { first: 2, second: 4 }), bonus)).toBe(60);
  expect(fact(c("final", 5), bonus)).toBe(0);
});
