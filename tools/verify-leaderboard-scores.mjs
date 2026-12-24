// Facts that live in two languages and must agree. Scoring itself is tested on
// a real PostgreSQL by backend/supabase/tests/leaderboard_scores_v1.sql.
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
const read=path=>readFileSync(new URL('../'+path,import.meta.url),'utf8');
// The migration that last defined the board function.
const sql=read('backend/supabase/migrations/20261224120000_leaderboard_level_10_floor_v1.sql');
const types=read('backend/src/server/rankings/ranking-types.ts');
const adapter=read('backend/src/server/rankings/supabase-ranking-repository.ts');
const list=(text,pattern)=>[...text.match(pattern)[1].matchAll(/'([a-z_]+)'/g)].map(match=>match[1]);

const floor=read('apps/mobile/src/core/feature-unlocks.ts').match(/RANKINGS_UNLOCK_LEVEL=(\d+)/)[1];
const floors=[...sql.matchAll(/el\.value>=(\d+)/g)].map(match=>match[1]);
assert.ok(floors.length===2&&floors.every(value=>value===floor),'boards rank from the level that unlocks the screen');
assert.ok(sql.includes(`Reach Level ${floor} to appear on the Leaderboards.`),'and say the same number');

const served=list(sql,/IF p_board NOT IN \(([^)]*)\)/).sort();
const offered=['PROFESSION','ACCOUNT_STAT','GUILD'].flatMap(name=>list(types,new RegExp(`RANKING_${name}_BOARDS=\\[([^\\]]*)\\]`)));
assert.deepEqual(served,[...offered,'profession_total','achievement_score','dungeon_tier','dungeon_clears','dungeon_speed','guild'].sort(),'the SQL serves exactly the boards the backend accepts, besides Arena');

assert.ok(!/liveops_event|world_boss/.test(sql),'event and World Boss standings belong inside those features');
assert.ok(adapter.includes('private readonly v3Enabled=false'),'v2 stays the default until the switch is a decision of its own');
console.log('leaderboard scores contract PASS');
