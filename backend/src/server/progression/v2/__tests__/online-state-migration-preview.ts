import {previewOnlineSnapshotMigrationV2,previewLegacySingleCharacterSnapshotMigrationV2,previewVerifiedOwnedSnapshotMigrationV2,captureLegacySnapshotPreservationV2,reviewRetainedRegionAccessV2} from '../online-state-migration-preview';
import {
  legacySkillTotalXpAtLevelV1,legacyCombatLevelFromXpV1,
} from '../legacy-migration-preview';
import {overallLevelFromXpV2,professionLevelFromXpV2} from '../character-progression';

const account='11111111-1111-4111-8111-111111111111';
const activeId='22222222-2222-4222-8222-222222222222';
const parkedId='33333333-3333-4333-8333-333333333333';
const live={
  account_id:account,character_id:activeId,revision:19,
  state:{
    character:{id:activeId,level:5,xp:0},
    skills:[
      {skillId:'smithing',xp:legacySkillTotalXpAtLevelV1(96),level:96},
      {skillId:'mining',xp:legacySkillTotalXpAtLevelV1(1),level:1},
    ],
    otherCharacters:[{
      character:{id:parkedId,level:45,xp:0},
      skills:[{skillId:'fishing',xp:legacySkillTotalXpAtLevelV1(30),level:30}],
      inventory:{stacks:[]},
    }],
  },
};
const eq=(a:unknown,b:unknown,label:string)=>{
  if(a!==b)throw Error(label+': expected '+String(b)+' got '+String(a));
};
const fails=(action:()=>unknown,label:string)=>{
  let threw=false;try{action()}catch{threw=true}
  if(!threw)throw Error(label);
};
const before=JSON.stringify(live);
const result=previewOnlineSnapshotMigrationV2(live);
eq(result.accountId,account,'owner retained');
eq(result.expectedSnapshotRevision,19,'snapshot revision must be checked during eventual commit');
eq(result.characters.length,2,'active + parked preserved');
eq(result.characters[0].characterId,activeId,'active character exact');
eq(result.characters[0].savedCombatLevel,5,'combat level unchanged');
eq(result.characters[0].savedCombatXp,0,'combat xp unchanged');
eq(result.characters[0].proposedCombat.level,1,'proposed combat level derived from XP');
eq(result.characters[0].proposedCombat.requiresSavedLevelReconciliation,true,'saved-level drift flagged');
eq(result.characters[1].proposedCombat.requiresAccessReview,true,'parked access flagged');
eq(overallLevelFromXpV2(result.characters[0].overallCharacterXp),96,'pure smith overall level');
eq(professionLevelFromXpV2(result.characters[0].mappedProfessionXp.smithing!),96,'smithing skill remains 96');
eq(result.characters[1].characterId,parkedId,'parked character exact');
eq(overallLevelFromXpV2(result.characters[1].overallCharacterXp),45,'parked combat level preserved');
eq(professionLevelFromXpV2(result.characters[1].mappedProfessionXp.fishing!),30,'parked fishing remains');
eq(JSON.stringify(live),before,'migration is read only');
eq(result.preservesSourceSnapshot,true,'original JSON state never rewritten');

