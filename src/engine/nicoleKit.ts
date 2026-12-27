import {
  ageField,
  countField,
  standardAttacks,
  talentHit,
  within,
  type CombatAdapter,
} from "./characterCombatDefinition";
const attacks = standardAttacks(3, 6);
const elements = [
  "Pyro",
  "Pyro",
  "Hydro",
  "Cryo",
  "Electro",
  "Anemo",
  "Geo",
  "Dendro",
] as const;
export default {
  stats: ["atk"],
  actions: {
    ...attacks.actions,
    charged: { label: "Charged attack" },
    skill: { label: "Uncreated Light" },
    burst: { label: "Silent Contemplation" },
    projection: { label: "Active hit triggers projections" },
    ally: { label: "Active ally eligible hit (buffs only)" },
  },
  fields: {
    skillAge: ageField("Skill"),
    snapshot: {
      label: "Eligible ATK at Skill cast (0 uses total)",
      initial: 0,
      min: 0,
    },
    shieldAtk: {
      label: "Total ATK at shield creation (0 uses cast total or snapshot)",
      initial: 0,
      min: 0,
    },
    elemental: ageField("Active elemental hit during Grace"),
    owner: countField(
      "Ally element (0 Nicole, 1 Pyro, 2 Hydro, 3 Cryo, 4 Electro, 5 Anemo, 6 Geo, 7 Dendro)",
      0,
      7,
    ),
    allyAtk: { label: "Ally ATK before Grace", initial: 1200, min: 0 },
    hex: countField("Hexerei ally", 0, 1),
    rite: countField("Secret Rite active", 0, 1),
    active: ageField("Ally took field"),
    upgrade: ageField("Ally Guidance this cast (C6)"),
    burstAge: ageField("Burst"),
    used: countField("Projections used this Burst", 0, 4),
    last: ageField("Last projection"),
    unity: ageField("Last Unity"),
    blessing: ageField("Selected recipient last received Blessing"),
    fresh: countField("Guidance just upgraded before hit", 0, 1),
    spent: countField("Blessing uses spent", 0, 8),
    targets: countField("Additional targets on eligible hit"),
  },
  evaluate(kit, a, s) {
    const n = kit.talent("combat1").parameters,
      e = kit.talent("combat2").parameters,
      q = kit.talent("combat3").parameters;
    const packets = attacks.packets(a, n, "Pyro");
    const skill = a === "skill",
      proj = a === "projection",
      ally = a === "ally" || (proj && !!s.owner);
    const age = skill ? 0 : s.skillAge,
      live = within(age, e.param7);
    const snapshot = s.snapshot || s.atk;
    const grace = live
      ? Math.min(e.param6, snapshot * e.param5) + (kit.has(2) ? 300 : 0)
      : 0;
    const self =
      live &&
      !skill &&
      kit.talent("passive2").unlocked &&
      s.elemental <= age &&
      within(s.elemental, kit.has(6) ? e.param7 : 8);
    const observed =
      live &&
      kit.talent("passive1").unlocked &&
      (!!s.hex ||
        Math.min(s.active, age) >= 3 ||
        (kit.has(6) && s.upgrade >= 0 && s.upgrade <= age));
    const guided = ally ? observed || (self && kit.has(6)) : self;
    const atk = s.atk + grace + (self ? 300 : 0),
      bonus = grace + (guided ? 300 : 0);
    const ownerAtk = ally ? s.allyAtk + bonus : atk;
    const element = elements[ally ? s.owner : 0];
    const regular =
      proj &&
      within(s.burstAge, q.param4) &&
      s.used < q.param3 &&
      !within(s.last, 3);
    const unity = proj && kit.has(1) && !within(s.unity, 6);
    const rite = s.rite && (!ally || s.hex) ? 3 * atk : 0;
    if (a === "charged")
      packets.push(talentHit("Decree", "charged", "Pyro", n.param4));
    if (skill) packets.push(talentHit("Light", "skill", "Pyro", e.param1));
    if (a === "burst")
      packets.push(talentHit("Ascent", "burst", "Pyro", q.param1));
    function projection(label: string, ratio: number) {
      packets.push(
        talentHit(label, "proc", element, ownerAtk * ratio + rite, "fixed"),
      );
    }
    if (regular) projection("Projection", q.param2);
    if (unity) projection("Unity", 6);
    const ready = kit.has(4) && !within(s.blessing, 16);
    const grant = ready && guided && s.fresh;
    const uses = grant
      ? 8
      : kit.has(4) && within(s.blessing, 20)
        ? 8 - s.spent
        : 0;
    const spend = proj
      ? 0
      : Math.min(uses, (1 + s.targets) * (ally ? 1 : packets.length));
    const shieldSource = s.shieldAtk || (skill ? s.atk : snapshot);
    const shield = live ? shieldSource * e.param2 + e.param3 : 0;
    const shred = kit.has(2) && (guided || (self && element === "Pyro")) ? 0.25 : 0,
      ignore = kit.has(6) && guided ? 0.4 : 0;
    return {
      packets,
      onField: !ally,
      facts: [
        { label: "Grace ATK", value: grace },
        { label: "Recipient ATK bonus", value: bonus },
        { label: "Guidance", value: Number(guided) },
        { label: "Shield at creation", value: shield },
        { label: "Against Pyro", value: 2.5 * shield },
        {
          label: "Other active players shielded",
          value: Number(live && kit.has(2)),
        },
        {
          label: "Recipient element RES reduction",
          value: 100 * shred,
          unit: "%",
        },
        { label: "DEF ignored", value: 100 * ignore, unit: "%" },
        { label: "Projection owner", value: ally ? "Active ally" : "Nicole" },
        {
          label: "Burst projections left",
          value:
            a === "burst"
              ? q.param3
              : within(s.burstAge, q.param4)
                ? q.param3 - s.used - Number(regular)
                : 0,
        },
        {
          label: "Blessing ready on upgrade",
          value: Number(ready && !grant),
        },
        { label: "Blessing flat per use", value: spend ? 0.7 * atk : 0 },
        { label: "Blessing uses left", value: uses - spend },
        { label: "Stamina cost", value: a === "charged" ? n.param5 : 0 },
        { label: "Skill cooldown", value: e.param8, unit: "s" },
        { label: "Burst cooldown", value: q.param5, unit: "s" },
        { label: "Energy cost", value: q.param6 },
      ],
      buffs: [
        kit.buff("combat2", {
          id: "grace",
          target: "self",
          effect: () => ({ stats: { atk: bonus } }),
        }),
        kit.buff(2, {
          id: "guidance",
          target: "self",
          effect: () => ({ modifiers: { resReduction: shred } }),
        }),
        kit.buff(4, {
          id: "blessing",
          target: "self",
          effect: ({ kindIndex }) => ({
            modifiers: {
              flatBonus:
                (kindIndex ?? 0) * (1 + s.targets) < spend ? 0.7 * atk : 0,
            },
          }),
        }),
        kit.buff(6, {
          id: "path",
          target: "self",
          effect: () => ({ modifiers: { defIgnore: ignore } }),
        }),
      ],
    };
  },
} satisfies CombatAdapter;
