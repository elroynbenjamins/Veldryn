/** Disposable PostgreSQL-compatible QA adapter. Uses only isolated review
 * tables, never public.online_game_states, and is not a trusted live writer.
 * The pool must be an independently provisioned disposable database. */
import type {ToolStoragePort,ToolStorageSnapshot,ToolSwapReceipt,ToolStorageTransaction} from './gathering-tool-storage-review';
import {activityLoadoutSnapshotDigest as digest} from './activity-loadout-reservation-review';
type QueryResult={rows:Record<string,unknown>[]};
type Connection={query:(sql:string,args?:readonly unknown[])=>Promise<QueryResult>;release:()=>void};
type Pool={connect:()=>Promise<Connection>};
const fail=(reason:string):never=>{throw Error('tool_sql_review_'+reason);};
const id=(x:unknown):x is string=>typeof x==='string'&&/^[A-Za-z0-9:_-]{1,180}$/.test(x);
function revision(value:unknown){
 const n=typeof value==='string'&&/^\d+$/.test(value)?Number(value):value;
 if(typeof n!=='number'||!Number.isSafeInteger(n)||n<0)return fail('invalid_revision');
 return n;
}
export function disposableToolStoragePort(pool:Pool,qaEnabled=false):ToolStoragePort{
 if(qaEnabled!==true||process.env.NODE_ENV==='production')fail('disabled');
 return {async transact<T>(accountId:string,fn:(tx:ToolStorageTransaction)=>Promise<T>):Promise<T>{
  if(process.env.NODE_ENV==='production'||!id(accountId)||typeof fn!=='function')return fail('invalid_scope');
  const db=await pool.connect();let open=false,finished=false;
  try{
   await db.query('BEGIN');open=true;
   // Account row lock serializes writers; reservation writers must take this
   // same lock. This is a fixture convention, not a production lock guarantee.
   const locked=await db.query('select account_id from tool_custody_qa.accounts where account_id=$1 for update',[accountId]);
   if(locked.rows.length!==1)fail('missing_account');
   const guard=()=>{if(!open||finished)fail('transaction_closed');};
   const read=async():Promise<ToolStorageSnapshot>=>{
    guard();
    const r=await db.query('select account_id,revision,owned_character_ids,state from tool_custody_qa.accounts where account_id=$1',[accountId]);
    const x=r.rows[0];
    if(r.rows.length!==1||x.account_id!==accountId||!Array.isArray(x.owned_character_ids)||!x.owned_character_ids.every(id))return fail('invalid_account_row');
    return {accountId,revision:revision(x.revision),ownedCharacterIds:[...x.owned_character_ids],state:structuredClone(x.state)};
   };
   const readReceipt=async(requestId:string):Promise<ToolSwapReceipt|null>=>{
    guard();if(!id(requestId))fail('invalid_request');
    const r=await db.query('select receipt from tool_custody_qa.receipts where account_id=$1 and request_id=$2',[accountId,requestId]);
    if(r.rows.length>1)fail('duplicate_receipt');
    return r.rows.length?structuredClone(r.rows[0].receipt) as ToolSwapReceipt:null;
   };
   const verifyIdleAndUnreserved=async(characterId:string,exactCopyIds:readonly string[])=>{
    guard();const snapshot=await read();
    if(!snapshot.ownedCharacterIds.includes(characterId)||!exactCopyIds.every(id))return false;
    const r=await db.query('select 1 from tool_custody_qa.reservations where account_id=$1 and (character_id=$2 or instance_id=any($3::text[])) limit 1',[accountId,characterId,[...exactCopyIds]]);
    return r.rows.length===0;
   };
   const compareAndSwap=async(expected:number,next:ToolStorageSnapshot,receipt:ToolSwapReceipt)=>{
    guard();const previous=await read();
    if(previous.revision!==expected||next.accountId!==accountId||next.revision!==expected+1||
      digest(next.ownedCharacterIds)!==digest(previous.ownedCharacterIds)||
      receipt.accountId!==accountId||receipt.revision!==next.revision||receipt.qaOnly!==true||
      !id(receipt.requestId)||receipt.sourceDigest!==digest(previous)||receipt.resultDigest!==digest(next))return false;
    const updated=await db.query('update tool_custody_qa.accounts set revision=$2,state=$3::jsonb where account_id=$1 and revision=$4 returning revision',[accountId,next.revision,JSON.stringify(next.state),expected]);
    if(updated.rows.length!==1)return false;
    // A duplicate or constraint fault throws; outer transaction rolls back
    // both state and receipt. There is deliberately no ON CONFLICT overwrite.
    await db.query('insert into tool_custody_qa.receipts(account_id,request_id,receipt) values($1,$2,$3::jsonb)',[accountId,receipt.requestId,JSON.stringify(receipt)]);
    return true;
   };
   const result=await fn({read,readReceipt,verifyIdleAndUnreserved,compareAndSwap});
   finished=true;
   await db.query('COMMIT');open=false;return result;
  }catch(error){if(open){try{await db.query('ROLLBACK');}catch{/* preserve original failure */}}throw error;}
  finally{finished=true;db.release();}
 }};
}
