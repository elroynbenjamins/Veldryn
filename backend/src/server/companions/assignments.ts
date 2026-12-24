import {COMPANION_EXPEDITION_BOND_RATE,COMPANION_EXPEDITION_BONUS_CHANCE_CAP,COMPANION_EXPEDITION_GRADE_THRESHOLDS,COMPANION_EXPEDITION_PEN_DURATION_REDUCTION,COMPANION_MISSIONS,companionMission,companionServerDefinition} from './content';
import {companionTeamPower} from './team';
import {companionTrialWeekKey} from './trial-season';
import type {CompanionAssignment,CompanionAssignmentReward,CompanionEconomyState,CompanionMissionDefinition,CompanionMissionRequirement,OwnedCompanionSnapshot} from './domain';

import {companionExpeditionPenCapacity,scoutingCampCapacity} from '../exploration/scouting-camp-capacity';
export {companionExpeditionPenCapacity};
export const COMPANION_EXPEDITION_WEEKLY_COUNT=6;
/** Scouting 2.0 refreshes the expedition board every eight hours. The weekly key
 * stays available for callers that still report a season, but the board itself
 * rotates on this slot so the six offers turn over three times a day. */
export const COMPANION_EXPEDITION_ROTATION_MS=8*3600_000;
export function companionExpeditionRotationKey(nowMs:number){
 if(!Number.isFinite(nowMs)||nowMs<0)throw new Error('invalid_expedition_rotation_time');
 return 'exp8:'+Math.floor(nowMs/COMPANION_EXPEDITION_ROTATION_MS);
}
/** Start of the next rotation, so the board can show a live refresh countdown. */
export function companionExpeditionRotationExpiry(nowMs:number){
 return (Math.floor(nowMs/COMPANION_EXPEDITION_ROTATION_MS)+1)*COMPANION_EXPEDITION_ROTATION_MS;
}
function rotationHash(text:string){let h=2166136261>>>0;for(const ch of text){h^=ch.charCodeAt(0);h=Math.imul(h,16777619)>>>0;}return h>>>0;}
export function activeCompanionMissions(serverNowMs:number){
 const weekKey=companionTrialWeekKey(serverNowMs),rotationKey=companionExpeditionRotationKey(serverNowMs),seed=rotationHash(rotationKey);
 const fixed=companionMission('MISSION_SCOUT_2H');
 if(!fixed)throw new Error('starter_companion_mission_missing');
 const buckets=[
  ['MISSION_APPRENTICE_3H','MISSION_SILVERBROOK_4H','MISSION_ASTERFALL_SHRINE_8H','MISSION_GREENFIELDS_FORAGE_2H','MISSION_IRONWOOD_TRACK_4H','MISSION_OLD_FRIENDS_8H'],
  ['MISSION_SUNSCAR_4H','MISSION_SUNSCAR_RUINS_8H','MISSION_SUNSCAR_RELIC_6H'],
  ['MISSION_FROST_SCOUT_4H','MISSION_FROST_8H','MISSION_FROST_RESONANCE_6H'],
  ['MISSION_ASH_RESCUE_8H','MISSION_ASH_12H','MISSION_ASHLANDS_SALVAGE_8H'],
 ] as const;
 const definitions=[fixed],selected=new Set([fixed.id]);
 buckets.forEach((ids,index)=>{const id=ids[(seed+index*7)%ids.length],mission=companionMission(id);if(mission&&!selected.has(mission.id)){definitions.push(mission);selected.add(mission.id);}});
 const remaining=COMPANION_MISSIONS.filter(row=>!selected.has(row.id));
 if(remaining.length){const wildcard=remaining[(seed>>>5)%remaining.length];definitions.push(wildcard);selected.add(wildcard.id);}
 return {weekKey,rotationKey,expiresAt:companionExpeditionRotationExpiry(serverNowMs),definitions:definitions.slice(0,COMPANION_EXPEDITION_WEEKLY_COUNT)};
}

