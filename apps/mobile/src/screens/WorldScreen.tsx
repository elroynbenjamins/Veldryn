import {useEffect,useMemo,useState} from 'react';
import {Pressable,ScrollView,StyleSheet,Text,View} from 'react-native';
import {useGameLanguage} from '../i18n/GameLanguageProvider';
import {progressionText} from '../i18n/progression';
import type {GameState} from '../core/types';
import {currentRegionId} from '../core/combat-region';
import {SUNSCAR_CHAPTER_IDS,FROSTMARCH_CHAPTER_IDS} from '../content/world-chapters';
import {ContextualTravelCard} from '../components/ContextualTravelCard';
import type {WorkingTowardDestination} from '../core/working-toward';
import {WorldChapterNavigator} from '../components/WorldChapterNavigator';
import {RegionalCombatPanel} from '../components/RegionalCombatPanel';
import {RegionalJournalPanel} from '../components/RegionalJournalPanel';
import {RegionalStoryLeadsPanel} from '../components/RegionalStoryLeadsPanel';
import {frostmarchProgressFromState,type RegionProgressV21} from '../core/region-content-v21';
import {loadActiveFrostmarchContentVersionV21,loadFrostmarchProgressV21} from '../online/regional-content-v21';
import {useGameTheme} from '../theme/ThemeContext';
import {gameplayAccentV2} from '../theme/gameplay-identity-v2';
import {LineworkIcon} from '../components/LineworkIcon';
import {ExplorationScoutingOnlineReview} from '../components/ExplorationScoutingOnlineReview';
import {SCOUT_TUTORIAL_RELEASED} from '../core/exploration-scouting-tutorial-review';
import {starterHandoffReview} from '../core/starter-companion-handoff-review';
import {accountExplorationProgress} from '../core/account-exploration-progress';
import {SCOUT_ACTION_COPY} from '../i18n/scouting-actions-review';
import {SCOUTING_2_UI_CUTOVER_RELEASED} from '../core/exploration-scouting-cutover-ui-review';
import type {GameCommand} from '../core/game-commands';
import {scoutingReviewText} from '../i18n/exploration-scouting-review';
import {radii,spacing,typography,type ThemeColors} from '../theme/theme';

type Props={
  state:GameState;
  onTravel:(regionId:string)=>void;
  onOpenCombat:(zoneId?:string)=>void;
  onOpenSkills:()=>void;
  onOpenDungeon:()=>void;
  onRegionalRewardsChanged?:()=>Promise<void>|void;
  goalRegionId?:string;
  travelObjective?:WorkingTowardDestination;
  travelBusy?:boolean;
  onStartTravelObjective?:()=>unknown;
  onCancelTravelObjective?:()=>void;
  scoutingReview?:{state:GameState;accountId:string;nowMs:number;productionReady?:boolean;openRequest?:number;onGameplayRefresh?:()=>void;onCommand:(command:GameCommand)=>Promise<void>;onOpenCombat:()=>boolean};
};

