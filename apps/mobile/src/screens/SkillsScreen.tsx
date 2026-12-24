import {unitLabel} from '../i18n/unit-labels';
import {contentText} from '../i18n/content-text';
import {scoutingReviewText} from '../i18n/exploration-scouting-review';
import {projectExplorationSkillRows,explorationSkillProgressWithinLevel} from '../core/account-exploration-progress';
import {useGameplayText} from '../i18n/gameplay';
import {localizedItemName} from '../i18n/starter-item-names';
import {accountText} from '../i18n/account';
import {RecipeCard} from '../components/RecipeCard';
import {SearchField} from '../components/SearchField';
import {LineworkIcon} from '../components/LineworkIcon';
import {projectCombatSkillHubV2,type CombatSkillHubV2Host} from '../core/combat-skill-hub-v2';
import {gameplayAccentV2,type GameplayDomainV2} from '../theme/gameplay-identity-v2';
import {ActivityArtwork} from '../components/ActivityArtwork';
import {useMemo,useRef,useState} from 'react';
import {Image,Pressable,ScrollView,StyleSheet,Text,View,useWindowDimensions,type ScrollViewInstance} from 'react-native';
import {GameState,GatheringSkillId,SkillId} from '../core/types';
import {GATHERING,RECIPES} from '../content/skills';
import {MONSTERS} from '../content/monsters';
import {HERB_NODES} from '../content/herbalism';
import {itemDef} from '../content/items';
import {recipeAvailability} from '../core/playability';
import {Panel} from '../components/Panel';
import {GameButton} from '../components/GameButton';
import {spacing,typography,equipmentTheme,type ThemeColors} from '../theme/theme';
import {useGameTheme} from '../theme/ThemeContext';
import {formatGameNumber} from '../core/number-format';
import {ot} from '../i18n';
import {WORLD_ZONES} from '../content/world-map';
import {currentRegionId} from '../core/combat-region';
import {ResourceArtwork} from '../components/ResourceArtwork';
import {FaithPanel} from '../components/FaithPanel';
import {classSkillsFor} from '../content/class-skills';
import {characterClassSkills,combinedClassCombatSkillProgress} from '../core/class-skills';
import {classSkillIcon} from '../theme/class-skill-assets';
import {classSkillBonuses,classSkillBonusLabel} from '../core/class-skill-presentation';
import {germanPercentSpacing} from '../i18n/weapon-bonus-ux';
import {uiIcons} from '../theme/ui-icons';
import {COMPANION_SANCTUARY_TRAINING_XP_PER_DAY} from '../content/combat-companions';
import {companionSanctuaryUpgradeCost} from '../core/combat-companions';
import {assertCompanionIdle} from '../core/companion-runtime';
import {companionMasteryBonuses,companionMasteryProgress} from '../core/companion-mastery';
import {COMPANION_MASTERY_MAX_XP} from '../core/companion-mastery';
import {companionMasteryModalText} from '../i18n/skill-guide-copy';
import {StatIcon} from '../components/StatIcon';
import {EquipmentCraftQueuePanel} from '../components/EquipmentCraftQueuePanel';
import {SkillsV2PreviewScreen} from './SkillsV2PreviewScreen';
import {StatTreeScreen} from './StatTreeScreen';
import type {ChoiceLoadoutRepositoryV2} from '../core/choice-loadout-repository-v2';
import {ForgeScreen} from './ForgeScreen';
import {WorkshopV2,type WorkshopForgeActionsV2} from '../components/WorkshopV2';
import {ForgeClaimBanner,type ForgeResultAction} from '../components/ForgeResultFeedback';
import {useCraftActionFeedback,type CraftActionOutcome} from '../components/useCraftActionFeedback';
import type {ForgeCraftResult} from '../core/game-commands';
import {progressWithinLevel,classCombatSkillProgressWithinLevel} from '../core/progression';
import {GameModalHeader,GameModalSurface} from '../components/GameModalSurface';
import {ExplorationPanel} from '../components/ExplorationPanel';
import {ExplorationScreen} from './ExplorationScreen';
import {ExplorationScoutingOnlineReview} from '../components/ExplorationScoutingOnlineReview';
import {SCOUT_TUTORIAL_RELEASED} from '../core/exploration-scouting-tutorial-review';
import {SCOUTING_2_UI_CUTOVER_RELEASED} from '../core/exploration-scouting-cutover-ui-review';
import {accountExplorationProgress} from '../core/account-exploration-progress';
import {SCOUT_ACTION_COPY} from '../i18n/scouting-actions-review';
import {GatheringActivityList} from '../components/GatheringActivityList';
import {ZoneSceneArtwork} from '../components/ZoneSceneArtwork';
import {CraftingRecipeBrowser} from '../components/CraftingRecipeBrowser';
import {EquipmentCraftingHeader,SmithingCollection} from '../components/SmithingCollection';
import {ConsumableWorkshop} from '../components/ConsumableWorkshop';
import {progressAnticipation} from '../core/progress-anticipation';
import {skillIdentity,type SkillIdentityTone} from '../core/profession-mastery-presentation';
import {HerbalismMethodPanel} from '../components/HerbalismMethodPanel';
import {EnchantingRefineryPanel} from '../components/EnchantingRefineryPanel';
import {skillMilestoneOverview} from '../core/skill-milestones';
import {filterSkillNavigatorEntries,skillNavigatorCategoryFor,skillNavigatorRouteFor,SKILL_NAVIGATOR_CATEGORIES,type SkillNavigatorCategory,type SkillNavigatorEntry} from '../core/skill-hub-navigator';
import {sharedText} from '../i18n/shared';
import {skillNavigatorText} from '../i18n/skill-navigator';
import {ActiveGatheringScene} from '../components/ActiveGatheringScene';
import {ActiveWorkshopScene} from '../components/ActiveWorkshopScene';
import {GatheringToolSwitchBar,GatheringToolsModal,gatheringSkillUsesTools} from '../components/GatheringToolsManager';
import {contentCategoryColor} from '../theme/content-identity';

