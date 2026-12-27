import { expect, it } from "vitest";
import { preview, fact } from "./combatPreviewFixture";

it("keeps Sara's cooldown clock when the shot has spent Cover", () => {
  const s = { skillAge: 3, coverAge: -1, cooldownEvents: 1 };
  const cooldown = "Skill cooldown remaining";
  expect(fact(preview("kujousara", "ambush", 1, s), cooldown)).toBe(6);
  expect(
    fact(
      preview("kujousara", "full", 1, s),
      "Fully charged shot leaves Crowfeather",
    ),
  ).toBe("No");
  expect(fact(preview("kujousara", "ambush", 0, s), cooldown)).toBe(7);
  expect(
    fact(preview("kujousara", "ambush", 1, { skillAge: 3 }), cooldown),
  ).toBe(7);
  expect(fact(preview("kujousara", "full", 1, { coverAge: 3 }), cooldown)).toBe(
    7,
  );
});
it("keeps fractional creator EM and applies C4 only to Kaveh", () => {
  const core = (ally: number, allyEm = 284.2) =>
    fact(
      preview("kaveh", "core", 4, {
        ally,
        allyEm,
        em: 284.2,
        level: 90,
        resistance: 10,
      }),
      "Core damage",
    );
  const scale = 2 * 1446.853458 * 0.9;
  const multiplier = 1 + (16 * 284.2) / 2284.2;
  expect(core(1)).toBeCloseTo(scale * multiplier, 5);
  expect(core(0)).toBeCloseTo(scale * (multiplier + 0.6), 5);
  expect(() => core(1, -0.1)).toThrow(/Teammate EM/);
});
it.each([
  [0, 4.999, 50, 1500],
  [1, 4.999, 25, 1250],
  [0, 5, 0, 1000],
  [1, 5, 0, 1000],
])(
  "matches Linnea C4 damage and healing away=%i at %f",
  (away, last, bonus, def) => {
    const s = { away, last, lumi: 1, baseDef: 1000, def: 1000, heal: 1 };
    const p = preview("linnea", "pound", 4, s);
    expect(fact(p, "Active DEF bonus")).toBe(bonus);
    expect(p.packets.map((x) => x.base)).toEqual([1.2 * def, 1.2 * def]);
    expect(fact(preview("linnea", "tick", 4, s), "Active healing")).toBeCloseTo(
      154.0751 + 0.32 * def,
    );
  },
);
it("retains Navia consumption and isolates Blade when Shardshots miss", () => {
  const s = { hits: -1, stacks: 6, atk: 1000 };
  const miss = preview("navia", "skill", 2, { ...s, bladeMiss: 1 });
  expect(miss.packets).toHaveLength(0);
  expect(fact(miss, "Shardshots hit")).toBe(0);
  expect(fact(miss, "Shardshots fired")).toBe(11);
  expect(fact(miss, "Shrapnel after event")).toBe(0);
  expect(fact(miss, "Energy restored")).toBe(9);
  const blade = preview("navia", "skill", 6, s);
  expect(fact(blade, "Shrapnel after event")).toBe(3);
  expect(blade.packets).toHaveLength(1);
  expect(blade.packets[0].base).toBe(450);
  expect(blade.packets[0].rate).toBe(0.05);
  expect(blade.packets[0].bonusMultiplier).toBe(1);
  expect(preview("navia", "skill", 2, { hits: 0 }).packets).toHaveLength(3);
  expect(() => preview("navia", "skill", 2, { hits: -2 })).toThrow();
});
const oro = (action: string, s = {}, c = 6) => preview("ororon", action, c, s);
it("prioritizes Phlogiston and checks Stamina and observed aim costs", () => {
  const s = { area: 1, phlogiston: 5, stamina: 0 };
  expect(fact(oro("jump", s), "Phlogiston spent")).toBe(5);
  expect(fact(oro("jump", { area: 1 }), "Stamina spent")).toBe(75);
  expect(fact(oro("jump", { phlogiston: 5 }), "Stamina spent")).toBe(75);
  expect(() => oro("jump", { stamina: 74.99 })).toThrow();
  expect(() => oro("jump", { area: 1, phlogiston: 4 })).toThrow(/unverified/);
  expect(fact(oro("airAim", s), "Airborne aim")).toMatch(/airborne/);
  expect(
    fact(
      oro("airAim", { ...s, airborne: 1, aimFuel: 2.5 }),
      "Phlogiston spent",
    ),
  ).toBe(2.5);
  expect(
    fact(oro("airAim", { airborne: 1, aimStamina: 3 }), "Stamina spent"),
  ).toBe(3);
  expect(() => oro("airAim", { ...s, airborne: 1, aimFuel: 6 })).toThrow();
});
it.each([
  [0, 10],
  [1, 8],
])("gates airborne switch at party cooldown with Mavuika=%i", (mavuika, cd) => {
  const s = { mavuika, area: 1, airborne: 1, transmission: cd };
  expect(fact(oro("swap", s), "Transmission leap")).toBe("Yes");
  for (const t of [{ area: 0 }, { airborne: 0 }, { transmission: cd - 0.001 }])
    expect(fact(oro("swap", { ...s, ...t }), "Transmission leap")).toBe("No");
});
it.each([
  [0, 0, 0],
  [0, 1, 10],
  [1, 0, 10],
])(
  "isolates Ororon C6 targets=%i observed empty stack=%i",
  (targets, emptyStack, atk) => {
    const s = { targets, emptyStack, points: 20, last: 1 };
    const p = oro("burst", s);
    expect(fact(p, "Active ATK after action")).toBe(atk);
    expect(fact(p, "Nightsoul points")).toBe(20);
    expect(fact(p, "Blessing remaining")).toBe(5);
    expect(p.packets).toHaveLength(targets * 2);
    expect(fact(oro("burst", s, 5), "Active ATK after action")).toBe(0);
  },
);
