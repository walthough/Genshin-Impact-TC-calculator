import { describe, expect, it } from "vitest";
import catalog from "../data/generated/kits.json?raw";
import { resolveBuffs } from "./buffs";
import {
  characterCombatAdapter,
  evaluateCharacterCombat,
} from "./characterCombat";
import type { Kit } from "./talents";

const kits: Kit[] = JSON.parse(catalog);
const slugs = ["chongyun", "rosaria", "xiangling", "xingqiu"];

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

const ally = {
  actor: "kaeya",
  active: "kaeya",
  time: 0,
  hp: 1,
  kind: "normal",
  element: "Physical",
};

describe("Chongyun", () => {
  it("expires lingering Cryo infusion at its talent duration and keeps C1 blades separate", () => {
    const active = preview("chongyun", "n4", 1, {
      atk: 1000,
      inField: 0,
      infusionAge: 1.99,
      iceBlades: 2,
    });
    expect(
      active.packets.map(({ element, kind }) => [element, kind]),
    ).toEqual([
      ["Cryo", "normal"],
      ["Cryo", "proc"],
      ["Cryo", "proc"],
    ]);
    expect(active.packets[0].base).toBeCloseTo(1012.22);
    expect(active.packets.slice(1).map(({ base }) => base)).toEqual([500, 500]);
    expect(
      preview("chongyun", "n4", 0, { infusionAge: 2, iceBlades: 3 }).packets[0]
        .element,
    ).toBe("Physical");
  });

  it("gates A4 Rimechaser and scopes its prior-hit shred to Cryo for eight seconds", () => {
    expect(preview("chongyun", "rimechaser", 5, {}, 3).packets).toHaveLength(0);
    const result = preview("chongyun", "rimechaser", 5, {
      atk: 1000,
      rimeAge: 7.99,
    });
    expect(result.packets[0].base).toBeCloseTo(2150.5);
    expect(result.packets[0].effectiveResistance).toBe(0);
    expect(
      resolveBuffs(result.buffs, ally).modifiers.resReduction,
    ).toBeUndefined();
    expect(
      preview("chongyun", "skill", 5, { rimeAge: 8 }).packets[0]
        .effectiveResistance,
    ).toBe(0.1);
  });

  it("uses a strict relative HP comparison for C6 and independently gates C2 and C4", () => {
    const inputs = {
      atk: 1000,
      hpPercent: 70,
      targetHp: 69,
      fieldAge: 8,
      cryoAura: 1,
      energyAge: 2,
    };
    const result = preview("chongyun", "burst", 6, inputs);
    expect(result.packets).toHaveLength(4);
    expect(result.packets[0].base).toBeCloseTo(1780);
    expect(result.packets[0].totalBonus).toBe(0.15);
    expect(fact(result, "Burst cooldown")).toBeCloseTo(10.2);
    expect(fact(result, "C4 energy gained on this action")).toBe(1);
    const equal = preview("chongyun", "burst", 6, {
      ...inputs,
      targetHp: 70,
      inField: 0,
      energyAge: 1.99,
    });
    expect(equal.packets[0].totalBonus).toBe(0);
    expect(fact(equal, "Burst cooldown")).toBe(12);
    expect(fact(equal, "C4 energy gained on this action")).toBe(0);
  });
});

describe("Rosaria", () => {
  it("applies A1 to both Skill strikes and refunds C4 energy once", () => {
    const result = preview("rosaria", "skill", 4, {
      atk: 1000,
      critRate: 20,
      fromBehind: 1,
      skillCrit: 1,
    });
    expect(result.packets[0].base).toBeCloseTo(730);
    expect(result.packets[1].base).toBeCloseTo(1700);
    expect(result.packets.every(({ rate }) => rate === 0.32)).toBe(true);
    expect(fact(result, "Energy gained from a CRIT hit")).toBe(5);
    expect(
      preview("rosaria", "skill", 4, { fromBehind: 1 }, 0).packets[0].rate,
    ).toBe(0.05);
  });

  it("snapshots Rosaria’s crit at Burst cast and shares it only with others", () => {
    const result = preview("rosaria", "lance", 6, {
      atk: 1000,
      critRate: 68,
      burstAge: 8,
      behindAge: 9,
    });
    expect(result.packets[0].rate).toBeCloseTo(0.8);
    expect(result.packets[0].base).toBeCloseTo(1650);
    expect(resolveBuffs(result.buffs, ally).sources[0].critRate).toBeCloseTo(
      0.12,
    );
    expect(
      resolveBuffs(result.buffs, { ...ally, actor: "rosaria" }).sources,
    ).toHaveLength(0);
    expect(
      fact(
        preview("rosaria", "burst", 0, { critRate: 110 }),
        "Nearby allies’ current Burst CRIT Rate bonus",
      ),
    ).toBe(15);
    expect(
      preview("rosaria", "lance", 6, { burstAge: 12.01 }).packets,
    ).toHaveLength(0);
  });

  it("applies C1 only to Normal Attack damage and C6 only to Physical damage", () => {
    const inputs = { critAge: 3.99, physicalShredAge: 9.99 };
    const result = preview("rosaria", "n3", 6, inputs);
    expect(result.packets).toHaveLength(2);
    expect(result.packets[0].totalBonus).toBe(0.1);
    expect(result.packets[0].effectiveResistance).toBe(-0.1);
    expect(preview("rosaria", "charged", 6, inputs).packets[0].totalBonus).toBe(
      0,
    );
    expect(
      preview("rosaria", "skill", 6, inputs).packets[0].effectiveResistance,
    ).toBe(0.1);
  });
});

