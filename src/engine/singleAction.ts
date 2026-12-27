import type { Buff, EventContext } from "./buffs";
import type { DirectEvent } from "./advanced";
import type { Transformative } from "./reactionData";

export interface ActionContext {
  time?: number;
  active?: string;
  cast?: Pick<EventContext, "time" | "active" | "hp">;
  recipient?: string;
  target?: string;
  instance?: string;
  buffs?: readonly Buff[];
  tartaglia?: boolean;
}

export type DamageEvent = {
  owner: string;
  target: string;
  type: "hit" | "proc" | Transformative | DirectEvent["name"];
  expected: number;
};

export function damageSummary(events: DamageEvent[]) {
  let packetAverage = 0,
    reactionAverage = 0;
  for (const event of events) {
    if (event.type === "hit" || event.type === "proc")
      packetAverage += event.expected;
    else reactionAverage += event.expected;
  }
  return {
    events,
    packetAverage,
    reactionAverage,
    combinedAverage: packetAverage + reactionAverage,
  };
}
