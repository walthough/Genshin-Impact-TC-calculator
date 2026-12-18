import type { SetEntry } from "./sets";
import type { ReactionBonuses } from "./reactions";
import type { StatSource } from "./stats";
import { resistanceMultiplier } from "./damage";

export type Conditions = Record<string, number[]>;
export interface SetHit {
  kind: string;
  element: string;
  weapon?: string;
  hp?: number;
  aura?: string;
  er?: number;
  skillAge?: number;
  ally?: boolean;
  offField?: boolean;
  ownerElement?: string;
}
export type Field = {
  key: string;
  label: string;
  type: "flag" | "ages" | "value";
  max?: number;
  initial?: number;
};
// Ages are seconds before impact. Only completed events belong in the history.
function accepted(ages: number[], cd: number) {
  let last = Infinity;
  return [...ages]
    .sort((a, b) => b - a)
    .filter((t) => {
      if (last - t + 1e-9 < cd) return false;
      last = t;
      return true;
    });
}
// Crimson Witch and Pale Flame refresh the entire stack on an accepted trigger.
function refreshed(ages: number[], duration: number, cap: number) {
  let count = 0,
    last = Infinity;
  for (const t of ages) {
    count = last - t >= duration ? 1 : Math.min(cap, count + 1);
    last = t;
  }
  return last < duration ? count : 0;
}
export function setEffect(
  entry: SetEntry,
  tier: 1 | 2 | 4,
  c: SetHit,
  input: Conditions = {},
) {
  const fields: Field[] = [];
  const stats: Omit<StatSource, "source"> = {};
  const reactionBonuses: ReactionBonuses = {};
  const special: Record<string, number> = {};
  const utility: Record<string, number> = {};
  const modifiers = { extraBonus: 0, flatBonus: 0, resReduction: 0 };
  const result = {
    fields,
    stats,
    reactionBonuses,
    modifiers,
    special,
    utility,
    flatAtk: 0,
  };
  const { kind: k, element: e, ally, offField } = c;
  const normal = k === "normal",
    charged = k === "charged",
    plunge = k === "plunge",
    skill = k === "skill",
    burst = k === "burst";
  const basic = normal || charged || plunge;
  const elemental = e !== "Physical";
  const name = entry.name;
  function read(field: Field) {
    fields.push(field);
    const values = input[field.key] ?? [];
    if (
      values.some(
        (x) => !Number.isFinite(x) || x < 0 || x > (field.max ?? Infinity),
      )
    )
      throw new RangeError(field.label);
    return values;
  }
  function flag(key: string, label: string) {
    return read({ key, label, type: "flag", max: 1 })[0] === 1;
  }
  function value(key: string, label: string, initial = 0, max?: number) {
    return read({ key, label, type: "value", initial, max })[0] ?? initial;
  }
  function events(key: string, label: string, cd = 0) {
    const ages = read({ key, label, type: "ages" });
    return accepted(
      key === "cast" && c.skillAge !== undefined ? [...ages, c.skillAge] : ages,
      cd,
    );
  }
  function age(label: string, key = "trigger", cd = 0) {
    return events(key, label, cd).at(-1) ?? Infinity;
  }
  function cast() {
    return age("Other skill casts", "cast");
  }
  function stacks(label: string, duration: number, cap: number, cd = 0) {
    return Math.min(
      cap,
      events("trigger", label, cd).filter((t) => t < duration).length,
    );
  }
  function dmg(n: number) {
    modifiers.extraBonus += n;
  }
  const prayers: Record<string, string> = {
    "Prayers for Destiny": "Hydro",
    "Prayers for Illumination": "Pyro",
    "Prayers for Wisdom": "Electro",
    "Prayers to Springtime": "Cryo",
  };
  if (tier === 1) {
    if (!ally && entry.circletOnly)
      utility[prayers[name] + " aura duration"] = -0.4;
    return result;
  }
  if (tier === 2) {
    if (ally) return result;
    if (entry.two) {
      const { stat, amount } = entry.two;
      if (stat === "normal") {
        if (normal || charged) dmg(amount);
      } else if (/^[A-Z]/.test(stat)) {
        if (stat === e) dmg(amount);
      } else Object.assign(stats, { [stat]: amount });
    } else
      switch (name) {
        case "Noblesse Oblige":
          if (burst) dmg(0.2);
          break;
        case "Scroll of the Hero of Cinder City":
          utility.energy =
            6 * events("nightsoulBurst", "Nearby Nightsoul Bursts").length;
          break;
        case "Golden Troupe":
        case "Gambler":
          if (skill) dmg(0.2);
          break;
        case "Obsidian Codex":
          if (flag("blessing", "Nightsoul’s Blessing") && !offField) dmg(0.15);
          break;
        case "Ocean-Hued Clam":
        case "Song of Days Past":
        case "Maiden Beloved":
          utility.healing = 0.15;
          break;
        case "Long Night's Oath":
          if (plunge) dmg(0.25);
          break;
        case "Retracing Bolide":
          utility.shield = 0.35;
          break;
        case "Lavawalker":
          utility["Pyro RES"] = 0.4;
          break;
        case "Thundersoother":
          utility["Electro RES"] = 0.4;
          break;
        case "Tiny Miracle":
          utility["All elemental RES"] = 0.2;
          break;
        case "Traveling Doctor":
          utility.incomingHealing = 0.2;
          break;
        default:
          throw Error("Missing pair " + name);
      }
    return result;
  }
  if (
    ally &&
    ![
      "Noblesse Oblige",
      "Viridescent Venerer",
      "Scroll of the Hero of Cinder City",
      "Tenacity of the Millelith",
      "Deepwood Memories",
      "Silken Moon's Serenade",
      "Night of the Sky's Unveiling",
      "Heart of the Furnace",
      "Song of Days Past",
      "Celestial Gift",
      "Instructor",
      "The Exile",
      "Archaic Petra",
      "Maiden Beloved",
      "Scholar",
    ].includes(name)
  )
    return result;
  switch (name) {
    case "Noblesse Oblige":
      if (age("Burst casts") < 12) stats.atkPct = 0.2;
      break;
    case "Viridescent Venerer":
      if (!ally) {
        reactionBonuses.Swirl = 0.6;
        special["Stellar Swirl"] = 0.2;
      }
      {
        const swirl = age("On-field Swirls of hit element"),
          stellar = age("On-field Stellar Swirls", "stellar");
        if (
          ["Pyro", "Hydro", "Electro", "Cryo"].includes(e) &&
          (swirl < 10 || (e === "Cryo" && stellar < 10))
        )
          modifiers.resReduction = 0.4;
      }
      break;
    case "Emblem of Severed Fate":
      if (burst) dmg(Math.min(0.75, (c.er ?? 1) * 0.25));
      break;
    case "Scroll of the Hero of Cinder City": {
      const a = age("Reactions involving owner and hit elements"),
        b = age("Same during Nightsoul’s Blessing", "blessing");
      if (elemental)
        dmg((Math.min(a, b) < 15 ? 0.12 : 0) + (b < 20 ? 0.28 : 0));
      break;
    }
    case "Tenacity of the Millelith":
      if (age("Skill hits", "trigger", 0.5) < 3) {
        stats.atkPct = 0.2;
        utility.shield = 0.3;
      }
      break;
    case "Deepwood Memories":
      if (age("Skill or burst hits") < 8 && e === "Dendro")
        modifiers.resReduction = 0.3;
      break;
    case "A Day Carved From Rising Winds":
      if (age("Normal, charged, skill or burst hits") < 6) {
        stats.atkPct = 0.25;
        if (flag("witch", "Witch’s Homework complete")) stats.critRate = 0.2;
      }
      break;
    case "Husk of Opulent Dreams": {
      const hits = events("trigger", "On-field Geo hits", 0.3);
      const ticks = events("ticks", "Off-field 3s ticks", 3);
      let n = 0,
        last = Infinity;
      for (const t of [...hits, ...ticks].sort((a, b) => b - a)) {
        n = Math.min(4, 1 + Math.max(0, n - Math.floor((last - t) / 6)));
        last = t;
      }
      n = Math.max(0, n - Math.floor(last / 6));
      stats.defPct = 0.06 * n;
      if (e === "Geo") dmg(0.06 * n);
      break;
    }
    case "Golden Troupe":
      if (skill)
        dmg(0.25 + (offField || age("Swaps onto field") < 2 ? 0.25 : 0));
      break;
    case "Blizzard Strayer":
      stats.critRate = flag("frozen", "Frozen target")
        ? 0.4
        : c.aura === "Cryo"
          ? 0.2
          : 0;
      break;
    case "Flower of Paradise Lost": {
      const n = stacks("Bloom, Hyperbloom, Lunar-Bloom or Burgeon", 10, 4, 1);
      reactionBonuses.Bloom =
        reactionBonuses.Hyperbloom =
        reactionBonuses.Burgeon =
          0.4 + 0.1 * n;
      special["Lunar-Bloom"] = 0.1 + 0.025 * n;
      break;
    }
    case "Disenchantment in Deep Shadow":
      reactionBonuses.Superconduct = 0.8;
      special["Stellar-Conduct"] = 0.4;
      if (flag("conduct", "Superconduct or Stellar-Conduct on target"))
        stats.critRate = 0.16;
      break;
    case "Obsidian Codex":
      if (age("On-field Nightsoul point consumption", "trigger", 1) < 6)
        stats.critRate = 0.4;
      break;
    case "Marechaussee Hunter":
      stats.critRate = 0.12 * stacks("On-field HP changes", 5, 3);
      break;
    case "Crimson Witch of Flames":
      if (e === "Pyro")
        dmg(0.075 * refreshed(events("cast", "Other skill casts"), 10, 3));
      reactionBonuses.Melt = reactionBonuses.Vaporize = 0.15;
      reactionBonuses.Overloaded =
        reactionBonuses.Burning =
        reactionBonuses.Burgeon =
          0.4;
      break;
    case "Silken Moon's Serenade":
    case "Night of the Sky's Unveiling": {
      const devotion = name === "Silken Moon's Serenade";
      const active = devotion
        ? age("Elemental damage dealt") < 8
        : age("Party Lunar reactions while wearer on field") < 4;
      const asc = flag("ascendant", "Ascendant Gleam");
      if (active && devotion) stats.em = asc ? 120 : 60;
      if (active && !devotion && !ally) stats.critRate = asc ? 0.3 : 0.15;
      special.Lunar =
        0.1 *
        (Number(active) +
          Number(flag("other", "Other distinct Gleaming Moon active")));
      break;
    }
    case "Nighttime Whispers in the Echoing Woods":
      if (cast() < 10 && e === "Geo")
        dmg(
          flag("shield", "Crystallize shield") ||
            age("Shard shield loss", "loss") < 1
            ? 0.5
            : 0.2,
        );
      break;
    case "Gilded Dreams":
      if (age("Reactions", "trigger", 8) < 8) {
        const party = Math.floor(value("party", "Teammates", 3, 3)),
          same = Math.min(
            party,
            Math.floor(value("same", "Matching teammates", 0, 3)),
          );
        stats.atkPct = 0.14 * same;
        stats.em = 50 * (party - same);
      }
      break;
    case "Wanderer's Troupe":
      if (charged && ["bow", "catalyst"].includes(c.weapon ?? "")) dmg(0.35);
      break;
    case "Aubade of Morningstar and Moon":
      if (offField || age("Swaps onto field") < 3)
        special.Lunar = flag("ascendant", "Ascendant Gleam") ? 0.6 : 0.2;
      break;
    case "Heart of the Furnace":
      if (age("Stellar Glimmer triggers or damage") < 12) {
        if (!ally) stats.atkPct = 0.12;
        special["Stellar Glimmer"] = 0.5;
      }
      break;
    case "Pale Flame": {
      const hits = events("trigger", "Skill hits", 0.3);
      const n = refreshed(hits, 7, 2);
      if (n) {
        stats.atkPct = 0.09 * n;
        if (n === 2 && e === "Physical") dmg(0.25);
      }
      break;
    }
    case "Fragment of Harmonic Whimsy":
      dmg(0.18 * stacks("Bond of Life changes", 6, 3));
      break;
    case "Shimenawa's Reminiscence": {
      const energy = value("energy", "Energy at current cast", 0);
      const previous = events("trigger", "Earlier skill casts with ≥15 energy");
      const triggers = accepted(
        c.skillAge !== undefined && energy >= 15
          ? [...previous, c.skillAge]
          : previous,
        10,
      );
      if ((triggers.at(-1) ?? Infinity) < 10) {
        utility.energy = -15;
        if (basic) dmg(0.5);
      }
      break;
    }
    case "Ocean-Hued Clam": {
      const t = age("Foam starts", "trigger", 3.5);
      const healing = value("healing", "Healing including overflow");
      const res =
        (value("res", "Enemy Physical RES (%)", 10) -
          value("shred", "Physical RES reduction (%)")) /
        100;
      if (t >= 3 && t < 3.5)
        utility.foamDamage =
          0.9 * Math.min(30000, healing) * resistanceMultiplier(res);
      break;
    }
    case "Song of Days Past": {
      const t =
          events("trigger", "Yearning starts", 6)
            .filter((t) => t >= 6)
            .at(-1) ?? Infinity,
        heal = value("healing", "Recorded healing including overflow");
      const used = value("used", "Prior hits consuming Waves", 0, 5);
      if (
        t >= 6 &&
        t < 16 &&
        used < 5 &&
        !offField &&
        (basic || skill || burst)
      )
        modifiers.flatBonus = 0.08 * Math.min(15000, heal);
      break;
    }
    case "Thundering Fury":
      reactionBonuses.Overloaded =
        reactionBonuses["Electro-Charged"] =
        reactionBonuses.Superconduct =
        reactionBonuses.Hyperbloom =
          0.4;
      reactionBonuses.Aggravate = 0.2;
      special["Lunar-Charged"] = special["Stellar-Conduct"] = 0.2;
      utility.cooldownReduction = events(
        "trigger",
        "On-field boosted reactions or Quicken",
        0.8,
      ).length;
      break;
    case "Desert Pavilion Chronicle":
      if (age("Charged hits") < 15) {
        utility.normalSpeed = 0.1;
        if (basic) dmg(0.4);
      }
      break;
    case "Echoes of an Offering":
      if (normal) {
        utility.chance = Math.min(
          1,
          0.36 +
            0.2 *
              Math.floor(value("misses", "Failed rolls since last proc", 0, 4)),
        );
        const prev = age("Previous Valley Rite procs", "trigger", 0.2);
        if (prev < 0.2) utility.chance = 0;
        if (
          prev < 0.05 ||
          (prev >= 0.2 &&
            (utility.chance === 1 ||
              flag("proc", "Valley Rite succeeds on this hit")))
        )
          result.flatAtk = 0.7;
      }
      break;
    case "Long Night's Oath": {
      const p = events("plunge", "Plunge hits", 1),
        ch = events("charged", "Charged hits", 1),
        s = events("skill", "Skill hits", 1);
      if (plunge)
        dmg(
          0.15 *
            Math.min(
              5,
              [...p, ...ch, ...ch, ...s, ...s].filter((t) => t < 6).length,
            ),
        );
      break;
    }
    case "Nymph's Dream": {
      const n = Math.min(
        3,
        ["normal", "charged", "plunge", "skill", "burst"].filter(
          (type) => age(type + " hits", type) < 8,
        ).length,
      );
      stats.atkPct = [0, 0.07, 0.16, 0.25][n];
      if (e === "Hydro") dmg([0, 0.04, 0.09, 0.15][n]);
      break;
    }
    case "Vermillion Hereafter": {
      const t = age("Burst casts since last swap");
      if (!offField && t < 16)
        stats.atkPct =
          0.08 +
          0.1 *
            Math.min(
              4,
              accepted(
                events("loss", "HP decreases").filter((x) => x <= t),
                0.8,
              ).length,
            );
      break;
    }
    case "Celestial Gift":
      if (
        flag("witch", "Witch’s Homework complete") &&
        cast() < 20 &&
        e === c.ownerElement &&
        elemental
      )
        dmg(0.2);
      break;
    case "Scarlet Proof":
      if (age("Stellar Swirls") < 10) {
        stats.critRate = 0.16;
        special["Stellar Swirl"] = 0.4;
      }
      break;
    case "Unfinished Reverie": {
      const start = flag(
        "rested",
        "Out of combat for at least 3s before this window",
      )
        ? 50
        : value("initial", "Starting DMG bonus (%)", 0, 50);
      const burning = flag("burn", "Burning enemy nearby"),
        t = value("seconds", "Seconds in current combat state");
      dmg(
        Math.min(
          0.5,
          Math.max(
            0,
            start / 100 +
              0.1 * (burning ? Math.floor(t) : -Math.max(0, Math.floor(t) - 6)),
          ),
        ),
      );
      break;
    }
    case "Finale of the Deep Galleries":
      if (
        flag("zero", "Zero energy") &&
        (normal || burst) &&
        age(normal ? "Burst damage" : "Normal damage") >= 6
      )
        dmg(0.6);
      break;
    case "Gladiator's Finale":
      if (normal && ["sword", "claymore", "polearm"].includes(c.weapon ?? ""))
        dmg(0.35);
      break;
    case "Instructor":
      if (age("On-field reactions on enemies") < 8) stats.em = 120;
      break;
    case "The Exile":
      if (ally)
        utility.energy = events("trigger", "Burst casts").reduce(
          (n, t, i, a) =>
            n + 2 * Math.min(3, Math.floor((t - (a[i + 1] ?? 0)) / 2)),
          0,
        );
      break;
    case "Martial Artist":
    case "Heart of Depth":
      if (cast() < (name === "Martial Artist" ? 8 : 15) && (normal || charged))
        dmg(name === "Martial Artist" ? 0.25 : 0.3);
      break;
    case "Vourukasha's Glow":
      if (skill || burst) dmg(0.1 + 0.08 * stacks("Damage taken", 5, 5));
      break;
    case "Archaic Petra":
      if (
        age("Latest shard or Lunar-Crystallize") < 10 &&
        flag("matches", "Latest selected element matches hit") &&
        elemental
      )
        dmg(0.35);
      break;
    case "Gambler":
      utility.skillResets = events("trigger", "Defeats", 15).length;
      break;
    case "Retracing Bolide":
      if (flag("shield", "Shielded") && (normal || charged)) dmg(0.4);
      break;
    case "Defender's Will":
      if (flag("matches", "Incoming element represented in party") && elemental)
        utility[e + " RES"] = 0.3;
      break;
    case "Bloodstained Chivalry":
      if (age("Defeats") < 10 && charged) {
        dmg(0.5);
        utility.staminaCost = -1;
      }
      break;
    case "Maiden Beloved":
      if (Math.min(cast(), age("Burst casts")) < 10)
        utility.incomingHealing = 0.2;
      break;
    case "Lavawalker":
      if (
        c.aura === "Pyro" ||
        ((!c.aura || c.aura === "None") && flag("pyro", "Pyro aura"))
      )
        dmg(0.35);
      break;
    case "Thundersoother":
      if (c.aura === "Electro") dmg(0.35);
      break;
    case "Berserker":
      if ((c.hp ?? 1) < 0.7) stats.critRate = 0.24;
      break;
    case "Brave Heart":
      if (value("hp", "Enemy HP (%)", 0, 100) > 50) dmg(0.3);
      break;
    case "Resolution of Sojourner":
      if (charged) stats.critRate = 0.3;
      break;
    case "Scholar":
      if (["bow", "catalyst"].includes(c.weapon ?? ""))
        utility.energy =
          3 * events("trigger", "Particle or orb pickups", 3).length;
      break;
    case "Tiny Miracle":
      if (
        age("Matching elemental damage taken", "trigger", 10) < 10 &&
        elemental
      )
        utility[e + " RES"] = 0.3;
      break;
    case "Adventurer":
      utility.healFraction =
        0.06 *
        Math.min(
          5,
          Math.floor(events("trigger", "Chest openings").at(-1) ?? 0),
        );
      break;
    case "Lucky Dog":
      utility.healingPoints = 300 * events("trigger", "Mora pickups").length;
      break;
    case "Traveling Doctor":
      utility.healFraction = 0.2 * events("trigger", "Burst casts").length;
      break;
    default:
      throw Error("Missing four-piece " + name);
  }
  return result;
}
