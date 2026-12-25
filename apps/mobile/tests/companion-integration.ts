import {createCharacter,newGame,claimActivity,claimQuest,startCombat,previewActivityReward} from '../src/core/game';
import {executeGameCommand,validateGameCommand} from '../src/core/game-commands';
import {ROLLOUT_STARTED_BEFORE_MS} from '../src/core/rollout-settlement-policy';
import {COMPANION_ROLLOUT_SETTLEMENT,settleCompanionExpeditionsForRollout} from '../src/core/companion-rollout-settle';
import {activeCompanionMissions} from '../../../backend/src/server/companions/assignments';
import {accountExplorationProgress} from '../src/core/account-exploration-progress';
import {COMPANION_MISSIONS} from '../../../backend/src/server/companions/content';
import {combatCompanionUiModel,combatCompanionUiModels,unlockCombatCompanion,equipCombatCompanion,companionCombatContribution,companionLevelCost,companionRemainingLevelCost,companionAscensionCost,applyCompanionBondXp,claimSanctuaryTraining,claimSanctuaryEssence,companionSanctuaryUpgradeCost} from '../src/core/combat-companions';
import {companionAvailability,refreshCompanions,companionOwned,companionCombatExecutor,recordCompanionActivity,companionView,companionUnlockFacts,recommendedCompanionMissionTeam,recommendedCompanionTrialTeam} from '../src/core/companion-runtime';
import {companionAttentionSummary,companionAttentionLabels} from '../src/core/companion-attention';
import {buildNavigationBadges,buildQuickNavigationBadges} from '../src/core/navigation-notifications';
import {companionAttentionText} from '../src/i18n/companions';
import {companionAscensionReadiness} from '../src/core/companion-ascension-readiness';
import {newCompanionTrialSeasonState,newCompanionTrialLifetimeStats} from '../../../backend/src/server/companions/trial-season';
import {sanctuaryClaimReceipt} from '../src/core/sanctuary-claim-receipt';
import {companionFoodNeededForStamina,companionExpeditionStaminaCost} from '../src/core/companion-provisions';
import {migrateSave} from '../src/core/save-migrations';
import {createSaveBackup,parseSaveBackup} from '../src/core/save-transfer';
import {characterPermanentMultipliers} from '../src/core/permanent-boosts';
import {PET_PERMANENT_BOOSTS} from '../src/content/permanent-boosts';
import {ALL_COMBAT_COMPANIONS,COMBAT_COMPANIONS,COMPANION_BOND_CONFIG,COMPANION_SANCTUARY_TRAINING_XP_PER_DAY,COMPANION_SANCTUARY_WEEKLY_ESSENCE} from '../src/content/combat-companions';
import {FROSTFALL_REWARDS_RELEASED} from '../src/core/release-flags';
import {companionBondProgress} from '../src/core/companion-bond-progress';
import {companionAssignmentStatusLabel,companionMaterialSources,companionNextMasteryTargets,companionNextUnlockTargets,companionRewardLabel} from '../src/core/companion-presentation';
import {COMPANION_MAX_XP_WEEKLY_ESSENCE_CAP,COMPANION_SERVER_DEFINITIONS,COMPANION_SPECIAL_CHALLENGES,activeCompanionTechnique,companionServerDefinition,companionTechniques,companionMission} from '../../../backend/src/server/companions/content';
import {awardCompanionBondXpServer,awardCompanionXpServer,companionUnlockRequirementProgress} from '../../../backend/src/server/companions/progression-v2';
import {buildOwnedCompanionCombatant} from '../../../backend/src/server/companions/combat-adapter';
import {buildCompanionTrialEncounter} from '../../../backend/src/server/companions/trials';
import type {GameState} from '../src/core/types';
import {fallenKnightWeeklyStatus} from '../src/core/weekly-boss';
import {characterTotalXpAtLevel} from '../src/core/progression';
let checks=0;function ok(v:unknown,label:string){checks++;if(!v)throw new Error(label);}
/** A pre-retirement save with an active Trial run, built from the real factories. */
function legacyTrialProgress(teamCompanionIds:string[]){return {season:{...newCompanionTrialSeasonState('2026-10'),activeRun:{runId:'legacy-run',teamCompanionIds} as any},lifetime:newCompanionTrialLifetimeStats(),archive:[]};}
function rejects(f:()=>unknown,label:string){let caught=false;try{f();}catch{caught=true;}ok(caught,label);}
const now=Date.UTC(2026,8,13),ids=['UNIT_001','UNIT_002','UNIT_003'];
ok(JSON.stringify(COMPANION_BOND_CONFIG.xpThresholds)==='[0,270,630,1110,1740,2520,3480,4620,5970,7560]','Bond rank targets are three times the previous cumulative curve');
const oldBond={companionId:'UNIT_001',level:20,xp:0,ascensionTier:2 as const,bondLevel:4,bondXp:460,bondTraitUnlocked:false};
const migratedBond=awardCompanionBondXpServer(oldBond,0),oldLocal=applyCompanionBondXp(oldBond,0);
ok(migratedBond.bondLevel===4&&migratedBond.bondXp===1380&&migratedBond.bondCurveVersion===2,'server keeps legacy level and within-rank progress');
ok(oldLocal.bondLevel===4&&oldLocal.bondXp===1380&&oldLocal.bondCurveVersion===2,'mobile and server agree on one-time legacy Bond rebase');
ok(awardCompanionBondXpServer(migratedBond,0).bondXp===1380&&applyCompanionBondXp(oldLocal,0).bondXp===1380,'Bond curve migration cannot double-apply');
const bondDisplay=companionBondProgress(4,1380);
ok(bondDisplay.current===270&&bondDisplay.required===630&&bondDisplay.remaining===360&&bondDisplay.nextMilestone===6&&bondDisplay.nextReward==='55 Essence','Bond UI shows within-level XP, remaining XP, and next reward');
ok(companionBondProgress(10,7560).maxed&&companionBondProgress(10,7560).percent===100,'max Bond progress is complete');

