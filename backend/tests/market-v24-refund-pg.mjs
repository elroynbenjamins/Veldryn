/** Refunds of a Player Market test: the account is as it would be without the test, and what was played meanwhile stays.
 * Also account deletion. Needs a real PostgreSQL, see market-v24-pg-harness.mjs. */
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {GEAR,LATER,copy,market,stackOf} from './market-v24-pg-harness.mjs';
const ORE='COPPER_ORE',HIDE='BOAR_HIDE',ok=text=>console.log('ok: '+text),TESTING={unlimitedAttempts:true,refundable:true};
const m=await market({db:'market_v24_refund',max:16});
const testers=accounts=>m.gate({mode:'accounts',accounts:accounts.map(x=>x.id??x),testing:TESTING});
const sweep=()=>m.sql.unsafe("select * from private.live_mode_test_refund_v1('','','player_market')");
const finish=()=>m.sql.unsafe("select * from private.live_mode_test_finish_v1('player_market')");
const done=rows=>assert.deepEqual(rows.filter(r=>r.what==='NOT DONE').map(r=>r.note),[]);
const quiet=rows=>assert.deepEqual(rows.filter(r=>Number(r.not_returned)>0).map(r=>r.item+' '+r.not_returned),[],'nothing was written off');
/** Everything somebody owns, whatever the order of the bags. */
const owned=async who=>{const {state}=await m.save(who.id);const out={gold:await m.goldOf(who.id)};
 for(const part of [state,...(state.otherCharacters??[])])for(const s of [...part.inventory.stacks,...(part.bank?.stacks??[]),...part.character.equipmentPouch.stacks,...(part.overflow?.stacks??[])]){const k=s.instanceId?'copy '+s.instanceId:s.itemId;out[k]=(out[k]??0)+s.quantity;}
 for(const r of state.account.craftedGearInstances??[])out['record '+r.id]=JSON.stringify(Object.entries(r).sort());return Object.fromEntries(Object.entries(out).sort());};
const emptyMarket=async()=>{for(const table of ['market_custody_assets_v1','market_custody_holds_v1','market_sale_offers_v3','market_purchase_deliveries_v3','market_return_deliveries_v2','market_equipment_escrows_v8',
 'market_equipment_purchase_deliveries_v9','market_equipment_return_deliveries_v8','market_completed_sale_history_v13','market_purchase_receipts_v3','market_action_receipts_v2','market_fill_receipts_v21','market_gold_intents_v2','market_expiry_problems_v24','market_buy_orders_v26','market_order_receipts_v26'])
 assert.equal(await m.value('select count(*)::int from private.'+table),0,table+' is empty after the refund');};
/** Ordinary play between two market actions: 3 Gold and one hide, through the same revision check as the game. */
const play=async who=>{for(;;){const {state,revision}=await m.save(who.id);state.character.gold+=3;state.bank.stacks=state.bank.stacks.slice();const own=state.bank.stacks.find(s=>s.itemId==='PLAYED');if(own)own.quantity++;else state.bank.stacks.push({itemId:'PLAYED',quantity:1});
 const won=await m.sql.begin(async tx=>{await tx.unsafe("select pg_advisory_xact_lock(hashtextextended('party-account:'||$1::text,0))",[who.id]);
  const r=await tx.unsafe('update public.online_game_states set state=$2::text::jsonb,revision=revision+1 where account_id=$1 and revision=$3 returning 1',[who.id,JSON.stringify(state),revision]);if(!r.length)return false;
  await tx.unsafe('update public.character_wallets set gold=$2 where character_id=$1',[who.character,state.character.gold]);await tx.unsafe('update public.characters set gold=$2 where id=$1',[who.character,state.character.gold]);return true;});
 if(won)return;}};
const played=(start,times)=>Object.fromEntries(Object.entries({...start,gold:start.gold+3*times,...(times?{PLAYED:times}:{})}).sort());
const listGear=async(who,id,location='equipment_pouch')=>{const {state}=await m.save(who.id);const stacks=location==='bank'?state.bank.stacks:location==='inventory'?state.inventory.stacks:state.character.equipmentPouch.stacks,index=stacks.findIndex(s=>s.instanceId===id);
 if(index<0)throw Error('market_source_moved');                                                    // the save moved on between two reads
 const guide=await m.call(who.id,'market_equipment_price_guide_v23',{p_item_id:GEAR,p_attributes:{exactReceipt:state.account.craftedGearInstances.find(r=>r.id===id)}});
 return {price:guide.minUnitPrice,...await m.call(who.id,'market_list_equipment_v23',{p_location:location,p_holder:location==='bank'?null:who.character,p_index:index,p_item_id:GEAR,p_instance_id:id,p_unit_price:guide.minUnitPrice,p_request_key:m.key('gear')})};};
