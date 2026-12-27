import {
  ageField,
  countField,
  physicalAttacks,
  talentHit,
  within,
  type CombatAdapter,
  type Fact,
} from "./characterCombatDefinition";
const attacks = physicalAttacks([[1], [2], [3, 3, 3], [4], [5, 6]], 9, [7, 7]);
export default {
  stats: ["atk", "baseAtk"],
  actions: {
    ...attacks.actions,
    skill: { label: "Enter Masterstroke" },
    ally: { label: "Other character deals damage" },
    etched: { label: "Etched Into Bone and Soul" },
    burst: { label: "Manifest Judgment" },
  },
  fields: {
    mode: ageField("Masterstroke entry"),
    swapped: countField("Left field since entry", 0, 1),
    gap2: ageField("First to second hit interval"),
    gap3: ageField("Second to third hit interval"),
    extension: { label: "Earned extension (s)", initial: 0, min: 0 },
    uses: countField("Previous Etched casts", 0, 5),
    joy: countField("Joy", 0, 100),
    will: countField("Will to Win", 0, 300),
    lastJoy: ageField("Last Joy gain"),
    eligible: countField(
      "Spaced hits in attack (0 counts both charged hits, otherwise one)",
      0,
      3,
    ),
    damage: { label: "Ally damage dealt", initial: 0, min: 0 },
    lastWill: ageField("Last gain from this ally"),
    reaction: ageField("Other member Cryo reaction during mode"),
    spirits: ageField("Prior High Spirits gain"),
    allyLevel: countField("Highest other talent at entry", 1, 15),
    revelation: countField("Another Hexerei member present", 0, 1),
    empower: ageField("Prior half-Will trigger"),
    blade: ageField("Unspent Blade grant"),
    follow: ageField("Last Blade strike"),
    full: countField("Full Energy at entry", 0, 1),
    reset: ageField("Last C6 trigger"),
    pending: countField("Pending C6 extension", 0, 1),
  },
  evaluate(kit, a, s) {
    const skill = a === "skill",
      burst = a === "burst",
      level = kit.talent("combat2").level,
      duration = s.allyLevel >= level ? 15 : 9;
    const high = skill ? !within(s.spirits, 18) : within(s.spirits, duration);
    const e = high
        ? kit.boostedParameters("combat2")
        : kit.talent("combat2").parameters,
      q = kit.talent("combat3").parameters;
    const live = !skill && !s.swapped && within(s.mode, e.param12 + s.extension),
      limit = kit.has(6) ? 5 : 3,
      cap = kit.has(1) ? 300 : 100;
    const etched = live && a === "etched" && s.joy === 100 && s.uses < limit,
      trigger = live && (etched || burst),
      reset = kit.has(6) && trigger && !within(s.reset, 7);
    const will = live ? (burst && kit.has(4) ? cap : Math.min(cap, s.will)) : 0;
    const gain =
      live && a === "ally" && s.damage > 0 && !within(s.lastWill, 0.1)
        ? (s.damage >= 10 * s.baseAtk
            ? 20 +
              (kit.talent("passive1").unlocked && s.damage >= 30 * s.baseAtk
                ? 60
                : 0)
            : 1) * (kit.has(1) ? 5 : 1)
        : 0;
    const facts: Fact[] = [],
      packets = attacks.packets(
        a,
        live ? e : kit.talent("combat1").parameters,
        facts,
      );
    if (live) for (const p of packets) p.element = "Cryo";
    const basic = live && ["normal", "charged"].includes(packets[0]?.kind);
    let joyHits =
      basic && !within(s.lastJoy, 0.1)
        ? Math.min(s.eligible || (a === "charged" ? 2 : 1), packets.length)
        : 0;
    if (basic && packets.length > 1 && s.gap2 >= 0) {
      // Only count hits with known spacing. A blocked hit does not restart the ICD.
      let elapsed = s.lastJoy < 0 ? Infinity : s.lastJoy;
      joyHits = 0;
      for (const gap of [0, s.gap2, s.gap3].slice(0, packets.length)) {
        if (gap < 0) break;
        elapsed += gap;
        if (elapsed + Number.EPSILON >= 0.1) {
          joyHits++;
          elapsed = 0;
        }
      }
    }
    const follow =
      basic && kit.has(2) && within(s.blade, 4) && !within(s.follow, 4);
    if (follow) packets.push(talentHit("Evilsbane Blade", "proc", "Cryo", 5));
    if (etched || burst)
      for (let i = 1; i <= (burst ? 6 : 4); i++)
        packets.push(
          talentHit(
            (burst ? "Judgment " : "Etched ") + i,
            burst ? "burst" : "skill",
            "Cryo",
            burst
              ? q.param1 * (1 + will * q.param2)
              : e.param17 * (1 + will * e.param18),
          ),
        );
    const atk =
      live && kit.talent("passive2").unlocked && within(s.reaction, 8);
    const extra =
      trigger && burst ? 1.65 : etched && kit.has(6) && s.pending ? 1.25 : 0;
    facts.push(
      {
        label: "Masterstroke remaining",
        value: skill
          ? e.param12
          : live
            ? e.param12 + s.extension - s.mode + extra
            : 0,
        unit: "s",
      },
      { label: "Skill level", value: Math.min(15, level + Number(high)) },
      {
        label: "High Spirits granted",
        value: skill && high ? duration : 0,
        unit: "s",
      },
      {
        label: "Etched uses left",
        value: skill
          ? limit
          : live
            ? Math.max(0, limit - s.uses - Number(etched))
            : 0,
      },
      {
        label: "Joy",
        value:
          !live || s.uses + Number(etched) >= limit
            ? 0
            : reset
              ? 100
              : etched
                ? 0
                : Math.min(100, s.joy + joyHits * 17),
      },
      {
        label: "Will to Win",
        value: trigger && !reset ? 0 : Math.min(cap, will + gain),
      },
      {
        label: "Normal and charged bonus granted",
        value: s.revelation && trigger && will >= cap / 2 ? 6 : 0,
        unit: "s",
      },
      { label: "Lohen and reacting ally ATK", value: atk ? 15 : 0, unit: "%" },
      {
        label: "Blade granted",
        value: kit.has(2) && trigger ? 4 : 0,
        unit: "s",
      },
      { label: "Other members EM for 8s", value: follow ? 200 : 0 },
      {
        label: "C6 extension pending",
        value: Number(reset || (kit.has(6) && live && s.pending && !etched)),
      },
      {
        label: "Energy restored",
        value:
          kit.has(4) &&
          ((skill && !s.full) || (burst && s.full && within(s.mode, 15)))
            ? 15
            : 0,
      },
      { label: "Skill cooldown", value: e.param19, unit: "s" },
      { label: "Burst cooldown", value: q.param3, unit: "s" },
      { label: "Energy cost", value: q.param4 },
    );
    return {
      packets,
      facts,
      buffs: [
        kit.buff("passive2", {
          id: "reaction",
          target: "self",
          effect: () => ({ stats: { atkPct: atk ? 0.15 : 0 } }),
        }),
        kit.buff("combat2", {
          id: "will",
          target: "self",
          when: ({ kind }) =>
            !!s.revelation &&
            within(s.empower, 6) &&
            (kind === "normal" || kind === "charged"),
          effect: () => ({ modifiers: { extraBonus: 0.4 } }),
        }),
        kit.buff(6, {
          id: "judgment",
          target: "self",
          when: () => etched || burst,
          effect: () => ({ stats: { critDamage: 1.75 } }),
        }),
      ],
    };
  },
} satisfies CombatAdapter;
