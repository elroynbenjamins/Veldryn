import assert from 'node:assert/strict';
import {createHiddenMarketHandler} from '../market-auth-boundary';
import {executeMarketReceiptReview,reviewMarketReceiptResolution,type PendingMarketReceiptReview,type MarketReceiptReviewServices} from '../market-receipt-recovery-review';
const actor='10000000-0000-4000-8000-000000000001',foreign='10000000-0000-4000-8000-000000000002';
const key='request-key-1',receiptId='20000000-0000-4000-8000-000000000001';
let row:unknown={actorAccountId:actor,requestKey:key,status:'committed',operation:'buy',revision:4,receiptId,privateMint:{secret:true}};
let reads=0,auths=0,allow:unknown=true,throws=false;
const services:MarketReceiptReviewServices={
 authenticate:async token=>{auths++;return token==='valid'?actor:null;},
 allowReceiptRead:async a=>{assert.equal(a,actor);return allow as boolean;},
 readCommittedReceipt:async(a,k)=>{reads++;assert.equal(a,actor);assert.equal(k,key);if(throws)throw Error('private SQL failure');return row;}
};
const req=(body:unknown={requestKey:key},token='valid',action='receipt_status')=>new Request('https://example.invalid/gameplay?view=market&action='+action,{method:'POST',headers:{authorization:'Bearer '+token,'content-type':'application/json'},body:JSON.stringify(body)});
async function main(){
 assert.equal((await createHiddenMarketHandler(services)(req())).status,404);assert.equal(auths,0);
 const good=await executeMarketReceiptReview(req(),services);
 assert.equal(good.status,200);assert.equal(good.headers.get('Cache-Control'),'private, no-store');
 assert.deepEqual(await good.json(),{status:'committed',requestKey:key,operation:'buy',revision:4,receiptId});
 row=null;assert.deepEqual(await (await executeMarketReceiptReview(req(),services)).json(),{status:'unknown',requestKey:key});
 for(const bad of [
  {actorAccountId:foreign,requestKey:key,status:'committed',operation:'buy',revision:4,receiptId},
  {actorAccountId:actor,requestKey:'other-key',status:'committed',operation:'buy',revision:4,receiptId},
  {actorAccountId:actor,requestKey:key,status:'pending',operation:'buy',revision:4,receiptId},
  {actorAccountId:actor,requestKey:key,status:'committed',operation:'buy',revision:4,receiptId:'bad'},
  {actorAccountId:actor,requestKey:key,status:'committed',operation:['buy'],revision:4,receiptId},
  {actorAccountId:actor,requestKey:key,status:'committed',operation:'buy',revision:-1,receiptId},
  {actorAccountId:actor,requestKey:key,status:'committed',operation:'buy',revision:Number.MAX_SAFE_INTEGER+1,receiptId},
  Object.create({actorAccountId:actor,requestKey:key,status:'committed',operation:'buy',revision:4,receiptId}),
  {requestKey:key,status:'committed',operation:'buy',revision:4,receiptId},
 ]){
  row=bad;assert.equal((await executeMarketReceiptReview(req(),services)).status,503);
 }
 const before=reads;
 assert.equal((await executeMarketReceiptReview(req({requestKey:key,actorAccountId:foreign}),services)).status,400);
 assert.equal((await executeMarketReceiptReview(req({requestKey:key},'invalid'),services)).status,401);
 assert.equal((await executeMarketReceiptReview(req({offerId:receiptId,requestKey:key},'valid','cancel'),services)).status,404);
 allow=false;assert.equal((await executeMarketReceiptReview(req(),services)).status,429);
 allow='true';assert.equal((await executeMarketReceiptReview(req(),services)).status,429);
 assert.equal(reads,before);
 allow=true;throws=true;const failure=await executeMarketReceiptReview(req(),services);
 assert.equal(failure.status,503);assert.deepEqual(await failure.json(),{error:'market_unavailable'});

 const journal:PendingMarketReceiptReview={accountId:actor,requestKey:key,operation:'buy'};
 const committed={status:'committed',requestKey:key,operation:'buy',revision:4,receiptId};
 const frozen=JSON.stringify(journal);
 const cases:Array<[string|null,PendingMarketReceiptReview,unknown,string]>=[
  [actor,journal,committed,'committed_refresh_state_and_inbox'],
  [actor,journal,{status:'unknown',requestKey:key},'unknown_keep_pending'],
  [actor,journal,{error:'market_unavailable'},'unavailable_keep_pending'],
  [actor,journal,{error:'rate_limited'},'unavailable_keep_pending'],
  [actor,journal,null,'unavailable_keep_pending'],
  [actor,journal,{...committed,requestKey:'other-key'},'unavailable_keep_pending'],
  [actor,journal,{...committed,operation:'claim'},'unavailable_keep_pending'],
  [actor,journal,{...committed,revision:-1},'unavailable_keep_pending'],
  [actor,journal,{...committed,receiptId:'bad'},'unavailable_keep_pending'],
  [actor,journal,{...committed,actorAccountId:actor},'unavailable_keep_pending'],
  [actor,journal,{...committed,gold:1000},'unavailable_keep_pending'],
  [actor,journal,{status:'unknown',requestKey:key,operation:'buy'},'unavailable_keep_pending'],
  [actor,journal,Object.create(committed),'unavailable_keep_pending'],
  [foreign,journal,committed,'account_mismatch'],
  [null,journal,committed,'account_mismatch'],
  [actor,{...journal,requestKey:'x'},committed,'unavailable_keep_pending'],
 ];
 for(const [account,pending,body,expected] of cases)
  assert.equal(reviewMarketReceiptResolution(account,pending,body),expected);
 for(const operation of ['publish','buy','cancel','claim'] as const){
  assert.equal(reviewMarketReceiptResolution(actor,{...journal,operation},{...committed,operation}),'committed_refresh_state_and_inbox');
 }
 assert.equal(JSON.stringify(journal),frozen);
 assert.equal(reviewMarketReceiptResolution(actor,journal,committed),'committed_refresh_state_and_inbox','repeat read never applies a write');
 console.log('PASS: hidden receipt recovery account scope, unknown status, projection, throttling and no write');
}
void main().catch(error=>{console.error(error);process.exitCode=1;});
