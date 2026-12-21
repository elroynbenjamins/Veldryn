#!/usr/bin/env node
'use strict';
// Holds the one property that makes dungeon boss loot trustworthy: what a boss
// ADVERTISES and what it PAYS come from the same list.
//
// They are written twice, in two languages, and only one of them is checked by
// a compiler. DUNGEON_BOSS_VARIANTS in dungeon-boss-rotation.ts is what the
// client preview reads; the case branches inside settle_coop_gem_reward_v1 are
// what actually mints the gem. Nothing but review connected them.
//
// WHY THIS EXISTS. Frostmarch shipped its TypeScript authoring first and its
// SQL branch second. In between, EXP_005 fell through to the else arm: the
// preview knew the families, the trigger set v_families to null, and a clear
// paid nothing at all. That is invisible from either file alone -- each is
// internally consistent -- and tsc cannot see the SQL. A silent no-pay bug in
// reward settlement is close to the worst kind, because the run looks like it
// worked. So the property is checked instead of trusted.
//
// The set of dungeons that MUST settle is not restated here. It is read out of
// nativeDungeonBossRewardPreviewV2's allowlist, which is the list of dungeons
// whose odds may be shown. A dungeon that can show odds must be able to pay
// them, so adding one there without an SQL branch fails here.
const assert = require('assert');
const fs = require('fs');
const path = require('path');

const BACKEND = path.resolve(__dirname, '..');
const ROTATION_TS = path.join(BACKEND, 'src/server/expeditions/content/dungeon-boss-rotation.ts');
const CATALOG_TS = path.join(BACKEND, 'src/server/equipment/gems/gem-catalog-v1.ts');
const MIGRATIONS = path.join(BACKEND, 'supabase/migrations');

const rotation = fs.readFileSync(ROTATION_TS, 'utf8');
const catalog = fs.readFileSync(CATALOG_TS, 'utf8');

// ---------------------------------------------------------------- TypeScript

// Balanced read of the object literal, so a nested brace in a boss name cannot
// truncate the table and quietly shrink what this guard compares.
function objectBodyAfter(source, marker) {
  const at = source.indexOf(marker);
  assert(at !== -1, 'cannot find ' + marker + ' in ' + ROTATION_TS);
  const start = source.indexOf('{', at + marker.length);
  assert(start !== -1, marker + ' is not followed by an object literal');
  let depth = 1;
  let i = start + 1;
  while (i < source.length && depth > 0) {
    if (source[i] === '{') depth++;
    else if (source[i] === '}') depth--;
    i++;
  }
  assert(depth === 0, marker + ' object literal is unbalanced');
  return source.slice(start + 1, i - 1);
}

const tsTable = Object.create(null);
const tsBody = objectBodyAfter(rotation, 'DUNGEON_BOSS_VARIANTS');
const tsGroup = /([A-Z]+_[0-9]+)\s*:\s*\[([\s\S]*?)\n\s*\]\s*,/g;
let group;
while ((group = tsGroup.exec(tsBody))) {
  const bosses = Object.create(null);
  const variant = /\{\s*bossId\s*:\s*'([A-Z0-9_]+)'\s*,\s*name\s*:\s*'[^']*'\s*,\s*gemFamilies\s*:\s*\[([^\]]*)\]\s*\}/g;
  let row;
  while ((row = variant.exec(group[2]))) bosses[row[1]] = quoted(row[2]);
  tsTable[group[1]] = bosses;
}

function quoted(list) {
  return (list.match(/'([^']+)'/g) || []).map(function (s) { return s.slice(1, -1); });
}

// The dungeons allowed to advertise odds, read from the preview's own allowlist.
const allowlist = /nativeDungeonBossRewardPreviewV2[\s\S]*?if\s*\(\s*!\s*\[([^\]]*)\]\s*\.includes/.exec(rotation);
assert(allowlist, 'cannot find the preview allowlist in nativeDungeonBossRewardPreviewV2');
const mustSettle = quoted(allowlist[1]);

// Every family the catalog actually defines. A family that is not here mints a
// raw_gem item id nothing can redeem.
const knownFamilies = new Set(
  (catalog.match(/familyId\s*:\s*'([a-z0-9_]+)'/g) || [])
    .map(function (s) { return /'([a-z0-9_]+)'/.exec(s)[1]; }));

