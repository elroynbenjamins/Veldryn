/** Private canonical character-assist adapter. The ordinary long-hunt
 * contribution, standalone companion combat and historical assists stay
 * unchanged. Never trust a client-supplied companion progression snapshot. */
import type {CombatantDefinition} from '../combat/types';
import {SIMPLIFIED_STAT_TAG_V2,simplifiedSpeedProjectionQA} from '../combat/v2/simplified-speed-policy';
import {enemyV2SnapshotDigest} from '../combat/v2/enemy-engine-authority';
import {applyCharacterCompanionAssist} from './character-assist';
import {companionTechnique,companionServerDefinition} from './content';
import {validateCompanionLoadout,validateProgressionSnapshot,type CharacterClassId} from './policy';
import type {OwnedCompanionSnapshot} from './domain';
export interface SimplifiedCompanionSourceQA{
 readonly accountId:string;readonly characterId:string;readonly revision:number;
 readonly equippedCompanionId:string|null;readonly ownedCompanionIds:readonly string[];
 readonly busyCompanionIds:readonly string[];readonly progress:OwnedCompanionSnapshot|null;
}
const fail=(s:string):never=>{throw Error('simplified_companion_qa_'+s);};
const finite=(n:unknown):n is number=>typeof n==='number'&&Number.isFinite(n);
const round=(n:number)=>Math.round(n*1e5)/1e5;
export function projectSimplifiedCompanionAssistQA(owner:CombatantDefinition,principal:{accountId:string;characterId:string;saveRevision:number},source:SimplifiedCompanionSourceQA,
 caps:{maxFinalHaste:number;maxEvasionPp:number},verify:(digest:string,actor:CombatantDefinition,caps:{maxFinalHaste:number;maxEvasionPp:number})=>boolean){
 const t=owner.combatV2?.simplifiedStatTotalsQA,e=owner.combatV2?.equipmentEffects;
 if(process.env.NODE_ENV==='production'||!principal.accountId.startsWith('QA_')||!principal.characterId.startsWith('QA_')||
 !Number.isSafeInteger(principal.saveRevision)||principal.saveRevision<1||owner.team!=='players'||!owner.id.startsWith('QA_PLAYER_')||
 !owner.tags?.includes(SIMPLIFIED_STAT_TAG_V2)||!owner.tags.includes('combat-v2-affixes-applied')||owner.tags.some(x=>x.startsWith('companion:')||x==='combat-v2-companion-preview-applied')||
 owner.abilities.some(a=>a.tags?.includes('combat_companion'))||!t||!e||!finite(t.abilityPower)||t.abilityPower<0||t.abilityPower>1||
 e.abilityDamagePct!==t.abilityPower||e.forgeHealingPowerPct!==t.abilityPower||e.shieldStrengthPct!==0||e.hexPotencyPct!==0||
 e.evasionPp!==simplifiedSpeedProjectionQA(t.speed).evasionPp||!finite(owner.stats.haste)||!finite(caps.maxFinalHaste)||caps.maxFinalHaste<0||
 !finite(caps.maxEvasionPp)||caps.maxEvasionPp<0||!source||source.accountId!==principal.accountId||source.characterId!==principal.characterId||
 !Number.isSafeInteger(source.revision)||source.revision<1||!Array.isArray(source.ownedCompanionIds)||!Array.isArray(source.busyCompanionIds)||typeof verify!=='function')return fail('scope');
 const digest=()=>enemyV2SnapshotDigest({owner,principal,source,caps});
 const expected=digest();
 if(verify(expected,owner,caps)!==true||digest()!==expected)return fail('unverified');
 const identity={accountId:principal.accountId,characterId:principal.characterId,revision:source.revision,releaseEnabled:false as const};
 if(source.equippedCompanionId===null){
  if(source.progress!==null)return fail('unexpected_progress');
  return {actor:owner,evidence:{...identity,companionId:null,speedDelta:0,defenseDelta:0,assistId:null}};
 }
 const p=source.progress;
 if(!p||p.companionId!==source.equippedCompanionId)return fail('progress_identity');
 const checked=validateCompanionLoadout({classId:owner.classId as CharacterClassId,companionId:p.companionId,ownedCompanionIds:source.ownedCompanionIds,busyCompanionIds:source.busyCompanionIds});
 if(!checked.ok)return fail(checked.reason);
 const safe=validateProgressionSnapshot(p.companionId,p);
 if(safe.level!==p.level||safe.ascensionTier!==p.ascensionTier||safe.bondLevel!==p.bondLevel||safe.xp!==p.xp||safe.bondXp!==p.bondXp||
 p.bondTraitUnlocked!==(p.bondLevel===10))return fail('progression');
 const technique=p.selectedTechniqueId?companionTechnique(p.selectedTechniqueId):undefined;
 if(p.selectedTechniqueId&&(!technique||technique.companionId!==p.companionId||
  (technique.unlock.mode==='all'?p.ascensionTier<technique.unlock.ascensionTier||p.bondLevel<technique.unlock.bondLevel:
   p.ascensionTier<technique.unlock.ascensionTier&&p.bondLevel<technique.unlock.bondLevel)))return fail('technique');
 if(!companionServerDefinition(p.companionId))return fail('definition');
 // Legacy adapter owns the active assist coefficients, targets, cooldown
 // and Defense effect. Its Haste clamp must not truncate canonical Speed.
 const legacy=applyCharacterCompanionAssist(owner,p);
 const bonus=(technique?.effects.filter(x=>x.kind==='haste').reduce((n,x)=>n+x.value,0)??0)+(p.companionId==='UNIT_005'?.015:0);
 const nominal=round(Math.max(0,t.speed+Math.max(-.15,Math.min(.15,bonus))));
 const next=simplifiedSpeedProjectionQA(nominal),before=simplifiedSpeedProjectionQA(t.speed);
 const haste=round(owner.stats.haste+next.haste-before.haste);
 if(haste<0||haste>caps.maxFinalHaste||next.evasionPp>caps.maxEvasionPp)return fail('stat_cap');
 const actor:CombatantDefinition={...legacy,tags:[...legacy.tags!,'combat-v2-companion-preview-applied'],
  stats:{...legacy.stats,haste},combatV2:{...owner.combatV2!,simplifiedStatTotalsQA:{speed:nominal,abilityPower:t.abilityPower},equipmentEffects:{...e,evasionPp:next.evasionPp}}};
 return {actor,evidence:{...identity,companionId:p.companionId,speedDelta:round(nominal-t.speed),defenseDelta:round(actor.stats.defense-owner.stats.defense),assistId:actor.abilities.at(-1)!.id}};
}
