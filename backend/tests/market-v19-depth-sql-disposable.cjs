'use strict';
/**
 * Player Market V19 material rows and cheapest-first fills, on a disposable
 * in-process PostgreSQL (PGlite). No server, no Docker, nothing shared.
 *
 * What it proves against the committed SQL rather than a model of it:
 *  - the V19 migration installs on top of the whole V18 chain;
 *  - private.market_eligible_resource_offers_v19 and the V12 browse read model
 *    agree offer-for-offer, so a depth row can never advertise stock that
 *    cannot be bought;
 *  - one material with three listings from two sellers collapses to ONE depth
 *    row carrying the true unit total, listing count and cheapest price;
 *  - every rung of the amount ladder is purchasable and no other amount is:
 *    an off-ladder amount is refused rather than rounded;
 *  - buying a two-listing rung settles both offers in one transaction, debits
 *    the buyer exactly the quoted total, pays each seller their own net, burns
 *    exactly the 5% fee on each, and produces one delivery per listing;
 *  - a stale quote (total lower than the plan) is refused and moves no Gold;
 *  - a seller's own listings are excluded from their ladder, so the screen
 *    never offers a self-trade;
 *  - the kill switch closes depth, the material sheet and the fill together.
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
const CHAIN=[
 '20261108171500_player_market_private_custody_foundation_v1.sql',
 '20261108173000_market_atomic_stack_reservation_private_v2.sql',
 '20261108173100_market_safe_cancellation_private_v2.sql',
 '20261108174500_market_return_claims_private_v3.sql',
 '20261108175500_market_gold_purchase_private_v3.sql',
 '20261108181000_market_purchase_claims_private_v4.sql',
 '20261108181100_market_inbox_projection_private_v4.sql',
 '20261108183000_market_seller_offer_lifecycle_private_v5.sql',
 '20261108211500_market_exact_equipment_escrow_private_v8.sql',
 '20261108212500_market_equipment_returns_private_v8.sql',
 '20261108222500_market_equipment_buyer_ledger_private_v9.sql',
 '20261108223000_market_equipment_offer_private_v9.sql',
 '20261108223500_market_equipment_purchase_private_v9.sql',
 '20261108224000_market_equipment_buyer_claim_private_v9.sql',
 '20261108224500_market_equipment_offer_cancellation_private_v9.sql',
 '20261108225000_market_equipment_inbox_private_v9.sql',
 '20261110095000_market_private_price_bands_v10.sql',
 '20261110095500_market_private_offer_price_guard_v10.sql',
 '20261110103500_market_lot_tax_policy_foundation_v11.sql',
 '20261110104000_market_offer_minimum_lots_private_v11.sql',
 '20261110104500_market_completed_sale_gold_tax_private_v11.sql',
 '20261110105000_market_verified_sale_review_private_v11.sql',
 '20261110110000_market_verified_browse_private_v12.sql',
 '20261110112000_market_completed_sale_history_v13.sql',
 '20261205120000_market_acquisition_level_policy_private_v16.sql',
 '20261206120000_market_abuse_controls_private_v17.sql',
 '20261221150000_market_authenticated_surface_v18.sql',
 '20261221151000_market_release_activation_v18.sql',
 '20261222160000_market_material_depth_and_fill_v19.sql',
];
const policy=require(join(ROOT,'dist/online/backend/online/market-release-policy-v18.js'));

const ALICE='31111111-1111-4111-8111-111111111111';
const BRAM ='32222222-2222-4222-8222-222222222222';
const CHAI ='33333333-3333-4333-8333-333333333333';
const ALICE_CHARACTER='3111aaaa-1111-4111-8111-111111111111';
const BRAM_CHARACTER ='3222aaaa-2222-4222-8222-222222222222';
const CHAI_CHARACTER ='3333aaaa-3333-4333-8333-333333333333';
const COPPER=policy.marketLaunchBandV18('COPPER_ORE');
assert.ok(COPPER,'COPPER_ORE must be in the launch catalog');

const state=(characterId,gold,stacks)=>JSON.stringify({
 version:11,
 character:{id:characterId,gold,xp:0},
 inventory:{capacity:30,stacks},
 bank:{capacity:50,stacks:[]},
 settings:{lockedItemIds:[],favoriteItemIds:[]},
});
const net=gross=>gross-Math.ceil(gross*500/10_000);

async function main(){
 const dir=mkdtempSync(join(tmpdir(),'market-v19-'));
 const db=new PGlite(dir);
 try{
  await db.exec(readFileSync(join(ROOT,'supabase/tests/player_market_concurrency_bootstrap_ci_v6.sql'),'utf8'));
  await db.exec(`create or replace function auth.uid() returns uuid
    language sql stable as $$
      select nullif(current_setting('request.jwt.claim.sub',true),'')::uuid $$;`);
  for(const file of CHAIN)await db.exec(readFileSync(join(MIGRATIONS,file),'utf8'));
  console.log('ok: '+CHAIN.length+' market migrations install on an empty cluster, V19 included');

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
   "select (state#>>'{character,gold}')::bigint from public.online_game_states where account_id=$1",[account]));

  await db.query(`insert into auth.users(id,email) values
    ($1,'v19-alice@example.invalid'),($2,'v19-bram@example.invalid'),($3,'v19-chai@example.invalid')`,
   [ALICE,BRAM,CHAI]);
  await db.query(`insert into public.characters(id,account_id,name,class_id,gold) values
    ($1,$2,'V19Alice','BASTION',100),($3,$4,'V19Bram','BASTION',100),($5,$6,'V19Chai','BASTION',5000)`,
   [ALICE_CHARACTER,ALICE,BRAM_CHARACTER,BRAM,CHAI_CHARACTER,CHAI]);
  await db.query(`insert into public.character_wallets(character_id,gold) values
    ($1,100),($2,100),($3,5000)`,[ALICE_CHARACTER,BRAM_CHARACTER,CHAI_CHARACTER]);
  await db.query(`insert into public.online_game_states(account_id,character_id,revision,state) values
    ($1,$2,3,$3::jsonb),($4,$5,4,$6::jsonb),($7,$8,5,$9::jsonb)`,[
   ALICE,ALICE_CHARACTER,state(ALICE_CHARACTER,100,[{itemId:'COPPER_ORE',quantity:60}]),
   BRAM,BRAM_CHARACTER,state(BRAM_CHARACTER,100,[{itemId:'COPPER_ORE',quantity:40}]),
   CHAI,CHAI_CHARACTER,state(CHAI_CHARACTER,5000,[])]);

  // --- Grants --------------------------------------------------------------
  for(const wrapper of ['market_depth_v19(text,integer,integer)',
   'market_material_v19(text)','market_buy_units_v19(text,bigint,bigint,text)']){
   assert.equal(await json(
    `select has_function_privilege('authenticated',$1::regprocedure,'EXECUTE')`,['public.'+wrapper]),
    true,'authenticated cannot call public.'+wrapper);
   assert.equal(await json(
    `select has_function_privilege('anon',$1::regprocedure,'EXECUTE')`,['public.'+wrapper]),
    false,'anon can call public.'+wrapper);
  }
  for(const role of ['anon','authenticated','service_role']){
   assert.equal(await json(`select bool_or(has_function_privilege($1,p.oid,'EXECUTE'))
     from pg_proc p join pg_namespace n on n.oid=p.pronamespace
     where n.nspname='private' and p.proname like 'market\\_%'`,[role]),false,
    role+' can execute a private market routine');
   assert.equal(await json(`select bool_or(has_table_privilege($1,c.oid,'SELECT'))
     from pg_class c join pg_namespace n on n.oid=c.relnamespace
     where n.nspname='private' and c.relname='market_eligible_resource_offers_v19'`,[role]),
    false,role+' can read the private eligible-offer view');
  }

  // --- Three listings, two sellers, one material ---------------------------
  const lot=Number(COPPER.minimumLot);
  const quantities=[20,15,10];
  for(const quantity of quantities)assert.ok(quantity>=lot,
   'test quantity '+quantity+' is below the approved lot of '+lot);
  await act(ALICE);
  const cheap=await json('select public.market_list_resource_v18($1,$2,$3,$4,$5,$6,$7)',
   ['inventory',ALICE_CHARACTER,0,'COPPER_ORE',20,10,'v19-alice-cheap']);
  const dear=await json('select public.market_list_resource_v18($1,$2,$3,$4,$5,$6,$7)',
   ['inventory',ALICE_CHARACTER,0,'COPPER_ORE',15,12,'v19-alice-dear']);
  await act(BRAM);
  const middle=await json('select public.market_list_resource_v18($1,$2,$3,$4,$5,$6,$7)',
   ['inventory',BRAM_CHARACTER,0,'COPPER_ORE',10,11,'v19-bram-middle']);
  assert.ok(cheap.offerId&&dear.offerId&&middle.offerId,'three listings were not created');

  // --- The eligible view agrees with browse, offer for offer ---------------
  await act(CHAI);
  const browsed=(await json('select public.market_browse_v18($1,$2,$3,$4)',
   [null,'price_asc',50,0])).entries.map(entry=>entry.offerId).sort();
  const eligible=(await db.query(
   'select offer_id::text as id from private.market_eligible_resource_offers_v19'))
   .rows.map(row=>row.id).sort();
  assert.deepEqual(eligible,browsed,
   'the V19 eligible view and the V12 browse read model disagree about what is for sale');

  // --- One row per material ------------------------------------------------
  const depth=await json('select public.market_depth_v19($1,$2,$3)',[null,30,0]);
  assert.equal(depth.entries.length,1,'three listings of one material must collapse to one row');
  const copper=depth.entries[0];
  assert.equal(copper.itemId,'COPPER_ORE');
  assert.equal(Number(copper.units),45,'depth must total every eligible unit');
  assert.equal(Number(copper.listings),3);
  assert.equal(Number(copper.bestUnitGold),10,'the row must quote the cheapest live listing');
  assert.equal(Number(copper.mineUnits),0,'the buyer owns none of these listings');
  assert.equal((await json('select public.market_depth_v19($1,$2,$3)',
   ['copper',30,0])).entries.length,1,'search must match the material');
  assert.equal((await json('select public.market_depth_v19($1,$2,$3)',
   ['tin',30,0])).entries.length,0,'search must not match another material');

  // --- The ladder is exactly what can be bought ----------------------------
  const material=await json('select public.market_material_v19($1)',['COPPER_ORE']);
  assert.equal(material.approved,true);
  assert.equal(Number(material.minUnitPrice),COPPER.minUnitPrice);
  assert.equal(Number(material.units),45);
  assert.deepEqual(material.ladder.map(rung=>[
   Number(rung.units),Number(rung.listings),Number(rung.totalGold),Number(rung.unitGoldHigh)]),
   [[20,1,200,10],[30,2,310,11],[45,3,490,12]],
   'the ladder must be the cumulative cheapest-first prefixes');

  // --- A seller never sees their own stock offered to them -----------------
  await act(ALICE);
  const alicesView=await json('select public.market_material_v19($1)',['COPPER_ORE']);
  assert.deepEqual(alicesView.ladder.map(rung=>Number(rung.units)),[10],
   'a seller\'s ladder must exclude their own listings');
  assert.equal(Number(alicesView.mineListings),2,'the row must mark the seller\'s own listings');
  assert.equal(Number(alicesView.units),45,'depth itself still counts every listing');

  // --- Off-ladder amounts are refused, not rounded -------------------------
  await act(CHAI);
  for(const amount of [1,19,21,31,46]){
   await refuses('market_fill_not_available','select public.market_buy_units_v19($1,$2,$3,$4)',
    ['COPPER_ORE',amount,100000,'v19-offladder-'+amount]);
  }
  assert.equal(await goldOf(CHAI),5000,'a refused fill must not move Gold');

  // --- A stale quote is refused --------------------------------------------
  await refuses('market_fill_price_changed','select public.market_buy_units_v19($1,$2,$3,$4)',
   ['COPPER_ORE',30,309,'v19-stale-quote']);
  assert.equal(await goldOf(CHAI),5000,'a refused quote must not move Gold');

  // --- Buy a two-listing rung in one transaction ---------------------------
  const beforeChai=await goldOf(CHAI);
  const beforeAlice=await goldOf(ALICE),beforeBram=await goldOf(BRAM);
  const fill=await json('select public.market_buy_units_v19($1,$2,$3,$4)',
   ['COPPER_ORE',30,310,'v19-fill-thirty']);
  assert.equal(Number(fill.units),30);
  assert.equal(Number(fill.listings),2,'a 30-unit rung spans the two cheapest listings');
  assert.equal(Number(fill.goldSpent),310,'the buyer was not charged the quoted total');
  assert.equal(fill.deliveries.length,2,'one delivery per listing');
  assert.equal(await goldOf(CHAI),beforeChai-310,'buyer debit must equal the quoted total');
  assert.equal(await goldOf(ALICE),beforeAlice+net(200),'the cheapest seller was not paid their net');
  assert.equal(await goldOf(BRAM),beforeBram+net(110),'the second seller was not paid their net');
  const burned=Number(await json(
   'select coalesce(sum(fee_gold),0)::bigint from private.market_completed_sale_history_v13'));
  assert.equal(burned,(200-net(200))+(110-net(110)),
   'the settlement ledger did not burn exactly the 5% fee on each listing');

  const after=await json('select public.market_material_v19($1)',['COPPER_ORE']);
  assert.equal(Number(after.units),15,'the filled listings must leave the depth row');
  assert.deepEqual(after.ladder.map(rung=>Number(rung.units)),[15]);

  // --- Both stacks land in the buyer inbox ---------------------------------
  const inbox=await json('select public.market_inbox_state_v4($1,$2)',[false,0]);
  const ready=inbox.entries.filter(row=>row.kind==='purchased'&&row.status==='ready');
  assert.equal(ready.length,2,'a two-listing fill must deliver two claimable stacks');
  assert.equal(ready.reduce((total,row)=>total+Number(row.quantity),0),30,
   'the delivered units must equal the units bought');

  // --- Both deliveries claim into ONE merged inventory stack ---------------
  // V19 is the first buyer action that can produce two deliveries of the SAME
  // material, so the claim path has to merge them into one stack rather than
  // occupy a second inventory slot. No purchase before V19 could test this.
  for(const row of ready){
   const claim=await json('select public.market_inbox_claim_v4($1,$2,$3)',
    ['purchased',row.deliveryId,'inventory']);
   assert.equal(claim.claimed,true,
    'a ready delivery refused to claim: '+JSON.stringify(claim));
  }
  assert.deepEqual(await json(
   "select state#>'{inventory,stacks}' from public.online_game_states where account_id=$1",[CHAI]),
   [{itemId:'COPPER_ORE',quantity:30}],
   'the two deliveries of one fill must merge into a single inventory stack');
  assert.equal(Number((await json('select public.market_inbox_state_v4($1,$2)',
   [false,0])).pendingCount),0,'every delivery of the fill must end up claimed');
  assert.equal(await goldOf(CHAI),beforeChai-310,
   'claiming a delivery must not move Gold a second time');

  // --- A replayed fill does not buy twice ----------------------------------
  const goldAfterFill=await goldOf(CHAI);
  await refuses('market_fill_not_available','select public.market_buy_units_v19($1,$2,$3,$4)',
   ['COPPER_ORE',30,310,'v19-fill-thirty']);
  assert.equal(await goldOf(CHAI),goldAfterFill,
   'a retried fill must not spend again once the listings are gone');

  // --- Kill switch ---------------------------------------------------------
  await db.query('update private.market_runtime_guard_v1 set trading_enabled=false');
  await refuses('market_disabled','select public.market_depth_v19($1,$2,$3)',[null,30,0]);
  await refuses('market_disabled','select public.market_material_v19($1)',['COPPER_ORE']);
  await refuses('market_disabled','select public.market_buy_units_v19($1,$2,$3,$4)',
   ['COPPER_ORE',15,180,'v19-after-killswitch']);

  console.log('PASS: Player Market V19 collapses 3 listings into 1 material row, offers only '
   +'purchasable amounts, fills 30 units across 2 listings in one transaction with Gold '
   +'conserved and the 5% fee burned on each, merges both deliveries into one claimed '
   +'stack, and closes with the kill switch');
 }finally{
  await db.close();
  rmSync(dir,{recursive:true,force:true});
 }
}
main().catch(error=>{console.error(error);process.exit(1);});