export function SkillsScreen({state,loadoutRepository,authoritative=false,now=Date.now(),onGather,onQueueGather,onQueueRemove,onQueueMove,onQueueClear,onQueueStart,onCraft,onClaimCraft,onClaimAllCrafts,onCancelCraft,onMoveCraftWaiting,onCraftPrerequisites,onEquipTool,onCharacter,onInventory,onWithdrawTool,onViewToolRecipes,onNavigateCraftingSource,onSelectSkill,onBackToHub,onOpenCombat,combatV2,scoutingReview,onOpenCombatBuilds,onCommand=async()=>{},initialMode='gathering',initialSkill,initialActionId,initialRecipeId,forgeResults,onDismissForgeResults,forgeResultAction}:{state:GameState;loadoutRepository?:ChoiceLoadoutRepositoryV2;authoritative?:boolean;now?:number;onGather:(id:string)=>void|Promise<void>;onQueueGather:(id:string)=>void;onQueueRemove:(index:number)=>void;onQueueMove:(index:number,direction:'up'|'down')=>void;onQueueClear:()=>void;onQueueStart:()=>void;onCraft:(id:string,quantity?:number)=>void|CraftActionOutcome|Promise<void|CraftActionOutcome>;onClaimCraft:(jobId:string)=>void;onClaimAllCrafts:()=>void;onCancelCraft:(jobId:string)=>void;onMoveCraftWaiting:(jobId:string,direction:'up'|'down')=>void;onCraftPrerequisites:(recipeId:string)=>void;onEquipTool:(id:string)=>void;onCharacter:()=>void;onInventory:()=>void;onWithdrawTool?:(id:string)=>void|Promise<void>;onViewToolRecipes:()=>void;onNavigateCraftingSource?:(destination:import('../core/working-toward').WorkingTowardDestination)=>void;onSelectSkill?:(id:string)=>void;onBackToHub?:()=>void;onOpenCombat?:()=>void;combatV2?:CombatSkillHubV2Host;scoutingReview?:{state:GameState;accountId:string;nowMs:number;productionReady?:boolean;onGameplayRefresh?:()=>void;onCommand:(command:import('../core/game-commands').GameCommand)=>Promise<void>;onOpenCombat:()=>boolean};onOpenCombatBuilds?:(initialTab?:string)=>void;onCommand?:(command:import('../core/game-commands').GameCommand)=>Promise<void>;initialMode?:'gathering'|'crafting'|'novice'|'faith';initialSkill?:SkillId|string;initialActionId?:string;initialRecipeId?:string;forgeResults?:readonly ForgeCraftResult[]|null;onDismissForgeResults?:()=>void;forgeResultAction?:ForgeResultAction}){
 const {gt,gl,language}=useGameplayText();
 const {feedback:craftFeedback,run:runCraftAction}=useCraftActionFeedback();
 const gatherInFlight=useRef(false);
 const [startingGatherId,setStartingGatherId]=useState<string|null>(null);
 async function startGather(id:string){
  if(gatherInFlight.current)return;
  gatherInFlight.current=true;
  setStartingGatherId(id);
  try{await onGather(id);}
  finally{gatherInFlight.current=false;setStartingGatherId(null);}
 }
 const onCraftWithFeedback=(id:string,quantity=1)=>{void runCraftAction(id,quantity,()=>onCraft(id,quantity));};
 // Equipment 2.0 Workshop inside Smithing, Tailoring and Forge: same craft/claim actions as the legacy browser.
 const workshopForge:WorkshopForgeActionsV2={now,onCraft:async(id,quantity)=>{await onCraft(id,quantity);},onClaimCraft,onClaimAllCrafts,onOpenForge:()=>onSelectSkill?.('forge'),
  // Claims made from the Workshop show their result there, with the same Equip step as the Forge queue.
  claimFeedback:forgeResults?.length?<ForgeClaimBanner results={forgeResults} reduceMotion={state.settings.reduceMotion} onDismiss={onDismissForgeResults??(()=>{})} action={forgeResultAction}/>:undefined};
 const craftingScrollRef=useRef<ScrollViewInstance>(null);
 const scrollCraftingTop=()=>craftingScrollRef.current?.scrollTo({y:0,animated:false});
  const C=useGameTheme(),equipmentColors=equipmentTheme(C),s=useMemo(()=>makeStyles(C),[C]);
  const baseGatheringDefs=[...GATHERING,...HERB_NODES],gatheringDefs=initialActionId?[...baseGatheringDefs].sort((a,b)=>a.id===initialActionId?-1:b.id===initialActionId?1:0):baseGatheringDefs;
  const mode=initialMode==='novice'?'crafting':initialMode;
  const initialRecipe=initialRecipeId?RECIPES.find(row=>row.id===initialRecipeId):undefined,goalAction=initialActionId?gatheringDefs.find(row=>row.id===initialActionId):initialRecipe;
  const [openTools,setOpenTools]=useState<Record<string,boolean>>({});
  // The combined Gathering Tools screen; 'all' opens it with every skill collapsed.
  const [toolsScreen,setToolsScreen]=useState<GatheringSkillId|'all'|null>(null);
  const toolsModal=<GatheringToolsModal visible={toolsScreen!==null} state={state} initialSkillId={toolsScreen&&toolsScreen!=='all'?toolsScreen:undefined} onClose={()=>setToolsScreen(null)} onCommand={onCommand} onInventory={onInventory} onWithdrawTool={onWithdrawTool} onViewToolRecipes={onViewToolRecipes} onNavigateCraftingSource={onNavigateCraftingSource}/>;
   // One expanded recipe across every gathering tool tier; never reset the whole skill screen.
   const [expandedToolId,setExpandedToolId]=useState<string|null>(null);
  const region=WORLD_ZONES.find(zone=>zone.id===currentRegionId(state))??WORLD_ZONES[0];
  if(mode==='gathering'&&initialSkill==='regional-gathering'){
    const gatheringSkillIds=(['mining','woodcutting','fishing','herbalism'] as GatheringSkillId[]).filter(skillId=>
      [...GATHERING,...HERB_NODES].some(node=>node.skillId===skillId&&node.zoneId===region.id)
    );
    return <ScrollView contentContainerStyle={s.root} showsVerticalScrollIndicator={false} showsHorizontalScrollIndicator={false}>
      <View style={[s.region,{borderColor:region.accent}]}>
        <ZoneSceneArtwork regionId={region.id}/>
        <View pointerEvents="none" style={s.regionShade}/>
        <View style={s.flex}><Text style={s.regionLabel}>{gl("CURRENT REGION GATHERING")}</Text><Text accessibilityRole="header" style={s.regionName}>{region.symbol} {region.name}</Text><Text style={s.regionSub}>{gt("All four gathering skills are shown here. Locked resources display their requirements.")}</Text></View>
      </View>
      {gatheringSkillIds.map(skillId=>{
        const skill=state.skills.find(row=>row.skillId===skillId);
        if(!skill)return null;
        return <View key={skillId} style={s.group}>
          <View style={s.sectionHeading}><ActivityArtwork id={skillId} size={32}/><View style={s.flex}><Text style={s.name}>{gl(skillId)}</Text><Text style={s.sub}>{gt('Level {value}',{value:skill.level})}</Text></View></View>
          <GatheringActivityList state={state} skillId={skillId} skillLevel={skill.level} startingGatherId={startingGatherId} onGather={startGather} onQueue={onQueueGather} onQueueCommand={onCommand} onNavigate={onNavigateCraftingSource} currentRegionOnly showInstruction={false}/>
        </View>;
      })}
      {!gatheringSkillIds.length?<Text style={s.unavailable}>{gl("No gathering activities are available in this region yet.")}</Text>:null}
    </ScrollView>;
  }
  if(mode==='crafting'&&initialSkill==='forge')return <ForgeScreen state={state} now={now} workshopForge={workshopForge} onNavigate={onNavigateCraftingSource} onOpenCompanions={onSelectSkill?()=>onSelectSkill('companion'):undefined} onOpenProfession={id=>onSelectSkill?.(id)} queueProps={{state,onClaim:onClaimCraft,onClaimAll:onClaimAllCrafts,onCancel:onCancelCraft,onMoveWaiting:onMoveCraftWaiting,forgeResults,onDismissForgeResults,forgeResultAction,onSetAutoSell:enabled=>onCommand({type:'gear_autosell',args:{enabled}})}}/>;
  // A linked Workshop 2.0 recipe opens its piece in the Workshop, not the parts list.
  const workshopPieceId=initialRecipeId?.startsWith('CRAFT_EQ2_')?initialRecipeId.slice(6):undefined;
  if(mode==='crafting'&&(initialSkill==='smithing'||initialSkill==='tailoring'))return <ScrollView ref={craftingScrollRef} contentContainerStyle={{padding:12,gap:10,paddingBottom:32,maxWidth:660,width:'100%',alignSelf:'center'}} showsVerticalScrollIndicator={false} keyboardShouldPersistTaps="handled" showsHorizontalScrollIndicator={false}>
    <ActiveWorkshopScene state={state} nowMs={now} skillId={initialSkill}/>
    <SmithingCollection state={state} skillId={initialSkill} onQueueCommand={onCommand} initialQuery={workshopPieceId?'':initialRecipe?.name??''} preferredRecipeId={workshopPieceId?undefined:initialRecipeId} onCraft={onCraftWithFeedback} craftFeedback={craftFeedback} onProcessingStart={(id,batches)=>onCommand({type:'processing_start',args:{id,batches,batchMode:'selected'}})} onNavigate={onNavigateCraftingSource} onCraftPrerequisites={onCraftPrerequisites} onOpenForge={()=>onSelectSkill?.('forge')} equipmentView={<WorkshopV2 state={state} scope={initialSkill} initialPieceId={workshopPieceId} embedded onScreenChange={scrollCraftingTop} forge={workshopForge} onNavigate={onNavigateCraftingSource} onOpenCompanions={onSelectSkill?()=>onSelectSkill('companion'):undefined}/>} queueProps={{state,onClaim:onClaimCraft,onClaimAll:onClaimAllCrafts,onCancel:onCancelCraft,onMoveWaiting:onMoveCraftWaiting,forgeResults,onDismissForgeResults,forgeResultAction,onSetAutoSell:enabled=>onCommand({type:'gear_autosell',args:{enabled}})}}/>
  </ScrollView>;
  if(mode==='crafting'&&(initialSkill==='cooking'||initialSkill==='alchemy'))return <ScrollView contentContainerStyle={{padding:12,gap:10,paddingBottom:32,maxWidth:660,width:'100%',alignSelf:'center'}} showsVerticalScrollIndicator={false} keyboardShouldPersistTaps="handled" showsHorizontalScrollIndicator={false}>
    <SkillHero state={state} skillId={initialSkill} kind={gt('Crafting skill')}/>
    <ActiveWorkshopScene state={state} nowMs={now} skillId={initialSkill}/>
    <ConsumableWorkshop state={state} skillId={initialSkill} preferredRecipeId={initialRecipeId} onQueueCommand={onCommand} onStart={(id,batches)=>onCommand({type:initialSkill==='alchemy'?'alchemy_start':'processing_start',args:{id,batches,batchMode:'selected'}})}/>
  </ScrollView>;
  // Stats and Skills are separate destinations: the hub already offers them as
  // two buttons, so neither screen repeats that choice as a tab.
  if(initialSkill==='combat-stats')return <StatTreeScreen classId={state.character!.classId} level={combinedClassCombatSkillProgress(state.character!).level} characterLabel={state.character!.name} characterId={state.character!.id} loadoutRepository={loadoutRepository} authoritative={authoritative} onClose={onBackToHub}/>;
  if(initialSkill==='combat-abilities')return <SkillsV2PreviewScreen classId={state.character!.classId} level={combinedClassCombatSkillProgress(state.character!).level} characterLabel={state.character!.name} characterId={state.character!.id} loadoutRepository={loadoutRepository} initialTab='skills' state={state} onClose={onBackToHub}/>;
  if(!initialSkill||initialSkill==='companion-mastery')return <><SkillHub state={state} now={now} onSelect={onSelectSkill??(()=>{})} onCombat={onOpenCombat} onCharacter={onCharacter} combatV2={combatV2} onOpenCombatBuilds={onOpenCombatBuilds} onCommand={onCommand} initialMasteryInfoOpen={initialSkill==='companion-mastery'} onMasteryClosed={onBackToHub} onOpenTools={()=>setToolsScreen('all')}/>{toolsModal}</>;
  if(initialSkill==='exploration'){
    const scoutingReady=!!scoutingReview&&(scoutingReview.productionReady===true||(SCOUT_TUTORIAL_RELEASED&&SCOUTING_2_UI_CUTOVER_RELEASED))&&scoutingReview.state.character?.id===state.character?.id&&scoutingReview.state.account.longTermAccountScopeId===scoutingReview.accountId;
    if(scoutingReady&&scoutingReview)return <ScrollView contentContainerStyle={s.root} keyboardShouldPersistTaps="handled" keyboardDismissMode="on-drag" showsVerticalScrollIndicator={false} showsHorizontalScrollIndicator={false}>
      <ExplorationScoutingOnlineReview key={scoutingReview.accountId+':'+scoutingReview.state.character?.id} productionReady={scoutingReview.productionReady} state={scoutingReview.state} accountId={scoutingReview.accountId} nowMs={scoutingReview.nowMs} onGameplayRefresh={scoutingReview.onGameplayRefresh} starterTutorial={{onCommand:scoutingReview.onCommand,onOpenCombat:scoutingReview.onOpenCombat}} onInventory={onInventory}/>
    </ScrollView>;
    if(SCOUTING_2_UI_CUTOVER_RELEASED||scoutingReview||accountExplorationProgress(state))return <ScrollView contentContainerStyle={s.root} showsVerticalScrollIndicator={false} showsHorizontalScrollIndicator={false}><Text style={s.sub}>{SCOUT_ACTION_COPY[language].unavailableExploration}</Text></ScrollView>;
  }
  if(initialSkill==='exploration')return <ExplorationScreen state={state} now={now} onCommand={onCommand} onBack={onBackToHub}/>;
  const detailKind=initialSkill==='faith'?gt("Devotion skill"):(["mining","woodcutting","fishing","herbalism"] as string[]).includes(initialSkill)?gt("Gathering skill"):gt("Crafting skill");
  return <><ScrollView contentContainerStyle={s.root} keyboardShouldPersistTaps="handled" keyboardDismissMode="on-drag" showsVerticalScrollIndicator={false} showsHorizontalScrollIndicator={false}>

    {mode!=='faith'&&initialSkill!=='faith'?<SkillHero state={state} skillId={initialSkill} kind={detailKind} region={mode==='gathering'?region:undefined}/>:null}



    {goalAction?<View style={s.goalTarget}><Text style={s.goalTargetLabel}>{gt("WORKING TOWARD TARGET")}</Text><Text style={s.goalTargetName}>{contentText(language,goalAction.name)}</Text><Text style={s.sub}>{initialRecipe?gt("The recipe list is filtered to this target."):gt("The target activity is shown first in this skill.")}</Text></View>:null}
    {mode==='gathering'&&initialSkill==='herbalism'?<HerbalismMethodPanel state={state} onCommand={onCommand}/>:null}
    {(mode==='faith'||initialSkill==='faith')&&<FaithPanel state={state} onCommand={onCommand}/>}
    {mode==='crafting'&&<>{initialSkill==='enchanting'?<><GameButton title={gt('Open Forge')} tone="secondary" onPress={()=>onSelectSkill?.('forge')}/><Text style={s.sub}>{gt("Forge work reserves materials and Gold when it starts. Equipment, gem refinement and gem combining share the same crafting slots; repeatable processing uses the Active Activity timer.")}</Text></>:<Text style={s.sub}>{gt("Materials are taken from Inventory first, then Bank.")}</Text>}</>}
    {mode==='crafting'&&initialSkill==='enchanting'?<ActiveWorkshopScene state={state} nowMs={now} skillId="enchanting"/>:null}
    {mode==='crafting'&&initialSkill==='enchanting'?<EnchantingRefineryPanel state={state} onCommand={onCommand}/>:null}
    {mode!=='faith'&&initialSkill!=='faith'&&state.skills.filter(sk=>(!initialSkill||sk.skillId===initialSkill)&&(mode==='gathering'?gatheringDefs.some(g=>g.skillId===sk.skillId):RECIPES.some(r=>r.skillId===sk.skillId&&!r.noviceSetId))).map(sk=>{
      const gatheringSkill=sk.skillId as GatheringSkillId;
      return <View key={sk.skillId} style={s.group}>
        {mode==='gathering'&&<ActiveGatheringScene state={state} nowMs={now} skillId={gatheringSkill}/>}
        {mode==='gathering'&&gatheringSkillUsesTools(gatheringSkill)?<GatheringToolSwitchBar state={state} skillId={gatheringSkill} onCommand={onCommand} onManage={()=>setToolsScreen(gatheringSkill)}/>:null}
        {mode==='gathering'&&<GatheringActivityList state={state} skillId={gatheringSkill} skillLevel={sk.level} preferredActionId={initialActionId} startingGatherId={startingGatherId} onGather={startGather} onQueue={onQueueGather} onQueueCommand={onCommand} onNavigate={onNavigateCraftingSource}/>}
        {mode==='crafting'&&<CraftingRecipeBrowser state={state} skillId={sk.skillId as 'smithing'|'cooking'|'alchemy'|'tailoring'|'enchanting'} initialQuery={initialRecipe?.name??''} preferredRecipeId={initialRecipeId} onCraft={onCraftWithFeedback} craftFeedback={craftFeedback} onQueueCommand={onCommand} onAlchemyStart={(id,batches)=>onCommand({type:'alchemy_start',args:{id,batches,batchMode:'selected'}})} onProcessingStart={(id,batches)=>onCommand({type:'processing_start',args:{id,batches,batchMode:'selected'}})} onNavigate={onNavigateCraftingSource} onCraftPrerequisites={onCraftPrerequisites}/>}
      </View>;
    })}
  </ScrollView>{toolsModal}</>;
}
function makeStyles(C:ThemeColors){const equipmentColors=equipmentTheme(C);return StyleSheet.create({
    areaPicker:{flexDirection:'row',flexWrap:'wrap',gap:6,paddingVertical:3},
    areaChip:{minHeight:44,alignItems:'center',justifyContent:'center',borderRadius:8,borderWidth:1,borderColor:C.line,backgroundColor:C.panel2,paddingHorizontal:10},
    areaChipSelected:{borderColor:C.accent,backgroundColor:C.selection},
    areaChipLocked:{opacity:.72},areaChipText:{fontSize:11,color:C.muted,fontWeight:'700'},areaChipTextSelected:{color:C.text,fontWeight:'800'},root:{padding:spacing.md,gap:spacing.sm},plannerToggle:{minHeight:54,flexDirection:'row',alignItems:'center',gap:8,marginHorizontal:spacing.md,marginTop:spacing.sm,paddingHorizontal:spacing.md,borderWidth:1,borderColor:C.line,borderRadius:12,backgroundColor:C.panel},plannerTitle:{...typography.bodyStrong,color:C.text},h:{...typography.hero,color:C.text},name:{...typography.title,color:C.text},sub:{...typography.body,color:C.muted},accentWord:{color:equipmentColors.goldSoft,fontWeight:'900'},infoWord:{color:C.info,fontWeight:'900'},weather:{...typography.caption,fontWeight:'900'},pacing:{...typography.caption,color:C.info},row:{flexDirection:'row',gap:spacing.sm},actionRow:{flexDirection:'row',gap:8},queueButton:{flex:1},startButton:{flex:2},chipRow:{flexDirection:'row',flexWrap:'wrap',gap:6},modeChip:{minHeight:44,paddingHorizontal:12,justifyContent:'center',borderWidth:1,borderColor:C.line,borderRadius:99,backgroundColor:C.bg},modeChipSelected:{borderColor:equipmentColors.selectedLine,backgroundColor:equipmentColors.selected},modeChipText:{fontSize:12,color:C.muted,fontWeight:'700'},modeChipTextSelected:{color:C.text},pressed:{opacity:.76},flex:{flex:1},group:{gap:spacing.sm},output:{...typography.bodyStrong,color:C.accent},met:{...typography.caption,color:C.good},missing:{...typography.caption,color:C.warning},toolHeading:{minHeight:74,flexDirection:'row',alignItems:'center',gap:spacing.sm,paddingVertical:4}, manageHint:{...typography.caption,color:C.accent},emptyTool:{width:64,height:64,alignItems:'center',justifyContent:'center',borderWidth:1,borderColor:C.line,borderRadius:8,backgroundColor:C.stage},emptyToolCompact:{width:52,height:52},
 toolRow:{flexDirection:'row',flexWrap:'wrap',alignItems:'center',gap:spacing.sm,paddingTop:spacing.sm,borderTopWidth:1,borderTopColor:C.line},
 toolRowCompact:{flexDirection:'column',alignItems:'stretch',gap:8},
 toolRoll:{...typography.caption,color:C.good,fontWeight:'800'},
 toolTotalBreakdown:{gap:4,padding:10,backgroundColor:C.panel2,borderWidth:1,borderColor:C.line,borderRadius:9,marginBottom:4},
 toolTotalStrong:{...typography.caption,color:C.text,fontWeight:'800',flexShrink:1},
 toolCopies:{width:'100%',gap:6,paddingLeft:8,paddingBottom:8},
 toolCopyOption:{minHeight:42,flexDirection:'row',alignItems:'center',gap:8,paddingVertical:2},
 toolInfo:{flex:1,minWidth:0,flexDirection:'row',alignItems:'center',gap:spacing.sm},
 toolCopy:{flex:1,minWidth:0,gap:3},
 toolName:{...typography.bodyStrong,color:C.text,flexShrink:1},
 toolEffect:{...typography.caption,color:C.info,flexShrink:1},
 toolRequirement:{...typography.caption,color:C.muted,fontWeight:'700',flexShrink:1},
 toolActions:{width:164,flexDirection:'row',alignItems:'center',gap:8},toolActionsCompact:{width:'100%'},
  toolButton:{flex:1,minWidth:0},toolButtonCompact:{flex:1},
  toolDetailsToggle:{width:52,minHeight:48,justifyContent:'center',alignItems:'center',borderWidth:1,borderRadius:8,borderColor:C.line,backgroundColor:C.panel2},
  toolDetailsExpanded:{borderColor:C.selectionLine,backgroundColor:C.selection},sectionHeading:{flexDirection:'row',alignItems:'center',gap:spacing.sm},region:{minHeight:120,position:'relative',overflow:'hidden',flexDirection:'row',alignItems:'center',padding:spacing.md,backgroundColor:C.panel,borderWidth:1,borderColor:C.line,borderRadius:12},regionShade:{...StyleSheet.absoluteFill,backgroundColor:'rgba(4,12,18,.66)'},regionLabel:{...typography.caption,color:'#e2eee7',fontWeight:'900',letterSpacing:.8},regionName:{...typography.title,color:'#fff'},regionSub:{...typography.body,color:'#e8eee9'},goalTarget:{gap:2,padding:spacing.sm,borderLeftWidth:3,borderLeftColor:C.info,backgroundColor:C.infoSurface},goalTargetLabel:{...typography.caption,color:C.info,fontWeight:'900',letterSpacing:.8},goalTargetName:{...typography.bodyStrong,color:C.text},skillHero:{gap:6,padding:10,borderWidth:1,borderColor:C.lineStrong,borderRadius:10,backgroundColor:C.panel},skillHeroScenic:{position:'relative',overflow:'hidden',padding:10},skillRegionShade:{...StyleSheet.absoluteFill,backgroundColor:C.dark?'rgba(0,0,0,.72)':'rgba(255,255,255,.90)'},skillHeroNear:{borderColor:C.good},skillHeroTop:{flexDirection:'row',alignItems:'center',gap:spacing.sm},skillHeroTopWrap:{flexWrap:'wrap'},skillHeroKind:{...typography.caption,color:C.info,fontWeight:'900',letterSpacing:.9},skillLevelBadge:{minWidth:58,alignItems:'center',paddingHorizontal:8,paddingVertical:6,borderWidth:1,borderColor:C.lineStrong,borderRadius:10,backgroundColor:C.accentSurface},skillLevelValue:{...typography.title,color:C.accent},skillLevelLabel:{fontSize:9,color:C.muted,fontWeight:'900',letterSpacing:.8},skillProgressMeta:{flexDirection:'row',justifyContent:'space-between',gap:8},skillProgressText:{...typography.caption,color:C.muted},skillProgressTrack:{height:8,borderRadius:5,overflow:'hidden',backgroundColor:C.bg},skillProgressFill:{height:'100%',borderRadius:5,backgroundColor:C.good},skillProgressUrgent:{backgroundColor:C.accent},anticipationNear:{...typography.caption,color:C.good,fontWeight:'900',letterSpacing:.4},anticipationUrgent:{...typography.caption,color:C.accent,fontWeight:'900',letterSpacing:.4},unavailable:{...typography.body,color:C.muted,padding:spacing.md,borderWidth:1,borderColor:C.line,borderRadius:8,backgroundColor:C.panel}});}


