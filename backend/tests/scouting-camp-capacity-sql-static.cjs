#!/usr/bin/env node
'use strict';
// The Scouting Camp capacity model exists twice: once in TypeScript, which the
// Edge runtime uses to accept or refuse a dispatch, and once in SQL, which the
// snapshot function uses to tell the client how many slots it has. If the two
// drift, the screen offers a slot the server then refuses.
//
// This reads both and checks they agree on the milestone levels, the ceiling
// and the no-camp rule. It is a text check: it does not execute the SQL.
const assert = require('assert');
const fs = require('fs');
const path = require('path');

const root = path.resolve(__dirname, '..');
const ts = fs.readFileSync(path.join(root, 'src/server/exploration/scouting-camp-capacity.ts'), 'utf8');
const sql = fs.readFileSync(path.join(root, 'supabase/migrations/20261220120000_scouting_camp_additive_capacity_v1.sql'), 'utf8');

const tsMilestones = (/SCOUTING_CAMP_MILESTONE_LEVELS=\[([^\]]*)\]/.exec(ts) || [])[1];
assert.ok(tsMilestones, 'SCOUTING_CAMP_MILESTONE_LEVELS not found in scouting-camp-capacity.ts');
const levels = tsMilestones.split(',').map((part) => Number(part.trim()));
assert.ok(levels.length > 0 && levels.every(Number.isInteger), `unreadable milestone levels: ${tsMilestones}`);
assert.deepStrictEqual(levels, [...levels].sort((a, b) => a - b), 'milestone levels must be ascending');

const tsFacilityMax = Number((/SCOUTING_CAMP_FACILITY_MAX=(\d+)/.exec(ts) || [])[1]);
assert.ok(Number.isInteger(tsFacilityMax), 'SCOUTING_CAMP_FACILITY_MAX not found');

// Every milestone must have a matching threshold in the SQL function, and the
// SQL must not carry a threshold the TypeScript does not know about.
const sqlThresholds = [...sql.matchAll(/p_exploration_level,0\)>=(\d+)/g)].map((m) => Number(m[1]));
assert.deepStrictEqual(
  sqlThresholds.slice().sort((a, b) => a - b),
  levels.slice().sort((a, b) => a - b),
  `SQL thresholds ${JSON.stringify(sqlThresholds)} do not match TypeScript milestones ${JSON.stringify(levels)}`,
);

// The ceiling the SQL clamps to must equal the authored maximum.
const sqlCeiling = Number((/least\(\s*(\d+),/.exec(sql) || [])[1]);
assert.strictEqual(sqlCeiling, tsFacilityMax + levels.length, 'SQL capacity ceiling disagrees with SCOUTING_CAMP_CAPACITY_MAX');

// The facility clamp and the no-camp rule must both survive in SQL.
assert.ok(/least\(3,p_camp_level\)/.test(sql), 'SQL does not clamp the facility tier to 3');
assert.ok(/coalesce\(p_camp_level,0\)<=0 then 0/.test(sql), 'SQL does not refuse slots to a camp at tier 0');

// The snapshot must project the computed capacity, not the raw tier.
assert.ok(
  /'capacity',v_capacity/.test(sql),
  'scouting_snapshot_server_v1 still projects the raw camp level as capacity',
);
assert.ok(
  /v_capacity:=public\.scouting_camp_capacity_v1\(v_camp_level,coalesce\(v_account\.level,0\)\)/.test(sql),
  'the snapshot does not derive capacity from scouting_camp_capacity_v1',
);

console.log(`scouting camp capacity sql static: ok (milestones ${levels.join(', ')}, ceiling ${sqlCeiling})`);
