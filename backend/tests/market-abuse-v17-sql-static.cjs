'use strict';
/**
 * Static parity gate for the hidden V17 market abuse-control migration.
 *
 * It proves the stored limits cannot drift from
 * backend/online/market-abuse-limits-v17.ts, that the throttle is asserted in
 * both purchase paths AFTER the release guard and the V16 level gate but
 * BEFORE any mutation, that nothing is granted or approved, and that the
 * refusal never names a window or a ceiling.
 *
 * This is NOT a substitute for the disposable PG17 run in
 * backend/supabase/tests/run_market_v12_full_stack_ci.sh.
 */
const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');

const file=path.resolve(__dirname,'../supabase/migrations/20261206120000_market_abuse_controls_private_v17.sql');
const sql=fs.readFileSync(file,'utf8');
const policy=require(path.resolve(__dirname,'../dist/online/backend/online/market-abuse-limits-v17'));

// --- Shape: private, ungranted, approves nothing ---------------------------
assert.equal((sql.match(/^begin;$/gm)||[]).length,1);
assert.equal((sql.match(/^commit;$/gm)||[]).length,1);
assert.doesNotMatch(sql,/^\s*grant\s/im,'the migration must never grant access');
assert.match(sql,/alter table private\.market_abuse_limit_policy_v17 enable row level security/);
assert.match(sql,/revoke all on table private\.market_abuse_limit_policy_v17/);
assert.match(sql,/revoke all on function private\.market_abuse_usage_v17\(uuid,uuid\)/);
// Approval needs its own reviewed migration, like trading_enabled.
assert.match(sql,/constraint market_abuse_limit_policy_v17_unapproved_check check\(not owner_approved\)/);
// The release guards must not be touched here.
for(const flag of ['trading_enabled','snapshot_bridge_ready','equipment_transfers_enabled']){
 assert.doesNotMatch(sql,new RegExp('set\\s+'+flag),'the migration must not set '+flag);
 assert.doesNotMatch(sql,new RegExp('drop constraint[^;]*'+flag),
  'the migration must not drop the '+flag+' constraint');
}

// --- Seeds equal the authored catalog -------------------------------------
const ids=policy.MARKET_ABUSE_LIMIT_IDS_V17;
assert.equal(ids.length,5,'expected five V17 limits');
const seeds=sql.slice(sql.indexOf('insert into private.market_abuse_limit_policy_v17'),
 sql.indexOf('on conflict(limit_id)'));