export function WorldScreen({state,onTravel,onOpenCombat,onOpenSkills,onOpenDungeon,onRegionalRewardsChanged,goalRegionId,travelObjective,travelBusy=false,onStartTravelObjective,onCancelTravelObjective,scoutingReview}:Props){
  const contextLanguage=useGameLanguage(),language=state.settings.language??contextLanguage;
  const p=(text:string)=>progressionText(language,text);
  const C=useGameTheme(),s=useMemo(()=>makeStyles(C),[C]);
  const explorationAccent=gameplayAccentV2(C,'gathering'),storyAccent=gameplayAccentV2(C,'quests');
  const currentId=currentRegionId(state);
  const sunscar=SUNSCAR_CHAPTER_IDS.has(currentId),frostmarch=FROSTMARCH_CHAPTER_IDS.has(currentId);
  const storyRegion=sunscar?'SUNSCAR' as const:frostmarch?'FROSTMARCH' as const:currentId==='ASHLANDS'?'ASHLANDS' as const:undefined;
  const [expandedProgress,setExpandedProgress]=useState(false);
  const [scoutingOpen,setScoutingOpen]=useState(!!scoutingReview?.openRequest);
  const scoutingReady=!!scoutingReview&&(scoutingReview.productionReady===true||(SCOUT_TUTORIAL_RELEASED&&SCOUTING_2_UI_CUTOVER_RELEASED))&&scoutingReview.state.character?.id===state.character?.id&&scoutingReview.state.account.longTermAccountScopeId===scoutingReview.accountId;
  const needsStarter=!!scoutingReview&&starterHandoffReview({enabled:scoutingReady,scope:{accountId:scoutingReview.accountId,characterId:state.character?.id??''},state:scoutingReview.state,introAcknowledged:true,scoutingStarted:false}).kind==='choose';
  const starterStory=needsStarter||scoutingReview?.state.quests.some(q=>q.questId==='QST_003'&&q.status==='active')===true;
  useEffect(()=>{setScoutingOpen(!!scoutingReview?.openRequest);},[scoutingReview?.accountId,state.character?.id,scoutingReview?.openRequest]);
  const [serverFrostmarchProgress,setServerFrostmarchProgress]=useState<RegionProgressV21|null>(null);
  useEffect(()=>{setExpandedProgress(false);},[currentId]);
  useEffect(()=>{
    let mounted=true;
    if(!frostmarch){setServerFrostmarchProgress(null);return ()=>{mounted=false;};}
    void Promise.all([loadFrostmarchProgressV21(),loadActiveFrostmarchContentVersionV21()])
      .then(([progress,version])=>{if(mounted)setServerFrostmarchProgress(version?.startsWith('frostmarch-v21.')?progress:null);})
      .catch(()=>{if(mounted)setServerFrostmarchProgress(null);});
    return ()=>{mounted=false;};
  },[frostmarch]);
  const frostmarchProgress=serverFrostmarchProgress??frostmarchProgressFromState(state);
  const extraContent=!!storyRegion||(sunscar&&!!onRegionalRewardsChanged)||frostmarch;

  // Region activities stay here; the chapter header links to the existing dungeon hub.
  return <ScrollView contentContainerStyle={s.root} showsVerticalScrollIndicator={false} showsHorizontalScrollIndicator={false}>
    {travelObjective&&onStartTravelObjective&&onCancelTravelObjective?<ContextualTravelCard state={state} destination={travelObjective} busy={travelBusy} onTravel={onTravel} onStart={onStartTravelObjective} onCancel={onCancelTravelObjective}/>:null}
    {scoutingReady&&scoutingReview?<View style={[s.extraWrap,{borderColor:explorationAccent}]}>
      <Pressable accessibilityRole="button" accessibilityState={{expanded:scoutingOpen||starterStory}} onPress={()=>setScoutingOpen(open=>!open)} disabled={starterStory} style={s.extraToggle}><LineworkIcon name="expedition" size={24} tint={explorationAccent}/><View style={s.flex}><Text style={[s.extraTitle,{color:explorationAccent}]}>{scoutingReviewText(language,'Exploration')}</Text><Text style={s.extraHint}>{scoutingReviewText(language,'Scouting continues while you do other activities.')}</Text></View><Text style={[s.extraChevron,{color:explorationAccent}]}>{scoutingOpen||starterStory?'⌃':'⌄'}</Text></Pressable>
      {scoutingOpen||starterStory?<View style={s.extraContent}><ExplorationScoutingOnlineReview productionReady={scoutingReview.productionReady} state={scoutingReview.state} accountId={scoutingReview.accountId} nowMs={scoutingReview.nowMs} onGameplayRefresh={scoutingReview.onGameplayRefresh} starterTutorial={{onCommand:scoutingReview.onCommand,onOpenCombat:scoutingReview.onOpenCombat}}/></View>:null}
    </View>:accountExplorationProgress(state)?<View style={[s.extraWrap,{borderColor:explorationAccent}]}><View style={s.extraContent}><Text style={[s.extraTitle,{color:explorationAccent}]}>{scoutingReviewText(language,'Exploration')}</Text><Text style={s.extraHint}>{SCOUT_ACTION_COPY[language].unavailableExploration}</Text></View></View>:null}
    <WorldChapterNavigator
        state={state} currentRegionId={currentId} goalRegionId={goalRegionId}
        onTravel={onTravel} onOpenCombat={onOpenCombat} onOpenSkills={onOpenSkills} onOpenDungeon={onOpenDungeon}
      >
      {extraContent?<View style={[s.extraWrap,{borderColor:storyAccent}]}>
        <Pressable accessibilityRole="button" accessibilityState={{expanded:expandedProgress}}
          onPress={()=>setExpandedProgress(open=>!open)} style={({pressed})=>[s.extraToggle,pressed&&s.pressed]}>
          <LineworkIcon name="journal" size={24} tint={storyAccent}/><View style={s.flex}>
            <Text style={[s.extraTitle,{color:storyAccent}]}>{p('Regional story & progress')}</Text>
            <Text style={s.extraHint}>{p('Story, rewards and region achievements')}</Text>
          </View>
          <Text style={[s.extraChevron,{color:storyAccent}]}>{expandedProgress?'⌃':'⌄'}</Text>
        </Pressable>
        {expandedProgress?<View style={s.extraContent}>
          {storyRegion?<RegionalStoryLeadsPanel state={state} regionId={storyRegion} onOpenCombat={()=>onOpenCombat()}/>:null}
          {sunscar&&onRegionalRewardsChanged?<RegionalCombatPanel state={state} onRewardsChanged={onRegionalRewardsChanged}/>:null}
          {frostmarch?<RegionalJournalPanel name="Frostmarch" progress={frostmarchProgress}/>:null}
        </View>:null}
      </View>:null}
    </WorldChapterNavigator>
  </ScrollView>;
}

function makeStyles(C:ThemeColors){
  return StyleSheet.create({
    root:{padding:spacing.md,gap:10,paddingBottom:spacing.xl},
    flex:{flex:1,minWidth:0},
    extraWrap:{borderWidth:1,borderColor:C.line,borderRadius:radii.md,overflow:'hidden',backgroundColor:C.panel},
    extraToggle:{flexDirection:'row',alignItems:'center',gap:8,padding:spacing.md,minHeight:50},
    extraTitle:{...typography.bodyStrong,color:C.text},
    extraHint:{fontSize:10,lineHeight:15,color:C.muted,marginTop:2},
    extraChevron:{fontSize:20,color:C.muted},
    extraContent:{gap:9,padding:spacing.sm,borderTopWidth:1,borderTopColor:C.line},
    pressed:{opacity:.7},
  });
}
