import { expect, it } from "vitest";
import catalog from "../data/generated/kits.json?raw";
import { resolveBuffs } from "./buffs";
import { evaluateCharacterCombat } from "./characterCombat";
import type { Kit } from "./talents";

const kits: Kit[] = JSON.parse(catalog);
const bennett = kits.find((kit) => kit.slug === "bennett")!;

it("keeps a successful Bennett grant for 2.1s without extra healing or double ATK", () => {
  const field = (lastAtk: number, fieldAge: number, recipientHp: number) =>
    evaluateCharacterCombat(bennett, progression, "field", {
      baseAtk: 500,
      fieldAge,
      lastAtk,
      recipientHp,
    }).facts.map((row) => row.value);
  expect(field(2.099, 12, 50).slice(0, 2)).toEqual([280, 0]);
  expect(field(2.1, 12, 50).slice(0, 2)).toEqual([0, 0]);
  expect(field(1, 6, 70)[0]).toBe(280);
  const tap = (lastAtk: number) =>
    evaluateCharacterCombat(bennett, progression, "press", {
      fieldAge: 6,
      lastAtk,
      hpPercent: 100,
    }).packets[0].base;
  expect(tap(1)).toBe(tap(-1));
});
const barbara = kits.find((kit) => kit.slug === "barbara")!;
const aloy = kits.find((kit) => kit.slug === "aloy")!;
const yelan = kits.find((kit) => kit.slug === "yelan")!;
const progression = { ascension: 6, constellation: 0, trained: {} };

it("expires Bennett C6 infusion two seconds after exit independently of ATK", () => {
  const outside = (action: string, infusionExit: number, constellation = 6) =>
    evaluateCharacterCombat(
      bennett,
      { ...progression, constellation },
      action,
      { fieldAge: 6, fieldTick: 0, infusionExit, recipientHp: 50 },
    );
  expect(outside("field", 1.999).facts.map((f) => f.value).slice(0, 4))
    .toEqual([0, 0, 0, "Yes"]);
  for (const action of ["n1", "charged", "high"]) {
    for (const hit of outside(action, 1.999).packets) {
      expect(hit.element).toBe("Pyro");
      expect(hit.totalBonus).toBe(0);
    }
    expect(outside(action, 2).packets[0].element).toBe("Physical");
    expect(outside(action, 0, 5).packets[0].element).toBe("Physical");
  }
  const after = evaluateCharacterCombat(
    bennett,
    { ...progression, constellation: 6 },
    "field",
    { infusionExit: 2, lastAtk: 2.05 },
  );
  expect(after.facts[0].value).toBeGreaterThan(0);
  expect(after.facts[3].value).toBe("No");
});

it("keeps Bennett's charged skill hits and C4 follow-up separate", () => {
  const result = evaluateCharacterCombat(
    bennett,
    { ...progression, constellation: 4 },
    "hold1",
    { atk: 1000 },
  );
  // C3 raises the skill to Lv. 4. C4 scales the second slash by 135%.
  expect(
    result.packets.map(({ base, kind, element }) => [base, kind, element]),
  ).toEqual([
    [1050, "skill", "Pyro"],
    [1150, "skill", "Pyro"],
    [1552.5, "skill", "Pyro"],
  ]);
});

it("replaces Yelan's normal shot with a C6 charged packet and caps C4 Max HP", () => {
  const c6 = { ...progression, constellation: 6 };
  const inputs = {
    hp: 10000,
    baseHp: 10000,
    elements: 4,
    hpStacks: 6,
    hpBuffAge: 1,
    burstAge: 2,
    burstCastAge: 3,
  };
  const result = evaluateCharacterCombat(yelan, c6, "n4", inputs);
  expect(result.packets).toHaveLength(1);
  expect(result.packets[0].kind).toBe("charged");
  expect(result.packets[0].base).toBeCloseTo(3069.9552);
  expect(result.packets[0].totalBonus).toBeCloseTo(0.08);
  expect(
    evaluateCharacterCombat(yelan, c6, "n4", { ...inputs, arrowsFired: 5 })
      .packets,
  ).toHaveLength(2);
});

it("keeps all three Exquisite Throw projectiles and the C2 arrow separate", () => {
  const c2 = { ...progression, constellation: 2 };
  const inputs = { hp: 10000, baseHp: 10000, burstAge: 2, onField: 0 };
  const result = evaluateCharacterCombat(yelan, c2, "throw", {
    ...inputs,
    c2Age: 1.8,
  });
  expect(
    result.packets.map(({ base }) => Math.round(base * 1000) / 1000),
  ).toEqual([516.432, 516.432, 516.432, 1484]);
  expect(result.packets[0].totalBonus).toBe(0);
  expect(
    evaluateCharacterCombat(yelan, c2, "throw", { ...inputs, c2Age: 1.799 })
      .packets,
  ).toHaveLength(3);
  expect(
    evaluateCharacterCombat(yelan, c2, "throw", { ...inputs, burstAge: 15 })
      .packets,
  ).toHaveLength(0);
});

it("applies Bennett's own Burst buff and stacks skill cooldown reductions multiplicatively", () => {
  const c0 = evaluateCharacterCombat(bennett, progression, "burst", {
    atk: 1000,
    baseAtk: 500,
  });
  expect(c0.packets[0].base).toBeCloseTo(2979.84);
  const active = evaluateCharacterCombat(bennett, progression, "press", {
    fieldAge: 1,
  });
  const low = evaluateCharacterCombat(bennett, progression, "press", {
    fieldAge: 1,
    hpPercent: 70,
  });
  expect(
    active.facts.find((fact) => fact.label === "Skill cooldown")?.value,
  ).toBe(2);
  expect(low.facts.find((fact) => fact.label === "Skill cooldown")?.value).toBe(
    4,
  );
});

