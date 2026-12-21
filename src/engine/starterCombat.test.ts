import { describe, expect, it } from "vitest";
import catalog from "../data/generated/kits.json?raw";
import { resolveBuffs } from "./buffs";
import {
  characterCombatAdapter,
  evaluateCharacterCombat,
} from "./characterCombat";
import type { Kit } from "./talents";

const kits: Kit[] = JSON.parse(catalog);
const slugs = ["amber", "kaeya", "lisa", "noelle"];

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

describe("Amber", () => {
  it("calculates separate headshot and body-shot CRIT rates", () => {
    const shot = preview("amber", "full", 1, {
      atk: 1000,
      weakPoint: 1,
      secondArrow: 1,
    });
    expect(
      shot.packets.map(({ base, rate, element }) => [base, rate, element]),
    ).toEqual([
      [1240, 1, "Pyro"],
      [248, 0.05, "Pyro"],
    ]);
    expect(
      preview("amber", "aimed", 0, { secondArrow: 1 }).packets,
    ).toHaveLength(1);
  });

  it("checks the shooter for detonation and the Bunny owner for C2 damage", () => {
    const inputs = { atk: 1250, coopShooter: 1, bonus: 50 };
    for (const owner of [0, 1, 2]) {
      const hit = preview("amber", "manual", owner, inputs).packets[0];
      expect(hit.base).toBeCloseTo(1540);
      expect(hit.totalBonus).toBe(owner === 2 ? 2.5 : 0.5);
    }
    expect(preview("amber", "bunny", 2, inputs).packets[0].totalBonus).toBe(0.5);
  });

  it("adds C2 to other DMG Bonus and snapshots prior ATK buffs at deployment", () => {
    const inputs = {
      atk: 1000,
      baseAtk: 500,
      bonus: 50,
      bunnyAge: 5,
      weakPointAge: 4,
      wildfireAge: 6,
    };
    const blast = preview("amber", "manual", 6, inputs);
    // At deployment only Wildfire was active. Lv. 4 Bunny scales at 154% ATK.
    expect(blast.packets[0].base).toBeCloseTo(1075 * 1.54);
    expect(blast.packets[0].bonusMultiplier).toBe(3.5);
    expect(blast.packets[0].normal).toBeCloseTo(1075 * 1.54 * 3.5 * 0.5 * 0.9);
    expect(fact(blast, "Skill charges")).toBe(2);
    expect(fact(blast, "Recharge per charge")).toBe(12);
    expect(() => preview("amber", "manual", 1)).toThrow(RangeError);
  });

  it("expires Precise Shot at ten seconds and gates burst CRIT by ascension", () => {
    expect(
      preview("amber", "n1", 0, { atk: 1000, baseAtk: 500, weakPointAge: 10 })
        .packets[0].base,
    ).toBeCloseTo(361.2);
    expect(
      preview("amber", "n1", 0, { atk: 1000, baseAtk: 500, weakPointAge: 9.99 })
        .packets[0].base,
    ).toBeCloseTo(388.29);
    const waves = preview("amber", "burst", 3, {
      atk: 1000,
      waves: 18,
    }).packets;
    expect(waves).toHaveLength(18);
    expect(waves.reduce((sum, hit) => sum + hit.base, 0)).toBeCloseTo(6318);
    expect(waves[0].rate).toBeCloseTo(0.15);
    expect(preview("amber", "burst", 3, {}, 0).packets[0].rate).toBe(0.05);
  });
});

