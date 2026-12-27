import {
  ageField,
  countField,
  physicalAttacks,
  standardAttacks,
  talentHit,
  within,
  type CombatAdapter,
  type Fact,
} from "./characterCombatDefinition";
const basic = physicalAttacks([[1], [2], [3, 4], [5]], 9, [6, 7]);
const shifted = standardAttacks([[6], [7], [8, 9], [10]], 9);
export default {
  stats: ["atk", "def", "baseDef", "em"],
  actions: {
    ...basic.actions,
    skill: { label: "Enter Lunar Phase Shift" },
    stride: { label: "Spirit Steed’s Stride" },
    burst: { label: "Tri-Sphere Eminence" },
    continue: { label: "Continue normal sequence" },
    tick: { label: "One second of Radiance" },
    reaction: { label: "Party Lunar-Crystallize" },
    harmony: { label: "Moondrift Harmony" },
  },
  fields: {
    geo: countField("Other Geo members", 0, 3),
    hydro: countField("Hydro members", 0, 3),
    gleam: countField("Ascendant Gleam", 0, 1),
    mode: ageField("Phase Shift entry"),
    extended: countField("Already extended by Burst", 0, 1),
    used: countField("Strides used this mode", 0, 5),
    points: { label: "Current Radiance", initial: 0, min: 0, max: 100 },
    credited: {
      ...countField("Whole seconds already credited (-1 manual)", -1),
      min: -1,
    },
    next: { ...countField("Next normal in sequence", 1, 4), min: 1 },
    normal: ageField("Last normal gain"),
    reaction: ageField("Last reaction gain"),
    harmony: ageField("Last Harmony"),
    splendor: countField("Unspent Scattermoon Splendor", 0, 1),
    last: ageField("Previous Stride"),
    spent: {
      label: "Previous Stride expenditure",
      initial: 70,
      min: 70,
      max: 100,
    },
    lunar: { label: "Other Lunar reaction bonus (%)", initial: 0, min: 0 },
  },
  evaluate(kit, a, s) {
    if (s.geo + s.hydro > 3)
      throw new RangeError("Choose at most three teammates");
    const n = kit.talent("combat1").parameters,
      e = kit.talent("combat2").parameters,
      q = kit.talent("combat3").parameters;
    if (a === "continue") a = "n" + s.next;
    const cap = kit.has(1) ? 5 : 4,
      duration = e.param4 + 1.7 * s.extended,
      live = within(s.mode, duration) && s.used < cap,
      entry = a === "skill",
      timed = live && !entry && s.credited >= 0,
      ticks = timed ? Math.floor(s.mode) - s.credited : 0,
      points = Math.min(100, s.points + ticks * (kit.has(6) ? 15 : 10)),
      stride = live && a === "stride" && points >= 70,
      exit = stride && s.used + 1 === cap,
      burst = a === "burst",
      normal = live && a.startsWith("n"),
      charged = live && a === "charged",
      splendor = live && kit.has(4) && !!s.splendor,
      a4 = kit.talent("passive2").unlocked,
      defPct = a4 ? 0.15 * s.geo : 0,
      em = a4 ? 60 * s.hydro : 0,
      def = s.def + s.baseDef * defPct,
      baseBonus = Math.min(0.14, 0.00007 * def),
      party = kit.has(2) && live ? 0.3 : 0,
      descent =
        kit.talent("passive1").unlocked &&
        (within(s.mode, 4) || within(s.harmony, 4)),
      flat =
        stride && descent ? def * (0.6 + (kit.has(2) && s.gleam ? 5.5 : 0)) : 0,
      elevation = kit.has(6)
        ? 0.016 * (stride ? points - 70 : within(s.last, 3) ? s.spent - 70 : 0)
        : 0;
    if (ticks < 0 || (timed && a === "tick"))
      throw RangeError("Check credited seconds or select manual ticks");
    const facts: Fact[] = [
      {
        label: "Whole seconds credited after",
        value: timed ? Math.floor(s.mode) : entry ? 0 : -1,
      },
    ];
    const packets = normal
      ? shifted
          .packets(a, e, "Geo")
          .map((p) => ({ ...p, stat: "def" as const }))
      : charged
        ? [e.param11, e.param12].map((v, i) =>
            talentHit("Charged strike " + (i + 1), "charged", "Geo", v, "def"),
          )
        : basic.packets(a, n, facts);
    if (charged) facts.push({ label: "Stamina cost", value: n.param8 });
    const extra = normal && a === "n4" && s.gleam;
    if (stride || burst)
      packets.push(
        talentHit(
          stride ? "Stride 1" : "Canopy 1",
          stride ? "skill" : "burst",
          "Geo",
          stride ? e.param1 : q.param1,
          "def",
        ),
      );
    if (stride || burst || extra)
      packets.push({
        ...talentHit(
          stride ? "Stride 2" : burst ? "Canopy 2" : "Additional fourth hit",
          stride ? "skill" : burst ? "burst" : "normal",
          "Geo",
          stride
            ? e.param2
            : burst
              ? q.param2
              : e.param3 * (splendor ? 2.5 : 1),
          "def",
        ),
        direct: {
          event: { name: "Lunar-Crystallize" },
          baseBonus,
          flat,
          elevation,
          reactionBonus:
            s.lunar / 100 + party + (stride && kit.has(1) && !s.used ? 2.2 : 0),
        },
      });
    const gain =
      (a === "tick"
        ? 10
        : normal && !within(s.normal, 0.5)
          ? 5
          : a === "reaction" && s.gleam && !within(s.reaction, 4)
            ? 35
            : 0) * (kit.has(6) ? 1.5 : 1);
    const after = entry || (live && !exit);
    return {
      packets,
      buffs: [
        kit.buff("passive2", {
          id: "peaks",
          target: "self",
          effect: () => ({ stats: { defPct, em } }),
        }),
        kit.buff(6, {
          id: "stride",
          target: "self",
          effect: () => ({ modifiers: { elevation: stride ? elevation : 0 } }),
        }),
      ],
      facts: [
        ...facts,
        {
          label: "Next normal after",
          value:
            !after || entry
              ? 1
              : normal
                ? (Number(a.slice(1)) % 4) + 1
                : kit.has(4) || !(stride || burst || charged)
                  ? s.next
                  : 1,
        },
        {
          label: "Phase Shift remaining",
          value: entry
            ? e.param4
            : after
              ? duration - s.mode + (burst && !s.extended ? 1.7 : 0)
              : 0,
          unit: "s",
        },
        {
          label: "Strides remaining",
          value: entry ? cap : after ? cap - s.used - Number(stride) : 0,
        },
        {
          label: "Radiance after",
          value: entry
            ? kit.has(1)
              ? 100
              : 0
            : !after
              ? 0
              : stride
                ? kit.has(6)
                  ? 0
                  : points - 70
                : Math.min(100, points + gain),
        },
        {
          label: "Reaction gain cooldown after",
          value:
            after && !entry && !stride && s.gleam
              ? a === "reaction" && !within(s.reaction, 4)
                ? 4
                : within(s.reaction, 4)
                  ? 4 - s.reaction
                  : 0
              : 0,
          unit: "s",
        },
        {
          label: "Selenic Descent remaining",
          value: kit.talent("passive1").unlocked
            ? entry || a === "harmony"
              ? 4
              : Math.max(
                  ...[s.mode, s.harmony].map((t) => (within(t, 4) ? 4 - t : 0)),
                )
            : 0,
          unit: "s",
        },
        {
          label: "Splendor after",
          value: Number(
            !entry && after && kit.has(4) && (stride || (splendor && !extra)),
          ),
        },
        {
          label: "Normal sequence protected",
          value: Number(after && kit.has(4)),
        },
        { label: "DEF", value: def },
        { label: "Extra EM", value: em },
        {
          label: "Lunar-Crystallize base bonus",
          value: 100 * baseBonus,
          unit: "%",
        },
        {
          label: "Party Lunar-Crystallize bonus after",
          value: after && kit.has(2) ? 30 : 0,
          unit: "%",
        },
        { label: "Stride flat damage", value: flat },
        { label: "Lunar elevation", value: elevation * 100, unit: "%" },
        { label: "Skill cooldown", value: e.param5, unit: "s" },
        { label: "Burst cooldown", value: q.param3, unit: "s" },
        { label: "Energy cost", value: q.param4 },
      ],
    };
  },
} satisfies CombatAdapter;
