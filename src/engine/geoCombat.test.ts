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

const slugs = ["zhongli", "chiori", "aratakiitto"];
const build = { atk: 1000, def: 1000, hp: 20000 };
it("adds HP to all four spear kicks only from A4", () => {
  expect(preview("zhongli", "n5", 0, build).packets.map((p) => p.base)).toEqual(
    Array(4).fill(385.5),
  );
  expect(preview("zhongli", "n5", 0, build, 3).packets[0].base).toBeCloseTo(
    107.5,
  );
});
it("checks existing Stele count and shield before hold", () => {
  const hold = preview("zhongli", "hold", 1, {
    ...build,
    steles: 1,
    shieldAge: 19,
  });
  expect(hold.packets.map((p) => p.base)).toEqual([540, 1180]);
  expect(hold.packets[0].effectiveResistance).toBeCloseTo(-0.1);
  expect(
    fact(hold, "New Jade Shield absorption before Shield Strength"),
  ).toBeCloseTo(5688.6162);
  const capped = preview("zhongli", "hold", 0, {
    ...build,
    steles: 1,
    shieldAge: 20,
  });
  expect(capped.packets).toHaveLength(1);
  expect(capped.packets[0].effectiveResistance).toBeCloseTo(0.1);
  expect(() => preview("zhongli", "hold", 0, { steles: 2 })).toThrow();
});
it("applies C2 shield and C4 petrification separately", () => {
  const burst = preview("zhongli", "burst", 4, build);
  expect(fact(burst, "Petrification")).toBe(5.1);
  expect(fact(burst, "Shield duration")).toBe(20);
  expect(burst.packets[0].base).toBeCloseTo(10610.8);
  expect(
    fact(preview("zhongli", "burst", 1), "Shield duration"),
  ).toBeUndefined();
});
it("caps Fortify and uses recipient HP for healing", () => {
  const s = { shieldAge: 2, fortify: 5, incoming: 3000, recipient: 10000 };
  const hit = preview("zhongli", "damage", 6, s);
  expect(fact(hit, "Shield Strength after surviving hit")).toBe(25);
  expect(fact(hit, "C6 healing")).toBe(800);
  expect(
    fact(
      preview("zhongli", "damage", 6, { ...s, shieldAge: 20 }),
      "C6 healing",
    ),
  ).toBe(0);
});
it("keeps the second Tamoto independent and caps C1 at two", () => {
  const s = { ...build, extraAge: 1, skillAge: 17 };
  expect(preview("chiori", "doll", 0, s).packets[0].base).toBeCloseTo(1846.8);
  const dolls = preview("chiori", "doll", 1, { ...s, skillAge: 2, geoAlly: 1 });
  expect(dolls.packets).toHaveLength(2);
  expect(dolls.packets[0].totalBonus).toBe(0.2);
  expect(
    preview("chiori", "burst", 0, { ...build, constructAge: 20 }).packets[0]
      .totalBonus,
  ).toBe(0);
});
it("checks both independent follow-up limits", () => {
  const s = {
    ...build,
    follow: 1,
    followAge: 7,
    lastCoord: 2,
    lastKinu: 1,
    priorWindow: 15,
  };
  const hits = preview("chiori", "trigger", 4, s).packets;
  expect(hits[0].base).toBeCloseTo(4198.5);
  expect(hits[1].base).toBeCloseTo(3924.45);
  for (const changes of [
    { followAge: 8 },
    { coordinated: 2, kinuCount: 3 },
    { lastCoord: 1.99, priorWindow: 14.99 },
    { lastCoord: 1, lastKinu: 0.99 },
  ])
    expect(
      preview("chiori", "trigger", 4, { ...s, ...changes }).packets,
    ).toHaveLength(0);
});
it("gates C2 Kinu by summon time and count", () => {
  const s = { ...build, summons: 2, burstAge: 9 };
  expect(preview("chiori", "kinu", 2, s).packets[0].base).toBeCloseTo(3139.56);
  expect(
    preview("chiori", "kinu", 2, { ...s, burstAge: 8.99 }).packets,
  ).toHaveLength(0);
});
it("adds C6 DEF per strike and ends Tailoring at five seconds", () => {
  const s = { ...build, follow: 2, followAge: 4 };
  const hit = preview("chiori", "n3", 6, s);
  expect(fact(hit, "Skill cooldown after selected follow-up")).toBe(4);
  expect(hit.packets.map((p) => p.base)).toEqual([2654.165, 2654.165]);
  expect(hit.packets[0].element).toBe("Geo");
  expect(
    preview("chiori", "charged", 6, { ...s, followAge: 5 }).packets[0].element,
  ).toBe("Physical");
});
const itto = "aratakiitto",
  stack = "Superstrength after action";
