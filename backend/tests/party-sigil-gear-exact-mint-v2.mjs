import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {createRequire} from 'node:module';
import {PGlite} from '@electric-sql/pglite';
import {makeRealPartyPg} from './party-event-real-pg-harness.mjs';
import {PARTY_EVENT_TEST_SCHEMA,PARTY_EVENT_TEST_SCHEMA_LIVE,partyEventHero,partyEventMigrations} from './party-events-fixture.mjs';
const require=createRequire(import.meta.url),built='../dist/online/';
const {coopHandler}=require(built+'backend/online/coop.js'),{GameplayError}=require(built+'backend/online/gameplay.js');
const {mintPartySigilGearV2}=require(built+'backend/online/party-sigil-gear-mint-v2.js');
const {partySigilGearPolicyV2}=require(built+'backend/online/party-sigil-gear-policy-v2.js');
const {auditCraftedGearOwnership}=require(built+'apps/mobile/src/core/crafted-gear-ownership.js');
const {craftedGearInstances,draftCraftedGearInstance}=require(built+'apps/mobile/src/core/crafted-gear-instances.js');
const {executeGameCommand}=require(built+'apps/mobile/src/core/game-commands.js');
const {itemDef,ITEMS}=require(built+'apps/mobile/src/content/items.js');
const {gearEnhancement,enhancedGearStatsAtRank,gemSocketAvailable,gemSocketKind}=require(built+'apps/mobile/src/core/equipment-enhancement.js');
const inspectModule={exports:{}};
const inspectBundle=require('esbuild').buildSync({entryPoints:[new URL('../../apps/mobile/src/core/item-inspect.ts',import.meta.url).pathname],bundle:true,format:'cjs',platform:'node',write:false}).outputFiles[0].text;
new Function('module','exports','require',inspectBundle)(inspectModule,inspectModule.exports,require);
const {itemInspectModel}=inspectModule.exports;
const real=await makeRealPartyPg(),db=real?.db??await PGlite.create();
const id=n=>String(n).padStart(8,'0')+'-1111-4111-8111-111111111111',A=id(1),CA=id(11),B=id(2),CB=id(12);
const secret='ab'.repeat(32),offer=tier=>'psigil_gear_chest_t'+tier;
const value=async(sql,params=[])=>Object.values((await db.query(sql,params)).rows[0]??{})[0];
let turn=Promise.resolve();
const service=async(name,args)=>{if(real){try{return await real.service(name,args);}catch(e){if(e.code==='P0001')throw new GameplayError(e.message);throw e;}}const keys=Object.keys(args);const run=turn.then(async()=>{
 await db.exec('set role service_role');try{return await value('select public.'+name+'('+keys.map((key,i)=>key+'=>$'+(i+1)).join(',')+')',keys.map(k=>args[k]));}
 catch(e){if(e.code==='P0001')throw new GameplayError(e.message);throw e;}finally{await db.exec('reset role');}
 });turn=run.catch(()=>{});return run;};
