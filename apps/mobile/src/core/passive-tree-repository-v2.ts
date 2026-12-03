/** Hidden client controller. Transport must use a verified session and private QA endpoint.
 * Persist an exact command before sending. Never silently retry with a new ID. */
import type {PassiveTreeUiV2,PassiveTreeCommandV2} from '../components/PassiveTreeV2Modal';
import type {DurablePendingStore} from './session-pending-store';
export type PendingPassiveCommandV2=PassiveTreeCommandV2&{requestId:string};
export type ScopedPassivePendingV2={accountId:string;command:PendingPassiveCommandV2};
export type PassiveTreeReplyV2={ok:true;tree:PassiveTreeUiV2;receiptRevision?:number}|{ok:false;error:string;definitive:boolean};
export type PassiveTreeTransportV2={read(characterId:string):Promise<PassiveTreeReplyV2>;send(command:PendingPassiveCommandV2):Promise<PassiveTreeReplyV2>};
export class PassiveTreeRequestErrorV2 extends Error{
 readonly definitive:boolean;
 constructor(message:string,definitive:boolean){super(message);this.definitive=definitive;}
}
export class PassiveTreeRepositoryV2{
 snapshot:PassiveTreeUiV2|null=null;
 private queue:Promise<unknown>=Promise.resolve();
 private refreshFlight:Promise<PassiveTreeUiV2>|null=null;
 readonly accountId:string;readonly characterId:string;readonly classId:string;readonly policyVersion:string;
 private readonly transport:PassiveTreeTransportV2;private readonly pending:DurablePendingStore<ScopedPassivePendingV2>;private readonly requestId:()=>string;
 constructor(accountId:string,characterId:string,classId:string,policyVersion:string,transport:PassiveTreeTransportV2,pending:DurablePendingStore<ScopedPassivePendingV2>,requestId:()=>string){
  this.accountId=accountId;this.characterId=characterId;this.classId=classId;this.policyVersion=policyVersion;this.transport=transport;this.pending=pending;this.requestId=requestId;
 }
 private serial<T>(work:()=>Promise<T>):Promise<T>{
  const next=this.queue.then(work);this.queue=next.then(()=>undefined,()=>undefined);return next;
 }
 private accept(reply:PassiveTreeReplyV2){
  if(reply.ok!==true)throw new PassiveTreeRequestErrorV2(reply.error,reply.definitive===true);
  const t=reply.tree;
  if(!t||t.characterId!==this.characterId||t.classId!==this.classId||t.version!==this.policyVersion||!Number.isSafeInteger(t.revision)||t.revision<0||
   !Number.isSafeInteger(t.pointsAvailable)||t.pointsAvailable<0||!Array.isArray(t.nodes)||!Array.isArray(t.edges))throw Error('choice_client_scope_mismatch');
  if(this.snapshot&&t.revision<this.snapshot.revision)throw Error('choice_client_stale_readback');
  this.snapshot=t;return t;
 }
 private async read(){return this.accept(await this.transport.read(this.characterId));}
 private async loadPending(){
  const p=await this.pending.read();
  if(p&&(p.accountId!==this.accountId||p.command.characterId!==this.characterId||p.command.policyVersion!==this.policyVersion))throw Error('choice_client_pending_scope_mismatch');
  return p;
 }
 private async send(p:ScopedPassivePendingV2){
  try{
   const reply=await this.transport.send(p.command);
   if(reply.ok===true&&(typeof reply.receiptRevision!=='number'||!Number.isSafeInteger(reply.receiptRevision)||reply.receiptRevision!==p.command.expectedRevision+1||reply.tree.revision<reply.receiptRevision))throw Error('choice_client_receipt_mismatch');
   const confirmed=this.accept(reply);
   await this.pending.write(null);return confirmed;
  }catch(e){if(e instanceof PassiveTreeRequestErrorV2&&e.definitive){await this.pending.write(null);}throw e;}
 }
 /** Refresh recovers an uncertain previous command first; never creates a command. */
 refresh(){
  // Coalesce only contiguous reads in this authenticated repository instance.
  // Never reuse a refresh across an enqueued mutation, even before it starts.
  if(this.refreshFlight)return this.refreshFlight;
  const task=this.serial(async()=>{
   const p=await this.loadPending();if(p){try{await this.send(p);}catch(e){if(!(e instanceof PassiveTreeRequestErrorV2&&e.definitive))throw e;}}
   return this.read();
  });
  this.refreshFlight=task;
  const clear=()=>{if(this.refreshFlight===task)this.refreshFlight=null;};
  void task.then(clear,clear);
  return task;
 }
 execute(command:PassiveTreeCommandV2){
  // Capture before the async queue. A retry resolves the old command, never
  // automatically submits a second action against a changed revision.
  const captured={...command,operation:{...command.operation}};
  this.refreshFlight=null;
  return this.serial(async()=>{
   if(captured.characterId!==this.characterId||captured.policyVersion!==this.policyVersion)throw Error('choice_client_scope_mismatch');
   const existing=await this.loadPending();
   if(existing){await this.send(existing);throw Error('choice_client_recovered_refresh');}
   const current=this.snapshot??await this.read();
   if(current.revision!==captured.expectedRevision)throw Error('choice_client_stale_revision');
   const requestId=this.requestId();
   if(!/^[A-Za-z0-9_:-]{1,128}$/.test(requestId))throw Error('choice_client_request_id');
   const next={accountId:this.accountId,command:{...captured,requestId}};
   await this.pending.write(next);
   return this.send(next);
  });
 }
}
