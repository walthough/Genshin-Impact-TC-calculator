import assert from "node:assert/strict";
export function exportKits(db) {
  const kits = db
    .prepare("select slug,name,element from kit order by name")
    .all();
  const talents = db.prepare(
    "select slot,name,description from talent where kit_slug=? order by slot",
  );
  const attributes = db.prepare(
    "select label,template from talent_attribute where kit_slug=? and slot=? order by row_number",
  );
  const parameters = db.prepare(
    "select parameter,level,value from talent_parameter where kit_slug=? and slot=? order by parameter,level",
  );
  const stars = db.prepare(
    "select rank,name,description from constellation where kit_slug=? order by rank",
  );
  for (const kit of kits) {
    kit.talents = talents.all(kit.slug);
    for (const talent of kit.talents) {
      const keys = [kit.slug, talent.slot];
      talent.attributes = attributes.all(...keys);
      talent.parameters = {};
      for (const { parameter, level, value } of parameters.all(...keys)) {
        const list = (talent.parameters[parameter] ??= []);
        assert(
          level === list.length + 1 && Number.isFinite(value),
          keys.join("/"),
        );
        list.push(value);
      }
    }
    kit.constellations = stars.all(kit.slug);
    for (const star of kit.constellations) {
      if (!/maximum upgrade level/i.test(star.description)) continue;
      const matches = kit.talents.filter(
        (t) => t.slot.startsWith("combat") && star.description.includes(t.name),
      );
      assert.equal(matches.length, 1, kit.slug);
      assert(/by 3|by 3 Levels/i.test(star.description), kit.slug);
      star.boost = matches[0].slot;
    }
  }
  return kits;
}
