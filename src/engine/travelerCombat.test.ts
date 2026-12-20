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

const geo = "travelergeo",
  anemo = "traveleranemo",
  dendro = "travelerdendro";
const slugs = [geo, anemo, dendro];
const s = { atk: 1000, baseAtk: 500 };
it.each([geo, anemo])(
  "checks fifth hit order for both Travelers (%s)",
  (slug) => {
    expect(preview(slug, "n5", 0, s, 0).packets).toHaveLength(1);
    expect(preview(slug, "n5", 0, s).packets[0].base).toBe(600);
    expect(preview(slug, "n5", 0, { ...s, lumine: 1 }).packets[1].base).toBe(
      600,
    );
  },
);
it("checks prior Geo field at cast and C4 distinct target cap", () => {
  const r = preview(geo, "burst", 6, { ...s, targets: 6 });
  expect(r.packets).toHaveLength(4);
  expect(r.packets[0].base).toBe(1850);
  expect(r.packets[0].rate).toBe(0.05);
  expect(fact(r, "Energy restored")).toBe(25);
  expect(fact(r, "Stonewall duration")).toBe(20);
  expect(preview(geo, "burst", 6, { wallAge: 19 }).packets[0].rate).toBeCloseTo(
    0.15,
  );
  expect(preview(geo, "burst", 5, { wallAge: 15 }).packets[0].rate).toBe(0.05);
});
it("checks A1 and C2 including instant break and C6 expiry", () => {
  expect(fact(preview(geo, "skill", 0), "Skill cooldown")).toBe(6);
  expect(fact(preview(geo, "skill", 0, {}, 0), "Skill cooldown")).toBe(8);
  expect(preview(geo, "destroy", 6, { meteorAge: 0 }).packets).toHaveLength(0);
  expect(
    preview(geo, "destroy", 6, { ...s, meteorAge: 40 }).packets[0].base,
  ).toBe(3100);
  expect(preview(geo, "destroy", 5, { meteorAge: 31 }).packets).toHaveLength(0);
});
it("separates all cuts from absorption and checks release threshold", () => {
  const r = preview(anemo, "skill", 0, { ...s, cuts: 6, absorb: 2, first: 2 });
  expect(r.packets.map((p) => p.base)).toEqual([
    120, 120, 30, 168, 42, 168, 42, 168, 42, 168, 42, 1920, 480,
  ]);
  expect(fact(r, "Skill cooldown")).toBe(8);
  expect(preview(anemo, "skill", 0, { ...s, cuts: 2 }).packets[2].base).toBe(
    1760,
  );
});
it("gates Second Wind and caps its trigger frequency", () => {
  const input = { kill: 1, hp: 10000, healAge: 5 };
  const r = preview(anemo, "skill", 4, input);
  expect(fact(r, "Second Wind per tick")).toBe(200);
  expect(fact(r, "C1 pull radius")).toBe(5);
  expect(fact(r, "Damage reduction while casting")).toBe(10);
  expect(fact(r, "Total kit ER bonus")).toBe(16);
  expect(
    fact(
      preview(anemo, "skill", 4, { ...input, healAge: 4.99 }),
      "Second Wind per tick",
    ),
  ).toBe(0);
});
it("uses the previous absorbed element for C6", () => {
  const input = { absorb: 1, previous: 2, shredAge: 9 };
  expect(
    preview(anemo, "burst", 6, input).packets.map((p) => p.effectiveResistance),
  ).toEqual([-0.1, 0.1]);
  expect(
    preview(anemo, "burst", 6, { ...input, absorb: 2 }).packets[1]
      .effectiveResistance,
  ).toBe(-0.1);
  expect(
    preview(anemo, "burst", 6, { ...input, shredAge: 10 }).packets[0]
      .effectiveResistance,
  ).toBe(0.1);
});
it("uses C4 transfiguration stacks, C1 refund and C6 bonus", () => {
  const input = { ...s, em: 100, lampAge: 2, form: 2 };
  const r = preview(dendro, "skill", 6, input);
  expect(fact(r, "Active character EM gain")).toBe(42);
  expect(fact(r, "Energy restored")).toBe(3.5);
  expect(r.packets[0].base).toBe(2880);
  expect(r.packets[0].totalBonus).toBeCloseTo(0.333);
  expect(
    fact(preview(dendro, "skill", 6, input, 0), "Active character EM gain"),
  ).toBe(0);
});
it("expires extended lamp, separates off-field A4 and Pyro explosion", () => {
  const input = { ...s, lampAge: 14, form: 3, off: 1, captured: 200 };
  const r = preview(dendro, "explode", 6, input);
  expect(r.packets[0].base).toBe(5010);
  expect(r.packets[0].totalBonus).toBe(0.2);
  expect(fact(r, "Active character EM gain")).toBe(60);
  expect(preview(dendro, "tick", 6, input).packets).toHaveLength(0);
  expect(
    preview(dendro, "explode", 6, { ...input, lampAge: 15 }).packets,
  ).toHaveLength(0);
  expect(preview(dendro, "tick", 1, { lampAge: 12 }).packets).toHaveLength(0);
});
it("requires upgrade, stacks and 15 seconds and applies resonance to both cuts", () => {
  const input = { ...s, upgrade: 1, blades: 3, specialAge: 15 };
  const r = preview(geo, "charged", 0, input);
  expect(r.packets[0].base).toBeCloseTo(1934.9);
  expect(r.packets[0].rate).toBeCloseTo(0.15);
  expect(fact(r, "Party Shield Strength after action")).toBe(20);
  for (const changes of [{ blades: 2 }, { upgrade: 0 }, { specialAge: 14.99 }])
    expect(
      preview(geo, "charged", 0, { ...input, ...changes }).packets[0].element,
    ).toBe("Physical");
  expect(
    preview(dendro, "charged", 0, input)
      .packets.slice(2)
      .map((p) => p.base),
  ).toEqual([1320, 1320]);
});
it("consumes one Wind per distinct element", () => {
  const input = { ...s, upgrade: 1, bladeHydro: 1, bladeCryo: 1, resPyro: 0 };
  const r = preview(anemo, "charged", 0, input);
  expect(r.packets.map((p) => p.element)).toEqual([
    "Anemo",
    "Anemo",
    "Hydro",
    "Cryo",
  ]);
  expect(r.packets[2].base).toBe(500);
});
it.each(slugs)("evaluates every catalog action for %s at C6", (slug) => {
  const adapter = characterCombatAdapter(slug)!;
  for (const action of Object.keys(adapter.actions)) preview(slug, action, 6);
});
