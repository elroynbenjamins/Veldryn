import assert from 'node:assert/strict';
import type {CombatantDefinition,CombatInput,CombatV2Resource} from '../src/server/combat/types';
import {launchPlayer} from '../src/server/combat/content/launch-combat';
import {EQUIPMENT_V2_TRAIT_ENGINE_POLICY,type VerifiedV2EquipmentEffectSource} from '../src/server/combat/v2/equipment-trait-engine-authority';
import {enemyV2SnapshotDigest} from '../src/server/combat/v2/enemy-engine-authority';
import {PARTY_EVENT_BOSS_TRAITS_V90_VERSION,preparePartyEventBossTraitKitV90} from '../src/server/party/weekly-party-boss-traits-v90';
import type {WeeklyPartyFamily,WeeklyPartyDifficulty} from '../src/server/party/weekly-party-events-v2';
import {PARTY_EVENT_EQ2_TRAIT_V92_VERSION,PARTY_EVENT_EQ2_TRAIT_V92_MAX_MS,simulateFrozenPartyEventEquipmentV92,type FrozenPartyEventV92Witness,type VerifiedPartyEventV92Ports} from '../src/server/party/weekly-party-event-eq2-traits-v92';
import {CONSTELLATION_POLICY_VERSION_V2} from '../src/server/combat/v2/stat-tree-constellation-authority';
import {reviewFrozenPartyEventOutcomeV96} from '../src/server/party/weekly-party-event-replay-v96';
import {reviewChoicePartyEventFinaleV2} from './choice-loadout-party-event-review';
const families:readonly WeeklyPartyFamily[]=[
 'broken_caravan','nightfall_hunt','broken_wards','lost_reliquary',
];
const names:Record<WeeklyPartyFamily,string>={
 broken_caravan:'Roadbreaker Captain',nightfall_hunt:'Nightfall Alpha',
 broken_wards:'The Unbound Guardian',lost_reliquary:'Reliquary Sentinel',
};
const difficulties:readonly WeeklyPartyDifficulty[]=['standard','veteran','heroic'];
const difficultyScales:Record<WeeklyPartyDifficulty,number>={
 standard:1,veteran:1.2,heroic:1.4,
};
const players:[string,CombatV2Resource][]=[
 ['Ironwarden','guard'],['Dawnkeeper','radiance'],
 ['Wayfinder','focus'],['Ravager','fury'],
];
const weekStartsAtMs=Date.UTC(2026,10,9,0,0,0);
const weekEndsAtMs=weekStartsAtMs+7*86400000;

function legacyBoss(family:WeeklyPartyFamily,difficulty:WeeklyPartyDifficulty,
 size:number,tier:number):CombatantDefinition{
 const scale=difficultyScales[difficulty];
 return {
  id:'PARTY_EVENT_BOSS',name:names[family],team:'enemies',role:'enemy',
  boss:true,level:25+2*(tier-1),
  stats:{
   maxHp:Math.round(size*5400*Math.pow(1.42,tier-1)*scale),
   attackPower:Math.round(355*Math.pow(1.20,tier-1)*scale),
   healingPower:0,
   defense:Math.round(520*Math.pow(1.16,tier-1)*scale),
   accuracy:750,evasion:110,critChance:.045,critMultiplier:1.4,haste:.03,
  },
  basicAttackMs:2700,basicAttackCoeff:.8,
  abilities:[
   {id:'PE_BOSS_SLAM',name:'Overwhelming Strike',cooldownMs:6900,
    castTimeMs:400,target:'current_target',priority:80,
    effects:[{kind:'damage',coeff:1.15}]},
   {id:'PE_BOSS_PULSE',name:'Rising Threat',cooldownMs:12000,
    castTimeMs:900,target:'all_enemies',priority:85,interruptible:true,
    effects:[{kind:'damage',coeff:.38+Math.min(.3,.03*tier)}]},
  ],
  phases:[{id:'ENRAGE',hpPct:.35,target:'self',
   effects:[{kind:'buff',tag:'damage_done',
    value:Math.min(.35,.07+.015*tier),durationMs:90_000}]}],
 };
}
function fixture(
 family:WeeklyPartyFamily,difficulty:WeeklyPartyDifficulty,
 partySize:number,tier:number,traits=true,
){
 const heroes=players.slice(0,partySize).map(([classId,resource],i)=>{
  const actor=launchPlayer(classId,25);
  return {...actor,id:'QA_V92_ACTOR_'+i,
   combatV2:{version:2 as const,resource,specializationId:'QA_V92_SPEC_'+classId}};
 });
 const sources:VerifiedV2EquipmentEffectSource[]=heroes.map(
  (actor,i):VerifiedV2EquipmentEffectSource=>({
  source:'server-persisted-equipment-v2',policy:EQUIPMENT_V2_TRAIT_ENGINE_POLICY,
  revision:3,accountId:'QA_ACCOUNT_'+i,characterId:'QA_CHAR_'+i,
  actorId:actor.id,ownedEquippedInstanceIds:['QA_COPY_'+i],
  equipmentReceiptDigest:(i+1).toString(16).repeat(64),
  basicAttackDamagePct:traits?2.5:0,
  abilityDamagePct:traits?3.5:0,
  reflectDamagePct:traits&&i===0?1.2:0,
  traits:traits?[{instanceId:'QA_COPY_'+i,traitId:
   i===0?'thornbound_riposte':i===1?'mending_echo':'sword_dance'}]:[],
 }));
 const boss=preparePartyEventBossTraitKitV90(
  legacyBoss(family,difficulty,partySize,tier),family,tier,true);
 const eventId='QA_EVENT_'+family;
 const seed=['QA_V92',family,difficulty,partySize,tier,traits?'trait':'plain'].join('_');
 const combat:CombatInput={
  seed,players:heroes,enemies:[boss],maxDurationMs:PARTY_EVENT_EQ2_TRAIT_V92_MAX_MS,
 };
 const witness:FrozenPartyEventV92Witness={
  source:'server-persisted-party-boss-v92',
  ruleset:PARTY_EVENT_EQ2_TRAIT_V92_VERSION,
  phaseKitVersion:PARTY_EVENT_BOSS_TRAITS_V90_VERSION,
  mode:'new-run-only',encounterId:seed,
  eventId,partyId:'QA_PARTY_1',family,difficulty,tier,
  revision:2,seed,weekStartsAtMs,weekEndsAtMs,
  frozenAtMs:weekEndsAtMs-3600000,
  settlementAtMs:weekEndsAtMs+3600000,
  roster:sources.map(source=>({
   accountId:source.accountId,characterId:source.characterId,
   actorId:source.actorId,receiptRevision:source.revision,
   equipmentReceiptDigest:source.equipmentReceiptDigest,
  })),
 };
 // QA fixture only! Real deployment MUST independently load and lock these
 // records from V11/V18/V23/V87 and equipped-item storage. This fake callback
 // is *never* an approved persistence or victory source.
 const ports:VerifiedPartyEventV92Ports={verifyPersisted:(w,s,d)=>
  d===enemyV2SnapshotDigest({
   witness:w,combatDigest:enemyV2SnapshotDigest(combat),sources:s,
  })};
 return {witness,combat,sources,ports};
}
function denied(fn:()=>unknown,needle:string){
 let error:unknown;
 try{fn();}catch(caught:unknown){error=caught;}
 assert.ok(error!==undefined&&String(error).includes(needle),
  'expected '+needle+', got '+String(error));
}

