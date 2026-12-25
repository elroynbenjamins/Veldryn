/**
 * The final Market functions under real simultaneous sessions, and a long random run that checks after every phase that
 * no Gold and no item was made or lost. See market-v24-pg-harness.mjs. MARKET_SEED and MARKET_STEPS change the run.
 */
import assert from 'node:assert/strict';
import {copy,GEAR,market,stackOf,marketBook} from './market-v24-pg-harness.mjs';
const ORE='COPPER_ORE',INGOT='COPPER_INGOT',HIDE='BOAR_HIDE',ok=text=>console.log('ok: '+text);
const m=await market({db:'market_v24_race',live:true,max:24});
const all=async work=>Promise.all(work.map(p=>p.then(value=>({value}),e=>({error:e.message}))));
const wins=results=>results.filter(r=>!r.error).length;
/** Refusals a player can meet; anything else, above all a deadlock, is a defect. */
const EXPECTED=new Set(['market_fill_not_available','market_fill_price_changed','market_busy','market_offer_not_found','market_offer_not_available','market_offer_not_cancelable','market_insufficient_gold',
 'market_insufficient_quantity','market_source_missing','market_source_identity_changed','market_seller_listing_cap','market_limit_reached','market_destination_full','market_equipment_destination_full','market_self_trade_denied','market_equipment_source_unverified','market_equipment_receipt_unverified','market_equipment_source_missing','market_hold_not_available','market_order_cap','market_order_filled']);
const clean=(results,label)=>{for(const r of results)if(r.error)assert.ok(EXPECTED.has(r.error),label+': '+r.error);return results;};

/** Everything of value, counted in every place it can be. */
const books=async()=>{
 const gold=Number(await m.value("select sum((state#>>'{character,gold}')::numeric)::text from public.online_game_states"));
 const wallets=Number(await m.value('select sum(gold)::text from public.character_wallets')),heroes=Number(await m.value('select sum(gold)::text from public.characters'));
 assert.equal(wallets,gold,'wallets match the saves');assert.equal(heroes,gold,'character rows match the saves');
 const fees=Number(await m.value("select coalesce(sum(fee_gold),0)::text from private.market_gold_intents_v2 where status='settled'"));
 const held=Number(await m.value("select coalesce(sum(unit_price*remaining),0)::text from private.market_buy_orders_v26 where status='open'"));
 const items={},add=(id,q)=>{items[id]=(items[id]??0)+Number(q);};
 const copies=[];
 for(const {state} of await m.sql.unsafe('select state from public.online_game_states'))for(const s of [...state.inventory.stacks,...state.bank.stacks,...state.character.equipmentPouch.stacks])
  {add(s.itemId,s.quantity);if(s.instanceId){copies.push(s.instanceId);assert.equal(state.account.craftedGearInstances.filter(x=>x.id===s.instanceId).length,1,'every copy has exactly one record');}assert.ok(s.quantity>=1&&s.quantity<=99999,'stack size');}
 for(const r of await m.sql.unsafe("select a.item_id,h.held_quantity as q,a.exact_instance_id as copy from private.market_custody_holds_v1 h join private.market_custody_assets_v1 a on a.asset_id=h.asset_id where h.status='held'")){add(r.item_id,r.q);if(r.copy)copies.push(r.copy);}
 for(const t of ['market_return_deliveries_v2','market_purchase_deliveries_v3'])for(const r of await m.sql.unsafe(`select item_id,sum(quantity)::text as q from private.${t} where status='pending' group by 1`))add(r.item_id,r.q);
 for(const t of ['market_equipment_return_deliveries_v8','market_equipment_purchase_deliveries_v9'])for(const r of await m.sql.unsafe(`select item_id,exact_instance_id as copy from private.${t} where status='pending'`)){add(r.item_id,1);copies.push(r.copy);}
 assert.equal(new Set(copies).size,copies.length,'no gear copy exists twice');
 return {gold:gold+fees+held,items:Object.fromEntries(Object.entries(items).sort()),copies:copies.sort(),fees};
};
const same=async(before,label)=>{const now=await books();assert.equal(now.gold,before.gold,label+': Gold plus fees');assert.deepEqual(now.items,before.items,label+': items');assert.deepEqual(now.copies,before.copies,label+': gear copies');return now;};
/** A gameplay save as the game server writes it: computed from the save it read, refused when the save moved on, and then
 *  computed again from the new save. Returns how often it had to start over. */
