'use strict';
/**
 * Player Market V21 partial fills and V22 category fees, on a disposable
 * in-process PostgreSQL (PGlite). No server, no Docker, nothing shared.
 *
 * What it proves against the committed SQL rather than a model of it:
 *  - V21 and V22 install on top of the whole V18/V19/V20 chain;
 *  - an amount that no combination of whole listings can reach is now
 *    buyable: 35 units off a 20 and a 30 takes the 20 whole and splits the 30;
 *  - the split conserves custody exactly -- asset, hold and offer quantities
 *    stay equal to each other and the two children sum to the parent;
 *  - the remainder stays listed, stays visible in depth and is still buyable,
 *    INCLUDING when it falls below the material's minimum lot, which is a
 *    listing rule and must not strand a stack the market itself cut;
 *  - the split child never survives the transaction as an open listing;
 *  - replaying a request key neither splits again nor charges again;
 *  - an amount the book cannot supply is refused whole, not part-filled;
 *  - a price ceiling buys only what clears it;
 *  - V22 charges 8% on a resource sale, reports every category's rate, and
 *    raised the floors so a listing at the floor still clears the vendor;
 *  - the band CHECK refuses a floor that would not clear the vendor at its
 *    own rate, so a floor and a fee cannot drift apart.
 *
 * Synthetic accounts only. Nothing here can touch staging or production.
 */
const assert=require('node:assert/strict');
const {readFileSync,mkdtempSync,rmSync}=require('node:fs');
const {tmpdir}=require('node:os');
const {join,resolve}=require('node:path');
const {PGlite}=require('@electric-sql/pglite');

const ROOT=resolve(__dirname,'..');
const MIGRATIONS=join(ROOT,'supabase/migrations');
const CHAIN=[...require('./market-migration-chain.cjs'),
 '20261223090000_market_vendor_floor_guard_v20.sql',
 '20261223120000_market_partial_fills_v21.sql',
 '20261223130000_market_category_fees_v22.sql'];

const ALICE='41111111-1111-4111-8111-111111111111';
const BRAM ='42222222-2222-4222-8222-222222222222';
const CHAI ='43333333-3333-4333-8333-333333333333';
const ALICE_CHARACTER='4111aaaa-1111-4111-8111-111111111111';
const BRAM_CHARACTER ='4222aaaa-2222-4222-8222-222222222222';
const CHAI_CHARACTER ='4333aaaa-3333-4333-8333-333333333333';

const RESOURCE_FEE_BP=800;
const state=(characterId,gold,stacks)=>JSON.stringify({
 version:11,
 character:{id:characterId,gold,xp:0},
 inventory:{capacity:30,stacks},
 bank:{capacity:50,stacks:[]},
 settings:{lockedItemIds:[],favoriteItemIds:[]},
});
/** What a seller keeps: the gross less the category fee, rounded UP. */
const net=gross=>gross-Math.ceil(gross*RESOURCE_FEE_BP/10_000);