function fixture(){let s=createCharacter(newGame(now),'IRONWARDEN','Companion Test');s.quests=s.quests.map(q=>q.questId==='QST_005'?{...q,status:'claimed'}:q);for(const id of ids)s=unlockCombatCompanion(s,id,now);s.account.companionHousingTiers=Object.fromEntries(ids.map(id=>[id,3]));s.character!.gold=100000;s.account.companionEssence=10000;s.account.bondstones=100;s.account.companionMaterials={IRONWOOD_FANG:100,RUNEBOUND_CORE:100,WISP_DUST:100,ASTER_IRON_INGOT:100,ECHO_QUARTZ:100,OATHGLASS_SHARD:100,OATHGLASS_FRAGMENT:100};return refreshCompanions(s,now);}
// Batch projection must match individual UI reads, including legacy/missing data
// and the input order; no ownership, progress or material mutation is allowed.
for(const batchState of [fixture(),createCharacter(newGame(now),'IRONWARDEN','Empty Roster')]){
 const requested=['UNIT_003','UNKNOWN_COMPANION','UNIT_001','UNIT_001','UNIT_002'];
 const before=JSON.stringify(batchState);
 ok(JSON.stringify(combatCompanionUiModels(batchState,requested))===JSON.stringify(requested.map(id=>combatCompanionUiModel(batchState,id))),'batched companion UI models preserve single-model semantics and request order');
 ok(JSON.stringify(combatCompanionUiModels(batchState,[]))==='[]','empty projection has no models');
 ok(JSON.stringify(batchState)===before,'companion batch is read-only');
}
const command=(s:GameState,type:string,args?:Record<string,unknown>,time=now)=>{
  // Match the current food healing and mission duration instead of hardcoding ration quantities.
 const mission=type==='companion_assignment_start'?companionMission(String(args?.id??'')):undefined;
 const rationCount=mission?companionFoodNeededForStamina('TRAVEL_RATION',companionExpeditionStaminaCost(mission.durationMs/3_600_000)):0;
 const normalizedArgs=type==='companion_assignment_start'&&args?.food===undefined?{...args,food:[{itemId:'TRAVEL_RATION',quantity:rationCount}]}:args;
 const prepared=type==='companion_assignment_start'?{...s,inventory:{...s.inventory,stacks:[...s.inventory.stacks,{itemId:'TRAVEL_RATION',quantity:rationCount+12}]}}:s;
 return executeGameCommand(prepared,{type,args:normalizedArgs},time).state;
};
// Ascension-gated XP must remain account-owned and only release after a valid ascension.
const xpBankStart=fixture();xpBankStart.account.combatCompanionProgress!.UNIT_001={...xpBankStart.account.combatCompanionProgress!.UNIT_001,level:10,ascensionTier:0,xp:0};
const initialBankProgress=xpBankStart.account.combatCompanionProgress!.UNIT_001;
const xpStored=awardCompanionXpServer({progress:{...initialBankProgress,companionId:'UNIT_001'},amount:1000,companionEssence:100,serverNowMs:now});
ok(xpStored.progress.level===10&&xpStored.progress.bankedXp===1000&&xpStored.companionEssence===100&&xpStored.droppedXp===0,'XP earned at the ascension cap is stored rather than discarded or converted');
xpBankStart.account.combatCompanionProgress!.UNIT_001={...initialBankProgress,bankedXp:xpStored.progress.bankedXp};
const xpBankReload=parseSaveBackup(createSaveBackup(xpBankStart));
ok(xpBankReload.account.combatCompanionProgress!.UNIT_001.bankedXp===1000,'stored XP survives the save and reload path');
const xpBankAfter=command(xpBankReload,'companion_ascend',{id:'UNIT_001'});
const xpBankApplied=xpBankAfter.account.combatCompanionProgress!.UNIT_001;
ok(xpBankApplied.ascensionTier===1&&xpBankApplied.level>10,'successful ascension applies stored XP automatically');
ok((xpBankApplied.bankedXp??0)===0,'stored XP does not get applied twice after ascension');
const xpBankUnchanged=command(xpBankAfter,'companion_equip',{id:'UNIT_001'});
ok(xpBankUnchanged.account.combatCompanionProgress!.UNIT_001.level===xpBankApplied.level,'unrelated commands do not replay banked XP');
ok(JSON.stringify(COMPANION_SANCTUARY_TRAINING_XP_PER_DAY)==='[0,100,150,200]','Training Grounds have the increased tier 1–3 daily XP rewards');
ok(JSON.stringify(COMPANION_SANCTUARY_WEEKLY_ESSENCE)==='[0,20,48,80]','Weekly Essence reward amounts remain unchanged');
for(const level of [1,2,3] as const){
 const before=fixture();
 before.account.companionHousingTiers=Object.fromEntries(ids.map(id=>[id,0]));
 before.account.companionSanctuary={...before.account.companionSanctuary!,trainingGroundLevel:level,lastTrainingClaimAtMs:now-86400000};
 const after=command(before,'companion_training');
 const claim=sanctuaryClaimReceipt(before,after,'companion_training');
 ok(claim?.status==='claimed'&&claim.companionCount===ids.length&&claim.companions.every(row=>row.xp===COMPANION_SANCTUARY_TRAINING_XP_PER_DAY[level]),'Every eligible companion receives the configured XP at Training Grounds level '+level);
}
const sevenDayTraining=fixture();
sevenDayTraining.account.companionHousingTiers=Object.fromEntries(ids.map(id=>[id,0]));
sevenDayTraining.account.companionSanctuary={...sevenDayTraining.account.companionSanctuary!,trainingGroundLevel:3,lastTrainingClaimAtMs:now-10*86400000};
const sevenDayTrainingAfter=command(sevenDayTraining,'companion_training');
const sevenDayReceipt=sanctuaryClaimReceipt(sevenDayTraining,sevenDayTrainingAfter,'companion_training');
ok(sevenDayReceipt?.companionCount===ids.length&&sevenDayReceipt.companions.every(row=>row.xp===1400),'Training catch-up awards at most seven days of level 3 XP per companion');
ok(sanctuaryClaimReceipt(sevenDayTrainingAfter,command(sevenDayTrainingAfter,'companion_training'),'companion_training')===undefined,'Training catch-up cannot be claimed again immediately');
let receiptDailyBefore=fixture();
receiptDailyBefore.account.companionSanctuary={...receiptDailyBefore.account.companionSanctuary!,trainingGroundLevel:1,lastTrainingClaimAtMs:now-86400000};
const receiptDailyAfter=command(receiptDailyBefore,'companion_training');
const dailyReceipt=sanctuaryClaimReceipt(receiptDailyBefore,receiptDailyAfter,'companion_training');
ok(dailyReceipt?.status==='claimed'&&dailyReceipt.companionXp>0&&dailyReceipt.companionCount>0,'daily claim receipt reflects persisted companion XP deltas');
ok(sanctuaryClaimReceipt(receiptDailyAfter,command(receiptDailyAfter,'companion_training'),'companion_training')===undefined,'daily receipt cannot be replayed without a new claim');
let receiptWeeklyBefore=fixture();
receiptWeeklyBefore.account.companionSanctuary={...receiptWeeklyBefore.account.companionSanctuary!,essenceBasinLevel:1,lastEssenceClaimAtMs:now-604800000};
const receiptWeeklyAfter=command(receiptWeeklyBefore,'companion_essence');
const weeklyReceipt=sanctuaryClaimReceipt(receiptWeeklyBefore,receiptWeeklyAfter,'companion_essence');
ok(weeklyReceipt?.status==='claimed'&&weeklyReceipt.essence===receiptWeeklyAfter.account.companionEssence!-receiptWeeklyBefore.account.companionEssence!,'weekly receipt matches actual Essence grant');
const firstTraining=fixture();firstTraining.account.companionSanctuary!.trainingGroundLevel=1;firstTraining.account.companionSanctuary!.lastTrainingClaimAtMs=undefined;
ok(sanctuaryClaimReceipt(firstTraining,command(firstTraining,'companion_training'),'companion_training')?.status==='timer_started','first activation shows timer started, not a fictitious XP reward');
const pensInitial=companionSanctuaryUpgradeCost(fixture(),'expeditionPens');
ok(pensInitial?.companionEssence===350,'First Expedition Pens unlock costs exactly 350 Companion Essence');
ok(pensInitial?.gold===17000&&pensInitial?.materialId==='RUNEBOUND_CORE'&&pensInitial?.materialQuantity===6,'First Pens Gold and materials unchanged');
const pensTwoState=fixture();pensTwoState.account.companionSanctuary!.expeditionPensLevel=1;
ok(companionSanctuaryUpgradeCost(pensTwoState,'expeditionPens')?.companionEssence===1150,'Second Pens upgrade remains unchanged');
pensTwoState.account.companionSanctuary!.expeditionPensLevel=2;
ok(companionSanctuaryUpgradeCost(pensTwoState,'expeditionPens')?.companionEssence===1900,'Third Pens upgrade remains unchanged');
const specialRequirement=COMPANION_SPECIAL_CHALLENGES.find(row=>row.id==='CHALLENGE_OATHGLASS_KNIGHTLING')!.requirements[0],specialRequirementProgress=companionUnlockRequirementProgress(specialRequirement,companionUnlockFacts(fixture()));ok(specialRequirementProgress.current===0&&specialRequirementProgress.total===6&&!specialRequirementProgress.complete,'special challenge requirement progress exposes current and target values');
const suggestedTrialTeam=recommendedCompanionTrialTeam(fixture());ok(suggestedTrialTeam.ready&&suggestedTrialTeam.ids.length===3&&suggestedTrialTeam.power>0,'Trial guidance builds a complete available role team');ok(new Set(suggestedTrialTeam.ids.map(id=>companionServerDefinition(id)?.role)).size===3,'Trial guidance always covers Tank Damage Support');ok(companionAvailability(fixture(),'UNIT_001').status==='available','idle owned companion reports available');
let expeditionGuide=fixture();for(const id of ids)expeditionGuide.account.combatCompanionProgress![id]={...expeditionGuide.account.combatCompanionProgress![id],level:5};expeditionGuide.account.companionSanctuary!.expeditionPensLevel=1;const suggestedExpedition=recommendedCompanionMissionTeam(expeditionGuide,'MISSION_SCOUT_2H',now);ok(suggestedExpedition.ready&&suggestedExpedition.ids.length>=1&&suggestedExpedition.ids.length<=2&&!!suggestedExpedition.grade,'Expedition guidance finds a valid mission team');ok(suggestedExpedition.bonusRequirementMet,'Expedition guidance prefers a valid bonus-condition team');expeditionGuide=command(expeditionGuide,'companion_equip',{id:'UNIT_001'});const equippedExcluded=recommendedCompanionMissionTeam(expeditionGuide,'MISSION_SCOUT_2H',now);ok(equippedExcluded.ready&&!equippedExcluded.ids.includes('UNIT_001'),'Expedition guidance excludes the currently equipped companion');
 const permanentCompanions=ALL_COMBAT_COMPANIONS.filter(def=>def.origin.type!=='event'),regionalCompanions=permanentCompanions.filter(def=>def.id.startsWith('UNIT_')),guildCompanions=permanentCompanions.filter(def=>def.id.startsWith('GUILD_UNIT_')),eventCompanions=ALL_COMBAT_COMPANIONS.filter(def=>def.origin.type==='event');