const f=fixture('broken_caravan','standard',4,1,false);
const members=f.witness.roster.map((m,i)=>({source:{actorId:m.actorId,accountId:m.accountId,characterId:m.characterId,classId:(['IRONWARDEN','DAWNKEEPER','WAYFINDER','RAVAGER'] as const)[i],level:25,revision:4,policyVersion:CONSTELLATION_POLICY_VERSION_V2,selectedNodeIds:i===2?['WAYFINDER:2:t1','WAYFINDER:2:t2']:[]},choiceDigest:enemyV2SnapshotDigest(m),gameRevision:3}));
const orders=[{stage:1 as const,kind:'required' as const,itemId:'MOSS_FIBER',category:'wood' as const,tier:1 as const,quantity:10,donatedQuantity:10,estimatedGatherSeconds:100}];
const witness:FrozenPartyEventV92Witness={...f.witness,choiceReview:{policy:'party-choice-preparation-v1',members,orders}};
let verified=0;
const ports:VerifiedPartyEventV92Ports={verifyPersisted:(w,s,d)=>{verified++;return !!w.choiceReview&&s.length===4&&/^[a-f0-9]{64}$/.test(d);}};
const input={...f,witness,ports};
const first=reviewFrozenPartyEventOutcomeV96(input,true);
assert.equal(first.review.replayCount,2);assert.equal(first.review.rewardGranted,false);assert.equal(verified,2);
assert.equal(first.result.players[2].definition.stats.attackPower,f.combat.players[2].stats.attackPower+1);
assert.equal(first.result.players[2].definition.alchemyModifiers?.outgoing,1.015);
assert.deepEqual(reviewFrozenPartyEventOutcomeV96(input,true).review,first.review);
denied(()=>simulateFrozenPartyEventEquipmentV92({...input,witness:{...witness,choiceReview:{...witness.choiceReview!,members:members.map((m,i)=>i===0?{...m,source:{...m.source,accountId:'foreign'}}:m)}}},true),'choice_scope');
denied(()=>simulateFrozenPartyEventEquipmentV92({...input,ports:{verifyPersisted:()=>false}},true),'persisted_ledger_not_verified');
denied(()=>simulateFrozenPartyEventEquipmentV92({...input,witness:{...witness,choiceReview:{...witness.choiceReview!,orders:[{...orders[0],donatedQuantity:11}]}}},true),'invalid_supply_receipt');
const points=Object.fromEntries(witness.roster.map((m,i)=>[m.accountId,[0,5,15,60][i]]));
const finale=reviewChoicePartyEventFinaleV2({witness,players:f.combat.players,sources:f.sources,personalPoints:points,ports},()=>true,true);
assert.equal(finale.rewardGranted,false);assert.equal(finale.claimable,false);
assert.ok(finale.tiers.length>=1&&finale.tiers.length<=12);
assert.ok(finale.performanceBand>=1&&finale.performanceBand<=6);
assert.deepEqual(finale.contributions.map(m=>m.offers.length),[0,1,3,3]);
denied(()=>reviewChoicePartyEventFinaleV2({witness,players:f.combat.players,sources:f.sources,personalPoints:points,ports},()=>false,true),'week_unverified');
console.log('PASS: saved Party Event choices, completed supplies, exact V90 boss and traits, deterministic V96 review, canonical reward band and EP eligibility; no grants');