// ----------------------------------------------------------------------- SQL

// The live definition is the LAST migration that redefines the function, not
// the first: an older migration naming EXP_005 must not satisfy this guard
// after a later one drops it.
const chain = fs.readdirSync(MIGRATIONS)
  .filter(function (name) { return /^[0-9]{14}_.*\.sql$/.test(name); })
  .sort();
let live = null;
chain.forEach(function (name) {
  const sql = fs.readFileSync(path.join(MIGRATIONS, name), 'utf8');
  if (/create\s+or\s+replace\s+function\s+public\.settle_coop_gem_reward_v1\s*\(/i.test(sql)) {
    live = { name: name, sql: sql };
  }
});
assert(live, 'no migration defines public.settle_coop_gem_reward_v1');

const sqlTable = Object.create(null);
const sqlGroup = /when\s*'([A-Z]+_[0-9]+)'\s*then\s*case\s+v_boss_id([\s\S]*?)end\s+case\s*;/gi;
let branch;
while ((branch = sqlGroup.exec(live.sql))) {
  const bosses = Object.create(null);
  const arm = /when\s*'([A-Z0-9_]+)'\s*then\s*v_families\s*:=\s*array\[([^\]]*)\]\s*;\s*v_effect_families\s*:=\s*array\[([^\]]*)\]\s*;/gi;
  let row;
  while ((row = arm.exec(branch[2]))) bosses[row[1]] = { families: quoted(row[2]), effects: quoted(row[3]) };
  sqlTable[branch[1]] = bosses;
}

// ------------------------------------------------------------------- Compare

assert(mustSettle.length >= 3 && Object.keys(tsTable).length >= 3 && Object.keys(sqlTable).length >= 2,
  'the parse broke (allowlist=' + mustSettle.length + ' ts=' + Object.keys(tsTable).length +
  ' sql=' + Object.keys(sqlTable).length + '); this guard would verify almost nothing');

let bossesChecked = 0;
mustSettle.forEach(function (expeditionId) {
  const ts = tsTable[expeditionId];
  const sql = sqlTable[expeditionId];
  assert(ts, expeditionId + ' may advertise boss gem odds but has no DUNGEON_BOSS_VARIANTS entry');
  assert(sql, expeditionId + ' may advertise boss gem odds but settle_coop_gem_reward_v1 (' +
    live.name + ') has no branch for it, so a clear falls through to the else arm and pays ' +
    'no gem, no recipe and no catalyst, and does not even advance its pity counter');

  assert.deepEqual(Object.keys(sql).sort(), Object.keys(ts).sort(),
    expeditionId + ' advertises a different set of bosses than it settles (' + live.name + ')');

  Object.keys(ts).forEach(function (bossId) {
    assert.deepEqual(sql[bossId].families, ts[bossId],
      bossId + ' advertises [' + ts[bossId].join(', ') + '] but settles [' +
      sql[bossId].families.join(', ') + '] in ' + live.name);

    // v_effect_families drives the recipe roll and must be exactly the effect
    // families of the same list, in the same order: a stat family leaking in
    // would mint recipe_gem_<stat> knowledge that no recipe matches.
    assert.deepEqual(sql[bossId].effects, ts[bossId].filter(function (f) { return f.startsWith('effect_'); }),
      bossId + ' recipe pool is not the effect families of its gem pool in ' + live.name);

    ts[bossId].forEach(function (family) {
      assert(knownFamilies.has(family),
        bossId + ' drops "' + family + '", which gem-catalog-v1.ts does not define; ' +
        'the minted raw_gem id would be unredeemable');
    });
    bossesChecked++;
  });
});

// Non-vacuity: the comparison must actually reject a mismatch.
assert.throws(function () { assert.deepEqual(['a', 'b'], ['b', 'a']); },
  'family comparison ignores order, so a reordered SQL pool would pass while rolling different odds');
assert(!knownFamilies.has('effect_not_a_family'),
  'the family catalog parse is over-permissive and would accept a typo');

console.log('PASS: all ' + bossesChecked + ' bosses across ' + mustSettle.join(', ') +
  ' advertise exactly the gem families settle_coop_gem_reward_v1 pays (' + live.name +
  '), every recipe pool is the effect subset of its gem pool, and every family is in the catalog');