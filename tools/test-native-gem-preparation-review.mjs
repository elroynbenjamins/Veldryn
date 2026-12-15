import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {buildPreparationReview} from './build-native-gem-preparation-review.mjs';
for(const profile of ['fresh','chest-prepared']){
 const sql=buildPreparationReview(profile);
 assert.equal(sql,buildPreparationReview(profile));
 assert.deepEqual(sql.match(/^(?:begin|commit|rollback);$/gim),['begin;','rollback;']);
 assert.match(sql,/native_gem_atomic_preparation_rehearsed/);
 assert.match(sql,/disabled_chest_contract_mismatch/);
 assert.match(sql,/native_preparation_guard_missing/);
 assert.match(sql,/native_preparation_acl_mismatch/);
 assert.match(sql,/native_gem_reward_versioned_cutover_v2.sql|native-gem-reward-versioned-cutover-v2.sql/);
 assert.equal(sql.includes('Source backend/supabase/migrations/20261214211514_'),profile==='fresh');
 assert.equal(sql.includes('Source backend/supabase/migrations/20261214212243_'),profile==='fresh');
 assert.equal(sql.includes('Source backend/supabase/migrations/20261214215525_'),profile==='fresh');
 assert.doesNotMatch(sql,/Source .*native-gem-reward-activate-v2.sql|Source .*native-effect-gem-chest-activate-v2.sql/);
 assert.throws(()=>buildPreparationReview(profile,p=>Buffer.concat([readFileSync(new URL('../'+p,import.meta.url)),Buffer.from('\n-- drift')])),/reviewed SQL changed/);
}
assert.throws(()=>buildPreparationReview('production'),/profile must be/);
console.log('PASS deterministic exact SQL assembly, profile separation, drift rejection and rollback-only transaction');
