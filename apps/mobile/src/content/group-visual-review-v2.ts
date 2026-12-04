/** Decoder for private nonpaying engine review output. The enclosing trusted
 * host supplies the expected encounter/revision and cursor; never use this
 * decoder as authorization. No network or reward path.
 */
import type {ClassId} from '../core/types';
import type {CombatPortraitActorV2,CombatPortraitRoleV2} from './combat-portrait-policy-v2';
import type {VisualReplayEventV2} from './combat-replay-cues-v2';
import type {CombatCardStateV2} from './combat-card-state-v2';
import {partyVisualAnchorsV2} from './party-visual-anchors-v2';
const classes:readonly ClassId[]=['IRONWARDEN','BASTION','DREADGUARD','WAYFINDER','RAVAGER','HEXWEAVER','KNIFE_DANCER','DAWNKEEPER','STONECALLER'];
const roles:readonly CombatPortraitRoleV2[]=['tank','damage','support'];
const types=new Set(['damage','miss','heal','shield','dot_tick','hot_tick','passive_trigger','capstone_trigger']);
const record=(v:unknown):v is Record<string,unknown>=>!!v&&typeof v==='object'&&!Array.isArray(v);
const int=(v:unknown):v is number=>typeof v==='number'&&Number.isSafeInteger(v)&&v>=0;
const finite=(v:unknown):v is number=>typeof v==='number'&&Number.isFinite(v)&&v>=0;
const safeId=(v:unknown):v is string=>typeof v==='string'&&v.length>0&&v.length<=128&&/^[A-Za-z0-9:_ -]+$/.test(v);
type FinalState=Pick<CombatCardStateV2,'actorId'|'hp'|'maxHp'|'shield'|'downed'>;
export interface GroupVisualReviewV2{
 readonly mode:'guild_owned'|'party_event';readonly encounterId:string;readonly revision:string;readonly focusActorId:string;
 readonly actors:readonly CombatPortraitActorV2[];readonly events:readonly VisualReplayEventV2[];
 readonly durationMs:number;readonly finalStates:readonly FinalState[];
}
export function validateGroupVisualReviewV2(raw:unknown,expected:{encounterId:string;revision:string}):GroupVisualReviewV2|null{
 if(!record(raw)||raw.version!==1||raw.claimable!==false||raw.rewardGranted!==false||
  (raw.mode!=='guild_owned'&&raw.mode!=='party_event')||!safeId(expected.encounterId)||raw.encounterId!==expected.encounterId||
  typeof raw.revision!=='string'||!/^[a-f0-9]{64}$/.test(raw.revision)||raw.revision!==expected.revision||
  raw.encounterId!=='qa-group-'+raw.revision.slice(0,32)||!int(raw.durationMs)||raw.durationMs>180000||
  !Array.isArray(raw.actors)||raw.actors.length<(raw.mode==='party_event'?3:2)||raw.actors.length>(raw.mode==='guild_owned'?4:5)||
  !Array.isArray(raw.events)||raw.events.length>5000||!Array.isArray(raw.finalStates)||raw.finalStates.length!==raw.actors.length)return null;
 const n=raw.actors.length-1,actors:CombatPortraitActorV2[]=[];
 let lastRole=-1;
 for(let i=0;i<raw.actors.length;i++){
  const a=raw.actors[i];if(!record(a))return null;
  if(i===n){
   if(a.id!=='enemy-1'||a.team!=='enemies'||typeof a.name!=='string'||!a.name.trim()||a.name.length>64)return null;
   actors.push({id:'enemy-1',identity:{kind:'enemy',name:a.name}});
  }else{
   if(a.id!=='ally-'+(i+1)||a.team!=='players'||typeof a.classId!=='string'||!classes.includes(a.classId as ClassId)||
    typeof a.role!=='string'||!roles.includes(a.role as CombatPortraitRoleV2))return null;
   const role=a.role as CombatPortraitRoleV2,roleIndex=roles.indexOf(role);
   if(raw.mode==='guild_owned'&&roleIndex<=lastRole)return null;
   lastRole=roleIndex;
   actors.push({id:a.id as string,classId:a.classId as ClassId,role,identity:{kind:'player',name:role==='tank'?'Tank':role==='damage'?'Damage':'Support'}});
  }
 }
 if(typeof raw.focusActorId!=='string'||!actors.slice(0,n).some(a=>a.id===raw.focusActorId))return null;
 const ids=new Set(actors.map(a=>a.id)),events:VisualReplayEventV2[]=[];
 let last=-1;
 for(const e of raw.events){
  if(!record(e)||!int(e.atMs)||e.atMs<last||e.atMs>raw.durationMs||typeof e.type!=='string'||!types.has(e.type)||
   !safeId(e.actorId)||!ids.has(e.actorId)||e.targetId!==undefined&&(!safeId(e.targetId)||!ids.has(e.targetId))||
   e.abilityId!==undefined&&!safeId(e.abilityId)||e.amount!==undefined&&(!finite(e.amount)||e.amount===0)||
   e.critical!==undefined&&(e.type!=='damage'||typeof e.critical!=='boolean'))return null;
  const activation=e.type==='passive_trigger'||e.type==='capstone_trigger';
  if(!activation&&(!e.targetId||e.type!=='miss'&&e.amount===undefined))return null;
  if((activation||e.type==='miss')&&e.amount!==undefined)return null;
  last=e.atMs;
  events.push({atMs:e.atMs,type:e.type,actorId:e.actorId,...(typeof e.targetId==='string'?{targetId:e.targetId}:{}),
   ...(typeof e.abilityId==='string'?{abilityId:e.abilityId}:{}),...(typeof e.amount==='number'?{amount:e.amount}:{}),...(e.critical===true?{critical:true}:{})});
 }
 const finalStates:FinalState[]=[];
 for(let i=0;i<actors.length;i++){
  const s=raw.finalStates[i];
  if(!record(s)||s.actorId!==actors[i].id||!finite(s.hp)||!finite(s.maxHp)||s.maxHp<=0||s.hp>s.maxHp||!finite(s.shield)||typeof s.downed!=='boolean')return null;
  finalStates.push({actorId:actors[i].id,hp:s.hp,maxHp:s.maxHp,shield:s.shield,downed:s.downed});
 }
 return {mode:raw.mode,encounterId:expected.encounterId,revision:expected.revision,focusActorId:raw.focusActorId,actors,events,durationMs:raw.durationMs,finalStates};
}
export function groupVisualAnchorsV2(replay:GroupVisualReviewV2){
 return partyVisualAnchorsV2(replay.actors.slice(0,-1).map(a=>a.id),['enemy-1'])??[];
}
/** Do not backfill intermediate health or pretend statuses are known.
 * Final HP is the actual final engine state; empty status lanes mean unavailable.
 */
export function groupVisualFinalStatesV2(replay:GroupVisualReviewV2,cursor:number):readonly CombatCardStateV2[]|undefined{
 if(cursor!==replay.durationMs)return undefined;
 return replay.finalStates.map(s=>({...s,encounterId:replay.encounterId,revision:replay.revision,atMs:cursor,buffs:[],debuffs:[]}));
}
