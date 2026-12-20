import { expect, it } from "vitest";
import catalog from "../data/generated/kits.json?raw";
import { resolveBuffs } from "./buffs";
import {
  characterCombatAdapter,
  evaluateCharacterCombat,
} from "./characterCombat";
import type { Kit } from "./talents";

const kits: Kit[] = JSON.parse(catalog);
const slugs = ["diluc", "keqing", "xinyan", "yoimiya"];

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

it("applies Diluc's C4 rhythm from two through under four seconds, only on follow-up casts", () => {
  const inputs = { atk: 1000, targetHp: 50, skillAge: 2 };
  const valid = preview("diluc", "skill2", 4, inputs).packets[0];
  expect(valid.base).toBeCloseTo(1220);
  expect(valid.totalBonus).toBe(0.4);
  expect(
    preview("diluc", "skill2", 4, { ...inputs, skillAge: 4 }).packets[0]
      .totalBonus,
  ).toBe(0);
  expect(preview("diluc", "skill1", 4, inputs).packets[0].totalBonus).toBe(0);
});

it("gates Diluc's C6 by used normals and preserves A4 infusion and C2 scaling", () => {
  const inputs = {
    atk: 1000,
    baseAtk: 500,
    dawnAge: 11.99,
    skillAge: 1,
    normalsUsed: 1,
    lastHitAge: 5,
    hitStacks: 3,
  };
  const active = preview("diluc", "n1", 6, inputs).packets[0];
  expect(active.element).toBe("Pyro");
  expect(active.base).toBeCloseTo(1150 * 0.89698);
  expect(active.totalBonus).toBeCloseTo(0.65);
  expect(
    preview("diluc", "n2", 6, { ...inputs, normalsUsed: 2 }).packets[0]
      .totalBonus,
  ).toBeCloseTo(0.35);
  expect(
    preview("diluc", "n2", 6, { ...inputs, dawnAge: 12 }).packets[0].element,
  ).toBe("Physical");
  expect(
    fact(preview("diluc", "spin", 0), "Stamina consumption per second"),
  ).toBe(20);
});

it("uses independent Keqing C6 initiation windows and includes the current Burst trigger", () => {
  const inputs = {
    atk: 1000,
    baseAtk: 400,
    nAge: 1,
    cAge: 8,
    eAge: 0,
    relatedReactionAge: 9,
  };
  const result = preview("keqing", "burst", 6, inputs);
  expect(result.packets).toHaveLength(10);
  expect(result.packets[0].base).toBeCloseTo(1100 * 1.1);
  expect(result.packets[0].rate).toBeCloseTo(0.2);
  expect(result.packets.at(-1)?.totalBonus).toBeCloseTo(0.18);
  expect(fact(result, "Ascension 4 Energy Recharge bonus")).toBe(15);
});

it("keeps both Keqing C1 endpoint hits and both Thunderclap hits separate", () => {
  const blink = preview("keqing", "blink", 1, { atk: 1000, blinkHits: 2 });
  expect(blink.packets.map(({ base }) => base)).toEqual([1680, 500, 500]);
  const clap = preview("keqing", "clap", 2, {
    atk: 1000,
    electroAura: 1,
    particleAge: 5,
  });
  expect(clap.packets.slice(2).map(({ base }) => base)).toEqual([840, 840]);
  expect(fact(clap, "C2 particle chance per eligible hit while ready")).toBe(
    50,
  );
  expect(
    preview("keqing", "n1", 0, { infusedAge: 4.99 }).packets[0].element,
  ).toBe("Electro");
  expect(preview("keqing", "n1", 0, { infusedAge: 5 }).packets[0].element).toBe(
    "Physical",
  );
});