describe("Kaeya", () => {
  it("scopes C1 to normal and charged hits against a Cryo target", () => {
    const inputs = { atk: 1000, cryoAura: 1 };
    const charged = preview("kaeya", "charged", 1, inputs);
    expect(charged.packets.map(({ base, rate }) => [base, rate])).toEqual([
      [550.4, 0.2],
      [731, 0.2],
    ]);
    expect(preview("kaeya", "high", 1, inputs).packets[0].rate).toBe(0.05);
    expect(preview("kaeya", "charged", 1).packets[0].rate).toBe(0.05);
  });

  it("heals per opponent hit and caps extra particles only after A4", () => {
    const inputs = {
      atk: 1000,
      healingBonus: 20,
      skillTargets: 3,
      frozenTargets: 3,
    };
    const skill = preview("kaeya", "frostgnaw", 3, inputs);
    expect(skill.packets[0].base).toBeCloseTo(2390);
    expect(fact(skill, "Kaeya total healing")).toBeCloseTo(540);
    expect(fact(skill, "Additional Cryo particles")).toBe(2);
    expect(
      fact(
        preview("kaeya", "frostgnaw", 3, inputs, 3),
        "Additional Cryo particles",
      ),
    ).toBe(0);
    expect(() =>
      preview("kaeya", "frostgnaw", 3, { frozenTargets: 2 }),
    ).toThrow(RangeError);
  });

  it("caps C2 duration, restores C6 energy and enforces the C4 shield threshold and cooldown", () => {
    const slash = preview("kaeya", "icicle", 6, {
      atk: 1000,
      burstAge: 14.99,
      burstDefeats: 4,
    });
    expect(slash.packets[0].base).toBeCloseTo(970);
    expect(fact(slash, "Icicles created")).toBe(4);
    expect(fact(slash, "Energy restored at cast")).toBe(15);
    expect(
      preview("kaeya", "icicle", 6, { burstAge: 15, burstDefeats: 4 }).packets,
    ).toHaveLength(0);
    const capacity = (hpPercent: number, shieldCooldownAge: number) =>
      fact(
        preview("kaeya", "shield", 4, {
          hp: 10000,
          hpPercent,
          shieldCooldownAge,
        }),
        "Shield capacity against Cryo at activation",
      );
    expect(capacity(20, 60)).toBe(0);
    expect(capacity(19, 59.99)).toBe(0);
    expect(capacity(19, 60)).toBe(7500);
  });
});

describe("Lisa", () => {
  it("uses independently expiring stacks, clears them on hold and caps C1 energy", () => {
    const inputs = {
      atk: 1000,
      holdTargets: 8,
      stack1Age: 15,
      stack2Age: 14.99,
      stack3Age: 0,
    };
    const hold = preview("lisa", "hold", 5, inputs);
    expect(hold.packets[0].base).toBe(5300);
    expect(fact(hold, "Conductive stacks consumed on target")).toBe(2);
    expect(fact(hold, "Direct energy for Lisa from C1")).toBe(10);
    expect(
      fact(
        preview("lisa", "hold", 5, { ...inputs, collected: 0 }),
        "Direct energy for Lisa from C1",
      ),
    ).toBe(0);
    expect(
      fact(preview("lisa", "charged", 0, {}, 0), "Conductive stacks after hit"),
    ).toBe(0);
    expect(
      fact(preview("lisa", "charged", 0, {}, 1), "Conductive stacks after hit"),
    ).toBe(1);
  });

  it("separates summon and C4 discharges and shares active enemy DEF shred", () => {
    const summon = preview("lisa", "summon", 4, { atk: 1000 });
    expect(summon.packets[0].base).toBe(100);
    expect(summon.packets[0].effectiveDefReduction).toBe(0);
    const inputs = { atk: 1000, roseAge: 2, bolts: 3, previousBoltAge: 9.99 };
    const discharges = preview("lisa", "discharge", 4, inputs);
    expect(discharges.packets.map(({ base }) => base)).toEqual([457, 457, 457]);
    expect(discharges.packets[0].defense).toBeCloseTo(1 / 1.85);
    const ally = {
      actor: "kaeya",
      active: "kaeya",
      time: 0,
      hp: 1,
      kind: "normal",
      element: "Physical",
    };
    expect(resolveBuffs(discharges.buffs, ally).modifiers.defReduction).toBe(
      0.15,
    );
    expect(
      preview("lisa", "discharge", 3, { ...inputs, previousBoltAge: 10 })
        .packets[0].defense,
    ).toBe(0.5);
    expect(
      preview("lisa", "discharge", 4, { ...inputs, roseAge: 15 }).packets,
    ).toHaveLength(0);
  });

  it("reapplies three stacks on eligible C6 switches and grants DEF only while channeling", () => {
    const stacks = (switchAge: number) =>
      fact(
        preview("lisa", "swap", 6, { switchAge }),
        "Conductive stacks after switch",
      );
    expect(stacks(4.99)).toBe(0);
    expect(stacks(5)).toBe(3);
    expect(
      fact(
        preview("lisa", "channel", 2, { def: 800, baseDef: 400 }),
        "Lisa DEF while channeling",
      ),
    ).toBe(900);
    expect(() => preview("lisa", "discharge", 4, { bolts: 2.5 })).toThrow(
      RangeError,
    );
  });
});