const nullActive={
  ...live,character_id:null,state:{...live.state,character:null,skills:[],otherCharacters:[]},
};
eq(previewOnlineSnapshotMigrationV2(nullActive).characters.length,0,'new account without character');
const drift={
  ...live,state:{...live.state,character:{id:activeId,level:30,xp:0},
    skills:[{skillId:'smithing',xp:legacySkillTotalXpAtLevelV1(20),level:26}],
    otherCharacters:[]},
};
const driftProj=previewOnlineSnapshotMigrationV2(drift).characters[0];
eq(overallLevelFromXpV2(driftProj.overallCharacterXp),30,'cached Combat 30 vs XP1 must preserve cached level');
eq(professionLevelFromXpV2(driftProj.mappedProfessionXp.smithing!),26,'cached Smithing 26 vs XP20 preserved');
eq(legacyCombatLevelFromXpV1(driftProj.savedCombatXp),1,'stored combat XP unchanged even if drift');
fails(()=>previewOnlineSnapshotMigrationV2({...live,character_id:parkedId}),'active character mismatch');
fails(()=>previewOnlineSnapshotMigrationV2({...live,revision:-1}),'negative revision');
fails(()=>previewOnlineSnapshotMigrationV2({...live,state:{...live.state,otherCharacters:[{character:live.state.character,skills:live.state.skills}]}}),'duplicate character');
fails(()=>previewOnlineSnapshotMigrationV2({...live,state:{...live.state,skills:[...live.state.skills,live.state.skills[0]]}}),'duplicate skill');
fails(()=>previewOnlineSnapshotMigrationV2({...live,state:{...live.state,skills:[{skillId:'injected',level:100,xp:9999999}]}}),'unknown skill');
fails(()=>previewOnlineSnapshotMigrationV2({...live,state:{...live.state,character:{id:activeId,level:0,xp:0}}}),'invalid combat level');
console.log('PASS: current online_game_states JSON active/parked migration projection, drift recovery, authorization identifiers and immutable legacy saves');

const {otherCharacters: omittedRoster,...legacyState}=live.state;
const oldSingle={...live,state:legacyState};
const rosterProof={accountId:account,gameRevision:19,completeOwnedCharacterIds:[activeId]};
const legacyBefore=JSON.stringify(oldSingle);
fails(()=>previewOnlineSnapshotMigrationV2(oldSingle),'strict path still rejects missing roster');
const legacyProjection=previewLegacySingleCharacterSnapshotMigrationV2(oldSingle,rosterProof);
eq(legacyProjection.characters.length,1,'verified legacy single character');
eq(legacyProjection.characters[0].characterId,activeId,'legacy active exact');
eq(JSON.stringify(legacyProjection.characters[0]),JSON.stringify(result.characters[0]),'same projection as explicit roster');
eq(JSON.stringify(oldSingle),legacyBefore,'legacy source remains byte-equivalent JSON');
for(const proof of [
  {...rosterProof,accountId:parkedId},
  {...rosterProof,gameRevision:18},
  {...rosterProof,completeOwnedCharacterIds:[]},
  {...rosterProof,completeOwnedCharacterIds:[activeId,parkedId]},
  {...rosterProof,completeOwnedCharacterIds:[activeId,activeId]},
  {...rosterProof,completeOwnedCharacterIds:[parkedId]},
  {...rosterProof,completeOwnedCharacterIds:Array(1)},
])fails(()=>previewLegacySingleCharacterSnapshotMigrationV2(oldSingle,proof),'reject incomplete or mismatched relational roster');
for(const otherCharacters of [null,undefined,{},[],[live.state.otherCharacters[0]]])
  fails(()=>previewLegacySingleCharacterSnapshotMigrationV2({...oldSingle,state:{...legacyState,otherCharacters}},rosterProof),'never override explicit roster');
fails(()=>previewLegacySingleCharacterSnapshotMigrationV2({...oldSingle,character_id:null},rosterProof),'no active identity');
fails(()=>previewLegacySingleCharacterSnapshotMigrationV2({...oldSingle,state:{...legacyState,character:null}},rosterProof),'no active character');
fails(()=>previewLegacySingleCharacterSnapshotMigrationV2({...oldSingle,state:{...legacyState,character:{...legacyState.character,id:parkedId}}},rosterProof),'wrong active identity');
console.log('PASS: omitted legacy roster requires exact relational identity and revision; no source mutation');

