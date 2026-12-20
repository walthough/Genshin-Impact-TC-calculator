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

const slugs = ["collei", "kirara", "yaoyao"];

const co = (action: string, c: number, s = {}, a = 6) =>
  preview("collei", action, c, { atk: 1000, ...s }, a);
it("gates Sprout and extends it only once", () => {
  expect(co("sprout", 2, {}, 0).packets).toHaveLength(0);
  expect(co("sprout", 0, { reaction: 2 }).packets).toHaveLength(0);
  expect(co("sprout", 0, { reaction: 1 }).packets[0].base).toBe(400);
  expect(co("sprout", 2, { returnAge: 3 }).packets).toHaveLength(0);
  expect(co("sprout", 2, { returnAge: 5, reaction: 2 }).packets[0].kind).toBe(
    "skill",
  );
  expect(co("sprout", 2, { returnAge: 6, reaction: 1 }).packets).toHaveLength(
    0,
  );
});
it("counts a single C6 proc and keeps C1 off field", () => {
  const r = co("back", 6, { off: 1 });
  expect(r.packets[0].base).toBeCloseTo(1890);
  expect(r.packets[1]).toMatchObject({ kind: "proc", base: 2000 });
  expect(fact(r, "ER bonus")).toBe(20);
  expect(co("back", 6, { firstHit: 0 }).packets).toHaveLength(1);
  expect(fact(co("out", 1, { off: 1 }), "ER bonus")).toBe(0);
});
it("caps zone extensions separately from C4", () => {
  const s = { zoneReactions: 5, burstAge: 8 };
  const r = co("leap", 5, s);
  expect(fact(r, "Zone duration")).toBe(9);
  expect(r.packets[0].base).toBeCloseTo(540.6);
  expect(r.buffs[0].target).toBe("allies");
  expect(co("leap", 5, s, 3).packets).toHaveLength(0);
  expect(co("leap", 5, { ...s, burstAge: 9 }).packets).toHaveLength(0);
  expect(fact(co("leap", 5, { burstAge: 12 }), "Ally EM")).toBe(0);
});
const k = (action: string, c: number, s = {}, a = 6) =>
  preview("kirara", action, c, { atk: 1000, hp: 20000, ...s }, a);
it("adds partial shields up to the cap and checks the ally timer", () => {
  expect(fact(k("tap", 0), "Shield absorption")).toBeCloseTo(2962.2313);
  expect(
    fact(k("exit", 3, { stacks: 3, remaining: 5000 }), "Shield absorption"),
  ).toBe(6042);
  expect(fact(k("cancel", 3, { stacks: 2 }), "Shield absorption")).toBeCloseTo(
    1510,
  );
  expect(fact(k("ally", 3, { transport: 10 }), "Against Dendro")).toBeCloseTo(
    6042,
  );
  expect(
    fact(k("ally", 3, { transport: 9 }), "Shield absorption"),
  ).toBeUndefined();
  expect(() => k("exit", 3, { stacks: 4 })).toThrow(/Invalid/);
});
it("limits Parcel impacts and applies the Skill bonus", () => {
  expect(k("crash", 0, { impact: 0.49 }).packets).toHaveLength(0);
  expect(k("crash", 0, { time: 10 }).packets).toHaveLength(0);
  const r = k("crash", 0, { impact: 0.5, stacks: 3 });
  expect(fact(r, "Stacks after impact")).toBe(3);
  expect(r.packets[0].normal).toBeCloseTo(336 * 1.08 * 0.45);
  expect(k("exit", 3, {}, 3).packets[0].base).toBeCloseTo(1800);
});
it("checks C1 thresholds, shield expiry, C4 and C6", () => {
  for (const hp of [7999, 8000, 40000])
    expect(fact(k("burst", 1, { hp }), "Extra Cardamoms")).toBe(
      hp === 7999 ? 0 : hp === 8000 ? 1 : 4,
    );
  expect(k("burst", 6).packets[0].normal).toBeCloseTo(7128 * 1.18 * 0.45);
  const s = { shieldAge: 11, last: 3.8, castAge: 15 };
  expect(k("follow", 6, s).packets[0]).toMatchObject({
    kind: "burst",
    base: 2000,
    totalBonus: 0,
  });
  expect(k("follow", 6, { ...s, last: 3.79 }).packets).toHaveLength(0);
  expect(k("follow", 6, { ...s, shieldAge: 12 }).packets).toHaveLength(0);
});
const y = (action: string, c: number, s = {}, a = 6) =>
  preview(
    "yaoyao",
    action,
    c,
    { atk: 1000, hp: 20000, healingBonus: 20, ...s },
    a,
  );
it("checks targeting, conversion and swaps", () => {
  const s = { lowest: 70, burstAge: 4, prior: 2 };
  const r = y("throw", 5, s);
  expect(fact(r, "Target")).toBe("Lowest HP");
  expect(fact(r, "Party healing per member")).toBeCloseTo(
    (504.2 + 257.3401) * 1.2,
  );
  expect(r.packets[0].normal).toBeCloseTo(902 * 1.15 * 0.45);
  const off = y("throw", 5, { ...s, off: 1, lowest: 71 });
  expect(fact(off, "Target")).toBe("Opponent");
  expect(off.packets[0]).toMatchObject({
    kind: "skill",
    base: 374,
    totalBonus: 0,
  });
  expect(fact(off, "Healing per nearby character")).toBeCloseTo(
    (428.56 + 218.73834) * 1.2,
  );
});
it("limits movement throws and refunds independently", () => {
  const s = { burstAge: 1, lastMove: 0.6, lastEnergy: 0.8, lastStamina: 5 };
  const r = y("move", 2, s);
  expect(fact(r, "Stamina restored")).toBe(15);
  expect(fact(r, "Energy restored")).toBe(3);
  expect(y("move", 2, s, 0).packets).toHaveLength(0);
  expect(y("move", 2, { ...s, lastMove: 0.59 }).packets).toHaveLength(0);
  expect(y("jump", 2, { burstAge: 5 }).packets).toHaveLength(0);
  expect(
    fact(y("move", 2, { ...s, lastEnergy: 0.79 }), "Energy restored"),
  ).toBe(0);
  expect(
    fact(y("move", 2, { ...s, lastStamina: 4.99 }), "Stamina restored"),
  ).toBe(0);
});
it("checks HoT, mastery cap and Mega quota", () => {
  expect(fact(y("tick", 0, { prior: 5 }), "Starscatter healing")).toBeCloseTo(
    192,
  );
  expect(fact(y("tick", 0, { prior: 5.01 }), "Starscatter healing")).toBe(0);
  expect(fact(y("skill", 4, { hp: 50000 }), "EM bonus")).toBe(120);
  expect(fact(y("throw", 4, { skillAge: 8 }), "EM bonus")).toBe(0);
  const r = y("throw", 6, { ready: 1, mega: 1 });
  expect(r.packets[1].base).toBe(750);
  expect(fact(r, "Mega active healing")).toBe(1800);
  expect(y("throw", 6, { ready: 1, mega: 2 }).packets).toHaveLength(1);
});
it.each(slugs)("evaluates every catalog action for %s at C6", (slug) => {
  const adapter = characterCombatAdapter(slug)!;
  for (const action of Object.keys(adapter.actions)) preview(slug, action, 6);
});