describe("Noelle", () => {
  it("captures C6 DEF at cast and infuses the selected normal until expiry", () => {
    const inputs = {
      atk: 1000,
      def: 1200,
      castDef: 800,
      burstAge: 24.9,
      burstDefeats: 30,
    };
    const active = preview("noelle", "n1", 6, inputs).packets[0];
    expect(active.element).toBe("Geo");
    expect(active.kind).toBe("normal");
    // Sweeping Time Lv. 4 and C6 each contribute 50% of captured DEF.
    expect(active.base).toBeCloseTo(1800 * 0.7912);
    const expired = preview("noelle", "n1", 6, { ...inputs, burstAge: 25 })
      .packets[0];
    expect(expired.element).toBe("Physical");
    expect(expired.base).toBeCloseTo(791.2);
  });

  it("uses DEF for Breastplate, current ATK for C4 and guarantees C1 healing during Burst", () => {
    const inputs = {
      atk: 1000,
      def: 1000,
      castDef: 800,
      burstAge: 4,
      shieldAge: 9,
      cooldownHits: 7,
    };
    const shield = preview("noelle", "shield", 4, inputs);
    expect(shield.packets[0].base).toBe(1500);
    expect(fact(shield, "Shield capacity against all damage at cast")).toBe(
      4530,
    );
    expect(fact(shield, "Healing per proc per party member")).toBeCloseTo(
      402.10602,
    );
    expect(fact(shield, "Healing chance per eligible hit")).toBe(100);
    const shatter = preview("noelle", "shatter", 4, inputs);
    expect(shatter.packets[0].base).toBe(5280);
    expect(fact(shatter, "Breastplate cooldown remaining")).toBe(14);
    expect(
      preview("noelle", "shatter", 4, { ...inputs, shieldAge: 12.01 }).packets,
    ).toHaveLength(0);
  });

  it("adds C2 DMG Bonus to charged attacks and gates the Devotion shield", () => {
    expect(
      preview("noelle", "spin", 2, { bonus: 50 }).packets[0].bonusMultiplier,
    ).toBeCloseTo(1.65);
    expect(
      fact(preview("noelle", "spin", 2), "Stamina consumption per second"),
    ).toBe(32);
    const inputs = { allyHp: 29, onField: 0, def: 1000, devotionAge: 60 };
    expect(
      fact(
        preview("noelle", "devotion", 0, inputs, 1),
        "Devotion shield capacity at activation",
      ),
    ).toBe(6000);
    expect(
      fact(
        preview("noelle", "devotion", 0, { ...inputs, allyHp: 30 }, 1),
        "Devotion shield capacity at activation",
      ),
    ).toBe(0);
    expect(
      fact(
        preview("noelle", "devotion", 0, inputs, 0),
        "Devotion shield capacity at activation",
      ),
    ).toBe(0);
  });
});

it.each(slugs)("evaluates every catalog action for %s at C6", (slug) => {
  const adapter = characterCombatAdapter(slug)!;
  for (const action of Object.keys(adapter.actions)) preview(slug, action, 6);
});
