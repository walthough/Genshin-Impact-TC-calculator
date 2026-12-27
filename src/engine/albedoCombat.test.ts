import { expect, it } from "vitest";
import { resolveBuffs } from "./buffs";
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

const slugs = ["albedo"];
const build = { atk: 1000, def: 1000, baseDef: 600, skillAge: 2 };
it("checks Solar duration, enemy HP and Blossom interval independently", () => {
  for (const input of [{ skillAge: 30 }, { last: 1.99 }, { broken: 1 }])
    expect(
      preview("albedo", "flower", 0, { ...build, ...input }).packets,
    ).toHaveLength(0);
  const s = { ...build, last: 2, enemy: 49.9 };
  const hit = preview("albedo", "flower", 1, s);
  expect(hit.packets[0].base).toBeCloseTo(1336);
  expect(hit.packets[0].totalBonus).toBe(0.25);
  expect(fact(hit, "Energy restored")).toBe(1.2);
  expect(
    preview("albedo", "flower", 1, { ...s, enemy: 50 }).packets[0].totalBonus,
  ).toBe(0);
  expect(preview("albedo", "flower", 1, s, 0).packets[0].totalBonus).toBe(0);
});
it("checks independent Silver timers and only generates one Transient hit", () => {
  const s = { ...build, hexerei: 1, broken: 1, first: 10, second: 9 };
  const r = preview("albedo", "flower", 0, s);
  expect(r.packets).toHaveLength(1);
  expect(r.packets[0].base).toBeCloseTo(3736);
  expect(fact(r, "Silver count after action")).toBe(2);
  expect(
    preview("albedo", "flower", 0, { ...s, second: 10 }).packets,
  ).toHaveLength(0);
});
it("applies boosted C1 DEF and C2 off-field blossoms with A4 separately", () => {
  const s = { ...build, homework: 1, off: 1, stacks: 3, stackAge: 0 };
  const r = preview("albedo", "flower", 2, s);
  expect(r.packets.slice(1).map((p) => p.base)).toEqual([3900, 3900, 3900]);
  expect(fact(r, "Remaining Fatal Reckoning")).toBe(0);
  expect(fact(r, "Team EM")).toBe(125);
  expect(fact(preview("albedo", "flower", 2, s, 3), "Team EM")).toBe(0);
  expect(
    fact(
      preview("albedo", "flower", 2, { ...s, off: 0 }),
      "Remaining Fatal Reckoning",
    ),
  ).toBe(4);
  expect(
    preview("albedo", "flower", 2, { ...s, skillAge: 20 }).packets[1].base,
  ).toBe(3000);
});
it("consumes live stacks once on cast and applies them to each Fatal Blossom", () => {
  const s = { ...build, hits: 2, stacks: 3, stackAge: 0 };
  const r = preview("albedo", "burst", 2, s);
  expect(r.packets[0].base).toBeCloseTo(4572);
  expect(r.packets[2].base).toBeCloseTo(1620);
  expect(fact(r, "Remaining Fatal Reckoning")).toBe(0);
  expect(
    preview("albedo", "burst", 2, { ...s, stackAge: 30 }).packets[0].base,
  ).toBeCloseTo(3672);
});
it("caps Secret Rite bonuses and checks the recipient", () => {
  const r = preview("albedo", "n1", 0, {
    ...build,
    def: 4000,
    hexerei: 1,
    silverAge: 17,
  });
  expect(r.packets[0].totalBonus).toBeCloseTo(0.42);
  const ally = {
    actor: "other",
    active: "other",
    kind: "skill",
    element: "Geo",
    hp: 1,
    time: 0,
  };
  expect(resolveBuffs(r.buffs, ally).modifiers.extraBonus).toBe(0.12);
  expect(
    resolveBuffs(r.buffs, { ...ally, hexerei: true }).modifiers.extraBonus,
  ).toBeCloseTo(0.42);
});
it("limits jump bonus to impact and consumes Silver on C6 Burst", () => {
  const s = { ...build, hexerei: 1, first: 1, jumpAge: 2, protected: 1 };
  expect(preview("albedo", "high", 6, s).packets[0].totalBonus).toBeCloseTo(
    0.952,
  );
  expect(
    preview("albedo", "collision", 6, s).packets[0].totalBonus,
  ).toBeCloseTo(0.652);
  expect(
    preview("albedo", "low", 6, { ...s, impactAge: 0.1 }).packets[0].totalBonus,
  ).toBeCloseTo(0.652);
  const burst = preview("albedo", "burst", 6, s);
  expect(fact(burst, "Silver count after action")).toBe(0);
  expect(burst.packets[0].base).toBeCloseTo(6150);
  expect(burst.packets[1].base).toBeCloseTo(5710);
});
it.each(slugs)("evaluates every catalog action for %s at C6", (slug) => {
  const adapter = characterCombatAdapter(slug)!;
  for (const action of Object.keys(adapter.actions)) preview(slug, action, 6);
});