const play=async who=>{for(let again=0;again<60;again++)if(await playOnce(who))return again;throw Error('a gameplay save never got through');};
const playOnce=who=>m.sql.begin(async tx=>{
 const row=(await tx.unsafe('select state,revision from public.online_game_states where account_id=$1',[who.id]))[0];
 await tx.unsafe('select pg_sleep(random()*0.004)');
 const next=row.state;next.character.xp+=5;
 await tx.unsafe("select pg_advisory_xact_lock(hashtextextended('party-account:'||$1,0))",[who.id]);
 const saved=await tx.unsafe('update public.online_game_states set state=$1::text::jsonb,revision=revision+1 where account_id=$2 and revision=$3 returning revision',[JSON.stringify(next),who.id,row.revision]);
 return saved.length===1;
});

try{
 await m.sql.unsafe("update private.market_abuse_limit_policy_v17 set max_value=1000000000 where owner_approved");
 const rich=()=>m.account({gold:5e6}),stocked=(q=50000)=>m.account({gold:5e6,inventory:[{itemId:ORE,quantity:q},{itemId:INGOT,quantity:q},{itemId:HIDE,quantity:q}]});
 const s1=await stocked(),s2=await stocked(),b=[];for(let i=0;i<8;i++)b.push(await rich());
 const everyone=[s1,s2,...b];await m.testers(everyone.map(x=>x.id));let before=await books();

 // Two buyers, one listing.
 for(let i=0;i<10;i++){
  await m.list(s1,ORE,100,10);const r=clean(await all([m.buy(b[0],ORE,100,1000),m.buy(b[1],ORE,100,1000)]),'two buyers');
  assert.equal(wins(r),1,'exactly one buyer');
 }
 await same(before,'two buyers');ok('two buyers for the last listing: one gets it, the other is told, ten times');

 // Partial fills: eight buyers of 30 from 100 units.
 {await m.list(s1,ORE,100,10);const r=clean(await all(b.map(x=>m.buy(x,ORE,30,300))),'partial fills');assert.equal(wins(r),3);
  assert.equal((await m.call(b[0].id,'market_material_v19',{p_item_id:ORE})).units,10);assert.equal(wins(await all([m.buy(b[0],ORE,10,100)])),1);
  await same(before,'partial fills');ok('eight buyers of 30 from 100 units: three are served and the last 10 stay for sale');}

 // Buy against cancel against expiry.
 const outcome={bought:0,back:0};
 for(let i=0;i<16;i++){
  const {offerId}=await m.list(s1,ORE,50,10);
  if(i%2)await m.expireNow(offerId);
  const [buy,cancel]=clean(await all([m.buy(b[i%8],ORE,50,500),m.cancel(s1,offerId),m.sql.unsafe('select private.market_expire_due_v24(50)'),m.sql.unsafe('select private.market_expire_due_v24(50)')]),'buy, cancel, expiry');
  const hold=await m.one('select h.status from private.market_custody_holds_v1 h join private.market_sale_offers_v3 o on o.source_hold_id=h.hold_id where o.offer_id=$1',[offerId]);
  if(!buy.error)outcome.bought++;else outcome.back++;
  assert.ok(!(!buy.error&&!cancel.error&&cancel.value?.cancelled&&!cancel.value?.replayed),'never both sold and cancelled');assert.notEqual(hold.status,'held');
 }
 await same(before,'buy, cancel, expiry');ok(`buy, cancel and expiry at the same moment: ${outcome.bought} sold, ${outcome.back} returned, never both`);

 // The same request sent three times at once and once more later: one purchase.
 {await m.list(s1,ORE,500,10);const gold=await m.goldOf(b[2].id),key='same-request-0001';
  const r=await all([1,2,3].map(()=>m.buy(b[2],ORE,40,400,{p_request_key:key})));assert.equal(wins(r),3);for(const x of r)assert.deepEqual(x.value,r[0].value);
  assert.deepEqual(await m.buy(b[2],ORE,40,400,{p_request_key:key}),r[0].value);assert.equal(await m.goldOf(b[2].id),gold-400);
  const id=r[0].value.deliveries[0].deliveryId,claims=await all([m.claim(b[2],id),m.claim(b[2],id,'bank'),m.claim(b[2],id)]);
  assert.equal(wins(claims),3);assert.equal(claims.filter(x=>!x.value.replayed).length,1,'one claim moves the goods');assert.equal(await m.quantity(b[2].id,ORE),40);
  await same(before,'repeats');ok('the same purchase and the same claim sent several times at once count once');}

 // Playing while selling and buying.
 {await m.list(s1,INGOT,900,31,{p_index:1});const xp=async x=>(await m.save(x.id)).state.character.xp,was=[await xp(s1),await xp(b[3])];
  const results=await Promise.all([...Array(30)].map((_,i)=>i%2?play(i%4===1?s1:b[3]):all([m.buy(b[3],INGOT,10,310)]).then(r=>{clean(r,'play and buy');return null;})));
  assert.deepEqual([await xp(s1)-was[0],await xp(b[3])-was[1]],[40,35],'no gameplay save was overwritten by a sale');await same(before,'gameplay');
  ok(`fifteen gameplay saves during fifteen sales all count, after ${results.reduce((n,x)=>n+(x??0),0)} fresh starts`);}

 // Trades in both directions and purchases across two sellers in opposite price order.
 {for(let i=0;i<6;i++){await m.list(s1,HIDE,20,9+i,{p_index:2});await m.list(s2,HIDE,20,14-i,{p_index:2});await m.list(s1,INGOT,20,31+i,{p_index:1});await m.list(s2,INGOT,20,36-i,{p_index:1});}
  const r=clean(await all([...Array(40)].map((_,i)=>i%4===0?m.buy(s1,HIDE,15,15*20):i%4===1?m.buy(s2,HIDE,15,15*20):m.buy(b[i%8],i%2?HIDE:INGOT,33,33*(i%2?20:40)))),'crossing trades');
  assert.ok(wins(r)>3);await same(before,'crossing');ok(`forty crossing purchases over several sellers: ${wins(r)} settled, no deadlock`);}

 // Limits hold when everything comes at once.
 {const seller=await stocked(),buyer=await rich();await m.testers([...everyone,seller,buyer].map(x=>x.id));before=await books();
  await m.sql.unsafe("update private.market_abuse_limit_policy_v17 set max_value=6 where limit_id='counterparty_pair_trades'");
  // Only this pair trades here, so everybody else's listings come down first.
  for(const s of [s1,s2])for(const o of (await m.call(s.id,'market_my_offers_v18',{p_history:false,p_offset:0})).entries)await m.cancel(s,o.id);
  before=await books();
  await m.list(seller,HIDE,1000,10,{p_index:2});const r=clean(await all([...Array(14)].map(()=>m.buy(buyer,HIDE,10,100))),'pair limit');
  assert.equal(wins(r),6,'the limit of six between two accounts is exact');
  await m.sql.unsafe("update private.market_abuse_limit_policy_v17 set max_value=1000000000 where limit_id='counterparty_pair_trades'");
  const lists=clean(await all([...Array(26)].map(()=>m.list(seller,HIDE,10,10,{p_index:2}))),'listing cap');assert.equal(wins(lists),19,'twenty open listings, one was there already');
  await same(before,'limits');ok('six trades between two accounts and twenty listings hold against simultaneous requests');everyone.push(seller,buyer);}

 // ---- buy orders
 {const [w1,w2,w3]=[await rich(),await rich(),await rich()];const sellers=[];for(let i=0;i<6;i++)sellers.push(await stocked());everyone.push(w1,w2,w3,...sellers);await m.testers(everyone.map(x=>x.id));before=await books();
  const clear=async()=>{for(const x of everyone)for(const o of (await m.call(x.id,'market_my_offers_v18',{p_history:false,p_offset:0})).entries)await m.cancel(x,o.id);};
  await clear();await m.order(w1,ORE,100,12);
  const r=clean(await all(sellers.map(x=>m.sell(x,ORE,30,12,360))),'six sellers, one order');assert.equal(wins(r),3,'three times 30 fit into 100, and nobody is told a price they do not get');
  assert.equal((await m.sell(sellers[0],ORE,30,12,0)).sold,10);await same(before,'one order');await clear();
  const later=(ms,run)=>new Promise(go=>setTimeout(go,ms)).then(run);let filled=0,back=0;for(let i=0;i<16;i++){const o=await m.order(w2,ORE,20,12);if(i%2)await m.sql.unsafe("update private.market_buy_orders_v26 set expires_at=now()-interval '1 minute' where order_id=$1",[o.orderId]);
   clean(await all([m.sell(sellers[i%6],ORE,20,12,240),later(i%8*4,()=>m.cancelOrder(w2,o.orderId)),later(i%8*4,()=>m.sql.unsafe('select private.market_expire_orders_v26(50)')),play(w2)]),'sell, cancel, expiry');
   const st=await m.value('select status from private.market_buy_orders_v26 where order_id=$1',[o.orderId]);assert.notEqual(st,'open');if(st==='filled')filled++;else back++;}
  assert.ok(filled&&back,'both ends of the race happened: '+filled+' and '+back);await same(before,'sell, cancel, expiry');
  const key='same-order-0001',gold=await m.goldOf(w3.id),same3=await all([1,2,3].map(()=>m.order(w3,ORE,50,11,{p_request_key:key})));assert.equal(wins(same3),3);assert.equal(await m.goldOf(w3.id),gold-550);
  const cross=clean(await all([...Array(36)].map((_,i)=>i%3===0?m.order(sellers[i%6],ORE,40,10+i%4):i%3===1?m.sell(sellers[(i+2)%6],ORE,35,10+i%4):m.sell([s1,s2][i%2],ORE,25,10+i%3))),'crossing orders');
  assert.ok(wins(cross)>10);await same(before,'crossing orders');
  ok(`orders under simultaneous sales: one order serves three of six sellers, ${filled} filled and ${back} returned but never both, ${wins(cross)} of 36 crossing orders and sales settled, no deadlock`);}

 // ---- the random run
 let seed=Number(process.env.MARKET_SEED??20261224)>>>0;const rnd=()=>{seed=(seed*1664525+1013904223)>>>0;return seed/4294967296;},pick=x=>x[Math.floor(rnd()*x.length)];
 const traders=[];for(let i=0;i<10;i++)traders.push(await m.account({gold:200000,inventory:[{itemId:ORE,quantity:3000},{itemId:HIDE,quantity:99990},{itemId:HIDE,quantity:500}],bank:[{itemId:INGOT,quantity:4000}],
  pouch:[0,1,2].map(j=>stackOf(`run-${i}-${j}`)),gear:[0,1,2].map(j=>copy(`run-${i}-${j}`,{quality:20+i*7,rarity:pick(['common','uncommon','rare'])})),inventoryExtra:{capacity:pick([6,12,30])}}));
 const listed=[...everyone,...traders].map(x=>x.id);await m.testers(listed);before=await books();
 const steps=Number(process.env.MARKET_STEPS??900),tally={},count=(what,r)=>{const k=what+(r.error?': '+r.error:'');tally[k]=(tally[k]??0)+1;};
 const step=async()=>{
  const who=pick(traders),dice=rnd(),item=pick([ORE,INGOT,HIDE]);
  if(dice<.05){const o=(await m.call(who.id,'market_my_offers_v18',{p_history:false,p_offset:0})).orders.filter(x=>x.status==='open');if(o.length>4){const x=pick(o);if(rnd()<.5){await m.sql.unsafe("update private.market_buy_orders_v26 set expires_at=now()-interval '1 minute' where order_id=$1 and status='open'",[x.id]);return ['expire order',m.sql.unsafe('select private.market_expire_orders_v26(50)')];}return ['cancel order',m.cancelOrder(who,x.id)];}
   const q=10+Math.floor(rnd()*300),unit={[ORE]:6,[INGOT]:31,[HIDE]:9}[item]+Math.floor(rnd()*6),args={p_request_key:m.key('order')},run=()=>m.order(who,item,q,unit,args);return ['order',rnd()<.25?Promise.allSettled([run(),run()]).then(async()=>run()):run()];}
  if(dice<.24){const {state}=await m.save(who.id);const spots=[...state.inventory.stacks.map((s,i)=>({s,i,l:'inventory'})),...state.bank.stacks.map((s,i)=>({s,i,l:'bank'}))].filter(x=>x.s.itemId===item);if(!spots.length)return;
   const spot=pick(spots),floor={[ORE]:6,[INGOT]:31,[HIDE]:9}[item],q=Math.min(spot.s.quantity,10+Math.floor(rnd()*300));if(q<10)return;
   if(rnd()<.6)return ['sell',m.sell(who,item,q,floor+Math.floor(rnd()*6),0,{p_location:spot.l,p_holder:spot.l==='bank'?null:who.character,p_index:spot.i})];
   return ['list',m.list(who,item,q-q%10||10,floor+Math.floor(rnd()*6),{p_location:spot.l,p_holder:spot.l==='bank'?null:who.character,p_index:spot.i})];}
  if(dice<.30){const {state}=await m.save(who.id);const spots=[['equipment_pouch',state.character.equipmentPouch.stacks],['inventory',state.inventory.stacks],['bank',state.bank.stacks]].flatMap(([l,x])=>x.map((s,i)=>({s,i,l}))).filter(x=>x.s.instanceId);if(!spots.length)return;
   const spot=pick(spots),receipt=state.account.craftedGearInstances.find(x=>x.id===spot.s.instanceId);const guide=await m.call(who.id,'market_equipment_price_guide_v23',{p_item_id:GEAR,p_attributes:{exactReceipt:receipt}});
   return ['list gear',m.call(who.id,'market_list_equipment_v23',{p_location:spot.l,p_holder:spot.l==='bank'?null:who.character,p_index:spot.i,p_item_id:GEAR,p_instance_id:spot.s.instanceId,p_unit_price:guide.minUnitPrice+guide.tick*Math.floor(rnd()*4),p_request_key:m.key('gear')})];}
  if(dice<.54){const q=1+Math.floor(rnd()*200),seen=await m.call(who.id,'market_material_v19',{p_item_id:item}),quote=marketBook.planMarketPurchase(seen.offers??[],q);if(!quote.units)return;
   const args={p_request_key:m.key('buy')},run=()=>m.buy(who,item,quote.units,quote.totalGold,args);
   // Every fourth answer gets lost and the app sends the same request again.
   return ['buy',rnd()<.25?Promise.allSettled([run(),run()]).then(async()=>run()):run()];}
  if(dice<.62){const board=await m.call(who.id,'market_equipment_browse_v23',{p_item_ids:null,p_sort:'newest',p_limit:30,p_offset:0});const o=board.entries.filter(x=>!x.mine);if(!o.length)return;const x=pick(o);
   return ['buy gear',m.call(who.id,'market_buy_equipment_v23',{p_offer_id:x.offerId,p_expected_unit_gold:x.unitGold,p_request_key:m.key('gearbuy')})];}
  if(dice<.70){const o=(await m.call(who.id,'market_my_offers_v18',{p_history:false,p_offset:0})).entries;if(!o.length)return;const x=pick(o);if(rnd()<.4){await m.expireNow(x.id);return ['expire',m.sql.unsafe('select private.market_expire_due_v24(50)')];}return ['cancel',m.cancel(who,x.id)];}
  if(dice<.88){const d=(await m.inbox(who)).entries.filter(x=>x.deliveryId&&x.status==='ready');if(!d.length)return;const x=pick(d);return ['claim',m.claim(who,x.deliveryId,pick(x.assetKind==='equipment'?['inventory','bank','equipment_pouch']:['inventory','bank']))];}
  if(dice<.96)return ['play',play(who)];
  // The tester list changes in the middle of everything.
  return ['list of testers',m.testers(rnd()<.5?listed:listed.filter(()=>rnd()<.8))];
 };
 // Refusals an account outside the list meets are fine here, because the list moves; so is
 // a listing that expireNow() above sets to expired between the plan and the settlement of a purchase.
 for(const code of ['market_disabled','market_equipment_disabled','market_hold_expired'])EXPECTED.add(code);
 for(let done=0;done<steps;){
  const lanes=await all([...Array(12)].map(async()=>{const next=await step();if(!next)return;const r=(await all([next[1]]))[0];count(next[0],r);if(r.error)assert.ok(EXPECTED.has(r.error),next[0]+': '+r.error);}));
  for(const lane of lanes)if(lane.error)assert.ok(EXPECTED.has(lane.error),lane.error);
  done+=12;if(done%180===0)await same(before,'random run after '+done);
 }
 await m.testers(listed);const after=await same(before,'random run');
 console.log(Object.entries(tally).sort().map(([k,v])=>'    '+v+' '+k).join('\n'));ok(`${steps} random steps on 12 lanes: Gold plus ${after.fees} in fees and every item add up`);

 // Close it for good: everybody gets everything out, and nothing is left inside.
 await m.gate({mode:'all'},false);
 for(const who of [...everyone,...traders]){
  await m.sql.unsafe("update public.online_game_states set state=jsonb_set(jsonb_set(state,'{inventory,capacity}','400'),'{bank,capacity}','400') where account_id=$1",[who.id]);
  for(;;){const offers=await m.call(who.id,'market_my_offers_v18',{p_history:false,p_offset:0}).catch(e=>{assert.equal(e.message,'market_disabled');return {entries:[]};});if(!offers.entries.filter(x=>x.status==='active').length)break;for(const o of offers.entries.filter(x=>x.status==='active'))await m.cancel(who,o.id);}
  for(const o of (await m.call(who.id,'market_my_offers_v18',{p_history:false,p_offset:0}).catch(()=>({orders:[]}))).orders)if(o.status!=='filled')await m.cancelOrder(who,o.id).catch(e=>assert.equal(e.message,'market_order_not_found'));
  for(;;){const box=await m.inbox(who).catch(e=>{assert.equal(e.message,'market_disabled');return {entries:[]};});const d=box.entries.filter(x=>x.status==='ready'&&x.deliveryId);if(!d.length)break;for(const x of d)await m.claim(who,x.deliveryId,'bank');}
 }
 await same(before,'after closing');
 assert.equal(await m.value("select (select count(*) from private.market_buy_orders_v26 where status='open')+(select count(*) from private.market_custody_holds_v1 where status='held')+(select count(*) from private.market_purchase_deliveries_v3 where status='pending')+(select count(*) from private.market_return_deliveries_v2 where status='pending')+(select count(*) from private.market_equipment_purchase_deliveries_v9 where status='pending')+(select count(*) from private.market_equipment_return_deliveries_v8 where status='pending')").then(Number),0);
 assert.equal((await m.worker()).accountsWithGoods,0);
 ok('after closing the Market every account took its goods out and nothing was left inside');
}finally{await m.close();}
console.log('PASS: Player Market V24 under simultaneous sessions');
