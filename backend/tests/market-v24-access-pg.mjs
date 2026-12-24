/** Who the Market answers, how goods get out again, and the traps of the first version. See market-v24-pg-harness.mjs. */
import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
import {copy,GATE,GEAR,market,stackOf,marketBook} from './market-v24-pg-harness.mjs';
const require=createRequire(import.meta.url);
const {parseTesterGateV1,testerGateAllowsV1}=require('../dist/online/backend/online/tester-gate-v1.js');
const ORE='COPPER_ORE',ok=text=>console.log('ok: '+text);
const surface=who=>[
 ['market_status_v18',{}],['market_price_guide_v18',{p_item_id:ORE}],['market_depth_v19',{p_search:null,p_limit:30,p_offset:0}],['market_material_v19',{p_item_id:ORE}],
 ['market_quote_units_v21',{p_item_id:ORE,p_quantity:5,p_max_unit_price:null}],['market_my_offers_v18',{p_history:false,p_offset:0}],['market_inbox_state_v4',{p_history:false,p_offset:0}],
 ['market_list_resource_v18',{p_location:'inventory',p_holder:who.character,p_index:0,p_item_id:ORE,p_quantity:10,p_unit_price:6,p_request_key:'surface-list-1'}],
 ['market_buy_units_v21',{p_item_id:ORE,p_quantity:5,p_total_gold:100,p_max_unit_price:null,p_request_key:'surface-buy-01'}],
 ['market_cancel_offer_v18',{p_offer_id:'99999999-9999-4999-8999-999999999999',p_request_key:'surface-cancel'}],
 ['market_claim_v24',{p_delivery_id:'99999999-9999-4999-8999-999999999999',p_destination:'bank',p_character_id:null}],
 ['market_equipment_browse_v23',{p_item_ids:null,p_sort:'price_asc',p_limit:30,p_offset:0}],['market_equipment_price_guide_v23',{p_item_id:GEAR,p_attributes:{}}],
 ['market_list_equipment_v23',{p_location:'equipment_pouch',p_holder:who.character,p_index:0,p_item_id:GEAR,p_instance_id:'none',p_unit_price:9999,p_request_key:'surface-gear-1'}],
 ['market_buy_equipment_v23',{p_offer_id:'99999999-9999-4999-8999-999999999999',p_expected_unit_gold:9999,p_request_key:'surface-gearbuy'}]];
const answers=async(m,who)=>{const out={};for(const [name,args] of surface(who))out[name]=await m.call(who.id,name,args).then(r=>JSON.stringify(r),e=>'refused: '+e.message);return out;};

{// ---- before the owner's yes: everything is installed and nothing answers
 const m=await market({db:'market_v24_inert',live:true,open:false,max:3});
 try{
  const who=await m.account({inventory:[{itemId:ORE,quantity:50}]});
  await m.testers([who.id]);
  const status=await m.call(who.id,'market_status_v18');
  assert.equal(status.enabled,false);assert.equal(status.equipmentEnabled,false);
  await m.refused(m.list(who,ORE,10,6),/^market_(disabled|not_enabled|item_not_verified)$/);assert.equal(await m.quantity(who.id,ORE),50);
  assert.equal((await m.worker()).paused,true,'the worker is idle while the Market is not open');
  await m.refused(m.activate(['market_equipment_activation_v23.sql']),'market_equipment_activation_needs_resources_first');
  ok('from the state production has: all files install, a listed account still finds the Market closed, activation refuses the wrong order');
 }finally{await m.close();}
}