const huntingBase={skillId:'hunting',xp:0,level:1};
const stagingShape={...oldSingle,state:{...legacyState,skills:[...legacyState.skills,huntingBase]}};
const stagingBefore=JSON.stringify(stagingShape);
const stagingProjection=previewLegacySingleCharacterSnapshotMigrationV2(stagingShape,rosterProof).characters[0];
eq(JSON.stringify(stagingProjection.unmappedLegacySkills.hunting),JSON.stringify({xp:0,level:1}),'untrained Hunting preserved');
eq(stagingProjection.requiresLegacySkillPolicy,false,'untrained historical row does not require XP policy');
eq(JSON.stringify(stagingProjection.mappedProfessionXp),JSON.stringify(legacyProjection.characters[0].mappedProfessionXp),'no inferred Hunting profession XP');
eq(stagingProjection.overallCharacterXp,legacyProjection.characters[0].overallCharacterXp,'no invented overall XP');
eq(JSON.stringify(stagingShape),stagingBefore,'source untouched');
const progressedHunting={skillId:'hunting',xp:12345,level:99};
const progressed={...live,state:{...live.state,skills:[...live.state.skills,progressedHunting],otherCharacters:[{...live.state.otherCharacters[0],skills:[...live.state.otherCharacters[0].skills,progressedHunting]}]}};
const progressedProjection=previewOnlineSnapshotMigrationV2(progressed);
for(const [i,p] of progressedProjection.characters.entries()){
  eq(JSON.stringify(p.unmappedLegacySkills.hunting),JSON.stringify({xp:12345,level:99}),'exact historical Hunting XP/level, including parked characters');
  eq(p.requiresLegacySkillPolicy,true,'progressed Hunting blocks future conversion pending policy');
  eq(p.overallCharacterXp,result.characters[i].overallCharacterXp,'no unapproved overall XP grant');
}
fails(()=>previewLegacySingleCharacterSnapshotMigrationV2({...stagingShape,state:{...stagingShape.state,skills:[...stagingShape.state.skills,huntingBase]}},rosterProof),'duplicate Hunting rejected');
for(const invalid of [{...huntingBase,xp:-1},{...huntingBase,level:101},{...huntingBase,xp:0.5}])
  fails(()=>previewLegacySingleCharacterSnapshotMigrationV2({...oldSingle,state:{...legacyState,skills:[...legacyState.skills,invalid]}},rosterProof),'malformed Hunting rejected');
console.log('PASS: staging-shaped legacy Hunting preservation, no inferred XP, progressed policy gate, duplicate rejection');

const withCombinedSource={...live,state:{...live.state,
 character:{...live.state.character,classId:'BASTION',classSkills:[{skillId:'guardcraft',xp:0,level:1},{skillId:'warding',xp:0,level:1}],classSkillRemainders:{guardcraft:.75,warding:.5}},
 otherCharacters:[{...live.state.otherCharacters[0],character:{...live.state.otherCharacters[0].character,classId:'WAYFINDER',classSkills:[{skillId:'marksmanship',xp:0,level:1},{skillId:'tracking',xp:0,level:1}]}}]}};
const combinedBefore=JSON.stringify(withCombinedSource);
const combinedProjection=previewOnlineSnapshotMigrationV2(withCombinedSource);
eq(combinedProjection.characters[0].combinedClassSkill?.combined.xp,1,'active combined fractional XP carries whole point');
eq(combinedProjection.characters[0].combinedClassSkill?.combined.fractionalXp,.25,'active combined fractional conservation');
eq(combinedProjection.characters[1].combinedClassSkill?.combined.classId,'WAYFINDER','parked class skill identity');
eq(combinedProjection.characters[1].requiresClassSkillMigrationPolicy,false,'verified pair needs no missing-source policy');
eq(result.characters[0].requiresClassSkillMigrationPolicy,true,'missing pair blocks migration rather than zeroing');
eq(JSON.stringify(withCombinedSource),combinedBefore,'combined projection never mutates legacy state');
console.log('PASS: active and parked combined class skill migration; absent source policy gate');

/** Full-roster proof and all-field legacy preservation guard. Synthetic
 * values use persisted GameState field names, never actual player data. */
const fullProof={accountId:account,gameRevision:19,completeOwnedCharacterIds:[parkedId,activeId]};
eq(previewVerifiedOwnedSnapshotMigrationV2(live,fullProof).characters.length,2,'complete roster regardless relational ordering');
for(const ids of [[activeId],[parkedId],[activeId,activeId],[activeId,parkedId,account],[]])
 fails(()=>previewVerifiedOwnedSnapshotMigrationV2(live,{...fullProof,completeOwnedCharacterIds:ids}),'missing/foreign/duplicate roster rejected');
