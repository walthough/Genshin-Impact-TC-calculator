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

const forms = kits.filter((k) => k.slug.startsWith("manekin"));
it("covers both bodies with seven attunements and a physical form each", () => {
  expect(forms).toHaveLength(16);
});
it.each(forms)(
  "uses the correct element and attacks for $slug",
  ({ slug, element }) => {
    const adapter = characterCombatAdapter(slug)!;
    for (const action of Object.keys(adapter.actions)) preview(slug, action, 0);
    const s = { atk: 1000, skillAge: 3.99 };
    const normal = preview(slug, "n3", 0, element ? s : { atk: 1000 });
    expect(normal.packets).toHaveLength(2);
    for (const hit of normal.packets) expect(hit.base).toBeCloseTo(336.965, 6);
    expect(normal.packets[0].element).toBe(element ?? "Physical");
    expect(() => preview(slug, "n1", 1)).toThrow();
    if (!element) {
      expect(Object.keys(adapter.actions)).toHaveLength(8);
      expect(() => preview(slug, "burst", 0)).toThrow();
      return;
    }
    for (const action of ["charged", "collision", "low", "high"]) {
      expect(preview(slug, action, 0, s).packets[0].element).toBe(element);
      expect(
        preview(slug, action, 0, { ...s, skillAge: 4 }).packets[0].element,
      ).toBe("Physical");
      expect(
        preview(slug, action, 0, { ...s, swapped: 1 }).packets[0].element,
      ).toBe("Physical");
    }
    expect(preview(slug, "skill", 0, s).packets[0]).toMatchObject({
      element,
      base: 1344,
    });
    expect(preview(slug, "burst", 0, s).packets[0]).toMatchObject({
      element,
      base: 3240,
    });
  },
);
it.each(forms.filter((k) => k.element))(
  "enforces area and passive gates for $slug",
  ({ slug, element }) => {
    const s = { atk: 1000, burstAge: 7.99, lastEntry: 0.5 };
    expect(preview(slug, "entry", 0, s).packets[0]).toMatchObject({
      element,
      base: 280,
    });
    for (const input of [{ burstAge: 8 }, { lastEntry: 0.499 }, { swapped: 1 }])
      expect(
        preview(slug, "entry", 0, { ...s, ...input }).packets,
      ).toHaveLength(0);
    expect(preview(slug, "leave", 0, s, 0).packets).toHaveLength(0);
    expect(preview(slug, "leave", 0, s, 1).packets[0]).toMatchObject({
      element,
      base: 2000,
    });
    expect(
      preview(slug, "leave", 0, { ...s, burstAge: 8 }).packets,
    ).toHaveLength(0);
    const gain = (energy: number, offSeconds: number, ascension = 4) =>
      fact(
        preview(slug, "recover", 0, { energy, offSeconds }, ascension),
        "Energy restored",
      );
    expect(gain(0, 20, 3)).toBe(0);
    expect(gain(0, 20)).toBe(18);
    expect(gain(17, 0.99)).toBe(0);
    expect(gain(17, 1)).toBe(2);
    expect(gain(18, 1)).toBe(0);
  },
);
