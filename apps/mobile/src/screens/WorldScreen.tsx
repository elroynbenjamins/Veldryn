import {contentText} from '../i18n/content-text';
import {useEffect,useMemo,useRef,useState} from 'react';
import {Pressable,ScrollView,StyleSheet,Text,View,type ScrollViewInstance} from 'react-native';
import {useGameLanguage} from '../i18n/GameLanguageProvider';
import {progressionText} from '../i18n/progression';
import {worldNudgeText} from '../i18n/world-nudge';
import type {GameState} from '../core/types';
import {currentRegionId} from '../core/combat-region';
import {SUNSCAR_CHAPTER_IDS,FROSTMARCH_CHAPTER_IDS} from '../content/world-chapters';
import {ContextualTravelCard} from '../components/ContextualTravelCard';
import type {WorkingTowardDestination} from '../core/working-toward';
import {WorldChapterNavigator} from '../components/WorldChapterNavigator';
import {RegionalCombatPanel} from '../components/RegionalCombatPanel';
import {RegionalJournalPanel} from '../components/RegionalJournalPanel';
import {contextualNudges,type ContextualNudgeHost} from '../core/onboarding';
import {accountExplorationLevelFromXp} from '../core/progression';
import {RegionalStoryLeadsPanel} from '../components/RegionalStoryLeadsPanel';
import {frostmarchProgressFromState,type RegionProgressV21} from '../core/region-content-v21';
import {loadActiveFrostmarchContentVersionV21,loadFrostmarchProgressV21} from '../online/regional-content-v21';
import {useGameTheme} from '../theme/ThemeContext';
import {gameplayAccentV2} from '../theme/gameplay-identity-v2';
import {LineworkIcon} from '../components/LineworkIcon';
import {radii,spacing,typography,type ThemeColors} from '../theme/theme';

// Optional regional encounters are hidden until explicitly re-enabled; normal region progression stays visible.
const OPTIONAL_REGIONAL_ENCOUNTERS_VISIBLE=false;

type Props={
  state:GameState;
  onTravel:(regionId:string)=>void;
  onOpenCombat:(zoneId?:string)=>void;
  onOpenStoryHunt:(destination:WorkingTowardDestination)=>void;
  onOpenSkills:()=>void;
  onOpenDungeon:()=>void;
  onRegionalRewardsChanged?:()=>Promise<void>|void;
  goalRegionId?:string;
  travelObjective?:WorkingTowardDestination;
  travelBusy?:boolean;
  onStartTravelObjective?:()=>unknown;
  onCancelTravelObjective?:()=>void;
};

export function WorldScreen({state,onTravel,onOpenCombat,onOpenSkills,onOpenDungeon,onOpenStoryHunt,onRegionalRewardsChanged,goalRegionId,travelObjective,travelBusy=false,onStartTravelObjective,onCancelTravelObjective}:Props){
  const contextLanguage=useGameLanguage(),language=state.settings.language??contextLanguage;
  const p=(text:string)=>progressionText(language,text);
  const C=useGameTheme(),s=useMemo(()=>makeStyles(C),[C]);
  const storyAccent=gameplayAccentV2(C,'quests');
  const currentId=currentRegionId(state);
  const sunscar=SUNSCAR_CHAPTER_IDS.has(currentId),frostmarch=FROSTMARCH_CHAPTER_IDS.has(currentId);
  const storyRegion=sunscar?'SUNSCAR' as const:frostmarch?'FROSTMARCH' as const:currentId==='ASHLANDS'?'ASHLANDS' as const:undefined;
  const scrollRef=useRef<ScrollViewInstance>(null);
  const [expandedProgress,setExpandedProgress]=useState(false);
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
  const regionNudge=useMemo(()=>{
    const host:ContextualNudgeHost={character:state.character,account:state.account,quests:state.quests,otherCharacters:state.otherCharacters,discoveredRouteIds:state.exploredRouteIds,explorationLevel:state.account.explorationProgress?accountExplorationLevelFromXp(state.account.explorationProgress.xp):0};
    return contextualNudges(host).find(n=>n.guideId==='exploration');
  },[state]);
  const extraContent=!!storyRegion||(OPTIONAL_REGIONAL_ENCOUNTERS_VISIBLE&&sunscar&&!!onRegionalRewardsChanged)||frostmarch;

  // Region activities stay here; the chapter header links to the existing dungeon hub.
  return <ScrollView ref={scrollRef} contentContainerStyle={s.root} showsVerticalScrollIndicator={false} showsHorizontalScrollIndicator={false}>
    {travelObjective&&onStartTravelObjective&&onCancelTravelObjective?<ContextualTravelCard state={state} destination={travelObjective} busy={travelBusy} onTravel={onTravel} onStart={onStartTravelObjective} onCancel={onCancelTravelObjective}/>:null}
    <WorldChapterNavigator
        state={state} currentRegionId={currentId} goalRegionId={goalRegionId}
        onTravel={onTravel} onOpenCombat={onOpenCombat} onOpenSkills={onOpenSkills} onOpenDungeon={onOpenDungeon}
      >
      {regionNudge?<View style={s.nudgeBanner}><Text style={s.nudgeBannerText}>{worldNudgeText(language,regionNudge)}</Text></View>:null}
      {!OPTIONAL_REGIONAL_ENCOUNTERS_VISIBLE&&sunscar&&onRegionalRewardsChanged?<RegionalCombatPanel bossOnly state={state} onRewardsChanged={onRegionalRewardsChanged}/>:null}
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
          {storyRegion?<RegionalStoryLeadsPanel state={state} regionId={storyRegion} onOpenCombat={destination=>{onOpenStoryHunt(destination);if(destination.kind==='combat'&&destination.regionId!==currentId)scrollRef.current?.scrollTo({y:0,animated:true});}}/>:null}
          {OPTIONAL_REGIONAL_ENCOUNTERS_VISIBLE&&sunscar&&onRegionalRewardsChanged?<RegionalCombatPanel state={state} onRewardsChanged={onRegionalRewardsChanged}/>:null}
          {frostmarch?<RegionalJournalPanel name={contentText(language,"Frostmarch")} progress={frostmarchProgress}/>:null}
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
    nudgeBanner:{backgroundColor:C.infoSurface,borderWidth:1,borderColor:C.info,borderRadius:radii.md,padding:spacing.sm},
    nudgeBannerText:{fontSize:12,lineHeight:17,color:C.text},
  });
}
