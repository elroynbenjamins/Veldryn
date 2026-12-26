/** Local build fixture only. No service credentials, DB mutations or routes. */
import assert from 'node:assert/strict';
import {createCharacter,newGame} from '../../../apps/mobile/src/core/game';
import {characterTotalXpAtLevel} from '../../../apps/mobile/src/core/progression';
import {noviceItemId,noviceSetFor} from '../../../apps/mobile/src/content/novice-sets';
import {CONSTELLATION_POLICY_VERSION_V2} from '../../../apps/mobile/src/core/stat-tree-concept-v2';
import {coopSavedSkillCompilerAvailableV2,deriveOnlineCoopSavedLoadout,deriveOnlineCoopLoadout} from '../../../backend/online/coop-loadout';
import {freezePartyEventBossLoadout,partyEventTierBoss} from '../../../backend/src/server/party/weekly-party-boss-v2';
import {derivePartyEventFormationV1,buildPartyEventFormationEnemiesV1,simulatePartyEventFormationV1} from '../../../backend/src/server/party/weekly-party-formation-v1';
import {PARTY_EVENT_MITIGATION_POLICY_V1 as mitigationPolicy} from '../../../backend/src/server/party/party-event-mitigation-v1';
import type {LoadoutSkillsV2} from '../../../backend/src/server/combat/skill-selection-contract';
const verifiedLevel=25,version=7,start=0,end=7*86400000;
function character(classId:'WAYFINDER'|'DAWNKEEPER',i:number){
 const accountId='party-b-owner-'+i,characterId='party-b-character-'+i;
 const state=createCharacter(newGame(0),classId,'Party B Fixture');
 state.account.longTermAccountScopeId=accountId;
 state.character={...state.character!,id:characterId,level:verifiedLevel,xp:characterTotalXpAtLevel(verifiedLevel),
  equipment:Object.fromEntries(noviceSetFor(classId).slots.map(slot=>[slot,noviceItemId(classId,slot)]))};
 const selection:LoadoutSkillsV2=classId==='WAYFINDER'?{
  specializationId:'v2:spec:wayfinder:deadeye',capstoneId:null,activeSkills:[{skillId:'v2:skill:wayfinder:windshot',variantId:'v2:skill:wayfinder:windshot:gale'}],talentRanks:{},signaturePassiveIds:[],
 }:{
  specializationId:'v2:spec:dawnkeeper:lightbringer',capstoneId:null,activeSkills:[
   {skillId:'v2:skill:dawnkeeper:sun_smite',variantId:'v2:skill:dawnkeeper:sun_smite:searing'},
   {skillId:'v2:skill:dawnkeeper:sunthread',variantId:'v2:skill:dawnkeeper:sunthread:golden_thread'},
   {skillId:'v2:skill:dawnkeeper:beacon_of_hope',variantId:'v2:skill:dawnkeeper:beacon_of_hope:bastion_sun'},
  ],talentRanks:{},signaturePassiveIds:[],
 };
 let reads=0;
 const services={statTreeAuthorityFromMs:1,coopSkillTreeAuthorityFromMs:1,
  rpc:async<T>(name:string,args:Record<string,unknown>):Promise<T>=>{
   assert.equal(name,'read_gameplay_tree_server_v2');reads++;
   assert.deepEqual(args,{p_account_id:accountId,p_character_id:characterId,p_expected_version:version});
   return {accountId,characterId,gameRevision:version,buildRevision:1,classId,characterLevel:verifiedLevel,
    policyVersion:CONSTELLATION_POLICY_VERSION_V2,slotEmpty:false,nodes:[],skills:selection} as T;
  }};
 return {accountId,characterId,state,selection,services,reads:()=>reads};
}
export async function exercisePartyBuild(staging:boolean){
 const source=[character('WAYFINDER',1),character('DAWNKEEPER',2)];
 assert.equal(coopSavedSkillCompilerAvailableV2(),staging);
 if(!staging){
  // Even an otherwise valid selected build cannot enable the private
  // compiler in the production bundle by setting server release times.
  await assert.rejects(deriveOnlineCoopSavedLoadout(source[0].services,source[0].accountId,source[0].state,version,1000,null),/not_available_in_live_edge_bundle|coop_saved_skills_unavailable/);
  const legacy=source.map(s=>deriveOnlineCoopLoadout(s.accountId,s.state,version));
  const actors=legacy.map((r)=>freezePartyEventBossLoadout({selection:{accountId:r.accountId,characterId:r.characterId,loadoutId:r.loadoutId,expectedRevision:r.revision},repository:{getOwnedLoadout:()=>r},eventStartsAtMs:start,eventEndsAtMs:end,nowMs:1000}).actor);
  const formation=derivePartyEventFormationV1({eventId:'private-edge-fixture',family:'broken_caravan',seed:0});
  const enemies=buildPartyEventFormationEnemiesV1(partyEventTierBoss('broken_caravan',2,verifiedLevel,1,'standard'),formation);
  assert.throws(()=>simulatePartyEventFormationV1({seed:'stubbed-b',players:actors,enemies,maxDurationMs:12000},formation,'healers_first'),/not_available_in_live_edge_bundle/);
  assert.throws(()=>simulatePartyEventFormationV1({seed:'stubbed-b-mitigation',players:actors,enemies,maxDurationMs:12000},formation,'healers_first',undefined,Object.fromEntries(actors.map(a=>[a.id,{policy:mitigationPolicy,ward:.4,penetration:.4}]))),/not_available_in_live_edge_bundle/);
  return {compiler:false,formation:false};
 }
 const records=await Promise.all(source.map(s=>deriveOnlineCoopSavedLoadout(s.services,s.accountId,s.state,version,1000,null,mitigationPolicy)));
 assert.ok(source.every(s=>s.reads()===1),'exact trusted saved skill read for each member');
 assert.deepEqual(records[0].abilities.map(a=>a.id),['WF_SHOT:v2:0']);
 assert.equal(records[0].stats.combatV2?.resource,'focus');
 assert.deepEqual(records[1].abilities.map(a=>a.id),['DK_SMITE:v2:0','DK_HOT:v2:0','SK2_BEACON_OF_HOPE:v2:0']);
 assert.equal(records[1].stats.combatV2?.resource,'radiance');
 const frozen=records.map(record=>freezePartyEventBossLoadout({
  selection:{accountId:record.accountId,characterId:record.characterId,loadoutId:record.loadoutId,expectedRevision:record.revision},
  repository:{getOwnedLoadout:()=>record},eventStartsAtMs:start,eventEndsAtMs:end,nowMs:1000,
 }));
 const actors=JSON.parse(JSON.stringify(frozen)).map((r:typeof frozen[number])=>r.actor);
 const eventId='private-edge-fixture',family='broken_caravan' as const;
 const seed=Array.from({length:64},(_,i)=>i).find(i=>derivePartyEventFormationV1({eventId,family,seed:i}).enemies.some(e=>e.role==='healer'))!;
 const formation=derivePartyEventFormationV1({eventId,family,seed});
 const enemies=buildPartyEventFormationEnemiesV1(partyEventTierBoss(family,2,verifiedLevel,1,'standard'),formation);
 const input={seed:'actual-selected-slot-build',players:actors,enemies,maxDurationMs:20000};
 const mitigation=Object.fromEntries(frozen.map(row=>{assert.equal(row.partyEventMitigation?.policy,mitigationPolicy);return [row.characterId,row.partyEventMitigation!];}));
 const withMitigation=simulatePartyEventFormationV1(input,formation,'healers_first',undefined,mitigation);
 assert.ok(withMitigation.events.some(e=>e.type==='damage'&&e.actorId===source[0].characterId));
 assert.deepEqual(withMitigation,simulatePartyEventFormationV1(JSON.parse(JSON.stringify(input)),formation,'healers_first',undefined,mitigation));
 const first=simulatePartyEventFormationV1(input,formation,'healers_first'),boss=simulatePartyEventFormationV1(input,formation,'boss_first');
 const firstTarget=(result:typeof first)=>result.events.find(e=>e.type==='damage'&&e.actorId===source[0].characterId&&e.abilityId==='WF_SHOT:v2:0')?.targetId;
 assert.equal(firstTarget(first),formation.enemies.find(e=>e.role==='healer')!.enemyId);
 assert.equal(firstTarget(boss),'PARTY_EVENT_BOSS');
 assert.ok(first.events.some(e=>e.abilityId==='DK_SMITE:v2:0'&&e.type==='damage'));
 assert.ok(first.events.some(e=>e.type==='resource_gain'||e.type==='resource_spend'),'actual V2 resource runtime executes');
 assert.ok(first.formationFrames.length>0);
 assert.deepEqual(first,simulatePartyEventFormationV1(JSON.parse(JSON.stringify(input)),formation,'healers_first'));
 return {compiler:true,formation:true,selectedSkills:records.map(r=>r.abilities.map(a=>a.id)),frames:first.formationFrames.length};
}
