import { reactionWeapon, type ReactionWeapon } from "./weaponReactions";
import { resistanceMultiplier } from "./damage";
import { playerLevelMultiplier } from "./reactionLevels";

type EquippedEffects = ReturnType<typeof import("./sets").equipmentEffects>;
export interface ReactionStats extends ReactionWeapon {
  /** Evaluate for this contributor and damage element. Supply pre-set stats. */
  setEffects?: readonly EquippedEffects[number][];
  em: number;
  critRate: number;
  critDamage: number;
  baseBonus?: number;
  reactionBonus?: number;
  flat?: number;
  elevation?: number;
}
export interface Contributor extends ReactionStats {
  id: string;
  level: number;
}
type Shared = { name: "Lunar-Charged" } | { name: "Lunar-Crystallize" };
export type DirectEvent =
  | Shared
  | { name: "Lunar-Bloom" }
  | {
      name: "Stellar-Conduct";
      element: "Electro" | "Cryo";
      applications: number;
    }
  | { name: "Stellar Swirl"; element: "Anemo" | "Cryo" };
export type GroupEvent =
  Shared | { name: "Stellar Swirl"; phase: "initial" | "vortex" | "upgraded" };

function amount(value: number) {
  if (!Number.isFinite(value) || value < 0)
    throw new RangeError("Expected finite nonnegative damage input or result");
  return value;
}
export function polestar(applications: number) {
  if (!Number.isSafeInteger(applications) || applications < 0)
    throw new RangeError("Expected a Polestar application count");
  const n = Math.min(12, applications);
  return {
    coefficient: n ? (28 + n) / 20 : 1,
    ordinaryBonus: n ? (28 + n) / 100 : 0.2,
  };
}

function resolveEvent(
  event: DirectEvent | GroupEvent,
  mode: "direct" | "group",
) {
  switch (event.name) {
    case "Lunar-Charged":
      return { coefficient: 3, element: "Electro" };
    case "Lunar-Crystallize":
      return { coefficient: 1.6, element: "Geo" };
    case "Lunar-Bloom":
      if (mode === "direct") return { coefficient: 1, element: "Dendro" };
      break;
    case "Stellar-Conduct":
      if (mode === "direct" && ["Cryo", "Electro"].includes(event.element))
        return {
          coefficient: polestar(event.applications).coefficient,
          element: event.element,
        };
      break;
    case "Stellar Swirl":
      if (
        mode === "direct" &&
        "element" in event &&
        ["Anemo", "Cryo"].includes(event.element)
      )
        return { coefficient: 1, element: event.element };
      if (mode === "group" && "phase" in event) {
        if (event.phase === "initial")
          return { coefficient: 0.75, element: "Anemo" };
        if (event.phase === "vortex" || event.phase === "upgraded")
          return {
            coefficient: event.phase === "vortex" ? 2 : 3,
            element: "Cryo",
          };
      }
  }
  throw new RangeError("Unsupported event or damage mode");
}

// Ordinary DMG%, attack-specific flat damage and DEF changes never enter this path.
function withSets(
  stats: ReactionStats,
  event: DirectEvent | GroupEvent,
  resistance: number,
) {
  let { em, critRate } = stats;
  let bonus = stats.reactionBonus ?? 0,
    devotion = 0,
    intent = 0;
  const extra = reactionWeapon(stats, event.name);
  em += extra.em;
  critRate += extra.critRate;
  bonus += extra.bonus;
  stats = { ...stats, critDamage: stats.critDamage + extra.critDamage };
  const seen = new Set<string>();
  for (const x of stats.setEffects ?? []) {
    const key = x.name + ":" + x.tier;
    if (seen.has(key)) continue;
    seen.add(key);
    em += x.stats.em ?? 0;
    critRate += x.stats.critRate ?? 0;
    resistance -= x.modifiers.resReduction;
    bonus += x.special[event.name] ?? 0;
    if (event.name.startsWith("Lunar")) {
      const lunar = x.special.Lunar ?? 0;
      if (x.name === "Silken Moon's Serenade") devotion = lunar;
      else if (x.name === "Night of the Sky's Unveiling") intent = lunar;
      else bonus += lunar;
    } else bonus += x.special["Stellar Glimmer"] ?? 0;
  }
  bonus += Math.min(0.2, devotion + intent);
  return {
    stats: { ...stats, em, critRate, reactionBonus: bonus },
    resistance,
  };
}

