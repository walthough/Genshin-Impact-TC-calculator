import { expect, it } from "vitest";
import catalog from "../data/generated/kits.json?raw";
import {
  characterCombatAdapter,
  evaluateCharacterCombat,
} from "./characterCombat";
import type { Kit } from "./talents";

const kits: Kit[] = JSON.parse(catalog);

function preview(
  slug: string,
  action: string,
  constellation: number,
  inputs = {},
  ascension = 6,
) {
  const kit = kits.find((entry) => entry.slug === slug)!;
  return evaluateCharacterCombat(
    kit,
    { ascension, constellation, trained: {} },
    action,
    inputs,
  );
}

function fact(result: ReturnType<typeof preview>, label: string) {
  return result.facts.find((row) => row.label === label)?.value;
}

const slugs = ["xiao", "razor"];

const x = (action: string, c: number, s = {}, a = 6) =>
  preview("xiao", action, c, { atk: 1000, ...s }, a);
it("converts split strikes and ramps all damage until Mask expiry", () => {
  const r = x("n1", 0, { burstAge: 3 });
  expect(r.packets).toHaveLength(2);
  expect(r.packets[1].normal).toBeCloseTo(275.44 * 1.6845 * 0.45);
  expect(x("high", 5, { burstAge: 12 }).packets[0].normal).toBeCloseTo(
    2043.855 * 1.95 * 0.45,
  );
  expect(x("charged", 5, { burstAge: 15 }).packets[0]).toMatchObject({
    element: "Physical",
    totalBonus: 0,
  });
  expect(x("low", 0, { burstAge: 1 }, 0).packets[0].totalBonus).toBeCloseTo(
    0.5845,
  );
});
it("refreshes A4 only after the current cast", () => {
  const s = { burstAge: 5, skillAge: 6.99, stacks: 2 };
  const r = x("skill", 3, s);
  expect(r.packets[0].normal).toBeCloseTo(3160 * 1.4 * 0.45);
  expect(fact(r, "A4 stacks after Skill")).toBe(3);
  expect(x("skill", 3, { ...s, skillAge: 7 }).packets[0].totalBonus).toBe(0.1);
  expect(() => x("skill", 3, { stacks: 4 })).toThrow(/Invalid/);
});
it("drains current HP and separates C2, C4 and C6 conditions", () => {
  expect(
    fact(
      x("burst", 5, { hp: 20000, hpPercent: 50 }),
      "Next HP drain at current HP",
    ),
  ).toBe(250);
  expect(fact(x("burst", 5, { hpPercent: 50 }), "DEF")).toBe(800);
  expect(fact(x("bench", 4, { hpPercent: 49 }), "DEF")).toBe(1400);
  expect(fact(x("bench", 2), "ER bonus")).toBe(25);
  const s = { burstAge: 4, charges: 1 };
  expect(fact(x("low", 6, s), "Charges after plunge")).toBe(1);
  expect(fact(x("low", 6, { ...s, targets: 2 }), "Charges after plunge")).toBe(
    2,
  );
  for (const last of [0.99, 1])
    expect(fact(x("skill", 6, { ...s, last }), "Ignore cooldown")).toBe(
      Number(last < 1),
    );
});
const r = (action: string, c: number, s = {}, a = 6) =>
  preview("razor", action, c, { atk: 1000, ...s }, a);
