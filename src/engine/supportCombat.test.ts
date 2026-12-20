import { expect, it } from "vitest";
import catalog from "../data/generated/kits.json?raw";
import { resolveBuffs } from "./buffs";
import {
  characterCombatAdapter,
  evaluateCharacterCombat,
} from "./characterCombat";
import type { Kit } from "./talents";

const kits: Kit[] = JSON.parse(catalog);
const slugs = ["gorou", "kujousara", "shenhe", "yunjin"];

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

it("uses independent ATK and DEF terms for Gorou’s A4 Skill without its new banner buff", () => {
  const inputs = { atk: 1000, def: 1000 };
  const result = preview("gorou", "skill", 3, inputs);
  expect(
    result.packets[0].contributions.map(({ stat, amount }) => [stat, amount]),
  ).toEqual([
    ["atk", 1340],
    ["def", 1560],
  ]);
  expect(result.packets[0].base).toBe(2900);
  expect(result.packets[0].totalBonus).toBe(0);
  expect(preview("gorou", "skill", 3, inputs, 3).packets[0].base).toBe(1340);
});

it("extends General’s Glory through C2, gates C4 by tier and keeps C6 Geo-only", () => {
  const inputs = {
    atk: 1000,
    def: 1000,
    baseDef: 600,
    burstAge: 11,
    extensionEvents: 3,
    c6Age: 11,
    geoAtLastCast: 2,
    healingBonus: 20,
    onField: 0,
  };
  const result = preview("gorou", "collapse", 6, inputs);
  expect(result.packets[0].base).toBeCloseTo(1150 * 0.92225);
  expect(result.packets[0].critical / result.packets[0].normal).toBeCloseTo(
    1.7,
  );
  expect(
    preview("gorou", "collapse", 6, { ...inputs, burstAge: 12 }).packets,
  ).toHaveLength(0);
  expect(
    fact(
      preview("gorou", "heal", 6, inputs),
      "Active recipient healing per tick",
    ),
  ).toBeCloseTo(690);
  expect(
    fact(
      preview("gorou", "heal", 6, { ...inputs, geoCount: 1 }),
      "Active recipient healing per tick",
    ),
  ).toBe(0);
  expect(
    preview("gorou", "n1", 6, inputs).packets[0].critical /
      preview("gorou", "n1", 6, inputs).packets[0].normal,
  ).toBeCloseTo(1.5);
});

it("uses Sara’s older ATK snapshot and gates dynamic Electro-only C6 separately", () => {
  const inputs = {
    atk: 1000,
    baseAtk: 500,
    buffAge: 6.01,
    burstCastAge: 1,
    clusters: 6,
  };
  const result = preview("kujousara", "storm", 6, inputs);
  expect(result.packets).toHaveLength(6);
  expect(result.packets[0].base).toBeCloseTo(1268.5 * 0.4265);
  expect(result.packets[0].critical / result.packets[0].normal).toBeCloseTo(
    1.5,
  );
  const active = preview("kujousara", "storm", 6, { ...inputs, buffAge: 5.99 });
  expect(active.packets[0].critical / active.packets[0].normal).toBeCloseTo(
    2.1,
  );
  expect(preview("kujousara", "storm", 3, inputs).packets).toHaveLength(4);
});

it("splits Sara’s weaker Crowfeather from the full projectile and computes Decorum from ER", () => {
  const inputs = { atk: 1000, recharge: 175, decorumAge: 3 };
  const weak = preview("kujousara", "c2", 5, inputs);
  expect(weak.packets[0].base).toBeCloseTo(471.6);
  expect(fact(weak, "Electro particles")).toBe(0);
  expect(
    fact(
      preview("kujousara", "ambush", 5, inputs),
      "Direct Energy restored to each party member",
    ),
  ).toBeCloseTo(2.1);
  expect(
    fact(
      preview("kujousara", "ambush", 5, { ...inputs, decorumAge: 2.99 }),
      "Direct Energy restored to each party member",
    ),
  ).toBe(0);
  expect(
    fact(
      preview("kujousara", "full", 5, { coverAge: 18 }),
      "Fully charged shot leaves Crowfeather",
    ),
  ).toBe("No");
});

