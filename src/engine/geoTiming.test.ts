import { expect, it } from "vitest";
import { fact, preview } from "./combatPreviewFixture";

it("limits each unspent Kinu to its own lifetime, even after Burst ends", () => {
  const hit = (burstAge: number, summons: number, c = 2) =>
    preview("chiori", "kinu", c, { burstAge, summons }).packets;
  for (const i of [0, 1, 2]) {
    const start = 3 + i * 3;
    expect(hit(start - 0.01, i)).toHaveLength(0);
    expect(hit(start, i)).toHaveLength(1);
    expect(hit(start + 2.99, i)).toHaveLength(1);
    expect(hit(start + 3, i)).toHaveLength(0);
  }
  expect(hit(3, 0, 1)).toHaveLength(0);
  expect(hit(12, 3)).toHaveLength(0);
});

const flower = (autoHits: number, flowerDef = 2000) =>
  preview("albedo", "flower", 2, {
    skillAge: 2,
    hexerei: 1,
    first: 1,
    def: 1000,
    baseDef: 600,
    stacks: 3,
    stackAge: 0,
    off: 1,
    flowerDef,
    autoHits,
  });

it("keeps Skill snapshot DEF separate from current C1 DEF for C2", () => {
  const hits = flower(1).packets;
  expect(hits).toHaveLength(2);
  expect(hits[0].base).toBeCloseTo(7472);
  expect(hits[1].base).toBeCloseTo(3900);
  expect(flower(1, 0).packets[0].base).toBeCloseTo(4856.8);
  expect(() => flower(1, -1)).toThrow(RangeError);
});

it("consumes Reckoning and triggers A4 even if C2 misses this target", () => {
  const v = flower(0);
  expect(v.packets).toHaveLength(1);
  expect(fact(v, "C2 Fatal Blossoms generated")).toBe(3);
  expect(fact(v, "Remaining Fatal Reckoning")).toBe(0);
  expect(fact(v, "Team EM")).toBe(125);
  expect(() => flower(4)).toThrow(RangeError);
});

it("checks Ebullient and Imperishable healing on their own clocks", () => {
  for (const t of [1.49, 1.5, 1.51, 3, 4.5, 4.99, 6, 12, 13.5]) {
    const s = {
      first: 1,
      second: 2,
      age: 1,
      imperishable: t,
      burst: t,
      def: 1000,
    };
    expect(
      fact(preview("xilonen", "heal", 6, s), "Party healing per member"),
    ).toBe([1.5, 3, 4.5].includes(t) ? 1200 : 0);
    expect(
      Number(fact(preview("xilonen", "tick", 0, s), "Active healing")) > 0,
    ).toBe([1.5, 3, 4.5, 6, 12].includes(t));
  }
});

it("resolves Navia's delayed C2 shot using cooldown at impact", () => {
  const s = { stacks: 6, cannon: 2.39, defer: 1 };
  const gun = preview("navia", "skill", 6, s);
  expect(gun.packets).toHaveLength(2);
  expect(fact(gun, "Shrapnel after event")).toBe(3);
  expect(fact(gun, "Geo RES reduction after hit")).toBe(0);
  const shot = preview("navia", "support", 6, { ...s, stacks: 3, cannon: 2.4 });
  expect(shot.packets).toHaveLength(1);
  expect(fact(shot, "Shrapnel after event")).toBe(4);
  expect(fact(shot, "Geo RES reduction after hit")).toBe(20);
});