fails(()=>previewVerifiedOwnedSnapshotMigrationV2(live,{...fullProof,gameRevision:18}),'stale roster rejected');
eq(previewVerifiedOwnedSnapshotMigrationV2(oldSingle,rosterProof).characters.length,1,'legacy omission still requires exact proof');
eq(previewVerifiedOwnedSnapshotMigrationV2(nullActive,{...fullProof,completeOwnedCharacterIds:[]}).characters.length,0,'empty account verified');
const saved={...live,state:{...live.state,
 character:{...live.state.character,gold:1423,equipment:{weapon:'copy-01'}},
 inventory:{stacks:[{itemId:'MOSS_FIBER',quantity:24}]},
 bank:{stacks:[{itemId:'SUNSTONE_ORE',quantity:14}]},
 overflow:{stacks:[{itemId:'MOSS_FIBER',quantity:1}]},
 activity:{kind:'processing',targetId:'existing-recipe',remaining:3,queue:[{targetId:'existing-node'}]},
 account:{premiumCurrencyBalance:120,entitlements:{vip:true,founder:true},
 craftedGearInstances:[{id:'copy-01',quality:0,rarity:'rare'}],
 craftedGatheringToolInstances:[{id:'tool-copy-01',quality:100}],
 equipmentCraftingQueue:[{id:'reserved-forge-job'}],gemPouch:{stacks:[]},
 unlockedCosmeticPetIds:['pet-1'],eventCurrencyBalanceById:{frostfall:32},
 unknownFutureField:{retained:true}},
 otherCharacters:[{...live.state.otherCharacters[0],inventory:{stacks:[{itemId:'old-gear',quantity:1}]}}],
 settings:{lockedItemIds:['copy-01'],favoriteItemIds:['old-gear']},
 unknownLegacyField:{explicitNull:null,values:[0,false,'']},
}};
const clone=()=>JSON.parse(JSON.stringify(saved));
const guard=captureLegacySnapshotPreservationV2(saved);
eq(guard.expectedSnapshotRevision,19,'revision pinned');
guard.assertUnchanged(clone());
const reordered=clone();reordered.state=Object.fromEntries(Object.entries(reordered.state).reverse());guard.assertUnchanged(reordered);
for(const mutate of [
 (r:any)=>r.state.character.gold++,
 (r:any)=>delete r.state.character.equipment,
 (r:any)=>r.state.inventory.stacks[0].quantity--,
 (r:any)=>r.state.bank.stacks=[],
 (r:any)=>r.state.overflow.stacks=[],
 (r:any)=>r.state.otherCharacters[0].inventory.stacks=[],
 (r:any)=>r.state.activity.remaining--,
 (r:any)=>r.state.activity.queue=[],
 (r:any)=>r.state.account.premiumCurrencyBalance=0,
 (r:any)=>r.state.account.entitlements.vip=false,
 (r:any)=>r.state.account.craftedGearInstances[0].quality=100,
 (r:any)=>r.state.account.craftedGatheringToolInstances=[],
 (r:any)=>r.state.account.equipmentCraftingQueue=[],
 (r:any)=>delete r.state.account.gemPouch,
 (r:any)=>r.state.account.unlockedCosmeticPetIds=[],
 (r:any)=>r.state.account.eventCurrencyBalanceById.frostfall=0,
 (r:any)=>r.state.settings.lockedItemIds=[],
 (r:any)=>delete r.state.account.unknownFutureField,
 (r:any)=>delete r.state.unknownLegacyField.explicitNull,
 (r:any)=>r.state.unknownLegacyField.values.reverse(),
 (r:any)=>r.revision++,
 (r:any)=>r.character_id=parkedId,
 (r:any)=>r.account_id=parkedId,
 (r:any)=>r.state.unknownLegacyField.values.push(undefined),
]){
 const candidate=clone();mutate(candidate);
 fails(()=>guard.assertUnchanged(candidate),'all-field save mutation rejected');
}
const mutable=clone(),immutableGuard=captureLegacySnapshotPreservationV2(mutable);
mutable.state.account.premiumCurrencyBalance++;
fails(()=>immutableGuard.assertUnchanged(mutable),'capture not aliased to mutable source');
console.log('PASS: complete roster proof and sidecar-only legacy row preservation including inventory, custody, currencies, entitlements, reservations and unknown fields');