function identityColor(C:ThemeColors,tone:SkillIdentityTone){return tone==='good'?C.good:tone==='info'?C.info:tone==='special'?C.special:tone==='warning'?C.warning:tone==='bad'?C.bad:C.accent}
function SkillHero({state,skillId,kind,region}:{state:GameState;skillId:string;kind:string;region?:typeof WORLD_ZONES[number]}){
 const {gt,gl,language}=useGameplayText();
 const C=useGameTheme(),s=useMemo(()=>makeStyles(C),[C]),skill=state.skills.find(row=>row.skillId===skillId),identity=skillIdentity(skillId as SkillId),identityAccent=identityColor(C,identity.tone);
 const title=gl(skillId);
 const {width,fontScale}=useWindowDimensions();
 const compactRegion=!!region&&(width<360||Math.max(fontScale,state.settings.textScale??1)>=1.25);
 const scenic=region?<><ZoneSceneArtwork regionId={region.id}/><View pointerEvents="none" style={s.skillRegionShade}/></>:null;
 const subtitle=region?`${region.symbol} ${region.name}`:gl(identity.descriptor);
 if(!skill)return <View style={[s.skillHero,{borderColor:identityAccent},region&&s.skillHeroScenic]}>{scenic}<View style={[s.skillHeroTop,compactRegion&&s.skillHeroTopWrap]}><ActivityArtwork id={skillId as any} size={region?40:52}/><View style={s.flex}>{!region?<Text style={[s.skillHeroKind,{color:identityAccent}]}>{gl(identity.label)} · {kind.toUpperCase()}</Text>:null}<Text accessibilityRole="header" style={s.h}>{title}</Text><Text style={s.sub}>{subtitle}</Text></View></View></View>;
 const progress=progressWithinLevel(skill.xp,skill.level),ratio=skill.level>=100?1:Math.min(1,progress.current/Math.max(1,progress.need)),anticipation=skill.level>=100?{band:'none' as const,remaining:0}:progressAnticipation(progress.current,progress.need,{nearAt:.88,urgentAt:.97});
 return <View style={[s.skillHero,{borderColor:identityAccent},anticipation.band!=='none'&&s.skillHeroNear,region&&s.skillHeroScenic]}>{scenic}<View style={[s.skillHeroTop,compactRegion&&s.skillHeroTopWrap]}><ActivityArtwork id={skillId as any} size={region?40:52}/><View style={s.flex}>{!region?<Text style={[s.skillHeroKind,{color:identityAccent}]}>{gl(identity.label)} · {kind.toUpperCase()}</Text>:null}<Text accessibilityRole="header" style={s.h}>{title}</Text><Text style={s.sub}>{subtitle} · {formatGameNumber(skill.xp,state.settings.numberMode,state.settings.language)} {unitLabel(language,'XP')}</Text></View><View style={[s.skillLevelBadge,{borderColor:identityAccent}]}><Text style={[s.skillLevelValue,{color:identityAccent}]}>{skill.level}</Text><Text style={s.skillLevelLabel}>{region?gt("Level"):gt("Level").toLocaleUpperCase(language)}</Text></View></View><View style={[s.skillProgressMeta,compactRegion&&s.skillHeroTopWrap]}><Text style={s.skillProgressText}>{skill.level>=100?gt("Mastered"):`${formatGameNumber(progress.current,state.settings.numberMode,state.settings.language)} / ${formatGameNumber(progress.need,state.settings.numberMode,state.settings.language)} ${unitLabel(language,'XP')}`}</Text><Text style={s.skillProgressText}>{skill.level>=100?100:Math.min(99,Math.floor(ratio*100))}%</Text></View><View style={s.skillProgressTrack}><View style={[s.skillProgressFill,anticipation.band==='urgent'&&s.skillProgressUrgent,{width:`${Math.max(skill.level>=100?100:3,ratio*100)}%`}]}/></View>{anticipation.band!=='none'?<Text accessibilityLiveRegion="polite" style={anticipation.band==='urgent'?s.anticipationUrgent:s.anticipationNear}>{anticipation.band==='urgent'?gt("FINAL STRETCH"):gt("ALMOST THERE")} · {gt('{xp} XP to Level {level}',{xp:formatGameNumber(Math.ceil(anticipation.remaining),state.settings.numberMode,state.settings.language),level:skill.level+1})}</Text>:null}</View>;
}

