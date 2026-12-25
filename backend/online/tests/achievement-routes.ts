import {strict as assert} from 'node:assert';
import {coopHandler} from '../coop';
import {GameplayError,type GameplayServices} from '../gameplay';
async function run(){
 const calls:Array<{name:string,args:Record<string,unknown>}>=[];
 const services:GameplayServices={authenticate:async token=>token==='valid'?'account-a':null,rpc:async<T>(name:string,args:Record<string,unknown>):Promise<T>=>{calls.push({name,args});if(args.p_achievement_id==='receipt_delver_5')throw new GameplayError('ACHIEVEMENT_INCOMPLETE');return {entries:[],score:0,claimedCount:0,showcaseIds:[]} as T;},randomId:()=> 'rng',randomRoll:()=>0.5};
 const request=(suffix:string,method='GET',body?:unknown,auth='valid')=>new Request('https://x/functions/v1/coop/achievements'+suffix,{method,headers:{authorization:'Bearer '+auth},...(body!==undefined?{body:JSON.stringify(body)}:{})});
 assert.equal((await coopHandler(services)(request(''))).status,404);assert.equal(calls.length,0);
 const route=coopHandler({...services,achievementReceiptsEnabled:true});
 assert.equal((await route(request('','GET',undefined,'bad'))).status,401);assert.equal(calls.length,0);
 assert.equal((await route(request(''))).status,200);assert.equal(calls.pop()?.name,'achievement_snapshot_receipts_v2');
 assert.equal((await route(request('/receipt_delver_1/claim','POST',{requestId:'request-01',accountId:'foreign'}))).status,400);assert.equal(calls.length,0);
 assert.equal((await route(request('/receipt_delver_1/claim','POST',{requestId:'request-01'}))).status,200);
 assert.equal(calls[0].name,'achievement_claim_receipt_v2');assert.equal(calls[0].args.p_account_id,'account-a');calls.length=0;
 assert.equal((await route(request('/receipt_delver_5/claim','POST',{requestId:'request-02'}))).status,409);
 assert.equal((await route(request('/showcase','POST',{requestId:'request-03',achievementIds:['receipt_delver_1']}))).status,200);
 assert.equal(calls.at(-1)?.name,'achievement_showcase_receipts_v2');
 assert.equal((await route(request('/showcase','GET'))).status,405);
 assert.equal((await route(request('?accountId=foreign'))).status,400);
 console.log('PASS real co-op achievement route gate, auth scope, strict methods, mutation payload and error handling');
}
void run();
