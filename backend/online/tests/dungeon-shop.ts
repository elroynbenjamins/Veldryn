import {strict as assert} from 'node:assert';
import {makeDungeonShopController} from '../dungeon-shop';
import {makeRegionalChestController} from '../regional-chests';
import {DUNGEON_SHOP_CATALOG_V1} from '../../src/server/expeditions/dungeon-shop-catalog-v1';
import {coopHandler} from '../coop';
import {GameplayError,type GameplayServices} from '../gameplay';

async function run(){
 const account='11111111-1111-4111-8111-111111111111';
 let shopEnabled=false,effectChestEnabled=true,rpcCalls=0,purchaseCalls=0,failOpenAfter:number|undefined;
 const candyPurchases:string[]=[];
 const chestPurchases:string[]=[],opens:Record<string,unknown>[]=[];
 const services:GameplayServices={
  authenticate:async token=>token==='valid'?account:null,
  rpc:async <T>(name:string,args:Record<string,unknown>):Promise<T>=>{
   rpcCalls++;
   assert.equal(args.p_account_id,account,'authenticated account always anchors SQL');
   if(name==='dungeon_shop_snapshot_server_v1')return {
    marks:1000,clearedRegions:['Sunscar'],ownedRewardIds:[],unlockedCraftingTiers:[1,2],purchasesThisUtcWeek:{},
    // dshop_moss_fiber_100 is retired from this build but may still be released in the database.
    releasedPrices:{dshop_sunscar_chest:500,dshop_sunscar_icon:1500,dshop_asterfall_chest:200,dshop_moss_fiber_100:150,...(effectChestEnabled?{dshop_effect_gem_chest:500}:{})},
    shopEnabled,
   } as T;
   if(name==='dungeon_shop_purchase_server_v1'){
    purchaseCalls++;
    if(!shopEnabled)throw new GameplayError('dungeon_shop_unreleased',403);
    return {status:'purchased',balance:400} as T;
   }
   if(name==='regional_chest_snapshot_server_v3')return {weekKey:'2026-11-09',ledger:{Sunscar:{earned:2,purchased:1},EffectGem:{earned:0,purchased:1}},inventory:{Sunscar:3,EffectGem:1}} as T;
   if(name==='dungeon_candy_purchase_server_v1'){candyPurchases.push(String(args.p_item_id));return {status:'purchased',balance:100} as T;}
   if(name==='regional_chest_account_classes_v1')return {classes:['WAYFINDER','BASTION','DAWNKEEPER']} as T;
   if(name==='regional_chest_purchase_server_v2'){chestPurchases.push(String(args.p_item_id));return {status:'purchased',balance:100} as T;}
   if(name==='regional_chest_open_server_v2'){
    opens.push(args);
    if(failOpenAfter!==undefined&&opens.length>failOpenAfter)throw new GameplayError('regional_chest_bank_full',409);
    return {status:'opened',rolls:args.p_rolls,requestId:args.p_request_id} as T;
   }
   throw new Error('Unexpected RPC '+name);
  },
  randomId:()=> 'sample-uuid-'+(++rpcCalls),randomRoll:()=>0.5,
 };
 const controller=makeDungeonShopController(services);
 const disabled=await controller.snapshot(account,Date.UTC(2026,10,11));
 assert.equal(disabled.balance,1000);
 assert.equal(disabled.shopEnabled,false,'global DB gate must remain off');
 assert.equal(DUNGEON_SHOP_CATALOG_V1.filter(item=>item.grant.kind==='regional_chest').length,4,'four chest offers in catalogue');
 assert.equal(disabled.offers.length,DUNGEON_SHOP_CATALOG_V1.length-1);
 assert.ok(!disabled.offers.some(o=>o.id==='dshop_effect_gem_chest'));
 assert.ok(disabled.offers.every(item=>item.status==='unreleased'));
 assert.equal(disabled.nextUtcWeekReset,'2026-11-16T00:00:00.000Z');
 await assert.rejects(()=>controller.purchase(account,'dshop_sunscar_icon','test_request_01'),/dungeon_shop_unreleased/);
 shopEnabled=true;
 effectChestEnabled=false;
 const gated=await controller.snapshot(account);
 assert.ok(!gated.offers.some(o=>o.id==='dshop_effect_gem_chest'));
 effectChestEnabled=true;
 const released=await controller.snapshot(account);
 assert.equal(released.shopEnabled,true);
 // #2711 repriced region icons 500 -> 1500, which the fixture's 1000 marks no longer cover,
 // so the two chests are all that stay eligible. Asserted by id as well as by count, so a
 // later price or balance change cannot quietly move which offers these are.
 assert.deepEqual(released.offers.filter(o=>o.status==='eligible').map(o=>o.id),['dshop_effect_gem_chest','dshop_sunscar_chest']);
 assert.equal(released.offers.find(o=>o.id==='dshop_sunscar_icon')?.status,'insufficient_marks');
 assert.equal(released.offers.find(o=>o.id==='dshop_sunscar_chest')?.marks,500);
 assert.equal(released.offers.find(o=>o.id==='dshop_asterfall_pet')?.status,'unreleased');
 assert.equal(released.offers.find(o=>o.id==='dshop_asterfall_chest')?.status,'region_locked');
 for(const region of ['Asterfall','Sunscar','Frostmarch']){
  assert.equal(released.offers.filter(item=>item.region===region).length,5);
 }
 const chestBuy=await controller.purchase(account,'dshop_asterfall_chest','test_request_01');
 assert.equal(chestBuy.status,'purchased','chest offers are bought through the normal shop purchase');
 await controller.purchase(account,'dshop_candy_skill_xp','candy-request-0001');
 assert.deepEqual(candyPurchases,['dshop_candy_skill_xp'],'candy settles its buff in its own purchase RPC');
 await controller.purchase(account,'dshop_effect_gem_chest','effect-gem-request-01');
 assert.equal(released.offers.find(o=>o.id==='dshop_effect_gem_chest')?.marks,500);
 assert.equal(released.offers.find(o=>o.id==='dshop_effect_gem_chest')?.status,'eligible');
 assert.deepEqual(chestPurchases,['dshop_asterfall_chest','dshop_effect_gem_chest'],'chest purchases settle through the chest RPC, never the Bank purchase RPC');
 const purchased=await controller.purchase(account,'dshop_sunscar_icon','test_request_02');
 assert.equal(purchased.status,'purchased');
 assert.equal(purchased.balance,400);
 const handler=coopHandler(services);
 const missing=await handler(new Request('https://sample.test/coop/shop'));
 assert.equal(missing.status,401);
 const invalid=await handler(new Request('https://sample.test/coop/shop',{headers:{Authorization:'Bearer invalid'}}));
 assert.equal(invalid.status,401);
 const authenticated={Authorization:'Bearer valid'};
 const read=await handler(new Request('https://sample.test/coop/shop',{headers:authenticated}));
 assert.equal(read.status,200);
 const body=await read.json() as {shopEnabled:boolean;offers:unknown[]};
 assert.equal(body.shopEnabled,true);
 assert.equal(body.offers.length,DUNGEON_SHOP_CATALOG_V1.length);
 const purchase=await handler(new Request('https://sample.test/coop/shop',{method:'POST',headers:authenticated,body:JSON.stringify({offerId:'dshop_sunscar_icon',requestId:'test_request_03'})}));
 assert.equal(purchase.status,200);
 const badPurchase=await handler(new Request('https://sample.test/coop/shop',{method:'POST',headers:authenticated,body:JSON.stringify({offerId:'dshop_sunscar_icon',requestId:'test_request_04',price:0})}));
 assert.equal(badPurchase.status,400,'clients cannot supply a price');
 const unknown=await handler(new Request('https://sample.test/coop/shop',{method:'POST',headers:authenticated,body:JSON.stringify({offerId:'dshop_fake',requestId:'test_request_05'})}));
 assert.equal(unknown.status,400);
 assert.equal(purchaseCalls,3,'only validated non-chest purchases reach the service RPC: one rejected by the DB release gate, two purchased');
 assert.ok(rpcCalls>=6);
 const chests=makeRegionalChestController(services);
 const chestView=await chests.snapshot(account);
 const sunscar=chestView.regions.find(row=>row.region==='Sunscar')!;
 assert.equal(chestView.enabled,true);
 assert.deepEqual([sunscar.inventory,sunscar.earnedThisWeek,sunscar.earnedRemaining,sunscar.purchasedThisWeek,sunscar.shopRemaining],[3,2,1,1,2]);
 assert.equal(sunscar.rewards.reduce((sum,row)=>sum+row.weight,0),100,'reward odds are published in full');
 const opened=await chests.openChest(account,'Sunscar','chest_request_01');
 assert.equal(opened.rolls.length,2);
 assert.ok(Array.isArray(opens[0].p_rolls),'rolls reach the database as JSON, not as a string');
 // Gear rows publish one category; the roll names the concrete item, so match those by kind.
 for(const roll of opened.rolls){const gear=roll.kind==='dungeon_equipment'||roll.kind==='dungeon_weapon';const row=sunscar.rewards.find(r=>r.kind===roll.kind&&(gear||r.id===roll.id))!;if(gear)assert.match(roll.id,/^EQ2_DUNGEON_/);assert.ok(row&&roll.quantity>=row.min&&roll.quantity<=row.max,'server rolls stay inside the published table');}
 const effectGem=chestView.regions.find(row=>row.region==='EffectGem')!;
 assert.equal(effectGem.inventory,1);assert.equal(effectGem.earnedRemaining,0);
 assert.equal(effectGem.rewards.length,14);assert.ok(effectGem.rewards.every(row=>row.weight===1));
 const gemOpened=await chests.openChest(account,'EffectGem','effect-open-request-01');
 assert.equal(gemOpened.rolls.length,1);assert.match(gemOpened.rolls[0].id,/^gem:effect2_[a-z_]+:g1$/);assert.ok(effectGem.rewards.some(row=>row.id===gemOpened.rolls[0].id));
 await assert.rejects(()=>chests.openChest(account,'Ashlands','chest_request_02'),/invalid_chest_region/);
 await assert.rejects(()=>chests.openChest(account,'Sunscar','short'),/invalid_chest_request/);
 failOpenAfter=opens.length+2;
 const bulk=await chests.openBulk(account,'Sunscar',5);
 assert.equal(bulk.length,2,'a bulk open keeps the chests that settled before a failure');
 failOpenAfter=opens.length;
 await assert.rejects(()=>chests.openBulk(account,'Sunscar',2),/regional_chest_bank_full/);
 failOpenAfter=undefined;
 console.log('PASS Dungeon Shop: DB release gate, server-owned prices, regional chests and authenticated co-op route');
}
void run();
