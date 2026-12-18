import data from "../data/generated/polearms.json";
import type { StatSource, Conversion } from "./stats";
import type { Conditions, Field } from "./setEffects";
export const polearms = data.items.map((item) => ({
  ...item,
  levels: data.curves[item.level].map((level, i) => ({
    level: level!,
    ascension: data.curves[item.ascension][i]!,
    base_atk: data.curves[item.attack][i]!,
    substat_value: data.curves[item.secondary][i],
  })),
}));
type Stat = Omit<StatSource, "source">;
const types: Record<string, keyof Stat> = {
  CRITICAL: "critRate",
  CRITICAL_HURT: "critDamage",
  HP_PERCENT: "hpPct",
  ATTACK_PERCENT: "atkPct",
  DEFENSE_PERCENT: "defPct",
  ELEMENT_MASTERY: "em",
  CHARGE_EFFICIENCY: "er",
};
export type WeaponContext = {
  kind: "normal" | "charged" | "plunge" | "skill" | "burst" | "proc";
  element: string;
  ownerElement?: string;
  hp?: number;
  aura?: string;
  skillAge?: number;
  offField?: boolean;
  baseAtk: number;
};
function cooldown(ages: number[], seconds: number) {
  let last = Infinity;
  return [...ages]
    .sort((a, b) => b - a)
    .filter((t) => {
      if (last - t + 1e-9 < seconds) return false;
      last = t;
      return true;
    });
}
export type WeaponRecord = {
  slug: string;
  name: string;
  weapon_type: string;
  passive_name: string | null;
  substat_type: string | null;
  levels: {
    base_atk: number;
    level: number;
    ascension: number;
    substat_value: number | null;
  }[];
  ranks: {
    rank: number;
    description: string;
    values: number[];
    tables: number[][];
  }[];
};
export function weaponEffect(
  slug: string,
  rank: number,
  index: number,
  c: WeaponContext,
  input: Conditions = {},
  catalog: readonly WeaponRecord[] = polearms,
) {
  if (
    !Number.isFinite(c.baseAtk) ||
    c.baseAtk < 0 ||
    (c.skillAge !== undefined &&
      (!Number.isFinite(c.skillAge) || c.skillAge < 0)) ||
    (c.hp !== undefined && (!Number.isFinite(c.hp) || c.hp < 0 || c.hp > 1))
  )
    throw RangeError("Invalid weapon context");
  const weapon = catalog.find((w) => w.slug === slug);
  if (!weapon) throw RangeError("Unknown weapon");
  const level = weapon.levels[index],
    refinement = weapon.ranks[rank - 1];
  if (
    !level ||
    !Number.isInteger(rank) ||
    (!refinement && (rank !== 1 || weapon.ranks.length))
  )
    throw RangeError("Invalid level or refinement");
  const [a, b, d] = refinement?.values ?? [];
  const stats: Stat = {},
    fields: Field[] = [],
    utility: Record<string, number> = {},
    special: Record<string, number> = {};
  let bonus = 0,
    proc = 0,
    chance = 1,
    conversion: Conversion | undefined;
  const key = weapon.substat_type?.replace("FIGHT_PROP_", "");
  const physical = key === "PHYSICAL_ADD_HURT" ? (level.substat_value ?? 0) : 0;
  if (key && types[key]) stats[types[key]] = level.substat_value ?? 0;
  const normal = c.kind === "normal",
    basic = normal || c.kind === "charged",
    skill = c.kind === "skill",
    burst = c.kind === "burst",
    elemental = c.element !== "Physical";
  const read = (f: Field) => {
    fields.push(f);
    const v = input[f.key] ?? [];
    if (
      (f.type !== "ages" && v.length > 1) ||
      v.some(
        (x) =>
          !Number.isFinite(x) ||
          x < 0 ||
          x > (f.max ?? 1e6) ||
          (f.type === "flag" && !Number.isInteger(x)),
      )
    )
      throw RangeError(f.label);
    return v;
  };
  function value(key: string, label: string, initial = 0, max?: number) {
    return read({ key, label, type: "value", initial, max })[0] ?? initial;
  }
  function flag(key: string, label: string) {
    return read({ key, label, type: "flag", max: 1 })[0] === 1;
  }
  function history(label: string, key = "hits", cd = 0) {
    const ages = read({ key, label, type: "ages" });
    return cooldown(
      key === "cast" && c.skillAge !== undefined ? [...ages, c.skillAge] : ages,
      cd,
    );
  }
  function age(label: string, key = "hits") {
    return history(label, key).at(-1) ?? Infinity;
  }
  function casts(cd = 0) {
    return history("Other skill casts", "cast", cd);
  }
  function cast() {
    return casts().at(-1) ?? Infinity;
  }
  function ult() {
    return age("Burst casts", "burst");
  }
  function stacks(times: number[], duration: number, max: number) {
    let count = 0,
      last = Infinity;
    for (const t of times) {
      count = last - t >= duration ? 1 : Math.min(max, count + 1);
      last = t;
    }
    return last < duration ? count : 0;
  }
  const add = (stat: keyof Stat, n: number) => {
    stats[stat] = (stats[stat] ?? 0) + n;
  };
  const convert = (from: Conversion["from"], rate: number) => {
    conversion = { from, to: "atk", rate, source: weapon.name };
  };
  const [, , , e, f] = refinement?.values ?? [];
  const charged = c.kind === "charged",
    plunge = c.kind === "plunge",
    attack = basic || plunge,
    ability = skill || burst;
  const own = elemental && (!c.ownerElement || c.ownerElement === c.element);
  const hp = c.hp ?? 1;
  const team: Record<string, number> = {},
    specialCrit: Record<string, number> = {};
  let procStat: "hp" | "atk" = "atk",
    procHits = 1,
    guaranteedCrit = false;
  type Scale = {
    from: "atk" | "hp" | "em" | "def";
    rate: number;
    cap?: number;
    threshold?: number;
  };
  let flat: Scale | undefined,
    scaledBonus: Scale | undefined,
    scaledTeam: Scale | undefined;
  function table(position: number, n: number) {
    if (n === 0) return 0;
    const v = refinement.tables?.[position]?.[n - 1];
    if (v === undefined) throw RangeError("Invalid refinement tier");
    return v;
  }
  function count(k: string, label: string, max: number, initial = 0) {
    const v = value(k, label, initial, max);
    if (!Number.isInteger(v)) throw RangeError(label);
    return v;
  }
  function party() {
    const same = count("same", "Other members sharing wielder element", 3);
    return [same, count("different", "Other elements", 3 - same)];
  }
  function latest(times: number[]) {
    return times.at(-1) ?? Infinity;
  }
  function recent(label: string, cd = 0, key = "hits") {
    return latest(history(label, key, cd));
  }
  function stack(
    label: string,
    duration: number,
    cap: number,
    cd = 0,
    key = "hits",
  ) {
    return stacks(history(label, key, cd), duration, cap);
  }
  function triggers(cd = 0) {
    return cooldown([...casts(), ...history("Burst casts", "burst")], cd);
  }
  function ready(cd: number) {
    return age("Earlier successful procs", "proc") >= cd;
  }
  function marked() {
    return flag("weak", "Weak point hit");
  }
  function shield() {
    return flag("shield", "Protected by shield");
  }
  function rite() {
    return flag("rite", "Hexerei Secret Rite");
  }
  function asc() {
    return flag("ascendant", "Ascendant Gleam");
  }
  function stellar() {
    return flag("radiance", "Stellar Radiance");
  }
  function notFull() {
    return flag("partial", "Energy below maximum");
  }
  function onscreen() {
    return !c.offField && !flag("swapped", "Swapped out during effect");
  }
  function group(times: number[], required: number, lock: number) {
    let n = 0,
      last = Infinity;
    for (const t of times) {
      if (last - t < lock) continue;
      if (++n === required) {
        last = t;
        n = 0;
      }
    }
    return last;
  }
  function fullTriggers(times: number[], duration: number, max: number) {
    let n = 0,
      last = Infinity;
    return times.filter((t) => {
      n = last - t >= duration ? 1 : n + 1;
      last = t;
      return n >= max;
    });
  }
  function steps(
    events: { t: number; amount: number }[],
    max: number,
    start = 0,
  ) {
    return events
      .sort((x, y) => y.t - x.t)
      .reduce((n, x) => Math.min(max, Math.max(0, n + x.amount)), start);
  }
  function procIf(ok: boolean, cd: number, ratio: number, probability = 1) {
    if (ok && ready(cd)) {
      proc = ratio;
      chance = probability;
    }
  }
  function movement() {
    const elegy = slug === "elegyfortheend",
      freedom = slug === "freedomsworn";
    if (elegy) add("em", a);
    else if (freedom) bonus = a;
    else add("atkPct", a);
    const times = history(
      elegy
        ? "Skill or burst hits"
        : freedom
          ? "Reactions"
          : "Normal or charged hits",
      "hits",
      elegy ? 0.2 : freedom ? 0.5 : 0.3,
    );
    if (group(times, freedom ? 2 : 4, 20) < 12) {
      team.atkPct = d;
      add("atkPct", d);
      if (elegy) {
        team.em = b;
        add("em", b);
      } else if (freedom) {
        team.attackBonus = b;
        if (attack) bonus += b;
      } else team.normalSpeed = utility.normalSpeed = b;
    }
  }
  function emblem() {
    const mist = slug === "mistsplitterreforged";
    const n =
      Number(age(mist ? "Elemental normal hits" : "Normal hits") < 5) +
      Number((mist ? ult() : cast()) < 10) +
      Number(notFull());
    if (mist) {
      if (elemental) bonus = a + (own ? table(1, n) : 0);
    } else {
      add("atkPct", a);
      if (normal) bonus = table(1, n);
    }
  }

  switch (slug) {
    case "alleyhunter":
      bonus = Math.max(
        0,
        Math.min(
          b,
          a * Math.floor(value("away", "Previous off-field seconds")),
        ) -
          d *
            Math.max(
              0,
              Math.floor(value("active", "Seconds back on field")) - 4,
            ),
      );
      break;
    case "amosbow":
      if (basic)
        bonus =
          a +
          b *
            Math.min(
              5,
              Math.floor(value("flight", "Arrow flight seconds") * 10),
            );
      break;
    case "aquasimulacra":
      add("hpPct", a);
      if (flag("near", "Enemy nearby")) bonus = b;
      break;
    case "astralvulturescrimsonplumage":
      if (age("Swirl or Stellar Swirl") < 12) add("atkPct", a);
      if (charged || burst)
        bonus = table(
          charged ? 1 : 2,
          Math.min(2, count("different", "Different element teammates", 3)),
        );
      break;
    case "breezebornerefrain":
      add("er", a);
      if (group(history("Skill or burst hits", "hits", 0.03), 3, 12) < 12)
        team["Stellar Glimmer"] = special["Stellar Glimmer"] = b;
      break;
    case "chainbreaker": {
      const n = count("members", "Natlan or different element members", 4);
      add("atkPct", a * n);
      if (n >= 3) add("em", b);
      break;
    }
    case "cloudforged":
      add("em", a * stack("Energy decreases", 18, 2));
      break;
    case "compoundbow": {
      const n = stack("Normal or charged hits", 6, 4, 0.3);
      add("atkPct", a * n);
      utility.normalSpeed = b * n;
      break;
    }
    case "covenantoffrostandsnow":
      if (cast() < 12) add("em", a);
      break;
    case "elegyfortheend":
    case "songofbrokenpines":
    case "freedomsworn":
      movement();
      break;
    case "endoftheline": {
      const t = latest(casts(12)),
        used = history("Earlier Flowrider hits", "proc", 2).filter(
          (x) => x <= t,
        );
      if (t < 15 && used.length < 3 && latest(used) >= 2) proc = a;
      break;
    }
    case "fadingtwilight":
      bonus = table(0, 1 + (history("Attack hits", "hits", 7).length % 3));
      break;
    case "flowerwreathedfeathers":
      utility.glidingStamina = -0.15;
      if (charged && value("elapsed", "Seconds since leaving aim") < 10)
        bonus = a * Math.min(6, Math.floor(value("aim", "Seconds aiming") * 2));
      break;
    case "goldenfrostboundoath":
      add("defPct", a);
      if (age("Skill or Lunar-Crystallize hits") < 6) {
        if (c.element === "Geo") bonus = b;
        special["Lunar-Crystallize"] = d;
        if (flag("drift", "Moondrift nearby")) {
          team.Geo = e;
          team["Lunar-Crystallize"] = f;
        }
      }
      break;
    case "hamayumi":
      bonus =
        (normal ? a : charged ? b : 0) * (flag("full", "Full energy") ? 2 : 1);
      break;
    case "hunterspath":
      if (elemental) bonus = a;
      if (
        charged &&
        recent("Charged hits", 12) < 10 &&
        count("used", "Charges consumed", 12) < 12
      )
        flat = { from: "em", rate: b };
      break;
    case "ibispiercer":
      add("em", a * stack("Charged hits", 6, 2, 0.5));
      break;
    case "jadevista": {
      const [s, t] = party();
      add("em", a * s);
      add("atkPct", b * t);
      break;
    }
    case "kingssquire": {
      const t = latest(triggers(20));
      const end = Math.min(
        12,
        value("swap", "Seconds from activation to swap", 12),
      );
      if (t < end) add("em", a);
      else if (t === end) proc = b;
      break;
    }
    case "messenger":
      if (charged && marked() && ready(10)) {
        proc = a;
        guaranteedCrit = true;
      }
      break;
    case "mitternachtswaltz":
      if (skill && age("Normal hits") < 5) bonus = a;
      if (normal && age("Skill hits") < 5) bonus = b;
      break;
    case "polarstar": {
      if (ability) bonus = a;
      const n = ["normal", "charged", "skill", "burst"].filter(
        (k) => age(k + " hits", k) < 12,
      ).length;
      add("atkPct", table(1, n));
      break;
    }
    case "predator":
      if (flag("ps", "PlayStation")) {
        if (basic) bonus = 0.1 * stack("Cryo hits", 6, 2);
        if (flag("aloy", "Aloy")) add("atk", 66);
      }
      break;
    case "prototypecrescent":
      if (age("Charged weak point hits") < 10) {
        utility.movementSpeed = 0.1;
        add("atkPct", a);
      }
      break;
    case "rainbowserpentsrainbow":
      if (age("Off-field hits") < 8) add("atkPct", a);
      break;
    case "recurvebow":
    case "whiteirongreatsword":
      utility.healFraction = a * history("Defeats").length;
      break;
    case "rust":
      bonus = normal ? a : charged ? -0.1 : 0;
      break;
    case "sacrificialbow":
    case "sacrificialfragments":
    case "sacrificialgreatsword":
    case "sacrificialsword":
      {
        const resets = history("Successful on-field skill resets", "hits", b);
        utility.skillResets = resets.length;
        utility.resetChance =
          skill && !c.offField && latest(resets) >= b ? a : 0;
      }
      break;
    case "scionoftheblazingsun":
      if (charged) {
        if (age("Previous Sunfire Arrow on target", "proc") < 10) bonus = b;
        else proc = a;
      }
      break;
    case "sequenceofsolitude":
    case "ashgravendrinkinghorn":
      procStat = "hp";
      procIf(true, 15, a);
      break;
    case "sharpshootersoath":
      if (marked()) bonus = a;
      break;
    case "silvershowerheartstrings": {
      // Each trigger creates a half-open interval. A three-way overlap
      // grants CRIT through four seconds after the first stack expires.
      const windows = [
        casts(),
        history("Bond increases", "bond"),
        history("Healing", "heal"),
      ].map((times, i) =>
        times.map((t) => ({ start: t, end: t - (i === 2 ? 20 : 25) })),
      );
      const live = (t: number) =>
        windows.filter((list) => list.some((x) => x.start >= t && x.end < t))
          .length;
      add("hpPct", table(0, live(0)));
      if (
        burst &&
        (live(0) === 3 ||
          windows
            .flat()
            .some(
              ({ end }) =>
                end >= 0 &&
                end < 4 &&
                windows.every((list) =>
                  list.some((x) => x.start > end && x.end <= end),
                ),
            ))
      )
        add("critRate", b);
      break;
    }
    case "skywardharp":
      add("critDamage", a);
      procIf(true, d, 1.25, b);
      break;
    case "slingshot":
      if (basic) bonus = value("flight", "Flight seconds") <= 0.3 ? a : -0.1;
      break;
    case "snarehook":
    case "masterkey":
    case "serenityscall":
      if (age("Reactions") < 12)
        add(slug === "serenityscall" ? "hpPct" : "em", a + (asc() ? b : 0));
      break;
    case "songofstillness":
      if (age("Healing received") < 8) bonus = a;
      break;
    case "thedaybreakchronicles": {
      if (normal || ability) {
        const time = value("time", "Seconds since entering combat", 0, 3600);
        const all = rite();
        const hits = ["normal", "skill", "burst"]
          .filter((k) => all || k === c.kind)
          .flatMap((k) => history(k + " hits", k, 0.1))
          .filter((t) => t <= time)
          .map((t) => ({ t, amount: all ? f : d }));
        const ticks = Array.from({ length: Math.floor(time) }, (_, i) => ({
          t: time - i - 1,
          amount: -b,
        }));
        bonus = steps(
          [...ticks, ...hits],
          e,
          flag("rested", "Started after 3s out of combat") ? a : 0,
        );
      }
      break;
    }
    case "thefirstgreatmagic": {
      const [s, t] = party();
      if (charged) bonus = a;
      add("atkPct", table(1, Math.min(3, 1 + s)));
      utility.movementSpeed = table(2, t);
      break;
    }
    case "thestringless":
      if (ability) bonus = a;
      break;
    case "theviridescenthunt":
      procIf(basic, b, a, 0.5);
      procHits = 8;
      utility.interval = 0.5;
      break;
    case "thunderingpulse":
    case "mistsplitterreforged":
      emblem();
      break;
    case "windblumeode":
      if (cast() < 6) add("atkPct", a);
      break;
    case "angelosheptades": {
      add("atkPct", a);
      const shields = history("Shields created");
      if (latest(shields) < 20) {
        scaledTeam = { from: "atk", rate: b / 1000, cap: d };
        const factor = !c.offField
          ? 1
          : rite() && flag("hex", "Hexerei character")
            ? 0.5
            : 0;
        scaledBonus = {
          from: "atk",
          rate: (b * factor) / 1000,
          cap: d * factor,
        };
      }
      utility.energy =
        e *
        cooldown(
          [...shields, ...history("Out of combat chest openings", "chests")],
          14,
        ).length;
      break;
    }
    case "athousandfloatingdreams": {
      const [s, t] = party();
      add("em", a * s);
      if (own) bonus = b * t;
      team.em = d;
      break;
    }
    case "balladoftheboundlessblue":
      bonus =
        (normal ? a : charged ? b : 0) *
        stack("Normal or charged hits", 6, 3, 0.3);
      break;
    case "blackmarrowlantern":
      special.Bloom = a;
      special["Lunar-Bloom"] = b + (asc() ? d : 0);
      break;
    case "cashflowsupervision": {
      add("atkPct", a);
      const n = stack("HP changes", 4, 3, 0.3);
      bonus = n * (normal ? b : charged ? d : 0);
      special["Stellar-Conduct"] = n * e;
      if (n === 3) utility.attackSpeed = f;
      break;
    }
    case "clashofkings": {
      const t = latest(casts(12));
      if (
        t < 6 ||
        (t < 12 && history("Charged hits").some((x) => x <= t && t - x < 6))
      ) {
        add("atkPct", a);
        add("em", b);
      }
      break;
    }
    case "cranesechoingcall": {
      const ownHits = history("Own plunge hits");
      if (latest(ownHits) < 20) {
        team.plunge = a;
        if (plunge) bonus = a;
      }
      utility.energy =
        b *
        cooldown(
          [...ownHits, ...history("Other party plunge hits", "other")],
          0.7,
        ).length;
      break;
    }
    case "dawningfrost":
      if (age("Charged hits") < 10) add("em", a);
      if (age("Skill hits", "skill") < 10) add("em", b);
      break;
    case "dodocotales":
      if (charged && age("Normal hits") < 6) bonus = a;
      if (age("Charged hits", "charged") < 6) add("atkPct", b);
      break;
    case "echoesoftheheart":
    case "bladeofatonement":
    case "emberwell": {
      const st = age("Stellar reactions", "stellar") < 12;
      if (age("Other reactions") < 12 || st)
        add(slug === "emberwell" ? "atkPct" : "em", a);
      if (st) {
        if (slug === "bladeofatonement") add("atkPct", b);
        else special["Stellar Glimmer"] = b;
      }
      break;
    }
    case "emeraldorb":
    case "darkironsword":
      if (
        age(
          slug === "emeraldorb"
            ? "Eligible Hydro reactions"
            : "Eligible Electro reactions",
        ) < 12
      )
        add("atkPct", a);
      break;
    case "etherlightspindlelute":
      if (cast() < 20) add("em", a);
      break;
    case "everlastingmoonglow": {
      utility.healing = a;
      if (normal) flat = { from: "hp", rate: b };
      const bursts = history("Burst casts", "burst");
      utility.energy =
        0.6 *
        cooldown(
          history("Normal hits").filter((t) =>
            bursts.some((x) => x >= t && x - t < 12),
          ),
          0.1,
        ).length;
      break;
    }
    case "eyeofperception":
      procIf(basic, b, a, 0.5);
      utility.maxBounces = 4;
      break;
    case "flowingpurity":
    case "finaleofthedeep": {
      const sword = slug === "finaleofthedeep";
      const uses = casts(10);
      if (latest(uses) < 15) {
        if (sword) add("atkPct", a);
        else if (elemental) bonus = a;
      }
      utility.bondGranted = uses.length * (sword ? 0.25 : 0.24);
      const cleared = age("Bond cleared");
      if (cleared < 15 && uses.some((t) => t >= cleared)) {
        const amount = value("amount", "Bond HP cleared");
        if (sword) add("atk", Math.min(b, d * amount));
        else if (elemental) bonus += Math.min(d, (b * amount) / 1000);
      }
      break;
    }
    case "fruitoffulfillment": {
      let n = 0,
        last = Infinity;
      for (const t of history("Reactions", "hits", 0.3)) {
        n = Math.min(5, 1 + Math.max(0, n - Math.floor((last - t) / 6)));
        last = t;
      }
      n = Math.max(0, n - Math.floor(last / 6));
      add("em", a * n);
      add("atkPct", -0.05 * n);
      break;
    }
    case "hakushinring":
      if (age("Electro reactions involving hit element") < 6 && own)
        team.elemental = bonus = a;
      break;
    case "hymnofthemaelstrom": {
      utility.healing = a;
      const n = stack("Healing performed", 10, 3),
        mult = age("Party Frozen or Stellar Swirl", "freeze") < 5 ? 1.75 : 1;
      add("hpPct", b * n * mult);
      scaledTeam = {
        from: "hp",
        threshold: 40000,
        rate: (d * n * mult) / 1000,
        cap: e * mult,
      };
      if (!c.offField)
        conversion = {
          source: weapon.name,
          from: "hp",
          to: "atk",
          threshold: 40000,
          rate: scaledTeam.rate * c.baseAtk,
          cap: e * mult * c.baseAtk,
        };
      break;
    }
    case "jadefallssplendor": {
      const uses = cooldown(
        [...history("Burst casts", "burst"), ...history("Shields created")],
        0,
      );
      if (latest(uses) < 3 && own)
        scaledBonus = { from: "hp", rate: b / 1000, cap: d };
      utility.energy =
        a *
        cooldown(
          uses.filter((t) => t >= 2.5),
          2.5,
        ).length;
      break;
    }
    case "kagurasverity": {
      const n = stacks(casts(), 24, 3);
      bonus = (skill ? n * a : 0) + (n === 3 && elemental ? d : 0);
      special["Stellar-Conduct"] = b * n;
      break;
    }
    case "lostprayertothesacredwinds":
      utility.movementSpeed = 0.1;
      if (elemental)
        bonus =
          a *
          Math.min(
            4,
            Math.floor(value("combat", "On-field seconds in battle") / 4),
          );
      break;
    case "magicguide":
    case "rainslasher":
      if (c.aura === "Electro" || c.aura === "Hydro") bonus = a;
      break;
    case "mappamare":
      if (elemental) bonus = a * stack("Reactions", 10, 2);
      break;
    case "nightweaverslookingglass": {
      const x = age("Hydro or Dendro skill damage") < 4.5,
        y = age("Party Lunar-Bloom", "lunar") < 10;
      add("em", (x ? a : 0) + (y ? b : 0));
      if (x && y) {
        special.Bloom = team.Bloom = d;
        special.Hyperbloom =
          special.Burgeon =
          team.Hyperbloom =
          team.Burgeon =
            e;
        special["Lunar-Bloom"] = team["Lunar-Bloom"] = f;
      }
      break;
    }
    case "nocturnescurtaincall": {
      const hits = history("Lunar triggers or damage");
      const active = latest(hits) < 12;
      add("hpPct", a + (active ? d : 0));
      if (active) specialCrit.Lunar = e;
      utility.energy = cooldown(hits, 18).length * b;
      break;
    }
    case "oathsworneye":
      if (cast() < 10) add("er", a);
      break;
    case "otherworldlystory":
    case "travelershandysword":
      utility.healFraction = history("Particle or orb pickups").length * a;
      break;
    case "prototypeamber": {
      const n = history("Burst casts", "burst").reduce(
        (sum, t) => sum + Math.min(3, Math.floor(t / 2)),
        0,
      );
      utility.energy = n * a;
      team.healFraction = n * b;
      break;
    }
    case "reliquaryoftruth": {
      add("critRate", a);
      const x = cast() < 12,
        y = age("Lunar-Bloom damage") < 4;
      if (x) add("em", b * (y ? 1.5 : 1));
      if (y) add("critDamage", d * (x ? 1.5 : 1));
      break;
    }
    case "ringofyaxche":
      if (normal && cast() < 10)
        scaledBonus = { from: "hp", rate: a / 1000, cap: b };
      break;
    case "sacrificialjade":
      if (
        value("away", "Previous off-field seconds") > 5 &&
        value("active", "Seconds back on field") < 10
      ) {
        add("hpPct", a);
        add("em", b);
      }
      break;
    case "skywardatlas":
      if (elemental) bonus = a;
      procIf(normal, 30, b, 0.5);
      procHits = count("clouds", "Cloud hits on target", 6, 1);
      utility.duration = 15;
      break;
    case "solarpearl":
      if (ability && age("Normal hits") < 6) bonus = a;
      if (normal && age("Skill or burst hits") < 6) bonus = b;
      break;
    case "starcallerswatch":
      add("em", a);
      if (recent("Shields created", 14) < 15) {
        team.activeBonus = b;
        if (!c.offField) bonus = b;
      }
      break;
    case "starsealededict": {
      add("critDamage", a);
      const t = cast();
      if (t < 20) {
        const n = Math.min(
          3,
          history("Party reactions").filter((x) => x <= t).length,
        );
        add("em", b + d * n);
        if (stellar()) specialCrit["Stellar-Conduct"] = n * e;
      }
      break;
    }
    case "sunnymorningsleepin":
      if (age("Swirl or Stellar Swirl") < 6) add("em", a);
      if (age("Skill hits", "skill") < 9) add("em", b);
      if (age("Burst hits", "burstHits") < 30) add("em", d);
      break;
    case "surfsup": {
      add("hpPct", a);
      const t = latest(casts(15));
      if (normal && t < 14) {
        const changes = (label: string, key: string, amount: number) =>
          cooldown(
            history(label, key).filter((x) => x <= t),
            1.5,
          ).map((x) => ({ t: x, amount }));
        bonus =
          b *
          steps(
            [
              ...changes("Normal hits", "hits", -1),
              ...changes("Vaporize", "vape", 1),
            ],
            4,
            4,
          );
      }
      break;
    }
    case "thewidsith":
      if (recent("Field entries", 30) < 10) {
        const song = count("song", "Song 1 ATK, 2 elemental, 3 EM", 3, 1);
        if (song === 1) add("atkPct", a);
        if (song === 2 && elemental) bonus = b;
        if (song === 3) add("em", d);
      }
      break;
    case "thrillingtalesofdragonslayers":
      if (recent("Switches to recipient", 20) < 10) team.nextAtkPct = a;
      break;
    case "tomeoftheeternalflow": {
      add("hpPct", a);
      const hits = history("HP changes", "hits", 0.3);
      if (charged) bonus = b * stacks(hits, 4, 3);
      utility.energy = d * cooldown(fullTriggers(hits, 4, 3), 12).length;
      break;
    }
    case "tulaytullahsremembrance": {
      utility.normalSpeed = a;
      const t = cast();
      if (normal && t < 14 && onscreen())
        bonus = Math.min(
          e,
          b * Math.floor(t) +
            d *
              cooldown(
                history("Normal hits").filter((x) => x <= t),
                0.3,
              ).length,
        );
      break;
    }
    case "twinnephrite":
      if (age("Defeats") < 15) {
        add("atkPct", a);
        utility.movementSpeed = a;
      }
      break;
    case "vividnotions": {
      add("atkPct", a);
      if (plunge) {
        const impact =
          latest(history("Ground impacts", "impact").filter((t) => t >= 0.1)) -
          0.1;
        if (age("Plunge starts") < Math.min(15, impact)) add("critDamage", b);
        if (latest(triggers()) < Math.min(15, impact)) add("critDamage", d);
      }
      break;
    }
    case "wanderingevenstar":
    case "makhairaaquamarine":
    case "xiphosmoonlight":
      conversion = {
        source: weapon.name,
        from: "em",
        to: slug === "xiphosmoonlight" ? "er" : "atk",
        rate: a,
      };
      scaledTeam = { from: "em", rate: 0.3 * a };
      break;
    case "waveridingwhirl":
      utility.swimmingStamina = -0.15;
      if (latest(casts(15)) < 10)
        add(
          "hpPct",
          a + Math.min(d, b * count("hydro", "Hydro party members", 4)),
        );
      break;
    case "wineandsong":
      if (age("Normal hits") < 5) utility.sprintStamina = -a;
      if (age("Sprints", "sprint") < 5) add("atkPct", b);
      break;
    case "wintersheavyheart": {
      const x = count("cryo", "Cryo members", 4),
        y = count("electro", "Electro members", 4 - x);
      if (stellar()) {
        add("em", d * (x + y));
        special["Stellar Glimmer"] = e * (x + y);
      } else {
        add("em", a * x);
        add("atkPct", b * y);
      }
      break;
    }
    case "ateaspoonoftranscendence":
      add("atkPct", a);
      special["Stellar-Conduct"] = special["Stellar Swirl"] =
        b * stack("Charged hits", 5, 3, 0.2);
      break;
    case "athousandblazingsuns": {
      const t = latest(triggers(10)),
        blessing = flag("blessing", "Nightsoul’s Blessing"),
        mult = blessing ? 1.75 : 1;
      const paused = blessing
        ? value("paused", "Paused off-field seconds", 0, t)
        : 0;
      let duration = 6;
      for (const x of cooldown(
        history("Elemental normal or charged hits").filter((x) => x <= t),
        1,
      ))
        if (t - x - paused < duration) duration = Math.min(12, duration + 2);
      if (t - paused < duration) {
        add("critDamage", a * mult);
        add("atkPct", b * mult);
      }
      break;
    }
    case "beaconofthereedsea":
      if (age("Skill hits") < 8) add("atkPct", a);
      if (age("Damage taken", "damage") < 8) add("atkPct", b);
      if (!shield()) add("hpPct", d);
      break;
    case "bloodtaintedgreatsword":
    case "lionsroar":
      if (c.aura === "Pyro" || c.aura === "Electro") bonus = a;
      break;
    case "debateclub":
      procIf(basic && cast() < 15, 3, a);
      break;
    case "earthshaker":
      if (skill && age("Party Pyro reactions") < 8) bonus = a;
      break;
    case "fangofthemountainking":
      if (ability) {
        const n = history("Skill hits", "hits", 0.5).filter(
            (t) => t < 6,
          ).length,
          m = history("Burning or Burgeon", "burn", 2).filter(
            (t) => t < 6,
          ).length;
        bonus = a * Math.min(6, n + 3 * m);
      }
      break;
    case "ferrousshadow":
      if (charged && hp < a) {
        bonus = b;
        utility.interruptionResistance = 1;
      }
      break;
    case "flameforgedinsight": {
      const times = history(
        "Electro-Charged, Bloom, Crystallize or Lunar variants",
        "hits",
        15,
      );
      utility.energy = a * times.length;
      if (latest(times) < 15) add("em", b);
      break;
    }
    case "forestregalia":
    case "sapwoodblade": {
      const leaves = history("Dendro reactions", "hits", 20);
      if (
        history("Leaf pickups", "pickups").some(
          (t) => t < 12 && leaves.some((l) => l >= t && l - t < 10),
        )
      )
        add("em", a);
      break;
    }
    case "forgedbythegoldenmelody": {
      const seconds = value("time", "Seconds since first movement");
      function play(t: number) {
        const phase = Math.floor(t / 10) % 3;
        if (phase === 0) add("atkPct", a);
        if (phase === 1) add("em", b);
        if (phase === 2)
          special["Stellar Glimmer"] = (special["Stellar Glimmer"] ?? 0) + d;
      }
      play(seconds);
      const t = recent("Stellar reactions", 12);
      if (t < 12 && t <= seconds) play(seconds - t);
      break;
    }
    case "fruitfulhook":
      if (plunge) add("critRate", a);
      if (attack && age("Plunge hits") < 10) bonus = b;
      break;
    case "gestofthemightywolf": {
      utility.attackSpeed = 0.1;
      const doubles = [...casts(), ...history("Charged starts", "charged")];
      const times = cooldown([...doubles, ...history("Normal hits")], 0.01);
      const n = stacks(
        times.flatMap((t) => (doubles.includes(t) ? [t, t] : [t])),
        4,
        4,
      );
      bonus = n * a;
      if (rite()) add("critDamage", b * n);
      break;
    }
    case "luxurioussealord":
      if (burst) {
        bonus = a;
        procIf(true, 15, b);
      }
      break;
    case "mailedflower":
      if (age("Skill hits or reactions") < 8) {
        add("atkPct", a);
        add("em", b);
      }
      break;
    case "portablepowersaw":
    case "thedockhandsassistant": {
      let last = Infinity;
      const heals = history("Healing given or received");
      utility.energy = 0;
      for (const t of triggers()) {
        const n = Math.min(
          3,
          heals.filter((x) => x >= t && x < last && x - t < 30).length,
        );
        if (n && last - t >= 15) {
          last = t;
          if (t < 10) add("em", a * n);
          if (t >= 2) utility.energy += b * n;
        }
      }
      break;
    }
    case "prototypearchaic":
      procIf(basic, 15, a, 0.5);
      break;
    case "redhornstonethresher":
      add("defPct", a);
      if (basic) flat = { from: "def", rate: b };
      break;
    case "serpentspine": {
      const n = steps(
        [
          ...history("Completed four-second on-field ticks", "ticks", 4).map(
            (t) => ({ t, amount: 1 }),
          ),
          ...history("Damage taken").map((t) => ({ t, amount: -1 })),
        ],
        5,
        count("initial", "Starting stacks", 5),
      );
      bonus = a * n;
      utility.damageTaken = b * n;
      break;
    }
    case "skyridergreatsword":
    case "whiteblind":
    case "prototyperancour": {
      const n = stack(
        "Normal or charged hits",
        6,
        4,
        slug === "prototyperancour" ? 0.3 : 0.5,
      );
      add("atkPct", a * n);
      if (slug !== "skyridergreatsword") add("defPct", a * n);
      break;
    }
    case "skywardpride":
      bonus = a;
      if (basic && ult() < 20 && count("used", "Earlier blades", 8) < 8)
        proc = b;
      break;
    case "talkingstick":
      if (recent("Affected by Pyro", 12) < 15) add("atkPct", a);
      if (
        elemental &&
        recent("Affected by Hydro, Cryo, Electro or Dendro", 12, "other") < 15
      )
        bonus = b;
      break;
    case "thebell":
      if (
        recent("Damage taken", b) < 10 &&
        !flag("broken", "Weapon shield broken")
      )
        utility.shieldHP = a;
      if (utility.shieldHP || shield()) bonus = d;
      break;
    case "tidalshadow":
      if (age("Healing received") < 8) add("atkPct", a);
      break;
    case "ultimateoverlordsmegamagicsword":
      add(
        "atkPct",
        a + b * value("progress", "Melusine support fraction", 0, 1),
      );
      break;
    case "verdict": {
      add("atkPct", a);
      const reset =
        latest(history("Skill damage", "skill").filter((t) => t >= 0.2)) - 0.2;
      if (skill)
        bonus =
          b *
          Math.min(
            2,
            [
              ...history("Shards collected"),
              ...history("Lunar-Crystallize", "lunar", 1),
            ].filter((t) => t < 15 && t < reset).length,
          );
      break;
    }
    case "wolfsgravestone":
      add("atkPct", a);
      if (recent("Hits on targets below 30% HP", 30) < 12) {
        team.atkPct = b;
        add("atkPct", b);
      }
      break;
    case "absolution":
      add("critDamage", a);
      bonus = b * stack("Bond of Life increases", 6, 3);
      break;
    case "amenomakageuchi": {
      const seeds = casts(5);
      let last = Infinity;
      utility.energy = 0;
      for (const t of history("Burst casts", "burst")) {
        if (t >= 2)
          utility.energy +=
            a *
            Math.min(
              3,
              seeds.filter((x) => x >= t && x < last && x - t < 30).length,
            );
        last = t;
      }
      break;
    }
    case "aquilafavonia":
      add("atkPct", a);
      if (flag("taken", "Taking damage now") && ready(15)) {
        proc = d;
        utility.healAtk = b;
      }
      break;
    case "athameartis":
      if (burst) add("critDamage", a);
      if (age("Burst hits") < 3) {
        const factor = rite() ? 1.75 : 1;
        add("atkPct", factor * b);
        team.activeAllyAtkPct = d * factor;
      }
      break;
    case "azurelight":
      if (cast() < 12) {
        add("atkPct", a);
        if (flag("zero", "Zero energy")) {
          add("atkPct", b);
          add("critDamage", d);
        }
      }
      break;
    case "beyondthechrysalis": {
      if (c.offField) break;
      const times = triggers().filter(
        (t) => t < age("Last field entry", "swap"),
      );
      if (times.some((t, i) => i % 3 === 0 && t < 10)) add("critDamage", a);
      if (times.some((t, i) => i % 3 === 1 && t < 10))
        special["Stellar Swirl"] = b;
      utility.energy =
        Math.min(d, e) *
        cooldown(
          times.filter((_, i) => i % 3 === 2),
          4,
        ).length;
      break;
    }
    case "calamityofeshu":
      if (basic && shield()) {
        bonus = a;
        add("critRate", b);
      }
      break;
    case "cinnabarspindle":
      if (skill) {
        const t = recent("Earlier skill procs", 1.5);
        if (t < 0.1 || t >= 1.5) flat = { from: "def", rate: a };
      }
      break;
    case "coolsteel":
      if (c.aura === "Hydro" || c.aura === "Cryo") bonus = a;
      break;
    case "exaiphanesblade":
      if (flag("traveler", "Traveler")) {
        if (rank >= 2)
          add("critDamage", 0.06 * count("elements", "Resonated elements", 7));
        const hits = history("Hits", "hits", e);
        if (latest(hits) < b) add("atkPct", a);
        utility.energy = d * hits.length;
      }
      break;
    case "festeringdesire":
      if (skill) {
        bonus = a;
        add("critRate", b);
      }
      break;
    case "filletblade":
      procIf(true, b, a, 0.5);
      break;
    case "fleuvecendreferryman":
      if (skill) add("critRate", a);
      if (cast() < 5) add("er", b);
      break;
    case "harangeppakufutsu": {
      if (elemental) bonus = a;
      const uses = casts(),
        t = latest(uses);
      if (normal && t < 8)
        bonus +=
          b *
          Math.min(
            2,
            history("Allied skill casts", "hits", 0.3).filter(
              (x) => x >= t && x < (uses.at(-2) ?? Infinity),
            ).length,
          );
      break;
    }
    case "harbingerofdawn":
      if (hp > 0.9) add("critRate", a);
      break;
    case "hereticsmoltenblade": {
      const t = latest(casts(14));
      if (t >= 1 && t < 14 && onscreen())
        add(
          "atkPct",
          a +
            (b - a) *
              value("distance", "Last second movement bonus fraction", 0, 1),
        );
      break;
    }
    case "ironsting":
      bonus = a * stack("Elemental damage", 6, 2, 1);
      break;
    case "kagotsurubeisshin":
    case "prizedisshinblade":
    case "prizedisshinblade-01":
    case "prizedisshinblade-02": {
      const t = recent("Earlier gale or spirit procs", 8, "proc");
      if (slug === "kagotsurubeisshin") {
        if (t < 8) add("atkPct", 0.15);
      } else bonus = -0.5;
      if (attack && t >= 8) {
        proc = 1.8;
        if (slug === "prizedisshinblade" || slug === "prizedisshinblade-02")
          utility.healAtk = 1;
      }
      break;
    }
    case "keyofkhajnisut": {
      add("hpPct", a);
      const n = stack("Skill hits", 20, 3, 0.3);
      if (n === 3) scaledTeam = { from: "hp", rate: d };
      conversion = {
        source: weapon.name,
        from: "hp",
        to: "em",
        rate: b * n + (n === 3 ? d : 0),
      };
      break;
    }
    case "lightbearingmoonshard":
      add("defPct", a);
      if (cast() < 5) special["Lunar-Crystallize"] = b;
      break;
    case "lightoffoliarincision":
      add("critRate", a);
      if (
        (normal || skill) &&
        recent("Elemental normal hits", 12) < 12 &&
        count("used", "Earlier damage instances", 28) < 28
      )
        flat = { from: "em", rate: b };
      break;
    case "moonweaversdawn":
      if (burst) {
        const energy = value("cost", "Burst cost", 80);
        bonus = a + table(1, energy <= 40 ? 2 : energy <= 60 ? 1 : 0);
      }
      break;
    case "newbough": {
      const uses = casts(),
        n = stacks(
          cooldown(
            history("Attack hits").filter((t) =>
              uses.some((u) => u >= t && u - t < 12),
            ),
            1,
          ),
          6,
          3,
        );
      if (stellar()) {
        add("atkPct", d * n);
        special["Stellar Glimmer"] = e * n;
      } else {
        add("atkPct", a * n);
        add("em", b * n);
      }
      break;
    }
    case "peakpatrolsong": {
      const times = history("Normal or plunge hits", "hits", 0.1),
        n = stacks(times, 6, 2);
      add("defPct", a * n);
      if (elemental) bonus = b * n;
      if (latest(fullTriggers(times, 6, 2)) < 15) {
        scaledTeam = { from: "def", rate: d / 1000, cap: e };
        if (elemental) scaledBonus = scaledTeam;
      }
      break;
    }
    case "primordialjadecutter":
      add("hpPct", a);
      convert("hp", b);
      break;
    case "silverlight":
      add("em", a * Math.min(2, casts().filter((t) => t < 12).length));
      break;
    case "skyridersword":
      if (ult() < 15) {
        add("atkPct", a);
        utility.movementSpeed = a;
      }
      break;
    case "skywardblade":
      add("critRate", a);
      if (ult() < 12) {
        utility.movementSpeed = b;
        utility.attackSpeed = d;
        if (basic) proc = e;
      }
      break;
    case "splendoroftranquilwaters":
      if (skill) bonus = a * stack("Own HP changes", 6, 3, 0.2);
      add("hpPct", b * stack("Other party HP changes", 6, 2, 0.2, "other"));
      break;
    case "sturdybone":
      utility.sprintStamina = -0.15;
      if (normal && age("Sprints") < 7 && count("used", "Prior hits", 18) < 18)
        flat = { from: "atk", rate: a };
      break;
    case "swordofdescension":
      if (flag("ps", "PlayStation")) {
        procIf(basic, 10, b, a);
        if (flag("traveler", "Traveler")) add("atk", d);
      }
      break;
    case "swordofnarzissenkreuz":
      if (attack && !flag("arkhe", "Innate Arkhe") && ready(12)) {
        proc = a;
        utility[flag("ousia", "Ousia mode") ? "Ousia" : "Pneuma"] = 1;
      }
      break;
    case "thealleyflash":
      if (age("Damage taken") >= 5) bonus = a;
      break;
    case "theblacksword":
      if (basic) {
        bonus = a;
        if (flag("crit", "CRIT hit") && ready(5)) utility.healAtk = b;
      }
      break;
    case "theflute": {
      const times = history("Normal or charged hits", "hits", 0.5);
      let notes: number[] = [];
      for (const t of times) {
        notes = notes.filter((x) => x - t < 30);
        notes.push(t);
        if (notes.length === 5) notes = [];
      }
      if (
        basic &&
        latest(times) >= 0.5 &&
        notes.filter((x) => x < 30).length === 4
      )
        proc = a;
      break;
    }
    case "toukaboushigure": {
      const defeats = history("Marked enemy defeats", "defeats");
      let last = Infinity;
      for (const t of history("Attack hits"))
        if (
          last - t >= 15 ||
          defeats.some((x) => x <= last && last - x < 10 && x >= t)
        )
          last = t;
      if (
        last < 10 &&
        !defeats.some((x) => x <= last) &&
        !flag("other", "Different target")
      )
        bonus = a;
      break;
    }
    case "urakumisugiri":
      add("defPct", d);
      bonus =
        (normal ? a : skill ? b : 0) *
        (age("Active party Geo hits") < 15 ? 2 : 1);
      break;
    case "whitelakefrostfeather": {
      const hits = history("Skill hits", "hits", 0.1);
      const at = (t: number) =>
        Math.min(3, hits.filter((x) => x >= t && x - t < 8).length);
      add("atkPct", a * at(0));
      if (at(0) === 3) specialCrit["Stellar Glimmer"] = b;
      utility.energy =
        d *
        cooldown(
          history("Stellar reactions or damage", "stellar").filter(
            (t) => at(t) === 3,
          ),
          3.5,
        ).length;
      break;
    }
    case "wolffang":
      if (ability) {
        bonus = a;
        add(
          "critRate",
          (skill ? b : d) *
            stack(
              skill ? "Skill hits" : "Burst hits",
              10,
              4,
              0.1,
              skill ? "skill" : "burstHits",
            ),
        );
      }
      break;

    case "huntersbow":
    case "seasonedhuntersbow":
    case "apprenticesnotes":
    case "pocketgrimoire":
    case "oldmercspal":
    case "wastergreatsword":
    case "dullblade":
    case "silversword":
    case "beginnersprotector":
    case "ironpoint":
      break;
    case "balladofthefjords":
      if (value("elements", "Distinct party elements", 1, 4) >= 3) add("em", a);
      break;
    case "blackcliffwarbow":
    case "blackcliffagate":
    case "blackcliffslasher":
    case "blackclifflongsword":
    case "blackcliffpole":
      add(
        "atkPct",
        a * Math.min(3, history("Enemy defeats").filter((t) => t < 30).length),
      );
      break;
    case "blacktassel":
      if (flag("slime", "Slime target")) bonus = a;
      break;
    case "bloodsoakedruins": {
      if (ult() < 3.5) special["Lunar-Charged"] = a;
      const lunar = history("Lunar-Charged triggers");
      if ((lunar.at(-1) ?? Infinity) < 6) add("critDamage", b);
      utility.energy = cooldown(lunar, 14).length * d;
      break;
    }
    case "calamityqueller": {
      if (elemental) bonus = a;
      const t = cast();
      if (t < 20)
        add("atkPct", Math.min(6, Math.floor(t)) * b * (c.offField ? 2 : 1));
      break;
    }
    case "crescentpike":
      if (
        basic &&
        age("Particle or orb pickups") < 5 &&
        !flag("blocked", "Hit blocked by shield")
      )
        proc = a;
      break;
    case "crimsonmoonssemblance":
      utility.bondGranted = 0.25 * history("Charged hits", "hits", 14).length;
      {
        const bond = value("bond", "Current Bond of Life (% Max HP)", 0, 200);
        bonus = (bond > 0 ? a : 0) + (bond >= 30 ? b : 0);
      }
      break;
    case "deathmatch":
      if (flag("crowd", "At least two nearby enemies")) {
        add("atkPct", a);
        add("defPct", b);
      } else add("atkPct", d);
      break;
    case "dialoguesofthedesertsages":
    case "rightfulreward":
      utility.energy =
        a *
        history(
          slug === "dialoguesofthedesertsages"
            ? "Healing performed"
            : "Healing received",
          "hits",
          10,
        ).length;
      break;
    case "disasterandremorse": {
      const start = casts(18).at(-1) ?? Infinity;
      const times = history(
        basic ? "Skill or burst hits" : "Normal or charged hits",
        "hits",
        0.1,
      );
      let duration = 3;
      for (const t of times) if (t <= start && start - t < duration) duration++;
      if (
        !c.offField &&
        !flag("swap", "Swapped out after cast") &&
        start < Math.min(17, duration)
      ) {
        bonus =
          (basic ? a : skill || burst ? b : 0) *
          (flag("rite", "Hexerei Secret Rite") ? 1.75 : 1);
      }
      break;
    }
    case "ravenbow":
    case "dragonsbane":
      if (
        c.aura === "Hydro" ||
        c.aura === "Pyro" ||
        (c.aura === "None" && flag("pyro", "Pyro aura"))
      )
        bonus = a;
      break;
    case "frostbearer":
    case "snowtombedstarsilver":
    case "dragonspinespear":
      if (basic && age("Earlier icicle procs") >= 10) {
        chance = a;
        proc = c.aura === "Cryo" ? d : b;
      }
      break;
    case "engulfinglightning":
      if (ult() < 12) add("er", d);
      conversion = {
        source: weapon.name,
        from: "er",
        threshold: 1,
        to: "atk",
        rate: a * c.baseAtk,
        cap: b * c.baseAtk,
      };
      break;
    case "favoniuswarbow":
    case "favoniuscodex":
    case "favoniusgreatsword":
    case "favoniussword":
    case "favoniuslance":
      {
        const successes = history("Successful on-field CRIT procs", "hits", b);
        utility.energy = 6 * successes.length;
        utility.procChance = !c.offField && latest(successes) >= b ? a : 0;
      }
      break;
    case "fluteofezpitzal":
    case "footprintoftherainbow":
      if (cast() < 15) add("defPct", a);
      break;
    case "fracturedhalo": {
      const uses = [...casts(), ...history("Burst casts", "burst")];
      if (uses.some((t) => t < 20)) add("atkPct", a);
      if (
        history("Shields created").some(
          (t) => t < 20 && uses.some((u) => u >= t && u - t < 20),
        )
      )
        team["Lunar-Charged"] = special["Lunar-Charged"] = b;
      break;
    }
    case "frostbreath": {
      const times = history("Cryo or Hydro reactions", "hits", 16);
      if ((times.at(-1) ?? Infinity) < 15) add("atkPct", a);
      utility.allyEnergy = times.length * b;
      break;
    }
    case "halberd":
      if (normal && age("Earlier extra hits") >= 10) proc = a;
      break;
    case "katsuragikirinagamasa":
    case "kitaincrossspear":
      if (skill) bonus = a;
      utility.energy = history("Skill hits", "hits", 10).reduce(
        (n, t) => n - 3 + Math.min(3, Math.floor(t / 2)) * b,
        0,
      );
      break;
    case "lithicblade":
    case "lithicspear": {
      const n = Math.floor(
        count(
          "liyue",
          "Liyue characters including wielder",
          4,
          slug === "lithicspear" ? 1 : 0,
        ),
      );
      add("atkPct", n * a);
      add("critRate", n * b);
      break;
    }
    case "lumidouceelegy": {
      const times = history(
        "Burning triggers or Dendro hits on Burning targets",
      );
      add("atkPct", a);
      bonus = b * stacks(times, 8, 2);
      utility.energy =
        d *
        cooldown(
          times.filter((t, i) => i > 0 && times[i - 1] - t < 8),
          12,
        ).length;
      break;
    }
    case "missivewindspear":
      if (age("Reactions") < 10) {
        add("atkPct", a);
        add("em", b);
      }
      break;
    case "moonpiercer": {
      const leaves = history("Dendro reactions", "hits", 20);
      if (
        history("Leaf pickups", "pickups").some(
          (t) => t < 12 && leaves.some((l) => l >= t && l - t < 10),
        )
      )
        add("atkPct", a);
      break;
    }
    case "mountainbracingbolt":
      utility.climbingStamina = -0.15;
      if (skill) bonus = a + (age("Allied skill casts") < 8 ? b : 0);
      break;
    case "primordialjadewingedspear": {
      const n = stacks(history("On-field hits", "hits", 0.3), 6, 7);
      add("atkPct", n * a);
      if (n === 7) bonus = b;
      break;
    }
    case "rangegauge":
    case "prospectorsdrill": {
      let last = Infinity,
        n = 0;
      const heals = history("Healing given or received");
      for (const t of cooldown(
        [...casts(), ...history("Burst casts", "burst")],
        0,
      )) {
        const available = heals.filter(
          (x) => x < last && x >= t && x - t < 30,
        ).length;
        if (available && last - t >= 15) {
          last = t;
          n = Math.min(3, available);
        }
      }
      if (last < 10) {
        add("atkPct", n * a);
        if (elemental) bonus = n * b;
      }
      break;
    }
    case "prospectorsshovel":
      special["Electro-Charged"] = a;
      special["Lunar-Charged"] =
        b + (flag("ascendant", "Ascendant Gleam") ? d : 0);
      break;
    case "prototypestarglitter":
      if (basic) bonus = a * stacks(casts(), 12, 2);
      break;
    case "royalbow":
    case "royalgrimoire":
    case "royalgreatsword":
    case "royallongsword":
    case "royalspear": {
      const crit = age("CRIT hits", "crit");
      add(
        "critRate",
        a *
          Math.min(5, history("Non-CRIT hits").filter((t) => t < crit).length),
      );
      break;
    }
    case "sacrificersstaff": {
      const n = stacks(history("Skill hits"), 6, 3);
      add("atkPct", n * a);
      add("er", n * b);
      break;
    }
    case "skywardspine":
      add("critRate", a);
      utility.normalSpeed = b;
      if (basic && age("Earlier vacuum blades") >= 2) {
        chance = d;
        proc = refinement.values[3];
      }
      break;
    case "songofthevigil": {
      const stellar = history("Stellar reactions");
      if ((stellar.at(-1) ?? Infinity) < 12) add("atkPct", b);
      utility.energy =
        a *
        cooldown([...stellar, ...history("Other reactions", "other")], 9)
          .length;
      break;
    }
    case "staffofhoma":
      add("hpPct", a);
      convert("hp", b + ((c.hp ?? 1) < 0.5 ? d : 0));
      break;
    case "staffofthescarletsands":
      convert("em", a + b * stacks(history("Skill hits"), 10, 3));
      break;
    case "symphonistofscents":
      add(
        "atkPct",
        a + (c.offField ? b : 0) + (age("Healing initiated") < 3 ? d : 0),
      );
      break;
    case "tamayurateinoohanashi":
      if (cast() < 10) {
        add("atkPct", a);
        utility.movementSpeed = 0.1;
      }
      break;
    case "thecatch":
      if (burst) {
        bonus = a;
        add("critRate", b);
      }
      break;
    case "memoryofdust":
    case "theunforged":
    case "summitshaper":
    case "vortexvanquisher":
      utility.shield = a;
      add(
        "atkPct",
        b *
          stacks(history("On-field hits", "hits", 0.3), 8, 5) *
          (flag("shield", "Shielded") ? 2 : 1),
      );
      break;
    case "mouunsmoon":
    case "akuoumaru":
    case "wavebreakersfin":
      if (burst)
        bonus = Math.min(
          b,
          a * value("cost", "Combined party energy capacity"),
        );
      break;
    case "whitetassel":
      if (normal) bonus = a;
      break;
    default:
      throw Error("Missing passive " + slug);
  }
  if (!elemental) bonus += physical;
  const targets: Record<string, string> = {
    angelosheptades: "activeBonus",
    hymnofthemaelstrom: "activeAtkPct",
    wanderingevenstar: "atk",
    makhairaaquamarine: "atk",
    xiphosmoonlight: "er",
    keyofkhajnisut: "em",
    peakpatrolsong: "elemental",
  };
  const teamTarget = scaledTeam ? targets[slug] : undefined;
  return {
    weapon,
    context: c,
    level,
    refinement,
    fields,
    stats,
    conversion,
    bonus,
    utility,
    special,
    proc,
    chance,
    physical,
    flat,
    scaledBonus,
    scaledTeam,
    teamTarget,
    procStat,
    procHits,
    guaranteedCrit,
    team,
    specialCrit,
  };
}
