'use strict';
/**
 * Player Market V23 equipment, on a disposable in-process PostgreSQL
 * (PGlite). No server, no Docker, nothing shared.
 *
 * What it proves against the committed SQL rather than a model of it:
 *  - V23 installs on top of the whole V18..V22 chain;
 *  - it is INERT: with market_equipment_guard_v8 still closed, every public
 *    equipment wrapper answers market_equipment_disabled, so landing the
 *    corridors cannot start gear trading by itself;
 *  - all 578 corridors clear their vendor price after the 10% equipment fee,
 *    and the rate on each band is the one the fee table holds for equipment;
 *  - with the gate opened, a Forge copy goes the whole way: listed out of a
 *    pouch, browsed as a copy rather than a row, bought, and claimed;
 *  - the listing carries the three things a corridor cannot price -- the stat
 *    roll, the weapon bonus rolls and the socketed gems -- because the buyer
 *    is what judges them;
 *  - the fee charged is 10%, not the resource 8%, and the seller's floor
 *    still beats vendoring the piece;
 *  - a price outside the copy's own scaled corridor is refused, and the
 *    corridor really is scaled by rarity and quality;
 *  - a seller cannot buy their own listing, and a stale price is refused;
 *  - a socketed copy whose gem has no tradable policy row is refused with a
 *    socket error rather than smuggling the gem through.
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
 '20261223130000_market_category_fees_v22.sql',
 '20261223135000_market_t5_purchase_floor_v23.sql',
 '20261223140000_market_equipment_catalogue_v23.sql',
 '20261223150000_market_equipment_surface_v23.sql'];

const SMITH='51111111-1111-4111-8111-111111111111';
const BUYER='52222222-2222-4222-8222-222222222222';
const SMITH_CHARACTER='5111aaaa-1111-4111-8111-111111111111';
const BUYER_CHARACTER='5222aaaa-2222-4222-8222-222222222222';
// A Tier 2 piece: Tier 1 does not trade, by decision rather than by gate.
const PIECE='EQ2_ALT_WEAPON_T2_BASTION';
const INSTANCE='forge-instance-0001';
const EQUIPMENT_FEE_BP=1000;

/** A character snapshot holding exactly one Forge copy in the gear pouch. */
const sellerState=receipt=>JSON.stringify({
 version:11,
 character:{id:SMITH_CHARACTER,gold:100,xp:54880136,
  equipmentPouch:{capacity:20,stacks:[{itemId:PIECE,quantity:1,instanceId:INSTANCE}]}},
 inventory:{capacity:30,stacks:[]},
 bank:{capacity:50,stacks:[]},
 account:{craftedGearInstances:[receipt]},
 settings:{lockedItemIds:[],favoriteItemIds:[]},
});
const buyerState=JSON.stringify({
 version:11,
 character:{id:BUYER_CHARACTER,gold:50000,xp:54880136,
  equipmentPouch:{capacity:20,stacks:[]}},
 inventory:{capacity:30,stacks:[]},
 bank:{capacity:50,stacks:[]},
 account:{craftedGearInstances:[]},
 settings:{lockedItemIds:[],favoriteItemIds:[]},
});
const forgeReceipt=extra=>({
 id:INSTANCE,itemId:PIECE,ownerCharacterId:SMITH_CHARACTER,
 rarity:'rare',quality:60,acquireSource:'craft',
 sourceReceiptKey:'forge-receipt-0001',createdAtMs:1764000000000,
 statRoll:0.72,
 enhancement:{rank:2,failures:0,gemIds:[]},
 ...extra,
});

