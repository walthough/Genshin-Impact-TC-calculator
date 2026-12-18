import { setFor } from "./sets";
// KQMS v3, five-star average scalars. See docs/mechanics/artifacts.md.
const average = {
  critRate: 0.0331,
  critDamage: 0.0662,
  hpPct: 0.0496,
  em: 19.82,
  er: 0.0551,
  atkPct: 0.0496,
  atk: 16.54,
  hp: 253.94,
  defPct: 0.062,
  def: 19.68,
};
export type Substat = keyof typeof average;
export const substats = Object.keys(average) as Substat[];
const flexible = ["hpPct", "atkPct", "defPct", "em"] as const;
const elements = [
  "Pyro",
  "Hydro",
  "Electro",
  "Cryo",
  "Dendro",
  "Anemo",
  "Geo",
] as const;
export const allowed = {
  flower: ["hp"],
  plume: ["atk"],
  sands: [...flexible, "er"],
  goblet: [...elements, "Physical", ...flexible],
  circlet: ["critRate", "critDamage", "healing", ...flexible],
} as const;
export type Slot = keyof typeof allowed;
export type Main = (typeof allowed)[Slot][number];
export const slots = Object.keys(allowed) as Slot[];
export type Piece = {
  main: Main;
  rarity: 3 | 4 | 5;
  set?: string;
  subs?: Partial<Record<Substat, number>>;
};
export interface ArtifactBuild {
  conditions?: Record<string, import("./setEffects").Conditions>;
  mode: "kqms" | "custom" | "pieces";
  pieces: Record<Slot, Piece>;
  rolls: Partial<Record<Substat, number>>;
}
export const starter: ArtifactBuild = {
  mode: "kqms",
  pieces: {
    flower: { main: "hp", rarity: 5 },
    plume: { main: "atk", rarity: 5 },
    sands: { main: "hpPct", rarity: 5 },
    goblet: { main: "Pyro", rarity: 5 },
    circlet: { main: "critRate", rarity: 5 },
  },
  rolls: { critRate: 8, critDamage: 7, hpPct: 2, em: 3 },
};
// Max-level values ordered by rarity (+12, +16, +20).
const mains = {
  hp: [1893, 3571, 4780],
  atk: [123, 232, 311],
  hpPct: [0.231, 0.348, 0.466],
  atkPct: [0.231, 0.348, 0.466],
  defPct: [0.288, 0.435, 0.583],
  Physical: [0.288, 0.435, 0.583],
  em: [92.3, 139.3, 186.5],
  er: [0.256, 0.387, 0.518],
  critRate: [0.154, 0.232, 0.311],
  critDamage: [0.308, 0.464, 0.622],
  healing: [0.178, 0.268, 0.359],
  elemental: [0.231, 0.348, 0.466],
} as const;
export function mainValue(key: Main, rarity: Piece["rarity"]) {
  if (![3, 4, 5].includes(rarity)) throw new RangeError("Unsupported rarity");
  if ((elements as readonly string[]).includes(key))
    return mains.elemental[rarity - 3];
  if (!Object.hasOwn(mains, key)) throw new RangeError("Unknown main stat");
  return mains[key as keyof typeof mains][rarity - 3];
}
function rules(build: ArtifactBuild) {
  const pieces = slots.map((k) => build.pieces[k]);
  const four = pieces.filter((p) => p.rarity === 4).length;
  const fixed = build.mode === "kqms" ? 2 : 0;
  const budget = build.mode === "pieces" ? 0 : 40 - 10 * fixed - 2 * four;
  const weight = (25 - four) / 25;
  const caps = {} as Record<Substat, number>;
  for (const stat of substats) {
    const eligible = pieces.filter((p) => p.main !== stat);
    caps[stat] =
      build.mode === "kqms"
        ? 2 * eligible.length
        : eligible.reduce((n, p) => n + (p.rarity === 5 ? 6 : 5), 0);
  }
  return { budget, fixed, weight, caps };
}
export function changePiece(
  build: ArtifactBuild,
  slot: Slot,
  patch: Partial<Piece>,
): ArtifactBuild {
  const piece = { ...build.pieces[slot], ...patch };
  if (piece.set) {
    const max = setFor(piece.set, slot).max;
    if (piece.rarity > max) piece.rarity = max;
    if (max === 5 && piece.rarity === 3) piece.rarity = 4;
  }
  if (piece.rarity === 3 && build.mode !== "pieces")
    throw new RangeError("Use piece mode for 3-star sets");
  if (!(allowed[slot] as readonly Main[]).includes(piece.main))
    throw new RangeError("Illegal main stat");
  if (patch.main && piece.subs) {
    const subs = { ...piece.subs };
    delete subs[piece.main as Substat];
    piece.subs = subs;
  }
  const next = {
    ...build,
    pieces: { ...build.pieces, [slot]: piece },
    rolls: { ...build.rolls },
  };
  const { caps, budget } = rules(next);
  let left = budget;
  // Keep earlier rows first when reducing rarity lowers the budget.
  for (const k of substats) {
    const n = Math.min(next.rolls[k] ?? 0, caps[k], left);
    next.rolls[k] = n;
    left -= n;
  }
  return next;
}
export function calculateArtifacts(build: ArtifactBuild) {
  const { budget, fixed, weight, caps } = rules(build);
  const main: Partial<Record<Main, number>> = {};
  const sub = {} as Record<Substat, number>;
  const total = {} as Record<Substat, number>;
  let assigned = 0;
  for (const slot of slots) {
    const p = build.pieces[slot];
    if (p.rarity === 3 && build.mode !== "pieces")
      throw new RangeError("Use piece mode for 3-star sets");
    if (p.set) {
      const max = setFor(p.set, slot).max;
      if (p.rarity > max || (max === 5 && p.rarity === 3))
        throw new RangeError("Invalid set rarity");
    }
    if (!(allowed[slot] as readonly Main[]).includes(p.main))
      throw new RangeError("Illegal main stat");
    main[p.main] = (main[p.main] ?? 0) + mainValue(p.main, p.rarity);
    if (build.mode === "pieces") {
      const entries = Object.entries(p.subs ?? {});
      if (entries.length > 4)
        throw new RangeError("Maximum four substats per piece");
      for (const [key, n] of entries) {
        if (
          !Object.hasOwn(average, key) ||
          key === p.main ||
          !Number.isFinite(n) ||
          n < 0
        )
          throw new RangeError("Invalid piece substat");
      }
    }
  }
  if (Object.keys(build.rolls).some((k) => !Object.hasOwn(average, k)))
    throw new RangeError("Unknown substat");
  for (const key of substats) {
    const n = build.mode === "pieces" ? 0 : (build.rolls[key] ?? 0);
    if (!Number.isInteger(n) || n < 0 || n > caps[key])
      throw new RangeError("Invalid rolls for " + key);
    assigned += n;
    sub[key] =
      build.mode === "pieces"
        ? slots.reduce((sum, k) => sum + (build.pieces[k].subs?.[key] ?? 0), 0)
        : (fixed + n) * average[key] * weight;
    total[key] = sub[key] + (key === "def" ? 0 : (main[key] ?? 0));
  }
  if (assigned > budget) throw new RangeError("Roll budget exceeded");
  return {
    main,
    sub,
    total,
    budget,
    fixed,
    weight,
    caps,
    assigned,
    remaining: budget - assigned,
  };
}