// Veilbreak now carries two milestone companions plus Lanternwing in the event shop.
const expectedPermanentIds=Array.from({length:24},(_,index)=>`UNIT_${String(index+1).padStart(3,'0')}`);
const expectedEventIds=Array.from({length:13},(_,index)=>`EVT_UNIT_${String(index+1).padStart(3,'0')}`);
 ok(ALL_COMBAT_COMPANIONS.length===41,'authored roster contains 28 permanent and 13 event companions');
 ok(permanentCompanions.length===28,'permanent companion count includes three Guild Token Shop companions and the Party Sigil Shop companion');
 ok(regionalCompanions.map(def=>def.id).sort().join(',')===expectedPermanentIds.join(','),'regional companion ids remain UNIT_001 through UNIT_024');
 ok(guildCompanions.map(def=>def.id).sort().join(',')==='GUILD_UNIT_001,GUILD_UNIT_002,GUILD_UNIT_003','Guild Token Shop companion IDs remain stable');
ok(eventCompanions.length===13,'event roster contains the 13 authored companion rewards');
 const expectedActiveEventIds=['EVT_UNIT_007','EVT_UNIT_008','EVT_UNIT_011',...(FROSTFALL_REWARDS_RELEASED?['EVT_UNIT_009','EVT_UNIT_012','EVT_UNIT_013']:[])].sort();
 ok(COMBAT_COMPANIONS.length===permanentCompanions.length+expectedActiveEventIds.length,'active roster contains permanent and only released event companions');
 ok(COMBAT_COMPANIONS.filter(def=>def.origin.type==='event').map(def=>def.id).sort().join(',')===expectedActiveEventIds.join(','),'All three Frostfall companions remain hidden until the release flag is enabled');