const m=await market({db:'market_v24_access',max:4});
try{
 // ---- the SQL gate and the TypeScript gate read every value alike
 const sample='AAAAAAAA-1111-4111-8111-00000000000A';
 const values=['{"mode":"all"}','{"mode":"ALL"}','{"mode":"accounts","accounts":[]}','{"mode":"accounts"}','{"mode":"accounts","accounts":{}}',`{"mode":"accounts","accounts":["${sample}"]}`,
  `{"mode":"accounts","accounts":["${sample.toLowerCase()}","${sample}"],"note":1}`,`{"mode":"accounts","accounts":["${sample}","oops"]}`,`{"mode":"accounts","accounts":["${sample}",null]}`,`{"mode":"accounts","accounts":[["${sample}"]]}`,
  `{"mode":"accounts","accounts":["${sample} "]}`,`{"accounts":["${sample}"]}`,'null','[]','true','"text"','7','{}',JSON.stringify(JSON.stringify({mode:'all'})),JSON.stringify(JSON.stringify({mode:'accounts',accounts:[sample]})),
  JSON.stringify({mode:'accounts',accounts:[...Array(499).fill(sample),sample]}),JSON.stringify({mode:'accounts',accounts:Array(501).fill(sample)}),`{"mode":["all"]}`,'{"mode":"accounts","accounts":["aaaaaaaa-1111-4111-c111-00000000000a"]}',`{"mode":"accounts","accounts":["00000000-0000-0000-0000-000000000000"]}`];
 // The shared list refuses to store an unreadable value for an open mode; the readers must survive one all the same.
 await m.refused(m.gate('{"mode":"ALL"}'),/SETTINGS_VALUE_NOT_READABLE/);await m.sql.unsafe('alter table public.ops_remote_config disable trigger live_mode_gate_guard_v1');
 for(const value of values){
  await m.gate(value);
  const rows=[...await m.sql.unsafe('select current_value from public.ops_remote_config where config_key=$1',[GATE])];
  for(const id of [sample.toLowerCase(),'bbbbbbbb-1111-4111-8111-00000000000b'])
   assert.equal(await m.value('select private.market_access_v24($1::uuid)',[id]),testerGateAllowsV1(parseTesterGateV1(rows),id),'gate value '+value.slice(0,90));
 }
 for(const [column,bad,good] of [['exposure','client_safe','server_only'],['value_type','string','json'],['rollout_percent',99,100],['active_from',new Date(Date.now()+3600e3).toISOString(),null],['active_until',new Date(Date.now()-3600e3).toISOString(),null],['enabled',false,true]]){
  await m.gate({mode:'all'});await m.sql.unsafe(`update public.ops_remote_config set ${column}=$1 where config_key=$2`,[bad,GATE]);
  assert.equal(await m.value('select private.market_access_v24(gen_random_uuid())'),false,column+' closes the Market');
  await m.sql.unsafe(`update public.ops_remote_config set ${column}=$1 where config_key=$2`,[good,GATE]);
 }
 await m.sql.unsafe('alter table public.ops_remote_config enable trigger live_mode_gate_guard_v1');
 ok(values.length+' setting values mean the same in SQL and in TypeScript, and every other column closes');

 // ---- an account that is not listed gets the answer of a closed Market, word for word
 const stranger=await m.account({inventory:[{itemId:ORE,quantity:50}]}),ann=await m.account({inventory:[{itemId:ORE,quantity:200000}],inventoryExtra:{capacity:30}}),bob=await m.account({gold:500000});
 await m.gate({mode:'all'},false);const closed=await answers(m,stranger);
 await m.testers([ann.id,bob.id]);const unlisted=await answers(m,stranger);
 assert.deepEqual(unlisted,closed);
 for(const [name,text] of Object.entries(closed))if(name!=='market_status_v18')assert.match(text,/^refused: market_(equipment_)?disabled$/,name);
 assert.equal(JSON.parse(closed.market_status_v18).enabled,false);assert.equal(JSON.parse(closed.market_status_v18).paused,false);
 assert.equal(Number((await m.save(stranger.id)).revision),7,'its save was never written');
 await m.refused(m.call(null,'market_status_v18'),/permission denied/);
 for(const name of ['market_buy_v18(gen_random_uuid(),1,1,\'request-0001\')','market_buy_units_v19(\'COPPER_ORE\',1,1,\'request-0001\')'])
  await m.refused(m.sql.begin(async tx=>{await tx.unsafe('set local role authenticated');await tx.unsafe('select public.'+name);}),/permission denied/);
 ok('unlisted accounts get exactly the closed answer from all '+Object.keys(closed).length+' functions');

 // ---- a trade between two listed accounts, through the character-row trigger
 const offer=await m.list(ann,ORE,1000,10);
 assert.equal((await m.call(ann.id,'market_status_v18')).openListings,1);
 const before=[await m.goldOf(ann.id),await m.goldOf(bob.id)];
 const bought=await m.buy(bob,ORE,300,3000,{p_request_key:'bob-buys-300'});
 assert.equal(bought.goldSpent,3000);assert.ok(!JSON.stringify(bought).includes(ann.id),'the seller stays anonymous');
 assert.deepEqual([await m.goldOf(ann.id)-before[0],await m.goldOf(bob.id)-before[1]],[2760,-3000],'8% fee');
 assert.deepEqual(await m.buy(bob,ORE,300,3000,{p_request_key:'bob-buys-300'}),bought,'a lost answer is repeated, not bought twice');
 assert.equal(await m.goldOf(bob.id),before[1]-3000);
 await m.refused(m.buy(bob,ORE,301,3010,{p_request_key:'bob-buys-300'}),'market_idempotency_conflict');
 const claimed=await m.claim(bob,bought.deliveries[0].deliveryId,'inventory');
 assert.equal(claimed.claimed,true);assert.equal(await m.quantity(bob.id,ORE),300);
 assert.equal((await m.claim(bob,bought.deliveries[0].deliveryId,'bank')).replayed,true,'a second claim says where it went');
 assert.equal(await m.quantity(bob.id,ORE),300);
 await m.refused(m.sql.begin(async tx=>{await tx.unsafe("select set_config('request.jwt.claims',$1,true)",[JSON.stringify({sub:bob.id,role:'authenticated'})]);
  await tx.unsafe('select private.market_settlement_role_v24(true)');await tx.unsafe('select private.market_settlement_role_v24(false)');
  await tx.unsafe('update public.characters set gold=gold+5000 where id=$1',[bob.character]);}),'use_authoritative_gameplay');
 ok('two listed accounts trade part of a listing; save, wallet and character agree; a repeated request changes nothing');

 // ---- the seller leaves the list with an open listing: nobody can buy it, and it is not trapped
 await m.testers([bob.id]);
 assert.equal((await m.call(bob.id,'market_depth_v19',{p_search:null,p_limit:30,p_offset:0})).entries.length,0,'an unlisted seller is not on the board');
 await m.refused(m.buy(bob,ORE,10,100),'market_fill_not_available');
 const left=await m.call(ann.id,'market_status_v18');
 assert.deepEqual([left.enabled,left.openListings,left.pendingDeliveries,left.tradableItemIds.length],[false,1,0,0]);
 assert.equal((await m.call(ann.id,'market_my_offers_v18',{p_history:false,p_offset:0})).entries.length,1);
 await m.refused(m.list(ann,ORE,10,6),'market_disabled');
 assert.equal((await m.worker()).accountsWithGoods,1);
 assert.deepEqual((await m.one("select current_value from public.ops_remote_config where config_key='feature.player_market.goods'")).current_value,{mode:'accounts',accounts:[ann.id]});
 const back=await m.cancel(ann,offer.offerId??offer.id);
 assert.equal((await m.cancel(ann,offer.offerId??offer.id)).replayed,true);
 await m.gate({mode:'all'},false);
 const waiting=(await m.inbox(ann)).entries;assert.equal(waiting.length,1);assert.equal(waiting[0].quantity,700);
 await m.claim(ann,waiting[0].deliveryId,'inventory');
 assert.equal(await m.quantity(ann.id,ORE),199700);
 assert.equal((await m.claim(ann,waiting[0].deliveryId)).replayed,true,'even the last claim can be repeated after a lost answer');
 assert.deepEqual(await answers(m,ann),closed,'with everything taken out the Market is closed for this account too');
 await m.worker();assert.deepEqual((await m.one("select current_value from public.ops_remote_config where config_key='feature.player_market.goods'")).current_value,{mode:'accounts',accounts:[]});
 assert.ok(back);ok('removed testers and a closed Market: cancel, list and claim keep working until nothing is left');

 // ---- the final check sits in the settlement itself
 await m.testers([ann.id,bob.id]);
 await m.refused(m.sql.unsafe('select private.market_assert_purchase_within_limits_v17($1,$2,10)',[bob.id,stranger.id]),'market_offer_not_available');
 await m.refused(m.sql.unsafe('select private.market_assert_purchase_within_limits_v17($1,$2,10)',[stranger.id,ann.id]),'market_offer_not_available');

 // ---- emergency stop: nothing moves, nothing is lost
 const paused=await m.list(ann,ORE,50,10);
 await m.sql.unsafe('update private.market_runtime_guard_v1 set trading_enabled=false');
 const stop=await m.call(ann.id,'market_status_v18');assert.deepEqual([stop.enabled,stop.paused,stop.openListings],[false,true,1]);
 for(const attempt of [()=>m.cancel(ann,paused.offerId),()=>m.buy(bob,ORE,10,100),()=>m.list(ann,ORE,10,10)])await m.refused(attempt(),'market_disabled');
 await m.sql.unsafe('update private.market_runtime_guard_v1 set trading_enabled=true');
 await m.cancel(ann,paused.offerId);for(const entry of (await m.inbox(ann)).entries)await m.claim(ann,entry.deliveryId);
 assert.equal(await m.quantity(ann.id,ORE),199700);
 ok('the emergency stop freezes everything and gives it back unchanged');

 // ---- storage follows the game
 const full=Array.from({length:30},(_,i)=>({itemId:'OTHER_'+i,quantity:1}));
 const give=async(options,qty=10)=>{const who=await m.account({gold:1e6,...options});await m.testers([ann.id,bob.id,who.id]);const o=await m.list(ann,ORE,qty,6);const r=await m.buy(who,ORE,qty,qty*6);assert.ok(o);return {who,id:r.deliveries[0].deliveryId};};
 await m.sql.unsafe("update private.market_abuse_limit_policy_v17 set max_value=1000000 where kind='count'");
 {const {who,id}=await give({inventoryExtra:{capacity:5000}});await m.claim(who,id);assert.equal(await m.quantity(who.id,ORE),10);}
 {const {who,id}=await give({inventory:[{itemId:ORE,quantity:99995},{itemId:'X',quantity:1},{itemId:ORE,quantity:4}]});await m.claim(who,id);
  assert.deepEqual((await m.save(who.id)).state.inventory.stacks,[{itemId:ORE,quantity:99999},{itemId:'X',quantity:1},{itemId:ORE,quantity:10}],'two stacks of one material fill up in order');}
 {const {who,id}=await give({inventory:[{itemId:ORE,quantity:99995}]});await m.claim(who,id);assert.deepEqual((await m.save(who.id)).state.inventory.stacks,[{itemId:ORE,quantity:99999},{itemId:ORE,quantity:6}],'never above 99,999 in one stack');}
 {const {who,id}=await give({inventory:full});await m.refused(m.claim(who,id),'market_destination_full');assert.equal((await m.inbox(who)).pendingCount,1);await m.claim(who,id,'bank');assert.equal(await m.quantity(who.id,ORE),10);}
 {const {who,id}=await give({inventory:full,account:{entitlements:{vip:true}}});await m.claim(who,id);assert.equal(await m.quantity(who.id,ORE),10,'permanent extra slots count');}
 {const {who,id}=await give({inventory:[...full.slice(1),{itemId:ORE,quantity:99999}]});await m.refused(m.claim(who,id),'market_destination_full');assert.equal(await m.quantity(who.id,ORE),99999,'nothing is taken in by halves');}
 {const {who,id}=await give({inventory:[{itemId:ORE,quantity:5,instanceId:'odd'}]});await m.claim(who,id);assert.deepEqual((await m.save(who.id)).state.inventory.stacks[1],{itemId:ORE,quantity:10});}
 ok('claims follow the storage of the game: big bags, several stacks, 99,999 a stack, extra slots, full bags keep the delivery');

 // ---- gear
 const smith=await m.account({pouch:[stackOf('copy-1'),stackOf('copy-2')],gear:[copy('copy-1'),copy('copy-2',{acquireSource:'world_boss_chest',gatheringRoll:{v:1}})]});
 const fresh=await m.account({gold:1e6}),third=await m.account({gold:1e6});
 await m.testers([smith.id,fresh.id,third.id]);
 const listGear=(who,id,unit,index=0,extra={})=>m.call(who.id,'market_list_equipment_v23',{p_location:'equipment_pouch',p_holder:who.character,p_index:index,p_item_id:GEAR,p_instance_id:id,p_unit_price:unit,p_request_key:m.key('gear'),...extra});
 const guide=await m.call(smith.id,'market_equipment_price_guide_v23',{p_item_id:GEAR,p_attributes:{exactReceipt:copy('copy-1')}});
 const price=guide.minUnitPrice+guide.tick*3;
 await m.refused(listGear(smith,'copy-2',price,1),'market_equipment_receipt_unverified');
 const first=await listGear(smith,'copy-1',price,0,{p_request_key:'gear-list-first'});
 await m.sql.unsafe('update public.online_game_states set revision=revision+3 where account_id=$1',[smith.id]);
 assert.equal((await listGear(smith,'copy-1',price,0,{p_request_key:'gear-list-first'})).offerId,first.offerId,'a repeated listing answers even after the save moved on');
 await m.cancel(smith,first.offerId);
 const returned=(await m.inbox(smith)).entries[0];assert.equal(returned.assetKind,'equipment');assert.equal(returned.rarity,'rare');assert.equal(returned.characterId,smith.character);
 assert.equal((await m.claim(smith,returned.deliveryId,'inventory')).characterId,smith.character);
 assert.equal((await m.save(smith.id)).state.account.craftedGearInstances.length,2);
 const again=await m.call(smith.id,'market_list_equipment_v23',{p_location:'inventory',p_holder:smith.character,p_index:0,p_item_id:GEAR,p_instance_id:'copy-1',p_unit_price:price,p_request_key:m.key('gear')});
 assert.ok(again.offerId,'a copy that came back can be listed again');
 const board=await m.call(fresh.id,'market_equipment_browse_v23',{p_item_ids:null,p_sort:'price_asc',p_limit:30,p_offset:0});
 assert.equal(board.entries.length,1);assert.ok(!JSON.stringify(board).includes(smith.id)&&!('sellerAccountId' in board.entries[0]));
 const smithGold=await m.goldOf(smith.id);
 const sold=await m.call(fresh.id,'market_buy_equipment_v23',{p_offer_id:again.offerId,p_expected_unit_gold:price,p_request_key:'fresh-buys-gear'});
 assert.equal((await m.call(fresh.id,'market_buy_equipment_v23',{p_offer_id:again.offerId,p_expected_unit_gold:price,p_request_key:'fresh-buys-gear'})).replayed,true);
 assert.ok(!JSON.stringify(sold).includes(smith.id));
 assert.equal(await m.goldOf(smith.id)-smithGold,price-Math.ceil(price/10),'10% fee on gear');
 assert.equal((await m.save(fresh.id)).state.account.craftedGearInstances,undefined,'this account never crafted');
 await m.claim(fresh,(await m.inbox(fresh)).entries[0].deliveryId,'bank');
 const owned=(await m.save(fresh.id)).state;assert.deepEqual(owned.bank.stacks,[stackOf('copy-1')]);
 assert.deepEqual(owned.account.craftedGearInstances,[{...copy('copy-1'),ownerCharacterId:fresh.character}],'the same copy with every roll, now of the new character');
 const resale=await m.call(fresh.id,'market_list_equipment_v23',{p_location:'bank',p_holder:null,p_index:0,p_item_id:GEAR,p_instance_id:'copy-1',p_unit_price:price,p_request_key:m.key('gear')});
 await m.testers([fresh.id]);await m.refused(m.call(third.id,'market_buy_equipment_v23',{p_offer_id:resale.offerId,p_expected_unit_gold:price,p_request_key:'third-buys-gear'}),'market_equipment_disabled');
 await m.testers([third.id]);await m.refused(m.call(third.id,'market_buy_equipment_v23',{p_offer_id:resale.offerId,p_expected_unit_gold:price,p_request_key:'third-buys-gear'}),'market_offer_not_found');
 await m.expireNow(resale.offerId);assert.equal((await m.worker()).returned,1,'expired gear goes back by itself');
 await m.claim(fresh,(await m.inbox(fresh)).entries[0].deliveryId,'equipment_pouch');
 assert.deepEqual((await m.save(fresh.id)).state.character.equipmentPouch.stacks,[stackOf('copy-1')]);
 ok('gear: list, cancel, claim back, list again, sell to an account without a gear ledger, resell, expire, claim');

 // ---- copies that are in use stay in the save
 const slots={equipment:{weapon:GEAR},equipmentInstanceIds:{weapon:'worn'}};
 const wearer=await m.account({pouch:[stackOf('spare'),stackOf('planned'),stackOf('shut')],gear:[copy('spare'),copy('planned'),copy('shut',{locked:true}),copy('worn')],
  character:{...slots,savedLoadouts:[{id:'l1',equipment:{weapon:GEAR},equipmentInstanceIds:{weapon:'planned'}}]}});
 await m.testers([wearer.id,fresh.id]);
 await m.sql.unsafe("update public.online_game_states set state=jsonb_set(state,'{character,equipmentPouch}',$2::text::jsonb) where account_id=$1",[wearer.id,JSON.stringify({capacity:20,stacks:[stackOf('spare'),stackOf('planned'),stackOf('shut')]})]);
 await m.refused(listGear(wearer,'planned',price,1),'market_equipment_saved_loadout');
 await m.refused(listGear(wearer,'shut',price,2),'market_equipment_receipt_unverified');
 await m.refused(listGear(wearer,'worn',price,0),'market_equipment_source_unverified');
 const spare=await listGear(wearer,'spare',price,0);assert.ok(spare.offerId);
 ok('worn, locked and planned copies and World Boss gathering gear cannot be listed; a spare of the same piece can');

 // ---- a returned copy of a character that is not being played
 const altId='abababab-2222-4222-9222-000000000001';
 const alts=await m.account({others:[{character:{id:altId,name:'Alt',gold:1,xp:54880136,equipmentPouch:{capacity:20,stacks:[stackOf('alt-copy')]}},inventory:{capacity:30,stacks:[]},overflow:{stacks:[],expiresAtMs:null},activity:null}],gear:[copy('alt-copy',{ownerCharacterId:altId})]});
 await m.testers([alts.id]);
 const altOffer=await m.call(alts.id,'market_list_equipment_v23',{p_location:'equipment_pouch',p_holder:altId,p_index:0,p_item_id:GEAR,p_instance_id:'alt-copy',p_unit_price:price,p_request_key:m.key('gear')});
 await m.cancel(alts,altOffer.offerId);
 assert.equal((await m.claim(alts,(await m.inbox(alts)).entries[0].deliveryId,'inventory')).characterId,altId);
 assert.deepEqual((await m.save(alts.id)).state.otherCharacters[0].inventory.stacks,[stackOf('alt-copy')]);
 ok('a returned copy goes to the character it belongs to');

 // ---- one damaged row cannot hold up the others
 await m.testers([ann.id,bob.id]);
 const [bad,good]=[await m.list(ann,ORE,20,10),await m.list(ann,ORE,30,10)];
 for(const o of [bad,good])await m.expireNow(o.offerId);
 await m.sql.unsafe("update private.market_custody_holds_v1 set expires_at=now()-interval '1 day' where hold_id=(select source_hold_id from private.market_sale_offers_v3 where offer_id=$1)",[bad.offerId]);
 await m.sql.unsafe("update private.market_custody_assets_v1 set verification_state='rejected' where asset_id=(select h.asset_id from private.market_custody_holds_v1 h join private.market_sale_offers_v3 o on o.source_hold_id=h.hold_id where o.offer_id=$1)",[bad.offerId]);
 const run=await m.worker();assert.deepEqual([run.returned,run.problems],[1,1]);
 assert.equal((await m.one('select last_error from private.market_expiry_problems_v24')).last_error,'market_hold_asset_mismatch');
 assert.deepEqual([(await m.worker()).problems],[0],'it is not tried again at once');
 await m.sql.unsafe("update private.market_custody_assets_v1 set verification_state='verified' where verification_state='rejected'");await m.sql.unsafe('update private.market_expiry_problems_v24 set next_try_at=now()');
 assert.equal((await m.worker()).returned,1);assert.equal(await m.value('select count(*)::int from private.market_expiry_problems_v24'),0);
 ok('expiry returns the good listings, writes the damaged one down and settles it once it is repaired');

 // ---- the limit between two accounts, and the test setting
 await m.sql.unsafe("update private.market_abuse_limit_policy_v17 set max_value=6 where limit_id='counterparty_pair_trades'");
 const x=await m.account({inventory:[{itemId:ORE,quantity:5000}]}),y=await m.account({gold:1e6});await m.testers([x.id,y.id]);
 for(let i=0;i<9;i++)await m.list(x,ORE,10,10);
 for(let i=0;i<6;i++)await m.buy(y,ORE,10,100);
 const yGold=await m.goldOf(y.id);await m.refused(m.buy(y,ORE,10,100),'market_limit_reached');assert.equal(await m.goldOf(y.id),yGold,'a refused purchase takes nothing');
 const trial={mode:'accounts',accounts:[x.id,y.id],testing:{unlimitedAttempts:true}};
 await m.gate({...trial,testing:{unlimitedAttempts:'yes'}});await m.refused(m.buy(y,ORE,10,100),'market_limit_reached');
 await m.gate(trial);await m.buy(y,ORE,30,300);
 await m.list(x,ORE,10,10);await m.gate({mode:'all',testing:{unlimitedAttempts:true}});await m.refused(m.buy(y,ORE,10,100),'market_limit_reached');
 ok('six trades a day between two accounts, no such limit between two listed testers, and the limit is back once the Market is open for everyone');

 // ---- the buy popup: what is listed, by whom, from what to what price, and what an amount costs
 await m.sql.unsafe("update private.market_abuse_limit_policy_v17 set max_value=1000000");
 const HIDE='BOAR_HIDE',stock=[{itemId:HIDE,quantity:5000}];
 const [una,vic,wes,out]=[await m.account({inventory:stock}),await m.account({inventory:stock}),await m.account({gold:1e6,inventory:stock}),await m.account({inventory:stock})];
 for(const [who,name,social] of [[una,'Una',null],[vic,'Victor','Vic']])await m.sql.unsafe('insert into public.player_profiles(account_id,display_name,social_name) values($1,$2,$3) on conflict(account_id) do update set display_name=excluded.display_name,social_name=excluded.social_name',[who.id,name,social]);
 await m.testers([una.id,vic.id,wes.id,out.id]);
 const look=async who=>m.call(who.id,'market_material_v19',{p_item_id:HIDE}),row=async who=>(await m.call(who.id,'market_depth_v19',{p_search:null,p_limit:60,p_offset:0})).entries.find(x=>x.itemId===HIDE);
 const empty=await look(wes);assert.deepEqual([empty.approved,empty.units,empty.listings,empty.bestUnitGold,empty.highUnitGold,empty.averageUnitGold,empty.offers],[true,0,0,null,null,null,[]]);
 await m.list(out,HIDE,10,9);await m.list(una,HIDE,40,14);await m.list(vic,HIDE,30,10);await m.list(wes,HIDE,20,11);await m.list(una,HIDE,20,10);
 await m.testers([una.id,vic.id,wes.id]);
 const view=await look(wes);
 assert.deepEqual(view.offers,[{units:30,unitGold:10,mine:false,seller:'Vic'},{units:20,unitGold:10,mine:false,seller:'Una'},{units:20,unitGold:11,mine:true,seller:'Adventurer'},{units:40,unitGold:14,mine:false,seller:'Una'}],
  'cheapest and oldest first, public names only, and nothing of an account outside the list');
 assert.deepEqual([view.units,view.listings,view.bestUnitGold,view.highUnitGold,view.mineUnits,view.mineListings,view.averageUnitGold],[110,4,10,14,20,1,null]);
 for(const who of [una,vic,wes,out])assert.ok(!JSON.stringify(view).includes(who.id)&&!JSON.stringify(view).includes(who.character));
 const line=await row(wes);assert.deepEqual([line.units,line.listings,line.bestUnitGold,line.highUnitGold,line.mineUnits],[110,4,10,14,20]);
 await m.refused(look(out),'market_disabled');
 for(const [amount,limit] of [[1,0],[30,0],[31,0],[50,0],[75,0],[90,0],[500,0],[75,10],[75,9],[60,13]]){
  const mine=marketBook.planMarketPurchase(view.offers,amount,limit),server=await m.call(wes.id,'market_quote_units_v21',{p_item_id:HIDE,p_quantity:amount,p_max_unit_price:limit||null});
  assert.deepEqual([mine.units,mine.listings,mine.totalGold,mine.short],[server.units,server.listings,server.totalGold,server.short],amount+' at most '+limit);
 }
 const plan=marketBook.planMarketPurchase(view.offers,45,10);assert.deepEqual([plan.units,plan.totalGold],[45,450]);
 await m.buy(vic,HIDE,20,200);
 await m.refused(m.buy(wes,HIDE,plan.units,plan.totalGold,{p_max_unit_price:10}),'market_fill_not_available');
 await m.refused(m.buy(wes,HIDE,plan.units,plan.totalGold),'market_fill_price_changed');
 const fresh2=marketBook.planMarketPurchase((await look(wes)).offers,50,14);assert.deepEqual([fresh2.units,fresh2.totalGold],[50,580]);
 assert.equal((await m.buy(wes,HIDE,50,580,{p_max_unit_price:14})).goldSpent,580);
 assert.equal((await look(wes)).averageUnitGold,Math.round((200+580)/70),'what one cost on average, weighed by amount');
 // The sales book cannot be edited, so the test ages it with the guard off for one statement.
 await m.sql.begin(async tx=>{await tx.unsafe("set local session_replication_role=replica");await tx.unsafe("update private.market_completed_sale_history_v13 set sold_at=now()-interval '31 days' where item_id=$1",[HIDE]);});
 assert.equal((await look(wes)).averageUnitGold,null,'older sales do not count');
 for(let i=0;i<2;i++)for(const who of [una,vic,wes])for(let j=0;j<18;j++)await m.list(who,HIDE,10,9+(i*18+j)%5).catch(e=>assert.equal(e.message,'market_seller_listing_cap'));
 const crowd=await look(wes);assert.equal(crowd.offers.filter(x=>!x.mine).length,30);assert.equal(crowd.offers.filter(x=>x.mine).length,crowd.mineListings);assert.ok(crowd.listings>crowd.offers.length);
 assert.deepEqual(crowd.offers.map(x=>x.unitGold),crowd.offers.map(x=>x.unitGold).sort((a,b)=>a-b));
 assert.equal(marketBook.planMarketPurchase(crowd.offers,5000).units,(await m.call(wes.id,'market_quote_units_v21',{p_item_id:HIDE,p_quantity:5000,p_max_unit_price:null})).units);
 ok('the popup shows price range, average and listings with public names, and the app and the server agree on every total');
}finally{await m.close();}
console.log('PASS: Player Market V24 access, way out and traps on a real PostgreSQL');
