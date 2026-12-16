import {gameplayHandler,type GameplayServices} from './gameplay';
import type {GameState} from '../../apps/mobile/src/core/types';
import type {GameCommand} from '../../apps/mobile/src/core/game-commands';

export const SUPPORT_STOP_ALL_PREFIX='support_stopall_';
const uuid=(v:unknown):v is string=>typeof v==='string'&&/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/.test(v);
type RecoveryJob={accountId:string;expectedVersion:number;requestId:string;reason:string;dryRun:boolean;restoreCharacterId?:string};
type Snapshot={state:GameState;version:number;characterId?:string|null;accountId?:string};
type Step={command:GameCommand;from:string;to:string};
type Completed={requestId:string;characterId:string;command:string;version:number;reward?:{xp:number;gold:number;kills:number}};
const json=(body:unknown,status=200)=>new Response(JSON.stringify(body),{status,headers:{'Content-Type':'application/json','Cache-Control':'no-store'}});

function parseJob(value:unknown):RecoveryJob{
 if(!value||typeof value!=='object'||Array.isArray(value))throw Error('invalid_support_job');
 const o=value as Record<string,unknown>;
 const keys=Object.keys(o).sort().join(',');
 if(!['accountId,dryRun,expectedVersion,reason,requestId','accountId,dryRun,expectedVersion,reason,requestId,restoreCharacterId'].includes(keys)||!uuid(o.accountId)||!uuid(o.requestId)||(o.restoreCharacterId!==undefined&&!uuid(o.restoreCharacterId))||
 typeof o.expectedVersion!=='number'||!Number.isSafeInteger(o.expectedVersion)||o.expectedVersion<0||
 typeof o.reason!=='string'||!o.reason.trim()||o.reason.length>300||typeof o.dryRun!=='boolean')throw Error('invalid_support_job');
 return {accountId:o.accountId,expectedVersion:o.expectedVersion,requestId:o.requestId,reason:o.reason.trim(),dryRun:o.dryRun,...(typeof o.restoreCharacterId==='string'?{restoreCharacterId:o.restoreCharacterId}:{})};
}
function roster(state:GameState){
 if(!state?.character)throw Error('support_character_missing');
 const rows=[{character:state.character,activity:state.activity},...(state.otherCharacters??[])];
 const ids=rows.map(r=>r.character.id);
 if(ids.length>5||new Set(ids).size!==ids.length||ids.some(id=>!uuid(id)))throw Error('support_invalid_roster');
 return rows;
}
function busy(row:ReturnType<typeof roster>[number]){
 return !!(row.activity||row.character.classTraining||row.character.faith?.practice);
}
function idle(row:ReturnType<typeof roster>[number]){
 return !busy(row);
}
function safeRoster(state:GameState){
 const rows=roster(state);
 // Do not accidentally launch a queued/automated activity while settling an
 // offline interval. Queue cancellation is a different support operation.
 if(rows.some(r=>r.character.activityQueue?.length||r.character.idleRulesV40?.length||r.activity?.queueManaged))throw Error('support_queued_or_automated_activity');
 return rows;
}
export function planStopAllActivities(state:GameState,restoreCharacterId?:string):Step[]{
 const rows=safeRoster(state),original=restoreCharacterId??rows[0].character.id,steps:Step[]=[];
 if(!rows.some(r=>r.character.id===original))throw Error('support_restore_character_not_owned');
 let selected=rows[0].character.id;
 for(const row of rows){
  if(!busy(row))continue;
  const target=row.character.id;
  if(selected!==target){steps.push({command:{type:'roster_switch',args:{id:target}},from:selected,to:target});selected=target;}
  steps.push({command:{type:'stop'},from:selected,to:selected});
 }
 if(selected!==original)steps.push({command:{type:'roster_switch',args:{id:original}},from:selected,to:original});
 return steps;
}
export function assertStopAllBoundary(state:GameState,step:Step,expectedIds:string[]){
 const rows=safeRoster(state);
 if(rows.map(r=>r.character.id).sort().join(',')!==expectedIds.join(',')||state.character?.id!==step.from)throw Error('support_roster_changed');
 // Ordinary roster switching credits settlement to the selected destination.
 // Never switch while the outgoing character can earn activity rewards.
 if(step.command.type==='roster_switch'&&!idle(rows[0]))throw Error('support_switch_requires_idle');
}
type Ports={
 read(accountId:string):Promise<Snapshot>;
 dispatch(accountId:string,version:number,requestId:string,command:GameCommand):Promise<Snapshot&{reward?:{xp:number;gold:number;kills:number}}>;
 guard(accountId:string,characterId:string):Promise<void>;
 audit(event:Record<string,unknown>):void;
};
export async function recoverStopAllActivities(ports:Ports,job:RecoveryJob){
 let version=job.expectedVersion;
 const completed:Completed[]=[];
 let stage='preflight',restoreCharacterId:string|undefined=job.restoreCharacterId;
 try{
  let current=await ports.read(job.accountId);
  if(current.version!==version)throw Error('support_stale_revision');
  const rows=safeRoster(current.state),ids=rows.map(r=>r.character.id).sort(),selected=rows[0].character.id;
  if(current.characterId!==undefined&&current.characterId!==selected)throw Error('support_roster_changed');
  restoreCharacterId??=selected;
  const original=restoreCharacterId;
  const steps=planStopAllActivities(current.state,original);
  for(const id of ids)await ports.guard(job.accountId,id);
  const plan=steps.map(s=>({command:s.command.type,from:s.from,to:s.to}));
  if(job.dryRun)return {status:'preview',version,selectedCharacterId:selected,restoreCharacterId:original,plan,completed};
  ports.audit({event:'support_stop_all_started',accountId:job.accountId,requestId:job.requestId,reason:job.reason,expectedVersion:version,restoreCharacterId:original,plan});
  for(let i=0;i<steps.length;i++){
   const step=steps[i];
   stage='before_step';
   // Verify the live revision before each transition; ordinary gameplay's
   // transactional save and wallet CAS also fence the actual write.
   current=await ports.read(job.accountId);
   if(current.version!==version)throw Error('support_stale_revision');
   assertStopAllBoundary(current.state,step,ids);
   await ports.guard(job.accountId,step.from);
   if(step.to!==step.from)await ports.guard(job.accountId,step.to);
   const requestId=SUPPORT_STOP_ALL_PREFIX+job.requestId.replace(/-/g,'')+'_'+job.expectedVersion+'_'+i;
   stage='dispatch';
   const committed=await ports.dispatch(job.accountId,version,requestId,step.command);
   if(committed.accountId!==job.accountId||committed.version!==version+1||committed.state.character?.id!==step.to)throw Error('support_unconfirmed_commit');
   const committedRows=safeRoster(committed.state);
   if(committedRows.map(r=>r.character.id).sort().join(',')!==ids.join(',')||
      (step.command.type==='stop'&&!idle(committedRows[0])))throw Error('support_unconfirmed_commit');
   version=committed.version;
   const reward=committed.reward;
   completed.push({requestId,characterId:step.from,command:step.command.type,version,...(reward?{reward:{xp:reward.xp,gold:reward.gold,kills:reward.kills}}:{})});
  }
  stage='final_readback';
  current=await ports.read(job.accountId);
  const finalRows=safeRoster(current.state);
  if(current.version!==version||finalRows[0].character.id!==original||finalRows.map(r=>r.character.id).sort().join(',')!==ids.join(',')||finalRows.some(busy))throw Error('support_final_readback_failed');
  ports.audit({event:'support_stop_all_completed',accountId:job.accountId,requestId:job.requestId,version,completed});
  return {status:'committed',version,selectedCharacterId:original,plan,completed};
 }catch(error){
  // Never auto-rebase or retry an uncertain write. A subsequent operator run
  // must start from a fresh authoritative revision. Each normal command also
  // has an independent idempotency receipt.
  const reason=error instanceof Error&&/^support_[a-z_]+$/.test(error.message)?error.message:'support_gameplay_failed';
  ports.audit({event:'support_stop_all_interrupted',accountId:job.accountId,requestId:job.requestId,version,stage,reason,restoreCharacterId,completed});
  return {status:'interrupted',version,stage,reason,restoreCharacterId,completed};
 }
}
// This is an internal, explicitly enabled service-role route. No user JWT,
// admin QA claim, client-supplied state, arbitrary command or reward is accepted.
export function supportStopAllHandler(services:GameplayServices,serviceKey:string,enabled:boolean){
 return async(request:Request)=>{
  if(!enabled)return json({error:'not_found'},404);
  if(request.method!=='POST')return json({error:'method_not_allowed'},405);
  const token=request.headers.get('authorization')?.match(/^Bearer (\S+)$/i)?.[1];
  if(!token||!serviceKey||token.length!==serviceKey.length)return json({error:'forbidden'},403);
  let different=0;for(let i=0;i<token.length;i++)different|=token.charCodeAt(i)^serviceKey.charCodeAt(i);
  if(different!==0)return json({error:'forbidden'},403);
  let job:RecoveryJob;
  try{const raw=await request.text();if(raw.length>1024)return json({error:'request_too_large'},413);job=parseJob(JSON.parse(raw));}
  catch{return json({error:'invalid_support_job'},400);}
  const loadRpc=services.ultraLuxeGrantAuthority?'load_online_game_ultra_luxe_v1':'load_online_game_server_v1';
  const scopedToken=crypto.randomUUID();
  const gameplay=gameplayHandler(services,async candidate=>candidate===scopedToken?{accountId:job.accountId,adminQa:false}:null,true);
  const result=await recoverStopAllActivities({
   read:accountId=>services.rpc<Snapshot>(loadRpc,{p_account_id:accountId}),
   guard:async(accountId,characterId)=>{
    const g=await services.rpc<{blocked:boolean}>('character_delete_coop_guard_server_v1',{p_account_id:accountId,p_character_id:characterId});
    if(g?.blocked!==false)throw Error('support_coop_guard_blocked');
   },
   dispatch:async(_accountId,version,requestId,command)=>{
    const response=await gameplay(new Request('https://internal.invalid/gameplay',{method:'POST',headers:{Authorization:'Bearer '+scopedToken},body:JSON.stringify({expectedVersion:version,requestId,command})}));
    if(!response.ok){
     console.warn('support_stop_all_gameplay_rejected',{requestId,command:command.type,status:response.status});
     throw Error('support_gameplay_rejected');
    }
    return await response.json() as Snapshot&{reward?:{xp:number;gold:number;kills:number}};
   },
   audit:event=>console.info('support_activity_recovery',event),
  },job);
  return json(result,result.status==='interrupted'?409:200);
 };
}
