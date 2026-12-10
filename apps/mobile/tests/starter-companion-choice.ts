import {companionTutorialContext} from '../src/core/companion-tutorial';
import {companionTutorialText} from '../src/i18n/companion-tutorial';
import {createCharacter,newGame} from '../src/core/game';
import {chooseStarterCombatCompanion,reconcileCombatCompanionUnlocks,starterCombatCompanionChoicePending,starterCombatCompanionChoices,unlockCombatCompanion} from '../src/core/combat-companions';
import {executeGameCommand,validateGameCommand} from '../src/core/game-commands';
import {createSaveBackup,parseSaveBackup} from '../src/core/save-transfer';

const now=Date.UTC(2026,9,26);
const equal=(actual:unknown,expected:unknown,label='values differ')=>{if(actual!==expected)throw new Error(`${label}: ${String(actual)} !== ${String(expected)}`);};
const deepEqual=(actual:unknown,expected:unknown,label='values differ')=>equal(JSON.stringify(actual),JSON.stringify(expected),label);
const throws=(run:()=>unknown,pattern:RegExp,label:string)=>{let error:unknown;try{run();}catch(caught){error=caught;}if(!(error instanceof Error)||!pattern.test(error.message))throw new Error(label);};
function unlocked(classId:'IRONWARDEN'|'DAWNKEEPER'|'WAYFINDER'){
  const state=createCharacter(newGame(now),classId,'Starter Test');
  state.quests=state.quests.map(quest=>quest.questId==='QST_005'?{...quest,status:'claimed' as const,progress:10}:quest);
  return reconcileCombatCompanionUnlocks(state,now);
}
function silverbrookReady<T extends ReturnType<typeof unlocked>>(state:T){
  return {...state,skills:state.skills.map(skill=>skill.skillId==='fishing'?{...skill,level:8}:skill),account:{...state.account,companionUnlockProgress:{...(state.account.companionUnlockProgress??{}),'node:SILVERBROOK_SHOAL':1,'node:RIVER_EEL_POOL':1,SILVERBROOK_NODES:2}}};
}
function oldMinesReady<T extends ReturnType<typeof unlocked>>(state:T){return {...state,account:{...state.account,companionUnlockProgress:{...(state.account.companionUnlockProgress??{}),OLD_MINES_KILLS:100}}};}

const damage=unlocked('WAYFINDER');
equal(damage.account.unlockedCombatCompanionIds?.length??0,0,'claiming Into Ironwood must wait for a starter choice');
equal(starterCombatCompanionChoicePending(damage),true);
const guideContext=companionTutorialContext(damage,'Collection');
equal(guideContext.text,'Choose your first companion above. Any class can choose any role.');
for(const language of ['de','es','nl','it','fr','ru','tr'] as const)equal(companionTutorialText(language,guideContext.text)!==guideContext.text,true,'starter guide localized: '+language);
deepEqual(starterCombatCompanionChoices(damage).map(row=>row.id),['UNIT_001','UNIT_002','UNIT_003'],'damage classes may choose all roles');
deepEqual(starterCombatCompanionChoices(unlocked('IRONWARDEN')).map(row=>row.id),['UNIT_001','UNIT_002','UNIT_003'],'tank classes may choose all roles');
deepEqual(starterCombatCompanionChoices(unlocked('DAWNKEEPER')).map(row=>row.id),['UNIT_001','UNIT_002','UNIT_003'],'support classes may choose all roles');

const chosen=chooseStarterCombatCompanion(damage,'UNIT_002',now);
equal(chosen.account.starterCombatCompanionId,'UNIT_002');
deepEqual(chosen.account.unlockedCombatCompanionIds,['UNIT_002']);
equal(chosen.character?.equippedCombatCompanionId,'UNIT_002');
equal(starterCombatCompanionChoicePending(chosen),false);
throws(()=>chooseStarterCombatCompanion(chosen,'UNIT_003',now),/already been chosen/,'starter choice must be permanent');
equal(chooseStarterCombatCompanion(unlocked('WAYFINDER'),'UNIT_001',now).character?.equippedCombatCompanionId,'UNIT_001','same-role starter must be equippable');

validateGameCommand({type:'companion_starter',args:{id:'UNIT_003'}});
const commanded=executeGameCommand(unlocked('IRONWARDEN'),{type:'companion_starter',args:{id:'UNIT_003'}},now).state;
equal(commanded.account.starterCombatCompanionId,'UNIT_003');
equal(commanded.character?.equippedCombatCompanionId,'UNIT_003');
const reloaded=parseSaveBackup(createSaveBackup(commanded));
equal(reloaded.account.starterCombatCompanionId,'UNIT_003','starter selection must survive save normalization');

