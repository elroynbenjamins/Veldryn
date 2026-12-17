/** Private 2.0.5 review slice: only direct hostile HP loss -> temporary mitigation.
 * No live input, persistence, gem coexistence, shield provenance or reward authority.
 * Fail closed for any selected Major/bridge that has no hook in this slice.
 */
import type {CombatInput,CombatantState,CombatEvent} from '../types';
import {issueTalentAuthorityDraft,readTalentAuthorityDraft,type TalentAllocationDraft,type TalentAuthorityDraft} from './stat-tree-talent-authority-draft';
import {createTalentRuntimeDraft,eligibleTalentSourceDraft,type TalentEventDraft} from './stat-tree-talent-runtime-draft';
import {TALENT_CHANNEL_CAPS,talentSynergyTotalDraft} from './stat-tree-talent-synergy-draft';
import {RESOURCE_BY_CLASS_V2} from './class-resource-policy-v2';
declare const brand:unique symbol;
export type TalentMitigationReviewAuthority=Readonly<{readonly [brand]:true}>;
type Scope={input:CombatInput;fingerprint:string;token:TalentAuthorityDraft};
const issued=new WeakMap<object,Scope>();
const fail=(s:string):never=>{throw Error('talent_mitigation_review_'+s);};
export function issueTalentMitigationReviewAuthority(input:CombatInput,allocation:TalentAllocationDraft):TalentMitigationReviewAuthority{
 if(process.env.NODE_ENV==='production'||input.players.length!==1||input.enemies.length!==1||input.initialPlayerState!==undefined||input.enemyDamageProfile!==undefined)return fail('scope');
 const p=input.players[0],e=input.enemies[0];
 if(p.team!=='players'||e.team!=='enemies'||e.boss||(e.phases?.length??0)>0||p.id===e.id||
  [p,e].some(a=>(a.effectGems?.length??0)>0||a.alchemyModifiers!==undefined)||
  p.id!==allocation.actorId||p.classId!==allocation.classId||p.level!==allocation.level||
  p.combatV2?.version!==2||p.combatV2.resource!==RESOURCE_BY_CLASS_V2[allocation.classId])return fail('actor_or_gem_scope');
 const token=issueTalentAuthorityDraft(allocation),snapshot=readTalentAuthorityDraft(token);
 if(snapshot.talents.some(t=>t.trigger!=='damage_taken'||t.action!=='damage_reduction'))return fail('unsupported_selection');
 const authority=Object.freeze({}) as TalentMitigationReviewAuthority;
 issued.set(authority,{input,fingerprint:JSON.stringify(input),token});
 return authority;
}
export function authorizeTalentMitigationReview(input:CombatInput,authority:TalentMitigationReviewAuthority|undefined){
 if(authority===undefined)return undefined;
 const scope=issued.get(authority);
 if(process.env.NODE_ENV==='production'||!scope||scope.input!==input||scope.fingerprint!==JSON.stringify(input))return fail('identity');
 const snapshot=readTalentAuthorityDraft(scope.token),runtime=createTalentRuntimeDraft(scope.token);
 let action=0,sequence=0,active:{actorId:string;abilityId:string;id:number}|undefined;
 const windows=new Map<string,{amount:number;expiresAt:number;primedAction:number}>();
 function begin(actor:CombatantState,abilityId:string){
  active={actorId:actor.definition.id,abilityId,id:++action};
 }
 function finish(actor:CombatantState,abilityId:string){
  if(active?.actorId===actor.definition.id&&active.abilityId===abilityId)active=undefined;
 }
 function eligible(source:CombatantState,target:CombatantState,abilityId:string){
  return source.definition.team==='enemies'&&source.alive&&target.alive&&target.definition.id===snapshot.actorId&&
   active!==undefined&&active.actorId===source.definition.id&&active.abilityId===abilityId&&
   (abilityId==='BASIC'||source.definition.abilities.some(a=>a.id===abilityId))&&
   eligibleTalentSourceDraft({sourceId:abilityId,origin:'native',eligible:true} as TalentEventDraft);
 }
 function before(now:number,source:CombatantState,target:CombatantState,abilityId:string):number{
  if(!eligible(source,target,abilityId))return 0;
  return talentSynergyTotalDraft([...windows].filter(([,w])=>w.expiresAt>now&&w.primedAction<active!.id)
    .map(([sourceId,w])=>({sourceId,amount:w.amount})),TALENT_CHANNEL_CAPS.damage_reduction);
 }
 function after(now:number,source:CombatantState,target:CombatantState,abilityId:string,healthLoss:number,events:CombatEvent[]){
  if(!eligible(source,target,abilityId)||!Number.isFinite(healthLoss)||healthLoss<=0||target.hp<=0)return;
  const id=active!.id;
  for(const intent of runtime.dispatch({encounterId:snapshot.encounterId,actorId:snapshot.actorId,sourceId:abilityId,
   origin:'native',kind:'damage_taken',sequence:++sequence,actionSequence:id,now,eligible:true,hostile:true,
   healthLoss,owner:{id:target.definition.id,hp:target.hp,maxHp:target.definition.stats.maxHp}})){
   if(intent.action!=='damage_reduction'||intent.targetId!==snapshot.actorId)continue;
   windows.set(intent.sourceId,{amount:intent.amount,expiresAt:now+intent.durationMs,primedAction:id});
   events.push({atMs:now,type:'passive_trigger',actorId:snapshot.actorId,abilityId:intent.sourceId,
    amount:intent.amount,expiresAtMs:now+intent.durationMs,detail:'private_qa_talent_mitigation'});
  }
 }
 return {begin,finish,before,after};
}