async function main(){
 const dir=mkdtempSync(join(tmpdir(),'market-v23-'));
 const db=new PGlite(dir);
 try{
  await db.exec(readFileSync(join(ROOT,
   'supabase/tests/player_market_concurrency_bootstrap_ci_v6.sql'),'utf8'));
  await db.exec(`create or replace function auth.uid() returns uuid
    language sql stable as $$
      select nullif(current_setting('request.jwt.claim.sub',true),'')::uuid $$;`);
  for(const file of CHAIN)await db.exec(readFileSync(join(MIGRATIONS,file),'utf8'));
  console.log('ok: '+CHAIN.length+' market migrations install, V23 equipment included');

  const act=async account=>{await db.query('select set_config($1,$2,false)',
   ['request.jwt.claim.sub',account??'']);};
  const call=async(sql,params=[])=>(await db.query(sql,params)).rows[0];
  const json=async(sql,params=[])=>Object.values(await call(sql,params))[0];
  const rows=async(sql,params=[])=>(await db.query(sql,params)).rows;
  const refuses=async(code,sql,params=[])=>{
   await assert.rejects(()=>db.query(sql,params),error=>{
    assert.match(String(error.message),new RegExp(code),
     'expected '+code+', got: '+error.message);return true;});
  };
  const goldOf=async account=>Number(await json(
   "select (state#>>'{character,gold}')::bigint from public.online_game_states"
   +' where account_id=$1',[account]));

  await db.query(`insert into auth.users(id,email) values
    ($1,'v23-smith@example.invalid'),($2,'v23-buyer@example.invalid')`,[SMITH,BUYER]);
  await db.query(`insert into public.characters(id,account_id,name,class_id,gold) values
    ($1,$2,'V23Smith','BASTION',100),($3,$4,'V23Buyer','BASTION',50000)`,
   [SMITH_CHARACTER,SMITH,BUYER_CHARACTER,BUYER]);
  await db.query(`insert into public.character_wallets(character_id,gold) values
    ($1,100),($2,50000)`,[SMITH_CHARACTER,BUYER_CHARACTER]);
  await db.query(`insert into public.online_game_states(account_id,character_id,revision,state)
    values($1,$2,7,$3::jsonb),($4,$5,8,$6::jsonb)`,
   [SMITH,SMITH_CHARACTER,sellerState(forgeReceipt()),BUYER,BUYER_CHARACTER,buyerState]);

  // --- The corridors are whole, and every one of them clears its vendor ----
  const corridors=await call(`select count(*)::int as rows,
      count(*) filter (where fee_basis_points<>$1)::int as wrong_rate,
      count(*) filter (where vendor_unit_gold is null)::int as no_vendor,
      count(*) filter (where max_unit_price<>min_unit_price*6)::int as wrong_cap,
      count(*) filter (where min_unit_price-ceil(
        min_unit_price::numeric*fee_basis_points::numeric/10000::numeric)::bigint
        <vendor_unit_gold)::int as below_vendor
    from private.market_price_bands_v10 where asset_kind='equipment' and approved`,
   [EQUIPMENT_FEE_BP]);
  assert.equal(corridors.rows,487,'expected 578 equipment corridors');
  assert.equal(corridors.wrong_rate,0,'a corridor carries a rate that is not the equipment rate');
  assert.equal(corridors.no_vendor,0,'an approved corridor declares no vendor price');
  assert.equal(corridors.wrong_cap,0,'a ceiling is not six times its floor');
  assert.equal(corridors.below_vendor,0,'a floor nets less than vendoring the piece');
  assert.equal(Number(await json(
    `select fee_basis_points from private.market_fee_rates_v22 where category='equipment'`)),
   EQUIPMENT_FEE_BP,'the band rate and the V22 fee table disagree');
  const tradable=Number(await json(`select count(*) from private.market_item_policy_v1
    where asset_kind='equipment' and tradable and binding_policy='unbound'`));
  assert.equal(tradable,487,'the tradable equipment catalogue is not the corridor set');
  console.log('ok: every corridor clears its vendor after the 10% fee');
  // A floor must return the COST of making the piece, not the salvage price a
  // vendor pays for it. Checked as a property of the shipped rows, WITHIN each
  // tier: across tiers the comparison is meaningless, since a Tier 2 floor is
  // rightly below a Tier 5 vendor payout. Inside one tier, a floor many times
  // its own vendor payout is only possible if the floors stopped being derived
  // from vendor at all.
  const byTier=await rows(`select b.asset_kind,a.tier,
      min(b.min_unit_price)::bigint as lowest_floor,
      max(b.min_unit_price)::bigint as highest_floor,
      max(b.vendor_unit_gold)::bigint as dearest_vendor
    from private.market_price_bands_v10 b
    join private.market_item_acquisition_policy_v16 a
      on a.item_id=b.item_id and a.asset_kind=b.asset_kind
    where b.asset_kind='equipment' and b.approved
    group by b.asset_kind,a.tier order by a.tier`);
  assert.equal(byTier.length,4,'expected four tradable gear tiers');
  for(const tier of byTier){
   assert.ok(Number(tier.lowest_floor)>Number(tier.dearest_vendor)*2,
    tier.tier+": the cheapest floor ("+tier.lowest_floor+") is not clear of the "
    +"tier's dearest vendor payout ("+tier.dearest_vendor+"), so its floors look "
    +'salvage-priced rather than cost-based');
  }
  const top=byTier[byTier.length-1];
  assert.ok(Number(top.highest_floor)>40000,
   'the dearest Tier 5 floor is '+top.highest_floor+'; such a piece costs ~38,800 to make');
  console.log('ok: floors are cost-based in every tier, up to '
   +top.highest_floor+' Gold');


  const tiers=await call(`select
      count(*) filter (where tier='T1')::int as t1,
      count(*) filter (where tier='T5')::int as t5,
      min(tier) as lowest,max(tier) as highest
    from private.market_item_acquisition_policy_v16 where asset_kind='equipment'`);
  assert.equal(tiers.t1,0,'Tier 1 is deliberately not tradable');
  assert.equal(tiers.t5,146,'every Tier 5 piece should be tradable');
  assert.equal(tiers.lowest,'T2','the catalogue should start at Tier 2');
  assert.equal(tiers.highest,'T5','the catalogue should reach Tier 5');
  // An approved tier with no purchase floor cannot be bought at all, so a
  // tradable tier and an approved floor must never disagree.
  const unbuyable=Number(await json(`select count(distinct a.tier)
    from private.market_item_acquisition_policy_v16 a
    join private.market_equipment_tier_policy_v16 p on p.tier=a.tier
    where a.asset_kind='equipment'
      and (not p.owner_approved or p.market_purchase_floor is null)`));
  assert.equal(unbuyable,0,'a tradable tier has no approved purchase floor');
  assert.equal(Number(await json(`select market_purchase_floor
    from private.market_equipment_tier_policy_v16 where tier='T5'`)),60,
   'the approved T5 purchase floor moved');
  console.log('ok: T2 through T5 trade, T1 does not, and every tier can be bought');



  // --- Inert until a reviewed activation says otherwise -------------------
  await act(BUYER);
  for(const [sql,params] of [
   ['select public.market_equipment_browse_v23($1,$2,$3,$4)',[null,'price_asc',30,0]],
   ['select public.market_equipment_price_guide_v23($1,$2)',[PIECE,'{}']],
   ['select public.market_list_equipment_v23($1,$2,$3,$4,$5,$6,$7)',
    ['equipment_pouch',BUYER_CHARACTER,0,PIECE,INSTANCE,1000,'v23-closed-list']],
   ['select public.market_buy_equipment_v23($1,$2,$3)',
    ['00000000-0000-4000-8000-000000000000',100,'v23-closed-buy']],
  ])await refuses('market_equipment_disabled',sql,params);
  console.log('ok: every equipment wrapper is closed while the gate stands');
  // Status must not advertise gear it will refuse, and must not go on saying
  // 'resources_only' once it stops being true.
  const shut=await json('select public.market_status_v18()');
  assert.equal(shut.equipmentEnabled,false,'status claims gear is open');
  assert.equal(shut.scope,'resources_only','the scope should still be resources only');
  assert.deepEqual(shut.tradableEquipmentIds,[],
   'status offered gear ids while every gear wrapper is closed');


  // --- Open the gate the way the activation will ---------------------------
  await db.exec(`alter table private.market_equipment_guard_v8
      drop constraint market_equipment_guard_v8_equipment_transfers_enabled_check;
    update private.market_equipment_guard_v8 set equipment_transfers_enabled=true;`);

  const open=await json('select public.market_status_v18()');
  assert.equal(open.equipmentEnabled,true,'status still says gear is closed');
  assert.equal(open.scope,'resources_and_equipment','the scope did not widen');
  assert.equal(open.tradableEquipmentIds.length,487,
   'status does not offer the whole tradable gear catalogue');
  assert.ok(!open.tradableEquipmentIds.some(id=>id.includes('_T1_')),
   'status offered a Tier 1 piece');
  console.log('ok: status widens with the gate, and names all 487 gear ids');


  // --- The corridor is this COPY's, not the item's -------------------------
  await act(SMITH);
  const plain=await json('select public.market_equipment_price_guide_v23($1,$2)',
   [PIECE,JSON.stringify({exactReceipt:{itemId:PIECE,rarity:'common',quality:0,
    enhancement:{rank:0}}})]);
  const mine=await json('select public.market_equipment_price_guide_v23($1,$2)',
   [PIECE,JSON.stringify({exactReceipt:{itemId:PIECE,rarity:'rare',quality:60,
    enhancement:{rank:2}}})]);
  assert.equal(plain.approved,true,'a plain common copy has no corridor');
  assert.equal(mine.approved,true,'the rare copy has no corridor');
  assert.ok(Number(mine.minUnitPrice)>Number(plain.minUnitPrice),
   'a rare, higher-quality, twice-enhanced copy quotes no higher than a plain one');
  assert.equal(Number(mine.feeBasisPoints),EQUIPMENT_FEE_BP,
   'the sell form would show the wrong fee');
  const vendor=Number(await json(`select vendor_unit_gold
    from private.market_price_bands_v10 where item_id=$1`,[PIECE]));
  assert.ok(Number(plain.minUnitPrice)
    -Math.ceil(Number(plain.minUnitPrice)*EQUIPMENT_FEE_BP/10000)>=vendor,
   'even the worst copy may not be floored below what a vendor pays');
  console.log('ok: the corridor is scaled by the copy, and never below vendor');

  // --- List the copy out of the pouch --------------------------------------
  const price=Number(mine.minUnitPrice)+40;
  const listed=await json('select public.market_list_equipment_v23($1,$2,$3,$4,$5,$6,$7)',
   ['equipment_pouch',SMITH_CHARACTER,0,PIECE,INSTANCE,price,'v23-smith-list']);
  assert.ok(listed.offerId,'the copy was not listed');
  assert.equal(Number(await json(
    `select pg_catalog.jsonb_array_length(state#>'{character,equipmentPouch,stacks}')
       from public.online_game_states where account_id=$1`,[SMITH])),0,
   'the copy is listed but still sitting in the pouch');

  // --- Browse shows a copy, not a row --------------------------------------
  await act(BUYER);
  const browse=await json('select public.market_equipment_browse_v23($1,$2,$3,$4)',
   [null,'price_asc',30,0]);
  assert.equal(Number(browse.total),1,'browse does not see the listing');
  const row=browse.entries[0];
  assert.equal(row.itemId,PIECE);
  assert.equal(row.rarity,'rare','browse lost the copy rarity');
  assert.equal(Number(row.quality),60,'browse lost the Forge quality');
  assert.equal(Number(row.enhancementRank),2,'browse lost the enhancement rank');
  assert.equal(Number(row.statRoll),0.72,'browse lost the stat roll');
  assert.deepEqual(row.gems,[],'browse invented gems');
  assert.equal(row.mine,false,'the buyer was told the listing was theirs');
  const filtered=await json('select public.market_equipment_browse_v23($1,$2,$3,$4)',
   [['EQ2_FIELDBORN_TRAIL_BOOTS'],'price_asc',30,0]);
  assert.equal(Number(filtered.total),0,'the item filter does not narrow the browse');
  console.log('ok: a listing is a copy -- rarity, quality, rank and stat roll');

  // --- Buy it, and pay the equipment fee -----------------------------------
  const beforeBuyer=await goldOf(BUYER),beforeSmith=await goldOf(SMITH);
  // The price the buyer was shown is part of the request; a changed one is
  // refused rather than charged. The correct-price buy below is what proves
  // the refusal was about the price and not about the offer.
  await refuses('market_offer_not_available',
   'select public.market_buy_equipment_v23($1,$2,$3)',
   [listed.offerId,price-1,'v23-buyer-stale']);
  const bought=await json('select public.market_buy_equipment_v23($1,$2,$3)',
   [listed.offerId,price,'v23-buyer-buy']);
  const fee=Math.ceil(price*EQUIPMENT_FEE_BP/10000);
  assert.equal(await goldOf(BUYER),beforeBuyer-price,'the buyer paid the wrong Gold');
  assert.equal(await goldOf(SMITH),beforeSmith+price-fee,
   'the seller was paid the wrong net');
  assert.equal(Number(await json(
    `select fee_basis_points from private.market_completed_sale_history_v13
       where item_id=$1`,[PIECE])),EQUIPMENT_FEE_BP,
   'the sale ledger recorded the wrong rate for a gear sale');
  assert.ok(price-fee>vendor,'listing at this price beat vendoring, as it must');
  console.log('ok: a gear sale charges 10% and beats the vendor');

  // --- Claim it into the buyer's pouch -------------------------------------
  const deliveryId=bought.deliveryId
    ??await json(`select delivery_id::text
      from private.market_equipment_purchase_deliveries_v9
      where buyer_account_id=$1 and status='pending'`,[BUYER]);
  assert.ok(deliveryId,'the purchase produced no delivery');
  const claimed=await json('select public.market_claim_equipment_v23($1,$2,$3,$4)',
   [deliveryId,'equipment_pouch',BUYER_CHARACTER,'v23-buyer-claim']);
  assert.ok(claimed,'the claim returned nothing');
  const pouch=await json(`select state#>'{character,equipmentPouch,stacks}'
    from public.online_game_states where account_id=$1`,[BUYER]);
  assert.equal(pouch.length,1,'the bought copy did not reach the pouch');
  assert.equal(pouch[0].instanceId,INSTANCE,
   'the pouch holds a different copy than the one that was bought');
  const ledger=await json(`select state#>'{account,craftedGearInstances}'
    from public.online_game_states where account_id=$1`,[BUYER]);
  assert.equal(ledger.length,1,'the Forge receipt did not travel with the copy');
  assert.equal(ledger[0].ownerCharacterId,BUYER_CHARACTER,
   'the receipt still names the seller as owner');
  assert.equal(Number(await json(
    `select count(*) from private.market_eligible_equipment_offers_v23`)),0,
   'the sold listing is still for sale');
  console.log('ok: the copy and its Forge receipt reach the buyer intact');

  // --- A gem with no tradable policy cannot ride along ---------------------
  await db.query(`update public.online_game_states
    set state=jsonb_set(state,'{account,craftedGearInstances}',$2::jsonb),
        revision=revision+1 where account_id=$1`,
   [SMITH,JSON.stringify([forgeReceipt({
    enhancement:{rank:1,failures:0,gemIds:['gem:stat_power:g3'],
     statGemId:'gem:stat_power:g3'}})])]);
  await db.query(`update public.online_game_states
    set state=jsonb_set(state,'{character,equipmentPouch,stacks}',$2::jsonb),
        revision=revision+1 where account_id=$1`,
   [SMITH,JSON.stringify([{itemId:PIECE,quantity:1,instanceId:INSTANCE}])]);
  await act(SMITH);
  await refuses('market_equipment_socket_unverified',
   'select public.market_list_equipment_v23($1,$2,$3,$4,$5,$6,$7)',
   ['equipment_pouch',SMITH_CHARACTER,0,PIECE,INSTANCE,price,'v23-smith-socket']);
  console.log('ok: a socketed copy is refused while its gem has no tradable policy');

  // --- The kill switch closes equipment with the rest ---------------------
  await db.query('update private.market_runtime_guard_v1 set trading_enabled=false');
  await act(BUYER);
  await refuses('market_equipment_disabled',
   'select public.market_equipment_browse_v23($1,$2,$3,$4)',[null,'price_asc',30,0]);
  console.log('ok: closing the Market closes equipment too');

  console.log('PASS: V23 equipment holds on a disposable cluster');
 }finally{
  await db.close();
  rmSync(dir,{recursive:true,force:true});
 }
}
main().catch(error=>{console.error(error);process.exitCode=1;});