/** A completed report frees camp capacity, not its reserved companions. */
export function busyCompanionIds(assignments:readonly CompanionAssignment[]){return new Set(assignments.filter(x=>x.status!=='claimed'&&x.status!=='cancelled').flatMap(x=>x.companionIds));}
export function rolloverCompanionAssignmentStatuses(assignments:readonly CompanionAssignment[],serverNowMs:number){return assignments.map(a=>a.status==='active'&&serverNowMs>=Date.parse(a.endsAt)?{...a,status:'completed' as const}:a);}
function hash(text:string){let h=2166136261>>>0;for(const ch of text){h^=ch.charCodeAt(0);h=Math.imul(h,16777619)>>>0;}return h>>>0;}
function spend(e:CompanionEconomyState,cost:{gold:number;materials?:Record<string,number>}){if(e.gold<cost.gold)throw new Error('missing_gold');for(const [id,q] of Object.entries(cost.materials??{}))if((e.materials[id]??0)<q)throw new Error(`missing_material:${id}`);const materials={...e.materials};for(const [id,q] of Object.entries(cost.materials??{}))materials[id]-=q;return {...e,gold:e.gold-cost.gold,materials};}
const RARITY_ORDER={standard:0,rare:1,elite:2,prestige:3} as const;
function roleCounts(ids:readonly string[]){const out={tank:0,damage:0,support:0};for(const id of ids){const d=companionServerDefinition(id);if(d)out[d.role]++;}return out;}
function countMatching(ids:readonly string[],fn:(id:string,p:OwnedCompanionSnapshot)=>boolean,owned:Record<string,OwnedCompanionSnapshot>){let count=0;for(const id of ids){const p=owned[id];if(p&&fn(id,p))count++;}return count;}
export function companionMissionRequirementSatisfied(requirement:CompanionMissionRequirement,ids:readonly string[],owned:Record<string,OwnedCompanionSnapshot>){
 const roles=roleCounts(ids),countOrAll=(count:number|undefined)=>count??ids.length;
 switch(requirement.type){
  case 'role_count':return roles[requirement.role]>=requirement.count;
  case 'min_level':return countMatching(ids,(_id,p)=>p.level>=requirement.value,owned)>=countOrAll(requirement.count);
  case 'min_bond':return countMatching(ids,(_id,p)=>p.bondLevel>=requirement.value,owned)>=countOrAll(requirement.count);
  case 'min_rarity':return countMatching(ids,(id)=>{const d=companionServerDefinition(id);return !!d&&RARITY_ORDER[d.rarity]>=RARITY_ORDER[requirement.rarity];},owned)>=countOrAll(requirement.count);
  case 'max_rarity':return ids.every(id=>{const d=companionServerDefinition(id);return !!d&&RARITY_ORDER[d.rarity]<=RARITY_ORDER[requirement.rarity];});
  case 'origin_count':return countMatching(ids,id=>companionServerDefinition(id)?.originId===requirement.originId,owned)>=requirement.count;
  case 'min_team_power':return companionTeamPower(ids,owned)>=requirement.value;
  case 'min_ascension':return countMatching(ids,(_id,p)=>p.ascensionTier>=requirement.tier,owned)>=countOrAll(requirement.count);
  case 'tag_count':return countMatching(ids,id=>companionServerDefinition(id)?.tags.includes(requirement.tag)===true,owned)>=requirement.count;
  case 'companion_id':return ids.includes(requirement.companionId);
  case 'affinity_count':return ids.filter(id=>companionServerDefinition(id)?.affinity===requirement.affinity).length>=requirement.count;
  case 'affinity_diversity':return new Set(ids.map(id=>companionServerDefinition(id)?.affinity).filter(Boolean)).size>=requirement.count;
  case 'affinity_unique':return new Set(ids.map(id=>companionServerDefinition(id)?.affinity).filter(Boolean)).size===ids.length;
 }
}
function missionDefinitionBonusSatisfied(mission:CompanionMissionDefinition,ids:readonly string[],owned:Record<string,OwnedCompanionSnapshot>){if(mission.bonusRequirements?.length)return mission.bonusRequirements.every(r=>companionMissionRequirementSatisfied(r,ids,owned));return !!mission.bonusOriginId&&ids.some(id=>companionServerDefinition(id)?.originId===mission.bonusOriginId);}
function predictedDefinitionGrade(mission:CompanionMissionDefinition,ids:string[],owned:Record<string,OwnedCompanionSnapshot>):'C'|'B'|'A'|'S'{const power=companionTeamPower(ids,owned),ratio=power/Math.max(1,mission.recommendedPower),bonus=missionDefinitionBonusSatisfied(mission,ids,owned);return ratio>=COMPANION_EXPEDITION_GRADE_THRESHOLDS.S&&bonus?'S':ratio>=COMPANION_EXPEDITION_GRADE_THRESHOLDS.A?'A':ratio>=COMPANION_EXPEDITION_GRADE_THRESHOLDS.B?'B':'C';}
export function predictedCompanionMissionGrade(missionId:string,ids:string[],owned:Record<string,OwnedCompanionSnapshot>):'C'|'B'|'A'|'S'{const mission=companionMission(missionId);if(!mission)throw new Error('unknown_companion_mission');return predictedDefinitionGrade(mission,ids,owned);}
type MissionTeamInput={companionIds:string[];owned:Record<string,OwnedCompanionSnapshot>;assignments:CompanionAssignment[];equippedCompanionIds:ReadonlySet<string>;lockedTrialCompanionIds?:ReadonlySet<string>;expeditionPensLevel?:number;unavailableCompanionIds?:ReadonlySet<string>};
export function validateCompanionMissionTeam(input:MissionTeamInput&{missionId:string;serverNowMs?:number}){
 const mission=companionMission(input.missionId);if(!mission)return {ok:false as const,reason:'unknown_companion_mission'};if(input.serverNowMs!==undefined&&!activeCompanionMissions(input.serverNowMs).definitions.some(row=>row.id===mission.id))return {ok:false as const,reason:'companion_mission_not_active'};return validateCompanionMissionDefinitionTeam(mission,input);
}
/** Everything about a companion that this mission can look at, so interchangeable companions are tried once. */
function missionSignature(mission:CompanionMissionDefinition,id:string,p:OwnedCompanionSnapshot){
 const d=companionServerDefinition(id)!;
 return [d.role,d.affinity,d.rarity,d.originId,...(mission.requirements??[]).map(r=>r.type==='min_level'?p.level>=r.value:r.type==='min_bond'?p.bondLevel>=r.value:r.type==='min_ascension'?p.ascensionTier>=r.tier:r.type==='tag_count'||r.type==='companion_id'||r.type==='min_team_power'?id:'')].join('|');
}
function missionTeamExists(mission:CompanionMissionDefinition,ids:readonly string[],owned:Record<string,OwnedCompanionSnapshot>,requirements:readonly CompanionMissionRequirement[]){
 const roles=Object.entries(mission.requiredRoles??{}).map(([role,count])=>({type:'role_count' as const,role:role as keyof ReturnType<typeof roleCounts>,count:count??0}));
 const all=[...roles,...requirements],seen=new Map<string,number>();
 const pool=ids.filter(id=>{const key=missionSignature(mission,id,owned[id]),n=seen.get(key)??0;seen.set(key,n+1);return n<mission.maxCompanions;});
 const visit=(start:number,team:string[]):boolean=>{
  if(team.length>=mission.minCompanions&&all.every(r=>companionMissionRequirementSatisfied(r,team,owned)))return true;
  if(team.length>=mission.maxCompanions)return false;
  for(let i=start;i<pool.length;i++)if(visit(i+1,[...team,pool[i]]))return true;
  return false;
 };
 return visit(0,[]);
}
/** The mission as this player gets it. A rolled slot only counts when the player owns at least two companions
 * that could fill it (one of them is often in combat or away) and a complete team is still possible with it,
 * so a roster that could play the mission without the roll is never shut out. Server and app both use this. */