it("refreshes, expires and converts Sigils and applies Hunger", () => {
  expect(fact(r("tap", 0, { sigils: 2, energy: 49 }), "ER bonus")).toBe(90);
  expect(fact(r("tap", 0, { sigils: 2, energy: 50 }), "ER bonus")).toBe(60);
  expect(fact(r("hold", 0, { sigils: 3 }), "Energy returned")).toBe(15);
  expect(fact(r("burst", 0, { sigils: 3, age: 18 }), "Energy returned")).toBe(
    0,
  );
  expect(fact(r("tap", 0), "Cooldown")).toBeCloseTo(4.92);
  expect(fact(r("burst", 0, {}, 0), "Skill reset")).toBe(0);
});
it("separates wolf and lightning and disables charging", () => {
  const v = r("n1", 6, { burstAge: 2, lightning: 10 });
  expect(v.packets.map((p) => p.kind)).toEqual(["normal", "burst", "proc"]);
  expect(v.packets[1].base).toBeCloseTo(959.2 * 0.3);
  expect(fact(v, "Sigils after action")).toBe(0);
  expect(fact(r("n1", 6, { burstAge: 15 }), "Sigils after action")).toBe(1);
  expect(r("n1", 6, { lightning: 9.9 }).packets).toHaveLength(1);
  expect(r("spin", 0, { burstAge: 0 }).packets).toHaveLength(0);
  expect(fact(r("swap", 0, { burstAge: 7.5 }), "Energy returned")).toBe(5);
});
it("applies temporary C1, C2 and C4 against eligible targets", () => {
  const v = r("hold", 5, { pickup: 7, enemyHp: 29, bite: 6 }).packets[0];
  expect(v.rate).toBeCloseTo(0.15);
  expect(v.normal).toBeCloseTo((3690 * 1.1 * 0.9) / 1.85);
  expect(
    r("tap", 5, { pickup: 8, enemyHp: 30, bite: 7 }).packets[0],
  ).toMatchObject({ rate: 0.05, effectiveDefReduction: 0, totalBonus: 0 });
});
it("separates Homework upgrades from Secret Rite overflow", () => {
  const s = { homework: 1, burstAge: 4, sigils: 1, consumed: 14 };
  const w = r("n1", 6, s).packets[1];
  expect(w.base).toBeCloseTo(987.76);
  expect(w.critical).toBeCloseTo(w.normal * 2);
  expect(r("tap", 6, s).packets).toHaveLength(1);
  const v = r("tap", 6, { ...s, hexerei: 1, overflow: 1 });
  expect(fact(v, "Energy returned")).toBe(7);
  expect(v.packets[1].base).toBe(1500);
  expect(
    r("tap", 6, { ...s, hexerei: 1, overflow: 0.99 }).packets,
  ).toHaveLength(1);
  expect(r("n1", 6, { ...s, consumed: 15 }).packets[0].rate).toBe(0.05);
});
it.each(slugs)("evaluates every catalog action for %s at C6", (slug) => {
  const adapter = characterCombatAdapter(slug)!;
  for (const action of Object.keys(adapter.actions)) preview(slug, action, 6);
});
it("grants one C6 charge only on a multi-target landing during Mask", () => {
  const s = { burstAge: 14.99, targets: 3, charges: 2 };
  for (const action of ["collision", "low", "high"]) {
    const v = x(action, 6, s);
    expect(fact(v, "Charges after plunge")).toBe(
      action === "collision" ? 2 : 3,
    );
    expect(fact(v, "Ignore cooldown window")).toBe(
      action === "collision" ? 0 : 1,
    );
  }
  expect(
    fact(x("high", 6, { ...s, burstAge: 15 }), "Ignore cooldown window"),
  ).toBe(0);
  expect(fact(x("low", 5, s), "Ignore cooldown window")).toBe(0);
});
it("limits swap refunds to the active wolf and identifies estimates", () => {
  const swap = (burstAge: number, refund = -1) =>
    r("swap", 0, { burstAge, refund });
  expect(fact(swap(0), "Energy returned")).toBe(10);
  expect(fact(swap(3), "Swap refund")).toBe("Linear estimate");
  expect(fact(swap(3, 6.5), "Energy returned")).toBe(6.5);
  expect(fact(swap(3, 0), "Energy returned")).toBe(0);
  expect(fact(swap(15, 10), "Energy returned")).toBe(0);
  for (const n of [-0.5, 10.1]) expect(() => swap(1, n)).toThrow();
});
it("applies C4 between press damage and a single overflow strike", () => {
  const s = { burstAge: 1, sigils: 3, hexerei: 1, overflow: 1 };
  const v = r("tap", 6, s);
  expect(v.packets.map((p) => p.effectiveDefReduction)).toEqual([0, 0.15]);
  expect(v.packets[1].normal).toBeCloseTo((1500 * 0.9) / 1.85);
  expect(fact(v, "Energy returned")).toBe(7);
  expect(fact(v, "Sigils after action")).toBe(3);
  for (const change of [{ burstAge: 15 }, { overflow: 0.99 }, { age: 18 }])
    expect(fact(r("tap", 6, { ...s, ...change }), "Energy returned")).toBe(0);
});