describe("Xiangling", () => {
  it("snapshots Guoba’s ATK at deployment but applies Pyro RES reduction at hit", () => {
    const result = preview("xiangling", "guoba", 5, {
      atk: 1000,
      baseAtk: 500,
      guobaAge: 4,
      pepperAge: 3,
      guobaHitAge: 1,
    });
    expect(result.packets[0].base).toBeCloseTo(1391);
    expect(result.packets[0].effectiveResistance).toBeCloseTo(-0.05);
    expect(fact(result, "Pyro particles from this flame")).toBe(1);
    expect(
      fact(
        preview("xiangling", "guoba", 5, { guobaDefeat: 1 }),
        "Pyro particles from this flame",
      ),
    ).toBe(0);
    expect(
      preview("xiangling", "guoba", 5, { guobaHitAge: 6 }).packets[0]
        .effectiveResistance,
    ).toBe(0.1);
  });

  it("gates the delayed untyped Implode damage and splits Normal 4 into four hits", () => {
    expect(
      preview("xiangling", "n4", 0, { atk: 1000 }).packets.map(
        ({ base }) => base,
      ),
    ).toEqual([141.04, 141.04, 141.04, 141.04]);
    expect(
      preview("xiangling", "implode", 1, { sureImplode: 1 }).packets,
    ).toHaveLength(0);
    const explosion = preview("xiangling", "implode", 2, {
      atk: 1000,
      sureImplode: 1,
    });
    expect(explosion.packets[0].base).toBe(750);
    expect(explosion.packets[0].kind).toBe("proc");
  });

  it("extends C4 Pyronado but reserves its own C6 bonus for the third swing", () => {
    const orbit = preview("xiangling", "orbit", 6, {
      atk: 1000,
      burstAge: 13.99,
    });
    expect(orbit.packets[0].base).toBeCloseTo(1400);
    expect(orbit.packets[0].totalBonus).toBe(0);
    expect(
      preview("xiangling", "orbit", 6, { burstAge: 14 }).packets,
    ).toHaveLength(0);
    expect(preview("xiangling", "swing2", 6).packets[0].totalBonus).toBe(0);
    expect(preview("xiangling", "swing3", 6).packets[0].totalBonus).toBe(0.15);
    expect(
      resolveBuffs(orbit.buffs, { ...ally, element: "Pyro" }).modifiers
        .extraBonus,
    ).toBe(0.15);
  });
});

describe("Xingqiu", () => {
  it("cycles C6 Sword Rain and refunds energy only when an enhanced wave connects", () => {
    const waves = [0, 1, 2, 3].map((waveNumber) =>
      preview("xingqiu", "wave", 6, { burstAge: 8, waveNumber }),
    );
    expect(waves.map(({ packets }) => packets.length)).toEqual([2, 3, 5, 2]);
    expect(fact(waves[2], "C6 energy gained")).toBe(3);
    expect(
      fact(
        preview("xingqiu", "wave", 6, {
          burstAge: 8,
          waveNumber: 2,
          swordsHit: 0,
        }),
        "C6 energy gained",
      ),
    ).toBe(0);
    expect(
      preview("xingqiu", "wave", 6, { burstAge: 18 }).packets,
    ).toHaveLength(0);
    expect(
      preview("xingqiu", "wave", 6, { burstAge: 8, previousWaveAge: 0.99 })
        .packets,
    ).toHaveLength(0);
  });

  it("multiplies C4 skill scaling and scopes C2 to Hydro on a previously hit opponent", () => {
    const inputs = { atk: 1000, bonus: 50, burstAge: 5, targetSwordAge: 3.99 };
    const result = preview("xingqiu", "skill", 5, inputs);
    expect(result.packets[0].base).toBeCloseTo(3150);
    expect(result.packets[1].base).toBeCloseTo(3585);
    expect(result.packets[0].totalBonus).toBeCloseTo(0.7);
    expect(result.packets[0].effectiveResistance).toBeCloseTo(-0.05);
    expect(
      preview("xingqiu", "skill", 5, { ...inputs, targetSwordAge: 4 })
        .packets[0].effectiveResistance,
    ).toBe(0.1);
  });

  it("caps Hydro conversion, protects Burst swords from breaking and heals at expiry", () => {
    const ward = preview("xingqiu", "protection", 1, {
      screenAge: 2,
      hydroAtCast: 150,
    });
    expect(fact(ward, "Active character damage reduction")).toBeCloseTo(44);
    expect(fact(ward, "Orbiting Rain Swords")).toBe(4);
    const inputs = { hp: 10000, healingBonus: 20, burstAge: 17 };
    expect(
      fact(
        preview("xingqiu", "shatter", 2, inputs),
        "Active character gross recovery",
      ),
    ).toBe(0);
    expect(
      fact(
        preview("xingqiu", "shatter", 2, {
          ...inputs,
          burstAge: 18,
          expires: 1,
        }),
        "Active character gross recovery",
      ),
    ).toBe(2880);
  });
});

it.each(slugs)("evaluates every catalog action for %s at C6", (slug) => {
  const adapter = characterCombatAdapter(slug)!;
  for (const action of Object.keys(adapter.actions)) preview(slug, action, 6);
});
