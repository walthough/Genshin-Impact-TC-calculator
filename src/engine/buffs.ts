import { reactionNames, type ReactionBonuses } from "./reactions";
import type { Modifiers } from "./damage";
import type { Conversion, StatSource } from "./stats";

export interface EventContext {
  time: number;
  actor: string;
  actorElement?: string | null;
  hexerei?: boolean;
  active: string;
  element: string;
  kind: string;
  /** Zero-based index among packets of this attack type in the selected action. */
  kindIndex?: number;
  /** Current HP divided by max HP. */
  hp: number;
}
type Additive = Omit<
  Modifiers,
  "canCrit" | "amplification" | "additiveReaction"
>;
type Inputs = EventContext & { elapsed: number; stacks: number };
interface Effect {
  flatAtk?: number;
  reactionBonuses?: ReactionBonuses;
  directBonuses?: Partial<
    Record<import("./advanced").DirectEvent["name"], number>
  >;
  stats?: Omit<StatSource, "source">;
  modifiers?: Additive;
  conversion?: Omit<Conversion, "source">;
}
export interface Buff {
  id: string;
  source: string;
  owner: string;
  instance?: string;
  recipient?: string;
  /** Origin of relative event times and kit callbacks. */
  origin?: number;
  target: "self" | "team" | "allies" | "active";
  element?: string;
  kind?: string;
  timing?: "snapshot" | "dynamic";
  when?: (context: Readonly<EventContext>) => boolean;
  /** Omit events for permanent equipment. Equal times use written order. */
  events?: readonly { time: number; consume?: boolean }[];
  duration?: number;
  maxStacks?: number;
  independent?: boolean;
  effect: (input: Readonly<Inputs>) => Effect;
}
// Compare seconds within floating point arithmetic noise, including cancellation.
function before(a: number, b: number, scale = 0) {
  return (
    a < b &&
    b - a > 4 * Number.EPSILON * Math.max(1, Math.abs(a), Math.abs(b), scale)
  );
}
function stackState(b: Buff, time: number) {
  const origin = Math.abs(b.origin ?? 0);
  const cap = b.maxStacks ?? 1;
  if (
    !Number.isSafeInteger(cap) ||
    cap < 1 ||
    (b.duration !== undefined &&
      (!Number.isFinite(b.duration) || b.duration <= 0))
  )
    throw new RangeError("Invalid buff duration or cap");
  const duration = b.duration ?? Infinity;
  if (!b.events && duration === Infinity)
    return { stacks: 1, elapsed: Math.max(0, time) };
  const live = (start: number, end: number) =>
    duration === Infinity ||
    before(
      end - start,
      duration,
      Math.max(origin, Math.abs(start), Math.abs(end)),
    );
  let starts: number[] = [];
  let previous = -Infinity;
  for (const event of b.events ?? [{ time: 0 }]) {
    const t = event.time;
    if (!Number.isFinite(t) || t < previous)
      throw new RangeError("Buff events must be finite and chronological");
    previous = t;
    if (before(time, t, origin)) continue;
    starts = starts.filter((start) => live(start, t));
    if (event.consume) {
      starts.shift();
      continue;
    }
    if (!b.independent) starts.fill(t);
    if (starts.length === cap) starts.shift();
    starts.push(t);
  }
  starts = starts.filter((start) => live(start, time));
  return {
    stacks: starts.length,
    elapsed: Math.max(0, time - (starts.at(-1) ?? time)),
  };
}
function eligible(b: Buff, c: EventContext) {
  if (b.recipient !== undefined && b.recipient !== c.actor)
    return "Different recipient";
  if (b.target === "self" && b.owner !== c.actor) return "Owner only";
  if (b.target === "allies" && b.owner === c.actor) return "Other allies only";
  if (b.target === "active" && c.active !== c.actor) return "Off field";
  if (b.kind && b.kind !== c.kind) return "Different attack type";
  if (b.element && b.element !== c.element) return b.element + " only";
  if (b.when && !b.when(c)) return "Condition unmet";
}
export function resolveBuffs(
  rules: readonly Buff[],
  hit: EventContext,
  cast?: EventContext,
  manual: Modifiers = {},
) {
  for (const c of [hit, cast])
    if (
      c &&
      (!Number.isFinite(c.time) ||
        !Number.isFinite(c.hp) ||
        c.hp < 0 ||
        c.hp > 1)
    )
      throw new RangeError("Invalid event context");
  if (cast && (cast.actor !== hit.actor || cast.time > hit.time))
    throw new RangeError("Invalid snapshot");
  const sources: StatSource[] = [],
    conversions: Conversion[] = [];
  const reactionBonuses: ReactionBonuses = {};
  const directBonuses: NonNullable<Effect["directBonuses"]> = {};
  const modifiers = { ...manual };
  const active: Array<
    Effect & { id: string; source: string; stacks: number; elapsed: number }
  > = [];
  const inactive: Array<{ id: string; source: string; reason: string }> = [];
  const seen = new Set<string>();
  for (const b of rules) {
    const key = JSON.stringify([b.owner, b.instance, b.id, b.recipient]);
    if (seen.has(key)) throw new Error("Duplicate buff: " + b.id);
    seen.add(key);
    const event = b.timing === "snapshot" && cast ? cast : hit;
    const c = { ...event, time: event.time - (b.origin ?? 0) };
    if (!Number.isFinite(c.time)) throw RangeError("Invalid buff origin");
    const state = stackState(b, c.time);
    const reason = state.stacks ? eligible(b, c) : "No active stacks";
    if (reason) {
      inactive.push({ id: b.id, source: b.source, reason });
      continue;
    }
    const effect = b.effect({ ...c, ...state });
    for (const name of reactionNames) {
      const amount = effect.reactionBonuses?.[name];
      if (amount === undefined) continue;
      if (!Number.isFinite(amount) || amount < 0)
        throw new RangeError("Invalid reaction bonus");
      reactionBonuses[name] = (reactionBonuses[name] ?? 0) + amount;
    }
    for (const name of Object.keys(
      effect.directBonuses ?? {},
    ) as (keyof typeof directBonuses)[]) {
      const amount = effect.directBonuses![name]!;
      if (!Number.isFinite(amount) || amount < 0)
        throw RangeError("Invalid direct bonus");
      directBonuses[name] = (directBonuses[name] ?? 0) + amount;
    }
    if (effect.stats) sources.push({ ...effect.stats, source: b.source });
    if (effect.conversion)
      conversions.push({ ...effect.conversion, source: b.source });
    for (const key of Object.keys(
      effect.modifiers ?? {},
    ) as (keyof Additive)[]) {
      const value = effect.modifiers![key]!;
      if (!Number.isFinite(value)) throw new RangeError("Invalid modifier");
      modifiers[key] = (modifiers[key] ?? 0) + value;
    }
    active.push({ id: b.id, source: b.source, ...state, ...effect });
  }
  return {
    active,
    inactive,
    sources,
    conversions,
    modifiers,
    reactionBonuses,
    directBonuses,
  };
}
