import { reactionWeapon, type ReactionWeapon } from "./weaponReactions";
import { resistanceMultiplier } from "./damage";
import { playerLevelMultiplier } from "./reactionLevels";
import {
  resolveReaction,
  type ReactionBonuses,
  type ReactionInput,
} from "./reactions";

import { coefficients, type Transformative } from "./reactionData";
type Swirled = "Pyro" | "Hydro" | "Cryo" | "Electro";
type Resistances = Partial<Record<ReactionInput["trigger"], number>>;
const damageTypes = {
  Burning: "Pyro",
  Superconduct: "Cryo",
  "Electro-Charged": "Electro",
  Bloom: "Dendro",
  Overloaded: "Pyro",
  Shatter: "Physical",
  Hyperbloom: "Dendro",
  Burgeon: "Dendro",
} as const;
export interface Owner extends ReactionWeapon {
  id: string;
  level: number;
  em: number;
  bonuses?: ReactionBonuses;
  swirlFlat?: number;
  crit?: Partial<Record<Transformative, { rate: number; damage: number }>>;
}
function positiveOrZero(value: number) {
  if (!Number.isFinite(value) || value < 0)
    throw new RangeError("Invalid reaction value");
  return value;
}
// One player-owned packet against one target. RES is already effective.
export function calculatePacket(
  name: Transformative,
  owner: Owner,
  res: Resistances = {},
  swirled?: Swirled,
  secondary?: ReactionInput["aura"],
) {
  const element = name === "Swirl" ? swirled : damageTypes[name];
  if (!element || !owner.id.trim())
    throw new RangeError("Missing damage element or owner");
  const levelMultiplier = playerLevelMultiplier(owner.level);
  const extra = reactionWeapon(owner, name);
  const em = positiveOrZero(owner.em + extra.em);
  const emBonus = 16 * (em / (2000 + em));
  const bonus = positiveOrZero((owner.bonuses?.[name] ?? 0) + extra.bonus);
  const coefficient = coefficients[name];
  const base = levelMultiplier * coefficient * (1 + emBonus + bonus) +
    (name === "Swirl" ? positiveOrZero(owner.swirlFlat ?? 0) : 0);
  const chain =
    name === "Swirl" && secondary
      ? resolveReaction(
          { trigger: element, aura: secondary, em, bonuses: owner.bonuses },
          owner.level,
        )
      : undefined;
  const resistance = res[element] ?? 0;
  const resMultiplier = resistanceMultiplier(resistance);
  const normal = positiveOrZero(
    (base + (chain?.additiveReaction ?? 0)) *
      (chain?.amplification ?? 1) *
      resMultiplier,
  );
  const crit = owner.crit?.[name];
  const rate = positiveOrZero(crit?.rate ?? 0),
    damage = positiveOrZero(crit?.damage ?? 0);
  if (rate > 1) throw new RangeError("Invalid reaction CRIT rate");
  return {
    name,
    owner: owner.id,
    level: owner.level,
    levelMultiplier,
    em,
    emBonus,
    bonus,
    coefficient,
    element,
    base,
    chain,
    resistance,
    resMultiplier,
    normal,
    critical: positiveOrZero(normal * (1 + damage)),
    average: positiveOrZero(normal * (1 + rate * damage)),
  };
}
type Periodic = "Burning" | "Electro-Charged";
type Direct = "Overloaded" | "Superconduct" | "Shatter";
type Application = { owner: Owner; trigger: ReactionInput["trigger"] };
export type ReactionEvent = { time: number; target: string } & (
  | ({ type: "direct"; name: Direct } & Application)
  | {
      type: "swirl";
      owner: Owner;
      element: Swirled;
      secondary?: ReactionInput["aura"];
    }
  | ({ type: "refresh"; name: Periodic; applies?: boolean } & Application)
  | { type: "tick" | "end"; name: Periodic }
  | { type: "spreadEC"; from: string }
  | ({ type: "core"; id: string; bountiful?: boolean } & Application)
  | { type: "rupture"; id: string }
  | { type: "detonate"; id: string; trigger: "Electro" | "Pyro"; owner: Owner }
);
type Core = Extract<ReactionEvent, { type: "core" }>;
type Packet = ReturnType<typeof calculatePacket>;
const allowed: Record<Direct | Periodic | "Bloom", readonly string[]> = {
  Overloaded: ["Pyro", "Electro"],
  Superconduct: ["Electro", "Cryo"],
  Shatter: [
    "Physical",
    "Geo",
    "Pyro",
    "Hydro",
    "Dendro",
    "Anemo",
    "Electro",
    "Cryo",
  ],
  Burning: ["Pyro", "Dendro"],
  "Electro-Charged": ["Hydro", "Electro"],
  Bloom: ["Hydro", "Dendro"],
};