export function companionMissionForRoster(mission:CompanionMissionDefinition,owned:Record<string,OwnedCompanionSnapshot>):CompanionMissionDefinition{
 const {generatedRequirements,...base}=mission;if(!generatedRequirements?.length)return mission;
 const authored=base.requirements??[];
 const ids=Object.keys(owned).sort().filter(id=>{const p=owned[id],d=companionServerDefinition(id);return !!d&&!!p&&p.level>=(mission.minimumLevel??1)&&p.bondLevel>=(mission.minimumBondLevel??1)&&(!mission.requiredRarities||mission.requiredRarities.includes(d.rarity))&&(!mission.requiredOriginId||d.originId===mission.requiredOriginId);});
 const kept:CompanionMissionRequirement[]=[];
 // Without any team for the authored rules the mission is still out of reach: show it as rolled.
 if(!missionTeamExists(base,ids,owned,authored))return {...base,requirements:[...authored,...generatedRequirements]};
 for(const slot of generatedRequirements){
  if(ids.filter(id=>companionMissionRequirementSatisfied(slot,[id],owned)).length<2)continue;
  if(missionTeamExists(base,ids,owned,[...authored,...kept,slot]))kept.push(slot);
 }
 return {...base,requirements:[...authored,...kept]};
}
/** Internal definition-based validator. Callers must resolve trusted catalogue/offer terms first. */
export function validateCompanionMissionDefinitionTeam(definition:CompanionMissionDefinition,input:MissionTeamInput){
 const mission=companionMissionForRoster(definition,input.owned);
 const ids=input.companionIds;if(ids.length<mission.minCompanions||ids.length>mission.maxCompanions)return {ok:false as const,reason:'invalid_mission_team_size'};if(new Set(ids).size!==ids.length)return {ok:false as const,reason:'duplicate_companion'};if((input.expeditionPensLevel??3)<(mission.minimumPenLevel??1))return {ok:false as const,reason:'companion_expedition_pen_tier'};
 const busy=busyCompanionIds(input.assignments);
 for(const id of ids){const p=input.owned[id],d=companionServerDefinition(id);if(!p||!d)return {ok:false as const,reason:'companion_not_owned'};if(input.unavailableCompanionIds?.has(id))return {ok:false as const,reason:'companion_unavailable'};if(busy.has(id))return {ok:false as const,reason:'companion_busy'};if(input.equippedCompanionIds.has(id))return {ok:false as const,reason:'equipped_companion_cannot_be_assigned'};if(input.lockedTrialCompanionIds?.has(id))return {ok:false as const,reason:'trial_companion_cannot_be_assigned'};if((mission.minimumLevel??1)>p.level)return {ok:false as const,reason:'companion_below_mission_level'};if((mission.minimumBondLevel??1)>p.bondLevel)return {ok:false as const,reason:'companion_below_mission_bond'};if(mission.requiredRarities&&!mission.requiredRarities.includes(d.rarity))return {ok:false as const,reason:'companion_rarity_not_allowed'};if(mission.requiredOriginId&&d.originId!==mission.requiredOriginId)return {ok:false as const,reason:'companion_origin_not_allowed'};}
 for(const [role,count] of Object.entries(mission.requiredRoles??{}))if(count&&(roleCounts(ids)[role as keyof ReturnType<typeof roleCounts>]??0)<count)return {ok:false as const,reason:`mission_requires_${role}`};
 for(const requirement of mission.requirements??[])if(!companionMissionRequirementSatisfied(requirement,ids,input.owned))return {ok:false as const,reason:`mission_requirement_${requirement.type}`};
 const power=companionTeamPower(ids,input.owned);return {ok:true as const,mission,power,grade:predictedDefinitionGrade(mission,ids,input.owned),bonusRequirementMet:missionDefinitionBonusSatisfied(mission,ids,input.owned)};
}
export function startCompanionAssignment(input:{accountId:string;missionId:string;companionIds:string[];owned:Record<string,OwnedCompanionSnapshot>;assignments:CompanionAssignment[];equippedCompanionIds:ReadonlySet<string>;lockedTrialCompanionIds?:ReadonlySet<string>;expeditionPensLevel:number;explorationLevel?:number;economy:CompanionEconomyState;serverNowMs:number;requestId:string;unavailableCompanionIds?:ReadonlySet<string>}){
 if(!input.requestId)throw new Error('request_id_required');const refreshed=rolloverCompanionAssignmentStatuses(input.assignments,input.serverNowMs),capacity=scoutingCampCapacity(input.expeditionPensLevel,input.explorationLevel??0),active=refreshed.filter(x=>x.status==='active').length;if(active>=capacity)throw new Error('companion_expedition_pen_capacity');const valid=validateCompanionMissionTeam({...input,assignments:refreshed});if(!valid.ok)throw new Error(valid.reason);const economy=spend(input.economy,valid.mission.costs),seed=`${input.accountId}|${input.requestId}|${valid.mission.id}|${valid.mission.missionVersion}`,assignmentId=`CA_${hash(seed).toString(36)}_${input.serverNowMs.toString(36)}`,reduction=COMPANION_EXPEDITION_PEN_DURATION_REDUCTION[Math.max(0,Math.min(3,Math.floor(input.expeditionPensLevel)))]??0,durationMs=Math.max(60_000,Math.round(valid.mission.durationMs*(1-reduction)));const assignment:CompanionAssignment={assignmentId,missionId:valid.mission.id,companionIds:[...input.companionIds],startedAt:new Date(input.serverNowMs).toISOString(),endsAt:new Date(input.serverNowMs+durationMs).toISOString(),missionVersion:valid.mission.missionVersion,seed,status:'active'};return {economy,assignment,expectedGrade:valid.grade,bonusRequirementMet:valid.bonusRequirementMet,durationMs};
}
type MissionClaimInput={assignment:CompanionAssignment;owned:Record<string,OwnedCompanionSnapshot>;serverNowMs:number;bondstonesClaimedThisWeek:number};
export function claimCompanionAssignment(input:MissionClaimInput){
 return claimCompanionDefinitionAssignment(companionMission(input.assignment.missionId),input);
}
/** Internal reward engine for a trusted, versioned mission definition. Legacy
 * callers continue to resolve their original catalogue by ID. */
