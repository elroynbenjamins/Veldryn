/** Buy orders of the Player Market on a real PostgreSQL: price, Gold set aside, who is served first, partial sales, ends
 * and who may see them. Needs WB_PG_URL and WB_PG_DRIVER, see market-v24-pg-harness.mjs. */
import assert from 'node:assert/strict';
import {market} from './market-v24-pg-harness.mjs';
const ORE='COPPER_ORE',ok=text=>console.log('ok: '+text);
const m=await market({db:'market_v26_orders'});
const book=async who=>(await m.call(who.id,'market_material_v19',{p_item_id:ORE})).orders;
const mine=async who=>(await m.call(who.id,'market_my_offers_v18',{p_history:false,p_offset:0})).orders;
const seller=(q=2000,extra={})=>m.account({gold:1000,inventory:[{itemId:ORE,quantity:q}],...extra});
try{
 const ann=await seller(),bob=await m.account({gold:100000}),cid=await m.account({gold:100000}),out=await m.account({gold:100000});await m.testers([ann.id,bob.id,cid.id]);
 {const o=await m.order(bob,ORE,300,12);assert.deepEqual([o.bought,o.ordered,o.goldReserved,o.goldSpent],[0,300,3600,0]);assert.equal(await m.goldOf(bob.id),96400,'the Gold is set aside at once');
  await m.order(cid,ORE,50,14);await m.order(cid,ORE,100,12);
  assert.deepEqual(await book(ann),[{units:50,unitGold:14,mine:false},{units:300,unitGold:12,mine:false},{units:100,unitGold:12,mine:false}],'best price first, then the older one');
  assert.deepEqual((await book(bob)).map(x=>[x.units,x.mine]),[[50,false],[100,false],[300,true]]);
  const row=(await m.call(ann.id,'market_depth_v19',{p_search:null,p_limit:60,p_offset:0})).entries[0];assert.deepEqual([row.itemId,row.units,row.bestUnitGold,row.wantedUnits,row.wantedUnitGold],[ORE,0,null,450,14],'a material nobody sells is on the list when somebody wants it');
  const status=await m.call(bob.id,'market_status_v18');assert.deepEqual([status.ordersEnabled,status.openOrders,status.maxOpenOrders],[true,1,20]);ok('an order sets its Gold aside and stands in the book, best price first');}
 {const s=await m.sell(ann,ORE,150,12,50*14+100*12);assert.deepEqual([s.sold,s.orders,s.listed],[150,2,0]);assert.equal(await m.goldOf(ann.id),1000+s.goldReceived);assert.equal(s.goldReceived,700-56+1200-96,'8% of every sale');
  assert.equal(await m.goldOf(bob.id),96400);assert.equal(await m.goldOf(cid.id),100000-700-1200,'the buyers pay nothing a second time');
  assert.equal((await mine(bob))[0].remaining,200);const box=(await m.inbox(bob)).entries;assert.deepEqual([box[0].kind,box[0].quantity,box[0].goldChange],['purchased',100,-1200]);await m.claim(bob,box[0].deliveryId,'bank');assert.equal(await m.quantity(bob.id,ORE),100);
  ok('a sale serves the best price and then the oldest order, at the price of each order, and the goods wait in Deliveries');}
 {await m.refused(m.sell(ann,ORE,100,12,1201),'market_fill_price_changed');assert.equal(await m.quantity(ann.id,ORE),1850,'refused: nothing moved');
  const s=await m.sell(ann,ORE,500,12,3600);assert.deepEqual([s.sold,s.listed],[300,200]);const l=(await m.call(ann.id,'market_my_offers_v18',{p_history:false,p_offset:0})).entries;assert.deepEqual([l.length,l[0].quantity,l[0].unitPrice],[1,200,12]);
  assert.deepEqual(await book(ann),[]);assert.deepEqual((await mine(bob)).map(x=>[x.status,x.remaining]),[['filled',0]]);
  ok('what no order takes becomes one listing at the lowest price of the seller, and a changed book is refused');}
 {const o=await m.order(bob,ORE,260,13);assert.deepEqual([o.bought,o.goldSpent,o.ordered,o.goldReserved],[200,2400,60,780],'the listing is bought at its own lower price');await m.cancelOrder(bob,o.orderId);
  assert.equal((await m.cancelOrder(bob,o.orderId)).goldReturned,0,'a second tap gives nothing');assert.equal(await m.goldOf(bob.id),96400-2400);
  const all=await m.order(bob,ORE,20,12);await m.sell(ann,ORE,20,12);await m.refused(m.cancelOrder(bob,all.orderId),'market_order_filled');await m.refused(m.cancelOrder(cid,all.orderId),'market_order_not_found');ok('an order buys what is on sale first; cancelling returns the rest once');}
 {await m.order(bob,ORE,30,12);await m.sell(bob,ORE,30,12,0,{p_location:'bank',p_holder:null}).then(r=>assert.deepEqual([r.sold,r.listed],[0,30],'nobody sells to themselves'),()=>assert.fail());
  await m.cancel(bob,(await m.call(bob.id,'market_my_offers_v18',{p_history:false,p_offset:0})).entries[0].id);const before=[await m.goldOf(bob.id),await mine(bob)];
  await m.refused(m.order(bob,ORE,5,12),'market_listing_quantity_not_approved');await m.refused(m.order(bob,ORE,50,1e6),'market_price_out_of_range');await m.refused(m.order(bob,ORE,1e6,14),'market_insufficient_gold');await m.refused(m.order(bob,'WOLF_FANG_X',50,14),/market_item_not_tradable/);
  for(const [q,u] of [[0,5],[-5,5],[10,0],[10,-1],[3e9,5]])await m.refused(m.order(bob,ORE,q,u),/invalid_market_request|integer/);
  const low=await m.account({gold:5000,xp:0});await m.testers([ann.id,bob.id,cid.id,low.id]);const high='FROSTIRON',guide=await m.call(low.id,'market_price_guide_v18',{p_item_id:high});await m.refused(m.order(low,high,guide.minimumLot,guide.minUnitPrice),'market_level_required');
  assert.deepEqual([await m.goldOf(bob.id),await mine(bob)],before);for(let i=0;i<19;i++)await m.order(bob,ORE,10,9);await m.refused(m.order(bob,ORE,10,9),'market_order_cap');for(const o of await mine(bob))if(o.status==='open')await m.cancelOrder(bob,o.id);
  ok('own goods, amount, price range, level, Gold and the limit of 20 orders are checked before anything moves');}
 {// the buyer now plays a character that may not have the item: skipped, and in nobody's way
  await m.order(bob,ORE,40,14);await m.order(cid,ORE,40,13);await m.sql.unsafe("update public.online_game_states set state=jsonb_set(state,'{character,id}','\"someone\"') where account_id=$1",[bob.id]);
  assert.deepEqual((await book(ann)).map(x=>x.unitGold),[13]);assert.equal((await m.sell(ann,ORE,40,13,520)).sold,40);await m.sql.unsafe("update public.online_game_states set state=jsonb_set(state,'{character,id}',to_jsonb(character_id::text)) where account_id=$1",[bob.id]);
  await m.testers([ann.id,cid.id]);assert.deepEqual(await book(ann),[],'an order of somebody who left the list is not in the book');const o=(await mine(bob)).find(x=>x.status==='open');const gold=await m.goldOf(bob.id);
  assert.deepEqual((await m.worker()).ordersExpired,0);assert.ok(JSON.stringify(await m.value("select current_value from public.ops_remote_config where config_key='feature.player_market.goods'")).includes(bob.id),'and still sees the Market entry');
  await m.cancelOrder(bob,o.id);assert.equal(await m.goldOf(bob.id),gold+560);await m.testers([ann.id,bob.id,cid.id]);
  for(const call of [m.order(out,ORE,10,10),m.sell(out,ORE,10,10)])await m.refused(call,'market_disabled');await m.refused(m.order({id:null},ORE,10,10),/permission denied/);
  ok('a buyer who cannot receive now, or who left the testers, blocks nobody and gets the Gold back');}
 {const o=await m.order(bob,ORE,40,14),gold=await m.goldOf(bob.id);await m.sql.unsafe("update private.market_buy_orders_v26 set expires_at=now()-interval '1 minute' where order_id=$1",[o.orderId]);
  assert.deepEqual(await book(ann),[]);assert.equal((await m.worker()).ordersExpired,1);assert.equal(await m.goldOf(bob.id),gold+560);assert.equal((await mine(bob)).find(x=>x.id===o.orderId).status,'expired');assert.equal((await m.worker()).ordersExpired,0);
  const p=await m.order(bob,ORE,40,14);await m.sql.unsafe('update private.market_order_guard_v26 set orders_enabled=false');await m.refused(m.order(bob,ORE,40,14),'market_orders_disabled');const shut=await m.sell(ann,ORE,40,13);assert.equal(shut.sold,0,'orders off: a sale is a listing');await m.cancel(ann,shut.offerId);await m.cancelOrder(bob,p.orderId);
  await m.sql.unsafe('update private.market_order_guard_v26 set orders_enabled=true');const q=await m.order(bob,ORE,240,12);await m.sql.unsafe('update private.market_runtime_guard_v1 set trading_enabled=false');
  await m.refused(m.cancelOrder(bob,q.orderId),'market_disabled');assert.equal((await m.call(bob.id,'market_status_v18')).paused,true);await m.sql.unsafe('update private.market_runtime_guard_v1 set trading_enabled=true');await m.cancelOrder(bob,q.orderId);
  ok('expired orders return their Gold by themselves; orders can be switched off alone; the emergency stop keeps everything where it is');}
 {// A cancelled deposit goes to the character being played, through wallet, save and character row
  await m.sql.unsafe('update public.character_wallets set gold=gold+700 where character_id=$1',[bob.character]);const o=await m.order(bob,ORE,10,10);const g=await m.goldOf(bob.id);await m.cancelOrder(bob,o.orderId);assert.equal(await m.goldOf(bob.id),g+100,'Gold that stood in the wallet first is not lost');
  const start=await m.quantity(ann.id,ORE);await m.order(bob,ORE,30,13);const key='sell-again-0001',first=await m.sell(ann,ORE,30,13,390,{p_request_key:key});assert.deepEqual(await m.sell(ann,ORE,30,13,390,{p_request_key:key}),first);assert.equal(await m.quantity(ann.id,ORE),start-30);
  await m.refused(m.sell(ann,ORE,31,13,390,{p_request_key:key}),'market_idempotency_conflict');
  await m.order(bob,ORE,30,13);await m.sql.unsafe('select private.market_erase_account_v24($1)',[bob.id]);assert.equal(await m.value('select count(*)::int from private.market_buy_orders_v26 where buyer_account_id=$1',[bob.id]),0);ok('a repeated sale counts once, and a removed account leaves no order');}
}finally{await m.close();}
console.log('PASS: Player Market V26 buy orders on a real PostgreSQL');
