import { it, expect } from "vitest";
import { preview, fact } from "./combatPreviewFixture";
import { characterCombatAdapter } from "./characterCombat";
const storm = { mode: 2, ally1: 4, ally2: 4, anemo: 1 };
const v = (a: string, c = 0, s = {}, asc = 6) =>
  preview("varka", a, c, { atk: 1000, ...storm, ...s }, asc);
it("orders Varka’s blades, prioritizes Electro over Cryo and locks plunges", () => {
  expect(v("n2").packets.map((p) => p.element)).toEqual(["Anemo", "Electro"]);
  expect(v("n2").packets[1].base).toBeCloseTo(556.876 * 2.2);
  expect(v("n2", 0, {}, 0).packets[1].base).toBeCloseTo(556.876);
  expect(v("burst", 5, { ally2: 3 }).packets[0].base).toBe(4212);
  expect(v("burst", 0, { ally2: 3 }).packets[0].element).toBe("Electro");
  expect(v("high").packets).toHaveLength(0);
  expect(v("high", 0, { mode: 12 }).packets[0].element).toBe("Physical");
});
it("counts split hits toward the fifteen hit reduction limit", () => {
  expect(fact(v("n3", 0, { hex: 1, hits: 14 }), "Cooldown reduction")).toBe(1);
  expect(v("winds", 0, { mode: 5, hits: 6 }).packets).toHaveLength(0);
  expect(v("winds", 0, { mode: 5, hits: 6, hex: 1 }).packets).toHaveLength(2);
  expect(fact(v("hold", 0, { mond: 4 }), "Hold cooldown")).toBeCloseTo(6.4);
});
it("doubles only the opening special, following with the opposite technique once", () => {
  const p = v("winds", 6, { chain: 1 });
  expect(p.packets).toHaveLength(8);
  expect(p.packets[0].base).toBeCloseTo(2197 * 2 * 2.2);
  expect(p.packets[2].base).toBe(8000);
  expect(p.packets[3].base).toBeCloseTo(1170 * 2.2);
  expect(fact(p, "Charges after")).toBe(0);
  expect(v("azure", 6, { spent: 1 }).packets).toHaveLength(0);
  expect(
    v("azure", 6, { spent: 1, mode: 11, chain: 1 }).packets[0].base,
  ).toBeCloseTo(1170 * 2.2);
});
it("separates Oath, A1 and element-specific C4 windows", () => {
  const p = v("n2", 6, {
    atk: 3000,
    first: 7,
    second: 8,
    swirled: 1,
    swirlAge: 9,
  });
  expect(p.packets[0].totalBonus).toBeCloseTo(0.525);
  expect(p.packets[1].totalBonus).toBeCloseTo(0.325);
  expect(p.packets[0].critical).toBeCloseTo(1.7 * p.packets[0].normal);
  expect(
    v("n1", 4, { swirled: 4, swirlAge: 10 }).packets[0].totalBonus,
  ).toBeCloseTo(0.1);
  expect(() => v("skill", 0, { ally3: 1 })).toThrow();
});
const w = (a: string, c = 0, s = {}, asc = 6) =>
  preview("vesna", a, c, { atk: 1000, baseAtk: 500, mode: 1, ...s }, asc);
it("adds a pinion to infused attacks and clears expired Essence", () => {
  const p = w("n3");
  expect(p.packets.map((x) => x.element)).toEqual(["Anemo", "Anemo", "Anemo"]);
  expect(p.packets[2].base).toBeCloseTo(104);
  expect(fact(w("charged"), "Essence after")).toBe(2.5);
  expect(fact(w("n3", 0, { mode: 15 }), "Essence after")).toBe(0);
});
it("gates Sword on Essence and applies Discipline to blades only", () => {
  expect(w("sword", 0, { quarters: 3 }).packets).toHaveLength(0);
  const p = w("sword", 0, { uses: 1, stack0: 19, stack1: 20 });
  expect(p.packets[0].base).toBe(600);
  expect(p.packets[1].base).toBeCloseTo(1120 * 1.2);
  expect(w("sword", 0, { uses: 1 }, 0).packets[1].base).toBe(1120);
});
it("grants one free C1 finisher and exits on the fourth", () => {
  expect(fact(w("sword", 1, { uses: 2 }), "Essence after")).toBe(2);
  expect(fact(w("sword", 1, { uses: 3 }), "Essence after")).toBe(1);
  expect(fact(w("sword", 1, { uses: 5 }), "Armed after")).toBe(0);
  expect(w("sword", 0, { uses: 5 }).packets).toHaveLength(0);
});
it("resets on entry and scales C3 blades with C2 and C4 before elevation", () => {
  expect(fact(w("skill", 0, { stack0: 2 }), "Disciplinary Action")).toBe(0);
  expect(fact(w("skill", 2), "Disciplinary Action")).toBe(6);
  const p = w("sword", 6, { uses: 2, swirlAge: 7, wind: 3 });
  expect(p.packets).toHaveLength(5);
  expect(p.packets[4].normal).toBeCloseTo(
    1560 * 1.96 * 1.6 * (1 + 1560 * 0.00007) * 1.2 * 0.9 * 1.2,
  );
  expect(fact(w("burst", 4, { swirlAge: 0, others: 3 }), "EM gained")).toBe(
    225,
  );
  expect(w("burst", 5, { swirlAge: 8 }).packets[0].base).toBeCloseTo(
    1200 * 3.29 * 1.6,
  );
});
it("keeps Transpose after exit but loses the pinion", () => {
  expect(w("transpose", 6, { last: 5 }).packets).toHaveLength(0);
  expect(w("transpose", 6, { last: 4 }).packets).toHaveLength(3);
  expect(w("transpose", 6, { last: 4, uses: 6 }).packets).toHaveLength(2);
  expect(() => w("n1", 0, { quarters: 0.5 })).toThrow();
});
it.each(["skirk", "valeriy", "varesa", "varka", "vesna"])(
  "evaluates every registered %s action at C6",
  (slug) => {
    for (const a of Object.keys(characterCombatAdapter(slug)!.actions)) {
      const p = preview(slug, a, 6);
      for (const hit of p.packets)
        expect(Number.isFinite(hit.normal)).toBe(true);
      for (const f of p.facts)
        if (typeof f.value !== "string")
          expect(Number.isFinite(f.value)).toBe(true);
    }
  },
);
it("checks each pre-hit Oath source once and caps stacks", () => {
  const s = {
    first: 2,
    trigger0: 1,
    grant0: 0.999,
    trigger1: 1,
    grant1: 1,
    trigger2: 1,
  };
  expect(fact(v("n1", 0, s), "Oath stacks")).toBe(3);
  expect(
    fact(v("n1", 0, { ...s, grant0: 1, trigger3: 1 }), "Oath stacks"),
  ).toBe(4);
  expect(fact(v("n1", 0, s, 3), "Oath stacks")).toBe(0);
});
it("keeps overlapping C4 elements independent and accepts external recharge", () => {
  const p = v("n2", 4, { ageElectro: 9.999, agePyro: 1 });
  expect(p.packets.map((x) => +x.totalBonus.toFixed(2))).toEqual([0.3, 0.3]);
  expect(
    v("n2", 4, { ageElectro: 10, agePyro: 1 }).packets[1].totalBonus,
  ).toBeCloseTo(0.1);
  expect(v("winds", 0, { saved: 9 }).packets).toHaveLength(2);
});