// See docs/mechanics/advanced.md. Only explicitly eligible bonuses enter here.
function individual(
  stats: ReactionStats,
  input: number,
  coefficient: number,
  resistance: number,
) {
  const em = amount(stats.em);
  if (!Number.isFinite(stats.critRate))
    throw new RangeError("Invalid CRIT rate");
  const rate = Math.max(0, Math.min(1, stats.critRate));
  const emBonus = 6 * (em / (2000 + em));
  const base = coefficient * amount(input) * (1 + amount(stats.baseBonus ?? 0));
  const preCrit =
    base * (1 + emBonus + amount(stats.reactionBonus ?? 0)) +
    amount(stats.flat ?? 0);
  const resMultiplier = resistanceMultiplier(resistance);
  const normal = amount(
    preCrit * resMultiplier * (1 + amount(stats.elevation ?? 0)),
  );
  const critical = amount(normal * (1 + amount(stats.critDamage)));
  return {
    input,
    rate,
    emBonus,
    base,
    preCrit,
    resMultiplier,
    normal,
    critical,
  };
}
export function directDamage({
  event,
  stats,
  talent,
  resistance,
}: {
  event: DirectEvent;
  stats: ReactionStats;
  talent: number;
  resistance: number;
}) {
  const params = resolveEvent(event, "direct");
  const adjusted = withSets(stats, event, resistance);
  const hit = individual(
    adjusted.stats,
    talent,
    params.coefficient,
    adjusted.resistance,
  );
  return {
    ...params,
    ...hit,
    average: hit.normal + (hit.critical - hit.normal) * hit.rate,
  };
}
interface Roll {
  id: string;
  rate: number;
  normal: number;
  critical: number;
}
const weights = [0.6, 0.3, 0.05, 0.05];
function rank(players: readonly Roll[], mask: number) {
  const ranked = players
    .map((p, i) => {
      const crit = Boolean(mask & (1 << i));
      return { id: p.id, crit, value: crit ? p.critical : p.normal };
    })
    .sort((a, b) => b.value - a.value);
  const ranking = ranked.map((p, i) => ({
    ...p,
    weight: weights[i],
    weighted: p.value * weights[i],
  }));
  return {
    ranking,
    damage: amount(ranking.reduce((s, p) => s + p.weighted, 0)),
  };
}
// Independent CRIT rolls. Re-rank each outcome, preserving input order for ties.
export function enumerateCrit(players: readonly Roll[]) {
  if (
    players.length < 1 ||
    players.length > 4 ||
    new Set(players.map((p) => p.id)).size !== players.length
  )
    throw new RangeError("Expected 1–4 distinct contributors");
  for (const p of players) {
    if (!p.id.trim() || amount(p.rate) > 1)
      throw new RangeError("Invalid contributor");
    amount(p.normal);
    amount(p.critical);
  }
  const outcomes = [];
  let average = 0;
  const count = 1 << players.length;
  for (let mask = 0; mask < count; mask++) {
    const probability = players.reduce(
      (v, p, i) => v * (mask & (1 << i) ? p.rate : 1 - p.rate),
      1,
    );
    if (!probability) continue;
    const result = rank(players, mask);
    outcomes.push({ ...result, probability });
    average += result.damage * probability;
  }
  return {
    normal: rank(players, 0).damage,
    critical: rank(players, count - 1).damage,
    average: amount(average),
    outcomes,
  };
}
export function contributorDamage({
  event,
  contributors,
  resistance,
}: {
  event: GroupEvent;
  contributors: readonly Contributor[];
  resistance: number;
}) {
  const params = resolveEvent(event, "group");
  const individuals = contributors.map((c) => {
    const adjusted = withSets(c, event, resistance);
    return {
      id: c.id,
      ...individual(
        adjusted.stats,
        playerLevelMultiplier(c.level),
        params.coefficient,
        adjusted.resistance,
      ),
    };
  });
  const result = enumerateCrit(individuals);
  const displayCritChance =
    event.name === "Stellar Swirl"
      ? null
      : result.outcomes.reduce(
          (s, o) => s + (o.ranking[0].crit ? o.probability : 0),
          0,
        );
  return { ...params, ...result, individuals, displayCritChance };
}
