import {buildOwnedCompanionCombatant} from '../combat-adapter';
import {activeCompanionTechnique,companionSignatureTechnique,companionTechniques} from '../content';
import {clearCompanionTechnique,selectCompanionTechnique,techniqueUnlocked} from '../progression-v2';
import type {CompanionEconomyState,OwnedCompanionSnapshot} from '../domain';
const ok=(v:unknown,m:string)=>{if(!v)throw new Error(m)};const eq=(a:unknown,b:unknown,m:string)=>{if(a!==b)throw new Error(`${m}: expected ${String(b)}, got ${String(a)}`)};const throws=(f:()=>unknown,m:string)=>{let did=false;try{f()}catch{did=true}if(!did)throw new Error(m)};
const p=(ascensionTier:0|1|2|3,bondLevel:number,selectedTechniqueId?:string):OwnedCompanionSnapshot=>({companionId:'UNIT_015',level:25,xp:0,ascensionTier,bondLevel,bondXp:0,bondTraitUnlocked:bondLevel>=10,selectedTechniqueId});const economy:CompanionEconomyState={gold:10000,companionEssence:1000,bondstones:2,materials:{}};
// 19 Either progression route unlocks the Technique; neither route alone below threshold does.
ok(!techniqueUnlocked(p(1,6),'UNIT_015_FORTIFIED'),'Technique unlocked below both thresholds');ok(techniqueUnlocked(p(2,6),'UNIT_015_FORTIFIED'),'Ascension II did not unlock Technique');ok(techniqueUnlocked(p(1,7),'UNIT_015_FORTIFIED'),'Bond 7 did not unlock Technique');
// 2.0.6: exactly one Technique exists per companion, and it is the tank's first-path id.
eq(companionTechniques('UNIT_015').length,1,'Companion offered more than one Technique');
eq(companionSignatureTechnique('UNIT_015')?.id,'UNIT_015_FORTIFIED','Signature Technique id changed');
// 20 It resolves from the unlock alone, with nothing selected and nothing paid.
const ready=p(2,6);
ok(!activeCompanionTechnique(p(1,6)),'Locked Technique resolved as active');
eq(activeCompanionTechnique(ready)?.id,'UNIT_015_FORTIFIED','Unlocked Technique did not resolve automatically');
const auto=buildOwnedCompanionCombatant(ready,{mode:'companion_trial'});
ok(auto.abilities[0].tags?.some(x=>x.includes('shield_strength:0.18')),'Solar Shell Technique missing without a selection');
// 22 There is no second path to switch to, at any price.
throws(()=>selectCompanionTechnique(ready,'UNIT_015_REFLECTIVE',economy),'Retired second Technique path was accepted');
const poor={...economy,gold:0,companionEssence:0},snap=JSON.stringify(poor);
throws(()=>selectCompanionTechnique(ready,'UNIT_015_REFLECTIVE',poor),'Retired Technique accepted without resources');
eq(JSON.stringify(poor),snap,'Rejected Technique command mutated resources');
// 21 The legacy command still confirms the one Technique, free, and spends nothing.
const first=selectCompanionTechnique(ready,'UNIT_015_FORTIFIED',economy);
eq(first.progress.selectedTechniqueId,'UNIT_015_FORTIFIED','Legacy selection not recorded');
eq(first.cost.gold,0,'Technique charged Gold');eq(first.cost.companionEssence,0,'Technique charged Essence');
eq(first.economy.gold,economy.gold,'Technique spent Gold');eq(first.economy.companionEssence,economy.companionEssence,'Technique spent Essence');
eq(clearCompanionTechnique(first.progress,first.economy).progress.selectedTechniqueId,undefined,'Legacy clear did not drop the stored id');
// 24 A save still holding the retired path neither grants it nor blocks the survivor.
const stale=buildOwnedCompanionCombatant(p(2,6,'UNIT_015_REFLECTIVE'),{mode:'companion_trial'});
ok(!stale.abilities[0].tags?.some(x=>x.includes('reflect:0.15')),'Retired Technique effect survived in combat');
eq(JSON.stringify(stale.abilities[0].tags),JSON.stringify(auto.abilities[0].tags),'Stale saved Technique id changed the resolved Technique');
// 27 The resolved Technique survives a save/load snapshot.
const loaded=JSON.parse(JSON.stringify(first.progress)) as OwnedCompanionSnapshot;
eq(activeCompanionTechnique(loaded)?.id,'UNIT_015_FORTIFIED','Technique did not persist');
// 28 character-assist and 29 Trial combat both consume it.
const assist=buildOwnedCompanionCombatant(loaded,{mode:'character_assist',ownerId:'CHAR_1'}),trial=buildOwnedCompanionCombatant(loaded,{mode:'companion_trial'});ok(assist.abilities[0].tags?.some(x=>x.includes('shield_strength:0.18')),'Technique missing in assist combat');ok(trial.abilities[0].tags?.some(x=>x.includes('shield_strength:0.18')),'Technique missing in Trial combat');
console.log('companion-phase3-techniques: PASS');
