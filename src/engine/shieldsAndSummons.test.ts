import { expect, it } from "vitest";
import catalog from "../data/generated/kits.json?raw";
import { resolveBuffs } from "./buffs";
import {
  characterCombatAdapter,
  evaluateCharacterCombat,
} from "./characterCombat";
import type { Kit } from "./talents";

const kits: Kit[] = JSON.parse(catalog);
const slugs = ["beidou", "diona", "fischl", "ningguang"];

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

it("uses the full Tidecaller talent ratio for a perfect A1 counter", () => {
  const counter = preview("beidou", "counter", 3, {
    atk: 1000,
    hp: 10000,
    perfect: 1,
  });
  expect(counter.packets[0].base).toBeCloseTo(5520);
  expect(
    fact(counter, "Tidecaller shield capacity against Electro"),
  ).toBeCloseTo(9092.5);
  expect(
    preview("beidou", "counter", 3, { atk: 1000, perfect: 1 }, 0).packets[0]
      .base,
  ).toBe(1520);
});

it("scopes Beidou's full-counter bonus and expires untyped C4 retaliation", () => {
  const inputs = { fullCounterAge: 9.99, attackedAge: 9.99, atk: 1000 };
  const normal = preview("beidou", "n1", 4, inputs).packets;
  expect(normal).toHaveLength(2);
  expect(normal[0].totalBonus).toBe(0.15);
  expect(normal[1].base).toBe(200);
  expect(normal[1].totalBonus).toBe(0);
  expect(preview("beidou", "spin", 4, inputs).packets).toHaveLength(1);
  const expired = preview("beidou", "n1", 4, {
    attackedAge: 10,
    fullCounterAge: 10,
  }).packets;
  expect(expired).toHaveLength(1);
  expect(expired[0].totalBonus).toBe(0);
});

it("resolves Stormbreaker bounces, active-room RES shred, and separate C1 shield absorption", () => {
  const storm = preview("beidou", "wave", 6, {
    atk: 1000,
    burstAge: 3,
    targets: 2,
    previousWaveAge: 1,
  });
  expect(storm.packets.map(({ base }) => base)).toEqual([1200, 1200, 1200]);
  expect(storm.packets[0].effectiveResistance).toBeCloseTo(-0.05);
  expect(
    preview("beidou", "wave", 6, { burstAge: 3, targets: 1 }).packets,
  ).toHaveLength(1);
  expect(
    preview("beidou", "wave", 6, {
      burstAge: 3,
      targets: 2,
      previousWaveAge: 0.99,
    }).packets,
  ).toHaveLength(0);
  const shield = preview("beidou", "shield", 6, { burstAge: 3, hp: 10000 });
  expect(fact(shield, "Stormbreaker shield capacity against Electro")).toBe(
    4000,
  );
  expect(fact(shield, "Active character damage reduction")).toBe(24);
});

it("keeps hold paws and tap paws separate and applies hold and C2 shield scaling", () => {
  const shield = preview("diona", "hold", 5, {
    hp: 10000,
    atk: 1000,
    pawsHit: 4,
    bonus: 50,
  });
  expect(shield.packets.map(({ base }) => base)).toEqual([524, 524, 524, 524]);
  expect(shield.packets[0].totalBonus).toBe(0.65);
  expect(fact(shield, "Shield duration")).toBeCloseTo(8.4);
  expect(
    fact(shield, "Shield capacity against other damage at cast"),
  ).toBeCloseTo(3658.725);
  expect(
    fact(shield, "Nearby co-op character shield capacity against other damage"),
  ).toBeCloseTo(1829.3625);
  expect(preview("diona", "press", 0).packets).toHaveLength(2);
  expect(
    fact(preview("diona", "hold", 5, { pawsHit: 0 }), "Shield duration"),
  ).toBe(0);
});

it("switches Diona C6 from incoming healing to EM immediately above 50%", () => {
  const input = { fieldAge: 3, hp: 10000, hpPercent: 50, healingBonus: 20 };
  const low = preview("diona", "tick", 6, input);
  expect(fact(low, "Recipient healing per tick")).toBeCloseTo(2020.5);
  expect(fact(low, "Signature Mix Elemental Mastery bonus")).toBe(0);
  const high = preview("diona", "tick", 6, { ...input, hpPercent: 50.01 });
  expect(fact(high, "Recipient healing per tick")).toBeCloseTo(1616.4);
  expect(fact(high, "Signature Mix Elemental Mastery bonus")).toBe(200);
  expect(
    fact(
      preview("diona", "full", 4, { fieldAge: 12 }),
      "Aimed shot charge time reduction",
    ),
  ).toBe(0);
  expect(fact(preview("diona", "end", 1), "Energy restored to Diona")).toBe(15);
});

it("grants Ningguang free A1 charged attacks with jades and fires each C6 jade separately", () => {
  const inputs = { atk: 1000, jades: 7 };
  const charged = preview("ningguang", "charged", 6, inputs);
  expect(charged.packets).toHaveLength(8);
  expect(charged.packets[0].base).toBeCloseTo(1740.8);
  expect(charged.packets.slice(1).map(({ base }) => base)).toEqual(
    Array(7).fill(496),
  );
  expect(fact(charged, "Stamina cost")).toBe(0);
  expect(
    fact(preview("ningguang", "charged", 5, inputs, 0), "Stamina cost"),
  ).toBe(50);
  expect(preview("ningguang", "n1", 0).packets).toHaveLength(2);
});

