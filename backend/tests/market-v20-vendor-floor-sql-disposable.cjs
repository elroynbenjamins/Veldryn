'use strict';
/**
 * Player Market V20 vendor floor, on a disposable in-process PostgreSQL
 * (PGlite). No server, no Docker, nothing shared.
 *
 * The rule: no corridor the server quotes may let a seller list below what the
 * game's own vendor pays for the same unit, net of the 5% fee. V18 established
 * that for the 27 launch materials by rebasing each floor on its vendor price.
 * Equipment never had it enforced. It happens to hold today -- the tier anchors
 * sit several times above vendor value even for the worst copy -- but nothing
 * made it hold, and a gear quote is the stored floor scaled by
 * `rarity x quality x enhancement`, where the quality term bottoms out at 0.70.
 * So the margin could be spent silently by lowering an anchor or approving a
 * new per-item gear corridor.
 *
 * What this proves against the committed SQL rather than a model of it:
 *  - the V20 migration installs on top of the whole V19 chain;
 *  - all 27 launch materials carry the vendor price they were checked against,
 *    and their quoted corridors are byte-for-byte what V18 approved;
 *  - the table refuses a corridor whose floor does not clear its vendor price,
 *    and refuses to approve one that declares no vendor price at all;
 *  - an equipment corridor that clears the vendor when stored but would NOT
 *    clear it once scaled down for a common, quality-0, unenhanced copy is
 *    quoted at the clamped floor instead -- this is the case that has no live
 *    example today and is the whole reason the clamp exists;
 *  - a vendor floor above the corridor cap fails closed rather than quoting;
 *  - equipment priced from the per-tier fallback alone is refused, because a
 *    tier anchor cannot say what the vendor pays for one specific piece;
 *  - equipment transfers are still off and no API role gained anything.
 */
const assert=require('node:assert/strict');
const {readFileSync}=require('node:fs');
const {join}=require('node:path');
const {mkdtempSync,rmSync}=require('node:fs');
const {tmpdir}=require('node:os');
const {PGlite}=require('@electric-sql/pglite');

const ROOT=join(__dirname,'..');
const MIGRATIONS=join(ROOT,'supabase/migrations');
const CHAIN=[...require('./market-migration-chain.cjs'),
 '20261223090000_market_vendor_floor_guard_v20.sql'];
const policy=require(join(ROOT,'dist/online/backend/online/market-release-policy-v18.js'));
const floor=require(join(ROOT,'dist/online/backend/online/market-vendor-floor-v20.js'));

