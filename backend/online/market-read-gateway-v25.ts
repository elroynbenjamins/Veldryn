import {
  bindAuthenticatedMarketRequest,
  MarketRequestError,
  type MarketAuthServices,
  type MarketOperation,
} from './market-auth-boundary';

/**
 * V25 internal READ-only adapter for private V24 Market projections.
 *
 * Not mounted by edge.ts or generated functions. This is deliberately NOT a
 * public RPC: the V24 SECURITY INVOKER SQL functions remain REVOKED, the
 * trading/snapshot gates remain false, and no service-role permission changes
 * are made here. A later reviewed, account-bound server SQL bridge and durable
 * rate limiter are required before this may be exposed.
 */
export type MarketBrowseOperation=Extract<MarketOperation,{kind:'browse'}>;
export interface MarketReadServices extends MarketAuthServices{
  /** Must read only private.market_browse_combined_v24 after a safe SQL bridge. */
  readBrowse(filters:MarketBrowseOperation):Promise<unknown>;
  /** MUST scope private.market_inbox_unified_v24 to this verified actor. */
  readInbox(actorAccountId:string,history:boolean,offset:number):Promise<unknown>;
  /** Optional future account-scoped listings port. V26 SQL facade does not implement it. */
  readMyOffers?(actorAccountId:string,history:boolean,offset:number):Promise<unknown>;
  /** Future production implementation must use an authoritative rate limiter. */
  allowRead(actorAccountId:string,kind:'browse'|'inbox'|'my_offers'):Promise<boolean>;
}

const headers={
  'Content-Type':'application/json',
  'Cache-Control':'private, no-store',
  'Vary':'Authorization',
  'X-Content-Type-Options':'nosniff',
};
const response=(value:unknown,status=200)=>new Response(JSON.stringify(value),{status,headers});
const record=(value:unknown):value is Record<string,unknown>=>
  !!value&&typeof value==='object'&&!Array.isArray(value)&&Object.getPrototypeOf(value)===Object.prototype;
const count=(value:unknown,max:number):value is number=>
  typeof value==='number'&&Number.isSafeInteger(value)&&value>=0&&value<=max;
const browseFields=[
  'offerId','sourceKind','resaleId','itemId','assetKind','quantity','unitGold',
  'totalGold','createdAt','expiresAt','minimumGold','maximumGold','rarity',
  'quality','enhancementRank','statGemId','effectGemId',
  'statGemRollPercent','effectGemRollPercent',
] as const;
const inboxFields=[
  'id','kind','deliveryId','itemId','assetKind','quantity','goldChange',
  'status','createdAt','claimedAt',
] as const;
const project=(value:unknown,fields:readonly string[]):Record<string,unknown>=>{
  if(!record(value))throw new Error('invalid_projection');
  const projected:Record<string,unknown>={};
  for(const key of fields){
    if(!Object.prototype.hasOwnProperty.call(value,key))continue;
    const field=value[key];
    // Private references, nested custody records and raw receipt objects must
    // NEVER leak even if a SQL projection changes unexpectedly.
    if(field!==null&&typeof field!=='string'&&typeof field!=='number'
      &&typeof field!=='boolean')throw new Error('invalid_projection');
    if(typeof field==='number'&&!Number.isSafeInteger(field))throw new Error('invalid_projection');
    projected[key]=field;
  }
  return projected;
};
const uuid=/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const sku=(x:unknown):x is string=>typeof x==='string'&&/^[A-Za-z0-9_:-]{1,180}$/.test(x);
const positive=(x:unknown,max:number):x is number=>count(x,max)&&x>0;
const pageSize=(total:number,offset:number,limit:number)=>Math.min(limit,Math.max(0,total-offset));
const fail=():never=>{throw new Error('invalid_projection');};
function safeBrowse(value:unknown,filters:MarketBrowseOperation){
  if(!record(value)||!Array.isArray(value.entries)
    ||!count(value.total,Number.MAX_SAFE_INTEGER)
    ||!count(value.offset,1000)||!positive(value.limit,50)
    ||value.offset!==filters.offset||value.limit!==filters.limit
    ||value.entries.length!==pageSize(value.total,value.offset,value.limit)
    ||value.hasMore!==(value.total>value.offset+value.limit))return fail();
  const ids=new Set<string>();
  const entries=value.entries.map(raw=>{
    const row=project(raw,browseFields);
    const {offerId,sourceKind,itemId,assetKind,quantity,unitGold,totalGold}=row;
    if(typeof offerId!=='string'||!uuid.test(offerId)
      ||(sourceKind!=='original'&&sourceKind!=='resale')
      ||!sku(itemId)||(assetKind!=='equipment'&&assetKind!=='resource')
      ||(filters.assetKind!=='all'&&assetKind!==filters.assetKind)
      ||(filters.itemId!==null&&itemId!==filters.itemId)
      ||!positive(quantity,2147483647)||!positive(unitGold,1000000000000)
      ||!positive(totalGold,1000000000000000)||quantity*unitGold!==totalGold
      ||(assetKind==='equipment'&&quantity!==1)
      ||(sourceKind==='resale'&&assetKind!=='equipment')
      ||(row.resaleId!==undefined&&row.resaleId!==(sourceKind==='resale'?offerId:null))
      ||(filters.minTotalGold!==null&&totalGold<filters.minTotalGold)
      ||(filters.maxTotalGold!==null&&totalGold>filters.maxTotalGold))return fail();
    const identity=sourceKind+':'+offerId;
    if(ids.has(identity))return fail();
    ids.add(identity);
    return row;
  });
  return {entries,total:value.total,offset:value.offset,limit:value.limit,hasMore:value.hasMore};
}
function safeInbox(value:unknown,history:boolean,offset:number){
  if(!record(value)||!Array.isArray(value.entries)
    ||!count(value.pendingCount,Number.MAX_SAFE_INTEGER)
    ||!count(value.total,Number.MAX_SAFE_INTEGER)
    ||value.entries.length!==pageSize(value.total,offset,40)
    ||(!history&&value.pendingCount>value.total))return fail();
  const ids=new Set<string>();
  const entries=value.entries.map(raw=>{
    const row=project(raw,inboxFields);
    const {id,kind,itemId,assetKind,quantity,goldChange,status}=row;
    if(typeof id!=='string'||!/^[A-Za-z0-9_:-]{1,200}$/.test(id)||ids.has(id)
      ||!sku(itemId)||!['resource','equipment','gem'].includes(String(assetKind))
      ||!positive(quantity,2147483647)||(assetKind==='equipment'&&quantity!==1)
      ||typeof goldChange!=='number'||!Number.isSafeInteger(goldChange)||Math.abs(goldChange)>1000000000000000
      ||!((kind==='purchased'&&goldChange<0&&(status==='ready'||status==='claimed'))
        ||(kind==='returned'&&goldChange===0&&(status==='ready'||status==='claimed'))
        ||(kind==='sold'&&goldChange>=0&&status==='credited')
        ||(kind==='listed'&&goldChange===0&&status==='listed'))
      ||history!==(status==='claimed'||status==='credited'))return fail();
    if(row.deliveryId!==undefined&&row.deliveryId!==null&&(typeof row.deliveryId!=='string'||!uuid.test(row.deliveryId)))return fail();
    ids.add(id);
    return row;
  });
  if(entries.filter(row=>row.status==='ready').length>value.pendingCount)return fail();
  return {entries,pendingCount:value.pendingCount,total:value.total};
}