ok(new Set(ALL_COMBAT_COMPANIONS.map(def=>def.id)).size===ALL_COMBAT_COMPANIONS.length,'permanent and event companion ids are unique');
ok(eventCompanions.map(def=>def.id).sort().join(',')===expectedEventIds.join(','),'event companion ids cover EVT_UNIT_001 through EVT_UNIT_013');
const mobileIds=new Set(ALL_COMBAT_COMPANIONS.map(def=>def.id));
ok(COMPANION_SERVER_DEFINITIONS.filter(def=>!mobileIds.has(def.id)).length===0,'backend companion definitions match the authored mobile roster');
ok(companionRewardLabel('COMPANION_PORTRAIT_UNIT_001').includes('Ironwood Hound'),'companion portrait entitlement has readable Codex copy');ok(companionRewardLabel('PROFILE_BORDER_MASTER_HANDLER').includes('Profile border'),'profile reward entitlement has readable Codex copy');ok(companionView(fixture(),now).codex.milestones[0].reward.companionEssence===120,'Codex projection exposes milestone reward details');
const hiddenPrestige=companionView(fixture(),now).codex.entries.find(entry=>entry.companionId==='UNIT_012');ok(hiddenPrestige?.state==='unknown'&&hiddenPrestige.name==='Unknown Companion','unrevealed Prestige companion stays hidden in Codex');let discovery=fixture();discovery=unlockCombatCompanion(discovery,'UNIT_007',now);for(const id of ['UNIT_001','UNIT_002','UNIT_003','UNIT_007'])discovery.account.combatCompanionProgress![id]={...discovery.account.combatCompanionProgress![id],bondLevel:5,bondXp:580};discovery.account.companionBossClears={...discovery.account.companionBossClears,FALLEN_KNIGHT:10};discovery.account.companionUnlockProgress={...discovery.account.companionUnlockProgress,'COMPANION_MISSIONS:REG_001':6};discovery=refreshCompanions(discovery,now);const revealed=companionView(discovery,now).codex.entries.find(entry=>entry.companionId==='UNIT_012');ok(revealed?.state==='discovered'&&revealed.name==='Oathglass Knightling','Prestige identity is revealed when its Special Challenge becomes available');const discoveryReload=parseSaveBackup(createSaveBackup(discovery));ok(discoveryReload.account.companionPhase2Profile?.discoveredCompanionIds?.includes('UNIT_012'),'discovered Prestige identity persists through save reload');
const allAvailableUnlocks=companionNextUnlockTargets(fixture(),100);ok(allAvailableUnlocks.length>0&&allAvailableUnlocks.every(entry=>!entry.def.unlockRequirements.some(req=>req.type==='event_challenge'&&(req.target??'').startsWith('CHALLENGE_'))),'Retired special challenge recruits are excluded from actionable unlock recommendations');
const unlockGuidance=companionNextUnlockTargets(fixture(),3);ok(unlockGuidance.length>0&&unlockGuidance.every(entry=>!ids.includes(entry.def.id)&&entry.def.origin.type!=='event'),'Codex guidance prioritizes locked permanent companion unlocks');ok(unlockGuidance.every(entry=>entry.progress.ratio>=0&&entry.progress.ratio<=1),'unlock guidance progress remains normalized');const masteryGuidance=companionNextMasteryTargets(fixture(),3);ok(masteryGuidance.length===3&&masteryGuidance.every(entry=>entry.nextStep.startsWith('Train')),'Codex mastery guidance gives concrete next training steps');
let s=fixture();
for(const d of ALL_COMBAT_COMPANIONS){const server=companionServerDefinition(d.id);ok(server?.name===d.name,`${d.id} identity agrees`);ok(server?.role===d.role,`${d.id} role agrees`);ok(server?.rarity===d.rarity,`${d.id} rarity agrees`);ok(server?.originId===d.origin.id,`${d.id} origin agrees`);}
s=command(s,'companion_equip',{id:'UNIT_002'});ok(s.character!.equippedCombatCompanionId==='UNIT_002','Same-role Tank companion can equip on Tank class');
rejects(()=>command(s,'companion_equip',{id:'UNIT_024'}),'unowned rejected');
s=command(s,'companion_equip',{id:'UNIT_001'});ok(s.character!.equippedCombatCompanionId==='UNIT_001','equip persists');
ok(companionCombatContribution(s).outputMultiplier>1,'assist output applied');
ok(companionCombatContribution(s).directHealingPctPerHour===0,'damage companion does not invent direct healing');
const healer=command(fixture(),'companion_equip',{id:'UNIT_003'}),healerContribution=companionCombatContribution(healer);
ok(healerContribution.directHealingPctPerHour>0&&healerContribution.directHealingPctPerHour<=.12,'restorative Support companion contributes capped direct healing to long hunts');
ok(COMBAT_COMPANIONS.find(d=>d.id==='UNIT_003')?.activeAbility.effect.kind==='heal','Silverbrook Sprite is authored as a restorative Support');
for(const id of ['UNIT_014','UNIT_018','UNIT_024'])ok(COMBAT_COMPANIONS.find(d=>d.id===id)?.activeAbility.effect.kind==='heal',id+' restorative Support active remains a real heal');
let shieldSupport=unlockCombatCompanion(fixture(),'UNIT_008',now);shieldSupport=equipCombatCompanion(shieldSupport,'UNIT_008');const shieldContribution=companionCombatContribution(shieldSupport);
ok(shieldContribution.directHealingPctPerHour===0,'shield Support does not receive fake direct healing');
ok(shieldContribution.incomingDamageMultiplier<1&&shieldContribution.recoveryMultiplier<healerContribution.recoveryMultiplier,'shield Support contributes mitigation instead of healer-style recovery');
let interruptSupport=unlockCombatCompanion(fixture(),'UNIT_005',now);interruptSupport=equipCombatCompanion(interruptSupport,'UNIT_005');const interruptContribution=companionCombatContribution(interruptSupport);
ok(interruptContribution.directHealingPctPerHour===0&&interruptContribution.outputMultiplier>1&&interruptContribution.incomingDamageMultiplier<1,'interrupt Support contributes disruption without becoming a healer');
let tacticalSupport=unlockCombatCompanion(fixture(),'UNIT_011',now);tacticalSupport=equipCombatCompanion(tacticalSupport,'UNIT_011');const tacticalContribution=companionCombatContribution(tacticalSupport);
ok(tacticalContribution.outputMultiplier>1&&tacticalContribution.directHealingPctPerHour===0,'tempo/damage Support contributes through output rather than healing');
let finisherDamage=unlockCombatCompanion(fixture(),'UNIT_013',now);finisherDamage=equipCombatCompanion(finisherDamage,'UNIT_013');const finisherDamageContribution=companionCombatContribution(finisherDamage);
let tempoDamage=unlockCombatCompanion(fixture(),'UNIT_017',now);tempoDamage=equipCombatCompanion(tempoDamage,'UNIT_017');const tempoDamageContribution=companionCombatContribution(tempoDamage);
ok(tempoDamageContribution.outputMultiplier>finisherDamageContribution.outputMultiplier,'same-rarity Damage companions can project differently when one kit includes tempo');
ok(finisherDamageContribution.directHealingPctPerHour===0&&tempoDamageContribution.directHealingPctPerHour===0,'Damage companions never gain healer output just from their role');
let tankHost=createCharacter(newGame(now),'WAYFINDER','Tank Identity Test');tankHost=unlockCombatCompanion(tankHost,'UNIT_002',now);tankHost=equipCombatCompanion(tankHost,'UNIT_002');const tankContribution=companionCombatContribution(tankHost);
ok(tankContribution.incomingDamageMultiplier<1&&tankContribution.outputMultiplier>1,'Tank companion projects mitigation plus its smaller offensive contribution');
ok(tankContribution.directHealingPctPerHour===0,'Tank role does not invent healing when its kit has none');
ok(COMBAT_COMPANIONS.find(d=>d.id==='UNIT_002')?.activeAbility.name==='Rune Brace'&&COMBAT_COMPANIONS.find(d=>d.id==='UNIT_002')?.passiveAbility.kind==='damage_reduction','Tank active and passive identity remains authored');
ok(COMBAT_COMPANIONS.find(d=>d.id==='UNIT_001')?.activeAbility.name==='Hamstring Pounce'&&COMBAT_COMPANIONS.find(d=>d.id==='UNIT_001')?.passiveAbility.kind==='execute','Damage active and passive identity remains authored');
const beforeGold=s.character!.gold,cost=companionLevelCost('standard',1);s=command(s,'companion_level',{id:'UNIT_001'});ok(s.account.combatCompanionProgress!.UNIT_001.level===2&&s.character!.gold===beforeGold-cost.gold,'level and cost atomic');ok(s.account.longTermMetrics?.['companions.command.level.uses']===1,'companion level command telemetry missing');ok(s.account.longTermMetrics?.['companions.command.level.essence_spent']===cost.companionEssence&&s.account.longTermMetrics?.['companions.command.level.gold_spent']===cost.gold,'companion level sink telemetry wrong');
let partial=fixture();partial.account.combatCompanionProgress!.UNIT_001.xp=32;const partialDef=COMBAT_COMPANIONS.find(d=>d.id==='UNIT_001')!,partialCost=companionRemainingLevelCost(partialDef,partial.account.combatCompanionProgress!.UNIT_001),fullCost=companionLevelCost('standard',1),partialGold=partial.character!.gold;partial=command(partial,'companion_level',{id:'UNIT_001'});ok(partialCost.gold<fullCost.gold&&partial.character!.gold===partialGold-partialCost.gold&&partial.account.combatCompanionProgress!.UNIT_001.level===2,'paid training only buys missing XP');
for(let i=2;i<10;i++)s=command(s,'companion_level',{id:'UNIT_001'});
ok(companionAscensionReadiness(s,'UNIT_001').ready,'Level 10 with all resources is explicitly ready to ascend');
const shortage=structuredClone(s);shortage.account.bondstones=0;
ok(companionAscensionReadiness(shortage,'UNIT_001').blocker==='bondstones','Missing Bondstones are reported alongside a disabled Ascend button');
const onAssignment=structuredClone(s);onAssignment.account.companionAssignments=[{assignmentId:'readiness-only',companionIds:['UNIT_001'],status:'active'} as any];
ok(companionAscensionReadiness(onAssignment,'UNIT_001').blocker==='expedition','Expedition activity explicitly blocks Ascension even with green resources');
const onTrial=structuredClone(s);onTrial.account.companionTrialProgress={season:{activeRun:{teamCompanionIds:['UNIT_001']}}} as any;
ok(companionAscensionReadiness(onTrial,'UNIT_001').blocker==='trial','A legacy save with an unreleased Trial run still reports it as blocking Ascension');
const bankMaterials=structuredClone(s);bankMaterials.account.companionMaterials={};bankMaterials.inventory.stacks=[];bankMaterials.bank.stacks=[{itemId:'IRONWOOD_FANG',quantity:4} as any];
ok(companionAscensionReadiness(bankMaterials,'UNIT_001').ready,'Banked companion materials count toward Ascension');
const bankAscended=command(bankMaterials,'companion_ascend',{id:'UNIT_001'});
ok(bankAscended.account.combatCompanionProgress!.UNIT_001.ascensionTier===1,'Ascension with banked material succeeds on authoritative game command');
const eliteDefinition=COMBAT_COMPANIONS.find(d=>d.rarity==='elite');
if(eliteDefinition){
 let eliteReady=unlockCombatCompanion(fixture(),eliteDefinition.id,now);
 eliteReady.account.combatCompanionProgress![eliteDefinition.id]={...eliteReady.account.combatCompanionProgress![eliteDefinition.id],level:25,ascensionTier:2};
 ok(companionAscensionReadiness(eliteReady,eliteDefinition.id).blocker==='mastery-chamber','Ascension III reports missing Mastery Chamber');
}
// Eligible Ascension is a persistent progression opportunity, never an urgent Account alert.
const ascensionAttention=companionAttentionSummary(s,now+10*60_000);
ok(ascensionAttention.ascensions>=1,'Level-10 companion still exposes the available Ascension for in-screen progress');
ok(ascensionAttention.total===ascensionAttention.expeditionClaims+ascensionAttention.bondRewards+ascensionAttention.sanctuaryClaims+ascensionAttention.codexClaims+ascensionAttention.monthlyTrialClaims+ascensionAttention.recentUnlocks,'Ascension eligibility must not inflate actionable notification totals');
const ascensionOnly={total:0,hasAttention:false,expeditionClaims:0,bondRewards:0,ascensions:1,sanctuaryClaims:0,codexClaims:0,monthlyTrialClaims:0,recentUnlocks:0};
ok(companionAttentionLabels(ascensionOnly).length===0,'Ascension does not create an urgent companion attention label');
ok(companionAttentionText('en',ascensionOnly).length===0,'Ascension does not create a persistent translated attention banner');
const onlyAscensionRows=[{key:'companion-attention',kind:'companion_attention' as const,unread:ascensionOnly.hasAttention}];
ok(!buildNavigationBadges(onlyAscensionRows).account.dot,'Ascension alone cannot flag Account navigation');
ok(!buildQuickNavigationBadges(onlyAscensionRows).Companions?.dot,'Ascension alone cannot flag the Companion shortcut');
const rewardAttention={...ascensionOnly,bondRewards:1,total:1,hasAttention:true};
ok(companionAttentionText('en',rewardAttention).length===1,'Claimable Bond rewards still produce one actionable Companion alert');
ok(buildNavigationBadges([{key:'companion-attention',kind:'companion_attention' as const,unread:rewardAttention.hasAttention}]).account.dot,'Real claimable companion rewards continue to notify Account');
rejects(()=>command(s,'companion_level',{id:'UNIT_001'}),'ascension gate');
let poor=structuredClone(s);poor.account.bondstones=0;const poorBefore=JSON.stringify(poor);rejects(()=>command(poor,'companion_ascend',{id:'UNIT_001'}),'missing resources rejected');ok(JSON.stringify(poor)===poorBefore,'failure leaves original intact');
s=command(s,'companion_ascend',{id:'UNIT_001'});ok(s.account.combatCompanionProgress!.UNIT_001.ascensionTier===1,'ascend works using companion materials');
s=command(s,'companion_level',{id:'UNIT_001'});ok(s.account.combatCompanionProgress!.UNIT_001.level===11,'higher level unlocked');
const bond=applyCompanionBondXp(s.account.combatCompanionProgress!.UNIT_001,7560);ok(bond.bondLevel===10&&bond.bondXp===7560&&bond.bondTraitUnlocked,'cumulative Bond 10');
s.account.combatCompanionProgress!.UNIT_001=bond;
const technique=companionTechniques('UNIT_001')[0].id;
s=command(s,'companion_technique',{id:'UNIT_001',technique});
ok(s.account.combatCompanionProgress!.UNIT_001.selectedTechniqueId===technique,'Bond 7+ unlocks technique before Ascension II');ok(s.account.longTermMetrics?.[`companions.technique.UNIT_001.${technique}.selections`]===1,'Technique selection telemetry recorded');
let autoState=fixture();autoState.account.combatCompanionProgress!.UNIT_001=applyCompanionBondXp(autoState.account.combatCompanionProgress!.UNIT_001,3480);ok(!autoState.account.combatCompanionProgress!.UNIT_001.selectedTechniqueId,'fixture should not pre-select a technique');ok(activeCompanionTechnique({...autoState.account.combatCompanionProgress!.UNIT_001,companionId:'UNIT_001'})?.id===companionTechniques('UNIT_001')[0].id,'Bond 7 applies the signature technique with nothing selected');const autoGold=autoState.character!.gold,autoEssence=autoState.account.companionEssence!;autoState=command(autoState,'companion_technique',{id:'UNIT_001',technique:companionTechniques('UNIT_001')[0].id});ok(autoState.character!.gold===autoGold&&autoState.account.companionEssence===autoEssence,'confirming the signature technique must be free');rejects(()=>command(autoState,'companion_technique',{id:'UNIT_001',technique:'UNIT_001_RELENTLESS'}),'retired second technique path must be rejected');ok(companionTechniques('UNIT_001').length===1,'companions must offer exactly one technique');
for(let i=11;i<20;i++)s=command(s,'companion_level',{id:'UNIT_001'});
s=command(s,'companion_ascend',{id:'UNIT_001'});
ok(s.account.combatCompanionProgress!.UNIT_001.selectedTechniqueId===technique,'technique persists through later ascension');
const backup=parseSaveBackup(createSaveBackup(s));ok(backup.character!.equippedCombatCompanionId==='UNIT_001'&&backup.account.companionEssence===s.account.companionEssence,'save retains equip and currency');
const legacy=createCharacter(newGame(now),'IRONWARDEN','Legacy');legacy.character!.ownedPetIds=['PET_001'];legacy.account.unlockedCosmeticPetIds=['PET_001'];
const upgraded=migrateSave(legacy);ok(!upgraded.account.unlockedCombatCompanionIds?.length&&upgraded.account.unlockedCosmeticPetIds?.includes('PET_001'),'passive pets migrate to account ownership and never become Combat Companions');
legacy.account.unlockedCosmeticPetIds=['PET_001','PET_003'];legacy.character!.ownedPetIds=['PET_001','PET_001','PET_003'];
let mult=characterPermanentMultipliers(legacy);const pebble=PET_PERMANENT_BOOSTS.PET_001,twig=PET_PERMANENT_BOOSTS.PET_003;
ok(!!pebble?.gatheringYieldMultiplier&&!!twig?.gatheringYieldMultiplier,'canonical pet boost definitions exist');
ok(Math.abs(mult.gatheringYieldMultiplier-1.01)<1e-10,'two inactive owned pets contribute exactly +0.50% each without duplicate stacking');
legacy.character!.selectedCosmeticPetId='PET_001';mult=characterPermanentMultipliers(legacy);ok(Math.abs(mult.gatheringYieldMultiplier-1.03)<1e-10,'selected pet adds full +2.00% active bonus on top of owned passives');
legacy.character!.selectedCosmeticPetId='PET_004';mult=characterPermanentMultipliers(legacy);ok(Math.abs(mult.gatheringYieldMultiplier-1.01)<1e-10&&mult.incomingDamageMultiplier===1,'unowned selected pet cannot grant perk');
let quest=createCharacter(newGame(now),'IRONWARDEN','Quest Hero');quest.quests=quest.quests.map(q=>q.questId==='QST_005'?{...q,status:'complete'}:q);quest=claimQuest(quest,'QST_005');ok(!quest.account.unlockedCombatCompanionIds?.length,'Quest milestone does not bypass the deliberate starter companion role choice');
const killState=recordCompanionActivity(createCharacter(newGame(now),'WAYFINDER','Mine Hero'),'combat','CAVE_SKITTER',250,now);ok(!killState.account.unlockedCombatCompanionIds?.length,'Mine kills cannot auto-grant a starter follow-up before the player makes a role choice');
let hunt=command(fixture(),'companion_equip',{id:'UNIT_001'});hunt=startCombat(hunt,'MOSS_RAT',now);const oldXp=hunt.account.combatCompanionProgress!.UNIT_001.xp;const claimed=claimActivity(hunt,now+60000);ok(claimed.reward.kills>0&&claimed.state.account.combatCompanionProgress!.UNIT_001.bondXp>0,'real hunting awards progression');ok((claimed.state.account.longTermMetrics?.['companions.usage.UNIT_001.combat_units']??0)>0,'Equipped companion combat usage telemetry recorded');
const solo=structuredClone(hunt);solo.character!.equippedCombatCompanionId=undefined;ok(previewActivityReward(hunt,now+600000).kills>=previewActivityReward(solo,now+600000).kills,'companion helps hunt');ok(!!oldXp||claimed.state.account.combatCompanionProgress!.UNIT_001.xp!==oldXp,'XP changes');
// Companion Trials are retired in 2.0: every Trial command is refused and changes nothing.
const retiredTrialBase=fixture(),retiredTrialSnapshot=JSON.stringify(retiredTrialBase);
for(const [type,args] of [['companion_trial_formation',{ids}],['companion_trial_start',{ids}],['companion_trial_fight',{requestId:'one-tap-trial-test'}],['companion_trial_floor',{id:'run',floor:1}],['companion_trial_abandon',{}],['companion_monthly',{id:'NO_PRESTIGE_15'}]] as const){
 let message='';try{command(retiredTrialBase,type,args as Record<string,unknown>);}catch(error){message=error instanceof Error?error.message:String(error);}
 ok(message.includes('companion_trials_retired'),`${type} is refused as retired`);
}
ok(JSON.stringify(retiredTrialBase)===retiredTrialSnapshot,'refused Trial commands leave the save untouched');
rejects(()=>validateGameCommand({type:'companion_trial_fight',args:{requestId:'trial-test-1',gold:999}}),'one-tap fight rejects forged reward fields');
let missionState=fixture();missionState.account.combatCompanionProgress!.UNIT_001.level=5;missionState.account.companionSanctuary!.expeditionPensLevel=1;
missionState=command(missionState,'companion_assignment_start',{id:'MISSION_SCOUT_2H',ids:['UNIT_001']});let assignment=missionState.account.companionAssignments![0];ok(companionAvailability(missionState,'UNIT_001').status==='expedition','assigned companion reports expedition status');ok(companionAssignmentStatusLabel(assignment,now).includes('remaining'),'active Expedition shows remaining time');ok(companionAssignmentStatusLabel(assignment,Date.parse(assignment.endsAt))==='Ready to claim','finished Expedition shows ready-to-claim state');const unavailableSuggestion=recommendedCompanionTrialTeam(missionState);ok(!unavailableSuggestion.ready&&unavailableSuggestion.missingRoles.includes('damage'),'Trial guidance reports a busy missing role');
rejects(()=>command(missionState,'companion_equip',{id:'UNIT_001'}),'assigned companion cannot equip');rejects(()=>command(missionState,'companion_assignment_claim',{id:assignment.assignmentId}),'early claim rejected');
missionState=parseSaveBackup(createSaveBackup(missionState));ok(missionState.account.companionAssignments![0].seed===assignment.seed,'mission seed retained');
const finish=Date.parse(assignment.endsAt);
const copperStored=(state:typeof missionState)=>[...state.inventory.stacks,...state.bank.stacks,...state.overflow.stacks].filter(row=>row.itemId==='COPPER_ORE').reduce((n,row)=>n+row.quantity,0);
const beforeCopper=copperStored(missionState),beforeCompanionCopper=missionState.account.companionMaterials?.COPPER_ORE??0;
missionState=command(missionState,'companion_assignment_claim',{id:assignment.assignmentId},finish);
const earnedCopper=missionState.account.companionAssignments![0].rewardSnapshot?.materials.COPPER_ORE??0;
ok(earnedCopper>=20&&copperStored(missionState)-beforeCopper===earnedCopper,'Expedition gathering rewards reach normal storage exactly once');
ok((missionState.account.companionMaterials?.COPPER_ORE??0)===beforeCompanionCopper,'Gathering rewards must not enter companion-only ledger');ok(missionState.account.companionAssignments![0].status==='claimed','completed assignment paid');ok(companionAssignmentStatusLabel(missionState.account.companionAssignments![0],finish).startsWith('Claimed · Grade'),'claimed Expedition exposes its final grade');ok(missionState.account.companionUnlockProgress?.['COMPANION_MISSIONS:REG_001']===1,'Sanctuary claim records regional companion unlock progress');ok(missionState.account.longTermMetrics?.['companions.expedition.MISSION_SCOUT_2H.starts']===1,'Expedition start telemetry recorded');ok(missionState.account.longTermMetrics?.['companions.expedition.MISSION_SCOUT_2H.claims']===1,'Expedition claim telemetry recorded');ok(Object.keys(missionState.account.longTermMetrics??{}).some(key=>key.startsWith('companions.expedition.MISSION_SCOUT_2H.grade.')),'Expedition grade telemetry recorded');
rejects(()=>command(missionState,'companion_assignment_claim',{id:assignment.assignmentId},finish),'duplicate assignment claim rejected');
let sGradeState=fixture();for(const id of ids)sGradeState.account.combatCompanionProgress![id]={...sGradeState.account.combatCompanionProgress![id],level:20,ascensionTier:2,bondLevel:6,bondXp:840};sGradeState.account.companionSanctuary!.expeditionPensLevel=1;const sGradeSuggestion=recommendedCompanionMissionTeam(sGradeState,'MISSION_SCOUT_2H',now);ok(sGradeSuggestion.ready&&sGradeSuggestion.grade==='S','high-investment regional expedition can reach S grade');sGradeState=command(sGradeState,'companion_assignment_start',{id:'MISSION_SCOUT_2H',ids:sGradeSuggestion.ids});const sGradeAssignment=sGradeState.account.companionAssignments!.find(row=>row.status==='active')!;sGradeState=command(sGradeState,'companion_assignment_claim',{id:sGradeAssignment.assignmentId},Date.parse(sGradeAssignment.endsAt));ok(sGradeState.account.companionUnlockProgress?.['COMPANION_S_GRADE:REG_001']===1,'S-grade Sanctuary claim records regional grade progression');
for(const payload of [{type:'companion_level',args:{id:'UNIT_001',gold:0}},{type:'companion_trial_floor',args:{id:'x',floor:1,victory:true}},{type:'companion_unlock',args:{id:'UNIT_024'}}])rejects(()=>validateGameCommand(payload),'forged reward authority blocked');
let capped=fixture();capped.account.companionSanctuary={...capped.account.companionSanctuary!,trainingGroundLevel:1,essenceBasinLevel:1,lastTrainingClaimAtMs:0,lastEssenceClaimAtMs:0};
capped=claimSanctuaryTraining(capped,now);capped=claimSanctuaryEssence(capped,now);
ok(JSON.stringify(claimSanctuaryTraining(capped,now))===JSON.stringify(capped),'training offline cap cannot be repeatedly harvested');
ok(JSON.stringify(claimSanctuaryEssence(capped,now))===JSON.stringify(capped),'basin offline cap cannot be repeatedly harvested');
ok(fixture().account.companionPhase2Profile?.showcaseSlotsUnlocked===1,'new collection starts with one showcase slot');
const supplies=fixture();supplies.account.companionSanctuary!.expeditionPensLevel=1;
supplies.account.companionMaterials={...supplies.account.companionMaterials,SUPPLIES:5};
const suppliesGold=supplies.character!.gold;rejects(()=>command(supplies,'companion_supplies'),'retired supply purchase rejected');
ok(supplies.account.companionMaterials!.SUPPLIES===5&&supplies.character!.gold===suppliesGold,'retired purchase does not modify existing balances');
const supplyBank=supplies.bank.gold??0,converted=command(supplies,'companion_unequip');
ok(converted.bank.gold===supplyBank+250&&converted.character!.gold===suppliesGold&&converted.account.companionMaterials!.SUPPLIES===undefined,'legacy supplies convert to shared Gold at original price');
ok(converted.account.companionMaterials!.IRONWOOD_FANG===supplies.account.companionMaterials!.IRONWOOD_FANG,'unrelated companion materials preserved');
const convertedAgain=command(parseSaveBackup(createSaveBackup(converted)),'companion_unequip');
ok(convertedAgain.bank.gold===supplyBank+250,'supply compensation survives reload without replay');
let bondReward=fixture();rejects(()=>command(bondReward,'companion_bond_reward',{id:'UNIT_001'}),'bond reward needs real progression');bondReward.account.combatCompanionProgress!.UNIT_001=applyCompanionBondXp(bondReward.account.combatCompanionProgress!.UNIT_001,270);
const bondEssence=bondReward.account.companionEssence!;bondReward=command(bondReward,'companion_bond_reward',{id:'UNIT_001'});ok(bondReward.account.companionEssence===bondEssence+20,'bond milestone paid');
bondReward=parseSaveBackup(createSaveBackup(bondReward));rejects(()=>command(bondReward,'companion_bond_reward',{id:'UNIT_001'}),'bond reward cannot replay after reload');
let rematch=fixture();rejects(()=>command(rematch,'companion_boss_rematch'),'rematch requires first story clear');rematch.character={...rematch.character!,level:100,xp:characterTotalXpAtLevel(100),hp:5000,currentHp:5000,attack:5000,defense:1200};rematch.defeatedBossIds=['FALLEN_KNIGHT'];rematch.account.companionBossClears={FALLEN_KNIGHT:1};
rematch=command(rematch,'companion_boss_rematch');ok(fallenKnightWeeklyStatus(rematch,now).remaining===2,'first successful rematch leaves two rewarded clears');ok(rematch.account.companionLastBattle?.title==='Fallen Knight rematch','rematch result is visible');
rematch=parseSaveBackup(createSaveBackup(rematch));ok(fallenKnightWeeklyStatus(rematch,now).remaining===2,'weekly boss allowance survives reload');rematch=command(rematch,'companion_boss_rematch');ok(fallenKnightWeeklyStatus(rematch,now).remaining===1,'second rewarded rematch remains available');rematch=command(rematch,'companion_boss_rematch');ok(fallenKnightWeeklyStatus(rematch,now).remaining===0,'third rewarded rematch reaches weekly cap');rejects(()=>command(rematch,'companion_boss_rematch'),'fourth rewarded rematch cannot replay in the same UTC week');const nextBossWeek=now+7*86400000;rematch.character={...rematch.character!,level:100,xp:characterTotalXpAtLevel(100),currentHp:rematch.character!.hp};command(rematch,'companion_boss_rematch',undefined,nextBossWeek);ok(true,'next UTC week permits the next rewarded rematch');
const loadedQuest=parseSaveBackup(createSaveBackup({...quest,account:{...quest.account,unlockedCombatCompanionIds:[],combatCompanionProgress:{}}}));ok(!loadedQuest.account.unlockedCombatCompanionIds?.length,'save reload must not mint an unchosen starter companion from a completed quest');
for(const payload of [{type:'companion_supplies',args:{gold:0}},{type:'companion_monthly',args:{id:'NO_PRESTIGE_15',complete:true}},{type:'companion_boss_rematch',args:{won:true}}])rejects(()=>validateGameCommand(payload),'new reward actions reject forged authority');
let trained=fixture();for(const id of ids)trained.account.combatCompanionProgress![id]={...trained.account.combatCompanionProgress![id],level:20,ascensionTier:2};
trained.account.companionSanctuary={...trained.account.companionSanctuary!,trainingGroundLevel:1,lastTrainingClaimAtMs:now-7*86400000};
trained=command(trained,'companion_training');
const convertedHousingEssence=trained.account.companionEssence!-10000;
ok(convertedHousingEssence>0&&convertedHousingEssence<=COMPANION_MAX_XP_WEEKLY_ESSENCE_CAP&&trained.account.companionOverflow?.essenceConvertedThisWeek===convertedHousingEssence,'max-level Sanctuary training converts Housing-boosted XP within shared weekly cap');
ok(command(trained,'companion_training').account.companionEssence===trained.account.companionEssence,'training conversion cannot be repeatedly claimed');
let bondLadder=fixture();bondLadder.account.combatCompanionProgress!.UNIT_001=applyCompanionBondXp(bondLadder.account.combatCompanionProgress!.UNIT_001,7560);const beforeBondRewards=bondLadder.account.companionEssence!;for(const level of [2,4,6,8])bondLadder=command(bondLadder,'companion_bond_reward',{id:'UNIT_001',level});ok(bondLadder.account.companionEssence===beforeBondRewards+190,'Bond 2/4/6/8 milestone rewards pay once');rejects(()=>command(bondLadder,'companion_bond_reward',{id:'UNIT_001',level:8}),'Bond milestone cannot replay');ok(!(bondLadder.account.companionPhase2Profile?.codexRewardIds??[]).some(id=>id.startsWith('COMPANION_PORTRAIT_')||id.startsWith('COMPANION_TITLE_')),'Bond claims no longer mint retired portrait or title entitlements');
let legacyBond=fixture();legacyBond.account.combatCompanionProgress!.UNIT_001=applyCompanionBondXp(legacyBond.account.combatCompanionProgress!.UNIT_001,7560);legacyBond.account.companionPhase2Profile={showcaseCompanionIds:[],showcaseSlotsUnlocked:1,codexRewardIds:['COMPANION_PORTRAIT_UNIT_001']};legacyBond=command(legacyBond,'companion_bond_reward',{id:'UNIT_001',level:8});ok(legacyBond.account.companionPhase2Profile?.codexRewardIds?.includes('COMPANION_PORTRAIT_UNIT_001'),'existing legacy IDs are preserved on claim');ok(!legacyBond.account.companionPhase2Profile?.codexRewardIds?.includes('COMPANION_TITLE_UNIT_001'),'Bond 8 does not grant a new retired title');
ok(companionTechniques('UNIT_013').some(t=>t.name==='Venom Ambush')&&companionTechniques('UNIT_017').some(t=>t.name==='Shatterfang'),'regional companions have authored techniques');
ok(companionTechniques('EVT_UNIT_003').some(t=>t.name==='Root Bastion')&&companionTechniques('EVT_UNIT_009').some(t=>t.name==='Grand Bell'),'event companions have authored techniques');
ok(COMBAT_COMPANIONS.find(d=>d.id==='UNIT_013')?.activeAbility.name==='Venom Pounce'&&COMBAT_COMPANIONS.find(d=>d.id==='UNIT_015')?.activeAbility.name==='Solar Carapace','regional companion authored ability copy is visible');
ok(ALL_COMBAT_COMPANIONS.find(d=>d.id==='EVT_UNIT_003')?.activeAbility.name==='Living Bastion'&&ALL_COMBAT_COMPANIONS.find(d=>d.id==='EVT_UNIT_009')?.activeAbility.name==='Frostbell Cycle','event companion authored ability copy is visible');
const tyrantDef=COMBAT_COMPANIONS.find(d=>d.id==='UNIT_016')!,regentDef=COMBAT_COMPANIONS.find(d=>d.id==='UNIT_024')!,heartbondDef=ALL_COMBAT_COMPANIONS.find(d=>d.id==='EVT_UNIT_002')!;
ok(companionAscensionCost(tyrantDef,3).materialId==='ASTRAL_SCRIPT'&&companionAscensionCost(tyrantDef,'mastery').materialId==='TRIAL_SANCTUARY_MATERIAL','Sunscar Prestige ascension uses tiered materials');
ok(companionAscensionCost(regentDef,2).materialId==='BLACKGLASS_CORE'&&companionAscensionCost(regentDef,'mastery').materialId==='REGENT_SIGIL','Ashlands Prestige ascension uses regional catalysts');
ok(companionAscensionCost(heartbondDef,3).materialId==='TRIAL_SANCTUARY_MATERIAL'&&companionAscensionCost(heartbondDef,'mastery').materialQuantity===10,'event Prestige progression remains available through Trial materials');
ok(companionMaterialSources('BLACKGLASS_CORE').some(source=>source.includes('Blackglass Mireling'))&&companionMaterialSources('REGENT_SIGIL').some(source=>source.includes('Ashen Revenant')),'new Ashlands ascension catalysts have live sources');
const bondBase=command(fixture(),'companion_equip',{id:'UNIT_001'}),bondBoost=structuredClone(bondBase);bondBoost.account.companionSanctuary!.bondHallLevel=3;
ok(recordCompanionActivity(bondBoost,'combat','MOSS_RAT',100,now).account.combatCompanionProgress!.UNIT_001.bondXp===460,'Bond Hall applies exactly once to hunting (Housing no longer boosts Bond XP)');
console.log(`PASS companion integration: ${checks} checks`);

