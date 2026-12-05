import {bindAuthenticatedMarketRequest,MarketRequestError,type MarketAuthServices} from './market-auth-boundary';
/** Unmounted read-only receipt adapter. Only an independently authenticated,
 * account-scoped durable ledger may implement the port. No actual RPC, writes,
 * route or permission is introduced. Not-found means unknown, not failed. */
export interface MarketReceiptReviewServices extends MarketAuthServices{
 allowReceiptRead(accountId:string):Promise<boolean>;
 readCommittedReceipt(accountId:string,requestKey:string):Promise<unknown>;
}
const headers={'Content-Type':'application/json','Cache-Control':'private, no-store','Vary':'Authorization','X-Content-Type-Options':'nosniff'};
const response=(body:unknown,status=200)=>new Response(JSON.stringify(body),{status,headers});
const obj=(x:unknown):x is Record<string,unknown>=>!!x&&typeof x==='object'&&!Array.isArray(x)&&Object.getPrototypeOf(x)===Object.prototype;
const ownFields=(row:Record<string,unknown>,fields:readonly string[])=>fields.every(field=>Object.prototype.hasOwnProperty.call(row,field));
const operations=['publish','buy','cancel','claim'] as const;
type ReceiptOperation=typeof operations[number];
const isOperation=(x:unknown):x is ReceiptOperation=>typeof x==='string'&&(operations as readonly string[]).includes(x);
const requestKeyPattern=/^[A-Za-z0-9_-]{8,128}$/;
const safe=(x:unknown)=>typeof x==='number'&&Number.isSafeInteger(x)&&x>=0;
const uuid=/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
export async function executeMarketReceiptReview(request:Request,services:MarketReceiptReviewServices):Promise<Response>{
 try{
  const {actorAccountId,operation}=await bindAuthenticatedMarketRequest(request,services);
  if(operation.kind!=='receipt_status')return response({error:'not_found'},404);
  if(await services.allowReceiptRead(actorAccountId)!==true)return response({error:'rate_limited'},429);
  const row=await services.readCommittedReceipt(actorAccountId,operation.requestKey);
  if(row===null)return response({status:'unknown',requestKey:operation.requestKey});
  if(!obj(row)||!ownFields(row,['actorAccountId','requestKey','status','operation','revision','receiptId'])||row.actorAccountId!==actorAccountId||row.requestKey!==operation.requestKey||
     row.status!=='committed'||!isOperation(row.operation)||
     !safe(row.revision)||typeof row.receiptId!=='string'||!uuid.test(row.receiptId))
   return response({error:'market_unavailable'},503);
  // Never expose arbitrary payload, account IDs, SQL errors or private mint.
  return response({status:'committed',requestKey:operation.requestKey,operation:row.operation,
   revision:row.revision,receiptId:row.receiptId});
 }catch(error){
  if(error instanceof MarketRequestError)return response({error:error.code},error.status);
  return response({error:'market_unavailable'},503);
 }
}

/** A local pending-command journal is not settlement authority. This pure
 * reconciliation decision never reissues a write, applies Gold/items, or
 * replaces local state with a historical receipt revision. After a match,
 * fetch authoritative state AND Inbox through their independent read paths.
 * A new account/session must not resolve another account's pending journal.
 */
export interface PendingMarketReceiptReview {
 accountId:string;
 requestKey:string;
 operation:ReceiptOperation;
}
export type MarketRecoveryDecision='account_mismatch'|'unknown_keep_pending'|'unavailable_keep_pending'|'committed_refresh_state_and_inbox';
export function reviewMarketReceiptResolution(
 currentAccountId:string|null,pending:PendingMarketReceiptReview,body:unknown,
):MarketRecoveryDecision{
 if(typeof currentAccountId!=='string'||!uuid.test(currentAccountId)||!pending||
    pending.accountId!==currentAccountId)return 'account_mismatch';
 if(typeof pending.requestKey!=='string'||!requestKeyPattern.test(pending.requestKey)||!isOperation(pending.operation)||
    !obj(body)||!ownFields(body,['status','requestKey'])||body.requestKey!==pending.requestKey)return 'unavailable_keep_pending';
 if(body.status==='unknown'&&Object.keys(body).length===2)return 'unknown_keep_pending';
 if(body.status!=='committed'||!ownFields(body,['operation','revision','receiptId'])||
    Object.keys(body).length!==5||body.operation!==pending.operation||!safe(body.revision)||
    typeof body.receiptId!=='string'||!uuid.test(body.receiptId))return 'unavailable_keep_pending';
 return 'committed_refresh_state_and_inbox';
}