// Source-shaped projection for the disposable listing lifecycle. No SQL
// implementation is attached here; absence of the optional port stays 404.
const listingFields=['offerId','assetKind','itemId','initialQuantity','remainingQuantity',
  'unitGold','expiresAt','status','canCancel'] as const;
function safeMyOffers(value:unknown,history:boolean,offset:number){
  if(!record(value)||!Array.isArray(value.entries)
    ||!count(value.total,Number.MAX_SAFE_INTEGER)||!count(value.activeCount,20)
    ||value.offset!==offset||value.marketAuthorized!==false
    ||value.entries.length!==pageSize(value.total,offset,40)
    ||(!history&&value.activeCount!==value.total))return fail();
  const ids=new Set<string>();
  const entries=value.entries.map(raw=>{
    if(!record(raw)||raw.marketAuthorized!==false)return fail();
    const row=project(raw,listingFields);
    const {offerId,assetKind,itemId,initialQuantity,remainingQuantity,unitGold,expiresAt,status,canCancel}=row;
    if(typeof offerId!=='string'||!/^[A-Za-z0-9_:-]{1,180}$/.test(offerId)
      ||(assetKind!=='resource'&&assetKind!=='equipment')||!sku(itemId)
      ||!positive(initialQuantity,2147483647)||!count(remainingQuantity,initialQuantity)
      ||!positive(unitGold,1000000000000)||!count(expiresAt,Number.MAX_SAFE_INTEGER)
      ||typeof status!=='string'||!['active','expiry_pending','sold','cancelled','expired'].includes(status)
      ||(assetKind==='equipment'&&initialQuantity!==1)
      ||history===(status==='active'||status==='expiry_pending')
      ||((status==='active'||status==='expiry_pending')&&remainingQuantity===0)
      ||(status==='sold'&&remainingQuantity!==0)||canCancel!==(status==='active'))return fail();
    const identity=assetKind+':'+offerId;
    if(ids.has(identity))return fail();
    ids.add(identity);
    return {...row,canCancel:false,marketAuthorized:false};
  });
  return {entries,activeCount:value.activeCount,total:value.total,offset,marketAuthorized:false};
}

/** Internal, testable only. Callers cannot pass accountId, arbitrary RPC names,
 * SQL text, write operations, or a seller's identity. Unreleased routes still
 * return 404 through createHiddenMarketHandler and never call this function.
 */
export async function executeAuthenticatedMarketReadV25(
  request:Request,services:MarketReadServices,
):Promise<Response>{
  try{
    const bound=await bindAuthenticatedMarketRequest(request,services);
    const operation=bound.operation;
    if(operation.kind!=='browse'&&operation.kind!=='inbox'&&operation.kind!=='my_offers')
      return response({error:'not_found'},404);
    if(operation.kind==='my_offers'&&!services.readMyOffers)return response({error:'not_found'},404);
    if(await services.allowRead(bound.actorAccountId,operation.kind)!==true)
      return response({error:'rate_limited'},429);
    if(operation.kind==='browse')
      return response(safeBrowse(await services.readBrowse(operation),operation));
    if(operation.kind==='my_offers'){
      if(!services.readMyOffers)return response({error:'not_found'},404);
      return response(safeMyOffers(await services.readMyOffers(bound.actorAccountId,operation.history,operation.offset),operation.history,operation.offset));
    }
    return response(safeInbox(await services.readInbox(
      bound.actorAccountId,operation.history,operation.offset,
    ),operation.history,operation.offset));
  }catch(error){
    if(error instanceof MarketRequestError)return response({error:error.code},error.status);
    // Never return a SQL error message, schema detail, or private custody data.
    return response({error:'market_unavailable'},503);
  }
}