function makeHubStyles(C:ThemeColors){return StyleSheet.create({
 hub:{padding:spacing.md,gap:8,paddingBottom:spacing.xl,maxWidth:660,width:'100%',alignSelf:'center'},hubTitle:{...typography.hero,color:C.text},hubSub:{...typography.body,color:C.muted},sectionHeading:{flexDirection:'row',alignItems:'center',justifyContent:'space-between',gap:8,marginTop:4},sectionLabel:{...typography.caption,color:C.muted,fontWeight:'900',letterSpacing:.8},sectionCount:{...typography.caption,color:C.muted,fontWeight:'800'},combatOpen:{gap:6},combatTreeButton:{flex:1,minWidth:115,minHeight:44,flexDirection:'row',alignItems:'center',gap:6,padding:8,borderRadius:8,borderWidth:1,backgroundColor:C.panel2},categoryHeading:{minHeight:44,flexDirection:'row',alignItems:'center',gap:8,paddingHorizontal:10,paddingVertical:8,borderRadius:9,borderWidth:1,backgroundColor:C.panel},categoryHeadingLabel:{flex:1,minWidth:0},cardGrid:{flexDirection:'row',flexWrap:'wrap',gap:8},skillCardWide:{width:'100%',minWidth:0},navigatorLevelRow:{flexDirection:'row',alignItems:'center',justifyContent:'space-between',gap:6},skillIcon:{width:36,height:36},cardPressed:{opacity:.72},skillName:{...typography.bodyStrong,color:C.text},skillKind:{...typography.caption,color:C.info,fontWeight:'700'},skillLevel:{...typography.bodyStrong,color:C.accent},openMark:{fontSize:20,lineHeight:20,color:C.muted,fontWeight:'700'},modalBody:{gap:6,paddingTop:0,paddingBottom:2},masteryHeading:{...typography.bodyStrong,color:C.text},masteryTable:{gap:0,marginVertical:4},masteryTableRow:{flexDirection:'row',alignItems:'center',gap:6,paddingVertical:5,borderBottomWidth:StyleSheet.hairlineWidth,borderBottomColor:C.panel2},masteryName:{flex:1,minWidth:0,flexDirection:'row',alignItems:'center',gap:5},masteryNameText:{...typography.caption,color:C.text,flexShrink:1},masteryColumn:{flexBasis:0,flexGrow:.72,textAlign:'right'},masteryColumnHeading:{...typography.caption,color:C.muted},masteryCurrent:{...typography.bodyStrong,color:C.text,fontVariant:['tabular-nums']},masteryMax:{...typography.caption,color:C.muted,fontVariant:['tabular-nums']},modalTheme:{...typography.bodyStrong,color:C.accent},modalCopy:{...typography.body,color:C.muted,lineHeight:18},modalStat:{flexDirection:'row',alignItems:'center',justifyContent:'space-between',paddingTop:2},modalLabel:{...typography.caption,color:C.muted,fontWeight:'900',letterSpacing:.8},modalValue:{...typography.title,color:C.text},modalProgressTrack:{height:8,borderRadius:4,overflow:'hidden',backgroundColor:C.panel2},modalProgressFill:{height:'100%',backgroundColor:C.accent},modalProgressText:{...typography.caption,color:C.muted,lineHeight:15},skillNext:{fontSize:9,color:C.info,fontWeight:'800',letterSpacing:.25},
 navigatorHeader:{flexDirection:'row',alignItems:'center',justifyContent:'space-between',gap:8},
 navigatorTotal:{...typography.caption,color:C.accent,fontWeight:'900'},
 navigatorToolbar:{flexDirection:'row',alignItems:'center',gap:8},
 navigatorChevron:{fontSize:17,color:C.muted},
 navigatorSearch:{flex:1,minWidth:0},
 navigatorRow:{width:'48%',minWidth:138,minHeight:122,padding:10,gap:6,borderWidth:1,borderColor:C.line,borderRadius:12,backgroundColor:C.panel,justifyContent:'space-between'},
 navigatorTop:{flexDirection:'row',alignItems:'center',gap:9},
 navigatorCopy:{flex:1,minWidth:0,gap:2},
 navigatorTrailing:{alignItems:'flex-end',gap:3},
 navigatorProgress:{gap:4,alignItems:'stretch'},
 navigatorTrack:{height:6,width:'100%',backgroundColor:C.panel2,borderRadius:4,overflow:'hidden'},
 navigatorFill:{height:'100%',backgroundColor:C.good},
 navigatorHint:{...typography.caption,color:C.muted,fontSize:10,flexShrink:1},
 navigatorSection:{gap:6},
 navigatorEmpty:{padding:18,gap:10,alignItems:'center',borderColor:C.line,borderWidth:1,borderRadius:10,backgroundColor:C.panel},
 navigatorOverview:{gap:12,paddingBottom:12,paddingTop:8}
});}
const SKILL_CATEGORY_DOMAINS:Record<SkillNavigatorCategory,GameplayDomainV2>={combat:'combat',gathering:'gathering',crafting:'crafting',other:'inventory'};
const SKILL_CATEGORY_GLYPHS={combat:'skillCombat',gathering:'skillGathering',crafting:'skillCrafting',other:'skillOther'} as const;
function skillEntryDomain(entry:SkillNavigatorEntry):GameplayDomainV2{return entry.id==='exploration'?'gathering':entry.id==='faith'?'magic':entry.route==='companion-mastery'||entry.route==='sanctuary'?'companions':SKILL_CATEGORY_DOMAINS[entry.category];}