it("captures conversion but uses live DEF for Kesagiri", () => {
  const s = { ...build, castDef: 2000, burstAge: 10, stacks: 1 };
  expect(preview(itto, "charged", 0, s).packets[0].base).toBeCloseTo(
    2152 * 1.9092 + 350,
  );
  expect(
    preview(itto, "charged", 0, { ...s, burstAge: 11 }).packets[0].base,
  ).toBeCloseTo(2259.2);
});
it("resolves C6 before picking the slash and expires stacks", () => {
  const s = { ...build, stacks: 1, save: 1, chain: 5 };
  const r = preview(itto, "charged", 6, s);
  expect(fact(r, stack)).toBe(1);
  expect(fact(r, "A1 slash speed bonus")).toBe(30);
  expect(r.packets[0].base).toBeCloseTo(1261.6);
  expect(r.packets[0].critical).toBeCloseTo(1261.6 * 0.45 * 2.2);
  expect(
    preview(itto, "charged", 6, { ...s, stackAge: 60 }).packets[0].base,
  ).toBeCloseTo(904.72);
});
it("limits C1 and C2 and checks Ushi interval", () => {
  const r = preview(itto, "burst", 2, { geo: 4, stacks: 4 });
  expect(fact(r, stack)).toBe(5);
  expect(fact(r, "Energy refunded")).toBe(18);
  expect(fact(r, "Burst cooldown")).toBe(13.5);
  for (const lastHit of [1.99, 2])
    expect(
      fact(preview(itto, "damage", 0, { ushiAge: 3, lastHit }), stack),
    ).toBe(lastHit === 2 ? 1 : 0);
});
it("applies C4 to both current stats until expiry", () => {
  const s = { ...build, baseAtk: 500, baseDef: 500, stacks: 2, ended: 9 };
  expect(preview(itto, "charged", 4, s).packets[0].base).toBeCloseTo(
    1100 * 0.9116 + 385,
  );
  expect(
    preview(itto, "charged", 4, { ...s, ended: 10 }).packets[0].base,
  ).toBeCloseTo(1261.6);
});
it.each(slugs)("evaluates every catalog action for %s at C6", (slug) => {
  const adapter = characterCombatAdapter(slug)!;
  for (const action of Object.keys(adapter.actions)) preview(slug, action, 6);
});

it("uses fresh C2 protection on the meteor but not fresh Hold shred on either hit", () => {
  const res = (action: string, c: number, inputs = {}) =>
    preview("zhongli", action, c, inputs).packets.map(
      (p) => p.effectiveResistance,
    );
  expect(res("hold", 2)).toEqual([0.1, 0.1]);
  expect(res("burst", 1)).toEqual([0.1]);
  expect(res("burst", 2)).toEqual([-0.1]);
  expect(res("burst", 2, { near: 0 })).toEqual([0.1]);
  expect(res("burst", 2, { shieldAge: 1, linger: 1 })).toEqual([-0.1]);
});
it("keeps observed lingering reduction separate from protection", () => {
  const s = { shieldAge: 20, linger: 1, incoming: 1000, fortify: 4 };
  expect(preview("zhongli", "n1", 6, s).packets[0].effectiveResistance).toBe(
    -0.1,
  );
  const hit = preview("zhongli", "damage", 6, s);
  expect(fact(hit, "C6 healing")).toBe(0);
  expect(fact(hit, "Shield Strength before hit")).toBe(0);
  expect(() => preview("zhongli", "hold", 0, { linger: 2 })).toThrow();
});
it("shares one 1.5s particle roll across both Hold hits and Stele pulses", () => {
  const chance = (action: string, particle: number, steles = 0) =>
    fact(
      preview("zhongli", action, 1, { particle, steles }),
      "Chance of one Geo particle",
    );
  expect(chance("hold", -1)).toBe(50);
  expect(chance("press", 1.499)).toBe(0);
  expect(chance("pulse", 1.5, 2)).toBe(50);
  expect(chance("pulse", 2)).toBeUndefined();
});