for(const id of ids){
 const limit=policy.MARKET_ABUSE_LIMITS_V17[id];
 assert.equal(limit.ownerApproved,false,id+' must be seeded unapproved');
 assert.equal(limit.reviewStatus,'provisional_unapproved',id+' must be seeded unreviewed');
 const row=new RegExp("\\('"+id+"','"+limit.kind+"',"+limit.windowSeconds+","
  +limit.maxValue+",'provisional_unapproved',false,");
 assert.match(seeds,row,id+' is not seeded exactly as the catalog declares it');
}
// Nothing beyond the catalog may be seeded.
const seededIds=[...seeds.matchAll(/\('([a-z_]+)',/g)].map(match=>match[1]);
assert.deepEqual(seededIds.slice().sort(),ids.slice().sort(),
 'the migration seeds a limit the catalog does not declare, or misses one');

// --- Usage is measured over the immutable settlement ledger ---------------
const usage=sql.slice(sql.indexOf('$market_abuse_usage$'),
 sql.lastIndexOf('$market_abuse_usage$'));
assert.match(usage,/private\.market_completed_sale_history_v13/,
 'usage must be measured over the completed-sale ledger');
// Offers, holds and receipts are not evidence of a settled trade.
for(const table of ['market_sale_offers_v3','market_custody_holds_v1',
 'market_purchase_receipts_v3','market_gold_intents_v2']){
 assert.doesNotMatch(usage,new RegExp(table),
  'usage must not count '+table+': only settled sales may fill a quota');
}
// Every window comes from the policy row, so there is one number, not two.
assert.equal((usage.match(/make_interval\(secs=>l\.window_seconds\)/g)||[]).length,5,
 'each of the five windows must be read from its policy row');
assert.doesNotMatch(usage,/make_interval\(secs=>\s*\d/,'no window may be hardcoded in SQL');
for(const id of ids){
 assert.match(usage,new RegExp("l\\.limit_id='"+id+"'"),
  'usage must join the '+id+' policy row');
}
// The pair measurement must constrain BOTH accounts, or it is not a pair.
const pair=usage.slice(usage.indexOf("'counterpartyPairTrades'"));
assert.match(pair,/h\.buyer_account_id=p_buyer_account_id/);
assert.match(pair,/h\.seller_account_id=p_seller_account_id/);

// --- The assertion fails closed and leaks nothing -------------------------
const assertFn=sql.slice(sql.indexOf('$market_abuse_assert$'),
 sql.lastIndexOf('$market_abuse_assert$'));
assert.match(assertFn,/if not found or not v_limit\.owner_approved/,
 'a missing or unapproved limit row must refuse');
assert.match(assertFn,/if v_observed is null or v_observed<0/,
 'an unmeasured or nonsense measurement must refuse, not read as zero usage');
assert.match(assertFn,/v_projected:=v_observed\+v_contribution;/,
 "the purchase's own contribution must be counted");
assert.match(assertFn,/if v_projected>v_limit\.max_value/,
 'the ceiling must be inclusive: only exceeding it refuses');
// One opaque code everywhere, matching the client-facing message.
const raises=[...assertFn.matchAll(/raise exception '([a-z_]+)'/g)].map(match=>match[1]);
assert(raises.length>=5,'expected a refusal on every fail-closed branch');
assert.deepEqual([...new Set(raises)],['market_limit_reached'],
 'every V17 refusal must use one opaque code');
assert.equal(policy.marketAbusePlayerMessageV17(),'market_limit_reached',
 'the TypeScript player message must match the SQL error code');
for(const id of ids){
 const limit=policy.MARKET_ABUSE_LIMITS_V17[id];
 assert.doesNotMatch(assertFn,new RegExp('market_limit_reached[^;]*'+limit.maxValue),
  'the refusal must not leak '+id+"'s ceiling");
}

// --- Call ordering in both purchase paths ---------------------------------
for(const fn of ['market_purchase_stack_offer_v3','market_purchase_equipment_offer_v9']){
 const start=sql.indexOf('create or replace function private.'+fn+'(');
 assert(start>0,fn+' must be recreated with the gate');
 const body=sql.slice(start,sql.indexOf('$market_purchase$;',start));
 const gate=body.indexOf('market_assert_purchase_within_limits_v17');
 assert(gate>0,fn+' must assert the V17 limits');
 assert.equal(body.split('market_assert_purchase_within_limits_v17(').length-1,1,
  fn+' must assert the limits exactly once');
 const guard=body.indexOf('market_runtime_guard_v1');
 assert(guard>0&&guard<gate,fn+' must check the release guard before the throttle');
 const level=body.indexOf('market_assert_acquisition_level_v16');
 assert(level>0&&level<gate,fn+' must keep the V16 level gate ahead of the throttle');
 // Nothing may be written before the throttle.
 let mutations=0;
 for(const match of body.matchAll(/\n\s*(insert into|update) (private|public)\./g)){
  assert(match.index>gate,fn+' mutates state before the V17 throttle: '
   +match[0].trim());
  mutations++;
 }
 assert(mutations>=5,fn+' should still perform its settlement writes; found '+mutations);
 // The throttle must see the real gross, not the client's expectation.
 assert.match(body,/market_assert_purchase_within_limits_v17\(\s*p_buyer_account_id,v_seller_account_id,v_gross\)/,
  fn+' must measure the server-computed gross and the resolved seller');
 assert.doesNotMatch(body,/market_assert_purchase_within_limits_v17\([^)]*p_expected/,
  fn+' must never measure a client-supplied price');
}

console.log('PASS: V17 abuse limits match the authored catalog, measure only settled sales, throttle both purchase paths before any mutation, approve nothing and leak no thresholds');
