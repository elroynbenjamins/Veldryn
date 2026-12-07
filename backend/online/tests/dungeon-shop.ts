import {strict as assert} from 'node:assert';
import {makeDungeonShopController} from '../dungeon-shop';
import {DUNGEON_SHOP_CATALOG_V1} from '../../src/server/expeditions/dungeon-shop-catalog-v1';
import {coopHandler} from '../coop';
import {GameplayError,type GameplayServices} from '../gameplay';

async function run(){
 const account='11111111-1111-4111-8111-111111111111';
 let shopEnabled=false,rpcCalls=0,purchaseCalls=0;
 const services:GameplayServices={
  authenticate:async token=>token==='valid'?account:null,
  rpc:async <T>(name:string,args:Record<string,unknown>):Promise<T>=>{
   rpcCalls++;
   assert.equal(args.p_account_id,account,'authenticated account always anchors SQL');
   if(name==='dungeon_shop_snapshot_server_v1')return {
    marks:1000,clearedRegions:['Sunscar'],ownedRewardIds:[],unlockedCraftingTiers:[1,2],purchasesThisUtcWeek:{},
    releasedPrices:{dshop_sunscar_chest:600,dshop_sunscar_icon:500,dshop_asterfall_chest:300},
    shopEnabled,
   } as T;
   if(name==='dungeon_shop_purchase_server_v1'){
    purchaseCalls++;
    if(!shopEnabled)throw new GameplayError('dungeon_shop_unreleased',403);
    return {status:'purchased',balance:400} as T;
   }
   if(name==='regional_chest_snapshot_server_v1')return {weekKey:'2026-11-09',ledger:{},inventory:{}} as T;
   throw new Error('Unexpected RPC '+name);
  },
  randomId:()=> 'sample-uuid',randomRoll:()=>0.5,
 };
 const controller=makeDungeonShopController(services);
 const disabled=await controller.snapshot(account,Date.UTC(2026,10,11));
 assert.equal(disabled.balance,1000);
 assert.equal(disabled.shopEnabled,false,'global DB gate must remain off');
 assert.equal(DUNGEON_SHOP_CATALOG_V1.filter(item=>item.grant.kind==='regional_chest').length,3,'three regional chest offers in catalogue');
 assert.equal(disabled.offers.length,DUNGEON_SHOP_CATALOG_V1.length);
 assert.ok(disabled.offers.every(item=>item.status==='unreleased'));
 assert.equal(disabled.nextUtcWeekReset,'2026-11-16T00:00:00.000Z');
 await assert.rejects(()=>controller.purchase(account,'dshop_sunscar_icon','test_request_01'),/dungeon_shop_unreleased/);
 shopEnabled=true;
 const released=await controller.snapshot(account);
 assert.equal(released.shopEnabled,true);
 assert.equal(released.offers.filter(o=>o.status==='eligible').length,2);
 assert.equal(released.offers.find(o=>o.id==='dshop_sunscar_chest')?.marks,600);
 assert.equal(released.offers.find(o=>o.id==='dshop_asterfall_pet')?.status,'unreleased');
 assert.equal(released.offers.find(o=>o.id==='dshop_asterfall_chest')?.status,'region_locked');
 for(const region of ['Asterfall','Sunscar','Frostmarch']){
  assert.equal(released.offers.filter(item=>item.region===region).length,5);
 }
 await assert.rejects(()=>controller.purchase(account,'dshop_asterfall_chest','test_request_01'),/use_chest_endpoint/);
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
 console.log('PASS Dungeon Shop: DB release gate, server-owned prices, regional chests and authenticated co-op route');
}
void run();