// Events represent confirmed triggers, not arbitrary hits. No inferred gauge or tick count.
export function resolveEvents(
  events: readonly ReactionEvent[],
  res: Resistances = {},
  until = events.at(-1)?.time ?? 0,
) {
  const cores = new Map<string, Core>(),
    ids = new Set<string>();
  const owners = new Map<string, Owner>();
  const windows = new Map<string, number[]>();
  const result: (Packet & {
    target: string;
    time: number;
    suppressed: boolean;
  })[] = [];
  function emit(time: number, target: string, p: Packet) {
    const group = ["Bloom", "Hyperbloom", "Burgeon"].includes(p.name)
      ? "Bloom"
      : p.name;
    const key = JSON.stringify([
      target,
      group,
      group === "Electro-Charged" ? null : p.owner,
    ]);
    const limit = group === "Overloaded" || group === "Electro-Charged" ? 1 : 2;
    const recent = (windows.get(key) ?? []).filter((t) => time < t + 0.5);
    const suppressed = group !== "Burning" && recent.length >= limit;
    if (!suppressed) recent.push(time);
    windows.set(key, recent);
    result.push({
      ...p,
      time,
      target,
      suppressed,
      ...(suppressed ? { normal: 0, critical: 0, average: 0 } : {}),
    });
  }
  function rupture(seed: Core, time: number, target = seed.target) {
    cores.delete(seed.id);
    emit(time, target, calculatePacket("Bloom", seed.owner, res));
  }
  // Reserve explicit natural ruptures across the whole timestamp, including
  // unrelated events ordered before them. Detonations never extend core life.
  const scheduled = new Map<string, number>();
  for (const event of events)
    if (event.type === "rupture") scheduled.set(event.id, event.time);
  function expire(time: number) {
    for (const seed of cores.values())
      if (
        !seed.bountiful &&
        seed.time + 6 <= time &&
        !(seed.time + 6 === time && scheduled.get(seed.id) === time)
      )
        rupture(seed, seed.time + 6);
  }
  let previous = -Infinity;
  for (const e of events) {
    if (!Number.isFinite(e.time) || e.time < previous || !e.target.trim())
      throw new RangeError("Invalid event time, order or target");
    previous = e.time;
    expire(e.time);
    if ("name" in e && "trigger" in e && !allowed[e.name].includes(e.trigger))
      throw new Error("Invalid reaction trigger");
    switch (e.type) {
      case "direct":
        emit(e.time, e.target, calculatePacket(e.name, e.owner, res));
        break;
      case "swirl":
        emit(
          e.time,
          e.target,
          calculatePacket("Swirl", e.owner, res, e.element, e.secondary),
        );
        break;
      case "spreadEC": {
        const owner = owners.get(JSON.stringify([e.from, "Electro-Charged"]));
        if (!owner) throw new Error("Missing Electro-Charged source");
        owners.set(JSON.stringify([e.target, "Electro-Charged"]), owner);
        emit(e.time, e.target, calculatePacket("Electro-Charged", owner, res));
        break;
      }
      case "refresh":
      case "tick":
      case "end": {
        const key = JSON.stringify([e.target, e.name]);
        if (e.type === "refresh") {
          if (e.applies !== false) owners.set(key, e.owner);
        } else if (e.type === "end") owners.delete(key);
        else {
          const owner = owners.get(key);
          if (!owner) throw new Error("Tick without a reaction owner");
          emit(e.time, e.target, calculatePacket(e.name, owner, res));
        }
        break;
      }
      case "core": {
        if (!e.id || ids.has(e.id) || !allowed.Bloom.includes(e.trigger))
          throw new Error("Invalid core creation");
        ids.add(e.id);
        const oldest = cores.values().next().value;
        if (oldest && cores.size >= 5) rupture(oldest, e.time);
        cores.set(e.id, e);
        break;
      }
      case "rupture":
      case "detonate": {
        const seed = cores.get(e.id);
        if (!seed) throw new Error("Missing, expired or consumed core");
        if (e.type === "rupture") rupture(seed, e.time, e.target);
        else {
          if (seed.bountiful)
            throw new Error("Bountiful cores cannot be converted");
          cores.delete(e.id);
          emit(
            e.time,
            e.target,
            calculatePacket(
              e.trigger === "Electro" ? "Hyperbloom" : "Burgeon",
              e.owner,
              res,
            ),
          );
        }
        break;
      }
    }
  }
  if (!Number.isFinite(until) || until < previous)
    throw new RangeError("Invalid event horizon");
  expire(until);
  return result;
}
