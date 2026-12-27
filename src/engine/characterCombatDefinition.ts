import type { Buff } from "./buffs";
import type { resolveKit } from "./talents";

export type AttackKind =
  "normal" | "charged" | "plunge" | "skill" | "burst" | "proc";
export type Element =
  | "Physical"
  | "Pyro"
  | "Hydro"
  | "Cryo"
  | "Geo"
  | "Electro"
  | "Anemo"
  | "Dendro";
type PacketScaling = {
  coefficient: number;
  stat?: "atk" | "hp" | "def" | "em" | "fixed";
};
export type Packet = PacketScaling & {
  /** Observed aura on this hit, after application cooldowns. */
  aura?: import("./reactions").ReactionInput["aura"];
  /** Element-specific adjustment to enemy resistance before reductions. */
  resistanceOffset?: number;
  direct?: {
    event: import("./advanced").DirectEvent;
    baseBonus: number;
    reactionBonus: number;
    flat?: number;
    elevation?: number;
  };
  label: string;
  kind: AttackKind;
  element: Element;
  additionalScaling?: readonly PacketScaling[];
  guaranteedCrit?: boolean;
  castAge?: number;
};
export type Inputs = Readonly<Record<string, number>>;
export type Field = {
  label: string;
  initial: number;
  min?: number;
  max?: number;
  step?: number;
};
export const combatStats = {
  baseAtk: { label: "Base ATK", initial: 600, min: 0 },
  atk: { label: "Total ATK before kit effects", initial: 1200, min: 0 },
  baseHp: { label: "Base HP", initial: 10000, min: 1 },
  hp: { label: "Max HP before kit effects", initial: 16000, min: 1 },
  def: { label: "DEF before kit effects", initial: 800, min: 0 },
  baseDef: { label: "Base DEF", initial: 600, min: 0 },
  em: { label: "Elemental Mastery", initial: 0, min: 0 },
  hpPercent: { label: "Current HP (%)", initial: 100, min: 0, max: 100 },
  level: { label: "Character level", initial: 90, min: 1, max: 100, step: 1 },
  enemyLevel: { label: "Enemy level", initial: 90, min: 1, step: 1 },
  resistance: { label: "Enemy resistance (%)", initial: 10 },
  bonus: { label: "Other DMG Bonus (%)", initial: 0, min: -100 },
  critRate: { label: "CRIT Rate (%)", initial: 5, min: 0 },
  critDamage: { label: "CRIT DMG (%)", initial: 50, min: 0 },
  healingBonus: { label: "Healing Bonus (%)", initial: 0, min: 0 },
} satisfies Record<string, Field>;

export type StandaloneReactionFacts = (
  reactionBonus: (
    owner: "self" | "recipient",
    element: Element,
    reaction: import("./reactionData").Transformative | import("./advanced").DirectEvent["name"],
  ) => number,
) => Fact[];

type CombatAction = { label: string };
export type Fact = {
  label: string;
  unit?: string;
} & (
  | { value: number | string; damage?: never }
  | { value: number; damage: { type: import("./singleAction").DamageEvent["type"]; owner: "self" | "recipient" | "team" } }
);
export const absorbableElements = ["Pyro", "Hydro", "Cryo", "Electro"] as const;
export type AbsorbableElement = (typeof absorbableElements)[number];
export function elementField(label: string): Field {
  return countField(
    label + " (0 none, 1 Pyro, 2 Hydro, 3 Cryo, 4 Electro)",
    0,
    4,
  );
}
export interface CombatAdapter {
  actions: Record<string, CombatAction>;
  fields: Record<string, Field>;
  stats: readonly (keyof typeof combatStats)[];
  evaluate: (
    kit: ReturnType<typeof resolveKit>,
    action: string,
    input: Inputs,
  ) => {
    packets: Packet[];
    buffs?: Buff[];
    facts?: Fact[];
    standaloneReactionFacts?: StandaloneReactionFacts;
    swirl?: AbsorbableElement;
    swirlFlat?: number;
    swirlCrit?: { rate: number; damage: number };
    onField?: boolean;
    castAge?: number;
  };
}

export function talentHit(
  label: string,
  kind: AttackKind,
  element: Element,
  coefficient: number,
  stat?: Packet["stat"],
): Packet {
  return { label, kind, element, coefficient, stat };
}

export function ageField(label: string): Field {
  return { label: label + " (s, −1 if none)", initial: -1, min: -1 };
}

export function countField(label: string, initial = 0, max?: number): Field {
  return { label, initial, min: 0, max, step: 1 };
}

export function within(age: number, duration: number) {
  return age >= 0 && age < duration;
}

export const aimedFlight = {
  label: "Aimed arrow flight time (s)",
  initial: 0,
  min: 0,
};

export function aimedArrow(
  s: Inputs,
  label: string,
  element: Element,
  coefficient: number,
  weak = s.weakPoint,
): Packet {
  // Count complete 50 ms intervals after 700 ms without subtracting decimal seconds.
  const steps = Math.max(
    0,
    Math.min(9, Math.floor((s.flight * 1000 - 700) / 50)),
  );
  return {
    ...talentHit(label, "charged", element, coefficient * ((10 - steps) / 10)),
    guaranteedCrit: !!weak,
  };
}

// Each normal row lists the talent parameter for each independent strike.
export function standardAttacks(
  normalRows: number | readonly (readonly number[])[],
  collisionParam: number,
) {
  const normalParams =
    typeof normalRows === "number"
      ? Array.from({ length: normalRows }, (_, index) => [index + 1])
      : normalRows;
  const rows = new Map<
    string,
    { label: string; kind: AttackKind; params: readonly number[] }
  >();
  for (const [index, params] of normalParams.entries()) {
    const hit = index + 1;
    rows.set("n" + hit, { label: "Normal " + hit, kind: "normal", params });
  }
  rows.set("collision", {
    label: "Plunge collision",
    kind: "plunge",
    params: [collisionParam],
  });
  rows.set("low", {
    label: "Low plunge",
    kind: "plunge",
    params: [collisionParam + 1],
  });
  rows.set("high", {
    label: "High plunge",
    kind: "plunge",
    params: [collisionParam + 2],
  });
  return {
    actions: Object.fromEntries(rows),
    packets(
      action: string,
      parameters: Record<string, number>,
      element: Element,
    ) {
      const row = rows.get(action);
      return (
        row?.params.map((param, index) =>
          talentHit(
            row.params.length === 1
              ? row.label
              : row.label + " · strike " + (index + 1),
            row.kind,
            element,
            parameters["param" + param],
          ),
        ) ?? []
      );
    },
  };
}

export function physicalAttacks(
  normals: Parameters<typeof standardAttacks>[0],
  plunge: number,
  charged: readonly number[],
) {
  const attacks = standardAttacks(normals, plunge);
  return {
    actions: { ...attacks.actions, charged: { label: "Charged attack" } },
    packets(action: string, n: Record<string, number>, facts: Fact[]) {
      if (action !== "charged") return attacks.packets(action, n, "Physical");
      facts.push({ label: "Stamina cost", value: n["param" + (plunge - 1)] });
      return charged.map((param, index) =>
        talentHit(
          "Charged strike " + (index + 1),
          "charged",
          "Physical",
          n["param" + param],
        ),
      );
    },
  };
}