export function claimCompanionDefinitionAssignment(mission:CompanionMissionDefinition|undefined,input:MissionClaimInput){
 if(input.assignment.status==='claimed')throw new Error('companion_assignment_already_claimed');if(input.assignment.status==='cancelled')throw new Error('companion_assignment_cancelled');if(input.serverNowMs<Date.parse(input.assignment.endsAt))throw new Error('companion_assignment_not_complete');if(!mission||mission.id!==input.assignment.missionId||mission.missionVersion!==input.assignment.missionVersion)throw new Error('companion_mission_version_unavailable');const completed:CompanionAssignment=input.assignment.status==='active'?{...input.assignment,status:'completed'}:input.assignment,grade=predictedDefinitionGrade(mission,completed.companionIds,input.owned),mult=grade==='S'?1.5:grade==='A'?1.25:grade==='B'?1.1:1,bonusRequirementMet=missionDefinitionBonusSatisfied(mission,completed.companionIds,input.owned),bonusMult=bonusRequirementMet?1.1:1,specialty=bonusRequirementMet?mission.specialtyBonus:undefined,xpMult=specialty?.companionXpMultiplier??1,bondMult=specialty?.bondXpMultiplier??1,materialMult=specialty?.materialMultiplier??1,essenceMult=specialty?.essenceMultiplier??1;const bondstoneRoll=hash(`${completed.seed}|bondstone`)%1000,bondstones=mission.bondstoneEligible&&input.bondstonesClaimedThisWeek<1&&grade!=='C'&&bondstoneRoll<(grade==='S'?60:25)?1:0;const perXp=Math.round(mission.baseRewards.companionXp*mult*xpMult),perBond=Math.max(1,Math.round(mission.baseRewards.bondXp*COMPANION_EXPEDITION_BOND_RATE*mult*bondMult));const chance=Math.min(COMPANION_EXPEDITION_BONUS_CHANCE_CAP,Math.max(0,mission.bonusRewardChanceByGrade?.[grade]??0)),bonusRoll=(hash(`${completed.seed}|bonus`)%10000)/10000,bonusRewardGranted=bonusRequirementMet&&!!mission.bonusRewards&&bonusRoll<chance;const materials:Record<string,number>={};for(const [id,q] of Object.entries(mission.baseRewards.materials??{}))materials[id]=Math.max(1,Math.round(q*mult*materialMult));if(bonusRewardGranted)for(const [id,q] of Object.entries(mission.bonusRewards?.materials??{}))materials[id]=(materials[id]??0)+q;const reward:CompanionAssignmentReward={companionEssence:Math.round(mission.baseRewards.companionEssence*mult*bonusMult*essenceMult)+(bonusRewardGranted?mission.bonusRewards?.companionEssence??0:0),gold:Math.round(mission.baseRewards.gold*mult)+(bonusRewardGranted?mission.bonusRewards?.gold??0:0),companionXp:perXp,bondXp:perBond,bondstones,materials,companionXpById:Object.fromEntries(completed.companionIds.map(id=>[id,perXp])),bondXpById:Object.fromEntries(completed.companionIds.map(id=>[id,perBond])),bonusRewardGranted};return {assignment:{...completed,status:'claimed' as const,claimedAt:new Date(input.serverNowMs).toISOString(),performanceGrade:grade,rewardSnapshot:reward},reward};
}
