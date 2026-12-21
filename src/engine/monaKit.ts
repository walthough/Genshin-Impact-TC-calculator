import {
  ageField,
  countField,
  standardAttacks,
  talentHit,
  within,
  type CombatAdapter,
  type Fact,
} from "./characterCombatDefinition";
const attacks = standardAttacks(4, 7);
export default {
  stats: ["atk"],
  actions: {
    ...attacks.actions,
    charged: { label: "Charged attack" },
    auto: { label: "Triggered C2 charged hit" },
    tick: { label: "Phantom tick" },
    explode: { label: "Phantom explosion" },
    sprint: { label: "Torrent and delayed Phantom" },
    burst: { label: "Apply Illusory Bubble" },
    pop: { label: "Bubble explosion" },
    vape: { label: "Other character Vaporizes" },
  },
  fields: {
    er: { label: "Total ER (%)", initial: 100, min: 0 },
    hexerei: countField("Rite unlocked with second Hexerei", 0, 1),
    bubble: ageField("Unpopped Bubble"),
    omen: ageField("Since Bubble popped"),
    extensions: countField("Prior Omen extensions", 0, 4),
    extend: ageField("Prior Omen extension"),
    active: countField("Mona active on hit", 1, 1),
    first: ageField("Mercury stack 1"),
    second: ageField("Mercury stack 2"),
    third: ageField("Mercury stack 3"),
    sprintTime: { label: "Torrent movement (s)", initial: 0, min: 0 },
    near: countField("Enemy nearby", 1, 1),
    torrentAge: ageField("Unspent C6 bonus"),
    seconds: countField("Eligible C6 seconds accumulated", 0, 3),
    c1: ageField("Last Omen hit by party"),
    c2: ageField("Last automatic Charged Attack"),
    roll: countField("C2 roll succeeds (20%)", 0, 1),
    guarantee: ageField("Burst with unused C2 guarantee"),
    mastery: ageField("Previous charged hit"),
  },
  evaluate(kit, action, s) {
    const n = kit.talent("combat1").parameters,
      e = kit.talent("combat2").parameters,
      q = kit.talent("combat3").parameters,
      d = kit.talent("combatsp").parameters;
    const packets = attacks.packets(action, n, "Hydro"),
      facts: Fact[] = [];
    const rite = !!s.hexerei,
      normal = action.startsWith("n"),
      charged = action === "charged" || action === "auto",
      burst = action === "burst",
      pop = action === "pop";
    const strike = normal || charged;
    const previous = rite ? s.extensions : 0;
    const omen =
      pop ||
      (!burst &&
        (within(s.bubble, q.param1) ||
          within(s.omen, q.param4 + previous * 2)));
    const add = rite && strike && s.active && omen && !within(s.extend, 0.5);
    const ext = burst ? 0 : Math.min(4, previous + Number(add));
    const proc =
      normal &&
      kit.has(2) &&
      !within(s.c2, 5) &&
      (s.roll || (rite && within(s.guarantee, 5)));
    if (action === "auto" && !kit.has(2)) throw new Error("Requires C2");
    if (charged) {
      packets.push(
        talentHit(
          "Charged splash",
          "charged",
          "Hydro",
          n.param5 * (kit.has(6) && rite && omen ? 2 : 1),
        ),
      );
      facts.push({
        label: "Stamina cost",
        value: action === "auto" ? 0 : n.param6,
      });
    }
    if (normal)
      facts.push({
        label: "Resolve C2 charged hit separately",
        value: Number(proc),
      });
    if (action === "tick" || action === "explode") {
      packets.push(
        talentHit(
          "Phantom",
          "skill",
          "Hydro",
          action === "tick" ? e.param1 : e.param2,
        ),
      );
      facts.push({ label: "Skill cooldown", value: e.param5, unit: "s" });
    }
    if (action === "sprint") {
      facts.push({
        label: "Stamina cost",
        value: d.param1 + d.param2 * s.sprintTime,
      });
      if (kit.talent("passive1").unlocked && s.near && s.sprintTime >= 2) {
        packets.push(
          talentHit("Delayed Phantom", "skill", "Hydro", 0.5 * e.param2),
        );
        facts.push({ label: "Phantom duration", value: 2, unit: "s" });
      }
    }
    if (burst)
      facts.push(
        { label: "Bubble duration", value: q.param1, unit: "s" },
        { label: "Energy cost", value: q.param6 },
        { label: "Cooldown", value: q.param5, unit: "s" },
      );
    if (pop)
      packets.push(talentHit("Illusory Bubble", "burst", "Hydro", q.param2));
    const ages = [s.first, s.second, s.third];
    const stacks = rite ? ages.filter((a) => within(a, 8)).length : 0;
    const gain =
      rite && strike && s.active && !ages.some((a) => within(a, 0.1));
    const consume = action === "vape";
    const reaction = rite ? 24 : 15;
    const hit = packets.length > 0 || consume;
    facts.push(
      {
        label: "Omen bonus",
        value: burst || omen ? q.param10 * 100 : 0,
        unit: "%",
      },
      { label: "Post-pop duration", value: q.param4 + 2 * ext, unit: "s" },
      {
        label: "Mercury stacks after event",
        value: consume ? 0 : Math.min(3, stacks + Number(gain)),
      },
      {
        label: "Mercury Vaporize bonus",
        value: consume ? 5 * stacks : 0,
        unit: "%",
      },
      {
        label: "C1 reaction bonus before hit",
        value: kit.has(1) && within(s.c1, 8) ? reaction : 0,
        unit: "%",
      },
      {
        label: "C1 reaction bonus after hit",
        value: kit.has(1) && (within(s.c1, 8) || (hit && omen)) ? reaction : 0,
        unit: "%",
      },
      {
        label: "Party EM after hit",
        value:
          rite && kit.has(2) && (charged || within(s.mastery, 12)) ? 80 : 0,
      },
    );
    return {
      packets,
      facts,
      buffs: [
        kit.buff("passive2", {
          id: "destiny",
          target: "self",
          effect: () => ({ modifiers: { extraBonus: s.er * 0.002 } }),
        }),
        kit.buff("combat3", {
          id: "omen",
          target: "team",
          when: () => omen,
          effect: () => ({ modifiers: { extraBonus: q.param10 } }),
        }),
        kit.buff(4, {
          id: "prophecy",
          target: "team",
          when: () => omen,
          effect: (c) => ({
            stats: { critRate: 0.15, critDamage: rite && c.hexerei ? 0.15 : 0 },
          }),
        }),
        kit.buff(6, {
          id: "torrent",
          target: "self",
          when: (c) => within(s.torrentAge, 8) && c.kind === "charged",
          effect: () => ({ modifiers: { extraBonus: 0.6 * s.seconds } }),
        }),
      ],
    };
  },
} satisfies CombatAdapter;