const legacy=unlocked('IRONWARDEN');
legacy.account.unlockedCombatCompanionIds=['UNIT_001'];
legacy.account.combatCompanionProgress={UNIT_001:{level:1,xp:0,ascensionTier:0,bondLevel:1,bondXp:0,bondTraitUnlocked:false}};
const migrated=parseSaveBackup(createSaveBackup(legacy));
equal(migrated.account.starterCombatCompanionId,'UNIT_001','legacy automatic Ironwood Hound grants must become an implicit starter choice');

const before8=silverbrookReady(chooseStarterCombatCompanion(unlocked('IRONWARDEN'),'UNIT_001',now));
equal(reconcileCombatCompanionUnlocks({...before8,skills:before8.skills.map(s=>s.skillId==='fishing'?{...s,level:7}:s)},now+1).account.starterFollowupCombatCompanionId,undefined,'Fishing 7 cannot award second starter');
equal(reconcileCombatCompanionUnlocks({...before8,account:{...before8.account,companionUnlockProgress:{'node:SILVERBROOK_SHOAL':1}}},now+1).account.starterFollowupCombatCompanionId,undefined,'One fishing pool cannot award second starter');
const damageWithSprite=reconcileCombatCompanionUnlocks(silverbrookReady(chooseStarterCombatCompanion(unlocked('WAYFINDER'),'UNIT_003',now)),now+1);
equal(damageWithSprite.account.starterFollowupCombatCompanionId,'UNIT_001','Sprite starters earn the next missing companion, without class restrictions');
deepEqual(damageWithSprite.account.unlockedCombatCompanionIds?.sort(),['UNIT_001','UNIT_003'],'Sprite is not duplicated for a damage class');
const tankWithSprite=reconcileCombatCompanionUnlocks(silverbrookReady(chooseStarterCombatCompanion(unlocked('IRONWARDEN'),'UNIT_003',now)),now+1);
equal(tankWithSprite.account.starterFollowupCombatCompanionId,'UNIT_001','tank class with Sprite receives the Damage starter second');
deepEqual(tankWithSprite.account.unlockedCombatCompanionIds?.sort(),['UNIT_001','UNIT_003'],'Sprite is not duplicated for a tank class');
const supportWithHound=reconcileCombatCompanionUnlocks(silverbrookReady(chooseStarterCombatCompanion(unlocked('DAWNKEEPER'),'UNIT_001',now)),now+1);
equal(supportWithHound.account.starterFollowupCombatCompanionId,'UNIT_003','Silverbrook always grants Sprite rather than a class-based substitute');
deepEqual(supportWithHound.account.unlockedCombatCompanionIds?.sort(),['UNIT_001','UNIT_003'],'support classes may now own and use Sprite');
const tankWithHound=reconcileCombatCompanionUnlocks(silverbrookReady(chooseStarterCombatCompanion(unlocked('IRONWARDEN'),'UNIT_001',now)),now+1);
equal(tankWithHound.account.starterFollowupCombatCompanionId,'UNIT_003','the normal Silverbrook reward remains unchanged when it is compatible and missing');
// Each starter is earned from its own authored requirement, regardless of
// which companion was selected first. Requirements settle independently.
const damageChoice=chooseStarterCombatCompanion(unlocked('WAYFINDER'),'UNIT_003',now);
const afterChoice=reconcileCombatCompanionUnlocks(damageChoice,now+1);
deepEqual(afterChoice.account.unlockedCombatCompanionIds?.slice().sort(),['UNIT_001','UNIT_003'],'claimed Into Ironwood grants Hound even when Sprite was selected');
equal(afterChoice.account.starterFollowupCombatCompanionId,'UNIT_001','first additional starter is recorded');
const at99=oldMinesReady(afterChoice);
at99.account.companionUnlockProgress={...at99.account.companionUnlockProgress,OLD_MINES_KILLS:99};
equal(reconcileCombatCompanionUnlocks(at99,now+2).account.unlockedCombatCompanionIds?.includes('UNIT_002'),false,'99 Old Mines kills cannot grant Sentry');
const at100=reconcileCombatCompanionUnlocks(oldMinesReady(afterChoice),now+3);
equal(at100.account.unlockedCombatCompanionIds?.includes('UNIT_002'),true,'100 Old Mines kills grant Sentry independently of Sprite progress');
deepEqual(at100.account.unlockedCombatCompanionIds?.slice().sort(),['UNIT_001','UNIT_002','UNIT_003'],'player can own all three starter companions');
equal(reconcileCombatCompanionUnlocks(at100,now+4).account.unlockedCombatCompanionIds?.filter(id=>id==='UNIT_002').length,1,'reconciliation never duplicates Sentry');

