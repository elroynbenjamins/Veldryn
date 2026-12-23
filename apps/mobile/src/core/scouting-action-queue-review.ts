import type {ScoutingClaimResult,ScoutingDispatchCommand,ScoutingDispatchResult,ScoutingSnapshotProjection,ScoutingResolveCommand,ScoutingResolveResult} from '../../../../backend/src/server/exploration/scouting-types';
export const SCOUTING_2_ACTIONS_RELEASED=false as const;
export type ScoutActionScope={accountId:string;characterId:string};
export type ScoutAction= {kind:'dispatch';command:ScoutingDispatchCommand}|{kind:'claim';assignmentId:string};
export type PendingScoutAction=ScoutActionScope&{version:1;requestId:string;action:ScoutAction};
export type ScoutActionStorage={getItem(key:string):Promise<string|null>;setItem(key:string,value:string):Promise<void>;removeItem(key:string):Promise<void>};
export type ScoutActionTransport={
 dispatch(characterId:string,command:ScoutingDispatchCommand,requestId:string,accountId:string):Promise<ScoutingDispatchResult>;
 claim(characterId:string,assignmentId:string,requestId:string,accountId:string):Promise<ScoutingClaimResult>;
 resolve?(characterId:string,command:ScoutingResolveCommand,accountId:string):Promise<ScoutingResolveResult>;
};
const id=(v:unknown):v is string=>typeof v==='string'&&/^[A-Za-z0-9:_-]{1,128}$/.test(v);
const nonce=(v:unknown):v is string=>typeof v==='string'&&/^[A-Za-z0-9_-]{8,128}$/.test(v);
const scopeMatches=(a:ScoutActionScope,b:ScoutActionScope)=>a.accountId===b.accountId&&a.characterId===b.characterId;
export function scoutSnapshotMatches(scope:ScoutActionScope,snapshot:ScoutingSnapshotProjection|undefined){return !!snapshot&&snapshot.account?.accountId===scope.accountId&&snapshot.character?.characterId===scope.characterId;}
// A fresh server snapshot may corroborate a lost response. It never grants
// permission to clear storage: only the transactional resolve endpoint can do so.
export function scoutSnapshotHasPendingEvidence(scope:ScoutActionScope,pending:PendingScoutAction,snapshot:ScoutingSnapshotProjection|undefined){
 if(pending.accountId!==scope.accountId||!scoutSnapshotMatches(scope,snapshot))return false;
 const a=pending.action;
 return snapshot!.assignments.some(row=>row.characterId===pending.characterId&&
  (a.kind==='dispatch'?row.assignmentId===pending.requestId:row.assignmentId===a.assignmentId&&row.status==='claimed'));
}
const validTeam=(v:unknown)=>Array.isArray(v)&&v.length<=3&&v.every(id)&&new Set(v).size===v.length;
const validMinutes=(n:unknown)=>[5,15,30,60,120,240,480].includes(n as number);
function validAction(value:unknown):value is ScoutAction{
 if(!value||typeof value!=='object')return false;
 const a=value as ScoutAction;
 if(a.kind==='claim')return id(a.assignmentId);
 if(a.kind!=='dispatch'||!a.command||!validTeam(a.command.companionIds))return false;
 const c=a.command;
 if(c.kind==='route')return id(c.routeId);
 if(c.kind==='practice'||c.kind==='survey')return id(c.routeId)&&validMinutes(c.trainingMinutes)&&(c.kind!=='survey'||c.companionIds.length>0);
 return c.kind==='camp'&&id(c.missionId)&&(c.offerId===undefined||id(c.offerId))&&c.companionIds.length>0&&typeof c.earnExplorationXp==='boolean'&&Array.isArray(c.food)&&c.food.every(f=>!!f&&id(f.itemId)&&Number.isSafeInteger(f.quantity)&&f.quantity>0&&f.quantity<=9999);
}
export function parsePendingScoutAction(raw:string|null,accountId:string):PendingScoutAction|undefined{
 if(raw===null)return;
 let p:PendingScoutAction;try{p=JSON.parse(raw)}catch{throw Error('scouting_pending_corrupt')}
 if(!p||p.version!==1||p.accountId!==accountId||!id(p.characterId)||!nonce(p.requestId)||!validAction(p.action))throw Error('scouting_pending_corrupt');
 return p;
}
export function createScoutActionQueue(storage:ScoutActionStorage,transport:ScoutActionTransport,newId:()=>string,isDefinitiveRejection:(error:unknown)=>boolean=()=>false){
 // One queue per account, not character; a switched character must not replace
 // an uncertain account-wide reservation. Serializes all mounted consumers.
 const chains=new Map<string,Promise<void>>(),running=new Set<string>();
 const key=(a:string)=>'scouting.pending.v1:'+encodeURIComponent(a);
 const serial=<T>(a:string,fn:()=>Promise<T>)=>{
  const run=(chains.get(a)??Promise.resolve()).then(fn);
  const tail=run.then(()=>{},()=>{});chains.set(a,tail);
  void tail.then(()=>{if(chains.get(a)===tail)chains.delete(a)});
  return run;
 };
 const read=(accountId:string)=>storage.getItem(key(accountId)).then(raw=>parsePendingScoutAction(raw,accountId));
 return {
  load:(accountId:string)=>serial(accountId,()=>read(accountId)),
  resolve:(scope:ScoutActionScope)=>{
   if(running.has(scope.accountId))return Promise.reject(Error('scouting_action_busy'));
   running.add(scope.accountId);
   return serial(scope.accountId,async()=>{
    const p=await read(scope.accountId);
    if(!p||p.accountId!==scope.accountId||!id(scope.characterId)||!transport.resolve)throw Error('scouting_resolution_unavailable');
    const command:ScoutingResolveCommand=p.action.kind==='dispatch'?{operation:'dispatch',requestId:p.requestId,command:p.action.command}:{operation:'claim',requestId:p.requestId,assignmentId:p.action.assignmentId};
    const result=await transport.resolve(scope.characterId,p.characterId===scope.characterId?command:{...command,originCharacterId:p.characterId},scope.accountId);
    if(result.requestId!==p.requestId||result.operation!==command.operation||!['committed','cancelled'].includes(result.outcome)||!scoutSnapshotMatches(scope,result.snapshot))throw Error('scouting_resolution_scope_mismatch');
    await storage.removeItem(key(scope.accountId));
    return result;
   }).finally(()=>running.delete(scope.accountId));
  },
  run:(scope:ScoutActionScope,action?:ScoutAction)=>{
   if(running.has(scope.accountId))return Promise.reject(Error('scouting_action_busy'));
   running.add(scope.accountId);
   return serial(scope.accountId,async()=>{
   if(!id(scope.accountId)||!id(scope.characterId))throw Error('scouting_scope_invalid');
   let p=await read(scope.accountId);
   // A stale pending from another character must not block account-wide actions.
   // Resolve it server-side (commit or cancel) before proceeding.
   if(p&&!scopeMatches(scope,p)){
    if(!transport.resolve)throw Error('scouting_pending_other_character');
    const rCmd:ScoutingResolveCommand=p.action.kind==='dispatch'?{operation:'dispatch',requestId:p.requestId,command:p.action.command}:{operation:'claim',requestId:p.requestId,assignmentId:p.action.assignmentId};
    try{
     const rr=await transport.resolve(scope.characterId,{...rCmd,originCharacterId:p.characterId},scope.accountId);
     if(!['committed','cancelled'].includes(rr.outcome))throw Error('scouting_resolution_unexpected');
    }catch{throw Error('scouting_pending_other_character');}
    await storage.removeItem(key(scope.accountId));
    p=undefined;
   }
   if(p&&action&&JSON.stringify(p.action)!==JSON.stringify(action))throw Error('scouting_pending_retry_required');
   if(!p){
    if(!action||!validAction(action))throw Error('scouting_action_invalid');
    const requestId=newId();if(!nonce(requestId))throw Error('scouting_nonce_invalid');
    p={...scope,version:1,requestId,action};
    // Durable before POST; storage failure means no network action.
    await storage.setItem(key(scope.accountId),JSON.stringify(p));
   }
   let result:ScoutingClaimResult|ScoutingDispatchResult;
   try{
    result=p.action.kind==='dispatch'?await transport.dispatch(p.characterId,p.action.command,p.requestId,p.accountId):await transport.claim(p.characterId,p.action.assignmentId,p.requestId,p.accountId);
    if(result.requestId!==p.requestId||!scoutSnapshotMatches(p,result.snapshot))throw Error('scouting_response_scope_mismatch');
    if(p.action.kind==='claim'&&(!('assignmentId' in result)||result.assignmentId!==p.action.assignmentId))throw Error('scouting_response_assignment_mismatch');
    if(p.action.kind==='dispatch'&&(!('assignment' in result)||result.assignment?.characterId!==p.characterId))throw Error('scouting_response_assignment_mismatch');
   }catch(error){
    // Only a documented definitive rejection may discard the nonce. Timeout,
    // ambiguous conflicts, invalid responses and transport failures retain it.
    if(isDefinitiveRejection(error))await storage.removeItem(key(scope.accountId));
    throw error;
   }
   await storage.removeItem(key(scope.accountId));
   return result;
   }).finally(()=>running.delete(scope.accountId));
  },
 };
}