// Scouting 2.0 dispatch lane. A migrated account keeps the old free-form
// exploration closed, but the rotating board is the replacement, so sending
// companions on an offer that is live this rotation must still work.
{
 const boardIds=new Set(activeCompanionMissions(now).definitions.map(row=>row.id));
 ok(boardIds.has('MISSION_SCOUT_2H'),'The starter mission is always on the board');
 const offBoard=COMPANION_MISSIONS.find(row=>!boardIds.has(row.id));
 ok(!!offBoard,'The catalogue is larger than a single rotation');
 const migrated=()=>{
  const s=fixture();
  s.account.combatCompanionProgress!.UNIT_001.level=5;
  s.account.companionSanctuary!.expeditionPensLevel=1;
  s.account.longTermAccountScopeId='ACC_BOARD';
  s.account.explorationProgress={version:1,accountId:'ACC_BOARD',xp:291808,retainedSlots:1};
  return s;
 };
 ok(!!accountExplorationProgress(migrated()),'Fixture really is a migrated account');
 const dispatched=command(migrated(),'companion_assignment_start',{id:'MISSION_SCOUT_2H',ids:['UNIT_001']});
 ok((dispatched.account.companionAssignments??[]).length===1,'A migrated account dispatches a board mission');
 // The guard runs before mission validation, so a refusal here is the lane and
 // never an unrelated requirement failure.
 let closed=false;
 try{command(migrated(),'companion_assignment_start',{id:offBoard!.id,ids:['UNIT_001']});}
 catch(error){closed=/legacy_exploration_dispatch_closed/.test(String(error));}
 ok(closed,'A mission off the current board stays closed');
 console.log('PASS rotating expedition board: migrated accounts dispatch from the live board only');
}