const supportChoice=chooseStarterCombatCompanion(unlocked('DAWNKEEPER'),'UNIT_001',now);
const spriteOnly=reconcileCombatCompanionUnlocks(silverbrookReady(supportChoice),now+5);
equal(spriteOnly.account.unlockedCombatCompanionIds?.includes('UNIT_003'),true,'Fishing 8 and both pools grant Sprite');
equal(spriteOnly.account.unlockedCombatCompanionIds?.includes('UNIT_002'),false,'Sprite requirements do not bypass Old Mines requirement');
const tankChoice=chooseStarterCombatCompanion(unlocked('IRONWARDEN'),'UNIT_002',now);
const tankRecovery=reconcileCombatCompanionUnlocks(tankChoice,now+6);
equal(tankRecovery.account.unlockedCombatCompanionIds?.includes('UNIT_001'),true,'existing Hound requirement is recovered after selecting Sentry');
const legacyWrong={...spriteOnly,account:{...spriteOnly.account,starterFollowupCombatCompanionId:'UNIT_002'}};
const legacyRecovered=reconcileCombatCompanionUnlocks(legacyWrong,now+7);
deepEqual(legacyRecovered.account.unlockedCombatCompanionIds?.slice().sort(),['UNIT_001','UNIT_003'],'legacy follow-up metadata does not fabricate an unmet Sentry reward');

const automatic=executeGameCommand(silverbrookReady(chooseStarterCombatCompanion(unlocked('IRONWARDEN'),'UNIT_001',now)),{type:'inventory_seen_all'},now+8).state;
equal(automatic.account.unlockedCombatCompanionIds?.includes('UNIT_003'),true,'normal gameplay command automatically recruits earned Sprite');
equal(automatic.account.combatCompanionProgress?.UNIT_003?.bondLevel,1,'automatic recruitment initializes permanent Bond progress');
const reload=parseSaveBackup(createSaveBackup(at100));
deepEqual(reload.account.unlockedCombatCompanionIds?.slice().sort(),['UNIT_001','UNIT_002','UNIT_003'],'all starter ownership survives save normalization');

console.log('PASS: independent starter companion requirements and idempotent grants');

 // Coordinated 2.0 policy: server caller opts in, never the command payload.
 const early=createCharacter(newGame(now),'IRONWARDEN','Early Starter');
 early.quests=early.quests.map(q=>['QST_001','QST_002'].includes(q.questId)?{...q,status:'claimed' as const}:q);
 equal(starterCombatCompanionChoicePending(early),false,'legacy policy remains unchanged');
 equal(starterCombatCompanionChoicePending(early,true),true);
 throws(()=>executeGameCommand(early,{type:'companion_starter',args:{id:'UNIT_003'}},now),/companion_system_locked/,'default server policy stays locked');
 const incomplete={...early,quests:early.quests.map(q=>q.questId==='QST_002'?{...q,status:'complete' as const}:q)};
 throws(()=>executeGameCommand(incomplete,{type:'companion_starter',args:{id:'UNIT_003'}},now,{earlyStarterChoice:true}),/companion_system_locked/,'unclaimed quest cannot qualify');
 for(const id of ['UNIT_001','UNIT_002','UNIT_003']){
  const selected=executeGameCommand(early,{type:'companion_starter',args:{id}},now,{earlyStarterChoice:true}).state;
  equal(selected.account.starterCombatCompanionId,id);
  deepEqual(selected.account.unlockedCombatCompanionIds,[id]);
  equal(selected.character?.equippedCombatCompanionId,undefined,'early starter must be available for Exploration');
  equal(starterCombatCompanionChoicePending(selected,true),false);
  throws(()=>executeGameCommand(selected,{type:'companion_starter',args:{id:'UNIT_001'}},now,{earlyStarterChoice:true}),/already been chosen/,'one choice per account');
  const unequipped=executeGameCommand(selected,{type:'companion_unequip'},now,{earlyStarterChoice:true}).state;
  equal(unequipped.character?.equippedCombatCompanionId,undefined);
  equal(executeGameCommand(unequipped,{type:'companion_equip',args:{id}},now,{earlyStarterChoice:true}).state.character?.equippedCombatCompanionId,id);
  throws(()=>executeGameCommand(selected,{type:'companion_training'},now,{earlyStarterChoice:true}),/companion_system_locked/,'advanced sanctuary remains locked');
  equal(parseSaveBackup(createSaveBackup(selected)).account.starterCombatCompanionId,id);
 }
 console.log('PASS trusted 2.0 early starter policy and narrow command permissions');

