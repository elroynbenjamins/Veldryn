import {timeUnits} from '../i18n/duration-format';
import {contentText} from '../i18n/content-text';
import {gameErrorText} from '../i18n/game-error-text';
import type {Language} from '../i18n/languages';
import {useGameLanguage} from '../i18n/GameLanguageProvider';
import {useAuthSession} from '../online/AuthSessionProvider';
import {COMPANION_TOUR_STEPS,companionSectionGuideForScouting,companionTutorialContext} from '../core/companion-tutorial';
import {companionTutorialText} from '../i18n/companion-tutorial';
import {SectionGuide} from './SectionGuide';
import {companionContent,companionMessage,companionTranslator,companionLabel,companionError} from '../i18n/companions';
import {companionCombatAbilityName,companionTechniqueName,companionTrialAbilityName} from '../i18n/companion-combat-names-de';
import React,{useEffect,useMemo,useRef,useState} from 'react';
import {Image,Pressable,ScrollView,StyleSheet,Text,View,useWindowDimensions} from 'react-native';
import type {GameState} from '../core/types';
import type {GameCommand} from '../core/game-commands';
import type {CompanionAbilityDefinition,CompanionSanctuaryUpgrade,CompanionUnlockRequirementType} from '../core/combat-companion-types';
import {visibleCombatCompanions,combatCompanionDef,COMPANION_BOND_ESSENCE_REWARDS,COMPANION_RARITY_CONFIG,COMPANION_SANCTUARY_CONFIG,COMPANION_SANCTUARY_TRAINING_XP_PER_DAY,COMPANION_SANCTUARY_WEEKLY_ESSENCE,COMPANION_STAGE_CAPS} from '../content/combat-companions';
import {combatCompanionUiModel,companionXpToNextLevel,companionSanctuaryUpgradeCost,companionCombatContribution,companionCanRecruitFromRequirements,sanitizeCombatCompanionState} from '../core/combat-companions';
import {companionAvailability,companionCanBeEquipped,companionOwned,companionView,companionEconomy,assertCompanionIdle,companionUnlockFacts,recommendedCompanionMissionTeam,recommendedCompanionTrialTeam,recommendedCompanionTrialStageTeam} from '../core/companion-runtime';
import {challengeBoard} from '../core/companion-challenge-board';
import {COMPANION_MISSIONS,COMPANION_SPECIAL_CHALLENGES,COMPANION_TRIAL_BOSS_INTERVAL,COMPANION_TRIAL_FLOOR_COUNT,COMPANION_WEEKLY_CHALLENGES,companionTrialSeasonDefinition,companionTrialRecommendedPower,companionServerDefinition} from '../../../../backend/src/server/companions/content';
import {buildOwnedCompanionCombatant} from '../../../../backend/src/server/companions/combat-adapter';
import {companionAssignmentStatusLabel,companionMaterialName,companionMaterialSourceTargets,companionHousingMaterialSource,companionNextMasteryTargets,companionNextUnlockTargets,companionProgressionRoadmap,companionRequirementProgress,companionRecoverySeconds,companionRewardLabel,companionStarterTeamProgress,companionStarterMilestone,companionUnlockGuidance} from '../core/companion-presentation';
import type {CompanionMaterialSourceTarget} from '../core/companion-presentation';
import {companionTrialBossPreview,companionTrialEncounterTheme} from '../../../../backend/src/server/companions/trials';
import {companionTrialRotationPreview} from '../../../../backend/src/server/companions/trial-season';
import {companionTeamPower,individualCompanionPower,validateCompanionTrialTeam} from '../../../../backend/src/server/companions/team';
import {companionUnlockRequirementProgress} from '../../../../backend/src/server/companions/progression-v2';
import {activeCompanionTechnique,companionSignatureTechnique} from '../../../../backend/src/server/companions/content';
import {companionBondProgress} from '../core/companion-bond-progress';
import {activeCompanionMissions,companionExpeditionPenCapacity,validateCompanionMissionTeam} from '../../../../backend/src/server/companions/assignments';
import {validateSpecialCompanionChallenge} from '../../../../backend/src/server/companions/special-challenges';
import {Panel} from './Panel';
import {MonsterPortraitFrame} from './MonsterPortraitFrame';
import {MONSTERS} from '../content/monsters';
import {GameButton} from './GameButton';
import {CompanionTrainingV50Panel} from './CompanionTrainingV50Panel';
import {CompanionIndex} from './CompanionIndex';
import {CompanionExpeditionsV50Panel} from './CompanionExpeditionsV50Panel';
import {CompanionTrialStage} from './CompanionTrialStage';
import {CompanionTower} from './CompanionTower';
import {CompanionFacility,CompanionCostBreakdown} from './CompanionUpgradePresentation';
import {GameModalSurface,GameModalHeader} from './GameModalSurface';
import {sanctuaryClaimReceipt,type SanctuaryClaimKind,type SanctuaryClaimReceipt} from '../core/sanctuary-claim-receipt';
import {CombatTheaterModal} from './CombatTheaterModal';
import {CompanionProgressMoment,isCompanionProgressMoment} from './CompanionProgressMoment';
import {companionArtSource} from '../theme/companion-art';
import {frostfallCompanionAbilityArt} from '../theme/frostfall-companion-ability-art';
import {equipmentTheme,radii,spacing,typography,type ThemeColors} from '../theme/theme';
import {useGameTheme} from '../theme/ThemeContext';
import {CompanionDisclosure,CompanionTeamPortraits,CompanionPickerPortrait,companionRarityBorder,companionRoleTone,companionFeatureTone} from './CompanionPresentation';
import {UiIcon} from './UiIcon';
import {ResourceIcon} from './ResourceIcon';
import {CombatGlyph} from './CombatGlyph';
import type {CombatGlyphKind} from '../theme/combat-glyph-assets.generated';
import type {UiIconName} from '../theme/ui-icons';
import {companionHousingBonuses,companionHousingTier,companionHousingVisual,companionHousingUpgradeAffordability,COMPANION_HOUSING_VISUALS} from '../core/companion-housing';
import {COMPANION_AFFINITIES,companionAffinity} from '../core/companion-affinities';
import {companionTrialStageTeamMatchup} from '../../../../backend/src/shared/companion-trial-stage-matchups';
import {companionTrialMonthlyHazard} from '../../../../backend/src/shared/companion-trial-monthly-hazards';
import {SCOUTING_2_UI_CUTOVER_RELEASED} from '../core/exploration-scouting-cutover-ui-review';
import {accountExplorationProgress} from '../core/account-exploration-progress';
import {scoutingReviewText} from '../i18n/exploration-scouting-review';

// 2.0 retirement: preserve the legacy component for a future redesign.
// This review must not ship until reward sources and active-run recovery are migrated.
const COMPANION_TRIALS_2_UI_ENABLED:boolean=false;
const sections=['Collection','Training','Sanctuary','Trials','Expeditions'] as const;

function companionAbilityGlyphs(ability:CompanionAbilityDefinition,cooldownSeconds:number,language:Language):readonly {kind:CombatGlyphKind;label:string}[]{
 const target=ability.target.toLowerCase(),rows:{kind:CombatGlyphKind;label:string}[]=[
  {kind:'cooldown',label:timeUnits(language,`${cooldownSeconds}s`)},
  {kind:/(all|area|chain|party|team|enemies)/.test(target)?'multi_target':'single_target',label:contentText(language,ability.target)},
 ];
 if(ability.effect.durationSeconds)rows.push({kind:'duration',label:timeUnits(language,`${ability.effect.durationSeconds}s`)});
 if(ability.effect.kind==='execute')rows.push({kind:'execute',label:'Execute'});
 if(ability.effect.kind==='cleanse')rows.push({kind:'cleanse',label:'Cleanse'});
 if(ability.effect.kind==='chain_damage'&&!rows.some(row=>row.kind==='multi_target'))rows.push({kind:'multi_target',label:'Chain damage'});
 return rows;
}
export type CompanionNavigationState={section:typeof sections[number]|'Codex';selection:string};
const sectionIcons:Record<typeof sections[number],UiIconName>={Collection:'companions',Training:'training',Sanctuary:'sanctuary',Trials:'trials',Expeditions:'expedition' as UiIconName};
const trialRoles=['tank','damage','support'] as const;
const roleGlyph={damage:'⚔',tank:'◆',support:'✦'};
const roleTone={damage:{color:'#e26d5a',surface:'#321d1b',line:'#8f4339'},tank:{color:'#58bca8',surface:'#17302d',line:'#347b70'},support:{color:'#c78ce8',surface:'#30223a',line:'#76518b'}} as const;
const expeditionFilters=['All','Short','Long','Asterfall','Sunscar','Frostmarch','Ashlands'] as const;
type ExpeditionFilter=typeof expeditionFilters[number];
function missionMatchesFilter(m:typeof COMPANION_MISSIONS[number],filter:ExpeditionFilter){if(filter==='All')return true;const hours=m.durationMs/3600000;if(filter==='Short')return hours<=4;if(filter==='Long')return hours>=8;const origin={Asterfall:'REG_001',Sunscar:'REG_SUNSCAR',Frostmarch:'REG_FROSTMARCH',Ashlands:'REG_ASHLANDS'}[filter];return m.originId===origin;}
/** Shared game pixel-art assets keep requirement symbols legible on every platform. */
const requirementIcon:Record<CompanionUnlockRequirementType,UiIconName>={
 quest:'quests',achievement:'rewards',boss_kills:'trials',dungeon_clears:'dungeon',
 monster_mastery:'world',skill_level:'skills',reputation:'guild',collection:'inventory',
 event_currency:'events',event_challenge:'trials',meta:'companions',
};
const portraitIds=['IRONWOOD_WOLF','OATHBOUND_SQUIRE','FIELD_WISP','VENOM_WEAVER','FOREST_TROLL','ECHO_BAT','MIRE_HERON','THORNLING','CAVE_SKITTER','LANTERN_WRETCH'];
const materialOrCompanionName=(language:Language,id:string)=>contentText(language,combatCompanionDef(id)?.name??companionMaterialName(id));