let lost=false;
const handler=coopHandler({authenticate:async token=>[A,B].includes(token)?token:null,randomId:()=>id(99),randomRoll:()=>.42,partySigilGearSecretV1:secret,rpc:async(n,a)=>{const v=await service(n,a);if(lost&&n==='party_sigil_gear_purchase_server_v2'){lost=false;throw Error('simulated lost response');}return v;}});
const call=async(method,body,account=A)=>{const r=await handler(new Request('https://x.test/functions/v1/coop/party-event/shop',{method,headers:{authorization:'Bearer '+account},...(body?{body:JSON.stringify(body)}:{})}));return {status:r.status,body:await r.json()};};
const buy=(tier,requestId)=>call('POST',{offerId:offer(tier),requestId});
const quote=(tier,request)=>service('party_sigil_gear_quote_server_v2',{p_account_id:A,p_offer_id:offer(tier),p_request_id:request});
const mint=(tier,requestId)=>mintPartySigilGearV2({accountId:A,ownerCharacterId:CA,offerId:offer(tier),tier,requestId,secret});
const current=()=>value("select jsonb_build_object('state',state,'revision',revision) from public.online_game_states where account_id=$1",[A]);
const wallet=()=>value('select balance from public.party_sigil_wallets_v1 where account_id=$1',[A]);
try{
 await db.exec(real?PARTY_EVENT_TEST_SCHEMA.replace(/^ create role .*$/m,''):PARTY_EVENT_TEST_SCHEMA);await db.exec(PARTY_EVENT_TEST_SCHEMA_LIVE);
 for(const {sql,name} of partyEventMigrations({startFence:true}))await db.exec(sql).catch(e=>{throw Error(name+': '+e.message);});
 for(const [a,c] of [[A,CA],[B,CB]]){
  const state=partyEventHero('IRONWARDEN',c,'Hero',60);state.inventory.capacity=180;state.bank.capacity=180;
  await db.query('insert into auth.users(id) values($1)',[a]);await db.query('insert into public.characters(id,account_id,name,level) values($1,$2,$3,60)',[c,a,'Hero']);
  await db.query('insert into public.online_game_states(account_id,character_id,revision,state) values($1,$2,7,$3::jsonb)',[a,c,JSON.stringify(state)]);
  await db.query('insert into public.party_sigil_wallets_v1(account_id,balance,lifetime_earned) values($1,20000,20000)',[a]);
 }
 await db.query("select * from private.live_mode_testers_add_v1($1,'','party_events')",[A]);await db.exec('select private.party_event_testing_start_v1(5,60,2)');
 await db.exec("update public.party_sigil_shop_catalogue_v1 set enabled=true where offer_id='psigil_gear_chest_t2'");
 const legacy=await service('party_sigil_shop_purchase_server_v1',{p_account_id:A,p_offer_id:offer(2),p_request_id:'legacy00001',p_roll:.4});
 assert.equal(legacy.status,'purchased');await db.exec("update public.party_sigil_shop_catalogue_v1 set enabled=false where grant_kind='gear_chest'");
 const oldState=await current();
 await db.exec(readFileSync(new URL('../supabase/migrations/20261226165116_party_sigil_gear_exact_mint_v2.sql',import.meta.url),'utf8'));
 assert.deepEqual(await current(),oldState);
 assert.equal((await buy(2,'legacy00001')).body.rewardId,legacy.rewardId);
 assert.equal((await buy(2,'blocked00001')).status,403);
 assert.ok((await call('GET')).body.offers.filter(o=>o.offerId.includes('gear_chest')).every(o=>!o.available));
 const policy=partySigilGearPolicyV2();assert.equal(policy.items.length,67);
 for(const p of policy.items)assert.deepEqual(await value("select jsonb_build_object('itemId',item_id,'tier',tier,'slot',slot,'preferred',preferred_stat) from private.party_sigil_gear_item_policy_v2 where item_id=$1",[p.itemId]),p);
 for(const p of policy.ranges)assert.deepEqual(await value("select jsonb_build_object('tier',tier,'slot',slot,'rarity',rarity,'rollCount',roll_count,'ranges',ranges) from private.party_sigil_gear_roll_policy_v2 where tier=$1 and slot=$2 and rarity=$3",[p.tier,p.slot,p.rarity]),p);
 await db.exec("update private.party_sigil_gear_settings_v2 set enabled=true;update public.party_sigil_shop_catalogue_v1 set enabled=true where grant_kind='gear_chest'");
 await assert.rejects(()=>service('party_sigil_shop_purchase_server_v1',{p_account_id:A,p_offer_id:offer(2),p_request_id:'rawbad0001',p_roll:.2}),/party_sigil_offer_unavailable/);
 assert.equal((await call('POST',{offerId:offer(2),requestId:'blocked00002'},B)).status,403);
 assert.equal((await call('POST',{offerId:offer(2),requestId:'forged00001',itemRoll:.1})).status,400);
 // The authored purchase gate is 12/26/40/56 independently of actual per-piece wear level.
 const setLevel=lv=>db.query("update public.online_game_states set state=jsonb_set(state,'{character,level}',to_jsonb($2::int)),revision=revision+1 where account_id=$1",[A,lv]);
 for(const [tier,lv] of [[2,12],[3,26],[4,40],[5,56]]){await setLevel(lv-1);await assert.rejects(()=>quote(tier,'gate00000'+tier),/party_sigil_chest_level_locked/);await setLevel(lv);assert.ok((await quote(tier,'gate00000'+tier)).ownerCharacterId);}
 await setLevel(60);
 // Every exact authored piece can be minted and read back with unchanged canonical stats.
 const seen=new Set(),byTier={2:9,3:29,4:20,5:9},price={2:80,3:110,4:150,5:200};
 for(const tier of [2,3,4,5]){
  let mintedCount=0;
  for(let n=0;n<10000&&mintedCount<byTier[tier];n++){
   const request='allgear'+tier+'_'+String(n).padStart(5,'0'),{copy}=mint(tier,request);
   if(seen.has(copy.itemId))continue;seen.add(copy.itemId);mintedCount++;
   const balance=await wallet(),r=await buy(tier,request);assert.equal(r.status,200,JSON.stringify(r));
   assert.equal(r.body.sigils,balance-price[tier]);assert.equal(r.body.rewardId,copy.itemId);
   assert.deepEqual({...r.body.gearCopy,createdAtMs:0},JSON.parse(JSON.stringify(copy)));
   const saved=await current(),exact=craftedGearInstances(saved.state).find(x=>x.id===copy.id);assert.ok(exact);
   assert.equal(exact.acquireSource,'party_event_chest');assert.equal(exact.quality,copy.quality);assert.equal(exact.rarity,copy.rarity);assert.equal(exact.partyGearMintVersion,'party-event-gear-v1');
   const affixes=exact.weaponBonuses?.length?exact.weaponBonuses:exact.equipmentBonuses;
   assert.equal(affixes[0].stat,policy.items.find(x=>x.itemId===copy.itemId).preferred);
   assert.ok(saved.state.inventory.stacks.some(x=>x.instanceId===copy.id&&x.quantity===1));
  }assert.equal(mintedCount,byTier[tier]);
 }
 assert.equal(seen.size,67);
 // Actual canonical inventory inspection, wear, socket, transfer, and salvage paths.
 const snapshot=(await current()).state,copy=craftedGearInstances(snapshot).find(x=>x.itemId==='EQ2_PARTY_WEAPON_T5_IRONWARDEN'),def=itemDef(copy.itemId);
 assert.ok(copy);assert.equal(def.requiredLevel,52);assert.equal(def.classRestriction,'IRONWARDEN');
 const rawStack=oldState.state.inventory.stacks.find(x=>x.instanceId&&x.itemId===legacy.rewardId);assert.ok(rawStack);
 const audit=auditCraftedGearOwnership(snapshot);assert.deepEqual(audit.problems,[]);assert.ok(audit.unmarkedPhysicalCopies>0);
 const duplicate=structuredClone(snapshot);duplicate.bank.stacks.push(rawStack);assert.ok(auditCraftedGearOwnership(duplicate).problems.some(x=>x.includes('Duplicate physical copy')));
 const forged=structuredClone(snapshot);forged.bank.stacks.push({...rawStack,instanceId:'raw-party-bogus'});assert.ok(auditCraftedGearOwnership(forged).problems.some(x=>x.includes('Unrecognized')));
 const inspected=itemInspectModel(snapshot,copy.itemId,copy.id);
 assert.equal(inspected.rarityId,copy.rarity);assert.equal(inspected.selectedQuality,copy.quality);
 assert.equal(inspected.copyRoll.quality,copy.quality);assert.ok(inspected.effectLines.some(x=>x.includes('Weapon roll')));
 const cmd=(state,type,args)=>executeGameCommand(state,{type,args},Date.now(),{accountId:A,randomRoll:.5}).state;
 assert.throws(()=>cmd(snapshot,'gear_equip',{instanceId:rawStack.instanceId}),/Unknown equipment instance/);
 let gearState=cmd(snapshot,'gear_equip',{instanceId:copy.id});
 assert.equal(gearState.character.equipmentInstanceIds.weapon,copy.id);
 assert.deepEqual(enhancedGearStatsAtRank(gearState,copy.itemId,0),enhancedGearStatsAtRank(gearState,copy.itemId,0,copy.id));
 const gem=ITEMS.find(i=>i.type==='gem'&&gemSocketAvailable(i.id)&&gemSocketKind(i.id)==='stat');
 gearState={...gearState,inventory:{...gearState.inventory,stacks:[...gearState.inventory.stacks,{itemId:gem.id,quantity:1}]}};
 gearState=cmd(gearState,'socket',{id:copy.itemId,gemId:gem.id});assert.equal(gearEnhancement(gearState,copy.itemId).statGemId,gem.id);
 assert.equal(craftedGearInstances(gearState).find(x=>x.id===copy.id).enhancement.statGemId,gem.id);
 gearState=cmd(gearState,'gear_unequip',{instanceId:copy.id});gearState=cmd(gearState,'gear_move',{instanceId:copy.id,to:'bank'});
 assert.ok(gearState.bank.stacks.some(x=>x.instanceId===copy.id));gearState=cmd(gearState,'gear_salvage',{instanceId:copy.id});
 assert.ok(!craftedGearInstances(gearState).some(x=>x.id===copy.id));assert.ok(!gearState.bank.stacks.some(x=>x.instanceId===copy.id));
 assert.ok(gearState.inventory.stacks.some(x=>x.itemId==='TEMPERING_DUST'));assert.ok(gearState.inventory.stacks.some(x=>x.instanceId===rawStack.instanceId));
 console.log('PASS exact item inspector rarity/quality/affix, equipped stat copy, socket custody, Bank transfer, drop salvage');
 // Each of six rarities uses the exact existing v11 slot count; the Forge path is unchanged.
 for(const p of policy.items)for(const roll of [.00001,.001,.012,.05,.15,.9]){
  const args={itemId:p.itemId,ownerCharacterId:CA,jobId:'test'+p.itemId,createdAtMs:1,roll};
  const old=draftCraftedGearInstance(args),themed=draftCraftedGearInstance({...args,preferredBonusStat:p.preferred});
  const oldA=old.weaponBonuses??old.equipmentBonuses,themedA=themed.weaponBonuses??themed.equipmentBonuses;
  assert.equal(old.rarity,themed.rarity);assert.equal(old.quality,themed.quality);
  assert.equal(oldA.length,themedA.length);assert.equal(themedA[0].stat,p.preferred);
 }
 if(real){
  const prove=real.arm('party_sigil_gear_purchase_server_v2'),base=await wallet();
  const r=await Promise.all([buy(2,'race000001'),buy(2,'race000001')]);prove();assert.ok(r.every(x=>x.status===200),JSON.stringify(r));assert.equal(r.filter(x=>x.body.status==='purchased').length,1);assert.deepEqual(r[0].body.gearCopy,r[1].body.gearCopy);assert.equal(await wallet(),base-80);
  const prove2=real.arm('party_sigil_gear_purchase_server_v2'),r2=await Promise.all([buy(2,'diff000001'),buy(2,'diff000002')]);prove2();assert.equal(r2.filter(x=>x.status===200).length,1);assert.equal(r2.find(x=>x.status!==200).status,409);assert.equal((await buy(2,r2[0].status===200?'diff000002':'diff000001')).status,200);
 }
 // Client-chosen request keys do not expose the canonical stat variance entropy.
 const entropyA=mint(5,'entropy00001'),entropyB=mintPartySigilGearV2({accountId:A,ownerCharacterId:CA,offerId:offer(5),tier:5,requestId:'entropy00001',secret:'cd'.repeat(32)});
 assert.notEqual(entropyA.copy.statRoll,entropyB.copy.statRoll);assert.deepEqual(mint(5,'entropy00001'),entropyA);
 const malformed='malformed001',q=await quote(2,malformed),m=mint(2,malformed),before=await current(),balance=await wallet();
 await assert.rejects(()=>service('party_sigil_gear_purchase_server_v2',{p_account_id:A,p_offer_id:offer(2),p_request_id:malformed,p_expected_revision:q.revision,p_item_roll:m.itemRoll,p_copy:{...m.copy,quality:101}}),/party_sigil_gear_mint_invalid/);
 assert.deepEqual(await current(),before);assert.equal(await wallet(),balance);
 const cap=async(x,y)=>db.query("update public.online_game_states set state=jsonb_set(jsonb_set(state,'{inventory,capacity}',to_jsonb($2::int)),'{bank,capacity}',to_jsonb($3::int)),revision=revision+1 where account_id=$1",[A,x,y]);
 await cap(0,0);const blocked=await current(),beforeBalance=await wallet();
 assert.equal((await buy(2,'fullbag0001')).body.error,'party_sigil_storage_full');assert.deepEqual(await current(),blocked);assert.equal(await wallet(),beforeBalance);
 await cap(0,180);const bank=await buy(2,'bankcopy0001');assert.equal(bank.body.storedIn,'bank');assert.ok((await current()).state.bank.stacks.some(x=>x.instanceId===bank.body.gearCopy.id));
 await cap(180,180);lost=true;await buy(2,'lostreply001');const afterLost=await wallet(),retry=await buy(2,'lostreply001');assert.equal(retry.body.status,'already_purchased');assert.equal(await wallet(),afterLost);
 await db.exec('update private.party_sigil_gear_settings_v2 set enabled=false');assert.deepEqual((await buy(2,'lostreply001')).body.gearCopy,retry.body.gearCopy);assert.equal((await buy(3,'lostreply001')).status,409);
 assert.equal((await value("select count(*)::int from public.party_sigil_shop_receipts_v1 where account_id=$1 and gear_copy is not null",[A]))>=69,true);
 console.log('PASS 67 item copies, all v11 policy rows, canonical normalization, historical receipt, hidden gate, capacity, replay and exact once-only spend');
 // Actual tester compensation removes the exact earned drops, including an equipped
 // copy, while unrelated normal gameplay inventory remains. A second refund is inert.
 const normal=structuredClone((await current()).state);
 normal.inventory.stacks.push({itemId:'COPPER_ORE',quantity:13});
 const equipped=cmd(normal,'gear_equip',{instanceId:copy.id});
 await db.query('update public.online_game_states set state=$2::jsonb,revision=revision+1 where account_id=$1',[A,JSON.stringify(equipped)]);
 const refund=(await db.query("select * from private.live_mode_test_refund_v1('','','party_events')")).rows;
 assert.ok(refund.length>0);assert.ok(!refund.some(x=>x.what==='NOT DONE'||Number(x.not_returned)>0),JSON.stringify(refund));
 const afterRefund=await current();assert.equal(craftedGearInstances(afterRefund.state).filter(x=>x.acquireSource==='party_event_chest').length,0);
 assert.ok(afterRefund.state.inventory.stacks.some(x=>x.itemId==='COPPER_ORE'&&x.quantity===13));assert.ok(!Object.values(afterRefund.state.character.equipmentInstanceIds??{}).includes(copy.id));
 const second=(await db.query("select * from private.live_mode_test_refund_v1('','','party_events')")).rows;
 assert.ok(!second.some(x=>x.what==='NOT DONE'||Number(x.not_returned)>0),JSON.stringify(second));assert.deepEqual(await current(),afterRefund);
 console.log('PASS known refundable tester removal of legacy and exact purchases, equipped copy and ordinary gameplay preservation, once-only refund');
}finally{await db.close();}