it("applies Shenhe’s fresh Quill and consumes C4’s entered prior stacks on a new Skill", () => {
  const result = preview("shenhe", "press", 6, {
    atk: 1000,
    quillsUsed: 7,
    mantraStacks: 10,
    mantraAge: 59.99,
  });
  expect(result.packets[0].base).toBeCloseTo(2310.7);
  expect(result.packets[0].totalBonus).toBeCloseTo(0.65);
  expect(fact(result, "Skyfrost Mantra stacks consumed")).toBe(10);
  expect(fact(result, "Skill charges")).toBe(2);
  expect(
    fact(
      preview("shenhe", "press", 6, { mantraStacks: 10, mantraAge: 60 }),
      "Skyfrost Mantra stacks consumed",
    ),
  ).toBe(0);
});

it("uses the last Shenhe cast’s quota per hit and preserves it for C6 Cryo normals", () => {
  const inputs = {
    atk: 1000,
    pressAge: 6,
    holdAge: 5,
    quillsUsed: 6,
    cryoInfused: 1,
  };
  const spending = preview("shenhe", "n4", 5, inputs);
  expect(
    spending.packets.map(({ base }) => Math.round(base * 100) / 100),
  ).toEqual([833.86, 263.16]);
  const free = preview("shenhe", "n4", 6, inputs);
  expect(free.packets.map(({ base }) => Math.round(base * 100) / 100)).toEqual([
    833.86, 833.86,
  ]);
  const exhausted = preview("shenhe", "n4", 6, { ...inputs, quillsUsed: 7 });
  expect(exhausted.packets[0].base).toBeCloseTo(263.16);
  const pulse = preview("shenhe", "pulse", 6, { ...inputs, fieldAge: 17.99 });
  expect(pulse.packets[0].effectiveResistance).toBeCloseTo(0.01);
  expect(
    preview("shenhe", "pulse", 6, { ...inputs, fieldAge: 18 }).packets,
  ).toHaveLength(0);
});

it("uses the current Yun Jin DEF and diversity grant, then spends quota per packet", () => {
  const inputs = {
    atk: 1000,
    def: 900,
    baseDef: 500,
    burstAge: 3,
    crystallizeAge: 11.99,
    triggerCount: 29,
  };
  const result = preview("yunjin", "n3", 6, inputs);
  expect(result.packets[0].base).toBeCloseTo(746.62);
  expect(result.packets[1].base).toBeCloseTo(275.2);
  expect(result.packets[1].totalBonus).toBe(0.15);
  expect(fact(result, "Recipient C6 Normal Attack Speed bonus")).toBe(12);
  const other = {
    actor: "kaeya",
    active: "kaeya",
    time: 0,
    hp: 1,
    kind: "normal",
    element: "Physical",
  };
  expect(resolveBuffs(result.buffs, other).modifiers.flatBonus).toBeCloseTo(
    517,
  );
  expect(
    resolveBuffs(result.buffs, { ...other, kind: "charged" }).modifiers
      .flatBonus,
  ).toBeUndefined();
  expect(
    preview("yunjin", "n3", 6, { ...inputs, burstAge: 12 }).packets[0].base,
  ).toBeCloseTo(229.62);
});

it("uses Yun Jin’s precise counter and C1 cooldown without granting them before unlock", () => {
  const inputs = { def: 1000, baseDef: 500, perfect: 1, crystallizeAge: 12 };
  const active = preview("yunjin", "skill", 5, inputs);
  expect(active.packets[0].base).toBe(4660);
  expect(fact(active, "Skill cooldown")).toBeCloseTo(7.38);
  expect(preview("yunjin", "skill", 0, inputs, 0).packets[0].base).toBe(1491.2);
});

it.each(slugs)("evaluates every catalog action for %s at C6", (slug) => {
  const adapter = characterCombatAdapter(slug)!;
  for (const action of Object.keys(adapter.actions)) preview(slug, action, 6);
});