function SkillHub({state,now,onSelect,onCombat,onCharacter,combatV2,onOpenCombatBuilds,onCommand,initialMasteryInfoOpen=false,onMasteryClosed,onOpenTools}:{onOpenTools?:()=>void;state:GameState;now:number;onSelect:(id:string)=>void;onCombat?:()=>void;onCharacter?:()=>void;combatV2?:CombatSkillHubV2Host;onOpenCombatBuilds?:(initialTab?:string)=>void;onCommand:(command:import('../core/game-commands').GameCommand)=>Promise<void>;initialMasteryInfoOpen?:boolean;onMasteryClosed?:()=>void}){
 const {gt,gl,language}=useGameplayText();
 const a=(source:string,params?:Record<string,string|number>)=>accountText(language,source,params);
 const n=(key:Parameters<typeof skillNavigatorText>[1])=>skillNavigatorText(language,key);
 const C=useGameTheme(),hubStyles=useMemo(()=>makeHubStyles(C),[C]);
 const {width,fontScale}=useWindowDimensions();
 const stackCards=width<350||fontScale>=1.25||state.settings.textScale>=1.25||(language==='de'&&width<=380);
 const [classSkillId,setClassSkillId]=useState<string>();
 const [disciplinesOpen,setDisciplinesOpen]=useState(false);
 const [overviewSkillId,setOverviewSkillId]=useState<string|null>(null);
 const [collapsedGroups,setCollapsedGroups]=useState<Partial<Record<SkillNavigatorCategory,boolean>>>({});
 const [searchQuery,setSearchQuery]=useState('');
 const forceGroupsOpen=searchQuery.trim().length>0;
 const [trainingInfoOpen,setTrainingInfoOpen]=useState(false);
 const [masteryInfoOpen,setMasteryInfoOpen]=useState(initialMasteryInfoOpen);
 const closeMasteryInfo=()=>{setMasteryInfoOpen(false);if(initialMasteryInfoOpen)onMasteryClosed?.();};
 const mastery=companionMasteryProgress(state.account.companionMasteryXp),masteryBonuses=companionMasteryBonuses(state.account.companionMasteryXp);
 const masteryMaxBonuses=companionMasteryBonuses(COMPANION_MASTERY_MAX_XP);
 const mt=(key:Parameters<typeof companionMasteryModalText>[1])=>companionMasteryModalText(language,key);
 const masteryRows=[{key:'hp',icon:'health',current:masteryBonuses.statPct,max:masteryMaxBonuses.statPct},{key:'attack',icon:'attack',current:masteryBonuses.statPct,max:masteryMaxBonuses.statPct},{key:'defense',icon:'defense',current:masteryBonuses.statPct,max:masteryMaxBonuses.statPct},{key:'xp',icon:null,current:masteryBonuses.companionXpPct,max:masteryMaxBonuses.companionXpPct},{key:'assist',icon:null,current:masteryBonuses.assistPct,max:masteryMaxBonuses.assistPct}] as const;
 const masteryPercent=(value:number,decimals:number)=>germanPercentSpacing(language,'+'+(value*100).toLocaleString(language,{minimumFractionDigits:decimals,maximumFractionDigits:decimals})+'%');
 const facilityLevel=Math.max(0,Math.min(3,state.account.companionSanctuary?.trainingGroundLevel??0));
 const facilityXpPerDay=COMPANION_SANCTUARY_TRAINING_XP_PER_DAY[facilityLevel];
 const facilityCost=companionSanctuaryUpgradeCost(state,'trainingGround');
 const lastTraining=state.account.companionSanctuary?.lastTrainingClaimAtMs;
 const trainingDaysReady=facilityLevel>0&&typeof lastTraining==='number'?Math.min(7,Math.floor(Math.max(0,now-lastTraining)/86400000)):0;
 const idleCompanions=(state.account.unlockedCombatCompanionIds??[]).filter(id=>{if(!state.account.combatCompanionProgress?.[id])return false;try{assertCompanionIdle(state,id);return true;}catch{return false;}});
 const trainingClaimReady=trainingDaysReady>0&&idleCompanions.length>0;
 const trainingCostOwned=(id:string)=>(state.account.companionMaterials?.[id]??0)+state.inventory.stacks.filter(item=>item.itemId===id).reduce((sum,item)=>sum+Math.max(0,item.quantity),0)+state.bank.stacks.filter(item=>item.itemId===id).reduce((sum,item)=>sum+Math.max(0,item.quantity),0);
 const trainingUpgradeReady=!!facilityCost&&(state.character?.gold??0)>=facilityCost.gold&&(state.account.companionEssence??0)>=facilityCost.companionEssence&&(!facilityCost.materialId||trainingCostOwned(facilityCost.materialId)>=facilityCost.materialQuantity);
 const classRows=!combatV2&&state.character?characterClassSkills(state.character):[];
 const combinedCombat=combatV2?projectCombatSkillHubV2(combatV2,state.character):null;
 const combinedClassCombat=!combatV2&&state.character?combinedClassCombatSkillProgress(state.character):null;

 // Only XP-bearing professions and the two existing class disciplines appear as
 // trainable skills. Selectable 2.0 abilities/talents remain in Character → Builds.
 // Adding a new profession needs no redesign: unknown profession ids use 'other'.
 const combatRows:SkillNavigatorEntry[]=combatV2?[{id:'class-combat-v2',name:n('Class Mastery'),subtitle:[gl('Combat'),n('Stats'),n('Abilities')].join(' · '),category:'combat',route:'combat',level:combinedCombat?.progress.level}]:[
  // The Combat skill card itself opens Combat; there is no separate Combat tile.
  ...(combinedClassCombat?[{id:'class-combat',name:n('Combat skill'),subtitle:n('Class disciplines'),
   level:combinedClassCombat.level,xp:combinedClassCombat.xp,category:'combat' as const,route:'combat-skill' as const}]:[])
 ];
 const professionRows:SkillNavigatorEntry[]=projectExplorationSkillRows(state).map(row=>{
  const category=skillNavigatorCategoryFor(row.skillId);
  return {id:row.skillId,name:row.skillId==='forge'?gt('Forge'):gl(row.skillId),level:row.level,xp:row.xp,
   subtitle:row.skillId==='faith'?gl('devotion'):row.skillId==='exploration'?(accountExplorationProgress(state)?scoutingReviewText(language,'Account-wide skill'):gl('adventure skill')):category==='other'?n('Other'):gl(category==='crafting'?'crafting':'gathering'),
   category,route:skillNavigatorRouteFor(row.skillId)};
 });
 const companionRows:SkillNavigatorEntry[]=[
  {id:'companion-mastery',name:gl('Companion Mastery'),subtitle:n('Account-wide companion skill'),category:'other',route:'companion-mastery',level:mastery.level,xp:mastery.xp}
 ];
 const allEntries=[...combatRows,...professionRows,...companionRows];
 const categoryLabels:Record<SkillNavigatorCategory,string>={
  combat:gl('Combat'),gathering:gl('Gathering'),crafting:gl('Crafting'),other:n('Other')
 };
 const groups=SKILL_NAVIGATOR_CATEGORIES.map(id=>({
  id,label:categoryLabels[id],rows:filterSkillNavigatorEntries(allEntries,id,searchQuery,language)
 })).filter(group=>group.rows.length>0);
 const visibleCount=groups.reduce((sum,group)=>sum+group.rows.length,0);
 const overviewSkill=allEntries.find(entry=>entry.id===overviewSkillId&&entry.route==='overview');
 const overviewProgress=overviewSkill?.xp!==undefined?progressWithinLevel(overviewSkill.xp,overviewSkill.level??1):undefined;
 const openEntry=(entry:SkillNavigatorEntry)=>{
  switch(entry.route){
   case 'combat':onCombat?.();break;
   case 'combat-skill':setDisciplinesOpen(true);break;
   case 'discipline':setClassSkillId(entry.id.slice('class:'.length));break;
   case 'companion-mastery':setMasteryInfoOpen(true);break;
   case 'sanctuary':setTrainingInfoOpen(true);break;
   case 'overview':setOverviewSkillId(entry.id);break;
   default:onSelect(entry.id);
  }
 };
 const categoryAccent=(id:SkillNavigatorCategory)=>gameplayAccentV2(C,SKILL_CATEGORY_DOMAINS[id]);
 const renderEntry=(entry:SkillNavigatorEntry)=>{
  const accent=gameplayAccentV2(C,skillEntryDomain(entry));
  // One Combat skill row: the combined class-discipline level with its XP bar,
  // then a Stats button (stat tree) and a Skills button (abilities tree).
  if(entry.route==='combat-skill'&&combinedClassCombat){
   const value=combinedClassCombat;
   const tabs=[{label:n('Stats'),glyph:'roadmapRefinement' as const,domain:'magic' as const,open:()=>onSelect('combat-stats')},{label:n('Skills'),glyph:'roadmapGuildPvp' as const,domain:'combat' as const,open:()=>onSelect('combat-abilities')}];
   return <View key={entry.id} testID="skill-class-combat" style={[hubStyles.navigatorRow,hubStyles.skillCardWide,{borderLeftColor:accent,borderLeftWidth:2}]}>
    <Pressable accessibilityRole="button" testID="skill-combat-open" accessibilityLabel={gt('Open Combat')} accessibilityState={{disabled:!onCombat}} disabled={!onCombat} onPress={()=>onCombat?.()} style={({pressed})=>[hubStyles.combatOpen,pressed&&{opacity:.72}]}>
    <View style={hubStyles.navigatorTop}><LineworkIcon name="mastery" size={36} tint={accent}/><View style={hubStyles.navigatorCopy}><Text style={hubStyles.skillName}>{n('Combat skill')}</Text><Text style={[hubStyles.skillKind,{color:accent}]}>{gt('Level {value}',{value:value.level})} · {gt('Fight & train')}</Text></View><Text style={hubStyles.openMark}>›</Text></View>
    <View style={hubStyles.navigatorProgress}>
     <View accessibilityRole="progressbar" accessibilityLabel={n('Combat skill')} accessibilityValue={{min:0,max:100,now:Math.floor(value.ratio*100)}} style={hubStyles.navigatorTrack}><View style={[hubStyles.navigatorFill,{backgroundColor:accent,width:`${Math.max(3,value.ratio*100)}%`}]}/></View>
     <Text numberOfLines={language==='de'?undefined:1} style={hubStyles.navigatorHint}>{value.maxed?gt('Mastered'):gt('{current} / {need} XP to next level',{current:value.current.toLocaleString(language),need:value.need.toLocaleString(language)})}</Text>
     <Text numberOfLines={language==='de'?undefined:2} style={hubStyles.navigatorHint}>{n('Your class disciplines share this level')}</Text>
    </View>
    </Pressable>
    <View style={[hubStyles.cardGrid,stackCards&&{flexDirection:'column'}]}>{tabs.map(tab=>{const tint=gameplayAccentV2(C,tab.domain),disabled=!tab.open;return <Pressable key={tab.domain} accessibilityRole="tab" accessibilityLabel={tab.label} accessibilityState={{disabled}} disabled={disabled} onPress={()=>tab.open?.()} style={({pressed})=>[hubStyles.combatTreeButton,{borderColor:tint,opacity:disabled?.5:pressed?.72:1}]}><LineworkIcon name={tab.glyph} size={22} tint={tint}/><Text style={[hubStyles.skillName,{flex:1,color:tint}]}>{tab.label}</Text><Text style={hubStyles.openMark}>›</Text></Pressable>})}</View>
   </View>;
  }
  if(entry.id==='class-combat-v2'&&combatV2){
   const value=combinedCombat?.progress,scope=combinedCombat?.scope;
   const actions=[{label:n('Stats'),glyph:'roadmapRefinement' as const,domain:'magic' as const,open:combatV2.onOpenStats},{label:n('Abilities'),glyph:'roadmapGuildPvp' as const,domain:'combat' as const,open:combatV2.onOpenAbilities}];
   return <View key={entry.id} testID="skill-class-combat-v2" style={[hubStyles.navigatorRow,hubStyles.skillCardWide,{borderLeftColor:accent,borderLeftWidth:2}]}
    ><Pressable accessibilityRole="button" testID="skill-combat-open" accessibilityLabel={gt('Open Combat')} accessibilityState={{disabled:!onCombat}} disabled={!onCombat} onPress={()=>onCombat?.()} style={({pressed})=>[hubStyles.combatOpen,pressed&&{opacity:.72}]}><View style={hubStyles.navigatorTop}><LineworkIcon name="mastery" size={36} tint={accent}/><View style={hubStyles.navigatorCopy}><Text style={hubStyles.skillName}>{n('Class Mastery')}</Text><Text style={hubStyles.skillKind}>{value?gt('Level {value}',{value:value.level}):n('Combat progress unavailable')}</Text></View><Text style={hubStyles.openMark}>›</Text></View>
    {value?<View style={hubStyles.navigatorProgress}><View accessibilityRole="progressbar" accessibilityLabel={n('Class Mastery')} accessibilityValue={{min:0,max:100,now:Math.floor(value.ratio*100)}} style={hubStyles.navigatorTrack}><View style={[hubStyles.navigatorFill,{backgroundColor:accent,width:`${value.ratio*100}%`}]}/></View><Text style={hubStyles.navigatorHint}>{value.maxed?gt('Mastered'):gt('{current} / {need} XP to next level',{current:Math.floor(value.current).toLocaleString(language),need:value.need.toLocaleString(language)})}</Text></View>:null}</Pressable>
    <View style={[hubStyles.cardGrid,stackCards&&{flexDirection:'column'}]}>{actions.map(action=>{const tint=gameplayAccentV2(C,action.domain),disabled=!scope||!action.open;return <Pressable key={action.domain} accessibilityRole="button" accessibilityLabel={action.label} accessibilityState={{disabled}} disabled={disabled} onPress={()=>{if(scope)action.open?.(scope)}} style={({pressed})=>[hubStyles.combatTreeButton,{borderColor:tint,opacity:disabled ? .5 : pressed ? .72 : 1}]}><LineworkIcon name={action.glyph} size={22} tint={tint}/><Text style={[hubStyles.skillName,{flex:1,color:tint}]}>{action.label}</Text><Text style={hubStyles.openMark}>›</Text></Pressable>})}</View>
   </View>;
  }
  const isSanctuary=entry.route==='sanctuary',isMastery=entry.route==='companion-mastery',isDiscipline=entry.route==='discipline';
  const level=entry.level??0;
  const p=isMastery?{current:mastery.current,need:mastery.need}:entry.xp===undefined?undefined:isDiscipline?classCombatSkillProgressWithinLevel(entry.xp,level):entry.id==='exploration'?explorationSkillProgressWithinLevel(state):progressWithinLevel(entry.xp,level);
  const ratio=isSanctuary?Math.min(1,level/3):level>=100?1:p?Math.min(1,p.current/Math.max(1,p.need)):0;
  const anticipation=p&&level<100?progressAnticipation(p.current,p.need,{nearAt:.92,urgentAt:.98}):undefined;
  const skillRow=entry.route==='skill'?state.skills.find(row=>row.skillId===entry.id):undefined;
  const milestone=skillRow?skillMilestoneOverview(state,skillRow.skillId):undefined;
  const icon=entry.route==='companion-mastery'||isSanctuary?uiIcons.companions:isDiscipline?classSkillIcon(entry.id.slice('class:'.length)):entry.route==='overview'?uiIcons.skills:null;
  const disabled=entry.route==='combat'&&!onCombat;
  return <Pressable key={entry.id} accessibilityRole="button" testID={'skill-'+entry.id}
   accessibilityLabel={entry.route==='combat'?gt('Open Combat'):gt('{name}, {kind}, level {level}',{name:entry.name,kind:entry.subtitle,level})}
   accessibilityHint={entry.route==='combat'?gt('Choose an enemy and set your combat skill XP split'):gt('Open {name} information',{name:entry.name})}
   accessibilityState={{disabled}} disabled={disabled} onPress={()=>openEntry(entry)}
   style={({pressed})=>[hubStyles.navigatorRow,{borderLeftColor:accent,borderLeftWidth:2},stackCards&&hubStyles.skillCardWide,pressed&&hubStyles.cardPressed,disabled&&{opacity:.45}]}>
    <View style={hubStyles.navigatorTop}>
     {icon?<Image source={icon} resizeMode="contain" style={hubStyles.skillIcon}/>:<ActivityArtwork id={entry.id as any} size={36}/>}
     <View style={hubStyles.navigatorCopy}>
      <Text numberOfLines={language==='de'?undefined:2} style={hubStyles.skillName}>{contentText(language,entry.name)}</Text>
      <Text numberOfLines={language==='de'?undefined:stackCards?2:1} style={[hubStyles.skillKind,{color:accent}]}>{contentText(language,entry.subtitle)}</Text>
     </View>
    </View>
    <View style={hubStyles.navigatorLevelRow}>
     {entry.route!=='combat'?<Text style={hubStyles.skillLevel}>{isSanctuary?gt('Facility Lv {level}/3',{level}):gt('Level {value}',{value:level})}</Text>:<Text style={hubStyles.skillLevel}>{gt('Combat')}</Text>}
     <Text style={hubStyles.openMark}>›</Text>
    </View>
    {entry.route!=='combat'?<View style={hubStyles.navigatorProgress}>
     <View style={hubStyles.navigatorTrack}><View style={[hubStyles.navigatorFill,{backgroundColor:accent,width:(Math.max(isSanctuary?0:level>=100?100:3,ratio*100))+'%'}]}/></View>
     <Text numberOfLines={language==='de'?undefined:1} style={hubStyles.navigatorHint}>{isSanctuary?gt('{xp} XP/day per idle companion',{xp:facilityXpPerDay}):level>=100?gt('Mastered'):p?anticipation?.band==='urgent'?gt('{xp} XP left',{xp:Math.ceil(anticipation.remaining).toLocaleString(language)}):gt('{percent}% to next',{percent:Math.min(99,Math.floor(ratio*100))}):''}</Text>
    </View>:null}
    {milestone?.nextLevel&&milestone.next[0]?<Text numberOfLines={language==='de'?undefined:1} style={hubStyles.skillNext}>{gt('NEXT LV {level} · {title}',{level:milestone.nextLevel,title:gl(milestone.next[0].title)})}</Text>:null}
   </Pressable>;
 };
 const tracked=[...state.skills,...(combinedClassCombat?[{level:combinedClassCombat.level}]:[]),{level:mastery.level},...(combinedCombat?[{level:combinedCombat.progress.level}]:[])],total=tracked.reduce((sum,row)=>sum+row.level,0);
 const selectedDefinition=!combatV2&&state.character&&classSkillId?classSkillsFor(state.character.classId).find(definition=>definition.id===classSkillId):undefined;
 const selectedRow=classRows.find(row=>row.skillId===classSkillId);
 const selectedProgress=selectedRow?classCombatSkillProgressWithinLevel(selectedRow.xp,selectedRow.level):undefined;
 const selectedBonuses=state.character&&classSkillId?classSkillBonuses(state.character,classSkillId):[];
 return <><ScrollView contentContainerStyle={hubStyles.hub} showsVerticalScrollIndicator={false} showsHorizontalScrollIndicator={false} keyboardShouldPersistTaps="handled">
  <View style={hubStyles.navigatorHeader}><Text accessibilityRole="header" style={hubStyles.hubTitle}>{gt('Skills')}</Text><Text style={hubStyles.navigatorTotal}>{gt('SKILL TOTAL')} {combatV2&&!combinedCombat?'—':total.toLocaleString(language)}</Text></View>
  <View style={hubStyles.navigatorToolbar}>
   <SearchField style={hubStyles.navigatorSearch} value={searchQuery} onChangeText={setSearchQuery}
    placeholder={sharedText(language,'Search')} accessibilityLabel={sharedText(language,'Search')}/>
   {onOpenTools?<GameButton compact tone="secondary" testID="open-gathering-tools" title={gt('Gathering Tools')} onPress={onOpenTools}/>:null}
  </View>
  {visibleCount?<View style={hubStyles.navigatorSection}>
   {groups.map(group=>{
    const expanded=forceGroupsOpen||!collapsedGroups[group.id],accent=categoryAccent(group.id);
    return <View key={group.id} style={hubStyles.navigatorSection}>
    <Pressable accessibilityRole="button" accessibilityLabel={group.label} accessibilityState={{expanded,disabled:forceGroupsOpen}} disabled={forceGroupsOpen}
     onPress={()=>setCollapsedGroups(previous=>({...previous,[group.id]:!previous[group.id]}))}
     style={({pressed})=>[hubStyles.categoryHeading,{borderColor:accent},pressed&&hubStyles.cardPressed]}>
     <LineworkIcon name={SKILL_CATEGORY_GLYPHS[group.id]} size={19} tint={accent}/>
     <Text style={[hubStyles.sectionLabel,hubStyles.categoryHeadingLabel,{color:accent}]}>{group.label.toLocaleUpperCase(language)}</Text>
     <Text style={hubStyles.sectionCount}>{group.rows.length}</Text>
     {!forceGroupsOpen?<Text accessible={false} style={[hubStyles.navigatorChevron,{color:accent}]}>{expanded?'⌃':'⌄'}</Text>:null}
    </Pressable>
    {expanded?<View style={hubStyles.cardGrid}>{group.rows.map(renderEntry)}</View>:null}
   </View>})}
  </View>:<View style={hubStyles.navigatorEmpty}><Text style={hubStyles.hubSub}>{n('No matching skills')}</Text>
   <GameButton compact title={sharedText(language,'Clear search')} tone="secondary" onPress={()=>setSearchQuery('')}/>
  </View>}
 </ScrollView>
 <GameModalSurface visible={!!overviewSkill} presentation="dialog" reduceMotion={state.settings.reduceMotion} onClose={()=>setOverviewSkillId(null)}>
  <GameModalHeader domain="crafting" eyebrow={n('Skill overview').toLocaleUpperCase(language)} title={contentText(language,overviewSkill?.name??gt('Skills'))} onClose={()=>setOverviewSkillId(null)}/>
  {overviewSkill?<View style={hubStyles.navigatorOverview}>
   <Text style={hubStyles.modalTheme}>{gt('Level {value}',{value:overviewSkill.level??1})}</Text>
   {overviewProgress&&overviewSkill.level!==undefined?<View style={hubStyles.navigatorSection}>
    <View style={hubStyles.navigatorTrack}><View style={[hubStyles.navigatorFill,{width:`${Math.min(100,(overviewSkill.level>=100?1:overviewProgress.current/Math.max(1,overviewProgress.need))*100)}%`}]}/></View>
    <Text style={hubStyles.modalProgressText}>{overviewSkill.level>=100?gt('Mastered'):gt('{current} / {need} XP to next level',{current:overviewProgress.current.toLocaleString(language),need:overviewProgress.need.toLocaleString(language)})}</Text>
   </View>:null}
   <Text style={hubStyles.modalCopy}>{n('This skill has no dedicated activity screen. Its earned XP and levels are still tracked.')}</Text>
  </View>:null}
 </GameModalSurface>
  <GameModalSurface visible={masteryInfoOpen} presentation="dialog" onClose={closeMasteryInfo}>
 <GameModalHeader domain="companions" eyebrow={mt('eyebrow')} title={a('Companion Mastery')} onClose={closeMasteryInfo}/>
 <ScrollView showsVerticalScrollIndicator={false} showsHorizontalScrollIndicator={false} style={{flexShrink:1}} contentContainerStyle={hubStyles.modalBody}>
  <Text style={hubStyles.modalCopy}>{mt('intro')}</Text>
  <View style={hubStyles.modalStat}><Text style={hubStyles.masteryHeading}>{mt('level')}</Text><Text style={hubStyles.modalValue}>{mastery.level}/100</Text></View>
  <View style={hubStyles.modalProgressTrack}><View style={[hubStyles.modalProgressFill,{width:(mastery.need?Math.min(100,100*mastery.current/mastery.need):100)+'%'}]}/></View>
  <Text style={hubStyles.modalProgressText}>{mastery.need?a('{current} / {need} XP to next level',{current:mastery.current.toLocaleString(language),need:mastery.need.toLocaleString(language)}):a('Mastery reached · all bonuses unlocked')}</Text>
  <View style={hubStyles.masteryTable}>
   <View style={hubStyles.masteryTableRow}><Text style={[hubStyles.masteryHeading,hubStyles.masteryName]}>{mt('bonus')}</Text><Text style={[hubStyles.masteryColumn,hubStyles.masteryColumnHeading]}>{mt('current')}</Text><Text style={[hubStyles.masteryColumn,hubStyles.masteryColumnHeading]}>{mt('max')}</Text></View>
   {masteryRows.map(row=><View key={row.key} style={hubStyles.masteryTableRow}>
    <View style={hubStyles.masteryName}>{row.icon?<StatIcon kind={row.icon} size={17}/>:<Image source={row.key==='xp'?uiIcons.training:uiIcons.companions} style={{width:17,height:17}} resizeMode="contain"/>}<Text style={hubStyles.masteryNameText}>{mt(row.key)}</Text></View>
    <Text style={[hubStyles.masteryColumn,hubStyles.masteryCurrent]}>{masteryPercent(row.current,2)}</Text>
    <Text style={[hubStyles.masteryColumn,hubStyles.masteryMax]}>{masteryPercent(row.max,0)}</Text>
   </View>)}
  </View>
  <Text style={hubStyles.modalTheme}>{a("How to earn Mastery XP")}</Text>
  <Text style={hubStyles.modalCopy}>• {mt('missions')}</Text>
  <Text style={hubStyles.modalCopy}>• {mt('training')}</Text>
  <Text style={hubStyles.modalProgressText}>{mt('note')}</Text>
 </ScrollView>
 </GameModalSurface><GameModalSurface visible={trainingInfoOpen} presentation="dialog" onClose={()=>setTrainingInfoOpen(false)}>
 <GameModalHeader domain="crafting" eyebrow={a('SANCTUARY FACILITY')} title={a('Companion Training')} onClose={()=>setTrainingInfoOpen(false)}/>
 <ScrollView showsVerticalScrollIndicator={false} showsHorizontalScrollIndicator={false} style={{flexShrink:1}} contentContainerStyle={hubStyles.modalBody}>
  <Text style={hubStyles.modalCopy}>{a("The Training Ground is a Sanctuary upgrade, not a separate XP-based skill. Upgrade it to gain more Companion XP from each daily training claim.")}</Text>
  <View style={hubStyles.modalStat}><Text style={hubStyles.modalLabel}>{a("TRAINING GROUND")}</Text><Text style={hubStyles.modalValue}>{facilityLevel}/3</Text></View>
  <View style={hubStyles.modalStat}><Text style={hubStyles.modalLabel}>{a("XP PER ELIGIBLE COMPANION / DAY")}</Text><Text style={hubStyles.modalValue}>{facilityXpPerDay}</Text></View>
  <View style={hubStyles.modalStat}><Text style={hubStyles.modalLabel}>{a("DAYS READY TO CLAIM")}</Text><Text style={hubStyles.modalValue}>{trainingDaysReady}/7</Text></View>
  <View style={hubStyles.modalStat}><Text style={hubStyles.modalLabel}>{a("ELIGIBLE COMPANIONS")}</Text><Text style={hubStyles.modalValue}>{idleCompanions.length}</Text></View>
  <Text style={hubStyles.modalCopy}>{mt('trainingEligibility')}</Text>
  {facilityCost?<><Text style={hubStyles.modalTheme}>{a("Next Training Ground upgrade")}</Text>
   <Text style={hubStyles.modalCopy}>{facilityCost.gold.toLocaleString(language)} {gl('Gold')} · {facilityCost.companionEssence.toLocaleString(language)} {gl('Companion Essence')}{facilityCost.materialId?' · '+facilityCost.materialQuantity+' '+localizedItemName(language,facilityCost.materialId):''}</Text>
   <Text style={hubStyles.modalCopy}>{a('Next level: {amount} XP/day · {status}',{amount:COMPANION_SANCTUARY_TRAINING_XP_PER_DAY[Math.min(3,facilityLevel+1)],status:a(trainingUpgradeReady?'Materials ready':'Collect the listed materials first')})}</Text>
   <GameButton title={a('Upgrade Training Ground')} disabled={!trainingUpgradeReady} onPress={()=>onCommand({type:'companion_upgrade',args:{id:'trainingGround'}})}/>
  </>:<Text style={hubStyles.modalTheme}>{a(facilityLevel===3?'Training Ground fully upgraded':'Build a Training Ground in your Sanctuary')}</Text>}
  <View style={hubStyles.modalStat}><Text style={hubStyles.modalLabel}>{a("READY XP PER COMPANION")}</Text><Text style={hubStyles.modalValue}>{trainingDaysReady*facilityXpPerDay}</Text></View>
  <GameButton title={a('Claim Companion Training')} disabled={!trainingClaimReady} onPress={()=>onCommand({type:'companion_training'})}/>
  <GameButton tone="secondary" title={a('Open Companions & Sanctuary')} onPress={()=>{setTrainingInfoOpen(false);onSelect('companion');}}/>
  <Text style={hubStyles.modalCopy}>{a("Individual companions become stronger through leveling, Bond, Ascension and abilities. This facility supports their XP growth; it does not directly increase combat stats.")}</Text>
 </ScrollView>
 </GameModalSurface><GameModalSurface visible={disciplinesOpen} presentation="dialog" reduceMotion={state.settings.reduceMotion} onClose={()=>setDisciplinesOpen(false)}>
 <GameModalHeader domain="combat" eyebrow={n('Combat skill').toLocaleUpperCase(language)} title={n('Class disciplines')} onClose={()=>setDisciplinesOpen(false)}/>
 <ScrollView showsVerticalScrollIndicator={false} showsHorizontalScrollIndicator={false} style={{flexShrink:1}} contentContainerStyle={hubStyles.modalBody}>
  <Text style={hubStyles.modalCopy}>{gt("A class specialization that improves your combat performance. Class skill XP is earned through combat using the split selected on the Combat screen.")}</Text>
  {classRows.map((row,index)=>{
   const definition=classSkillsFor(state.character!.classId)[index];
   const name=definition?contentText(language,definition.name):row.skillId;
   const progress=classCombatSkillProgressWithinLevel(row.xp,row.level);
   return <Pressable key={row.skillId} accessibilityRole="button" testID={'class-discipline-'+row.skillId}
    accessibilityLabel={gt('{name}, {kind}, level {level}',{name,kind:gt('Combat skill'),level:row.level})}
    accessibilityHint={gt('Open {name} information',{name})}
    onPress={()=>{setDisciplinesOpen(false);setClassSkillId(row.skillId);}}
    style={({pressed})=>[hubStyles.navigatorRow,hubStyles.skillCardWide,pressed&&hubStyles.cardPressed]}>
    <View style={hubStyles.navigatorTop}><Image accessible={false} source={classSkillIcon(row.skillId)} resizeMode="contain" style={hubStyles.skillIcon}/><View style={hubStyles.navigatorCopy}><Text style={hubStyles.skillName}>{name}</Text><Text style={hubStyles.skillKind}>{gt('Level {value}',{value:row.level})}</Text></View><Text style={hubStyles.openMark}>›</Text></View>
    <View style={hubStyles.navigatorProgress}><View style={hubStyles.navigatorTrack}><View style={[hubStyles.navigatorFill,{width:`${Math.min(100,row.level>=100?100:progress.current/Math.max(1,progress.need)*100)}%`}]}/></View><Text numberOfLines={language==='de'?undefined:1} style={hubStyles.navigatorHint}>{row.level>=100?gt('Mastered'):gt('{current} / {need} XP to next level',{current:progress.current.toLocaleString(language),need:progress.need.toLocaleString(language)})}</Text></View>
   </Pressable>;
  })}
 </ScrollView>
</GameModalSurface>
<GameModalSurface visible={!!selectedDefinition} presentation="dialog" onClose={()=>setClassSkillId(undefined)}>{selectedDefinition&&selectedRow&&selectedProgress?<><GameModalHeader domain="combat" eyebrow={gt("Combat skill").toLocaleUpperCase(language)} title={contentText(language,selectedDefinition.name)} onClose={()=>setClassSkillId(undefined)}/><ScrollView showsVerticalScrollIndicator={false} showsHorizontalScrollIndicator={false} style={{flexShrink:1}} contentContainerStyle={hubStyles.modalBody}><Image accessible={false} source={classSkillIcon(selectedDefinition.id)} resizeMode="contain" style={{width:64,height:64,alignSelf:'center'}}/><Text style={hubStyles.modalTheme}>{selectedBonuses.map(bonus=>gl(bonus.label)).join(' · ')}</Text><Text style={hubStyles.modalCopy}>{gt("A class specialization that improves your combat performance. Class skill XP is earned through combat using the split selected on the Combat screen.")}</Text>{selectedBonuses.map(bonus=><View key={bonus.stat} style={hubStyles.modalStat}><View style={{flex:1,minWidth:0}}><Text style={hubStyles.modalLabel}>{gl(bonus.label)}</Text><Text style={hubStyles.modalProgressText}>{gt("AT LEVEL 100:")} {germanPercentSpacing(language,classSkillBonusLabel(bonus.maxPercent))}</Text></View><Text style={hubStyles.modalValue}>{germanPercentSpacing(language,classSkillBonusLabel(bonus.currentPercent))}</Text></View>)}<View style={hubStyles.modalStat}><Text style={hubStyles.modalLabel}>{gt("CURRENT LEVEL")}</Text><Text style={hubStyles.modalValue}>{selectedRow.level}</Text></View><View style={hubStyles.modalProgressTrack}><View style={[hubStyles.modalProgressFill,{width:`${Math.min(100,selectedRow.level>=100?100:selectedProgress.current/Math.max(1,selectedProgress.need)*100)}%`}]}/></View><Text style={hubStyles.modalProgressText}>{selectedRow.level>=100?gt("Mastered"):gt('{current} / {need} XP to next level',{current:selectedProgress.current.toLocaleString(language),need:selectedProgress.need.toLocaleString(language)})}</Text></ScrollView></>:null}</GameModalSurface></>;
}
