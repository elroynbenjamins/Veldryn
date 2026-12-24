'use strict';
/**
 * Static guard for the two V18 migrations: the authenticated surface and the
 * release activation.
 *
 * The end-to-end behaviour is proved on a disposable cluster by
 * market-v18-launch-sql-disposable.cjs. What a running database cannot show is
 * the shape of the change itself:
 *  - the activation migration is generated, so its numbers cannot drift from
 *    backend/online/market-release-policy-v18.ts;
 *  - no private routine or table is ever granted to an API role;
 *  - no wrapper takes an account id from its caller;
 *  - the equipment gate is never touched, which is what keeps the launch to
 *    resources only.
 */
const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const {execFileSync}=require('node:child_process');

const ROOT=path.resolve(__dirname,'../..');
const MIGRATIONS=path.join(ROOT,'backend/supabase/migrations');
const SURFACE=path.join(MIGRATIONS,'20261224191000_market_authenticated_surface_v18.sql');
const ACTIVATION=path.join(ROOT,'backend/supabase/release-candidates/market_release_activation_v18.sql');
const surface=fs.readFileSync(SURFACE,'utf8');
const activation=fs.readFileSync(ACTIVATION,'utf8');
const policy=require(path.join(ROOT,'backend/dist/online/backend/online/market-release-policy-v18.js'));

// --- The activation migration is generated, not typed ----------------------
execFileSync(process.execPath,
 [path.join(ROOT,'tools/generate-market-release-activation-v18.mjs'),'--check'],
 {stdio:'pipe'});

// --- Surface: transaction shape and grants ---------------------------------
for(const [name,sql] of [['surface',surface],['activation',activation]]){
 assert.equal((sql.match(/^begin;$/gm)||[]).length,1,name+' must be one transaction');
 assert.equal((sql.match(/^commit;$/gm)||[]).length,1,name+' must be one transaction');
}
assert.doesNotMatch(surface,/grant[^;]*on[^;]*private\./i,
 'no private object may be granted to anyone');
assert.doesNotMatch(activation,/^\s*grant\s/im,'the activation migration grants nothing');
for(const role of ['anon','public','service_role']){
 assert.doesNotMatch(surface,new RegExp('grant execute on function [^;]*to [^;]*\\b'+role+'\\b','i'),
  'the market surface must not be granted to '+role);
}
const granted=[...surface.matchAll(/grant execute on function public\.([a-z0-9_]+)\(/gi)].map(m=>m[1]);
assert.deepEqual([...granted].sort(),[
 'market_browse_v18','market_buy_v18','market_cancel_offer_v18','market_inbox_claim_v4',
 'market_inbox_state_v4','market_list_resource_v18','market_my_offers_v18',
 'market_price_guide_v18','market_status_v18',
],'the set of player-reachable market routines changed');
for(const helper of ['market_actor_v18','market_request_hash_v18']){
 assert.doesNotMatch(surface,new RegExp('grant execute on function public\\.'+helper),
  helper+' is an internal helper and must stay ungranted');
}

// --- No wrapper may be told who it is --------------------------------------
for(const match of surface.matchAll(/create or replace function public\.(market_[a-z0-9_]+)\(([^)]*)\)/gi)){
 const [,name,args]=match;
 assert.doesNotMatch(args,/account_id|p_actor|p_seller|p_buyer/i,
  name+' takes an account id from its caller; identity must come from auth.uid()');
}
assert.match(surface,/select auth\.uid\(\)/,'the actor must be resolved from auth.uid()');
// Every wrapper refuses an anonymous caller before doing anything.
assert.equal((surface.match(/raise exception 'auth_required'/g)||[]).length,9,
 'every granted wrapper must refuse an anonymous caller');
// Hashes are derived, never accepted.
assert.doesNotMatch(surface,/p_request_hash/,'a client must never supply a request hash');
assert.match(surface,/pg_catalog\.sha256/,'the request hash must be derived server-side');
// GREATEST/LEAST/COALESCE are grammar, not catalog functions: qualifying them
// raises at runtime, which is how a previous market migration broke on PG17.
for(const grammar of ['least','greatest','coalesce','nullif']){
 assert.doesNotMatch(surface,new RegExp('pg_catalog\\.'+grammar+'\\('),
  'pg_catalog.'+grammar+'() is not a function and fails at runtime');
 assert.doesNotMatch(activation,new RegExp('pg_catalog\\.'+grammar+'\\('),
  'pg_catalog.'+grammar+'() is not a function and fails at runtime');
}

// --- Activation: exactly the gates the launch needs, and no more -----------
const dropped=[...activation.matchAll(/drop constraint if exists ([a-z0-9_]+)/gi)].map(m=>m[1]);
assert.deepEqual([...dropped].sort(),[
 'market_abuse_limit_policy_v17_unapproved_check',
 'market_item_policy_v1_tradable_check',
 'market_listing_lot_policies_v11_unapproved_check',
 'market_price_bands_v10_unapproved_check',
 'market_runtime_guard_v1_snapshot_bridge_ready_check',
 'market_runtime_guard_v1_trading_enabled_check',
],'the set of launch gates this migration drops changed');
for(const untouched of ['market_equipment_guard_v8','market_equipment_tier_bands_v10']){
 assert.doesNotMatch(activation,new RegExp('(update|alter table)[^;]*'+untouched,'i'),
  untouched+' must stay exactly as it is: the launch is resources only');
}
assert.match(activation,/market_v18_equipment_must_stay_disabled/,
 'the migration must assert, not assume, that equipment stays disabled');

// --- Activation values equal the approved policy ---------------------------
const catalog=policy.marketLaunchCatalogV18();
for(const row of catalog){
 assert.ok(activation.includes("('"+row.itemId+"','resource',"+policy.marketFeeAdjustedFloorV22(row)+','+row.maxUnitPrice+','
  +row.vendorUnitGold+','+policy.MARKET_RESOURCE_FEE_BASIS_POINTS_V22+',true)'),
  row.itemId+"'s corridor is missing or differs from the approved policy");
 assert.ok(activation.includes("('"+row.itemId+"','resource',true,'unbound')"),
  row.itemId+' is priced but not marked tradable');
 assert.ok(activation.includes("('"+row.itemId+"',"+row.minimumLot+',true)'),
  row.itemId+"'s lot policy is missing or differs");
}
for(const row of policy.marketWithheldDraftsV18()){
 assert.ok(!activation.includes("('"+row.itemId+"','resource',true,'unbound')"),
  row.itemId+' is withheld but the migration makes it tradable');
}
for(const id of policy.MARKET_ABUSE_LIMIT_IDS_V18){
 const limit=policy.MARKET_APPROVED_ABUSE_LIMITS_V18[id];
 assert.ok(activation.includes("('"+id+"','"+limit.kind+"',"+limit.windowSeconds+','
  +limit.maxValue+",'owner_approved',true,"),id+"'s ceiling differs from the approved policy");
}

console.log('PASS: the V18 surface grants only '+granted.length+' wrappers to authenticated, takes no '
 +'account id from a client, and the generated activation migration drops exactly '+dropped.length
 +' launch gates for '+catalog.length+' resources with equipment left disabled');
