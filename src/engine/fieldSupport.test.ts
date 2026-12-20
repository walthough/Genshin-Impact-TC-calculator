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

const slugs = ["candace", "dori", "mika"];
const s = { atk: 1000, hp: 20000, baseHp: 10000 };
it("uses HP before the current Skill hit and charges instantly only after A1", () => {
  const input = { ...s, block: 1 };
  const r = preview("candace", "hold", 4, input);
  expect(r.packets[0].base).toBeCloseTo(3808);
  expect(fact(r, "Skill cooldown")).toBe(6);
  expect(fact(r, "Max HP after hit")).toBe(22000);
  expect(preview("candace", "hold", 4, input, 0).packets[0].base).toBe(2400);
  expect(
    preview("candace", "hold", 4, { ...input, skillAge: 14 }).packets[0].base,
  ).toBeCloseTo(4188.8);
});
it("infuses charged and split normal attacks but only buffs normals", () => {
  const input = { ...s, burstAge: 11, skillAge: 14 };
  const r = preview("candace", "n3", 2, input);
  expect(r.packets.map((p) => p.element)).toEqual(["Hydro", "Hydro"]);
  expect(r.packets[1].totalBonus).toBeCloseTo(0.31);
  expect(preview("candace", "charged", 2, input).packets[0].totalBonus).toBe(0);
  expect(preview("candace", "n1", 1, { burstAge: 12 }).packets[0].element).toBe(
    "Physical",
  );
});
it("keeps swap quota separate from C6", () => {
  const input = { ...s, burstAge: 6, swaps: 3, lastWave: 2.3 };
  expect(preview("candace", "swap", 6, input).packets).toHaveLength(0);
  expect(preview("candace", "wave", 6, input).packets[0].base).toBe(3000);
  for (const changes of [{ lastWave: 2.29 }, { ally: 0 }])
    expect(
      preview("candace", "wave", 6, { ...input, ...changes }).packets,
    ).toHaveLength(0);
});
it("refunds once per Cannon with a cap and checks the Jinni connection", () => {
  const r = preview("dori", "skill", 1, { ...s, er: 350 });
  expect(r.packets).toHaveLength(4);
  expect(r.packets[1].base).toBeCloseTo(315.6);
  expect(fact(r, "Dori Energy restored")).toBe(15);
  expect(
    fact(preview("dori", "skill", 1, { er: 230 }), "Dori Energy restored"),
  ).toBe(11.5);
  const input = { burstAge: 11, lastCd: 3 };
  expect(
    fact(preview("dori", "reaction", 0, input), "Skill cooldown reduction"),
  ).toBe(1);
  expect(
    fact(
      preview("dori", "reaction", 0, { ...input, linked: 0 }),
      "Skill cooldown reduction",
    ),
  ).toBe(0);
});
it("gates Jinni buffs on separate strict thresholds", () => {
  const input = { ...s, burstAge: 3, energy: 50, health: 49, lastHeal: 2 };
  const r = preview("dori", "heal", 4, input);
  expect(fact(r, "Jinni healing")).toBeCloseTo((1667.5 + 850.6519) * 1.5);
  expect(fact(r, "Recipient ER bonus")).toBe(0);
  expect(r.packets[0]).toMatchObject({ kind: "proc", base: 500 });
  const other = preview("dori", "heal", 4, {
    ...input,
    health: 50,
    energy: 49,
    combat: 0,
  });
  expect(fact(other, "Recipient ER bonus")).toBe(30);
  expect(fact(other, "Jinni healing")).toBeCloseTo(2518.1519);
  expect(other.packets).toHaveLength(0);
});
it("checks Dori infusion and C6 cooldown independently", () => {
  const input = { ...s, skillAge: 2, lastC6: 0.1 };
  expect(
    fact(preview("dori", "n2", 6, input), "Party healing per member"),
  ).toBe(800);
  expect(
    fact(
      preview("dori", "n2", 6, { ...input, lastC6: 0.099 }),
      "Party healing per member",
    ),
  ).toBeUndefined();
  expect(preview("dori", "high", 6, { skillAge: 3 }).packets[0].element).toBe(
    "Physical",
  );
  expect(preview("dori", "high", 6, input).packets[0].element).toBe("Electro");
});
it("clears previous Detector on recast and limits hold shards to other enemies", () => {
  const r = preview("mika", "hold", 6, { ...s, targets: 6, stacks: 5 });
  expect(r.packets).toHaveLength(4);
  expect(r.packets[1].base).toBe(315);
  expect(fact(r, "Detector stacks")).toBe(4);
  expect(
    fact(
      preview("mika", "hold", 0, { targets: 1, stacks: 3 }),
      "Detector stacks",
    ),
  ).toBe(0);
  expect(
    fact(preview("mika", "tap", 6, { targets: 6 }), "Detector stacks"),
  ).toBe(5);
});
it("requires both states for one A4 stack and active Soulwind for C6", () => {
  const input = { skillAge: 11, burstAge: 14, stacks: 4 };
  expect(fact(preview("mika", "crit", 6, input), "Detector stacks")).toBe(5);
  expect(
    fact(preview("mika", "crit", 6, { ...input, used: 1 }), "Detector stacks"),
  ).toBe(4);
  const p = preview("mika", "n4", 6, input).packets[0];
  expect(p.totalBonus).toBe(0.4);
  expect(p.critical).toBeCloseTo(p.normal * 2.1);
  expect(
    preview("mika", "n4", 6, { ...input, skillAge: 12 }).packets[0].totalBonus,
  ).toBe(0);
});
it("checks C1 interval at the boundary and fifth C4 refund", () => {
  const input = { ...s, skillAge: 2, burstAge: 3, lastHeal: 2.175, refunds: 4 };
  const r = preview("mika", "eagle", 4, input);
  expect(fact(r, "Eagleplume healing")).toBe(918);
  expect(fact(r, "Mika Energy")).toBe(3);
  expect(
    fact(preview("mika", "eagle", 4, { ...input, refunds: 5 }), "Mika Energy"),
  ).toBe(0);
  expect(
    fact(
      preview("mika", "eagle", 4, { ...input, lastHeal: 2.174 }),
      "Eagleplume healing",
    ),
  ).toBe(0);
});
it.each(slugs)("evaluates every catalog action for %s at C6", (slug) => {
  const adapter = characterCombatAdapter(slug)!;
  for (const action of Object.keys(adapter.actions)) preview(slug, action, 6);
});
