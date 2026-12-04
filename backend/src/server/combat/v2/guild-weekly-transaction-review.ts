/** Unreleased transaction orchestration. The port must use one transaction
 * with account/week and shared-boss locks, an immutable receipt key, and
 * authoritative legacy reconciliation. No implementation here is a DB proof.
 */
import {enemyV2SnapshotDigest} from './enemy-engine-authority';
import {reserveGuildWeeklyReviewV2,settleGuildWeeklyReviewV2,validateGuildWeekReviewStateV2,type GuildWeekScopeV2,type GuildWeekReviewStateV2,type GuildAttemptReviewV2} from './guild-weekly-settlement-review';
export interface GuildWeekTransactionV2{
 readLocked():Promise<GuildWeekReviewStateV2>;
 /** Compare and replace only within this locked transaction; account quota,
  * shared HP, contribution, receipt changes must commit/rollback together. */
 writeLocked(expected:GuildWeekReviewStateV2,next:GuildWeekReviewStateV2):Promise<void>;
}
export interface GuildWeekStoreReviewV2{
 transact<T>(scope:GuildWeekScopeV2,fn:(tx:GuildWeekTransactionV2)=>Promise<T>):Promise<T>;
}
export type GuildWeekCommandReviewV2=
 |{kind:'reserve';requestId:string;combatDigest:string}
 |{kind:'settle';requestId:string;review:unknown}
 |{kind:'read';requestId:string};
export interface GuildWeekTransactionResultV2{
 readonly receipt:GuildAttemptReviewV2|null;readonly changed:boolean;
 readonly attemptsUsed:number;readonly bossRemainingHp:number;readonly contribution:number;
}
const fail=(reason:string):never=>{throw Error('guild_weekly_transaction_review_'+reason);};
const id=(v:unknown):v is string=>typeof v==='string'&&/^[A-Za-z0-9:_-]{1,128}$/.test(v);
const clone=<T>(value:T):T=>JSON.parse(JSON.stringify(value)) as T;
const equal=(a:unknown,b:unknown)=>enemyV2SnapshotDigest(a)===enemyV2SnapshotDigest(b);
export async function executeGuildWeekTransactionReviewV2(store:GuildWeekStoreReviewV2,scope:GuildWeekScopeV2,command:GuildWeekCommandReviewV2,qaEnabled=false):Promise<GuildWeekTransactionResultV2>{
 if(!qaEnabled||process.env.NODE_ENV==='production')fail('unreleased');
 if(!store||typeof store.transact!=='function'||!scope||![scope.accountId,scope.guildId,scope.encounterId,scope.weekKey].every(id)||!command||!id(command.requestId)||!['reserve','settle','read'].includes(command.kind))fail('invalid_scope_or_command');
 const fixedScope=clone(scope);
 // Detach request primitives; keep the exact private review object for provenance.
 const fixedCommand={...command};
 let calls=0,closed=false,expected:GuildWeekTransactionResultV2|undefined;
 const returned=await store.transact(clone(fixedScope),async tx=>{
  if(closed||++calls!==1||!tx||typeof tx.readLocked!=='function'||typeof tx.writeLocked!=='function')return fail('invalid_callback');
  const current=clone(await tx.readLocked());
  validateGuildWeekReviewStateV2(current);
  if(!equal(current.scope,fixedScope))fail('wrong_locked_scope');
  let next=current,receipt:GuildAttemptReviewV2|null=null,changed=false;
  if(fixedCommand.kind==='reserve'){
   const r=reserveGuildWeeklyReviewV2(current,{scope:fixedScope,requestId:fixedCommand.requestId,combatDigest:fixedCommand.combatDigest},true);
   next=r.state;receipt=r.receipt;changed=r.newlyReserved;
  }else if(fixedCommand.kind==='settle'){
   const r=settleGuildWeeklyReviewV2(current,fixedCommand.requestId,fixedCommand.review,true);
   next=r.state;receipt=r.receipt;changed=r.newlySettled;
  }else receipt=current.attempts.find(a=>a.requestId===fixedCommand.requestId)??null;
  if(changed){
   validateGuildWeekReviewStateV2(next);
   await tx.writeLocked(clone(current),clone(next));
   const readback=await tx.readLocked();
   validateGuildWeekReviewStateV2(readback);
   if(!equal(next,readback))fail('wrong_readback');
  }
  if(closed||calls!==1)fail('invalid_callback');
  expected=clone({receipt,changed,attemptsUsed:next.attemptsUsed,bossRemainingHp:next.bossRemainingHp,contribution:next.contribution});
  return clone(expected);
 }).finally(()=>{closed=true;});
 if(calls!==1||!expected||!equal(returned,expected))return fail('invalid_transaction_result');
 return clone(expected);
}