// R35: exact legacy anchor, cap and parked projection without save mutation.
const anchored={...live,state:{...live.state,character:{...live.state.character,level:40,xp:4842232},otherCharacters:[{...live.state.otherCharacters[0],character:{...live.state.otherCharacters[0].character,level:100,xp:Number.MAX_SAFE_INTEGER}}]}};
const anchorBefore=JSON.stringify(anchored);
const projected=previewVerifiedOwnedSnapshotMigrationV2(anchored,{accountId:account,gameRevision:19,completeOwnedCharacterIds:[activeId,parkedId]});
eq(projected.characters[0].proposedCombat.level,30,'exact 40 to 30 anchor');
eq(projected.characters[0].proposedCombat.xp,4842232,'lifetime XP preserved');
eq(projected.characters[0].proposedCombat.requiresAccessReview,true,'level reduction requires review');
eq(projected.characters[0].proposedCombat.requiresSavedLevelReconciliation,false,'consistent old level');
eq(projected.characters[1].proposedCombat.level,60,'parked cap');
eq(projected.characters[1].proposedCombat.xp,Number.MAX_SAFE_INTEGER,'no lifetime XP truncation');
eq(JSON.stringify(anchored),anchorBefore,'full snapshot immutable');

const regionProof={accountId:account,gameRevision:19,characters:[
 {characterId:activeId,legacyTravelRegions:['ASTERFALL','SUNSCAR'],candidateTravelRegions:['ASTERFALL']},
 {characterId:parkedId,legacyTravelRegions:['ASTERFALL','SUNSCAR','FROSTMARCH'],candidateTravelRegions:['ASTERFALL','SUNSCAR']},
]};
const lost=reviewRetainedRegionAccessV2(anchored,fullProof,regionProof);
eq(lost.regionAccessReviewPassed,false,'cutover rejects loss of prior travel access');
eq(lost.characters[0].missingRetainedRegions.join(','),'SUNSCAR','active loss explicit');
eq(lost.characters[1].missingRetainedRegions.join(','),'FROSTMARCH','parked loss explicit');
eq(lost.releaseEnabled,false,'review not activation');
const retained={...regionProof,characters:regionProof.characters.map(e=>({...e,candidateTravelRegions:[...e.legacyTravelRegions]}))};
eq(reviewRetainedRegionAccessV2(anchored,fullProof,retained).regionAccessReviewPassed,true,'exact verified prior launch access retained');
const ashlands={...retained,characters:[retained.characters[0],{...retained.characters[1],legacyTravelRegions:[...retained.characters[1].legacyTravelRegions,'ASHLANDS']}]};
const deferred=reviewRetainedRegionAccessV2(anchored,fullProof,ashlands);
eq(deferred.regionAccessReviewPassed,false,'deferred legacy access needs explicit resolution');
eq(deferred.characters[1].deferredLegacyRegions.join(','),'ASHLANDS','future region is not silently discarded');
for(const bad of [
 {...retained,accountId:parkedId},
 {...retained,gameRevision:18},
 {...retained,characters:[retained.characters[0]]},
 {...retained,characters:Array(2)},
 {...retained,characters:[retained.characters[0],retained.characters[0]]},
 {...retained,characters:[retained.characters[0],{...retained.characters[1],characterId:account}]},
 {...retained,characters:[retained.characters[0],{...retained.characters[1],legacyTravelRegions:[]}]},
 {...retained,characters:[retained.characters[0],{...retained.characters[1],legacyTravelRegions:['ASTERFALL','FROSTMARCH','FROSTMARCH']}]},
 {...retained,characters:[retained.characters[0],{...retained.characters[1],candidateTravelRegions:['ASHLANDS']}]},
 {...retained,characters:[retained.characters[0],{...retained.characters[1],candidateTravelRegions:['__proto__']}]},
])fails(()=>reviewRetainedRegionAccessV2(anchored,fullProof,bad),'invalid or stale region evidence denied');
eq(JSON.stringify(anchored),anchorBefore,'region check never rewrites persisted location or XP');
console.log('PASS: retained region access acceptance, full roster and deferred Ashlands fence');
