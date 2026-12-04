/** Private transport contract. Validation is for safe presentation, not auth.
 * The authenticated host must supply the expected encounter and server cursor.
 */
import type {ClassId} from '../core/types';
import type {VisualReplayEventV2,ReplayDamageTypeV2} from './combat-replay-cues-v2';
import type {ReplayActorAnchorV2} from './replay-cue-visuals-v2';
const classes:readonly ClassId[]=['IRONWARDEN','BASTION','DREADGUARD','WAYFINDER','RAVAGER','HEXWEAVER','KNIFE_DANCER','DAWNKEEPER','STONECALLER'];
const damageTypes:readonly ReplayDamageTypeV2[]=['physical','fire','ice','shadow','arcane','nature','true'];
const types=new Set(['damage','miss','heal','shield','dot_tick','hot_tick','passive_trigger','capstone_trigger']);
const int=(n:unknown):n is number=>typeof n==='number'&&Number.isSafeInteger(n)&&n>=0;
const record=(x:unknown):x is Record<string,unknown>=>!!x&&typeof x==='object'&&!Array.isArray(x);
const safeId=(x:unknown):x is string=>typeof x==='string'&&x.length>0&&x.length<=128&&/^[A-Za-z0-9:_ -]+$/.test(x);
export interface SoloVisualReplayV2{
 readonly version:1;readonly encounterId:string;readonly revision:string;readonly focusActorId:'player';
 readonly actors:readonly {id:string;classId?:ClassId}[];
 readonly events:readonly VisualReplayEventV2[];readonly durationMs:number;
}
export function validateSoloVisualReplayV2(raw:unknown,expectedEncounterId:string):SoloVisualReplayV2|null{
 if(!record(raw)||raw.version!==1||!safeId(expectedEncounterId)||raw.encounterId!==expectedEncounterId||
  typeof raw.revision!=='string'||!/^[0-9a-f]{64}$/.test(raw.revision)||raw.focusActorId!=='player'||
  !int(raw.durationMs)||!Array.isArray(raw.actors)||raw.actors.length<2||raw.actors.length>5||
  !Array.isArray(raw.events)||raw.events.length>5000)return null;
 const actors:{id:string;classId?:ClassId}[]=[];
 for(let i=0;i<raw.actors.length;i++){
  const a=raw.actors[i],id=i===0?'player':'enemy-'+i;
  if(!record(a)||a.id!==id)return null;
  if(i===0){
   if(typeof a.classId!=='string'||!classes.includes(a.classId as ClassId))return null;
   actors.push({id,classId:a.classId as ClassId});
  }else{
   if(a.classId!==undefined)return null;actors.push({id});
  }
 }
 const ids=new Set(actors.map(a=>a.id)),events:VisualReplayEventV2[]=[];
 let last=-1;
 for(const e of raw.events){
  if(!record(e)||!int(e.atMs)||e.atMs<last||e.atMs>raw.durationMs||
   typeof e.type!=='string'||!types.has(e.type)||!safeId(e.actorId)||!ids.has(e.actorId)||
   e.targetId!==undefined&&(!safeId(e.targetId)||!ids.has(e.targetId))||
   e.abilityId!==undefined&&!safeId(e.abilityId)||
   e.amount!==undefined&&(typeof e.amount!=='number'||!Number.isFinite(e.amount)||e.amount<=0)||
   e.critical!==undefined&&(e.type!=='damage'||typeof e.critical!=='boolean')||
   e.damageType!==undefined&&((e.type!=='damage'&&e.type!=='dot_tick')||typeof e.damageType!=='string'||!damageTypes.includes(e.damageType as ReplayDamageTypeV2)))return null;
  const activation=e.type==='passive_trigger'||e.type==='capstone_trigger';
  if(!activation&&(!e.targetId||e.type!=='miss'&&e.amount===undefined))return null;
  last=e.atMs;
  // Copy only the agreed presentation fields; never forward extra server data.
  events.push({atMs:e.atMs,type:e.type,actorId:e.actorId,
   ...(typeof e.targetId==='string'?{targetId:e.targetId}:{}),
   ...(typeof e.abilityId==='string'?{abilityId:e.abilityId}:{}),
   ...(typeof e.amount==='number'?{amount:e.amount}:{}),
   ...(e.critical===true?{critical:true}:{}),
   ...(typeof e.damageType==='string'?{damageType:e.damageType as ReplayDamageTypeV2}:{})});
 }
 return {version:1,encounterId:expectedEncounterId,revision:raw.revision,focusActorId:'player',actors,events,durationMs:raw.durationMs};
}
export function soloVisualAnchorsV2(replay:SoloVisualReplayV2):readonly ReplayActorAnchorV2[]{
 const n=replay.actors.length-1;
 return [{id:'player',x:.22,y:.5},...replay.actors.slice(1).map((a,i)=>({
  id:a.id,x:n>2?(i%2===0?.60:.83):.77,y:n===1?.5:n===2?(i===0?.27:.73):i<2?.27:.73,
 }))];
}
