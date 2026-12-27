import { expect, it } from "vitest";
import { preview, fact } from "./combatPreviewFixture";

// Local 7.2 coefficients at trained level 1, before and after the +3 boost.
it.each([
  {
    slug: "albedo",
    action: "flower",
    rank: 3,
    inputs: { skillAge: 2, flowerDef: 1000, def: 1600 },
    before: [1336],
    after: [1670],
  },
  {
    slug: "aratakiitto",
    action: "skill",
    rank: 3,
    inputs: { atk: 1000 },
    before: [3072],
    after: [3840],
  },
  {
    slug: "candace",
    action: "burst",
    rank: 3,
    inputs: { hp: 10000, skillAge: -1 },
    before: [661.04],
    after: [826.3],
  },
  {
    slug: "candace",
    action: "tap",
    rank: 5,
    inputs: { hp: 10000, skillAge: -1 },
    before: [1200],
    after: [1500],
  },
  {
    slug: "chiori",
    action: "burst",
    rank: 5,
    inputs: { atk: 1000, def: 2000 },
    before: [2563.2 + 6408],
    after: [3204 + 8010],
  },
  {
    slug: "diluc",
    action: "phoenix",
    rank: 5,
    inputs: { atk: 1000, dawnAge: 1 },
    before: [600],
    after: [750],
  },
  {
    slug: "dori",
    action: "skill",
    rank: 5,
    inputs: { atk: 1000 },
    before: [1472.8, 315.6, 315.6, 315.6],
    after: [1841, 394.5, 394.5, 394.5],
  },
  {
    slug: "fischl",
    action: "burst",
    rank: 5,
    inputs: { atk: 1000, burstContact: 1 },
    before: [2080, 2220],
    after: [2600, 2220],
  },
])(
  "$slug C$rank changes the $action talent scaling",
  ({ slug, action, rank, inputs, before, after }) => {
    function check(c: number, expected: number[]) {
      const { packets } = preview(slug, action, c, inputs);
      expect(packets).toHaveLength(expected.length);
      expected.forEach((value, i) =>
        expect(packets[i].base).toBeCloseTo(value, 6),
      );
    }
    check(rank - 1, before);
    check(rank, after);
  },
);

it("Itto C5 increases Burst ATK conversion from 57.6% to 72% of DEF", () => {
  const gain = (rank: number) =>
    fact(
      preview("aratakiitto", "burst", rank, { def: 2000, ended: -1 }),
      "Burst ATK gain",
    );
  expect(gain(4)).toBeCloseTo(1152);
  expect(gain(5)).toBeCloseTo(1440);
});
