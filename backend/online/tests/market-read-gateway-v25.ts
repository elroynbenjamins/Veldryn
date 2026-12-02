import assert from 'node:assert/strict';
import {
  MARKET_EDGE_TRANSPORT_RELEASED,
  createHiddenMarketHandler,
} from '../market-auth-boundary';
import {
  executeAuthenticatedMarketReadV25,
  type MarketBrowseOperation,
  type MarketReadServices,
} from '../market-read-gateway-v25';

const owner='10000000-0000-4000-8000-000000000001';
const stranger='10000000-0000-4000-8000-000000000002';
let authCalls=0,readCalls=0,limitCalls=0;
let inboxActor:string|null=null;
let browsed:MarketBrowseOperation|null=null;
let throttle=false,unavailable=false;
let browseOverride:unknown=undefined,inboxOverride:unknown=undefined;
const services:MarketReadServices={
  authenticate:async token=>{
    authCalls++;
    return token==='owner-token'?owner:token==='stranger-token'?stranger:null;
  },
  allowRead:async(actor,kind)=>{
    limitCalls++;
    assert([owner,stranger].includes(actor));
    assert(['inbox','browse'].includes(kind));
    return !throttle;
  },
  readBrowse:async filters=>{
    readCalls++;browsed=filters;
    if(unavailable)throw new Error('private SQL stack / secret failure');
    if(browseOverride!==undefined)return browseOverride;
    return {
      total:2,offset:filters.offset,limit:filters.limit,hasMore:false,
      entries:[{
        offerId:'20000000-0000-4000-8000-000000000001',
        sourceKind:'resale',itemId:'IRON_SWORD',assetKind:'equipment',
        quantity:1,unitGold:125,totalGold:125,
        sellerAccountId:stranger,secretReceipt:{sourceHoldId:'never-expose'},
      }],
      sellerAccountId:stranger,privateDebug:'never-expose',
    };
  },
  readInbox:async(actor,history,offset)=>{
    readCalls++;inboxActor=actor;
    assert.equal(history,true);assert.equal(offset,0);
    if(unavailable)throw new Error('private table name leak');
    if(inboxOverride!==undefined)return inboxOverride;
    return {
      entries:[{id:'purchase:entry',kind:'purchased',itemId:'IRON_SWORD',
        assetKind:'equipment',quantity:1,goldChange:-125,status:'claimed',
        createdAt:'2026-11-15T10:00:00Z',
        privateReceipt:{sellerAccountId:stranger},ownerAccountId:stranger}],
      pendingCount:1,total:1,ownerAccountId:actor,
    };
  },
};
const base='https://example.invalid/functions/v1/gameplay?view=market';
const request=(suffix:string,token='owner-token',method:'GET'|'POST'='GET',body?:unknown)=>
  new Request(base+'&'+suffix,{method,
    headers:{authorization:'Bearer '+token,'Content-Type':'application/json'},
    ...(method==='POST'?{body:JSON.stringify(body)}:{})});
const run=async(req:Request)=>executeAuthenticatedMarketReadV25(req,services);

