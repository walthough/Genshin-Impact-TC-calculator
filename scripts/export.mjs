import { DatabaseSync } from "node:sqlite";
import { mkdirSync, writeFileSync } from "node:fs";
import assert from "node:assert/strict";
const db = new DatabaseSync("genshin-7.2-with-prerelease.sqlite", {
  readOnly: true,
});
const one = (q) => db.prepare(q).get();
const version = one(
  "select value from metadata where key='game_version'",
).value;
const character = one(
  "select name,ascension_stat,base_crit_rate,base_crit_damage from character where slug='hutao'",
);
assert.equal(character.ascension_stat, "FIGHT_PROP_CRITICAL_HURT");

const hit = one(
  "select label, template from talent_attribute where kit_slug='hutao' and slot='combat1' and row_number=1",
);
assert.equal(hit.template, "{param1:F1P}");
function series(query, length) {
  const values = db.prepare(query).all();
  assert.equal(values.length, length);
  for (const [i, row] of values.entries())
    assert(row.n === i + 1 && Number.isFinite(row.v));
  return values.map((row) => row.v);
}
const talent = series(
  "select level n,value v from talent_parameter where kit_slug='hutao' and slot='combat1' and parameter='param1' and level between 1 and 10 order by level",
  10,
);
assert.equal(
  one(
    "select template from talent_attribute where kit_slug='hutao' and slot='combat2' and row_number=2",
  ).template,
  "{param2:F2P} Max HP",
);
const skill = series(
  "select level n,value v from talent_parameter where kit_slug='hutao' and slot='combat2' and parameter='param2' and level between 1 and 10 order by level",
  10,
);
character.levels = db
  .prepare(
    "select level,ascension,base_atk,base_hp,base_def,ascension_bonus from character_level_stat where character_slug='hutao' and level<=90 order by level,ascension",
  )
  .all();
assert.equal(character.levels.at(-1).level, 90);
const weapons = db
  .prepare(
    "select slug,name,weapon_type,rarity,substat_type,passive_name,source_status from weapon order by name",
  )
  .all();
const levels = db.prepare(
  "select level,ascension,base_atk,substat_value from weapon_level_stat where weapon_slug=? and level<=90 order by level,ascension",
);
const ranks = db.prepare(
  "select rank,description from weapon_refinement where weapon_slug=? order by rank",
);
const params = db.prepare(
  "select numeric_value,display_value from weapon_refinement_parameter where weapon_slug=? and rank=? order by position",
);
for (const item of weapons) {
  item.levels = levels.all(item.slug);
  item.ranks = ranks.all(item.slug).map((r, i) => {
    assert.equal(r.rank, i + 1, item.slug);
    const parameters = params.all(item.slug, r.rank);
    // Keep positional indices aligned when one parameter represents a stack table.
    const tables = parameters.map(({ display_value: text }) => {
      if (!text.includes("/")) return [];
      assert(text.endsWith("%"), item.slug);
      const tiers = text
        .split("/")
        .map((part) => Number(part.replace("%", "")) / 100);
      assert(tiers.every(Number.isFinite), item.slug);
      return tiers;
    });
    const values = parameters.map(
      ({ numeric_value: n, display_value: text }, j) => {
        if (tables[j].length) return 0;
        const value = n ?? (/^\d+\.$/.test(text) ? Number(text) : NaN);
        assert(Number.isFinite(value), item.slug);
        return value;
      },
    );
    // Exaiphanes adds a Traveler resonance passive at R2. The archive
    // drops the two fixed timers from its parameter list at the same rank.
    if (item.slug === "exaiphanesblade" && r.rank > 1) {
      assert.equal(values.length, 2);
      values.splice(1, 0, 8);
      values.push(5);
      tables.splice(1, 0, []);
      tables.push([]);
    }
    return { ...r, tables, values };
  });
  assert(
    item.passive_name ? [1, 5].includes(item.ranks.length) : !item.ranks.length,
    item.slug,
  );
  for (const r of item.ranks) {
    assert.equal(r.values.length, item.ranks[0].values.length, item.slug);
    assert.deepEqual(
      r.tables.map((t) => t.length),
      item.ranks[0].tables.map((t) => t.length),
      item.slug,
    );
    if (item.ranks.length > 1) assert(r.values.length, item.slug);
  }
}
const polearms = weapons.filter((x) => x.weapon_type === "Polearm");
// Many weapons share the same progression. Keep one copy of each curve in the browser bundle.
const curves = [];
function curve(values) {
  const key = JSON.stringify(values);
  const index = curves.findIndex((v) => JSON.stringify(v) === key);
  return index < 0 ? curves.push(values) - 1 : index;
}
const items = polearms.map(({ levels, ...item }) => ({
  ...item,
  level: curve(levels.map((x) => x.level)),
  ascension: curve(levels.map((x) => x.ascension)),
  attack: curve(levels.map((x) => x.base_atk)),
  secondary: curve(levels.map((x) => x.substat_value)),
}));
db.close();
mkdirSync("src/data/generated", { recursive: true });
for (const [name, value] of Object.entries({
  weapons,
  polearms: { items, curves },
  manifest: {
    version,
    characters: ["hutao"],
    weapons: weapons
      .filter((x) => x.source_status !== "unobtainable_archive_entry")
      .map((x) => x.slug),
  },
  hutao: { ...character, skill, talent, hit: hit.label },
}))
  writeFileSync("src/data/generated/" + name + ".json", JSON.stringify(value));