import {starterHandoffReview,confirmedWorldScoutingState} from '../src/core/starter-companion-handoff-review';
import {starterHandoffText} from '../src/i18n/starter-companion-handoff-review';
const scopedEarly={...early,account:{...early.account,longTermAccountScopeId:'tutorial-test'},quests:early.quests.map(q=>q.questId==='QST_003'?{...q,status:'active' as const}:q)};
const handoff={enabled:true,scope:{accountId:'tutorial-test',characterId:scopedEarly.character!.id},state:scopedEarly,introAcknowledged:false,scoutingStarted:false};
equal(starterHandoffReview(handoff).kind,'choose');
equal(starterHandoffReview({...handoff,enabled:false}).kind,'hidden');
equal(starterHandoffReview({...handoff,scope:{...handoff.scope,accountId:'foreign'}}).kind,'hidden');
equal(starterHandoffReview({...handoff,scope:{...handoff.scope,characterId:'foreign'}}).kind,'hidden');
equal(starterHandoffReview({...handoff,scoutingStarted:true}).kind,'choose','retained routes must not prevent missing starter recruitment');
equal(starterHandoffReview({...handoff,state:{...scopedEarly,quests:scopedEarly.quests.map(q=>q.questId==='QST_003'?{...q,status:'locked' as const}:q)}}).kind,'choose','starter must be obtainable before the first scouting objective unlocks');
equal(starterHandoffReview({...handoff,state:{...scopedEarly,quests:scopedEarly.quests.map(q=>q.questId==='QST_002'?{...q,status:'complete' as const}:q)}}).kind,'hidden','starter still requires both introductory quest claims');
for(const id of ['UNIT_001','UNIT_002','UNIT_003']){
 const selected=chooseStarterCombatCompanion(scopedEarly,id,now,true);
 const next={...handoff,state:selected};
 deepEqual(starterHandoffReview(next),{kind:'introduce',companionId:id,equipped:false});
 deepEqual(starterHandoffReview({...next,state:{...selected,character:{...selected.character!,equippedCombatCompanionId:id}}}),{kind:'introduce',companionId:id,equipped:true});
 equal(starterHandoffReview({...next,introAcknowledged:true}).kind,'hidden');
 deepEqual(starterHandoffReview({...next,state:{...selected,character:{...selected.character!,equippedCombatCompanionId:undefined}}}),{kind:'introduce',companionId:id,equipped:false});
 equal(starterHandoffReview({...next,state:{...selected,account:{...selected.account,unlockedCombatCompanionIds:[]}}}).kind,'hidden');
 equal(starterHandoffReview({...next,state:{...selected,quests:selected.quests.map(q=>q.questId==='QST_003'?{...q,status:'claimed' as const}:q)}}).kind,'hidden');
}
for(const language of ['en','de','es','nl','it','fr','ru','tr'] as const)equal(Object.values(starterHandoffText(language)).every(Boolean),true);
console.log('PASS scoped starter handoff, optional navigation and localized copy');

const worldScope={enabled:true,accountId:'tutorial-test',visibleCharacterId:scopedEarly.character!.id,visibleAccountId:'tutorial-test',snapshot:{accountId:'tutorial-test',state:scopedEarly}};
equal(confirmedWorldScoutingState(worldScope),scopedEarly);
equal(confirmedWorldScoutingState({...worldScope,enabled:false}),undefined);
equal(confirmedWorldScoutingState({...worldScope,accountId:undefined}),undefined);
equal(confirmedWorldScoutingState({...worldScope,visibleAccountId:'foreign'}),undefined);
equal(confirmedWorldScoutingState({...worldScope,visibleCharacterId:'foreign'}),undefined);
equal(confirmedWorldScoutingState({...worldScope,snapshot:{...worldScope.snapshot,accountId:'foreign'}}),undefined);
equal(confirmedWorldScoutingState({...worldScope,snapshot:{...worldScope.snapshot,state:{...scopedEarly,account:{...scopedEarly.account,longTermAccountScopeId:'foreign'}}}}),undefined);
equal(confirmedWorldScoutingState({...worldScope,snapshot:null}),undefined);
console.log('PASS World tutorial binds only authenticated matching server snapshots');