const missionErrorText=(reason:string)=>{
 const copy:Record<string,string>={
  unknown_companion_mission:'This assignment is unavailable.',
  companion_mission_not_active:'This assignment is not on the active weekly board.',
  invalid_mission_team_size:'Choose the required number of companions.',
  duplicate_companion:'Choose different companions for each slot.',
  companion_expedition_pen_tier:'Upgrade Expedition Pens to use this assignment.',
  companion_not_owned:'One or more selected companions are not owned.',
  companion_unavailable:'One or more selected companions are unavailable.',
  companion_busy:'One or more selected companions are already busy.',
  equipped_companion_cannot_be_assigned:'Unequip your assisting companion before sending it.',
  trial_companion_cannot_be_assigned:'A companion in an active Trial cannot be sent on an Expedition.',
  companion_below_mission_level:'One or more selected companions need a higher level.',
  companion_below_mission_bond:'One or more selected companions need a higher Bond level.',
  companion_rarity_not_allowed:'This assignment restricts companion rarity.',
  companion_origin_not_allowed:'This assignment requires a companion from its listed region.',
  mission_requires_tank:'Add a Tank companion.',
  mission_requires_damage:'Add a Damage companion.',
  mission_requires_support:'Add a Support companion.',
 };
 if(copy[reason])return copy[reason];
 if(reason.startsWith('mission_requirement_'))return 'The selected team does not meet every assignment requirement.';
 return reason.replace(/_/g,' ');
};
export function CombatCompanionPanel({state,now,onCommand,onOpenScouting,onNavigateSource,initialNavigation,onNavigationChange,attentionLabels=[],challengesOnly}:{state:GameState;now:number;onCommand:(command:GameCommand)=>Promise<void>;onOpenScouting?:()=>boolean;onNavigateSource?:(source:CompanionMaterialSourceTarget)=>void;initialNavigation?:CompanionNavigationState;onNavigationChange?:(navigation:CompanionNavigationState)=>void;attentionLabels?:readonly string[];challengesOnly?:{onClose:()=>void}}){
 const roster=visibleCombatCompanions(state.account,now);
 const affinityRuleLabel=(r:any)=>r.type==='require_affinity'?r.count+'× '+label(COMPANION_AFFINITIES[r.affinity as keyof typeof COMPANION_AFFINITIES].label):r.type==='prohibit_affinity'?t('No {affinity}',{affinity:label(COMPANION_AFFINITIES[r.affinity as keyof typeof COMPANION_AFFINITIES].label)}):r.type==='affinity_diversity'?t('{count}+ different Affinities',{count:r.count}):r.type==='affinity_unique'?t('All Affinities unique'):label(String(r.type));
 const language=useGameLanguage(),t=companionTranslator(language),label=(value:string)=>companionLabel(language,value),facilityLabel=(value:string)=>label(value).replace(/^./,char=>char.toUpperCase());
 const amount=(value:number)=>value.toLocaleString(language);

  const C=useGameTheme(),equipmentColors=equipmentTheme(C),s=useMemo(()=>makeStyles(C),[C]);
   const {session}=useAuthSession();
   const guideScope=session?.user.id??state.character?.id??'';
  const [detailOpen,setDetailOpen]=useState(false);
  const [detailTab,setDetailTab]=useState<'overview'|'skills'|'unlock'>('overview');
  const [claimReceipt,setClaimReceipt]=useState<SanctuaryClaimReceipt|null>(null);
  const pendingClaim=useRef<{kind:SanctuaryClaimKind;before:GameState}|null>(null);
  useEffect(()=>{const pending=pendingClaim.current;if(!pending)return;const receipt=sanctuaryClaimReceipt(pending.before,state,pending.kind);if(receipt){pendingClaim.current=null;setClaimReceipt(receipt);}},[state]);
   const [openBondOnEntry,setOpenBondOnEntry]=useState(false);
  const [codexView,setCodexView]=useState<'progress'|'showcase'|'rewards'>('progress');
  const {height:windowHeight}=useWindowDimensions();
  const [inspectTrialCompanion,setInspectTrialCompanion]=useState<string|null>(null);
  const [trialRoleFilter,setTrialRoleFilter]=useState<'all'|typeof trialRoles[number]>('all'),[trialSort,setTrialSort]=useState<'power'|'level'|'rarity'|'affinity'>('power');
  const [trialSheet,setTrialSheet]=useState<null|'team'|'boss'|'season'|'challenges'|'battle'>(challengesOnly?'challenges':null),[bossFloor,setBossFloor]=useState(5),[showTrialDetails,setShowTrialDetails]=useState(false);
  const companionOnlyScouting=SCOUTING_2_UI_CUTOVER_RELEASED||!!onOpenScouting||!!accountExplorationProgress(state);
  const [section,setSectionState]=useState<typeof sections[number]|'Codex'>(()=>companionOnlyScouting&&initialNavigation?.section==='Expeditions'?'Collection':initialNavigation?.section??'Collection'),[selection,setSelection]=useState(()=>initialNavigation?.selection&&roster.some(row=>row.id===initialNavigation?.selection)?initialNavigation.selection:state.character?.equippedCombatCompanionId??'UNIT_001'),[team,setTeam]=useState<string[]>(()=>{const saved=state.account.companionTrialFormationIds??[],owned=companionOwned(state);if(saved.length===3&&saved.every(id=>['available','equipped'].includes(companionAvailability(state,id).status))&&validateCompanionTrialTeam({companionIds:saved,owned}).ok)return [...saved];const suggested=recommendedCompanionTrialTeam(state,now);return suggested.ready?suggested.ids:[];}),[mission,setMission]=useState(COMPANION_MISSIONS[0].id),[missionFilter,setMissionFilter]=useState<ExpeditionFilter>('All'),[missionFilterOpen,setMissionFilterOpen]=useState(false),[busy,setBusy]=useState(false),[message,setMessage]=useState(''),[messageError,setMessageError]=useState(false);
  const setSection=(next:typeof sections[number]|'Codex')=>setSectionState(!COMPANION_TRIALS_2_UI_ENABLED&&next==='Trials'?'Collection':next);
  const sectionGuide=companionSectionGuideForScouting(section,companionOnlyScouting);
  const guideContext=useMemo(()=>companionTutorialContext(state,section),[state,section]);
  const navigationCallback=useRef(onNavigationChange);
  navigationCallback.current=onNavigationChange;
  useEffect(()=>{navigationCallback.current?.({section,selection});},[section,selection]);
  // Every companion opens on Overview, never on the tab left behind by the last one.
  useEffect(()=>{setDetailTab('overview')},[selection,detailOpen]);
  useEffect(()=>{if(!message||messageError)return;const timer=setTimeout(()=>setMessage(''),4500);return()=>clearTimeout(timer)},[message,messageError]);
  useEffect(()=>{setMessage('');setMessageError(false)},[section]);
  useEffect(()=>{if(challengesOnly&&trialSheet===null)challengesOnly.onClose();},[trialSheet]);
  const lock=useRef(false);
  // Opening sheets, expanding details and changing filters must not recompute
  // the full companion codex or account economy without new gameplay state.
  const view=useMemo(()=>companionView(state,now),[state,now]);
  const model=useMemo(()=>roster.some(def=>def.id===selection)?combatCompanionUiModel(state,selection):undefined,[state,now,selection]);
  const housingState=useMemo(()=>sanitizeCombatCompanionState(state),[state]);
  const e=useMemo(()=>companionEconomy(state),[state]);
  const [attentionOpen,setAttentionOpen]=useState(false);
  const progress=model?.progress;
  // Display the server-derived cooldown after Bond and Technique bonuses.
  const selectedAbilityCooldown=useMemo(()=>{
    if(!model)return 0;
    if(!companionServerDefinition(model.def.id))return model.def.activeAbility.cooldownSeconds;
    const snapshot=model.progress?{...model.progress,companionId:model.def.id}:{companionId:model.def.id,level:1,xp:0,ascensionTier:0 as const,bondLevel:1,bondXp:0,bondTraitUnlocked:false};
    return Math.round(buildOwnedCompanionCombatant(snapshot,{mode:'character_assist'}).abilities[0].cooldownMs/100)/10;
  },[model]);
  const equipped=state.character?.equippedCombatCompanionId,contribution=useMemo(()=>companionCombatContribution(state),[state]),run=view.trial.progress.season.activeRun;
  const recovery=companionRecoverySeconds(state,now),season=companionTrialSeasonDefinition(view.trial.progress.season.seasonKey),rotationPreview=useMemo(()=>companionTrialRotationPreview(now),[now]),specialFacts=useMemo(()=>companionUnlockFacts(state),[state]),trialSuggestion=useMemo(()=>recommendedCompanionTrialTeam(state,now),[state,now]),expeditionSuggestion=useMemo(()=>recommendedCompanionMissionTeam(state,mission,now),[state,mission,now]);
  const safeTeam=team.filter(id=>!!view.owned[id]);
  const named=(id:string)=>materialOrCompanionName(language,id);
  const successMessage=(type:string,args?:Record<string,unknown>)=>{
    const id=typeof args?.id==='string'?args.id:selection,target=combatCompanionUiModel(state,id),name=target?.def.name??named(id);
    if(type==='companion_level'&&target?.progress)return `TRAINING COMPLETE · ${name} reached Level ${Math.min(target.maxLevel,target.progress.level+1)}.`;
    if(type==='companion_ascend'&&target?.nextAscensionTier){const cap=COMPANION_STAGE_CAPS[target.def.rarity][target.nextAscensionTier];return `ASCENSION COMPLETE · ${name} reached Tier ${target.nextAscensionTier}. Level cap ${cap} is now available.`;}
    if(type==='companion_master')return `PRESTIGE MASTERY COMPLETE · ${name} reached its final mastery milestone.`;
    if(type==='companion_bond_reward'){const level=Number(args?.level??0),essence=COMPANION_BOND_ESSENCE_REWARDS[level as keyof typeof COMPANION_BOND_ESSENCE_REWARDS],reward=essence===undefined?'Bond reward':essence+' Essence';return `BOND REWARD CLAIMED · ${name} · Bond ${level} · ${reward}.`;}
    if(type==='companion_recruit')return `${name} joined your permanent roster.`;
    if(type==='companion_technique')return `TECHNIQUE READY · ${name}'s signature technique is active.`;
    if(type==='companion_boss_rematch')return 'FALLEN KNIGHT REMATCH · Weekly boss rewards and progression updated.';
    return 'Companion progress saved.';
  };
  const act=async(type:string,args?:Record<string,unknown>)=>{if(lock.current)return;lock.current=true;setBusy(true);setMessage('');setMessageError(false);const isClaim=type==='companion_training'||type==='companion_essence';if(isClaim)pendingClaim.current={kind:type as SanctuaryClaimKind,before:state};try{const success=successMessage(type,args);await onCommand({type,args});if(!isClaim)setMessage(success);if(type==='companion_trial_floor'||type==='companion_special')setTrialSheet('battle');}catch(error){if(isClaim)pendingClaim.current=null;setMessageError(true);setMessage(gameErrorText(language,error,'Unable to complete action.'));}finally{lock.current=false;setBusy(false);}};
  const btn=(title:string,type:string,args?:Record<string,unknown>,disabled=false)=> <GameButton title={title} disabled={busy||disabled} onPress={()=>act(type,args)}/>;
  const idle=(id:string)=>{try{assertCompanionIdle(state,id);return true;}catch{return false;}};
  const activeMissionRotation=activeCompanionMissions(now),activeMissionPool=activeMissionRotation.definitions,visibleMissions=activeMissionPool.filter(m=>missionMatchesFilter(m,missionFilter));
  const penLevel=state.account.companionSanctuary?.expeditionPensLevel??0,penCapacity=companionExpeditionPenCapacity(penLevel),activeAssignmentCount=view.assignments.filter(a=>a.status==='active').length,readyAssignmentCount=view.assignments.filter(a=>a.status==='completed').length,expeditionFull=activeAssignmentCount>=penCapacity,displayAssignments=[...view.assignments].sort((a,b)=>({completed:0,active:1,claimed:2,cancelled:3}[a.status]-{completed:0,active:1,claimed:2,cancelled:3}[b.status])||Date.parse(a.endsAt)-Date.parse(b.endsAt));
  const ownedIds=Object.keys(view.owned),starterTeam=companionStarterTeamProgress(state),starterMilestone=companionStarterMilestone(state),unlockTargets=companionNextUnlockTargets(state,3),masteryTargets=companionNextMasteryTargets(state,3),codexRewards=view.codex.profile.codexRewardIds??[],codexEntries=view.codex.entries,discoveredEntries=codexEntries.filter(entry=>entry.state==='discovered'),unknownCount=codexEntries.filter(entry=>entry.state==='unknown').length,trialTeamValid=safeTeam.length===3&&safeTeam.every(idle)&&validateCompanionTrialTeam({companionIds:safeTeam,owned:view.owned}).ok;
const selectedIndex=Math.max(0,roster.findIndex(def=>def.id===selection)),selectedMonster=MONSTERS.find(monster=>monster.id===portraitIds[selectedIndex%portraitIds.length]),selectedEventPortrait=companionArtSource(selection),selectedCodexEntry=codexEntries.find(entry=>entry.companionId===selection);
  const selectedHousing=model?companionHousingVisual(model.def.id,housingState.account.companionHousingTiers):undefined,selectedHousingTier=model?companionHousingTier(model.def.id,housingState.account.companionHousingTiers):0,housingUpgrade=model?companionHousingUpgradeAffordability(housingState,model.def.id):undefined,nextHousing=model&&selectedHousingTier<3?COMPANION_HOUSING_VISUALS[selectedHousingTier+1]:undefined;
  const progressionRoadmap=model?companionProgressionRoadmap(state,model.def.id):undefined,ascensionSources=model?.def.ascensionMaterialId?companionMaterialSourceTargets(model.def.ascensionMaterialId):[],recentUnlock=!!progress?.obtainedAtMs&&now-progress.obtainedAtMs>=0&&now-progress.obtainedAtMs<300000;
  const openMaterialSource=(source:CompanionMaterialSourceTarget)=>{setDetailOpen(false);if(source.kind==='companion'){setSection(source.section);return;}if(source.kind!=='info')onNavigateSource?.(source);};
  const roadmapView=progressionRoadmap?<View style={s.roadmap}><View style={s.roadmapHeader}><View style={s.flex}><Text style={s.name}>{progressionRoadmap.owned ? t("Progression roadmap") : t("Recruitment roadmap")}</Text><Text style={s.body}>{t("Next · {value0}", {value0: companionContent(language,progressionRoadmap.nextStep)})}</Text></View><Text style={s.roadmapNext}>{t("NEXT")}</Text></View><Text style={s.roadmapLane}>{t("POWER PATH")}</Text>{progressionRoadmap.power.map(step=><View key={step.id} style={s.roadmapRow}><Text style={[s.roadmapMark,step.status==='complete'?s.roadmapDone:step.status==='ready'?s.roadmapReady:step.status==='current'?s.roadmapCurrent:s.roadmapFuture]}>{step.status==='complete' ? '✓' : step.status==='ready' ? '!' : '○'}</Text><View style={s.flex}><Text style={s.name}>{companionContent(language,step.label)}</Text><Text style={s.body}>{companionContent(language,step.detail)}</Text><Text style={s.roadmapReward}>{companionContent(language,step.reward)}</Text></View><Text style={[s.roadmapState,step.status==='complete'?s.roadmapDone:step.status==='ready'?s.roadmapReady:step.status==='current'?s.roadmapCurrent:s.roadmapFuture]}>{label(step.status).toLocaleUpperCase(language)}</Text></View>)}{progressionRoadmap.bond.length?<><Text style={s.roadmapLane}>{t("BOND PATH")}</Text>{progressionRoadmap.bond.map(step=><View key={step.id} style={s.roadmapRow}><Text style={[s.roadmapMark,step.status==='complete'?s.roadmapDone:step.status==='ready'?s.roadmapReady:step.status==='current'?s.roadmapCurrent:s.roadmapFuture]}>{step.status==='complete' ? '✓' : step.status==='ready' ? '!' : '○'}</Text><View style={s.flex}><Text style={s.name}>{companionContent(language,step.label)}</Text><Text style={s.body}>{companionContent(language,step.detail)}</Text><Text style={s.roadmapReward}>{companionContent(language,step.reward)}</Text></View><Text style={[s.roadmapState,step.status==='complete'?s.roadmapDone:step.status==='ready'?s.roadmapReady:step.status==='current'?s.roadmapCurrent:s.roadmapFuture]}>{label(step.status).toLocaleUpperCase(language)}</Text></View>)}</>:null}</View>:null;
  const trialTarget=COMPANION_WEEKLY_CHALLENGES.find(challenge=>challenge.id===trialSuggestion.targetChallenge?.id);
  const selectedTargetMet=trialTeamValid&&!!trialTarget&&validateCompanionTrialTeam({companionIds:safeTeam,owned:view.owned,restrictions:trialTarget.restrictions}).ok;
  const confirmTrialTeam=async()=>{if(lock.current||!trialTeamValid||run)return;lock.current=true;setBusy(true);setMessage('');setMessageError(false);try{await onCommand({type:'companion_trial_formation',args:{ids:safeTeam}});setTrialSheet(null);}catch(error){setMessageError(true);setMessage(gameErrorText(language,error,'Unable to complete action.'));}finally{lock.current=false;setBusy(false);}};
  const trialPreviewTeam=run?.teamCompanionIds??safeTeam,trialPreviewFloor=run?.currentFloor??view.trial.projection.checkpointFloor;
  const trialHazard=companionTrialMonthlyHazard(view.trial.progress.season.seasonKey);
  const trialStageSuggestion=useMemo(()=>recommendedCompanionTrialStageTeam(state,trialPreviewFloor,now),[state,trialPreviewFloor,now]);
  const trialMatchup=companionTrialStageTeamMatchup(trialPreviewFloor,trialPreviewTeam.flatMap(id=>{
    const entry=roster.find(row=>row.id===id);
    return entry?[companionAffinity(entry)]:[];
  }));
  const latestTrialBattle=state.account.companionLastBattle;
  const previousBattleTimestamp=useRef(latestTrialBattle?.atMs);
  useEffect(()=>{
   const next=latestTrialBattle?.atMs;
   if(next===undefined||next===previousBattleTimestamp.current)return;
   previousBattleTimestamp.current=next;
   if(section==='Trials'&&latestTrialBattle?.playback&&latestTrialBattle.title.startsWith('Trial Floor '))setTrialSheet('battle');
  },[latestTrialBattle?.atMs,section,latestTrialBattle?.playback,latestTrialBattle?.title]);
  const assistPct=Math.round(contribution.contributionPct*1000)/10;
  const sanctuary=state.account.companionSanctuary;
  const trainingLevel=Math.max(0,Math.min(3,sanctuary?.trainingGroundLevel??0)),essenceLevel=Math.max(0,Math.min(3,sanctuary?.essenceBasinLevel??0));
  const trainingBuilt=trainingLevel>0,essenceBuilt=essenceLevel>0;
  const trainingXpPerDay=COMPANION_SANCTUARY_TRAINING_XP_PER_DAY[trainingLevel],weeklyEssence=COMPANION_SANCTUARY_WEEKLY_ESSENCE[essenceLevel];
  const trainingLast=sanctuary?.lastTrainingClaimAtMs,essenceLast=sanctuary?.lastEssenceClaimAtMs;
  const trainingDue=trainingBuilt&&(trainingLast===undefined||now-trainingLast>=86400000);
  const essenceDue=essenceBuilt&&(essenceLast===undefined||now-essenceLast>=604800000);
  const claimWait=(last:number|undefined,period:number)=>{
   if(last===undefined)return t('Start timer to begin earning');
   const minutes=Math.ceil(Math.max(0,period-(now-last))/60000);
   return minutes<=0?t('Ready to claim'):timeUnits(language,minutes>=60?Math.floor(minutes/60)+'h '+(minutes%60)+'m':minutes+'m');
  };
  const trialBossCard=(floor:number)=>{const bossFloor=Math.min(COMPANION_TRIAL_FLOOR_COUNT,Math.ceil(Math.max(1,floor)/COMPANION_TRIAL_BOSS_INTERVAL)*COMPANION_TRIAL_BOSS_INTERVAL),preview=companionTrialBossPreview(bossFloor);if(!preview)return null;return <View style={s.group}><Text style={s.name}>{t("Checkpoint boss · Floor {value0} · {value1}", {value0: bossFloor, value1: contentText(language,preview.name)})}</Text>{preview.abilities.map((ability,index)=>{const details=[...ability.effects.map(effect=>companionContent(language,effect)),ability.condition?companionContent(language,ability.condition):undefined,ability.interruptible?t("{seconds}s interruptible cast",{seconds:(ability.castTimeMs/1000).toFixed(1)}):undefined].filter(Boolean).join(' · ');return <Text key={ability.name+index} style={s.body}>• {companionTrialAbilityName(language,ability.name)}: {details}</Text>})}{preview.phases.map((phase,index)=><Text key={phase.name+index} style={s.body}>{t("↳ {value0} at {value1}% HP: {value2}", {value0: companionTrialAbilityName(language,phase.name), value1: Math.round(phase.hpPct*100), value2: phase.effects.map(effect=>companionContent(language,effect)).join(' · ')})}</Text>)}</View>};
  // Presentation only; retain the existing team rules and canonical power calculation.
  const teamSelector=trialSheet==='team'&&!run?(()=>{
   const rows=ownedIds.flatMap(id=>{
    const def=roster.find(c=>c.id===id);if(!def||!companionServerDefinition(id))return [];
    const status=companionAvailability(state,id),selected=safeTeam.includes(id),available=(status.status==='available'||status.status==='equipped')&&idle(id),affinity=companionAffinity(def);
    const fit=COMPANION_TRIALS_2_UI_ENABLED&&(affinity===trialMatchup.matchup.attackAffinity||affinity===trialMatchup.matchup.guardAffinity);
    const power=individualCompanionPower(view.owned[id]);
    const replacement=safeTeam.find(other=>roster.find(row=>row.id===other)?.role===def.role);
    const delta=power-(replacement&&companionServerDefinition(replacement)?individualCompanionPower(view.owned[replacement]):0);
    return [{id,def,status,selected,available,affinity,fit,power,delta}];
   });
   const filtered=rows.filter(row=>trialRoleFilter==='all'||row.def.role===trialRoleFilter).sort((a,b)=>Number(b.selected)-Number(a.selected)||Number(b.available)-Number(a.available)||(trialSort==='level'?view.owned[b.id].level-view.owned[a.id].level:trialSort==='rarity'?['standard','rare','elite','prestige'].indexOf(b.def.rarity)-['standard','rare','elite','prestige'].indexOf(a.def.rarity):trialSort==='affinity'?Number(b.fit)-Number(a.fit):0)||b.power-a.power||a.id.localeCompare(b.id));
   return <View style={s.pickerGroup}>
    <View accessibilityRole="tablist" style={s.pickerFilters}>{(['all',...trialRoles] as const).map(role=><Pressable key={role} accessibilityRole="tab" accessibilityState={{selected:trialRoleFilter===role}} onPress={()=>setTrialRoleFilter(role)} style={[s.pickerFilter,trialRoleFilter===role&&s.selected]}><Text style={[s.pickerFilterText,trialRoleFilter===role&&{color:C.accent}]}>{role==='all'?t('All'):roleGlyph[role]+' '+label(role)}</Text></Pressable>)}</View>
    <View style={s.pickerFilters}>{(['power','level','rarity','affinity'] as const).map(sort=><Pressable key={sort} accessibilityRole="button" accessibilityState={{selected:trialSort===sort}} onPress={()=>setTrialSort(sort)} style={[s.pickerFilter,trialSort===sort&&s.selected]}><Text style={[s.pickerFilterText,trialSort===sort&&{color:C.accent}]}>{sort==='level'?t('Lv. {value0}',{value0:''}).trim():t(({power:'Power',rarity:'Rarity',affinity:'Affinity'} as const)[sort])}</Text></Pressable>)}</View>
    {filtered.map(({id,def,status,selected,available,affinity,fit,power,delta})=>{
     const disabled=busy||(!available&&!selected);
     const meta=roleGlyph[def.role]+' '+label(def.role)+' · '+COMPANION_AFFINITIES[affinity].glyph+' '+companionContent(language,COMPANION_AFFINITIES[affinity].label)+' · '+t('Lv. {value0}',{value0:view.owned[id].level});
     return <Pressable key={id} accessibilityRole="checkbox" accessibilityLabel={contentText(language,def.name)+' · '+meta+' · '+t('Power')+' '+amount(power)+(!available?' · '+companionContent(language,status.label):'')} accessibilityState={{checked:selected,disabled}} disabled={disabled} onLongPress={()=>setInspectTrialCompanion(current=>current===id?null:id)} onPress={()=>setTeam(current=>{const valid=current.filter(x=>!!view.owned[x]);return valid.includes(id)?valid.filter(x=>x!==id):[...valid.filter(x=>roster.find(row=>row.id===x)?.role!==def.role),id].slice(-3);})} style={({pressed})=>[s.pickerRow,selected&&s.pickerSelected,!available&&!selected&&s.pickerUnavailable,pressed&&s.pressed]}>
      <CompanionPickerPortrait id={id} rarity={def.rarity}/>
      <View style={s.flex}><Text style={s.name}>{contentText(language,def.name)}</Text><Text style={s.pickerMeta}>{meta}</Text>{inspectTrialCompanion===id?<Text style={s.pickerMeta}>{companionCombatAbilityName(language,def.id,def.activeAbility.name)} · {t('Bond {level}+',{level:view.owned[id].bondLevel}).replace(/\+$/,'')}</Text>:null}{fit?<Text style={s.pickerFit}>✦ {companionContent(language,'Stage affinity')}</Text>:null}{!available||status.status==='equipped'?<Text style={[s.pickerMeta,!available&&s.materialMissing]}>{companionContent(language,status.label)}</Text>:null}</View>
      <View style={s.pickerPower}><Text style={s.name}>{amount(power)}</Text>{!selected&&available?<Text style={[s.pickerMeta,delta>=0?s.materialReady:s.materialMissing]}>{delta>=0?'+':''}{amount(delta)}</Text>:null}<Text style={[s.pickerMark,selected&&s.materialReady]}>{selected?'✓':'+'}</Text></View>
     </Pressable>;
    })}
    {!rows.length?<Text style={s.body}>{t("Unlock companions through the Collection requirements.")}</Text>:!filtered.length?<Text style={s.body}>{t("Unlock or free an available {value0} companion to form Tank · Damage · Support.",{value0:label(trialRoleFilter)})}</Text>:null}
   </View>;
  })():null;
  const affordability=(cost:{gold:number;companionEssence:number;bondstones?:number;materialId?:string;materialQuantity?:number}|undefined)=>!!cost&&e.gold>=cost.gold&&e.companionEssence>=cost.companionEssence&&e.bondstones>=(cost.bondstones??0)&&(!cost.materialId||(e.materials[cost.materialId]??0)>=(cost.materialQuantity??0));
 const costText=(cost:{gold:number;companionEssence:number;bondstones?:number;materialId?:string;materialQuantity?:number})=>t('{gold} Gold · {essence} Essence{extra}',{gold:amount(cost.gold),essence:amount(cost.companionEssence),extra:(cost.bondstones?t(' · {count} Bondstones',{count:cost.bondstones}):'')+(cost.materialId?' · '+cost.materialQuantity+' '+companionMaterialName(cost.materialId):'')});
  const housingView=model?<>{progress&&selectedHousing?<View style={[s.housingDetail,{borderColor:selectedHousing.borderColor,backgroundColor:selectedHousing.surface}]}><View style={s.flex}><Text style={[s.housingTitle,{color:selectedHousing.borderColor}]}>{companionContent(language,selectedHousing.label)}</Text><Text style={s.body}>{t('Training XP +{value0}% · Stats +{value1}% · Essence cost -{value2}%',{value0:companionHousingBonuses(selectedHousingTier).trainingXpPct,value1:companionHousingBonuses(selectedHousingTier).statPct,value2:companionHousingBonuses(selectedHousingTier).essenceDiscountPct})}</Text></View><Text style={[s.housingTier,{color:selectedHousing.borderColor}]}>{companionContent(language,selectedHousing.accent)}</Text></View>:null}{progress&&housingUpgrade?.cost&&nextHousing?<View style={s.housingUpgrade}><Text style={s.name}>{t('Next: {value0}',{value0:companionContent(language,nextHousing.label)})}</Text><Text style={s.body}>{t('Training XP +{value0}% · Stats +{value1}% · Essence cost -{value2}%',{value0:companionHousingBonuses(selectedHousingTier+1).trainingXpPct,value1:companionHousingBonuses(selectedHousingTier+1).statPct,value2:companionHousingBonuses(selectedHousingTier+1).essenceDiscountPct})}</Text><Text style={s.body}>{t("{value0} Gold", {value0: housingUpgrade.cost.gold.toLocaleString(language)})}</Text>{housingUpgrade.materials.map(item=>{const source=companionHousingMaterialSource(item.itemId);return <View key={item.itemId} style={s.housingMaterialRow}><Text style={[s.body,item.owned>=item.quantity?s.materialReady:s.materialMissing]}>{item.owned>=item.quantity ? '✓ ' : '○ '}{named(item.itemId)} · {item.owned}/{item.quantity}</Text>{item.owned<item.quantity&&source&&source.kind!=='info'?<Pressable accessibilityRole="button" onPress={()=>openMaterialSource(source)} style={s.sourceButton}><Text style={s.sourceButtonText}>{t("GO →")}</Text></Pressable>:null}</View>})}<GameButton title={housingUpgrade.ready ? t("Upgrade Quarters") : t("Materials Required")} disabled={busy||!housingUpgrade.ready} onPress={()=>act('companion_housing_upgrade',{id:model.def.id})}/></View>:progress?<Text style={s.masterHousing}>{t("Maximum Housing quality reached.")}</Text>:null}</>:null;
  const {cards:challengeCards,claimableCount}=challengeBoard([...(COMPANION_TRIALS_2_UI_ENABLED?season.specialChallenges:[]).map(id=>{const c=COMPANION_WEEKLY_CHALLENGES.find(c=>c.id===id)!;const claimed=!!view.trial.progress.season.monthlyChallengeClaims?.includes(id),completed=!!view.trial.progress.season.monthlyChallengeCompletion[id],highest=view.trial.projection.currentSeasonHighestFloor;return {id:"monthly:"+id,claimed,ready:!claimed&&completed,node:<View key={id} style={s.choice}><Text style={s.name}>{t("Monthly challenge: {value0}", {value0: companionContent(language,c.name)})}</Text><Text style={s.body}>{companionContent(language,c.description)}</Text>{!claimed&&!completed?<Text style={[s.body,{color:C.warning}]}>{highest>=c.minimumFloor?t("Floor reached, but this month's required team conditions have not been recorded."):t("Clear Floor {floor}+ this month with the required team to unlock this reward.",{floor:c.minimumFloor})}</Text>:null}<Text style={s.body}>{t("{value0} Gold · {value1} Essence · {value2} Bondstones", {value0: c.rewards.gold, value1: c.rewards.companionEssence, value2: c.rewards.bondstones})}</Text>{btn(claimed ? t("Claimed") : completed?t("Claim monthly reward"):t("In progress"),'companion_monthly',{id},claimed||!completed)}</View>}}),...view.weekly.definitions.map(d=>{const claimed=view.proving.state.claimedIds.includes(d.id),completed=view.proving.state.completedIds.includes(d.id),earned=Math.max(0,view.proving.state.progress[d.id]??0),remaining=Math.max(0,d.targetCount-earned);return {id:"weekly:"+d.id,claimed,ready:!claimed&&completed,node:<View key={d.id} style={s.choice}><Text style={s.rotationKicker}>{t("Weekly Proving Grounds")}</Text><Text style={s.name}>{companionContent(language,d.name)}</Text><Text style={s.body}>{companionContent(language,d.description)} · {earned}/{d.targetCount}</Text>{!claimed&&!completed?<Text style={[s.body,{color:C.warning}]}>{remaining>0?t("{remaining} more progress needed for this weekly reward.",{remaining}):t("Progress target reached; waiting for verified challenge completion.")}</Text>:null}<Text style={s.body}>{t("{value0} Gold · {value1} Essence · {value2} Bondstones",{value0:d.rewards.gold,value1:d.rewards.companionEssence,value2:d.rewards.bondstones})}</Text>{btn(claimed ? t("Claimed") : completed?t("Claim reward"):t("In progress"),'companion_weekly',{id:d.id},!completed||claimed)}</View>};}),...(COMPANION_TRIALS_2_UI_ENABLED?COMPANION_SPECIAL_CHALLENGES:[]).filter(c=>!!roster.find(d=>d.id===c.rewardCompanionId)).map(c=>{
        const valid=validateSpecialCompanionChallenge({challengeId:c.id,facts:specialFacts,teamIds:safeTeam,owned:view.owned,busyCompanionIds:new Set(ownedIds.filter(id=>!idle(id)))});
        const progress=c.requirements.map(r=>companionUnlockRequirementProgress(r,specialFacts));
        const completed=!!state.account.companionSpecialClears?.includes(c.id),done=progress.filter(p=>p.complete).length;
        return {id:"special:"+c.id,claimed:completed,ready:false,node:<View key={c.id} style={s.choice}><Text style={s.rotationKicker}>{t("Special challenges")}</Text><Text style={s.name}>{contentText(language,c.name)}</Text><Text style={s.body}>{t("Reward: {value0} · Recommended Power {value1} · {value2}/{value3} requirements complete", {value0: named(c.rewardCompanionId), value1: amount(c.recommendedTeamPower), value2: done, value3: progress.length})}</Text>{c.teamRestrictions?.length?<Text style={s.affinityRule}>{t("TEAM RULE · {value0}", {value0: c.teamRestrictions.map(affinityRuleLabel).join(' · ')})}</Text>:null}{c.requirements.map((r,i)=><Text key={i} style={s.body}>{progress[i].complete ? '✓' : '○'}{companionContent(language,r.description)}· {progress[i].current}/{progress[i].total}</Text>)}{btn(completed ? t("Completed") : t("Challenge"),'companion_special',{id:c.id,ids:safeTeam},!valid.ok||completed)}</View>};
      })]);

  // Weekly Proving Grounds remains available independently of retired Companion Trials.
  const challengeLayer=<>
    {!COMPANION_TRIALS_2_UI_ENABLED&&<GameModalSurface visible={trialSheet==='challenges'} onClose={()=>{if(!busy)setTrialSheet(null)}} dismissOnBackdrop={!busy} reduceMotion={state.settings.reduceMotion} surfaceStyle={{maxHeight:windowHeight*.9}}>
      <GameModalHeader domain="companions" title={t('Weekly Proving Grounds')} onClose={()=>{if(!busy)setTrialSheet(null)}} closeDisabled={busy}/>
      <ScrollView showsVerticalScrollIndicator={false} contentContainerStyle={{padding:12,gap:8}} showsHorizontalScrollIndicator={false}>
       {message?<Text accessibilityLiveRegion="polite" style={s.body}>{messageError?message:companionMessage(language,message)}</Text>:null}
       {challengeCards.filter(card=>card.id.startsWith('weekly:')).map(card=><View key={card.id} style={{gap:6}}>{card.node}</View>)}
      </ScrollView>
    </GameModalSurface>}
  </>;
  if(challengesOnly)return challengeLayer;
  return <View style={s.root}>
   <GameModalSurface visible={claimReceipt!==null} onClose={()=>setClaimReceipt(null)} reduceMotion={state.settings.reduceMotion} surfaceStyle={{maxHeight:windowHeight*.85}}>
    <GameModalHeader domain="companions" title={t(claimReceipt?.kind==='companion_training'?'Daily Training':'Weekly Essence')} onClose={()=>setClaimReceipt(null)}/>
    {claimReceipt?<ScrollView contentContainerStyle={{paddingBottom:16,gap:12}} showsVerticalScrollIndicator={false} showsHorizontalScrollIndicator={false}>
      <View style={[s.receiptBanner,{borderColor:claimReceipt.status==='timer_started'?C.info:C.good,backgroundColor:claimReceipt.status==='timer_started'?C.infoSurface:C.goodSurface}]}><UiIcon name={claimReceipt.kind==='companion_training'?'training':'sanctuary'} size={32}/><View style={s.flex}><Text style={[s.name,{color:claimReceipt.status==='timer_started'?C.info:C.good}]}>{claimReceipt.status==='timer_started'?t('Reward timer started'):t('Rewards collected')}</Text>{claimReceipt.status!=='timer_started'?<Text style={s.body}>{t('Confirmed rewards')}</Text>:null}</View></View>
      {claimReceipt.status==='timer_started'?<Text style={s.body}>{t('Your reward timer is running. Return when it is ready to collect the rewards.')}</Text>:<>
        {claimReceipt.kind==='companion_training'?<>
          <View style={s.receiptRow}><UiIcon name="training" size={24}/><Text style={[s.name,s.flex]}>{t('Companion XP')}</Text><Text style={[s.name,{color:C.good}]}>+{amount(claimReceipt.companionXp)}</Text></View>
          {claimReceipt.companions.map(row=><View key={row.id} style={s.receiptRow}><CompanionPickerPortrait id={row.id} rarity={combatCompanionDef(row.id)?.rarity??'standard'} size={36}/><Text style={[s.body,s.flex]}>{contentText(language,row.name)}</Text><Text style={[s.name,{color:C.good}]}>{t('+{value0} XP',{value0:amount(row.xp)})}</Text></View>)}
          {!claimReceipt.companionCount?<Text style={s.body}>{t('No eligible companion received XP this claim.')}</Text>:null}
        </>:null}
        {claimReceipt.essence>0||claimReceipt.kind==='companion_essence'?<View style={s.receiptRow}><ResourceIcon resourceId="essence" size={28}/><Text style={[s.body,s.flex]}>{t('Companion Essence')}</Text><Text style={[s.name,{color:C.special}]}>+{amount(claimReceipt.essence)}</Text></View>:null}
      </>}
      <GameButton title={t('Continue')} onPress={()=>setClaimReceipt(null)}/>
    </ScrollView>:null}
   </GameModalSurface>
   <SectionGuide scope={guideScope} area="companions" section={section} guide={{title:sectionGuide.title,body:sectionGuide.body,detail:sectionGuide.hint}} context={companionTutorialText(language,guideContext.text).replace('{name}',()=>guideContext.name??'')} translate={text=>companionTutorialText(language,text)} header={<View style={s.companionHeader}><Text accessibilityRole="header" style={s.heading}>{t("Companions")}</Text><View style={s.resourceBar}>{[{id:'essence',label:t('Essence'),value:e.companionEssence,tone:C.special},{id:'bondstones',label:t('Bondstones'),value:e.bondstones,tone:C.info},{id:'gold',label:t('Gold'),value:e.gold,tone:C.warning}].map(item=><View key={item.id} style={s.walletTile}><ResourceIcon resourceId={item.id} size={22}/><View style={s.flex}><Text style={s.walletLabel} numberOfLines={1}>{item.label}</Text><Text style={[s.walletValue,{color:item.tone}]} numberOfLines={1} adjustsFontSizeToFit minimumFontScale={.65}>{amount(item.value)}</Text></View></View>)}</View>{attentionLabels.length>0?<Pressable accessibilityRole="button" accessibilityLabel={attentionLabels.join(' · ')} accessibilityState={{expanded:attentionOpen}} onPress={()=>setAttentionOpen(value=>!value)} style={s.attentionToggle}><Text style={[s.body,s.flex,{color:C.good}]}>{attentionOpen?attentionLabels.join(' · '):attentionLabels[0]+(attentionLabels.length>1?t(" · +{value0} more",{value0:attentionLabels.length-1}):'')}</Text><Text style={s.body}>{attentionOpen?'⌃':'⌄'}</Text></Pressable>:null}</View>}/>
    <View accessibilityRole="tablist" style={s.navigation}>{sections.map(tab=>(!COMPANION_TRIALS_2_UI_ENABLED&&tab==='Trials')||(companionOnlyScouting&&tab==='Expeditions')?null:<Pressable key={tab} accessibilityRole="tab" accessibilityLabel={tab==='Collection'?t("Roster"):label(tab)} accessibilityState={{selected:section===tab||(section==='Codex'&&tab==='Collection')}} onPress={()=>{if(tab==='Sanctuary'&&!model?.owned&&ownedIds[0])setSelection(ownedIds[0]);if(tab==='Training')setOpenBondOnEntry(false);setSection(tab);}} style={({pressed})=>[s.navigationTab,(section===tab||section==='Codex'&&tab==='Collection')&&s.navigationSelected,pressed&&s.pressed]}><UiIcon name={sectionIcons[tab]} size={20} muted={section!==tab&&!(section==='Codex'&&tab==='Collection')}/><Text style={[s.navigationText,{color:companionFeatureTone(tab,C)},(section===tab||section==='Codex'&&tab==='Collection')&&s.navigationTextSelected]}>{tab==='Collection'?t("Roster"):label(tab)}</Text></Pressable>)}</View>

    {message?(isCompanionProgressMoment(message)?<CompanionProgressMoment message={message} reduceMotion={state.settings.reduceMotion}/>:<View accessibilityLiveRegion={messageError?'assertive':'polite'} style={[s.messageCard,messageError&&{borderColor:C.bad,backgroundColor:C.badSurface}]}><Text style={[s.messageLabel,messageError&&{color:C.bad}]}>{messageError?t('Action failed'):t("COMPANION UPDATE")}</Text><Text style={s.message}>{messageError?message:companionMessage(language,message)}</Text></View>):null}
    {section==='Training'&&<CompanionTrainingV50Panel key={selection+':'+(openBondOnEntry?'bond':'training')} initialTab={openBondOnEntry?'Bond':null} initialSelection={selection} onSelectionChange={id=>{setSelection(id);setOpenBondOnEntry(false)}} state={state} now={now} onCommand={onCommand} onNavigateSource={source=>source.kind==='companion'?setSection(source.section):onNavigateSource?.(source)}/>}
    {section==='Sanctuary'?<View style={s.group}>
     <View style={s.sanctuaryIntro}>
      <Text style={s.heading}>{t('Sanctuary')}</Text>
     </View>
     <View style={s.claimGrid}>
      <View style={s.claimCard}>
       <UiIcon name="training" size={26}/>
       <View style={s.claimDetails}>
        <Text style={s.name}>{t('Daily Companion XP')}</Text>
        <Text style={s.body}>{trainingBuilt?t('+{value0} XP / eligible companion / day',{value0:amount(trainingXpPerDay)}):t('Build Training Grounds first')}</Text>
       </View>
       <View style={s.claimMeta}>
        {!trainingBuilt?<Text style={s.claimCountdown}>{t('Not built')}</Text>:trainingDue
         ?<GameButton compact title={trainingLast===undefined?t('Start timer'):t('Claim XP')} disabled={busy} onPress={()=>act('companion_training')}/>
         :<><Text style={s.claimCountdown}>{claimWait(trainingLast,86400000)}</Text><Text style={s.claimHint}>{t('Until claim')}</Text></>}
       </View>
      </View>
      <View style={s.claimCard}>
       <UiIcon name="sanctuary" size={26}/>
       <View style={s.claimDetails}>
        <Text style={s.name}>{t('Weekly Companion Essence')}</Text>
        <Text style={s.body}>{essenceBuilt?t('+{value0} Essence / week',{value0:amount(weeklyEssence)}):t('Build Essence Basin first')}</Text>
       </View>
       <View style={s.claimMeta}>
        {!essenceBuilt?<Text style={s.claimCountdown}>{t('Not built')}</Text>:essenceDue
         ?<GameButton compact title={essenceLast===undefined?t('Start timer'):t('Claim Essence')} disabled={busy} onPress={()=>act('companion_essence')}/>
         :<><Text style={s.claimCountdown}>{claimWait(essenceLast,604800000)}</Text><Text style={s.claimHint}>{t('Until claim')}</Text></>}
       </View>
      </View>
     </View>
    </View>:null}

    {section==='Collection'&&<>
    <GameModalSurface visible={detailOpen} onClose={()=>setDetailOpen(false)} reduceMotion={state.settings.reduceMotion}><GameModalHeader domain="companions" title={selectedCodexEntry?.state==='unknown'?t('Unknown Prestige Companion'):contentText(language,model?.def.name)||t('Companions')} onClose={()=>setDetailOpen(false)}/>
    {model?(()=>{
     /** 2.0.6 Codex sheet: one identity header, then Overview / Skills / Unlock.
      * Every cost and requirement carries its own icon so the sheet reads at a glance. */
     const unknown=selectedCodexEntry?.state==='unknown';
     const bond=progress?companionBondProgress(progress.bondLevel,progress.bondXp):undefined;
     const xpNeeded=progress?companionXpToNextLevel(model.def.rarity,progress.level):0;
     const xpPct=progress&&xpNeeded>0?Math.max(0,Math.min(100,Math.round((progress.xp/xpNeeded)*100))):0;
     const detailArt=unknown?undefined:companionArtSource(model.def.id);
     const rarityTone=companionRarityBorder(model.def.rarity,C.dark),roleTone=companionRoleTone(model.def.role,C);
     const technique=unknown?undefined:companionSignatureTechnique(model.def.id);
     const techniqueActive=!!progress&&!!activeCompanionTechnique({...progress,companionId:model.def.id});
     const detailTabs=[{id:'overview' as const,label:t('Overview')},{id:'skills' as const,label:t('Skills')},{id:'unlock' as const,label:model.owned?t('Progression')+'':t('Unlock')}];
     const costRows=(cost:{gold:number;companionEssence:number;bondstones?:number;materialId?:string;materialQuantity?:number})=>[
      {resourceId:'gold',label:t('Gold'),owned:e.gold,required:cost.gold},
      {resourceId:'essence',label:t('Essence'),owned:e.companionEssence,required:cost.companionEssence},
      {resourceId:'bondstones',label:t('Bondstones'),owned:e.bondstones,required:cost.bondstones??0},
      ...(cost.materialId?[{resourceId:cost.materialId,label:named(cost.materialId),owned:e.materials[cost.materialId]??0,required:cost.materialQuantity??0}]:[]),
     ];
     return <>
      <View style={s.sheetHero}>
       <View style={[s.sheetPortrait,{borderColor:unknown?C.line:(selectedHousing?.borderColor??rarityTone),borderWidth:selectedHousing?.borderWidth??2,backgroundColor:selectedHousing?.surface??C.panel}]}>
        {detailArt?<Image source={detailArt} accessible={false} resizeMode="contain" style={s.sheetArt}/>:<Text style={s.glyph}>?</Text>}
       </View>
       <View style={s.flex}>
        <Text accessibilityRole="header" numberOfLines={2} style={s.heading}>{unknown?t('Unknown Prestige Companion'):contentText(language,model.def.name)}</Text>
        {unknown?<Text style={s.detailMeta}>{t('Identity undiscovered')}</Text>:<View style={s.chipRow}>
         <View style={[s.chip,{borderColor:rarityTone}]}><View style={[s.chipDot,{backgroundColor:rarityTone}]}/><Text style={[s.chipText,{color:rarityTone}]}>{companionContent(language,COMPANION_RARITY_CONFIG[model.def.rarity].label)}</Text></View>
         <View style={[s.chip,{borderColor:roleTone}]}><Text style={[s.chipText,{color:roleTone}]}>{label(model.def.role)}</Text></View>
         {model.equipped?<View style={[s.chip,{borderColor:C.accent}]}><Text style={[s.chipText,{color:C.accent}]}>{t('EQUIPPED')}</Text></View>:model.owned?null:<View style={[s.chip,{borderColor:C.line}]}><Text style={[s.chipText,{color:C.muted}]}>{t('Locked')}</Text></View>}
        </View>}
        {progress?<>
         <View style={s.meterRow}>
          <View style={s.meter}><Text style={s.meterLabel}>{t('Lv. {value0}',{value0:progress.level})} / {model.levelCap}</Text><View accessibilityRole="progressbar" accessibilityValue={{min:0,max:100,now:xpPct}} style={s.meterTrack}><View style={[s.meterFill,{width:(xpPct+'%') as any}]}/></View></View>
          <View style={s.meter}><Text style={s.meterLabel}>{bond?.maxed?t('Bond MAX'):t('Bond {value0}/10',{value0:progress.bondLevel})}</Text><View accessibilityRole="progressbar" accessibilityValue={{min:0,max:100,now:bond?.percent??0}} style={s.meterTrack}><View style={[s.meterFill,s.meterBond,{width:((bond?.percent??0)+'%') as any}]}/></View></View>
         </View>
         <View style={s.pipRow}>
          <Text style={s.meterLabel}>{t('Ascension')}</Text>
          {[1,2,3].map(tier=><View key={tier} style={[s.pip,progress.ascensionTier>=tier&&{backgroundColor:C.accent,borderColor:C.accent}]}/>)}
          <UiIcon name="sanctuary" size={14}/><Text style={s.meterLabel}>{t('Tier {value0}/3',{value0:selectedHousingTier})}</Text>
         </View>
        </>:null}
       </View>
      </View>
      <View accessibilityRole="tablist" style={s.sheetTabs}>{detailTabs.map(entry=><Pressable key={entry.id} accessibilityRole="tab" accessibilityState={{selected:detailTab===entry.id}} onPress={()=>setDetailTab(entry.id)} style={({pressed})=>[s.sheetTab,detailTab===entry.id&&s.sheetTabActive,pressed&&s.pressed]}>
       <Text numberOfLines={1} style={[s.sheetTabText,detailTab===entry.id&&s.sheetTabTextActive]}>{entry.label}</Text>
      </Pressable>)}</View>
      <ScrollView contentContainerStyle={{gap:12,paddingBottom:20}} showsVerticalScrollIndicator={false} showsHorizontalScrollIndicator={false}>
      {detailTab==='overview'?<>
       {unknown?<Text style={s.body}>{t("Advance regional companion progression and meet the requirements of a Special Companion Challenge to reveal this Codex entry.")}</Text>:<>
        <Text style={s.body}>{companionContent(language,model.def.description)}</Text>
        {recentUnlock?<View style={s.momentCard}><Text style={s.momentLabel}>{t("✦ NEW COMPANION")}</Text><Text style={s.name}>{t("{value0} joined your permanent roster.",{value0:contentText(language,model.def.name)})}</Text><Text style={s.body}>{t("Start with the roadmap below: train, Ascend and build Bond to unlock its full kit.")}</Text></View>:null}
        {model.equipped?<View style={s.heroAssist}><Text style={s.body}>{t("ASSIST")}</Text><Text style={s.name}>{companionCanBeEquipped(state,selection)?t("+{value0}%",{value0:assistPct}):companionContent(language,companionAvailability(state,selection).label)}</Text></View>:null}
        {model.owned?<View style={s.sheetActions}>
         <GameButton title={t("Open Training & Bond")} onPress={()=>{setDetailOpen(false);setOpenBondOnEntry(false);setSection('Training')}}/>
         {model.equipped?<GameButton compact tone="secondary" title={t("Unequip")} disabled={busy} onPress={()=>act('companion_unequip')}/>:btn(t("Equip companion"),'companion_equip',{id:selection},!companionCanBeEquipped(state,selection))}
         <GameButton compact tone="secondary" title={t('Open Sanctuary')} onPress={()=>{setDetailOpen(false);setSection('Sanctuary')}}/>
        </View>:<Text style={s.body}>{companionContent(language,companionUnlockGuidance(state,model.def).label)}</Text>}
        {model.def.origin.type==='event'?<View style={s.eventNotice}><Text style={s.eventNoticeLabel}>{t("ANNUAL EVENT COMPANION")}</Text><Text style={s.body}>{contentText(language,model.def.availability?.eventSource??model.def.origin.name)}{model.def.availability?.originalReleaseYear ? t(" · First released {value0}", {value0: model.def.availability.originalReleaseYear}) : ''}</Text><Text style={s.body}>{t("Once earned, ownership and progression remain permanent when the event ends.")}</Text></View>:null}
        {housingView}
       </>}
      </>:detailTab==='skills'?<>
       {unknown?<Text style={s.body}>{t('Identity undiscovered')}</Text>:<>
        <View style={s.combatGlyphRow}>{companionAbilityGlyphs(model.def.activeAbility,selectedAbilityCooldown,language).map((entry,index)=><View key={entry.kind+index} style={s.combatGlyphMeta}><CombatGlyph kind={entry.kind} size={17}/><Text style={s.combatGlyphText}>{companionContent(language,entry.label)}</Text></View>)}</View>
        {([
          {slot:'active',title:companionCombatAbilityName(language,model.def.id,model.def.activeAbility.name),body:t("{value0} · {value1}s cooldown",{value0:companionContent(language,model.def.activeAbility.description),value1:selectedAbilityCooldown})},
          {slot:'passive',title:t('Passive ability'),body:companionContent(language,model.def.passiveAbility.description)},
          {slot:'bond',title:t('Bond trait'),body:t("Bond 10: {value0}",{value0:companionContent(language,model.def.bondTrait.description)})},
        ] as const).map(({slot,title,body})=>{const art=frostfallCompanionAbilityArt(model.def.id,slot);return <View key={slot} style={s.skillCard}>
          <View style={s.skillHead}>{art?<Image source={art} accessible={false} resizeMode="contain" style={s.frostfallAbilityIcon}/>:<CombatGlyph kind={slot==='active'?'single_target':slot==='passive'?'duration':'charges'} size={20}/>}<Text style={[s.name,s.flex]}>{title}</Text></View>
          <Text style={s.body}>{body}</Text>
        </View>})}
        {technique?<View style={[s.skillCard,techniqueActive&&s.skillCardActive]}>
         <View style={s.skillHead}><CombatGlyph kind="execute" size={20}/><Text style={[s.name,s.flex]}>{companionTechniqueName(language,technique.id,technique.name)}</Text><Text style={[s.techniqueState,techniqueActive?s.techniqueOn:s.techniqueOff]}>{techniqueActive?t('ACTIVE'):t('LOCKED')}</Text></View>
         <Text style={s.body}>{companionContent(language,technique.description)}</Text>
         <Text style={s.body}>{t('Each companion has one technique. It applies on its own at Ascension II or Bond 7 — there is nothing to choose and nothing to pay.')}</Text>
        </View>:null}
       </>}
      </>:<>
       {unknown?<Text style={s.body}>{t("Advance regional companion progression and meet the requirements of a Special Companion Challenge to reveal this Codex entry.")}</Text>
        :!model.owned?<>
        {(()=>{const guidance=companionUnlockGuidance(state,model.def);return <View style={s.choice}><Text style={s.name}>{guidance.ready ? t("Ready to recruit") : t("Recommended next step")}</Text><Text style={s.body}>{companionContent(language,guidance.label)}</Text><Text style={s.body}>{companionContent(language,guidance.detail)}</Text>{guidance.ready&&companionCanRecruitFromRequirements(model.def)?btn(t('Recruit companion'),'companion_recruit',{id:model.def.id}):null}</View>})()}
        <Text style={s.name}>{t("Unlock requirements")}</Text>
        {model.def.unlockRequirements.map((req,i)=>{const p=companionRequirementProgress(state,req),directSource=model.def.origin.type==='event'||model.def.origin.id==='GUILD_TOKEN_SHOP';return <View key={i} style={s.requirementRow}>
          <View style={[s.requirementIcon,p.complete&&s.requirementIconDone]}>{p.complete?<Text style={s.requirementDone}>✓</Text>:<UiIcon name={requirementIcon[req.type]} size={18}/>}</View>
          <Text style={[s.requirementLabel,p.complete&&s.requirementLabelDone]}>{companionContent(language,req.description)}</Text>
          {directSource?null:<Text style={[s.requirementValue,p.complete&&s.requirementLabelDone]}>{p.complete?'✓':amount(p.current)+' / '+amount(p.total)}</Text>}
         </View>})}
        <Text style={s.body}>{model.def.origin.type==='event'?t('Event companions are awarded by their event rewards. Once earned, they stay unlocked permanently.'):model.def.origin.id==='GUILD_TOKEN_SHOP'?t('Buy this companion in the Guild Token Shop. Purchases unlock account-wide.'):t("Unlocks when all requirements are met. Requirements tied to unreleased game content remain locked.")}</Text>
       </>:<>
        {roadmapView}
        {model.nextLevelCost?<View style={s.group}><Text style={s.roadmapLane}>{t('NEXT LEVEL')}</Text><CompanionCostBreakdown rows={costRows(model.nextLevelCost)}/></View>:null}
        {model.nextAscensionCost?<View style={s.group}><Text style={s.roadmapLane}>{t('NEXT ASCENSION')}</Text><CompanionCostBreakdown rows={costRows(model.nextAscensionCost)}/></View>:null}
        {model.def.ascensionMaterialId?<View style={s.materialSourceCard}><Text style={s.roadmapLane}>{t("ASCENSION MATERIAL")}</Text><View style={s.materialHead}><ResourceIcon resourceId={model.def.ascensionMaterialId} size={26}/><Text style={[s.materialTitle,s.flex]}>{named(model.def.ascensionMaterialId)}</Text><Text style={s.materialOwned}>{amount(e.materials[model.def.ascensionMaterialId] ?? 0)}</Text></View>{ascensionSources.slice(0,3).map(source=><View key={source.id} style={s.sourceRow}><View style={s.flex}><Text style={s.name}>{companionContent(language,source.label)}</Text><Text style={s.body}>{companionContent(language,source.detail)}</Text></View>{source.kind!=='info'?<Pressable accessibilityRole="button" onPress={()=>openMaterialSource(source)} style={({pressed})=>[s.sourceButton,pressed&&s.pressed]}><Text style={s.sourceButtonText}>{t("GO →")}</Text></Pressable>:null}</View>)}</View>:null}
       </>}
      </>}
    </ScrollView>
     </>;
    })():null}
    </GameModalSurface>

    {COMPANION_TRIALS_2_UI_ENABLED&&(!starterTeam.ready&&starterTeam.next?<View style={s.choice}><Text style={s.name}>{t("First Companion Trial team")}</Text><Text style={s.body}>{starterTeam.roles.map(row=>`${row.owned?'✓':'○'} ${roleGlyph[row.role]} ${label(row.role)}`).join(' · ')}</Text>{starterMilestone.stage!=='complete'?<Text style={s.body}>{companionContent(language,starterMilestone.description)} · {starterMilestone.current}/{starterMilestone.total}{starterMilestone.stage==='second'?' · '+starterMilestone.spotsCurrent+'/'+starterMilestone.spotsTotal+' '+t('Silverbrook fishing spots'):''}</Text>:null}<Text style={s.body}>{t("Recommended next: {value0} · {value1}", {value0: contentText(language,starterTeam.next.def.name), value1: companionContent(language,starterTeam.next.guidance.label)})}</Text><Text style={s.body}>{companionContent(language,starterTeam.next.guidance.detail)}</Text><GameButton title={t("View {value0}", {value0: contentText(language,starterTeam.next.def.name)})} disabled={busy} onPress={()=>{setSelection(starterTeam.next!.def.id);setDetailOpen(true)}}/></View>:starterTeam.ready?<View style={s.choice}><Text style={s.name}>{t("Companion Trial team ready")}</Text><Text style={s.body}>{t("You own at least one Tank, Damage and Support companion.")}</Text></View>:null)}
    {equipped&&view.owned[equipped]?<Pressable accessibilityRole="button" accessibilityLabel={t('Train equipped companion')} onPress={()=>{setSelection(equipped);setSection('Training')}} style={s.activeCompanion}>
      {companionArtSource(equipped)?<Image source={companionArtSource(equipped)} resizeMode="contain" style={s.activeCompanionArt}/>:<UiIcon name="companions" size={42}/>}
      <View style={s.flex}><Text style={s.rotationKicker}>{t('EQUIPPED COMPANION')}</Text><Text style={s.name}>{named(equipped)}</Text><Text style={s.body}>{t('Lv. {value0}',{value0:view.owned[equipped].level})} · {label(roster.find(def=>def.id===equipped)?.role??'damage')}</Text></View>
      <Text style={s.sourceButtonText}>{t('Train')} ›</Text>
     </Pressable>:null}
     <CompanionIndex state={state} now={now} hiddenIds={new Set(codexEntries.filter(entry=>entry.state==='unknown').map(entry=>entry.companionId))} onOpen={id=>{setSelection(id);setDetailOpen(true)}} onTrain={id=>{setSelection(id);setOpenBondOnEntry(false);setSection('Training')}} onBond={id=>{setSelection(id);setOpenBondOnEntry(true);setSection('Training')}} onCodex={()=>setSection('Codex')}/>

    </>}
    {section==='Sanctuary'&&<View style={s.group}>
      {!COMPANION_TRIALS_2_UI_ENABLED&&<Pressable accessibilityRole="button" accessibilityLabel={t('Weekly Proving Grounds')} onPress={()=>setTrialSheet('challenges')} style={({pressed})=>[s.challengeEntry,pressed&&s.pressed]}><UiIcon name="quests" size={27}/><View style={s.flex}><Text style={[s.name,{color:C.special}]}>{t('Weekly Proving Grounds')}</Text></View>{challengeCards.filter(card=>card.id.startsWith('weekly:')&&card.ready&&!card.claimed).length>0?<Text style={[s.name,{color:C.good}]}>{challengeCards.filter(card=>card.id.startsWith('weekly:')&&card.ready&&!card.claimed).length}</Text>:null}<Text style={s.name}>›</Text></Pressable>}
      <View style={s.quartersCard}>
       <View style={s.quartersTitleRow}>
        <View style={s.flex}><Text style={s.name}>{t('Companion Quarters')}</Text><Text style={s.body}>{t('Choose a companion to view its Housing bonuses.')}</Text></View>
        {model?.owned?<Text style={s.quartersTier}>{t('Tier {value0}/3',{value0:selectedHousingTier})}</Text>:null}
       </View>
       {ownedIds.length?<ScrollView horizontal showsVerticalScrollIndicator={false} showsHorizontalScrollIndicator={false} contentContainerStyle={s.quartersChoices}>
        {ownedIds.map(id=>{const def=roster.find(row=>row.id===id),art=companionArtSource(id),tier=companionHousingTier(id,housingState.account.companionHousingTiers);if(!def)return null;return <Pressable key={id} accessibilityRole="button" accessibilityState={{selected:selection===id}} accessibilityLabel={contentText(language,def.name)+' · '+t('Housing Tier {value0}',{value0:tier})} onPress={()=>setSelection(id)} style={({pressed})=>[s.quartersChoice,{borderColor:companionRarityBorder(def.rarity,C.dark)},selection===id&&s.quartersChoiceSelected,pressed&&s.pressed]}>
         {art?<Image source={art} resizeMode="contain" style={s.quartersArt}/>:<UiIcon name="companions" size={30}/>}
         <Text numberOfLines={1} style={s.quartersName}>{contentText(language,def.name)}</Text>
         <Text style={s.quartersLevel}>{t('Tier {value0}',{value0:tier})}</Text>
        </Pressable>})}
       </ScrollView>:<Text style={s.body}>{t('Recruit a companion to unlock Quarters upgrades.')}</Text>}
       {model?.owned?<View style={s.quartersDetails}>{housingView}</View>:null}
      </View>
      <Text style={s.name}>{t('Facilities')}</Text>
      {(Object.entries(COMPANION_SANCTUARY_CONFIG) as [CompanionSanctuaryUpgrade,typeof COMPANION_SANCTUARY_CONFIG[CompanionSanctuaryUpgrade]][]).map(([id,cfg])=>{
       const cost=companionSanctuaryUpgradeCost(state,id),level=state.account.companionSanctuary?.[`${id}Level`]??0;
       const shortMaterial=!!cost?.materialId&&(e.materials[cost.materialId]??0)<(cost.materialQuantity??0);
       return <CompanionFacility key={id} compact title={facilityLabel(id.replace(/([A-Z])/g,' $1'))}
        description={companionContent(language,cfg.description)} level={level} maxLevel={cfg.maxLevel}
        ready={!!cost&&affordability(cost)} icon={id==='trainingGround'?'training':id==='essenceBasin'?'sanctuary':id==='bondHall'?'companions':id==='expeditionPens'?'expedition' as UiIconName:'trials'}>
        {cost?<CompanionCostBreakdown rows={[
         {resourceId:'gold',label:t('Gold'),owned:e.gold,required:cost.gold},
         {resourceId:'essence',label:t('Essence'),owned:e.companionEssence,required:cost.companionEssence},
         ...(cost.materialId?[{resourceId:cost.materialId,label:named(cost.materialId),owned:e.materials[cost.materialId]??0,required:cost.materialQuantity??0}]:[])
        ]}/>:null}
        {shortMaterial&&cost?.materialId?<CompanionDisclosure title={t('Where to get materials')} summary={named(cost.materialId)} icon="search">
         {companionMaterialSourceTargets(cost.materialId).slice(0,3).map(source=><View key={source.id} style={s.supplyLine}>
          <View style={s.flex}><Text style={s.name}>{companionContent(language,source.label)}</Text><Text style={s.body}>{companionContent(language,source.detail)}</Text></View>
          {source.kind!=='info'?<GameButton compact title={t('Go')} tone="secondary" onPress={()=>openMaterialSource(source)}/>:null}
         </View>)}
        </CompanionDisclosure>:null}
        {btn(cost?t('Upgrade facility'):t('Maximum level'),'companion_upgrade',{id},!cost||!affordability(cost))}
       </CompanionFacility>;
      })}
     </View>}
     {COMPANION_TRIALS_2_UI_ENABLED&&section==='Trials'&&<View style={s.group}>
      <View style={s.trialHeader}>
        <View style={s.flex}><Text style={s.heading}>{contentText(language,view.trial.projection.title)}</Text><Text style={s.body} numberOfLines={1}>{contentText(language,season.rotationName)}</Text></View>
        <Pressable accessibilityRole="button" accessibilityLabel={t("Season info")} onPress={()=>setTrialSheet('season')} style={s.trialIconAction}><UiIcon name="calendar" size={20}/></Pressable>
      </View>
      <Pressable accessibilityRole="button" accessibilityLabel={t("Choose Team")} onPress={()=>setTrialSheet('team')} style={[s.trialTeam,trialTeamValid&&s.trialTeamReady]}>
        <View style={s.trialMiniTeam}>{trialPreviewTeam.map(id=>{const def=roster.find(row=>row.id===id),art=companionArtSource(id);return <View key={id} style={s.trialMiniSlot}>{art?<Image source={art} resizeMode="contain" style={s.trialMiniArt}/>:<UiIcon name="companions" size={24}/>}<Text style={s.trialMiniRole}>{def?roleGlyph[def.role]:'?'}</Text></View>})}{Array.from({length:Math.max(0,3-trialPreviewTeam.length)},(_,index)=><View key={'empty:'+index} style={s.trialMiniSlot}><UiIcon name="companions" size={22}/></View>)}</View>
        <View style={s.flex}><Text style={s.name} numberOfLines={1}>{run?t("Team locked during a run"):trialTeamValid?t("Team Power {value0}",{value0:amount(companionTeamPower(safeTeam,view.owned))}):t("Choose Team")}</Text><Text style={s.body} numberOfLines={1}>{run?run.teamCompanionIds.map(named).join(' · '):trialTeamValid?`${label('tank')} · ${label('damage')} · ${label('support')}`:t("Trial team incomplete")}</Text></View>
        <Text style={s.trialArrow}>›</Text>
      </Pressable>
      <View style={s.trialNext}>
        <Text style={s.name}>{t("Floor {value0} · Recommended Power {value1}",{value0:trialPreviewFloor,value1:companionTrialRecommendedPower(trialPreviewFloor)})}</Text>
        <Text style={s.body} numberOfLines={1}>{companionContent(language,companionTrialEncounterTheme(trialPreviewFloor).label)}</Text>
      </View>
      {recovery>0&&<View accessibilityLiveRegion="polite" style={s.messageCard}><Text style={s.message}>{t("Recovering from battle · {value0}s before the next fight.",{value0:recovery})}</Text></View>}
      {run?btn(t("Fight next floor"),'companion_trial_floor',{id:run.runId,floor:run.currentFloor},recovery>0):trialTeamValid?btn(t("Start at checkpoint {value0}",{value0:view.trial.projection.checkpointFloor}),'companion_trial_start',{ids:safeTeam}):<GameButton title={trialSuggestion.ready?t("Use suggested team"):t("Choose Team")} disabled={busy} onPress={()=>{if(trialSuggestion.ready){setTeam(trialSuggestion.ids)}else setTrialSheet('team')}}/>}
      <GameButton compact tone="secondary" title={t("Challenges & Rewards")+(claimableCount?" · "+claimableCount:"")} onPress={()=>setTrialSheet("challenges")}/>
      <Pressable accessibilityRole="button" accessibilityState={{expanded:showTrialDetails}} style={s.trialMore} onPress={()=>setShowTrialDetails(value=>!value)}>
        <Text style={s.trialMoreText}>{t("Floor map & details")}</Text>
        <Text style={s.trialArrow}>{showTrialDetails?'−':'+'}</Text>
      </Pressable>
      {showTrialDetails?<View style={s.trialExpanded}>
        <Text style={s.body}>{t("Monthly best {value0}/30 · Lifetime best {value1}/30",{value0:view.trial.projection.currentSeasonHighestFloor,value1:view.trial.projection.lifetimeHighestFloor})}</Text>
        <CompanionTower onBossPress={floor=>{setBossFloor(floor);setTrialSheet("boss")}} currentFloor={trialPreviewFloor} completed={!run&&view.trial.projection.currentSeasonHighestFloor>=COMPANION_TRIAL_FLOOR_COUNT} highestFloor={view.trial.projection.currentSeasonHighestFloor}/>
        <GameButton compact tone="secondary" title={t("Encounter details")} onPress={()=>setTrialSheet("battle")}/>
        {!run&&view.trial.projection.checkpointFloor>1&&<GameButton compact tone="secondary" title={t("Replay from Floor 1")} disabled={busy||!trialTeamValid} onPress={()=>act('companion_trial_start',{ids:safeTeam,floor:1})}/>}
        {state.account.companionLastBattle?.title!=="Fallen Knight rematch"&&state.account.companionLastBattle&&<Text style={s.body}>{contentText(language,state.account.companionLastBattle.title)}: {state.account.companionLastBattle.won?t("Victory"):t("Defeat")} · {t("{value0} seconds · +{value1} Essence · +{value2} Gold · +{value3} Bondstones",{value0:(state.account.companionLastBattle.durationMs/1000).toFixed(1),value1:state.account.companionLastBattle.essence,value2:state.account.companionLastBattle.gold,value3:state.account.companionLastBattle.bondstones})}</Text>}
      </View>:null}
      <GameModalSurface visible={trialSheet!==null&&trialSheet!=='battle'} onClose={()=>{if(!busy)setTrialSheet(null)}} dismissOnBackdrop={!busy} reduceMotion={state.settings.reduceMotion} surfaceStyle={{maxHeight:windowHeight*.9}}>
        <GameModalHeader domain="companions" title={t(trialSheet==='challenges'?'Challenges & Rewards':trialSheet==='team'?'Choose Team':trialSheet==='season'?'Season info':'Encounter details')} onClose={()=>{if(!busy)setTrialSheet(null)}} closeDisabled={busy}/>
        <ScrollView key={trialSheet} showsVerticalScrollIndicator={false} style={{flexShrink:1}} contentContainerStyle={{padding:trialSheet==='team'?2:16,gap:trialSheet==='team'?8:12,paddingBottom:trialSheet==='team'?10:32}} showsHorizontalScrollIndicator={false}>
          {message?<Text accessibilityLiveRegion="polite" style={s.body}>{messageError?message:companionMessage(language,message)}</Text>:null}
          {trialSheet==='season'&&<View style={s.rotationPreview}><View style={s.rotationColumn}><Text style={s.rotationKicker}>{t("THIS MONTH")}</Text><Text style={s.rotationTitle}>{contentText(language,rotationPreview.current.rotationName)}</Text><Text style={s.body}>{t("{value0} days remaining · ends {value1} UTC", {value0: Math.max(0,Math.ceil((Date.parse(rotationPreview.current.endsAt)-now)/86400000)), value1: rotationPreview.current.endsAt.slice(0,10)})}</Text>{rotationPreview.current.specialChallenges.map(id=>{const challenge=COMPANION_WEEKLY_CHALLENGES.find(row=>row.id===id);return challenge?<Text key={id} style={s.rotationObjective}>• {contentText(language,challenge.name)}</Text>:null})}</View><View style={s.rotationDivider}/><View style={s.rotationColumn}><Text style={s.rotationKicker}>{t("NEXT MONTH")}</Text><Text style={s.rotationTitle}>{contentText(language,rotationPreview.next.rotationName)}</Text><Text style={s.body}>{t("Starts {value0} UTC", {value0: rotationPreview.next.startsAt.slice(0,10)})}</Text>{rotationPreview.next.specialChallenges.map(id=>{const challenge=COMPANION_WEEKLY_CHALLENGES.find(row=>row.id===id);return challenge?<Text key={id} style={s.rotationObjective}>• {contentText(language,challenge.name)}</Text>:null})}<Text style={s.rotationPrep}>{t("PREP AHEAD · train, raise Bond or improve Housing for companions that fit next month.")}</Text></View></View>}
          {trialSheet==='boss'&&trialBossCard(bossFloor)}
          {trialSheet==='team'&&!run&&<View style={s.pickerGroup}>
            <View style={s.pickerSummary}><Text style={s.name}>{t('Team Power {value0}',{value0:amount(companionTeamPower(safeTeam,view.owned))})}</Text><Text style={[s.pickerMeta,trialTeamValid?s.materialReady:s.materialMissing]}>{safeTeam.length}/3 · {trialTeamValid?t('Team ready'):t('Trial team incomplete')}</Text></View>
            <View style={s.pickerSlots}>{trialRoles.map(role=>{const id=safeTeam.find(x=>roster.find(row=>row.id===x)?.role===role),def=id?roster.find(row=>row.id===id):undefined,art=id?companionArtSource(id):undefined;return <Pressable key={role} accessibilityRole="button" accessibilityLabel={label(role)+' · '+(contentText(language,def?.name)||t('Empty slot'))} accessibilityState={{selected:trialRoleFilter===role}} onPress={()=>setTrialRoleFilter(role)} style={[s.pickerSlot,{borderColor:def?companionRarityBorder(def.rarity,C.dark):C.line},trialRoleFilter===role&&{backgroundColor:C.selection,borderColor:C.accent}]}><Text style={s.pickerFilterText}>{roleGlyph[role]} {label(role)}</Text>{art?<Image source={art} resizeMode="contain" style={s.pickerSlotArt}/>:<UiIcon name="companions" size={36}/>}<Text style={s.pickerSlotName}>{contentText(language,def?.name)||t('Empty slot')}</Text>{id?<Text style={s.pickerMeta}>{t('Lv. {value0}',{value0:view.owned[id].level})}</Text>:null}</Pressable>})}</View>
          {trialTarget?<Text style={[s.pickerMeta,selectedTargetMet?s.materialReady:s.materialMissing]} accessibilityLiveRegion="polite">{selectedTargetMet?t("✓ Monthly Affinity objective satisfied"):t("○ Fallback team · monthly Affinity objective not currently satisfied")}</Text>:null}
          </View>}
          {trialSheet==='team'&&<View style={s.pickerCard}>
            <Text style={s.name}>{companionContent(language,'MONTHLY HAZARD')} · {contentText(language,trialHazard.name)}</Text>
            <Text style={s.pickerMeta}>{companionContent(language,trialHazard.counter)}</Text>
            <CompanionDisclosure title={companionContent(language,'Stage affinity')+' · '+label(trialMatchup.matchup.id)+' · '+t('Floor {value0}',{value0:trialPreviewFloor})} summary={companionContent(language,trialHazard.threat)}>
              <Text style={s.pickerMeta}>{companionContent(language,trialMatchup.matchup.threat)}</Text>
              <Text style={s.pickerMeta}>{companionContent(language,trialMatchup.matchup.attackReason)}</Text>
              <Text style={s.pickerMeta}>{companionContent(language,trialMatchup.matchup.guardReason)}</Text>
            </CompanionDisclosure>
            <Text style={s.pickerMeta}>{trialMatchup.offense?'✓':'○'} {label(trialMatchup.matchup.attackAffinity)} · {trialMatchup.guard?'✓':'○'} {label(trialMatchup.matchup.guardAffinity)}</Text>
            {!run&&trialStageSuggestion.ready?<GameButton compact tone="secondary" title={companionContent(language,'Use stage-fit team')} disabled={busy} onPress={()=>{setTeam(trialStageSuggestion.ids);setTrialRoleFilter('all');}}/>:null}
          </View>}
          {trialSheet==='team'&&(run?<><CompanionTeamPortraits ids={run.teamCompanionIds} levels={view.owned} slots={3}/><Text style={s.body}>{t('Team locked during a run')}</Text>{btn(t('Abandon run'),'companion_trial_abandon',{id:run.runId})}</>:<>{trialSuggestion.ready?<View style={s.choice}><Text style={s.name}>{t("{value0} · Power {value1}", {value0: trialSuggestion.targetChallenge ? t("Suggested for {value0}", {value0: contentText(language,trialSuggestion.targetChallenge.name)}) : t("Suggested Trial team"), value1: amount(trialSuggestion.power)})}</Text><View style={s.pickerSuggestion}>{trialSuggestion.ids.map(id=>{const art=companionArtSource(id);return <View key={id} style={s.pickerSuggestionMember}>{art?<Image source={art} resizeMode="contain" style={s.pickerSuggestionArt}/>:<UiIcon name="companions" size={25}/>}<Text style={s.pickerSlotName}>{named(id)}</Text></View>})}</View>{trialSuggestion.targetChallenge?<Text style={trialSuggestion.targetMet?s.materialReady:s.materialMissing}>{trialSuggestion.targetMet ? t("✓ Monthly Affinity objective satisfied") : t("○ Fallback team · monthly Affinity objective not currently satisfied")}</Text>:null}{trialSuggestion.reason?<Text style={s.body}>{companionContent(language,trialSuggestion.reason)}</Text>:null}{trialSuggestion.missingAffinities.length?<Text style={s.body}>{t("Missing Affinity coverage: {value0}", {value0: trialSuggestion.missingAffinities.map(label).join(', ')})}</Text>:null}<GameButton title={t("Use suggested team")} disabled={busy} onPress={()=>{setTeam(trialSuggestion.ids);setTrialRoleFilter('all');}}/></View>:<View style={s.choice}><Text style={s.name}>{t("Trial team incomplete")}</Text><Text style={s.body}>{t("Unlock or free an available {value0} companion to form Tank · Damage · Support.", {value0: trialSuggestion.missingRoles.map(label).join(', ')})}</Text></View>}{teamSelector}</>)}
          {trialSheet==='challenges'&&<><GameButton compact tone="secondary" title={t('Choose Team')} onPress={()=>setTrialSheet('team')}/>{challengeCards.map(card=><View key={card.id} style={{gap:6}}><Text style={s.rotationKicker}>{t(card.claimed?'Completed':card.ready?'Ready to claim':'In progress')}</Text>{card.node}</View>)}</>}
        </ScrollView>
         {trialSheet==='team'&&!run?<View style={s.pickerFooter}><View style={s.pickerSummary}><Text style={s.pickerMeta}>{t('Team Power {value0}',{value0:amount(companionTeamPower(safeTeam,view.owned))})}</Text><Text style={[s.pickerMeta,trialTeamValid?s.materialReady:s.materialMissing]}>{trialTeamValid?t('Team ready'):t('Trial team incomplete')}</Text></View>{messageError&&message?<Text accessibilityLiveRegion="polite" style={[s.pickerMeta,s.materialMissing]}>{messageError?message:companionMessage(language,message)}</Text>:null}<GameButton title={t('Done')+' · '+safeTeam.length+'/3'} disabled={busy||!trialTeamValid} loading={busy} onPress={confirmTrialTeam}/></View>:null}
       </GameModalSurface>
       {trialSheet==='battle'?<CombatTheaterModal visible tone="companion" onClose={()=>setTrialSheet(null)} eyebrow={t('TRIAL COMBAT')} title={t('Tower of Companions')} reduceMotion={state.settings.reduceMotion}>
       <CompanionTrialStage state={state} now={now} floor={trialPreviewFloor} teamIds={trialPreviewTeam}/>
      </CombatTheaterModal>:null}
    </View>}
    {challengeLayer}
    {!companionOnlyScouting&&section==='Expeditions'&&<CompanionExpeditionsV50Panel state={state} now={now} onCommand={onCommand}/>}
    {companionOnlyScouting&&(section==='Collection'||section==='Expeditions'||section==='Sanctuary')?<GameButton compact tone="secondary" title={scoutingReviewText(language,'Open Exploration')} disabled={!onOpenScouting} onPress={()=>{onOpenScouting?.();}}/>:null}
    {section==='Codex'&&<View style={s.group}><GameButton compact tone="secondary" title={t('Back to Roster')} onPress={()=>setSection('Collection')}/><Text style={s.name}>{t("Companion Codex")}</Text><View style={s.rosterSummary}><View style={s.summaryCell}><Text style={s.summaryLabel}>{t("OWNED")}</Text><Text style={s.summaryValue}>{view.codex.summary.totalOwned}/{roster.length}</Text></View><View style={s.summaryCell}><Text style={s.summaryLabel}>{t("BOND 10")}</Text><Text style={s.summaryValue}>{view.codex.summary.bond10Count}</Text></View><View style={s.summaryCell}><Text style={s.summaryLabel}>{t("MASTERED")}</Text><Text style={s.summaryValue}>{view.codex.summary.masteredCount}</Text></View><View style={s.summaryCell}><Text style={s.summaryLabel}>{t("EVENT")}</Text><Text style={s.summaryValue}>{view.codex.summary.eventCompanionCount}</Text></View></View><View accessibilityRole="tablist" style={s.codexTabs}>{([{id:'progress',label:t('Progress')},{id:'showcase',label:t('Showcase')},{id:'rewards',label:t('Rewards')+(view.codex.milestones.some(m=>m.complete&&!m.claimed)?' · '+view.codex.milestones.filter(m=>m.complete&&!m.claimed).length:'')}] as const).map(tab=><Pressable key={tab.id} accessibilityRole="tab" accessibilityState={{selected:codexView===tab.id}} onPress={()=>setCodexView(tab.id)} style={[s.codexTab,codexView===tab.id&&s.selected]}><Text style={[s.codexTabText,codexView===tab.id&&s.tabTextSelected]}>{tab.label}</Text></Pressable>)}</View>{codexView==='progress'&&<>{unknownCount||discoveredEntries.length?<><Text style={s.heading}>{t("Discoveries")}</Text>{unknownCount?<Text style={s.body}>{t("Unknown Prestige companion identities: {value0}.", {value0: unknownCount})}</Text>:null}{discoveredEntries.map(entry=><View key={entry.companionId} style={s.choice}><Text style={s.name}>{contentText(language,entry.name)}</Text><Text style={s.body}>{t(COMPANION_TRIALS_2_UI_ENABLED?"Discovered · defeat its Special Companion Challenge to recruit it.":"Companion Trials are currently unavailable.")}</Text></View>)}</>:null}{unlockTargets.length?<><Text style={s.heading}>{t("Closest permanent unlocks")}</Text>{unlockTargets.map(({def,progress})=>{const guidance=companionUnlockGuidance(state,def);return <Pressable key={def.id} accessibilityRole="button" onPress={()=>{setSelection(def.id);setSection('Collection');setDetailOpen(true)}} style={s.choice}><Text style={s.name}>{contentText(language,def.name)}</Text><Text style={s.body}>{t("{value0}/{value1} requirements complete · {value2}% overall progress", {value0: progress.completeCount, value1: progress.totalCount, value2: Math.round(progress.ratio*100)})}</Text><Text style={s.body}>{t("Next: {value0}", {value0: companionContent(language,guidance.label)})}</Text>{def.unlockRequirements.map((req,index)=>{const p=progress.requirements[index];return p.complete?null:<Text key={index} style={s.body}>• {companionContent(language,req.description)}· {p.current}/{p.total}</Text>})}<Text style={s.body}>{t("Open in Collection →")}</Text></Pressable>})}</>:null}{masteryTargets.length?<><Text style={s.heading}>{t("Closest mastery targets")}</Text>{masteryTargets.map(target=><Pressable key={target.def.id} accessibilityRole="button" onPress={()=>{setSelection(target.def.id);setSection('Collection');setDetailOpen(true)}} style={s.choice}><Text style={s.name}>{contentText(language,target.def.name)}</Text><Text style={s.body}>{t("Lv. {value0}/{value1} · Bond {value2}/10 · Ascension {value3}/{value4}", {value0: target.progress.level, value1: target.maxLevel, value2: target.progress.bondLevel, value3: target.progress.ascensionTier, value4: target.requiredAscension})}</Text><Text style={s.body}>{t("Next: {value0} · Open in Collection →", {value0: companionContent(language,target.nextStep)})}</Text></Pressable>)}</>:null}</>}{codexView==='showcase'&&<><Text style={s.body}>{t("Favorite: {value0}", {value0: view.codex.favoriteCompanionId ? named(view.codex.favoriteCompanionId) : t("None")})}</Text><Text style={s.body}>{t("Showcase {value0}/{value1}: {value2}", {value0: view.codex.showcaseCompanionIds.length, value1: view.codex.showcaseSlotsUnlocked, value2: view.codex.showcaseCompanionIds.length ? view.codex.showcaseCompanionIds.map(named).join(' · ') : t("No companions selected")})}</Text><Text style={s.heading}>{t("Owned companions")}</Text>{ownedIds.map(id=><View key={id} style={s.choice}><Text style={s.name}>{named(id)}</Text>{btn(view.codex.favoriteCompanionId===id ? t("Favorite") : t("Make favorite"),'companion_showcase',{id,ids:view.codex.showcaseCompanionIds},view.codex.favoriteCompanionId===id)}{btn(view.codex.showcaseCompanionIds.includes(id) ? t("Remove from showcase") : t("Add to showcase"),'companion_showcase',{id:view.codex.favoriteCompanionId,ids:view.codex.showcaseCompanionIds.includes(id)?view.codex.showcaseCompanionIds.filter(x=>x!==id):[...view.codex.showcaseCompanionIds,id]},!view.codex.showcaseCompanionIds.includes(id)&&view.codex.showcaseCompanionIds.length>=view.codex.showcaseSlotsUnlocked)}</View>)}</>}{codexView==='rewards'&&<>{codexRewards.length?<><Text style={s.heading}>{t("Unlocked collection rewards")}</Text><Text style={s.body}>{t("{value0} earned · showing latest {value1}", {value0: codexRewards.length, value1: Math.min(6,codexRewards.length)})}</Text>{codexRewards.slice(-6).map(id=><View key={id} style={s.choice}><Text style={s.name}>{companionContent(language,companionRewardLabel(id))}</Text></View>)}</>:null}<Text style={s.heading}>{t("Codex milestones")}</Text>{view.codex.milestones.map(m=><View key={m.id} style={s.choice}><Text style={s.name}>{contentText(language,m.name)}</Text><Text style={s.body}>{companionContent(language,m.description)}</Text><Text style={s.body}>{t("{value0} · {value1} Essence{value2}{value3}", {value0: m.claimed ? t("Reward claimed") : m.complete ? t("Ready to claim") : t("In progress"), value1: m.reward.companionEssence, value2: m.reward.rewardIds.length ? ' · '+m.reward.rewardIds.map(companionRewardLabel).join(' · ') : '', value3: m.reward.showcaseSlots ? t(" · Showcase slots {value0}", {value0: m.reward.showcaseSlots}) : ''})}</Text>{btn(m.claimed ? t("Claimed") : t("Claim milestone"),'companion_codex',{id:m.id},m.claimed||!m.complete)}</View>)}</>}</View>}
  </View>;
}
function makeStyles(C:ThemeColors){const equipmentColors=equipmentTheme(C);return StyleSheet.create({
 sheetHero:{flexDirection:'row',gap:12,alignItems:'flex-start'},
 sheetPortrait:{width:92,height:92,borderRadius:12,borderWidth:2,alignItems:'center',justifyContent:'center',overflow:'hidden'},
 sheetArt:{width:'88%',height:'88%'},
 chipRow:{flexDirection:'row',flexWrap:'wrap',gap:5,alignItems:'center',marginTop:3},
 chip:{flexDirection:'row',alignItems:'center',gap:4,paddingHorizontal:7,paddingVertical:3,borderRadius:7,borderWidth:1,backgroundColor:C.panel2},
 chipDot:{width:6,height:6,borderRadius:3},
 chipText:{fontSize:10,lineHeight:13,fontWeight:'800'},
 meterRow:{flexDirection:'row',gap:8,marginTop:7},
 meter:{flex:1,gap:3},
 meterLabel:{fontSize:10,lineHeight:13,fontWeight:'800',color:C.muted},
 meterTrack:{height:4,borderRadius:2,backgroundColor:C.line,overflow:'hidden'},
 meterFill:{height:4,borderRadius:2,backgroundColor:C.accent},
 meterBond:{backgroundColor:C.good},
 pipRow:{flexDirection:'row',alignItems:'center',gap:5,marginTop:6},
 pip:{width:14,height:6,borderRadius:3,borderWidth:1,borderColor:C.lineStrong,backgroundColor:C.panel},
 sheetTabs:{flexDirection:'row',gap:6,marginTop:12,marginBottom:10},
 sheetTab:{flex:1,minHeight:40,alignItems:'center',justifyContent:'center',paddingHorizontal:6,borderRadius:9,borderWidth:1,borderColor:C.line,backgroundColor:C.panel},
 sheetTabActive:{backgroundColor:C.selection,borderColor:C.selectionLine},
 sheetTabText:{fontSize:11,fontWeight:'800',color:C.muted},
 sheetTabTextActive:{color:C.text},
 sheetActions:{gap:7},
 skillCard:{gap:5,padding:10,borderRadius:10,borderWidth:1,borderColor:C.line,backgroundColor:C.panel2},
 skillCardActive:{borderColor:C.accent},
 skillHead:{flexDirection:'row',alignItems:'center',gap:8},
 techniqueState:{fontSize:9,lineHeight:12,fontWeight:'900',letterSpacing:.4},
 techniqueOn:{color:C.good},
 techniqueOff:{color:C.disabled},
 requirementRow:{flexDirection:'row',alignItems:'center',gap:9,paddingVertical:7,paddingHorizontal:9,borderRadius:9,borderWidth:1,borderColor:C.line,backgroundColor:C.panel2},
 requirementIcon:{width:28,height:28,borderRadius:7,alignItems:'center',justifyContent:'center',backgroundColor:C.panel,borderWidth:1,borderColor:C.line},
 requirementIconDone:{borderColor:C.good},
 requirementDone:{fontSize:14,lineHeight:17,fontWeight:'900',color:C.good},
 requirementLabel:{flex:1,fontSize:12,lineHeight:16,color:C.text},
 requirementLabelDone:{color:C.good},
 requirementValue:{fontSize:11,lineHeight:15,fontWeight:'800',color:C.muted},
 materialHead:{flexDirection:'row',alignItems:'center',gap:8},
 materialOwned:{fontSize:12,fontWeight:'800',color:C.accent},
 pickerGroup:{gap:6},pickerSummary:{flexDirection:'row',flexWrap:'wrap',justifyContent:'space-between',alignItems:'center',gap:4},pickerSlots:{flexDirection:'row',gap:5},pickerSlot:{flex:1,minWidth:0,alignItems:'center',justifyContent:'center',padding:5,gap:3,borderWidth:1,borderRadius:9,backgroundColor:C.panel2},pickerSlotArt:{width:46,height:46},pickerSlotName:{fontSize:11,lineHeight:15,color:C.text,fontWeight:'700',textAlign:'center'},pickerMeta:{fontSize:12,lineHeight:16,color:C.muted},pickerFilters:{flexDirection:'row',flexWrap:'wrap',gap:4},pickerFilter:{flexGrow:1,alignItems:'center',justifyContent:'center',minHeight:44,paddingHorizontal:7,paddingVertical:4,borderRadius:8,borderWidth:1,borderColor:C.line,backgroundColor:C.panel},pickerFilterText:{fontSize:11,lineHeight:15,color:C.text,fontWeight:'700',textAlign:'center'},pickerRow:{minHeight:62,flexDirection:'row',alignItems:'center',gap:8,padding:7,borderWidth:1,borderColor:C.line,borderRadius:10,backgroundColor:C.panel},pickerSelected:{borderColor:C.accent,backgroundColor:C.selection},pickerUnavailable:{opacity:.65},pickerPower:{alignItems:'flex-end',maxWidth:78,flexShrink:0},pickerMark:{fontSize:17,fontWeight:'700',color:C.muted},pickerFit:{fontSize:11,color:C.info,fontWeight:'700'},pickerCard:{gap:5,padding:8,borderWidth:1,borderColor:C.line,borderRadius:10,backgroundColor:C.panel2},pickerSuggestion:{flexDirection:'row',gap:4},pickerSuggestionMember:{flex:1,minWidth:0,alignItems:'center',gap:3},pickerSuggestionArt:{width:36,height:36},pickerFooter:{gap:4,paddingTop:8,borderTopWidth:1,borderTopColor:C.line},
 frostfallAbilityRow:{flexDirection:'row',alignItems:'center',gap:8},frostfallAbilityIcon:{width:32,height:32,flexShrink:0},combatGlyphRow:{flexDirection:'row',flexWrap:'wrap',alignItems:'center',gap:7},combatGlyphMeta:{flexDirection:'row',alignItems:'center',gap:4,minHeight:24},combatGlyphText:{...typography.caption,color:C.muted},
 root:{gap:12},sanctuaryIntro:{gap:3},claimGrid:{gap:8},claimCard:{flexDirection:'row',alignItems:'center',gap:10,minWidth:0,padding:12,borderWidth:1,borderColor:C.line,borderRadius:12,backgroundColor:C.panel},claimDetails:{flex:1,minWidth:0,gap:3},claimMeta:{alignItems:'flex-end',justifyContent:'center',maxWidth:118,flexShrink:0,gap:2},claimCountdown:{...typography.bodyStrong,color:C.text,textAlign:'right'},claimHint:{...typography.caption,color:C.muted,textAlign:'right'},supplyLine:{flexDirection:'row',alignItems:'center',gap:9},activeCompanion:{flexDirection:'row',alignItems:'center',gap:10,padding:10,borderWidth:1,borderColor:C.accent,borderRadius:12,backgroundColor:C.panel},activeCompanionArt:{width:62,height:62},trialHeader:{flexDirection:'row',flexWrap:'wrap',alignItems:'center',gap:6},trialIconAction:{minWidth:44,minHeight:44,alignItems:'center',justifyContent:'center',borderWidth:1,borderColor:C.line,borderRadius:radii.md,backgroundColor:C.panel2},trialTeam:{flexDirection:'row',alignItems:'center',gap:10,padding:10,borderWidth:1,borderColor:C.line,borderRadius:radii.md,backgroundColor:C.panel2,minHeight:74},trialTeamReady:{borderColor:C.good},trialMiniTeam:{flexDirection:'row',gap:4,alignItems:'center'},trialMiniSlot:{width:39,height:46,alignItems:'center',justifyContent:'center',borderWidth:1,borderColor:C.line,borderRadius:7,backgroundColor:C.panel,overflow:'hidden'},trialMiniArt:{width:35,height:33},trialMiniRole:{fontSize:9,fontWeight:'900',color:C.accent,lineHeight:11},trialArrow:{fontSize:24,lineHeight:27,color:C.muted},trialNext:{gap:4},trialMore:{minHeight:44,flexDirection:'row',alignItems:'center',gap:8,paddingHorizontal:10,borderWidth:1,borderColor:C.line,borderRadius:radii.md},trialMoreText:{...typography.caption,color:C.muted,flex:1},trialExpanded:{gap:10},companionHeader:{gap:7},receiptBanner:{flexDirection:'row',alignItems:'center',gap:10,padding:12,borderWidth:1,borderRadius:radii.md},receiptRow:{flexDirection:'row',alignItems:'center',gap:8,padding:8,minHeight:44,borderWidth:1,borderColor:C.line,borderRadius:8,backgroundColor:C.panel2},challengeTab:{flex:1,minWidth:0,minHeight:48,justifyContent:'center',alignItems:'center',padding:6,borderWidth:1,borderColor:C.line,borderRadius:8,backgroundColor:C.panel},attentionToggle:{minHeight:44,flexDirection:'row',alignItems:'center',gap:5,paddingVertical:4},resourceBar:{flexDirection:'row',alignItems:'stretch',gap:5},walletTile:{flex:1,minWidth:0,flexDirection:'row',alignItems:'center',gap:4,paddingVertical:7,paddingHorizontal:5,borderWidth:1,borderColor:C.line,borderRadius:8,backgroundColor:C.panel2},walletLabel:{fontSize:10,lineHeight:14,color:C.muted},walletValue:{fontSize:13,lineHeight:18,fontWeight:'800',fontVariant:['tabular-nums']},challengeEntry:{flexDirection:'row',alignItems:'center',gap:9,minHeight:64,padding:10,borderWidth:1,borderColor:C.special,borderRadius:radii.md,backgroundColor:C.specialSurface},navigation:{flexDirection:'row',padding:4,borderWidth:1,borderColor:C.line,borderRadius:14,backgroundColor:C.panel2},navigationTab:{flex:1,minWidth:0,minHeight:54,alignItems:'center',justifyContent:'center',gap:4,paddingVertical:7,borderBottomWidth:2,borderBottomColor:'transparent'},navigationSelected:{borderBottomColor:C.accent,backgroundColor:C.selection,borderRadius:10},navigationText:{fontSize:10,lineHeight:14,color:C.muted,textAlign:'center'},navigationTextSelected:{color:C.text,fontWeight:'700'},rosterGrid:{flexDirection:'row',flexWrap:'wrap',gap:10},rosterTile:{width:'48%',flexGrow:1,minWidth:0,padding:12,gap:6,borderWidth:1,borderRadius:12,backgroundColor:C.panel},tileName:{fontSize:13,lineHeight:18,fontWeight:'700',color:C.text},heroAssist:{flexDirection:'row',flexWrap:'wrap',justifyContent:'space-between',gap:6,paddingTop:12,borderTopWidth:1,borderTopColor:C.line},ascent:{gap:8},floorRow:{flexDirection:'row',alignItems:'center',gap:10,padding:12,backgroundColor:C.panel2,borderRadius:10},floorNumber:{fontSize:18,fontWeight:'700',color:C.accent,width:32},floorCopy:{flex:1,color:C.text,fontSize:13},

 quartersCard:{padding:11,gap:10,borderWidth:1,borderColor:C.line,borderRadius:12,backgroundColor:C.panel2},
 quartersTitleRow:{flexDirection:'row',flexWrap:'wrap',alignItems:'center',gap:6},
 quartersTier:{fontSize:11,fontWeight:'900',color:C.accent},
 quartersChoices:{gap:7,paddingVertical:2},
 quartersChoice:{width:95,minHeight:89,padding:7,gap:3,alignItems:'center',borderWidth:1,borderColor:C.line,borderRadius:9,backgroundColor:C.panel},
 quartersChoiceSelected:{borderWidth:2,backgroundColor:C.selection},
 quartersArt:{width:44,height:44},
 quartersName:{width:'100%',fontSize:10,fontWeight:'800',color:C.text,textAlign:'center'},
 quartersLevel:{fontSize:10,fontWeight:'700',color:C.muted},
 quartersDetails:{paddingTop:7,borderTopWidth:1,borderTopColor:C.line,gap:7},
 housingBadge:{fontSize:10,fontWeight:'900',letterSpacing:.45,marginTop:3},housingDetail:{flexDirection:'row',alignItems:'center',gap:8,padding:10,borderWidth:1,borderRadius:radii.md,marginTop:7},housingTitle:{fontSize:12,fontWeight:'900'},housingTier:{fontSize:10,fontWeight:'900',letterSpacing:.4},housingMaterialRow:{flexDirection:'row',alignItems:'center',justifyContent:'space-between',gap:6},housingUpgrade:{gap:3,marginTop:7,paddingTop:7,borderTopWidth:1,borderTopColor:C.line},materialReady:{color:C.good},materialMissing:{color:C.warning},masterHousing:{fontSize:11,color:C.good,fontWeight:'900',marginTop:6},affinityRule:{fontSize:9,color:C.info,fontWeight:'900',marginTop:3},rotationPreview:{flexDirection:'column',gap:8,padding:9,borderWidth:1,borderColor:C.line,borderRadius:radii.md,backgroundColor:C.panel2},rotationColumn:{flex:1,gap:2},rotationDivider:{height:1,backgroundColor:C.line},rotationKicker:{fontSize:8,color:C.accent,fontWeight:'900',letterSpacing:.8},rotationTitle:{fontSize:11,color:C.text,fontWeight:'900'},rotationObjective:{fontSize:9,color:C.muted,lineHeight:13},rotationPrep:{fontSize:8,color:C.info,fontWeight:'900',marginTop:4,lineHeight:12},heading:{...typography.title,color:C.text},name:{...typography.bodyStrong,color:C.text},body:{...typography.body,color:C.muted},resources:{...typography.bodyStrong,color:C.accent},messageCard:{gap:3,padding:spacing.sm,borderWidth:1,borderColor:C.info,borderRadius:8,backgroundColor:C.infoSurface},messageLabel:{...typography.caption,color:C.info,fontWeight:'900',letterSpacing:1},message:{...typography.body,color:C.text},tabs:{gap:6,paddingVertical:6},tab:{minHeight:38,paddingHorizontal:12,borderWidth:1,borderColor:C.line,borderRadius:99,backgroundColor:C.bg,justifyContent:'center'},selected:{borderColor:equipmentColors.selectedLine,backgroundColor:equipmentColors.selected},tabText:{fontSize:12,fontWeight:'700',color:C.muted},tabTextSelected:{color:C.text},pressed:{opacity:.76},card:{width:176,padding:12,gap:6,borderWidth:1,borderColor:C.line,borderRadius:radii.md},eventPortrait:{width:108,height:108,alignSelf:'center'},glyph:{fontSize:28,color:C.accent},group:{gap:12},choice:{padding:12,gap:8,borderWidth:1,borderColor:C.line,borderRadius:radii.md},flex:{flex:1,minWidth:0},rosterSummary:{flexDirection:'row',flexWrap:'wrap',gap:6},codexTabs:{flexDirection:'row',flexWrap:'wrap',gap:6},codexTab:{flexGrow:1,flexBasis:88,minHeight:44,alignItems:'center',justifyContent:'center',paddingHorizontal:10,paddingVertical:8,borderWidth:1,borderColor:C.line,borderRadius:10,backgroundColor:C.panel2},codexTabText:{...typography.caption,color:C.text,fontWeight:'800'},summaryCell:{flex:1,minWidth:0,padding:8,borderWidth:1,borderColor:C.line,borderRadius:radii.sm,backgroundColor:C.bg},summaryLabel:{fontSize:9,color:C.muted,fontWeight:'900',letterSpacing:.7},summaryValue:{...typography.bodyStrong,color:C.text,marginTop:2},collectionToolbar:{flexDirection:'row',alignItems:'flex-start',gap:spacing.sm,zIndex:4},filterWrap:{width:132,position:'relative',zIndex:5},filterButton:{minHeight:38,flexDirection:'row',alignItems:'center',justifyContent:'space-between',gap:6,paddingHorizontal:10,borderWidth:1,borderColor:C.line,borderRadius:radii.sm,backgroundColor:C.bg},filterText:{fontSize:11,color:C.text,fontWeight:'800'},filterTextActive:{color:C.accent},filterArrow:{fontSize:12,color:C.accent},filterMenu:{position:'absolute',top:42,right:0,width:132,padding:4,borderWidth:1,borderColor:C.line,borderRadius:radii.sm,backgroundColor:C.panel,zIndex:20},filterOption:{minHeight:34,justifyContent:'center',paddingHorizontal:8,borderRadius:6},filterOptionActive:{backgroundColor:equipmentColors.selected},cardPortrait:{height:112,alignItems:'center',justifyContent:'center'},cardMeta:{flexDirection:'row',alignItems:'center',gap:4,minHeight:21},roleBadge:{fontSize:9,color:C.muted,fontWeight:'900'},roleChip:{minHeight:21,flexDirection:'row',alignItems:'center',gap:3,paddingHorizontal:6,borderWidth:1,borderRadius:radii.sm},roleChipGlyph:{fontSize:10,fontWeight:'900'},roleChipText:{fontSize:8,fontWeight:'900',letterSpacing:.4},archetype:{flex:1,minWidth:0,fontSize:8,color:C.muted,fontWeight:'800'},rarityText:{fontSize:9,fontWeight:'900'},equippedBadge:{fontSize:9,color:C.good,fontWeight:'900',letterSpacing:.6},ownedBadge:{fontSize:9,color:C.info,fontWeight:'900',letterSpacing:.6},busyBadge:{fontSize:9,color:C.warning,fontWeight:'900',letterSpacing:.6},lockedBadge:{fontSize:9,color:C.muted,fontWeight:'900',letterSpacing:.6},detailHero:{flexDirection:'row',alignItems:'center',gap:12},detailPortrait:{width:86,height:86,borderWidth:2,borderRadius:radii.md,backgroundColor:C.bg,alignItems:'center',justifyContent:'center',overflow:'hidden'},detailArt:{width:80,height:80},detailMeta:{...typography.caption,color:C.muted,textTransform:'capitalize'},detailProgress:{...typography.caption,color:C.accent,fontWeight:'800'},eventNotice:{padding:10,borderWidth:1,borderColor:'#6f5aa6',borderRadius:radii.sm,backgroundColor:C.panel2,gap:2},eventNoticeLabel:{fontSize:9,color:'#c7a8ff',fontWeight:'900',letterSpacing:.8},momentCard:{padding:12,gap:4,borderWidth:1,borderColor:C.good,borderRadius:radii.md,backgroundColor:C.goodSurface},momentLabel:{...typography.caption,color:C.good,fontWeight:'900',letterSpacing:1},roadmap:{gap:8,padding:10,borderWidth:1,borderColor:C.line,borderRadius:radii.md,backgroundColor:C.panel2},roadmapHeader:{flexDirection:'row',alignItems:'flex-start',gap:8},roadmapNext:{fontSize:9,color:C.warning,fontWeight:'900',letterSpacing:.8},roadmapLane:{fontSize:9,color:C.accent,fontWeight:'900',letterSpacing:1,marginTop:2},roadmapRow:{minHeight:52,flexDirection:'row',alignItems:'center',gap:8,paddingTop:7,borderTopWidth:1,borderTopColor:C.line},roadmapMark:{width:22,fontSize:15,fontWeight:'900',textAlign:'center'},roadmapReward:{...typography.caption,color:C.info,fontWeight:'800'},roadmapState:{fontSize:8,fontWeight:'900',letterSpacing:.4},roadmapDone:{color:C.good},roadmapReady:{color:C.warning},roadmapCurrent:{color:C.info},roadmapFuture:{color:C.muted},materialSourceCard:{gap:7,padding:10,borderWidth:1,borderColor:'#54708b',borderRadius:radii.md,backgroundColor:C.panel2},materialTitle:{...typography.title,color:C.text},sourceRow:{minHeight:54,flexDirection:'row',alignItems:'center',gap:8,paddingTop:7,borderTopWidth:1,borderTopColor:C.line},sourceButton:{minWidth:58,minHeight:36,alignItems:'center',justifyContent:'center',paddingHorizontal:8,borderWidth:1,borderColor:C.info,borderRadius:radii.sm,backgroundColor:C.infoSurface},sourceButtonText:{fontSize:10,color:C.info,fontWeight:'900',letterSpacing:.5}});}