it("uses Xinyan shield ranks for the current cast and guarantees only the Physical Burst packet's CRIT", () => {
  expect(
    fact(preview("xinyan", "skill", 2, { skillTargets: 2 }, 0), "Shield level"),
  ).toBe(2);
  expect(
    fact(preview("xinyan", "skill", 2, { skillTargets: 2 }), "Shield level"),
  ).toBe(3);
  expect(
    fact(
      preview("xinyan", "skill", 2, { skillTargets: 1, shieldSource: 1 }),
      "Shield level",
    ),
  ).toBe(2);
  const burst = preview("xinyan", "burst", 2, { atk: 1000, def: 1000 });
  expect(burst.packets[0].rate).toBe(1);
  expect(burst.packets[0].base).toBe(3408);
  expect(fact(burst, "Shield level")).toBe(3);
  expect(preview("xinyan", "burstTick", 2).packets[0].rate).toBe(0.05);
});

it("applies Xinyan C6 DEF to ATK during channeling, including concurrent Pyro pulses", () => {
  const inputs = {
    atk: 1000,
    def: 800,
    shieldSource: 1,
    shieldAge: 4,
    priorSwingAge: 2,
  };
  const spin = preview("xinyan", "spin", 6, inputs);
  expect(spin.packets[0].base).toBeCloseTo(1400 * 0.625455);
  expect(spin.packets[0].effectiveResistance).toBeCloseTo(-0.05);
  expect(spin.packets[0].totalBonus).toBe(0.15);
  expect(fact(spin, "Stamina consumption per second")).toBe(28);
  expect(
    preview("xinyan", "shieldTick", 6, { ...inputs, channeling: 1 }).packets[0]
      .base,
  ).toBeCloseTo(588);
  expect(
    preview("xinyan", "shieldTick", 6, { ...inputs, shieldBroken: 1 }).packets,
  ).toHaveLength(0);
});

it("multiplies Yoimiya normal arrows and adds one separate C6 packet for a split normal", () => {
  const inputs = {
    atk: 1000,
    danceAge: 2,
    c6Arrow: 1,
    stacks: 5,
    stackAge: 1,
    pyCritAge: 2,
  };
  const pyro = preview("yoimiya", "n1", 6, inputs).packets;
  expect(pyro).toHaveLength(3);
  expect(pyro[0].base).toBeCloseTo(356.4 * 1.454);
  expect(pyro[2].base).toBeCloseTo(pyro[0].base * 0.6);
  expect(pyro[2].totalBonus).toBeCloseTo(0.35);
  expect(
    preview("yoimiya", "full", 6, { danceAge: 9.99, kindling: 3 }).packets,
  ).toHaveLength(1);
  expect(
    preview("yoimiya", "full", 6, { danceAge: 10, kindling: 3 }).packets,
  ).toHaveLength(4);
});

it("requires a teammate on Aurous Blaze and captures the A4 ally grant at cast", () => {
  const inputs = {
    atk: 1000,
    burstAge: 13.99,
    partyStacks: 8,
    danceAge: 10,
    cooldownExplosions: 4,
    explosionAge: 2,
  };
  const proc = preview("yoimiya", "blaze", 6, inputs);
  expect(proc.packets[0].base).toBeCloseTo(1525);
  expect(fact(proc, "Skill cooldown remaining")).toBeCloseTo(3.2);
  const ally = {
    actor: "kaeya",
    active: "kaeya",
    time: 0,
    hp: 1,
    kind: "normal",
    element: "Physical",
  };
  expect(resolveBuffs(proc.buffs, ally).sources[0].atkPct).toBeCloseTo(0.18);
  expect(
    preview("yoimiya", "blaze", 6, { ...inputs, burstAge: 14 }).packets,
  ).toHaveLength(0);
  expect(
    preview("yoimiya", "blaze", 6, { ...inputs, triggeredByAlly: 0 }).packets,
  ).toHaveLength(0);
});

it.each(slugs)("evaluates every catalog action for %s at C6", (slug) => {
  const adapter = characterCombatAdapter(slug)!;
  for (const action of Object.keys(adapter.actions)) preview(slug, action, 6);
});