async function main(){
 const dir=mkdtempSync(join(tmpdir(),'market-v21-'));
 const db=new PGlite(dir);
 try{
  await db.exec(readFileSync(join(ROOT,
   'supabase/tests/player_market_concurrency_bootstrap_ci_v6.sql'),'utf8'));
  await db.exec(`create or replace function auth.uid() returns uuid
    language sql stable as $$
      select nullif(current_setting('request.jwt.claim.sub',true),'')::uuid $$;`);
  for(const file of CHAIN)await db.exec(readFileSync(join(MIGRATIONS,file),'utf8'));
  console.log('ok: '+CHAIN.length+' market migrations install, V21 and V22 included');

  const act=async account=>{await db.query('select set_config($1,$2,false)',
   ['request.jwt.claim.sub',account??'']);};
  const call=async(sql,params=[])=>(await db.query(sql,params)).rows[0];
  const json=async(sql,params=[])=>Object.values(await call(sql,params))[0];
  const refuses=async(code,sql,params=[])=>{
   await assert.rejects(()=>db.query(sql,params),error=>{
    assert.match(String(error.message),new RegExp(code),
     'expected '+code+', got: '+error.message);return true;});
  };
  const goldOf=async account=>Number(await json(
   "select (state#>>'{character,gold}')::bigint from public.online_game_states"
   +' where account_id=$1',[account]));
  const offerRow=async id=>await call(
   'select quantity,status from private.market_sale_offers_v3 where offer_id=$1',[id]);

  await db.query(`insert into auth.users(id,email) values
    ($1,'v21-alice@example.invalid'),($2,'v21-bram@example.invalid'),
    ($3,'v21-chai@example.invalid')`,[ALICE,BRAM,CHAI]);
  await db.query(`insert into public.characters(id,account_id,name,class_id,gold) values
    ($1,$2,'V21Alice','BASTION',100),($3,$4,'V21Bram','BASTION',100),
    ($5,$6,'V21Chai','BASTION',50000)`,
   [ALICE_CHARACTER,ALICE,BRAM_CHARACTER,BRAM,CHAI_CHARACTER,CHAI]);
  await db.query(`insert into public.character_wallets(character_id,gold) values
    ($1,100),($2,100),($3,50000)`,[ALICE_CHARACTER,BRAM_CHARACTER,CHAI_CHARACTER]);
  await db.query(`insert into public.online_game_states(account_id,character_id,revision,state)
    values($1,$2,3,$3::jsonb),($4,$5,4,$6::jsonb),($7,$8,5,$9::jsonb)`,[
   ALICE,ALICE_CHARACTER,state(ALICE_CHARACTER,100,[{itemId:'COPPER_ORE',quantity:60}]),
   BRAM,BRAM_CHARACTER,state(BRAM_CHARACTER,100,[{itemId:'COPPER_ORE',quantity:60}]),
   CHAI,CHAI_CHARACTER,state(CHAI_CHARACTER,50000,[])]);

  // --- V22: the rates are data, and every surface agrees with them ---------
  const rates=await json(`select pg_catalog.jsonb_object_agg(category,fee_basis_points)
    from private.market_fee_rates_v22`);
  assert.deepEqual(rates,{resources:800,equipment:1000,components:1000,gems:800},
   'the category fee rates are not the ones V22 sets');
  await act(CHAI);
  const status=await json('select public.market_status_v18()');
  assert.deepEqual(status.feeBasisPointsByCategory,rates,
   'market_status_v18 does not report the rates the table holds');
  assert.equal(status.feeBasisPoints,800,
   'the compatibility field must equal the resource rate');
  const guide=await json('select public.market_price_guide_v18($1)',['COPPER_ORE']);
  assert.equal(guide.feeBasisPoints,800,'a material must carry its own rate');
  assert.equal(guide.feeCategory,'resources','COPPER_ORE is not in the resources category');

  // --- V22: every floor still clears the vendor at its own rate ------------
  const unclear=await json(`select pg_catalog.count(*) from private.market_price_bands_v10
    where vendor_unit_gold is not null
      and min_unit_price-pg_catalog.ceil(
        min_unit_price::numeric*fee_basis_points::numeric/10000::numeric)::bigint
        <vendor_unit_gold`);
  assert.equal(Number(unclear),0,
   'a band floor nets less than the vendor price at its own fee');
  const raised=await json(`select pg_catalog.count(*) from private.market_price_bands_v10
    where vendor_unit_gold is not null
      and min_unit_price>(vendor_unit_gold*10000+9499)/9500`);
  assert.ok(Number(raised)>0,
   'no floor moved, so the 8% rate was never applied to the bands');
  // The CHECK, not just the backfill, is what keeps them in step.
  await refuses('market_price_band_clears_vendor_v20',
   `update private.market_price_bands_v10 set min_unit_price=vendor_unit_gold
      where item_id='COPPER_ORE'`);

  // --- Two listings that no whole-offer sum can turn into 35 ---------------
  await act(ALICE);
  const small=await json('select public.market_list_resource_v18($1,$2,$3,$4,$5,$6,$7)',
   ['inventory',ALICE_CHARACTER,0,'COPPER_ORE',20,10,'v21-alice-small']);
  await act(BRAM);
  const large=await json('select public.market_list_resource_v18($1,$2,$3,$4,$5,$6,$7)',
   ['inventory',BRAM_CHARACTER,0,'COPPER_ORE',30,12,'v21-bram-large']);
  assert.ok(small.offerId&&large.offerId,'the two listings were not created');

  await act(CHAI);
  const quote=await json('select public.market_quote_units_v21($1,$2,$3)',
   ['COPPER_ORE',35,null]);
  assert.equal(Number(quote.units),35,'the quote cannot reach 35 units');
  assert.equal(Number(quote.totalGold),20*10+15*12,'the quote total is wrong');
  assert.equal(quote.short,false,'35 units are available but the quote says short');
  assert.deepEqual(quote.offers.map(o=>[Number(o.quantity),Number(o.unitGold),o.partial]),
   [[20,10,false],[15,12,true]],
   'the plan does not take the cheap listing whole and split the dear one');

  const beforeChai=await goldOf(CHAI),beforeAlice=await goldOf(ALICE),
    beforeBram=await goldOf(BRAM);
  const bought=await json('select public.market_buy_units_v21($1,$2,$3,$4,$5)',
   ['COPPER_ORE',35,380,null,'v21-chai-partial']);
  assert.equal(Number(bought.units),35,'the fill did not deliver 35 units');
  assert.equal(Number(bought.goldSpent),380,'the fill did not cost the quoted total');
  assert.deepEqual(bought.deliveries.map(d=>Number(d.quantity)),[20,15],
   'a split fill must produce one delivery per listing it touched');
  console.log('ok: 35 units off a 20 and a 30 settle as a whole take and a split');

  // --- Gold moved exactly, and the 8% fee was burned -----------------------
  assert.equal(await goldOf(CHAI),beforeChai-380,'the buyer paid the wrong total');
  assert.equal(await goldOf(ALICE),beforeAlice+net(200),
   'the whole-listing seller was paid the wrong net');
  assert.equal(await goldOf(BRAM),beforeBram+net(180),
   'the split seller was paid the wrong net');
  assert.equal(net(200),184,'8% of 200 should leave 184');
  assert.equal(net(180),165,'8% of 180, rounded up, should leave 165');
  console.log('ok: both sellers keep the gross less 8%, rounded up');

  // --- Custody conservation on the parent ----------------------------------
  const parent=await call(`select o.quantity as offer_q,o.status,
      h.held_quantity as hold_q,a.quantity as asset_q,a.held_quantity as asset_held
    from private.market_sale_offers_v3 o
    join private.market_custody_holds_v1 h on h.hold_id=o.source_hold_id
    join private.market_custody_assets_v1 a on a.asset_id=h.asset_id
    where o.offer_id=$1`,[large.offerId]);
  assert.deepEqual([Number(parent.offer_q),Number(parent.hold_q),
   Number(parent.asset_q),Number(parent.asset_held)],[15,15,15,15],
   'the split left the offer, hold and asset quantities out of step');
  assert.equal(parent.status,'active','the remainder stopped being listed');
  const children=await json(`select pg_catalog.count(*)
    from private.market_sale_offers_v3 where status='active'`);
  assert.equal(Number(children),1,
   'the split child outlived the transaction that sold it');
  console.log('ok: the split conserves custody and leaves exactly the remainder');

  // --- Replaying the request key neither splits nor charges again ----------
  const afterFirst=await goldOf(CHAI);
  const replay=await json('select public.market_buy_units_v21($1,$2,$3,$4,$5)',
   ['COPPER_ORE',35,380,null,'v21-chai-partial']);
  assert.equal(await goldOf(CHAI),afterFirst,'a replay moved Gold a second time');
  assert.deepEqual(replay.deliveries.map(d=>d.deliveryId),
   bought.deliveries.map(d=>d.deliveryId),
   'a replay returned different deliveries');
  assert.equal(Number((await offerRow(large.offerId)).quantity),15,
   'a replay split the remainder a second time');
  console.log('ok: a replayed request key re-reads the fill instead of redoing it');

  // --- The same key cannot be reused for a different ask -------------------
  await refuses('market_idempotency_conflict',
   'select public.market_buy_units_v21($1,$2,$3,$4,$5)',
   ['COPPER_ORE',10,200,null,'v21-chai-partial']);
  console.log('ok: a request key is bound to the ask it was first used for');

  // --- The remainder is still real: visible, and buyable below its lot -----
  const lot=Number(guide.minimumLot);
  assert.ok(lot>3,'this check needs a lot larger than the remainder it leaves');
  const depth=await json('select public.market_depth_v19($1,$2,$3)',[null,30,0]);
  const row=depth.entries.find(entry=>entry.itemId==='COPPER_ORE');
  assert.equal(Number(row.units),15,'depth lost sight of the remainder');
  const slice=await json('select public.market_buy_units_v21($1,$2,$3,$4,$5)',
   ['COPPER_ORE',12,144,null,'v21-chai-slice']);
  assert.equal(Number(slice.units),12,'a second partial take off the remainder failed');
  const stub=await offerRow(large.offerId);
  assert.equal(Number(stub.quantity),3,'the remainder of the remainder is wrong');
  const stubDepth=await json('select public.market_depth_v19($1,$2,$3)',[null,30,0]);
  assert.equal(Number(stubDepth.entries.find(e=>e.itemId==='COPPER_ORE').units),3,
   'a remainder below the minimum lot vanished from depth and stranded the seller');
  const rest=await json('select public.market_buy_units_v21($1,$2,$3,$4,$5)',
   ['COPPER_ORE',3,36,null,'v21-chai-rest']);
  assert.equal(Number(rest.units),3,'the sub-lot remainder could not be bought');
  assert.equal((await offerRow(large.offerId)).status,'sold',
   'buying the whole remainder did not close the listing');
  console.log('ok: a remainder below the minimum lot stays visible and buyable');

  // --- What the book cannot supply is refused whole ------------------------
  await refuses('market_fill_not_available',
   'select public.market_buy_units_v21($1,$2,$3,$4,$5)',
   ['COPPER_ORE',999,99999,null,'v21-chai-toomany']);
  assert.equal(await goldOf(CHAI),beforeChai-380-144-36,
   'a refused fill moved Gold');

  // --- A ceiling buys only what clears it ----------------------------------
  await act(ALICE);
  await json('select public.market_list_resource_v18($1,$2,$3,$4,$5,$6,$7)',
   ['inventory',ALICE_CHARACTER,0,'COPPER_ORE',10,9,'v21-alice-cheapest']);
  await json('select public.market_list_resource_v18($1,$2,$3,$4,$5,$6,$7)',
   ['inventory',ALICE_CHARACTER,0,'COPPER_ORE',10,20,'v21-alice-dearest']);
  await act(CHAI);
  const capped=await json('select public.market_quote_units_v21($1,$2,$3)',
   ['COPPER_ORE',20,9]);
  assert.equal(Number(capped.units),10,'the ceiling let a dearer listing in');
  assert.equal(capped.short,true,'a ceiling-limited quote must say it fell short');
  assert.equal(capped.capped,false,
   'this quote is short on supply, not on the ten-listing ceiling');
  await refuses('market_fill_not_available',
   'select public.market_buy_units_v21($1,$2,$3,$4,$5)',
   ['COPPER_ORE',20,400,9,'v21-chai-capped']);
  console.log('ok: a price ceiling buys only what clears it, or nothing');

  // --- A seller is never offered their own stock ---------------------------
  await act(ALICE);
  const own=await json('select public.market_quote_units_v21($1,$2,$3)',
   ['COPPER_ORE',10,null]);
  assert.equal(Number(own.units),0,'a seller was quoted their own listing');

  // --- The kill switch closes the new surface too --------------------------
  await db.query('update private.market_runtime_guard_v1 set trading_enabled=false');
  await act(CHAI);
  for(const sql of ['select public.market_quote_units_v21($1,$2,$3)',
   'select public.market_buy_units_v21($1,$2,$3,$4,$5)']){
   await refuses('market_disabled',sql,sql.includes('buy')
    ?['COPPER_ORE',10,200,null,'v21-chai-closed']:['COPPER_ORE',10,null]);
  }
  console.log('ok: the kill switch closes the quote and the fill together');

  console.log('PASS: V21 partial fills and V22 category fees hold on a disposable cluster');
 }finally{
  await db.close();
  rmSync(dir,{recursive:true,force:true});
 }
}
main().catch(error=>{console.error(error);process.exitCode=1;});