// 2.0.7 rollout: an unfinished expedition settles once at full reward; later claims are no-ops, never errors.
{
 let roll=fixture();roll.account.combatCompanionProgress!.UNIT_001.level=5;roll.account.companionSanctuary!.expeditionPensLevel=1;
 roll=command(roll,'companion_assignment_start',{id:'MISSION_SCOUT_2H',ids:['UNIT_001']});
 roll.account.companionRolloutSettlement=undefined;
 const started=roll.account.companionAssignments![0];
 const settled=settleCompanionExpeditionsForRollout(roll,now+1000);
 const row=(state:typeof roll)=>state.account.companionAssignments!.find(a=>a.assignmentId===started.assignmentId)!;
 ok(settled.settledIds.includes(started.assignmentId),'unfinished expedition settles at rollout');
 ok(row(settled.state).status==='claimed'&&!!row(settled.state).rewardSnapshot,'unfinished expedition is claimed with a full reward snapshot');
 ok(settled.state.account.companionRolloutSettlement===COMPANION_ROLLOUT_SETTLEMENT,'rollout flag is stored on the account');
 ok(settleCompanionExpeditionsForRollout(settled.state,now+2000).settledIds.length===0,'rollout settles each account once');
 const replay=executeGameCommand(settled.state,{type:'companion_assignment_claim',args:{id:started.assignmentId}},now+3000).state;
 ok(row(replay).status==='claimed'&&JSON.stringify(row(replay).rewardSnapshot)===JSON.stringify(row(settled.state).rewardSnapshot),'claim after rollout is a no-op, not an error, and pays nothing twice');
 // The full trip counts, the stored end is the moment of the update, and nobody stays busy.
 ok(Date.parse(row(settled.state).endsAt)===now+1000&&companionAvailability(settled.state,'UNIT_001').status==='available','the companion is free at once');
 // A trip started after the settlement runs its full time.
 const later=command(settled.state,'companion_assignment_start',{id:'MISSION_SCOUT_2H',ids:['UNIT_001']});
 const fresh=later.account.companionAssignments!.find(a=>a.status==='active')!;
 ok(!!fresh&&settleCompanionExpeditionsForRollout(later,now+5000).settledIds.length===0,'a new expedition is never settled early');
 ok(settleCompanionExpeditionsForRollout({...roll,character:null},now+1000).state.account.companionRolloutSettlement===undefined,'without a character nothing is marked as done');
 // A broken record stays as it is and does not stop the other one; the date lock protects trips after the rollout.
 const broken={...started,assignmentId:'CA_broken',missionId:'MISSION_GONE',companionIds:['UNIT_002']};
 const mixed=settleCompanionExpeditionsForRollout({...roll,account:{...roll.account,companionAssignments:[broken,...roll.account.companionAssignments!]}},now+1000);
 ok(mixed.settledIds.join()===started.assignmentId,'one broken record does not block the rest');
 // A row that is not a record at all must not lock the account out, nor cost the good trip beside it its payout.
 const withNull={...roll,account:{...roll.account,companionAssignments:[null as any,...roll.account.companionAssignments!]}};
 const cleaned=settleCompanionExpeditionsForRollout(withNull,now+1000);
 ok(cleaned.settledIds.join()===started.assignmentId&&!cleaned.state.account.companionAssignments!.includes(null as any),'a null row is dropped and the good trip is still paid');
 ok(executeGameCommand({...roll,account:{...roll.account,companionAssignments:[null as any]}},{type:'stop'},now+1000).state.account.companionRolloutSettlement===COMPANION_ROLLOUT_SETTLEMENT,'a null row does not make commands fail');
 const far=ROLLOUT_STARTED_BEFORE_MS+1000,late={...started,startedAt:new Date(far).toISOString(),endsAt:new Date(far+7200000).toISOString()};
 ok(settleCompanionExpeditionsForRollout({...roll,account:{...roll.account,companionAssignments:[late]}},far+1000).settledIds.length===0,'trips started after the last deploy day are never settled');
 console.log('PASS 2.0.7 rollout: unfinished and ended expeditions settle once at full reward');
}