it("infuses only Aloy's normal shots in Rushing Ice and applies whole-second Cryo ramps", () => {
  const active = evaluateCharacterCombat(aloy, progression, "n1", {
    atk: 800,
    baseAtk: 500,
    rushingAge: 2,
    coilAge: 2,
  });
  expect(active.packets.map(({ element, base }) => [element, base])).toEqual([
    ["Cryo", 185.856],
    ["Cryo", 209.088],
  ]);
  expect(active.packets[0].totalBonus).toBeCloseTo(0.36225);
  const charged = evaluateCharacterCombat(aloy, progression, "aimed", {
    rushingAge: 2,
  });
  expect(charged.packets[0].element).toBe("Physical");
  expect(charged.packets[0].totalBonus).toBe(0);
  const expired = evaluateCharacterCombat(aloy, progression, "n1", {
    rushingAge: 10,
    coilAge: 10,
  });
  expect(expired.packets[0].element).toBe("Physical");
  expect(expired.packets[0].totalBonus).toBe(0);
});

it("allows C1 field ATK and healing to coexist at exactly 70% HP", () => {
  const result = evaluateCharacterCombat(
    bennett,
    { ...progression, constellation: 1 },
    "field",
    {
      fieldAge: 1,
      recipientHp: 70,
      hp: 10000,
      baseAtk: 500,
    },
  );
  expect(
    result.facts.find((fact) => fact.label === "Recipient ATK bonus")?.value,
  ).toBeCloseTo(380);
  expect(
    result.facts.find((fact) => fact.label === "Healing per tick")?.value,
  ).toBeCloseTo(1177.3388);
});

it("resolves Barbara's Charged Attack healing, active-only Hydro bonus and C4 energy cap", () => {
  const result = evaluateCharacterCombat(
    barbara,
    { ...progression, constellation: 4 },
    "charged",
    {
      loopAge: 15,
      particles: 1,
      targets: 6,
      hp: 10000,
    },
  );
  expect(result.packets[0].bonusMultiplier).toBe(1.15);
  expect(
    result.facts.find((fact) => fact.label === "Healing per party member")
      ?.value,
  ).toBeCloseTo(588.8908);
  expect(
    result.facts.find((fact) => fact.label === "Charged attack energy")?.value,
  ).toBe(5);
  expect(
    result.facts.find((fact) => fact.label === "Stamina cost")?.value,
  ).toBe(44);
});

it("expires Barbara's extended Loop, holds C6 revival for 900 seconds and rejects invalid counts", () => {
  const c6 = { ...progression, constellation: 6 };
  const selectFact = (
    action: string,
    inputs: Record<string, number>,
    label: string,
  ) =>
    evaluateCharacterCombat(barbara, c6, action, inputs).facts.find(
      (fact) => fact.label === label,
    )?.value;
  expect(
    selectFact(
      "tick",
      { loopAge: 20, particles: 8 },
      "Healing for active character",
    ),
  ).toBe(0);
  expect(
    selectFact(
      "revive",
      { offField: 1, reviveAge: 899.99 },
      "Ally revived with full HP",
    ),
  ).toBe("No");
  expect(
    selectFact(
      "revive",
      { offField: 1, reviveAge: 900 },
      "Ally revived with full HP",
    ),
  ).toBe("Yes");
  expect(
    selectFact("revive", { offField: 0 }, "Ally revived with full HP"),
  ).toBe("No");
  expect(() =>
    evaluateCharacterCombat(barbara, c6, "charged", { targets: 1.5 }),
  ).toThrow(RangeError);
});

it("uses Aloy's skill cast snapshot before a later Coil gain", () => {
  const attack = { atk: 800, baseAtk: 500, coilAge: 2, skillCastAge: 3 };
  const result = evaluateCharacterCombat(aloy, progression, "bomblet", attack);
  expect(result.packets[0].base).toBe(320);
  const updated = evaluateCharacterCombat(aloy, progression, "bomblet", {
    ...attack,
    skillCastAge: 1,
  });
  expect(updated.packets[0].base).toBe(352);
  expect(() =>
    evaluateCharacterCombat(
      aloy,
      { ...progression, constellation: 1 },
      "bomblet",
    ),
  ).toThrow(RangeError);
});

it("gates Bennett's field effects by active recipient and applies C6's Pyro bonus to a bow user", () => {
  const field = {
    actor: "yelan",
    active: "yelan",
    time: 0,
    hp: 0.7,
    kind: "burst",
    element: "Pyro",
  };
  const c0 = evaluateCharacterCombat(bennett, progression, "field", {
    fieldAge: 1,
    baseAtk: 500,
  });
  expect(resolveBuffs(c0.buffs, field).sources).toHaveLength(0);
  const c6 = evaluateCharacterCombat(
    bennett,
    { ...progression, constellation: 6 },
    "field",
    { fieldAge: 1, baseAtk: 500 },
  );
  const active = resolveBuffs(c6.buffs, field);
  expect(active.modifiers.extraBonus).toBe(0.15);
  expect(active.sources[0].atk).toBeCloseTo(450);
  expect(
    resolveBuffs(c6.buffs, { ...field, active: "barbara" }).active,
  ).toHaveLength(0);
});
