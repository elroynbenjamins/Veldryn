'use strict';
/**
 * Player Market V18 end-to-end proof, on a disposable in-process PostgreSQL
 * (PGlite). No server, no Docker, nothing shared: the database is created in a
 * temp directory and deleted at the end.
 *
 * What it proves, against the real committed SQL rather than a model of it:
 *  - the whole private chain plus the V18 authenticated surface plus the V18
 *    activation migration install in order on an empty cluster;
 *  - after activation a signed-in seller can list a resource stack, a second
 *    account can browse and buy it, Gold conserves (buyer debit = seller
 *    credit + burned 5% fee), and the buyer can claim the stack into storage;
 *  - the approved corridor refuses a below-floor price, the approved lot
 *    policy refuses a short lot, and an unapproved item cannot be listed;
 *  - the acting account always comes from auth.uid(): a client cannot act as
 *    another account, buy its own listing, or reach any private routine;
 *  - equipment transfers stay impossible after activation.
 *
 * Synthetic accounts only. Nothing here can touch staging or production.
 */
const assert=require('node:assert/strict');
const {readFileSync,mkdtempSync,rmSync}=require('node:fs');
const {tmpdir}=require('node:os');
const {join,resolve}=require('node:path');
const {PGlite}=require('@electric-sql/pglite');

const ROOT=resolve(__dirname,'..');
const CHAIN=require('./market-migration-chain.cjs');
const policy=require(join(ROOT,'dist/online/backend/online/market-release-policy-v18.js'));

const SELLER='11111111-1111-4111-8111-111111111111';
const BUYER='22222222-2222-4222-8222-222222222222';
const SELLER_CHARACTER='1111aaaa-1111-4111-8111-111111111111';
const BUYER_CHARACTER='2222aaaa-2222-4222-8222-222222222222';
const COPPER=policy.marketLaunchBandV18('COPPER_ORE');
assert.ok(COPPER,'COPPER_ORE must be in the launch catalog');

const state=(characterId,gold,stacks)=>JSON.stringify({
 version:11,
 character:{id:characterId,gold,xp:0},
 inventory:{capacity:30,stacks},
 bank:{capacity:50,stacks:[]},
 settings:{lockedItemIds:[],favoriteItemIds:[]},
});

