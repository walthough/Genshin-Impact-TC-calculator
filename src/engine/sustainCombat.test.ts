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

const kuki = "kukishinobu",
  qiqi = "qiqi",
  layla = "layla",
  thoma = "thoma";
const slugs = [kuki, qiqi, layla, thoma];
const s = { atk: 1000, baseAtk: 500, hp: 20000 };
it("limits Ring HP cost and gates both halves of Shinobu A4", () => {
  expect(
    fact(preview(kuki, "skill", 0, { ...s, hpPercent: 25 }), "HP cost"),
  ).toBe(1000);
  expect(
    fact(preview(kuki, "skill", 0, { ...s, hpPercent: 15 }), "HP cost"),
  ).toBe(0);
  const input = { ...s, em: 200, ringAge: 12, lastPulse: 1.5, hpPercent: 50 };
  const r = preview(kuki, "pulse", 2, input);
  expect(r.packets[0].base).toBeCloseTo(302.4);
  expect(fact(r, "Active character healing")).toBeCloseTo(1038.8908 * 1.15);
  expect(preview(kuki, "pulse", 2, input, 3).packets[0].base).toBeCloseTo(
    252.4,
  );
  expect(preview(kuki, "pulse", 1, input).packets).toHaveLength(0);
});
it("checks Shinobu Burst duration at half HP and C4 interval", () => {
  expect(preview(kuki, "burst", 0, { hpPercent: 50 }).packets).toHaveLength(12);
  expect(preview(kuki, "burst", 0, { hpPercent: 50.1 }).packets).toHaveLength(
    7,
  );
  expect(
    preview(kuki, "mark", 4, { ...s, ringAge: 14, lastMark: 5 }).packets[0]
      .base,
  ).toBe(1940);
  expect(
    preview(kuki, "mark", 4, { ...s, ringAge: 14, lastMark: 4.99 }).packets,
  ).toHaveLength(0);
});
it("keeps survival and EM timers independent", () => {
  const r = preview(kuki, "lethal", 6, { lastSave: 60, lastEm: 59 });
  expect(fact(r, "HP after lethal hit")).toBe(1);
  expect(fact(r, "Current EM")).toBe(0);
  expect(
    fact(
      preview(kuki, "loss", 6, { before: 25, hpPercent: 24, lastEm: 60 }),
      "Current EM",
    ),
  ).toBe(150);
  expect(fact(preview(kuki, "loss", 6, { hpPercent: 25 }), "Current EM")).toBe(
    0,
  );
});
it("uses separate caps for Thoma refresh and damage absorption", () => {
  const input = {
    ...s,
    refresh: 7,
    remaining: 5500,
    stacks: 4,
    lastStack: 0.3,
  };
  const r = preview(thoma, "skill", 0, input);
  expect(fact(r, "Barrier after action")).toBeCloseTo(5807.4199);
  expect(fact(r, "Effective Pyro absorption")).toBeCloseTo(5807.4199 * 3.125);
  expect(
    fact(
      preview(thoma, "skill", 0, { ...input, refresh: 8, lastStack: 0.29 }),
      "Barrier after action",
    ),
  ).toBeCloseTo(2133.33484);
});
it("checks Fiery Collapse interval and C2 extended window", () => {
  const input = { ...s, burstAge: 17, last: 1 };
  const r = preview(thoma, "collapse", 2, input);
  expect(r.packets[0].base).toBe(1020);
  expect(fact(r, "Barrier after action")).toBeCloseTo(228.8 + 110.03398);
  expect(preview(thoma, "collapse", 1, input).packets).toHaveLength(0);
  expect(
    preview(thoma, "collapse", 2, { ...input, last: 0.99 }).packets,
  ).toHaveLength(0);
});
it("gates C1 by recipient and C6 by time", () => {
  const input = { remaining: 100, refresh: 5, lastCd: 20 };
  expect(
    fact(preview(thoma, "attacked", 1, input), "Reduction to both cooldowns"),
  ).toBe(3);
  expect(
    fact(
      preview(thoma, "attacked", 1, { ...input, ally: 0 }),
      "Reduction to both cooldowns",
    ),
  ).toBe(0);
  expect(fact(preview(thoma, "burst", 4), "Energy restored")).toBe(15);
  expect(preview(thoma, "low", 6, input).packets[0].totalBonus).toBe(0.15);
  expect(preview(thoma, "low", 6, { refresh: 6 }).packets[0].totalBonus).toBe(
    0,
  );
});
it("separates Night Star sources and preserves Deep Sleep on launch", () => {
  const input = { shield: 2, stars: 2, deep: 2, previous: 0.3 };
  const r = preview(layla, "ally", 1, input);
  expect(fact(r, "Night Stars remaining")).toBe(4);
  expect(fact(r, "Shield Strength")).toBe(24);
  expect(
    fact(
      preview(layla, "slug", 6, { ...input, burstAge: 2 }),
      "Night Stars remaining",
    ),
  ).toBe(2);
  expect(
    fact(
      preview(layla, "timer", 6, { ...input, previous: 1.2 }),
      "Night Stars remaining",
    ),
  ).toBe(3);
  expect(
    fact(
      preview(layla, "timer", 5, { ...input, previous: 1.2 }),
      "Night Stars remaining",
    ),
  ).toBe(2);
  expect(
    fact(
      preview(layla, "ally", 6, { ...input, firing: 1 }),
      "Night Stars remaining",
    ),
  ).toBe(2);
  const wave = preview(layla, "fire", 6, {
    ...s,
    stars: 4,
    shield: 3,
    deep: 4,
  });
  expect(fact(wave, "Shield Strength")).toBe(24);
  expect(fact(wave, "Energy restored")).toBe(4);
  expect(wave.packets.map((p) => p.base)).toEqual(Array(4).fill(484));
  expect(wave.packets[0].totalBonus).toBe(0.4);
});
it("checks C1 shield and C4 consumption delay on separate strikes", () => {
  expect(fact(preview(layla, "skill", 1, s), "Absorption")).toBeCloseTo(
    3840.0084,
  );
  const input = { ...s, wave: 2, hit: 0.049 };
  expect(preview(layla, "charged", 4, input).packets[1].base).toBeCloseTo(
    1525.46,
  );
  expect(
    preview(layla, "charged", 4, { ...input, hit: 0.05 }).packets[1].base,
  ).toBeCloseTo(525.46);
  expect(
    preview(layla, "star", 4, { ...s, wave: 1 }).packets[0].base,
  ).toBeCloseTo(484);
});
it("uses Qiqi's captured ATK per hit and live ATK for Talisman", () => {
  const input = {
    ...s,
    herald: 1,
    castAtk: 1500,
    reaction: 7,
    success: 1,
    a4: 30,
    aura: 1,
  };
  const r = preview(qiqi, "n3", 4, input);
  expect(r.packets).toHaveLength(2);
  expect(r.packets[0].totalBonus).toBe(0.15);
  expect(fact(r, "Party healing per hit per recipient")).toBeCloseTo(
    225.80786 * 1.2,
  );
  expect(fact(r, "Enemy ATK reduction")).toBe(20);
  expect(
    fact(preview(qiqi, "mark", 0, { ...input, a4: 5 }), "Attacker healing"),
  ).toBeCloseTo(1477.3388 * 1.2);
  expect(
    fact(preview(qiqi, "mark", 0, { ...input, a4: 6 }), "Attacker healing"),
  ).toBe(0);
});
it("gates Revelation and coordinated Energy separately", () => {
  const input = {
    ...s,
    revelation: 1,
    field: 1,
    herald: 1,
    last: 2.2,
    energy: 6,
    burstAge: 4,
  };
  const r = preview(qiqi, "coord", 2, input);
  expect(r.packets[0].base).toBe(300);
  expect(fact(r, "Energy restored")).toBe(8);
  expect(
    preview(qiqi, "coord", 2, { ...input, revelation: 0 }).packets,
  ).toHaveLength(0);
  expect(
    fact(preview(qiqi, "mark", 4, input), "Additional lowest HP ally healing"),
  ).toBe(2250);
  expect(preview(qiqi, "burst", 2, input).packets[1].normal).toBeCloseTo(
    1250 * 2.973336 * 1.5 * 0.9,
  );
});
it("checks revival and Glimpse quotas independently", () => {
  const input = {
    ...s,
    revelation: 1,
    fallen: 3,
    lastRevive: 900,
    used: 3,
    burstAge: 11,
  };
  expect(fact(preview(qiqi, "burst", 6, input), "Revived")).toBe(3);
  expect(
    fact(preview(qiqi, "burst", 6, { ...input, lastRevive: 899 }), "Revived"),
  ).toBe(0);
  expect(
    fact(
      preview(qiqi, "glimpse", 6, input),
      "Added Stellar damage before mitigation",
    ),
  ).toBe(6000);
  expect(
    fact(
      preview(qiqi, "glimpse", 6, { ...input, used: 4 }),
      "Added Stellar damage before mitigation",
    ),
  ).toBe(0);
});
it.each(slugs)("evaluates every catalog action for %s at C6", (slug) => {
  const adapter = characterCombatAdapter(slug)!;
  for (const action of Object.keys(adapter.actions)) preview(slug, action, 6);
});