async function main(){
 const dir=mkdtempSync(join(tmpdir(),'market-v20-'));
 const db=new PGlite(dir);
 try{
  await db.exec(readFileSync(join(ROOT,
   'supabase/tests/player_market_concurrency_bootstrap_ci_v6.sql'),'utf8'));
  await db.exec(`create or replace function auth.uid() returns uuid
    language sql stable as $$
      select nullif(current_setting('request.jwt.claim.sub',true),'')::uuid $$;`);
  for(const file of CHAIN)await db.exec(readFileSync(join(MIGRATIONS,file),'utf8'));
  console.log('ok: '+CHAIN.length+' market migrations install on an empty cluster, V20 included');

  const call=async(sql,params=[])=>(await db.query(sql,params)).rows[0];
  const json=async(sql,params=[])=>Object.values(await call(sql,params))[0];
  const refuses=async(code,sql,params=[])=>{
   await assert.rejects(()=>db.query(sql,params),error=>{
    assert.match(String(error.message),new RegExp(code),
     'expected '+code+', got: '+error.message);return true;});
  };
  const quote=(itemId,kind,attributes='{}')=>json(
   'select private.market_quote_price_band_v10($1,$2,$3::jsonb)',[itemId,kind,attributes]);

  // --- Every launch material declares what it was checked against ----------
  const catalog=policy.marketLaunchCatalogV18();
  assert.equal(catalog.length,27,'the launch catalog changed size');
  for(const band of catalog){
   const row=await call(`select min_unit_price,max_unit_price,vendor_unit_gold,approved
     from private.market_price_bands_v10 where item_id=$1 and asset_kind='resource'`,[band.itemId]);
   assert.equal(Number(row.vendor_unit_gold),band.vendorUnitGold,
    band.itemId+' stores the wrong vendor price');
   assert.equal(row.approved,true,band.itemId+' is not approved');
   // V20 must not move a single material corridor.
   const quoted=await quote(band.itemId,'resource');
   assert.equal(quoted.approved,true,band.itemId+' lost its quote');
   assert.equal(Number(quoted.minUnitPrice),band.minUnitPrice,
    band.itemId+' floor moved; V18 already rebased every material');
   assert.equal(Number(quoted.maxUnitPrice),band.maxUnitPrice,
    band.itemId+' cap moved');
   assert.equal(Number(quoted.minUnitPrice),floor.marketVendorFloorV20(band.itemId),
    band.itemId+' SQL and policy disagree about the floor');
  }

  // --- The table refuses a floor that does not clear the vendor -----------
  await refuses('market_price_band_clears_vendor_v20',
   `update private.market_price_bands_v10 set min_unit_price=vendor_unit_gold
      where item_id='AMBERGLASS'`);
  // One Gold under the approved floor is already too low: 190 is exactly the
  // lowest price that still nets AMBERGLASS's 180 Gold vendor value.
  await refuses('market_price_band_clears_vendor_v20',
   `update private.market_price_bands_v10 set min_unit_price=189
      where item_id='AMBERGLASS'`);
  assert.equal(Number(await json(
   `select min_unit_price from private.market_price_bands_v10 where item_id='AMBERGLASS'`)),190,
   'a refused update must leave the corridor alone');

  // --- An approved corridor must declare a vendor price -------------------
  await refuses('market_approved_band_declares_vendor_v20',
   `insert into private.market_price_bands_v10
      (item_id,asset_kind,min_unit_price,max_unit_price,approved)
    values('T4P_568','equipment',7000,42000,true)`);
  // Unapproved drafts may still omit it: that is how the 8 withheld resources
  // and every unpriced gear corridor sit in the table today.
  await db.query(`insert into private.market_price_bands_v10
    (item_id,asset_kind,min_unit_price,max_unit_price,approved)
   values('T4P_568','equipment',7000,42000,false)`);
  assert.equal(await json(
   `select vendor_unit_gold is null from private.market_price_bands_v10
      where item_id='T4P_568'`),true,'an unapproved draft may omit the vendor price');

  // --- The clamp: a corridor that clears when stored but not when scaled ---
  // T4P_568 vendors for 1920, so 2021 is the lowest floor that nets it. Stored,
  // that passes the CHECK. Quoted for the worst legal copy -- common, quality 0,
  // unenhanced -- the multiplier is 1 x 0.70 x 1, which would put the floor at
  // 1414 and hand a buyer 506 Gold of free value per piece at the vendor.
  const vendorGear=floor.marketVendorUnitGoldV20('T4P_568');
  const storedFloor=floor.marketVendorFloorV20('T4P_568');
  const netOf=price=>price-Math.ceil(price*500/10000);
  assert.ok(netOf(storedFloor)>=vendorGear&&netOf(storedFloor-1)<vendorGear,
   storedFloor+' is not the lowest floor that nets the '+vendorGear+' vendor price');
  await db.query(`update private.market_price_bands_v10
    set min_unit_price=$1::bigint,max_unit_price=$1::bigint*6,vendor_unit_gold=$2::bigint,approved=true
    where item_id='T4P_568'`,[storedFloor,vendorGear]);
  const worst=JSON.stringify({exactReceipt:{itemId:'T4P_568',rarity:'common',
   quality:0,enhancement:{rank:0}}});
  const scaled=await quote('T4P_568','equipment',worst);
  assert.equal(scaled.approved,true,'the clamped corridor must still price');
  // The precondition the clamp exists for: unscaled this corridor clears the
  // vendor, scaled for the worst copy it would not.
  assert.ok(Math.floor(storedFloor*0.7)<vendorGear,
   'a common quality-0 copy of this corridor would still clear the vendor on the '
   +'anchor alone, so this case does not exercise the clamp');
  assert.ok(Number(scaled.minUnitPrice)>=storedFloor,
   'the quote came back at '+scaled.minUnitPrice+', below the vendor floor '
   +storedFloor+': the clamp is not applied after the rarity/quality scaling');
  // And the clamped price really does clear the vendor, by the same arithmetic
  // the settlement SQL uses to burn the fee.
  assert.ok(netOf(Number(scaled.minUnitPrice))>=vendorGear,
   'a seller at the clamped floor nets '+netOf(Number(scaled.minUnitPrice))
   +', less than the '+vendorGear+' the vendor pays');
  // The cap is never lowered to meet the floor.
  assert.equal(Number(scaled.maxUnitPrice),
   Math.ceil(storedFloor*6*0.7),'the clamp moved the cap');

  // --- A vendor floor above the cap fails closed --------------------------
  await db.query(`update private.market_price_bands_v10
    set vendor_unit_gold=min_unit_price-((min_unit_price*500+9999)/10000)
    where item_id='T4P_568'`);
  await db.query(`update private.market_price_bands_v10
    set max_unit_price=min_unit_price where item_id='T4P_568'`);
  const squeezed=await quote('T4P_568','equipment',worst);
  assert.equal(squeezed.approved,false,'an unquotable corridor must not price');
  assert.equal(squeezed.reason,'vendor_floor_above_cap',
   'got reason '+squeezed.reason+'; a floor above the cap must say so, not quote');

  // --- A tier anchor alone can no longer price equipment ------------------
  // It knows a tier, not an item, so it cannot name the vendor price for one
  // piece. Every shipped 2.0 gear id is T<n>P_/T<n>X_ and never matched this
  // path anyway; the refusal is now explicit instead of accidental.
  // Drop the tier launch gate on this disposable cluster only, so the path is
  // actually reachable: with the gate in place the refusal below would prove
  // nothing more than that no tier anchor is approved.
  await db.query(`alter table private.market_equipment_tier_bands_v10
    drop constraint market_equipment_tier_bands_v10_unapproved_check`);
  await db.query(`update private.market_equipment_tier_bands_v10
    set approved=true where tier='T4'`);
  assert.equal(await json(`select approved from private.market_equipment_tier_bands_v10
    where tier='T4'`),true,'the tier anchor was not approved');
  const legacy=await quote('T4_LEGACY_BLADE','equipment',
   JSON.stringify({exactReceipt:{itemId:'T4_LEGACY_BLADE',rarity:'common',
    quality:50,enhancement:{rank:0}}}));
  assert.equal(legacy.approved,false,'a tier anchor must not price a piece on its own');
  assert.equal(legacy.reason,'vendor_floor_undeclared',
   'got reason '+legacy.reason);

  // --- Nothing was activated and nothing was granted ----------------------
  assert.equal(await json(
   'select equipment_transfers_enabled from private.market_equipment_guard_v8'),false,
   'V20 must not switch equipment transfers on');
  for(const role of ['anon','authenticated','service_role']){
   assert.equal(await json(`select has_function_privilege($1,
     'private.market_quote_price_band_v10(text,text,jsonb)'::regprocedure,'EXECUTE')`,[role]),
    false,role+' can execute the private band quote');
   assert.equal(await json(`select has_table_privilege($1,
     'private.market_price_bands_v10'::regclass,'SELECT')`,[role]),
    false,role+' can read the corridor table');
  }

  console.log('PASS: V20 keeps all 27 launch material corridors exactly where V18 put '
   +'them, refuses a stored floor that does not clear its vendor price, refuses to '
   +'approve a corridor that declares none, clamps a gear quote that would otherwise '
   +'scale below vendor value, fails closed when the floor passes the cap, and leaves '
   +'equipment transfers off');
 }finally{
  await db.close();
  rmSync(dir,{recursive:true,force:true});
 }
}
main().catch(error=>{console.error(error);process.exit(1);});