async function main(){
  assert.equal(MARKET_EDGE_TRANSPORT_RELEASED,false);
  const hidden=createHiddenMarketHandler(services);
  assert.equal((await hidden(request('action=browse'))).status,404);
  assert.equal(authCalls,0,'production release gate must not authenticate');

  const browse=await run(request(
    'action=browse&kind=equipment&itemId=IRON_SWORD&sort=price_desc'
    +'&minGold=100&maxGold=200&limit=2&offset=1'));
  assert.equal(browse.status,200);
  assert.equal(browse.headers.get('Vary'),'Authorization');
  assert.equal(browse.headers.get('Cache-Control'),'private, no-store');
  assert.deepEqual(browsed,{
    kind:'browse',assetKind:'equipment',itemId:'IRON_SWORD',
    search:null,sort:'price_desc',minTotalGold:100,maxTotalGold:200,
    limit:2,offset:1,
  });
  const browseBody=await browse.json();
  assert.deepEqual(Object.keys(browseBody).sort(),
    ['entries','total','offset','limit','hasMore'].sort());
  assert.equal(browseBody.entries[0].sellerAccountId,undefined);
  assert.equal(browseBody.entries[0].secretReceipt,undefined);
  assert.equal(browseBody.privateDebug,undefined);
  assert.equal(browseBody.entries[0].unitGold,125);

  const inbox=await run(request('action=inbox&history=true','stranger-token'));
  assert.equal(inbox.status,200);
  assert.equal(inboxActor,stranger,'the Inbox actor must be derived from Auth');
  const inboxBody=await inbox.json();
  assert.equal(inboxBody.entries.length,1);
  assert.equal(inboxBody.entries[0].ownerAccountId,undefined);
  assert.equal(inboxBody.entries[0].privateReceipt,undefined);
  assert.equal(inboxBody.ownerAccountId,undefined);
  assert.equal(inboxBody.pendingCount,1);

  const before=readCalls;
  for(const suffix of [
    'action=browse&sellerAccountId='+owner,
    'action=browse&accountId='+owner,
    'action=inbox&accountId='+owner,
    'action=browse&minGold=200&maxGold=100',
    'action=browse&limit=51',
    'action=browse&offset=1001',
    'action=browse&kind=gem',
    'action=browse&sort=invalid',
    'action=browse&itemId=!',
    'action=browse&search=%3Cscript%3E',
    'action=browse&limit=2&limit=3',
  ]){
    const invalid=await run(request(suffix));
    assert.equal(invalid.status,400,suffix);
  }
  assert.equal(readCalls,before,'invalid input must not reach a database');
  assert.equal((await run(request('action=browse','bad-token'))).status,401);
  assert.equal((await run(new Request(base+'&action=browse'))).status,401);

  const unsupported=await run(request('action=cancel','owner-token','POST',{
    offerId:'20000000-0000-4000-8000-000000000001',
    requestKey:'cancel-only-123',
  }));
  assert.equal(unsupported.status,404,'no writer is reachable through read adapter');
  assert.equal(readCalls,before);

  throttle=true;
  const throttled=await run(request('action=browse'));
  assert.equal(throttled.status,429);
  assert.equal(readCalls,before,'throttled request must not read DB');
  throttle=false;


  const validRow=browseBody.entries[0];
  const validPage={entries:[validRow],total:1,offset:0,limit:25,hasMore:false};
  for(const bad of [
    {...validPage,hasMore:true},
    {...validPage,total:2},
    {...validPage,entries:[validRow,validRow],total:2},
    {...validPage,entries:[{...validRow,quantity:2,totalGold:250}]},
    {...validPage,entries:[{...validRow,totalGold:124}]},
    {...validPage,entries:[{...validRow,offerId:'bad'}]},
    {...validPage,entries:[{...validRow,unitGold:-1,totalGold:-1}]},
    {...validPage,entries:[{...validRow,sourceKind:'fake'}]},
    {...validPage,entries:[Object.create(validRow)]},
  ]){
    browseOverride=bad;
    assert.equal((await run(request('action=browse'))).status,503);
  }
  browseOverride=validPage;
  assert.equal((await run(request('action=browse&kind=resource'))).status,503);
  assert.equal((await run(request('action=browse&itemId=OTHER'))).status,503);
  assert.equal((await run(request('action=browse&maxGold=100'))).status,503);
  assert.equal((await run(request('action=browse'))).status,200);
  browseOverride={entries:[],total:1,offset:3,limit:25,hasMore:false};
  assert.equal((await run(request('action=browse&offset=3'))).status,200);
  browseOverride=undefined;
  const validInbox={entries:[inboxBody.entries[0]],total:1,pendingCount:1};
  for(const bad of [
    {...validInbox,total:2},
    {...validInbox,entries:[validInbox.entries[0],validInbox.entries[0]],total:2},
    {...validInbox,entries:[{...validInbox.entries[0],status:'ready'}]},
    {...validInbox,entries:[{...validInbox.entries[0],goldChange:125}]},
    {...validInbox,entries:[{...validInbox.entries[0],quantity:0}]},
    {...validInbox,entries:[{...validInbox.entries[0],deliveryId:'bad'}]},
  ]){
    inboxOverride=bad;
    assert.equal((await run(request('action=inbox&history=true'))).status,503);
  }
  inboxOverride=validInbox;
  assert.equal((await run(request('action=inbox&history=true'))).status,200);
  inboxOverride=undefined;
  assert.equal((await run(request('action=my_offers'))).status,404);
  const listing={offerId:'fixture-ore',assetKind:'resource',itemId:'ORE',initialQuantity:100,
    remainingQuantity:70,unitGold:2,expiresAt:604900,status:'active',canCancel:true,marketAuthorized:false};
  const page={entries:[listing],activeCount:1,total:1,offset:0,marketAuthorized:false};
  let listingPage:unknown=page;
  const listingServices:MarketReadServices={...services,
    allowRead:async(actor,kind)=>actor===stranger&&kind==='my_offers',
    readMyOffers:async(actor,history,offset)=>{
      assert.equal(actor,stranger);assert.equal(offset,0);assert.equal(history,false);
      return listingPage;
    },
  };
  const offers=()=>executeAuthenticatedMarketReadV25(request('action=my_offers','stranger-token'),listingServices);
  const offerResponse=await offers();
  assert.equal(offerResponse.status,200);
  const offerBody=await offerResponse.json();
  assert.equal(offerBody.entries[0].remainingQuantity,70);
  assert.equal(offerBody.entries[0].canCancel,false,'review must not authorize cancellation');
  assert.equal(offerBody.marketAuthorized,false);
  for(const bad of [
    {...page,marketAuthorized:true},
    {...page,activeCount:2},
    {...page,offset:1},
    {...page,entries:[{...listing,remainingQuantity:101}]},
    {...page,entries:[{...listing,status:'sold'}]},
    {...page,entries:[{...listing,marketAuthorized:true}]},
    {...page,entries:[listing,listing],total:2,activeCount:2},
  ]){
    listingPage=bad;
    assert.equal((await offers()).status,503);
  }
  listingPage={...page,entries:[{...listing,status:'expiry_pending',canCancel:false,ownerAccountId:owner}]};
  const expiry=await offers();
  assert.equal(expiry.status,200);
  assert.equal((await expiry.json()).entries[0].ownerAccountId,undefined);
  assert.equal((await executeAuthenticatedMarketReadV25(request('action=my_offers'),listingServices)).status,429);
  unavailable=true;
  const failed=await run(request('action=browse'));
  assert.equal(failed.status,503);
  assert.deepEqual(await failed.json(),{error:'market_unavailable'});
  assert(readCalls>before);
  assert(limitCalls>=3);
  console.log('PASS: Market V25 authenticated read gateway projects only public fields; no write, spoofing, bypass or schema leaks');
}
void main().catch(error=>{console.error(error);process.exitCode=1;});
