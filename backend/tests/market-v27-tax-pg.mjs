/** Disposable localhost PostgreSQL only. No production/staging data use. */
import assert from 'node:assert/strict';
import {market,copy,GEAR,stackOf} from './market-v24-pg-harness.mjs';
const m=await market({db:'market_v27_tax'});
const ORE='COPPER_ORE';
const quote=(p,q,cap=null)=>m.call(p.id,'market_quote_units_v27',{p_item_id:ORE,p_quantity:q,p_max_unit_price:cap});
const buy=(p,q,h,key=m.key('buy27'),cap=null)=>m.call(p.id,'market_buy_units_v27',{p_item_id:ORE,p_quantity:q,p_max_unit_price:cap,p_quote_hash:h,p_request_key:key});
const tuple=q=>[q.grossGold,q.buyerFeeGold,q.sellerFeeGold,q.buyerTotalGold,q.sellerNetGold];
const activate=()=>m.sql.unsafe('update private.market_tax_guard_v27 set enabled=true where singleton');
const disableOrders=()=>m.sql.unsafe('update private.market_order_guard_v26 set orders_enabled=false where singleton');
try {
 // The migration owns BEGIN/COMMIT; reserve one physical connection, then
 // release it back to the full pool for the real multi-session race tests.
 const migrationConnection=await m.sql.reserve();
 try {await migrationConnection.unsafe(m.read('migrations/20261226000100_market_dual_trade_tax_v27.sql'));}
 finally {migrationConnection.release();}
 const seller=await m.account({gold:1000,inventory:[{itemId:ORE,quantity:1000}]});
 const buyer=await m.account({gold:1000000}),other=await m.account({gold:1000000}),out=await m.account({gold:1000000});
 const smith=await m.account({gold:1000,pouch:[stackOf('dual-gear'),stackOf('locked-copy')],gear:[copy('dual-gear'),copy('locked-copy',{locked:true})]});
 await m.testers([seller.id,buyer.id,other.id,smith.id]);
 assert.equal((await m.call(buyer.id,'market_status_v18')).tradeTaxVersion,22);
 await m.refused(quote(buyer,100),'market_tax_upgrade_required');
 const oldOffer=await m.list(seller,ORE,100,10);
 const legacyAsk={p_request_key:'old-fill-0001'};
 const old=await m.buy(buyer,ORE,100,1000,legacyAsk);
 assert.equal(old.goldSpent,1000);
 const orderAsk={p_request_key:'old-order-0001'};
 const oldOrder=await m.order(other,ORE,20,10,orderAsk);
 await disableOrders();
 await m.refused(activate(),'market_legacy_orders_pending');
 assert.equal((await m.cancelOrder(other,oldOrder.orderId)).goldReturned,200);
 // Multi-session gate serialization: a settlement-mode row lock must
 // hold activation until the in-flight legacy transaction can finish.
 let releaseGate,heldGate;const held=new Promise(resolve=>{heldGate=resolve});
 const block=new Promise(resolve=>{releaseGate=resolve});
 const inFlight=m.sql.begin(async tx=>{await tx.unsafe('select enabled from private.market_tax_guard_v27 where singleton for share');heldGate();await block;});
 await held;let flipped=false;const flip=activate().then(()=>{flipped=true;});
 await new Promise(resolve=>setTimeout(resolve,30));
 try{assert.equal(flipped,false,'tax activation waits for existing settlement mode lock');}finally{releaseGate();}
 await inFlight;await flip;
 const status=await m.call(buyer.id,'market_status_v18');assert.deepEqual([status.tradeTaxVersion,status.buyerFeeBasisPoints,status.sellerFeeBasisPoints,status.ordersEnabled],[27,500,500,false]);
 assert.deepEqual(await m.buy(buyer,ORE,100,1000,legacyAsk),old);
 assert.deepEqual(await m.order(other,ORE,20,10,orderAsk),oldOrder);
 await m.refused(m.buy(buyer,ORE,100,1000),'market_tax_upgrade_required');
 await m.refused(quote(out,100),'market_disabled');await m.refused(quote({id:null},100),/permission denied|auth_required/);
 await m.refused(m.order(other,ORE,20,10),'market_orders_disabled');
 const tiny=await m.value('select private.market_dual_tax_v27(2)');assert.deepEqual(tuple(tiny),[2,1,1,3,1]);
 await m.refused(m.value('select private.market_dual_tax_v27(1)'),'market_tax_quote_invalid');
 const firstTiny=await m.value('select private.market_dual_tax_v27(10,0)');const secondTiny=await m.value('select private.market_dual_tax_v27(9,10)');
 assert.deepEqual([firstTiny.buyerFeeGold,secondTiny.buyerFeeGold],[1,0]);
 for(let n=4;n<100;n++)for(let a=2;a<=n-2;a++)assert.equal(Math.ceil(a/20)+(Math.ceil(n/20)-Math.ceil(a/20)),Math.ceil(n/20),'cumulative split neutrality');
 const offer=await m.list(seller,ORE,200,10);
 const first=await quote(buyer,100);assert.deepEqual(tuple(first),[1000,50,50,1050,950]);
 let bg=await m.goldOf(buyer.id),sg=await m.goldOf(seller.id);
 await m.refused(buy(buyer,100,'0'.repeat(64)),'market_fill_price_changed');
 assert.equal(await m.goldOf(buyer.id),bg);
 const key='v27-concurrent-0001';
 const both=await Promise.all([buy(buyer,100,first.quoteHash,key),buy(buyer,100,first.quoteHash,key)]);
 assert.deepEqual(both[0],both[1]);assert.equal(both[0].goldSpent,1050);
 assert.equal(await m.goldOf(buyer.id),bg-1050);assert.equal(await m.goldOf(seller.id),sg+950);
 assert.equal((await m.inbox(buyer)).entries.find(e=>e.deliveryId===both[0].deliveries[0].deliveryId).goldChange,-1050);
 await m.claim(buyer,both[0].deliveries[0].deliveryId,'bank');
 await m.refused(buy(buyer,99,first.quoteHash,key),'market_idempotency_conflict');
 const next=await quote(other,100);await m.cancel(seller,offer.offerId);
 await m.refused(buy(other,100,next.quoteHash),/market_fill_not_available|market_fill_price_changed/);
 const refundBox=(await m.inbox(seller)).entries.find(e=>e.kind==='returned');if(refundBox)await m.claim(seller,refundBox.deliveryId,'bank');
 const second=await m.list(seller,ORE,100,10);const q2=await quote(other,100);
 bg=await m.goldOf(other.id);sg=await m.goldOf(seller.id);
 await m.expireNow(second.offerId);await m.refused(buy(other,100,q2.quoteHash),/market_fill_not_available|market_fill_price_changed/);
 assert.equal(await m.goldOf(other.id),bg);assert.equal(await m.goldOf(seller.id),sg);
 const gearGuide=await m.call(smith.id,'market_equipment_price_guide_v23',{p_item_id:GEAR,p_attributes:{exactReceipt:copy('dual-gear')}});
 const listGear=(id,idx)=>m.call(smith.id,'market_list_equipment_v23',{p_location:'equipment_pouch',p_holder:smith.character,p_index:idx,p_item_id:GEAR,p_instance_id:id,p_unit_price:gearGuide.minUnitPrice,p_request_key:m.key('gear')});
 await m.refused(listGear('locked-copy',1),/market_item_protected|market_equipment/);
 const piece=await listGear('dual-gear',0);
 const gearQ=await m.call(other.id,'market_quote_equipment_v27',{p_offer_id:piece.offerId});
 assert.equal(gearQ.buyerFeeGold,Math.ceil(gearQ.grossGold*0.05));
 const gArgs={p_offer_id:piece.offerId,p_quote_hash:gearQ.quoteHash,p_request_key:'gear27-0001'};
 bg=await m.goldOf(other.id);sg=await m.goldOf(smith.id);
 await m.refused(m.call(other.id,'market_buy_equipment_v23',{p_offer_id:piece.offerId,p_expected_unit_gold:gearQ.unitGold,p_request_key:'old-gear-try'}),'market_tax_upgrade_required');
 const gearRace=await Promise.all([m.call(other.id,'market_buy_equipment_v27',gArgs),m.call(other.id,'market_buy_equipment_v27',gArgs)]);
 const sold=gearRace[0];assert.equal(gearRace[1].deliveryId,sold.deliveryId);
 assert.equal(sold.goldSpent,gearQ.buyerTotalGold);assert.equal(await m.goldOf(other.id),bg-gearQ.buyerTotalGold);assert.equal(await m.goldOf(smith.id),sg+gearQ.sellerNetGold);
 assert.equal((await m.call(other.id,'market_buy_equipment_v27',gArgs)).replayed,true);
 assert.equal(await m.value('select count(*)::int from private.market_completed_sale_history_v13 where tax_version=27 and buyer_fee_gold=fee_gold'),2);
 assert.equal(await m.value('select count(*)::int from private.market_completed_sale_history_v13 where tax_version=22 and buyer_fee_gold=0'),1);
 // Partial quantities under the seller minimum lot use the original listing's
 // cumulative counter. Two 10-Gold legs cost 1 + 0, not 1 + 1.
 const partialSeller=await m.account({gold:1000,inventory:[{itemId:ORE,quantity:100}]});
 const partialBuyer=await m.account({gold:1000}),partialBuyer2=await m.account({gold:1000});
 await m.testers([partialSeller.id,partialBuyer.id,partialBuyer2.id]);
 const origin=await m.list(partialSeller,ORE,100,10);
 const part1=await quote(partialBuyer,1),stalePart2=await quote(partialBuyer2,1);
 assert.equal(part1.buyerFeeGold,1);
 await buy(partialBuyer,1,part1.quoteHash);
 await m.refused(buy(partialBuyer2,1,stalePart2.quoteHash),'market_fill_price_changed');
 const part2=await quote(partialBuyer2,1);assert.equal(part2.buyerFeeGold,0);
 await buy(partialBuyer2,1,part2.quoteHash);
 assert.equal(await m.goldOf(partialSeller.id),1019);
 assert.equal(await m.value('select tax_gross_settled::int from private.market_sale_offers_v3 where offer_id=$1',[origin.offerId]),20);
 const splitRows=await m.sql.unsafe('select g.tax_prior_gross::int as prior,g.buyer_fee_gold::int as fee from private.market_gold_intents_v2 g join private.market_sale_offers_v3 o on o.source_hold_id=g.source_hold_id where o.tax_root_offer_id=$1 order by g.tax_prior_gross',[origin.offerId]);
 assert.deepEqual(splitRows.map(x=>[x.prior,x.fee]),[[0,1],[10,0]]);
 const cancelGold=await m.goldOf(partialSeller.id);await m.cancel(partialSeller,origin.offerId);assert.equal(await m.goldOf(partialSeller.id),cancelGold);
 // A refundable beta sale funds both sides from the same existing test ledger.
 const rs=await m.account({gold:1000,inventory:[{itemId:ORE,quantity:100}]}),rb=await m.account({gold:100000});
 await m.gate({mode:'accounts',accounts:[rs.id,rb.id],testing:{unlimitedAttempts:true,refundable:true}});
 await m.list(rs,ORE,100,10);const rq=await quote(rb,100);await buy(rb,100,rq.quoteHash);
 await m.sql.unsafe("select * from private.live_mode_test_refund_v1('','','player_market')");
 assert.equal(await m.goldOf(rs.id),1000);assert.equal(await m.goldOf(rb.id),100000);assert.equal(await m.quantity(rs.id,ORE),100);
 console.log('PASS dual-sided V27 taxes, legacy receipts and escrow, partial/concurrent/stale/refund, protected equipment and allowlist');
} finally {await m.close();}
