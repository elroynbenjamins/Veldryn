/** Decoder for private nonpaying engine review output. The enclosing trusted
 * host supplies the expected encounter/revision and cursor; never use this
 * decoder as authorization. No network or reward path.
 */
import type {ClassId} from '../core/types';
import {combatPortraitPolicyV2,type CombatPortraitActorV2,type CombatPortraitRoleV2} from './combat-portrait-policy-v2';
import type {VisualReplayEventV2} from './combat-replay-cues-v2';
import type {CombatCardStateV2} from './combat-card-state-v2';
import {partyVisualAnchorsV2} from './party-visual-anchors-v2';
const classes:readonly ClassId[]=['IRONWARDEN','BASTION','DREADGUARD','WAYFINDER','RAVAGER','HEXWEAVER','KNIFE_DANCER','DAWNKEEPER','STONECALLER'];
const roles:readonly CombatPortraitRoleV2[]=['tank','damage','support'];
const classRoles:Readonly<Record<ClassId,CombatPortraitRoleV2>>={IRONWARDEN:'tank',BASTION:'tank',DREADGUARD:'tank',WAYFINDER:'damage',RAVAGER:'damage',HEXWEAVER:'damage',KNIFE_DANCER:'damage',DAWNKEEPER:'support',STONECALLER:'support'};
const types=new Set(['damage','miss','heal','shield','dot_tick','hot_tick','passive_trigger','capstone_trigger']);
const record=(v:unknown):v is Record<string,unknown>=>!!v&&typeof v==='object'&&!Array.isArray(v);
const int=(v:unknown):v is number=>typeof v==='number'&&Number.isSafeInteger(v)&&v>=0;
const finite=(v:unknown):v is number=>typeof v==='number'&&Number.isFinite(v)&&v>=0;
const safeId=(v:unknown):v is string=>typeof v==='string'&&v.length>0&&v.length<=128&&/^[A-Za-z0-9:_ -]+$/.test(v);
type FinalState=Pick<CombatCardStateV2,'actorId'|'hp'|'maxHp'|'shield'|'downed'>;
type RecordedState=FinalState&Pick<CombatCardStateV2,'buffs'|'debuffs'>;
interface RecordedFrame{readonly atMs:number;readonly states:readonly RecordedState[];}
export interface GroupVisualReviewV2{
 readonly mode:'guild_owned'|'party_event';readonly encounterId:string;readonly revision:string;readonly focusActorId:string;
 readonly actors:readonly CombatPortraitActorV2[];readonly events:readonly VisualReplayEventV2[];
 readonly durationMs:number;readonly finalStates:readonly FinalState[];readonly stateFrames?:readonly RecordedFrame[];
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
   if(classRoles[a.classId as ClassId]!==role||raw.mode==='guild_owned'&&roleIndex<=lastRole)return null;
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
 const stateFrames:RecordedFrame[]|undefined=raw.stateFrames===undefined?undefined:[];
 if(stateFrames){
  if(!Array.isArray(raw.stateFrames)||raw.stateFrames.length<1||raw.stateFrames.length>362)return null;
  let previous=-1;
  for(const frame of raw.stateFrames){
   if(!record(frame)||!int(frame.atMs)||frame.atMs>raw.durationMs||(previous===-1?frame.atMs!==0:frame.atMs<=previous)||!Array.isArray(frame.states)||frame.states.length!==actors.length)return null;
   const states:RecordedState[]=[];
   for(let i=0;i<actors.length;i++){
    const s=frame.states[i];
    if(!record(s)||s.actorId!==actors[i].id||!finite(s.hp)||s.maxHp!==finalStates[i].maxHp||s.hp>finalStates[i].maxHp||!finite(s.shield)||typeof s.downed!=='boolean')return null;
    const tags=(v:unknown):string[]|null=>Array.isArray(v)&&v.length<=32&&v.every(x=>typeof x==='string'&&x.trim()&&x.length<=80)?[...new Set(v as string[])]:null;
    const buffs=tags(s.buffs),debuffs=tags(s.debuffs);if(!buffs||!debuffs)return null;
    states.push({actorId:actors[i].id,hp:s.hp,maxHp:finalStates[i].maxHp,shield:s.shield,downed:s.downed,buffs,debuffs});
   }
   previous=frame.atMs;stateFrames.push({atMs:frame.atMs,states});
  }
  if(previous!==raw.durationMs||stateFrames[stateFrames.length-1].states.some((s,i)=>s.hp!==finalStates[i].hp||s.shield!==finalStates[i].shield||s.downed!==finalStates[i].downed))return null;
 }
 return {mode:raw.mode,encounterId:expected.encounterId,revision:expected.revision,focusActorId:raw.focusActorId,actors,events,durationMs:raw.durationMs,finalStates,stateFrames};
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

/** Hold the last genuinely recorded sample, never extrapolate from outcomes.
 * Preserve its original timestamp for card-scope checks and disclose sample age.
 */
export function groupVisualSampleV2(replay:GroupVisualReviewV2,cursor:number):{atMs:number;states:readonly CombatCardStateV2[];statusesKnown:boolean}|undefined{
 if(!int(cursor)||cursor>replay.durationMs)return undefined;
 const frames=replay.stateFrames;
 if(!frames){const states=groupVisualFinalStatesV2(replay,cursor);return states?{atMs:cursor,states,statusesKnown:false}:undefined;}
 let lo=0,hi=frames.length-1;
 while(lo<hi){const mid=Math.ceil((lo+hi)/2);if(frames[mid].atMs<=cursor)lo=mid;else hi=mid-1;}
 const frame=frames[lo];if(!frame||frame.atMs>cursor)return undefined;
 return {atMs:frame.atMs,statusesKnown:true,states:frame.states.map(s=>({...s,encounterId:replay.encounterId,revision:replay.revision,atMs:frame.atMs}))};
}

/** Viewer-relative public roster metadata from the authorized host/cache.
 * It cannot change actor aliases, class, role, focus or combat state.
 * Reject ambiguous or stale bindings as a whole; retain fallback portraits.
 */
export interface GroupPortraitBindingV2{
 readonly encounterId:string;readonly revision:string;
 readonly members:readonly {actorId:string;name:string;profileIconId?:string|null;friend?:boolean;guildMember?:boolean}[];
}
export function attachGroupPortraitsV2(replay:GroupVisualReviewV2,binding:GroupPortraitBindingV2|undefined):readonly CombatPortraitActorV2[]{
 if(!binding||binding.encounterId!==replay.encounterId||binding.revision!==replay.revision||!Array.isArray(binding.members)||binding.members.length>replay.actors.length-1)return replay.actors;
 const aliases=new Set(replay.actors.slice(0,-1).map(a=>a.id)),seen=new Set<string>();
 for(const member of binding.members){
  if(!member||!aliases.has(member.actorId)||seen.has(member.actorId)||typeof member.name!=='string'||!member.name.trim()||member.name.length>64)return replay.actors;
  seen.add(member.actorId);
 }
 const byId=new Map(binding.members.map(m=>[m.actorId,m]));
 return replay.actors.map(actor=>{
  const m=byId.get(actor.id);if(!m)return actor;
  const p=combatPortraitPolicyV2({...actor,identity:{kind:'player',name:m.name,profileIconId:m.profileIconId,friend:replay.mode==='party_event'&&m.friend===true,guildMember:replay.mode==='party_event'&&m.guildMember===true}},false);
  return {...actor,identity:{kind:'player',name:p.name,profileIconId:p.profileIconId,friend:p.friend,guildMember:p.guildMember}};
 });
}