it("uses the Screen's A4 snapshot for its gems and tracks C2 and particle cooldown separately", () => {
  const burst = preview("ningguang", "burst", 6, {
    atk: 1000,
    screenAge: 4,
    crossedAge: 2,
    casterGems: 1,
    screenGems: 1,
    screenResetAge: 6,
  });
  expect(burst.packets.map(({ base }) => base)).toEqual([1087, 1087]);
  expect(burst.packets.map(({ totalBonus }) => totalBonus)).toEqual([0.12, 0]);
  expect(fact(burst, "C2 Skill cooldown reset")).toBe("Yes");
  expect(
    fact(
      preview("ningguang", "shatter", 6, { screenResetAge: 5.99 }),
      "C2 Skill cooldown reset",
    ),
  ).toBe("No");
  expect(
    fact(
      preview("ningguang", "screen", 6, { screenParticlesAge: 5.99 }),
      "Jade Screen can generate particles on hit",
    ),
  ).toBe("No");
});

it("applies Fischl C2 only to Nightrider summon and C1 only without Oz", () => {
  const stats = { atk: 1000 };
  expect(preview("fischl", "summon", 3, stats).packets[0].base).toBeCloseTo(
    3443,
  );
  expect(
    preview("fischl", "summon", 3, { ...stats, ozAge: 2 }).packets,
  ).toHaveLength(0);
  expect(
    preview("fischl", "oz", 3, { ...stats, ozAge: 2 }).packets[0].base,
  ).toBeCloseTo(1110);
  expect(preview("fischl", "n1", 3, stats).packets[1].base).toBe(220);
  expect(
    preview("fischl", "n1", 3, { ...stats, ozAge: 2 }).packets,
  ).toHaveLength(1);
  const burst = preview("fischl", "burst", 4, stats);
  expect(burst.packets.map(({ base }) => base)).toEqual([2080, 2220]);
});

it("snapshots Fischl's Rite on Oz reposition and gates A4 ownership and C6 expiry", () => {
  const inputs = {
    atk: 1000,
    baseAtk: 400,
    ozAge: 11,
    ozSnapshotAge: 2,
    hexerei: 1,
    overloadAge: 3,
    chargedAge: 1,
    eligibleReaction: 1,
    reactionAge: 0.5,
  };
  const shot = preview("fischl", "retribution", 6, inputs);
  expect(shot.packets[0].base).toBeCloseTo(872);
  expect(
    preview("fischl", "retribution", 6, { ...inputs, ozSnapshotAge: 4 })
      .packets[0].base,
  ).toBe(800);
  expect(
    preview("fischl", "retribution", 6, { ...inputs, eligibleReaction: 0 })
      .packets,
  ).toHaveLength(0);
  expect(
    preview("fischl", "retribution", 6, { ...inputs, reactionAge: 0.49 })
      .packets,
  ).toHaveLength(0);
  expect(preview("fischl", "coordinated", 6, inputs).packets[0].base).toBe(327);
  expect(
    preview("fischl", "coordinated", 6, { ...inputs, ozAge: 12 }).packets,
  ).toHaveLength(0);
  const ally = {
    actor: "kaeya",
    active: "kaeya",
    time: 0,
    hp: 1,
    kind: "normal",
    element: "Physical",
  };
  expect(
    resolveBuffs(shot.buffs, ally).sources.map(
      ({ atkPct, em }) => atkPct ?? em,
    ),
  ).toEqual([0.225, 90]);
  expect(
    resolveBuffs(shot.buffs, { ...ally, active: "diona" }).sources,
  ).toHaveLength(0);
});

it("doubles only live Fischl Rite grants after a coordinated hit", () => {
  const s = {
    hexerei: 1,
    ozAge: 5,
    overloadAge: 6,
    chargedAge: 6,
    atk: 1000,
    baseAtk: 400,
  };
  const first = preview("fischl", "coordinated", 6, s);
  expect(first.packets[0].base).toBe(327);
  expect(fact(first, "Secret Rite reaction ATK bonus")).toBe(45);
  expect(fact(first, "Secret Rite reaction Elemental Mastery bonus")).toBe(180);
  const after = { ...s, coordinatedAge: 3 };
  expect(preview("fischl", "coordinated", 6, after).packets[0].base).toBe(327);
  expect(
    preview("fischl", "coordinated", 6, {
      ...after,
      ozSnapshotAge: 2,
    }).packets[0].base,
  ).toBe(354);
  const actor = {
    actor: "kaeya",
    active: "kaeya",
    kind: "skill",
    time: 0,
    hp: 1,
    element: "Cryo",
  };
  const grants = (coordinatedAge: number, patch = {}, c = 6) =>
    resolveBuffs(
      preview("fischl", "n1", c, {
        ...s,
        coordinatedAge,
        ...patch,
      }).buffs,
      actor,
    ).sources.map(({ atkPct, em }) => atkPct ?? em);
  expect(grants(9.999)).toEqual([0.45, 180]);
  expect(grants(10)).toEqual([0.225, 90]);
  expect(grants(1, {}, 5)).toEqual([0.225, 90]);
  expect(grants(1, { overloadAge: 10 })).toEqual([180]);
  expect(grants(1, { hexerei: 0 })).toEqual([]);
});

it.each(slugs)("evaluates every catalog action for %s at C6", (slug) => {
  const adapter = characterCombatAdapter(slug)!;
  for (const action of Object.keys(adapter.actions)) preview(slug, action, 6);
});