const buyGear=(who,o)=>m.call(who.id,'market_buy_equipment_v23',{p_offer_id:o.offerId,p_expected_unit_gold:o.price,p_request_key:m.key('gearbuy')});
try{
 // ---- every kind of trade, with ordinary play in between
 {const ann=await m.account({gold:500000,inventory:[{itemId:ORE,quantity:5000},{itemId:HIDE,quantity:99999},{itemId:HIDE,quantity:40}],pouch:[stackOf('a-1'),stackOf('a-2')],gear:[copy('a-1'),copy('a-2')]}),bob=await m.account({gold:500000,bank:[{itemId:ORE,quantity:7}]});
 await testers([ann,bob]);const start=[await owned(ann),await owned(bob)];
 assert.equal((await m.call(ann.id,'market_status_v18')).test,true,'the screen can say that this is a test');
 const o=await m.list(ann,ORE,1000,10);await play(ann);
 const bought=await m.buy(bob,ORE,300,3000,{p_request_key:'refund-buy-1'});await play(bob);
 await m.buy(bob,ORE,300,3000,{p_request_key:'refund-buy-1'});                                   // a lost answer asked again
 await m.claim(bob,bought.deliveries[0].deliveryId,'bank');await m.claim(bob,bought.deliveries[0].deliveryId,'bank');
 await m.buy(bob,ORE,50,500);                                                                    // bought, never claimed
 await m.cancel(ann,o.offerId);const back=(await m.inbox(ann)).entries.find(e=>e.quantity===650);await m.claim(ann,back.deliveryId);
 await m.list(ann,ORE,200,10);                                                                   // still for sale
 const gone=await m.list(ann,HIDE,500,10,{p_index:(await m.save(ann.id)).state.inventory.stacks.findIndex(s=>s.itemId===HIDE)});await m.expireNow(gone.offerId);await m.worker(); // expired, never claimed
 const gear=await listGear(ann,'a-1');await buyGear(bob,gear);await m.claim(bob,(await m.inbox(bob)).entries.find(e=>e.assetKind==='equipment').deliveryId,'bank');
 await listGear(bob,'a-1','bank');                                                               // sold on, not yet bought
 await listGear(ann,'a-2');await play(ann);await play(bob);
 const lines=await m.sql.unsafe("select kind,direction from private.live_mode_test_ledger_v1 where mode='player_market' and settlement_id is null");
 assert.deepEqual([...new Set(lines.map(l=>l.kind+' '+l.direction))].sort(),['equipment gained','equipment spent','gold gained','gold spent','item gained','item spent']);
 const preview=await m.sql.unsafe("select * from private.live_mode_test_refund_preview_v1('','','player_market')");assert.ok(preview.length);assert.equal(await m.value("select count(*)::int from private.market_sale_offers_v3 where status='active'"),3,'a preview changes nothing');
 const refund=await sweep();done(refund);quiet(refund);
 assert.deepEqual([await owned(ann),await owned(bob)],[played(start[0],2),played(start[1],2)]);await emptyMarket();
 const again=await sweep();done(again);assert.deepEqual([await owned(ann),await owned(bob)],[played(start[0],2),played(start[1],2)],'a second refund does nothing');
 // The testers go on. A request from before the refund that comes in late is not carried out a second time.
 await m.refused(m.buy(bob,ORE,300,3000,{p_request_key:'refund-buy-1'}),'market_fill_not_available');await m.list(ann,ORE,1000,10);
 await m.refused(m.buy(bob,ORE,300,3000,{p_request_key:'refund-buy-1'}),'LIVE_MODE_TEST_RECEIPT_REUSED');await m.refused(m.claim(bob,bought.deliveries[0].deliveryId),'market_delivery_not_owned');
 done(await finish());assert.deepEqual([await owned(ann),await owned(bob)],[played(start[0],2),played(start[1],2)]);await emptyMarket();
 await m.refused(m.list(ann,ORE,10,10),'market_disabled');assert.equal((await m.worker()).accountsWithGoods,0);
 // Gold from an inbox gift or a Party reward stands in the wallet first. It blocks no trade and is no gain of the test.
 {const seller=await m.account({gold:1000,inventory:[{itemId:ORE,quantity:500}],pouch:[stackOf('w-1')],gear:[copy('w-1')]}),buyer=await m.account({gold:400000});
 await m.sql.unsafe("select private.live_mode_open_for_testers_v1('player_market')");await testers([seller,buyer]);await m.list(seller,ORE,100,10);const piece=await listGear(seller,'w-1');
 await m.sql.unsafe('update public.character_wallets set gold=gold+700 where character_id=any($1::uuid[])',[[seller.character,buyer.character]]);
 const deal=await m.buy(buyer,ORE,100,1000);await m.claim(buyer,deal.deliveries[0].deliveryId);await buyGear(buyer,piece);
 for(const who of [seller,buyer]){const r=(await m.sql.unsafe("select w.gold::int w,c.gold::int c,(g.state#>>'{character,gold}')::int s from public.online_game_states g join public.character_wallets w on w.character_id=g.character_id join public.characters c on c.id=g.character_id where g.account_id=$1",[who.id]))[0];
  assert.ok(r.w===r.c&&r.w===r.s,JSON.stringify(r));}
 assert.equal(await m.goldOf(buyer.id),400700-1000-piece.price);
 done(await finish());assert.equal(await m.goldOf(seller.id),1700);assert.equal(await m.goldOf(buyer.id),400700);await emptyMarket();}
 ok('sold, bought, claimed, cancelled, expired, resold and open trades of resources and gear are undone; play in between stays; twice is harmless');}

 // ---- buy orders
 {const ann=await m.account({gold:90000,inventory:[{itemId:ORE,quantity:900}]}),bob=await m.account({gold:90000});await m.sql.unsafe("select private.live_mode_open_for_testers_v1('player_market')");await testers([ann,bob]);const start=[await owned(ann),await owned(bob)];
 await m.order(bob,ORE,300,12);await m.sell(ann,ORE,100,11,1200);await m.claim(bob,(await m.inbox(bob)).entries[0].deliveryId,'bank');const o=await m.order(bob,ORE,40,11);await m.cancelOrder(bob,o.orderId);
 const late=await m.order(bob,ORE,40,10);await m.sql.unsafe("update private.market_buy_orders_v26 set expires_at=now()-interval '1 minute' where order_id=$1",[late.orderId]);await m.worker();await m.order(bob,ORE,60,10);await play(bob);
 const refund=await sweep();done(refund);quiet(refund);assert.deepEqual([await owned(ann),await owned(bob)],[start[0],played(start[1],1)]);await emptyMarket();done(await finish());
 // Gold set aside before the test: the refund waits for its owner, and a cancelled order is no gain of the test.
 await m.gate({mode:'accounts',accounts:[ann.id,bob.id]});const gold=await m.goldOf(bob.id),old=await m.order(bob,ORE,20,10);await testers([ann,bob]);
 assert.match((await sweep()).find(r=>r.what==='NOT DONE').note,/^MARKET_GOODS_FROM_BEFORE_THE_TEST: Gold in a buy order/);await m.cancelOrder(bob,old.orderId);done(await finish());assert.equal(await m.goldOf(bob.id),gold);await emptyMarket();
 ok('orders that waited, were partly served, cancelled or expired are undone, and the Gold in them comes back once');}

 // ---- one tester at a time, and bought goods that are already used
 {const seller=await m.account({inventory:[{itemId:ORE,quantity:500}]}),buyer=await m.account({gold:50000}),third=await m.account({gold:50000});await m.sql.unsafe("select private.live_mode_open_for_testers_v1('player_market')");await testers([seller,buyer,third]);
 const start=[await owned(seller),await owned(buyer)];await m.list(seller,ORE,500,10);
 const b=await m.buy(buyer,ORE,100,1000);await m.claim(buyer,b.deliveries[0].deliveryId,'bank');await m.buy(third,ORE,40,400);
 const {state}=await m.save(buyer.id);state.bank.stacks[0].quantity=30;await m.sql.unsafe('update public.online_game_states set state=$2::text::jsonb,revision=revision+1 where account_id=$1',[buyer.id,JSON.stringify(state)]);
 done(await m.sql.unsafe("select * from private.live_mode_test_refund_v1($1,'','player_market')",[seller.id]));assert.deepEqual(await owned(seller),start[0]);
 assert.equal((await m.inbox(third)).entries.length,0,'what the third had not claimed went with the seller');
 const rest=await sweep();done(rest);assert.equal(Number(rest.find(r=>r.account_id===buyer.id&&r.item===ORE).not_returned),70,'the used ore is written off');
 assert.deepEqual(await owned(buyer),start[1]);assert.equal(await m.goldOf(third.id),50000);await emptyMarket();done(await finish());
 ok('testers can be refunded one at a time, from either side of a trade; used goods are written off, nothing else is taken for them');}

 // ---- a copy that exists twice for a while, because only its seller was refunded
 {const seller=await m.account({pouch:[stackOf('twice')],gear:[copy('twice')],gold:200000}),buyer=await m.account({gold:200000});await m.sql.unsafe("select private.live_mode_open_for_testers_v1('player_market')");await testers([seller,buyer]);
 const start=[await owned(seller),await owned(buyer)];await buyGear(buyer,await listGear(seller,'twice'));await m.claim(buyer,(await m.inbox(buyer)).entries[0].deliveryId,'bank');
 done(await m.sql.unsafe("select * from private.live_mode_test_refund_v1($1,'','player_market')",[seller.id]));assert.deepEqual(await owned(seller),start[0]);
 const offer=await listGear(buyer,'twice','bank');await m.refused(listGear(seller,'twice','bank'),'market_equipment_reserved');await m.refused(buyGear(seller,offer),'market_equipment_buyer_identity_collision');
 const board=(await m.call(seller.id,'market_equipment_browse_v23',{p_item_ids:null,p_sort:'newest',p_limit:30,p_offset:0})).entries;assert.equal(board.length,1);
 assert.ok(!JSON.stringify(board).includes('twice'),'the ID of a copy holds the ID of the character that forged it, so a listing must not show it');
 done(await sweep());assert.deepEqual([await owned(seller),await owned(buyer)],start);await emptyMarket();done(await finish());
 ok('a copy whose seller alone was refunded is refused in words, never sold twice, and is one copy again after the full refund');}

 // ---- closed, taken off the list, and goods from before
 {const a=await m.account({inventory:[{itemId:ORE,quantity:500}]}),b=await m.account({gold:50000});await m.sql.unsafe("select private.live_mode_open_for_testers_v1('player_market')");await testers([a,b]);const start=await owned(a);
 const o=await m.list(a,ORE,100,10);await m.sql.unsafe("select private.live_mode_close_v1('player_market')");
 await m.cancel(a,o.offerId);await m.claim(a,(await m.inbox(a)).entries[0].deliveryId);assert.deepEqual(await owned(a),start,'a closed Market gives the goods back and writes it down');
 await testers([a,b]);const p=await m.list(a,ORE,100,10);await testers([b]);await m.cancel(a,p.offerId);
 await m.refused(m.claim(a,(await m.inbox(a)).entries[0].deliveryId),'market_test_ended');done(await sweep());assert.deepEqual(await owned(a),start,'taken off by hand: the refund brings the goods, and only once');await emptyMarket();
 await m.gate({mode:'accounts',accounts:[a.id,b.id]});const old=await m.list(a,ORE,100,10);await testers([a,b]);
 const blocked=(await sweep()).filter(r=>r.what==='NOT DONE');assert.equal(blocked.length,1);assert.match(blocked[0].note,/^MARKET_GOODS_FROM_BEFORE_THE_TEST: COPPER_ORE/);
 await m.cancel(a,old.offerId);await m.claim(a,(await m.inbox(a)).entries[0].deliveryId);
 const last=await finish();done(last);assert.deepEqual(await owned(a),start,'goods from before the test are not taken as a gain of it');await emptyMarket();
 ok('closing, taking somebody off by hand and goods from before the test never pay twice and never lose goods silently');}

 // ---- the real release: nothing is written down any more, and it needs a finished test
 {const a=await m.account({inventory:[{itemId:ORE,quantity:500}]}),b=await m.account({gold:50000});await m.sql.unsafe("select private.live_mode_open_for_testers_v1('player_market')");await testers([a,b]);await m.list(a,ORE,100,10);
 await m.refused(m.sql.unsafe("select private.live_mode_open_for_everyone_v1('player_market')"),/TEST_NOT_REFUNDED/);done(await finish());
 await m.sql.unsafe("update private.live_mode_testers_v1 set settled_at=now()-interval '2 minutes' where mode='player_market'");await m.sql.unsafe("select private.live_mode_open_for_everyone_v1('player_market')");
 const lines=await m.value('select count(*)::int from private.live_mode_test_ledger_v1');await m.list(a,ORE,100,10);await m.buy(b,ORE,40,400);
 assert.equal((await m.call(a.id,'market_status_v18')).test,false);assert.equal(await m.value('select count(*)::int from private.live_mode_test_ledger_v1'),lines);
 ok('open for everyone only after the refund; then nothing is written down');

 // ---- deleting an account: the buyer gets what he paid for, and no record of the account stays
 const gone=await m.account({gold:9000,inventory:[{itemId:ORE,quantity:500}],pouch:[stackOf('g-1')],gear:[copy('g-1')]}),keep=await m.account({gold:1e6,inventory:[{itemId:HIDE,quantity:500}]});
 await m.list(gone,ORE,300,6);await m.buy(keep,ORE,120,720);await buyGear(keep,await listGear(gone,'g-1'));await m.list(keep,HIDE,100,10);await m.buy(gone,HIDE,20,200);
 await m.sql.unsafe(`update public.online_game_states set state=jsonb_set(state,'{bank}','{"capacity":1,"stacks":[{"itemId":"FULL","quantity":1}]}') where account_id=$1`,[keep.id]);
 const paid=await m.goldOf(keep.id),script=readFileSync(new URL('../../docs/operations/account-deletion-manual-procedure.sql',import.meta.url),'utf8'),part=script.match(/-- player-market:begin\n([\s\S]*?)-- player-market:end/)[1];
 await m.refused(m.sql.unsafe('delete from public.online_game_states where account_id=$1',[gone.id]),/violates foreign key/);
 await m.sql.begin(async tx=>{await tx.unsafe('create temporary table deletion_target on commit drop as select $$'+gone.id+'$$::uuid as id');await tx.unsafe(part);
  await tx.unsafe('delete from public.character_wallets where character_id=$1',[gone.character]);await tx.unsafe('delete from public.online_game_states where account_id=$1',[gone.id]);await tx.unsafe('delete from public.characters where id=$1',[gone.character]);await tx.unsafe('delete from auth.users where id=$1',[gone.id]);});
 const kept=await owned(keep);assert.equal(kept[ORE],120);assert.equal(kept['copy g-1'],1);assert.equal(kept.gold,paid);
 const mine=(await m.call(keep.id,'market_my_offers_v18',{p_history:false,p_offset:0})).entries;assert.deepEqual(mine.filter(x=>x.status==='active').map(x=>x.quantity),[80],'the listing of the other player goes on');
 for(const {t,c} of await m.sql.unsafe("select c.relname t,a.attname c from pg_class c join pg_attribute a on a.attrelid=c.oid where c.relnamespace='private'::regnamespace and c.relname like 'market%' and c.relkind='r' and a.atttypid='uuid'::regtype and a.attname like '%account_id'"))
  assert.equal(await m.value(`select count(*)::int from private.${t} where ${c}=$1`,[gone.id]),0,t+' still names the deleted account');
 await m.refused(m.sql.unsafe('delete from private.market_completed_sale_history_v13'),'market_sale_history_immutable');
 ok('an account can be deleted: buyers receive what they paid for, their own listings go on, and nothing names the account');}

 // ---- everything at once: trades, play and refunds on simultaneous connections
 {await m.gate({mode:'accounts',accounts:[]},false);
 for(const id of (await m.sql.unsafe('select id from auth.users')).map(r=>r.id))await m.sql.unsafe('select private.market_erase_records_v24($1)',[id]);
 let seed=Number(process.env.MARKET_SEED??7)>>>0;const rnd=()=>{seed=(seed*1664525+1013904223)>>>0;return seed/4294967296;},pick=x=>x[Math.floor(rnd()*x.length)];
 const who=[];for(let i=0;i<8;i++)who.push(await m.account({gold:300000,inventory:[{itemId:ORE,quantity:3000}],bank:[{itemId:HIDE,quantity:3000}],pouch:[stackOf(`r-${i}`)],gear:[copy(`r-${i}`)]}));
 await m.sql.unsafe("select private.live_mode_open_for_testers_v1('player_market')");await testers(who);const start=await Promise.all(who.map(owned)),plays=who.map(()=>0),tally={};let refunds=0;
 const step=async()=>{const i=Math.floor(rnd()*who.length),w=who[i],d=rnd(),item=pick([ORE,HIDE]);
  if(d<.3){const {state}=await m.save(w.id);const spots=[...state.inventory.stacks.map((s,n)=>({s,n,l:'inventory'})),...state.bank.stacks.map((s,n)=>({s,n,l:'bank'}))].filter(x=>x.s.itemId===item&&x.s.quantity>=10);if(!spots.length)return;const x=pick(spots);
   return m.list(w,item,Math.min(200,x.s.quantity-x.s.quantity%10),10,{p_location:x.l,p_holder:x.l==='bank'?null:w.character,p_index:x.n});}
  if(d<.36){const {state}=await m.save(w.id);const copyId=pick(state.account.craftedGearInstances??[])?.id,place=copyId&&['bank','inventory','equipment_pouch'].find(l=>(l==='equipment_pouch'?state.character.equipmentPouch:state[l]).stacks.some(s=>s.instanceId===copyId));return place?listGear(w,copyId,place):undefined;}
  if(d<.6){const q=await m.call(w.id,'market_quote_units_v21',{p_item_id:item,p_quantity:1+Math.floor(rnd()*150),p_max_unit_price:null});return q.units?m.buy(w,item,q.units,q.totalGold):undefined;}
  if(d<.64){const o=(await m.call(w.id,'market_equipment_browse_v23',{p_item_ids:null,p_sort:'newest',p_limit:30,p_offset:0})).entries.find(x=>!x.mine);return o?buyGear(w,{offerId:o.offerId,price:o.unitGold}):undefined;}
  if(d<.72){const o=(await m.call(w.id,'market_my_offers_v18',{p_history:false,p_offset:0})).entries.filter(x=>x.status==='active');if(!o.length)return;const x=pick(o);if(rnd()<.4){await m.expireNow(x.id);return m.worker();}return m.cancel(w,x.id);}
  if(d<.86){const e=(await m.inbox(w)).entries.filter(x=>x.status==='ready');return e.length?m.claim(w,pick(e).deliveryId,pick(['inventory','bank'])):undefined;}
  if(d<.97){await play(w);plays[i]++;return;}
  refunds++;return rnd()<.5?sweep():m.sql.unsafe("select * from private.live_mode_test_refund_v1($1,'','player_market')",[w.id]);};
 const fine=/^(market_(fill_not_available|fill_price_changed|busy|offer_not_found|offer_not_available|offer_not_cancelable|offer_not_owned|offer_changed|insufficient_gold|source_\w+|seller_listing_cap|\w*delivery_not_owned|\w*delivery_already_claimed|hold_\w+|insufficient_quantity|equipment_source_unverified|destination_full|state_missing|price_out_of_range)|canceling statement due to lock timeout)$/;
 for(let n=0;n<Number(process.env.MARKET_STEPS??840);n+=12)for(const r of await Promise.allSettled([...Array(12)].map(step)))if(r.status==='rejected'){const text=r.reason.message;tally[text]=(tally[text]??0)+1;assert.match(text,fine);}
 let last=await finish();for(let n=0;n<5&&last.some(r=>r.what==='NOT DONE');n++)last=await finish();done(last);await emptyMarket();
 for(let i=0;i<who.length;i++)assert.deepEqual(await owned(who[i]),played(start[i],plays[i]),'tester '+i);
 assert.ok(refunds>5);console.log('    refused: '+JSON.stringify(tally));
 ok(`trades of 8 testers raced against ${refunds} refunds and ${plays.reduce((a,b)=>a+b)} ordinary saves: everybody has exactly what ordinary play gave`);}

 // ---- the undo of the tester list would take the Market's views and every way out of it along
 {await m.refused(m.sql.begin(tx=>tx.unsafe(m.read('release-candidates/live_mode_testers_v1.rollback.sql').replace(/^(begin|commit);$/gm,''))),/^PLAYER_MARKET_NEEDS_THE_TESTER_LIST/);
 assert.equal(await m.value("select to_regclass('private.market_eligible_resource_offers_v19') is not null"),true);
 for(const name of LATER)assert.match(m.read('migrations/'+name),/^begin;\nset local lock_timeout='\ds';$/m,name+' waits for a lock on a live table without a limit');
 ok('the tester list cannot be removed under an installed Market, and no Market migration can hold up sign-ins');}
}finally{await m.close();}
console.log('PASS: Player Market refunds and account deletion on a real PostgreSQL');
