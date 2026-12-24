'use strict';
/**
 * Static guard for the V19 material-row migration.
 *
 * market-v19-depth-sql-disposable.cjs proves the behaviour on a real cluster.
 * What a running database cannot show is the shape of the change: that a fill
 * which settles up to ten offers at once did not quietly become a way around
 * the per-offer gates, and that the new read model did not open a hole in a
 * private schema that has never been granted to an API role.
 */
const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');

const ROOT=path.resolve(__dirname,'../..');
const FILE=path.join(ROOT,
 'backend/supabase/migrations/20261224191500_market_material_depth_and_fill_v19.sql');
const sql=fs.readFileSync(FILE,'utf8');

// --- Transaction shape -----------------------------------------------------
assert.equal((sql.match(/^begin;$/gm)||[]).length,1,'V19 must be one transaction');
assert.equal((sql.match(/^commit;$/gm)||[]).length,1,'V19 must be one transaction');

// --- Grants ----------------------------------------------------------------
assert.doesNotMatch(sql,/grant[^;]*on[^;]*private\./i,
 'no private object may be granted to anyone');
for(const role of ['anon','public','service_role']){
 assert.doesNotMatch(sql,new RegExp('grant execute on function [^;]*to [^;]*\\b'+role+'\\b','i'),
  'the V19 surface must not be granted to '+role);
}
const granted=[...sql.matchAll(/grant execute on function public\.([a-z0-9_]+)\(/gi)].map(m=>m[1]);
assert.deepEqual([...granted].sort(),
 ['market_buy_units_v19','market_depth_v19','market_material_v19'],
 'the set of player-reachable V19 routines changed');
assert.match(sql,/revoke all on table private\.market_eligible_resource_offers_v19\s*\n?\s*from public,anon,authenticated,service_role/,
 'the eligible-offer view must be revoked from every API role');
assert.match(sql,/revoke all on function private\.market_resource_fill_plan_v19/,
 'the private fill helpers must be revoked from every API role');

// --- Identity --------------------------------------------------------------
for(const match of sql.matchAll(/create or replace function public\.(market_[a-z0-9_]+)\(([^)]*)\)/gi)){
 const [,name,args]=match;
 assert.doesNotMatch(args,/account_id|p_actor|p_seller|p_buyer/i,
  name+' takes an account id from its caller; identity must come from auth.uid()');
}
assert.equal((sql.match(/raise exception 'auth_required'/g)||[]).length,3,
 'every granted V19 wrapper must refuse an anonymous caller');
assert.doesNotMatch(sql,/p_request_hash/,'a client must never supply a request hash');
assert.match(sql,/public\.market_request_hash_v18/,
 'the fill must derive its request hash server-side');

// --- The kill switch still closes everything -------------------------------
const wrappers=[...sql.matchAll(
 /create or replace function public\.(market_[a-z0-9_]+)\([\s\S]*?\$market_[a-z0-9_]+\$;/gi)];
assert.equal(wrappers.length,3,'expected three public V19 wrappers');
for(const [body,name] of wrappers){
 assert.ok(/market_runtime_guard_v1|market_price_guide_v18|market_resource_depth_v19/.test(body),
  name+' never consults the runtime guard, so the kill switch would not close it');
}

// --- The fill does not become a way around the per-offer gates -------------
const fill=wrappers.find(match=>match[1]==='market_buy_units_v19')[0];
assert.match(fill,/private\.market_purchase_stack_offer_v3/,
 'a fill must settle through the ordinary purchase routine');
for(const gate of ['market_assert_purchase_within_limits_v17',
 'market_assert_acquisition_level_v16','market_sale_tax_quote_v11']){
 assert.doesNotMatch(fill,new RegExp(gate),
  'the fill reimplements '+gate+'; the gates must stay inside the purchase routine, '
  +'where they run once per offer');
}
assert.doesNotMatch(fill,/update\s+(public|private)\./i,
 'the fill must not write any table itself: settlement belongs to the purchase routine');
assert.match(fill,/least\(v_actor::text,v_seller::text\)[\s\S]*greatest\(v_actor::text,v_seller::text\)/,
 'the fill must take the same pair locks in the same strict order as market_buy_v18');
assert.match(fill,/p_request_key\|\|'-'\|\|v_index/,
 'each offer in a fill needs its own idempotency key');
assert.match(fill,/market_fill_price_changed/,
 'a plan dearer than the quote the player saw must be refused');
assert.match(fill,/market_fill_not_available/,
 'an amount no prefix of listings can fill must be refused, not rounded');

// --- The fill is bounded ---------------------------------------------------
assert.match(sql,/p_max_offers integer default 10/,
 'the fill plan must cap how many offers one transaction settles');
assert.match(sql,/private\.market_resource_fill_plan_v19\(p_item_id,p_quantity,v_actor,10\)/,
 'the wrapper must pass the cap explicitly rather than rely on the default');

// --- The launch stays resources only ---------------------------------------
for(const untouched of ['market_equipment_guard_v8','market_item_policy_v1',
 'market_price_bands_v10','market_abuse_limit_policy_v17']){
 assert.doesNotMatch(sql,new RegExp('(update|alter table|insert into)[^;]*'+untouched,'i'),
  untouched+' must stay exactly as it is: V19 changes how the Market reads, not what it allows');
}
assert.match(sql,/asset_kind='resource'/,'the eligible view must be resources only');

// --- Grammar, not catalog functions ----------------------------------------
for(const grammar of ['least','greatest','coalesce','nullif','cast','extract']){
 assert.doesNotMatch(sql,new RegExp('pg_catalog\\.'+grammar+'\\s*\\('),
  'pg_catalog.'+grammar+'() is SQL grammar and fails at runtime; write it bare');
}

console.log('PASS: V19 grants only '+granted.length+' wrappers to authenticated, keeps the eligible '
 +'view and fill helpers private, caps one fill at 10 offers, and settles every one of them '
 +'through the unchanged purchase routine with its V16 and V17 gates intact');
