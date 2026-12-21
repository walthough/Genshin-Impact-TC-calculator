import { expect, it } from "vitest";
import { characterCombatAdapter } from "./characterCombat";
import { fact, preview } from "./combatPreviewFixture";
const d = (action: string, c = 6, s = {}, asc = 6) =>
  preview(
    "dehya",
    action,
    c,
    { atk: 1000, baseHp: 10000, hp: 18000, ...s },
    asc,
  );
it("repositions once and stores remaining Sanctum duration during Burst", () => {
  expect(d("skill", 1).packets[0].base).toBeCloseTo(1848.8);
  const v = d("skill", 2, { age: 5 });
  expect(v.packets[0].base).toBeCloseTo(2048);
  expect(fact(v, "Sanctum remaining including stored time")).toBe(13);
  expect(d("skill", 2, { age: 13, moved: 1 }).packets).toHaveLength(0);
  expect(
    fact(
      d("burst", 2, { age: 13, moved: 1 }),
      "Sanctum remaining including stored time",
    ),
  ).toBe(5);
  expect(d("field", 2, { age: 4, burstAge: 1 }).packets).toHaveLength(0);
  expect(d("n2", 2, { burstAge: 1 }).packets).toHaveLength(0);
  expect(fact(d("skill", 2, { gold: 18 }), "Interruption resistance")).toBe(
    "Gold-Forged",
  );
  expect(fact(d("skill", 2, { gold: 17.99 }), "Interruption resistance")).toBe(
    "Sanctum",
  );
});
it("checks cutoff before redirecting damage and applies A1 only on payment", () => {
  const s = { age: 1, stored: 39999, retrieve: 1 };
  const v = d("incoming", 5, s);
  expect(fact(v, "Immediate damage")).toBe(620);
  expect(fact(v, "Outstanding damage")).toBe(40379);
  for (const input of [{ stored: 40000 }, { corrosion: 1 }, { age: 12 }])
    expect(
      fact(d("incoming", 5, { ...s, ...input }), "New damage over 10s"),
    ).toBe(0);
  expect(fact(d("blood", 5, { retrieve: 5.99, shield: 100 }), "HP lost")).toBe(
    300,
  );
  expect(fact(d("blood", 5, { retrieve: 6 }), "HP lost")).toBe(1000);
});
it("consumes the enhanced coordinated hit only when ready", () => {
  const s = { age: 4, enhanced: 1, last: 2.5 };
  const v = d("field", 5, s);
  expect(v.packets[0].base).toBeCloseTo(1730.5);
  expect(v.packets[0].bonusMultiplier).toBe(1.5);
  expect(fact(v, "C2 bonus pending")).toBe("No");
  expect(fact(d("field", 5, { ...s, last: 2.49 }), "C2 bonus pending")).toBe(
    "Yes",
  );
});
it("checks strict low HP and separate A4 recovery events", () => {
  expect(fact(d("recover", 1, { hpPercent: 40 }), "Self healing")).toBe(0);
  expect(
    fact(d("recover", 1, { hpPercent: 39, heal: 20 }), "Self healing"),
  ).toBe(4000);
  expect(
    fact(d("recover", 1, { hpPercent: 39, heal: 19.99 }), "Self healing"),
  ).toBe(0);
  expect(fact(d("regen", 1, { tick: 5 }), "Self healing")).toBe(1200);
  expect(fact(d("regen", 1, {}, 3), "Self healing")).toBe(0);
});
it("applies prior C6 stacks to current fist and caps follow-up duration", () => {
  const s = {
    burstAge: 5.49,
    stacks: 3,
    previous: 0.2,
    crit: 1,
    refund: 0.2,
    barrage: 0.39,
  };
  const v = d("fist", 6, s);
  const hit = v.packets[0];
  expect(hit.base).toBeCloseTo(2856.75);
  expect(hit.rate).toBeCloseTo(0.15);
  expect(hit.critical).toBeCloseTo(hit.normal * 1.95);
  expect(fact(v, "Burst duration after action")).toBe(6);
  expect(fact(v, "Self healing")).toBe(500);
  expect(fact(v, "Next fist accelerated")).toBe("Yes");
  expect(
    fact(
      d("fist", 6, { ...s, previous: 0.199 }),
      "Burst duration after action",
    ),
  ).toBe(5.5);
  expect(d("fist", 6, { ...s, burstAge: 5.5 }).packets).toHaveLength(0);
  const kick = d("drive", 6, { stacks: 4, refund: 0.19 });
  expect(kick.packets[0].base).toBeCloseTo(3538.25);
  expect(fact(kick, "Energy restored")).toBe(0);
  expect(() => d("drive", 6, { stacks: 5 })).toThrow();
});
it("evaluates every dehya action at C6", () => {
  for (const action of Object.keys(characterCombatAdapter("dehya")!.actions))
    preview("dehya", action, 6);
});
