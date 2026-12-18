import { coefficients } from "./reactionData";
import { playerLevelMultiplier } from "./reactionLevels";

const conventionalNames = ["Vaporize", "Melt", "Aggravate", "Spread"] as const;
export const reactionNames = [
  ...conventionalNames,
  ...(Object.keys(coefficients) as (keyof typeof coefficients)[]),
];
type Name = (typeof reactionNames)[number];
export type ReactionBonuses = Partial<Record<Name, number>>;
type Element =
  "Pyro" | "Hydro" | "Cryo" | "Electro" | "Dendro" | "Anemo" | "Geo";
export interface ReactionInput {
  trigger: Element | "Physical";
  aura: Element | "Quicken" | "None";
  em: number;
  bonuses?: ReactionBonuses;
}
const pairs = [
  ["Hydro", "Pyro", "Vaporize", 2],
  ["Pyro", "Hydro", "Vaporize", 1.5],
  ["Pyro", "Cryo", "Melt", 2],
  ["Cryo", "Pyro", "Melt", 1.5],
  ["Electro", "Quicken", "Aggravate", 1.15],
  ["Dendro", "Quicken", "Spread", 1.25],
] as const;

// This describes only the change to a conventional hit. Independent
// transformative packets and aura consumption belong to separate systems.
export function resolveReaction(
  { trigger, aura, em, bonuses }: ReactionInput,
  level: number,
) {
  if (
    !Number.isFinite(em) ||
    em < 0 ||
    Object.values(bonuses ?? {}).some((v) => !Number.isFinite(v) || v < 0)
  )
    throw new RangeError("Invalid EM or reaction bonus");
  const pair = pairs.find(([t, a]) => trigger === t && aura === a);
  const quicken =
    (trigger === "Electro" && aura === "Dendro") ||
    (trigger === "Dendro" && aura === "Electro");
  const name = pair?.[2] ?? (quicken ? "Quicken" : "None");
  const coefficient = pair?.[3] ?? 0;
  const bonus = pair ? (bonuses?.[pair[2]] ?? 0) : 0;
  const additive = name === "Aggravate" || name === "Spread";
  const levelMultiplier = additive ? playerLevelMultiplier(level) : null;
  const emBonus = !pair
    ? 0
    : additive
      ? 5 * (em / (1200 + em))
      : 2.78 * (em / (1400 + em));
  const factor = coefficient * (1 + emBonus + bonus);
  return {
    name,
    trigger,
    aura,
    em,
    emBonus,
    bonus,
    coefficient,
    levelMultiplier,
    additiveReaction: levelMultiplier === null ? 0 : factor * levelMultiplier,
    amplification: pair && !additive ? factor : 1,
  };
}