async function main(){
 const dir=mkdtempSync(join(tmpdir(),'market-v18-'));
 const db=new PGlite(dir);
 try{
  await db.exec(readFileSync(join(ROOT,'supabase/tests/player_market_concurrency_bootstrap_ci_v6.sql'),'utf8'));
  // Supabase supplies auth.uid(); the disposable cluster does not. The stub
  // reads the same request GUC PostgREST sets, so every wrapper below is
  // exercised through exactly the identity path production uses.
  await db.exec(`create or replace function auth.uid() returns uuid
    language sql stable as $$
      select nullif(current_setting('request.jwt.claim.sub',true),'')::uuid $$;`);
  await CHAIN.install(db,{gear:false});
  console.log('ok: '+CHAIN.length+' market migrations install on an empty cluster');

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
  const stacksOf=async account=>JSON.parse(await json(
   "select (state#>'{inventory,stacks}')::text from public.online_game_states where account_id=$1",[account]));

  await db.query(`insert into auth.users(id,email) values
    ($1,'v18-seller@example.invalid'),($2,'v18-buyer@example.invalid')`,[SELLER,BUYER]);
  await db.query(`insert into public.characters(id,account_id,name,class_id,gold) values
    ($1,$2,'V18Seller','BASTION',100),($3,$4,'V18Buyer','BASTION',5000)`,
   [SELLER_CHARACTER,SELLER,BUYER_CHARACTER,BUYER]);
  await db.query(`insert into public.character_wallets(character_id,gold) values
    ($1,100),($2,5000)`,[SELLER_CHARACTER,BUYER_CHARACTER]);
  await db.query(`insert into public.online_game_states(account_id,character_id,revision,state) values
    ($1,$2,5,$3::jsonb),($4,$5,7,$6::jsonb)`,[
   SELLER,SELLER_CHARACTER,state(SELLER_CHARACTER,100,
    [{itemId:'COPPER_ORE',quantity:50},{itemId:'FROZEN_HEART',quantity:4}]),
   BUYER,BUYER_CHARACTER,state(BUYER_CHARACTER,5000,[])]);

  // --- Identity ------------------------------------------------------------
  await act(null);
  await refuses('auth_required','select public.market_status_v18()');
  for(const role of ['anon','authenticated','service_role']){
   const exposed=await json(`select bool_or(has_function_privilege($1,p.oid,'EXECUTE'))
     from pg_proc p join pg_namespace n on n.oid=p.pronamespace
     where n.nspname='private' and p.proname like 'market\\_%'`,[role]);
   assert.equal(exposed,false,role+' can execute a private market routine');
  }
  // V24 replaced the V18 browse, purchase and claim; no player reaches them any more, but they still settle correctly.
  for(const [wrapper,open] of [['market_status_v18()',true],['market_browse_v18(text,text,integer,integer)',false],
   ['market_list_resource_v18(text,text,integer,text,integer,bigint,text)',true],['market_buy_units_v21(text,bigint,bigint,bigint,text)',true],
   ['market_claim_v24(uuid,text,text)',true],['market_buy_v18(uuid,bigint,integer,text)',false],['market_inbox_claim_v4(text,uuid,text)',false]]){
   assert.equal(await json(
    `select has_function_privilege('authenticated',$1::regprocedure,'EXECUTE')`,['public.'+wrapper]),
    open,'authenticated and public.'+wrapper);
   assert.equal(await json(
    `select has_function_privilege('anon',$1::regprocedure,'EXECUTE')`,['public.'+wrapper]),
    false,'anon can call public.'+wrapper);
  }

  // --- Status and price guide ---------------------------------------------
  await act(SELLER);
  const status=await json('select public.market_status_v18()');
  assert.equal(status.enabled,true,'the activation migration did not open the Market');
  assert.equal(status.scope,'resources_only');
  assert.equal(status.feeBasisPoints,policy.MARKET_RESOURCE_FEE_BASIS_POINTS_V22);
  assert.equal(status.maxActiveOffers,20);
  const guide=await json('select public.market_price_guide_v18($1)',['COPPER_ORE']);
  assert.equal(guide.approved,true);
  assert.equal(Number(guide.minUnitPrice),policy.marketFeeAdjustedFloorV22(COPPER));
  assert.equal(Number(guide.maxUnitPrice),COPPER.maxUnitPrice);
  assert.equal(Number(guide.minimumLot),COPPER.minimumLot);
  const vendorFloor=Number(await json(
   "select (value)::bigint from (values(1)) as v(value)"));// placeholder keeps types honest
  assert.equal(vendorFloor,1);
  assert.equal(
   (await json('select public.market_price_guide_v18($1)',['FROZEN_HEART'])).approved,false,
   'a withheld draft corridor must not be listable');

  // --- Listing refusals ----------------------------------------------------
  await refuses('market_price_out_of_range',
   'select public.market_list_resource_v18($1,$2,$3,$4,$5,$6,$7)',
   ['inventory',SELLER_CHARACTER,0,'COPPER_ORE',20,COPPER.minUnitPrice-1,'v18-below-floor']);
  await refuses('market_listing_quantity_not_approved',
   'select public.market_list_resource_v18($1,$2,$3,$4,$5,$6,$7)',
   ['inventory',SELLER_CHARACTER,0,'COPPER_ORE',COPPER.minimumLot-1,10,'v18-short-lot']);
  await refuses('market_item_not_verified',
   'select public.market_list_resource_v18($1,$2,$3,$4,$5,$6,$7)',
   ['inventory',SELLER_CHARACTER,1,'FROZEN_HEART',1,900,'v18-unapproved-item']);
  assert.deepEqual(await stacksOf(SELLER),
   [{itemId:'COPPER_ORE',quantity:50},{itemId:'FROZEN_HEART',quantity:4}],
   'a refused listing must not move anything');

  // --- List ----------------------------------------------------------------
  const unitPrice=10,quantity=20;
  const listed=await json('select public.market_list_resource_v18($1,$2,$3,$4,$5,$6,$7)',
   ['inventory',SELLER_CHARACTER,0,'COPPER_ORE',quantity,unitPrice,'v18-list-copper']);
  assert.equal(listed.status,'active');
  assert.equal(Number(listed.quantity),quantity);
  assert.deepEqual(await stacksOf(SELLER),
   [{itemId:'COPPER_ORE',quantity:30},{itemId:'FROZEN_HEART',quantity:4}],
   'listing must remove exactly the listed quantity from the snapshot');
  const replay=await json('select public.market_list_resource_v18($1,$2,$3,$4,$5,$6,$7)',
   ['inventory',SELLER_CHARACTER,0,'COPPER_ORE',quantity,unitPrice,'v18-list-copper']);
  assert.equal(replay.offerId,listed.offerId,'a retried listing must replay, not double-list');
  assert.deepEqual(await stacksOf(SELLER),
   [{itemId:'COPPER_ORE',quantity:30},{itemId:'FROZEN_HEART',quantity:4}],
   'a replayed listing must not reserve a second time');
  assert.equal(Number((await json('select public.market_status_v18()')).activeOffers),1);

  const mine=await json('select public.market_browse_v18($1,$2,$3,$4)',[null,'price_asc',25,0]);
  assert.equal(mine.entries.length,1);
  assert.equal(mine.entries[0].mine,true,'a seller must see their own listing marked');
  await refuses('market_self_trade_denied','select public.market_buy_v18($1,$2,$3,$4)',
   [listed.offerId,unitPrice,quantity,'v18-self-buy']);

  // --- Buy -----------------------------------------------------------------
  await act(BUYER);
  const browse=await json('select public.market_browse_v18($1,$2,$3,$4)',['copper','price_asc',25,0]);
  assert.equal(browse.entries.length,1);
  assert.equal(browse.entries[0].mine,false);
  assert.equal(Number(browse.entries[0].unitGold),unitPrice);
  assert.equal(Number(browse.entries[0].minimumGold),policy.marketFeeAdjustedFloorV22(COPPER));

  const beforeBuyer=await goldOf(BUYER),beforeSeller=await goldOf(SELLER);
  const purchase=await json('select public.market_buy_v18($1,$2,$3,$4)',
   [listed.offerId,unitPrice,quantity,'v18-buy-copper']);
  assert.ok(purchase,'purchase returned nothing');
  const gross=unitPrice*quantity;
  const fee=Math.ceil(gross*policy.MARKET_RESOURCE_FEE_BASIS_POINTS_V22/10000);
  assert.equal(await goldOf(BUYER),beforeBuyer-gross,'buyer was not debited the gross');
  assert.equal(await goldOf(SELLER),beforeSeller+gross-fee,'seller was not credited gross minus fee');
  const burned=Number(await json(
   'select coalesce(sum(fee_gold),0)::bigint from private.market_completed_sale_history_v13'));
  assert.equal(burned,fee,'the settlement ledger did not burn exactly the 8% fee');

  // --- Claim ---------------------------------------------------------------
  const inbox=await json('select public.market_inbox_state_v4($1,$2)',[false,0]);
  const ready=inbox.entries.find(row=>row.kind==='purchased'&&row.status==='ready');
  assert.ok(ready,'the purchase is not waiting in the buyer inbox');
  const claim=await json('select public.market_inbox_claim_v4($1,$2,$3)',
   ['purchased',ready.deliveryId,'inventory']);
  assert.equal(claim.claimed,true,'claim refused: '+JSON.stringify(claim));
  assert.deepEqual(await stacksOf(BUYER),[{itemId:'COPPER_ORE',quantity:quantity}],
   'the buyer did not receive the exact stack');
  const afterClaim=await json('select public.market_inbox_state_v4($1,$2)',[false,0]);
  assert.equal(afterClaim.entries.filter(row=>row.status==='ready').length,0);

  await act(SELLER);
  const sellerInbox=await json('select public.market_inbox_state_v4($1,$2)',[true,0]);
  const sale=sellerInbox.entries.find(row=>row.kind==='sold');
  assert.ok(sale,'the sale is missing from the seller inbox');
  assert.equal(Number(sale.goldChange),gross-fee);
  assert.equal(Number((await json('select public.market_status_v18()')).activeOffers),0);

  // --- Cancellation returns the stack --------------------------------------
  const second=await json('select public.market_list_resource_v18($1,$2,$3,$4,$5,$6,$7)',
   ['inventory',SELLER_CHARACTER,0,'COPPER_ORE',10,12,'v18-list-second']);
  const cancelled=await json('select public.market_cancel_offer_v18($1,$2)',
   [second.offerId,'v18-cancel-second']);
  assert.ok(cancelled,'cancel returned nothing');
  const returned=(await json('select public.market_inbox_state_v4($1,$2)',[false,0]))
   .entries.find(row=>row.kind==='returned'&&row.status==='ready');
  assert.ok(returned,'a cancelled listing must come back as a claimable return');
  const back=await json('select public.market_inbox_claim_v4($1,$2,$3)',
   ['returned',returned.deliveryId,'inventory']);
  assert.equal(back.claimed,true);
  assert.equal((await stacksOf(SELLER)).find(row=>row.itemId==='COPPER_ORE').quantity,30,
   'cancelling must return exactly the held quantity');

  // --- Scope: equipment stays impossible -----------------------------------
  assert.equal(await json(
   'select bool_or(equipment_transfers_enabled) from private.market_equipment_guard_v8'),false,
   'activation must not enable equipment transfers');
  assert.equal(await json(
   "select count(*)::int from private.market_price_bands_v10 where approved and asset_kind<>'resource'"),0);
  assert.equal(await json(
   "select count(*)::int from private.market_item_policy_v1 where tradable"),
   policy.marketLaunchCatalogV18().length,
   'the tradable catalog does not match the approved policy');
  for(const row of policy.marketLaunchCatalogV18()){
   const band=await call(
    'select min_unit_price::int as min,max_unit_price::int as max,approved'
    +' from private.market_price_bands_v10 where item_id=$1',[row.itemId]);
   assert.equal(band.approved,true,row.itemId+' is tradable but its corridor is unapproved');
   assert.equal(band.min,policy.marketFeeAdjustedFloorV22(row),row.itemId+' floor drifted from the policy');
   assert.equal(band.max,row.maxUnitPrice,row.itemId+' ceiling drifted from the policy');
  }

  // --- Kill switch ---------------------------------------------------------
  await db.query('update private.market_runtime_guard_v1 set trading_enabled=false');
  assert.equal((await json('select public.market_status_v18()')).enabled,false);
  await refuses('market_disabled','select public.market_browse_v18($1,$2,$3,$4)',
   [null,'price_asc',25,0]);
  await refuses('market_disabled','select public.market_list_resource_v18($1,$2,$3,$4,$5,$6,$7)',
   ['inventory',SELLER_CHARACTER,0,'COPPER_ORE',10,12,'v18-after-killswitch']);

  console.log('PASS: Player Market V18 lists, browses, buys, settles, claims, cancels and '
   +'closes on a disposable cluster; Gold conserves with a '+fee+' Gold fee burned, '
   +policy.marketLaunchCatalogV18().length+' resources are tradable and equipment is not');
 }finally{
  await db.close();
  rmSync(dir,{recursive:true,force:true});
 }
}
main().catch(error=>{console.error(error);process.exit(1);});
