import {contentText} from '../i18n/content-text';
import {shouldUseCompactOfflineReport} from '../core/offline-report-layout';
import {useGameplayText} from '../i18n/gameplay';
import {useEffect,useMemo} from 'react';
import {playSound,useRarityRevealSound} from '../storage/audio';
import {highestRarity} from '../core/rarity-reveal-sound';
import {ImageBackground,Modal,ScrollView,StyleSheet,View,useWindowDimensions} from 'react-native';
import {ActiveActivity,ClassId,RewardBundle} from '../core/types';
import {GameButton} from './GameButton';
import {radii,spacing,type ThemeColors} from '../theme/theme';
import {useGameTheme} from '../theme/ThemeContext';
import type {WelcomeBackProgressReport} from '../core/welcome-back-v46';
import {rewardFollowUpCandidates,rewardLootHighlights,type RewardProgressionMoment} from '../core/reward-game-feel';
import {useSafeAreaInsets} from 'react-native-safe-area-context';
import {classCreationPresentation} from '../theme/class-creation-art';
import {WelcomeBackSummary} from './WelcomeBackSummary';

/** A short, deterministic settlement presentation. Rewards are committed before it starts. */
export function RewardPopup({reward,activity,classId,welcomeBack=false,welcomeReport,progressionMoments=[],reduceMotion=false,numberMode='abbreviated',onClose,onInventory,onSkill,onCollections,onCompanions}:{reward:RewardBundle|null;activity:ActiveActivity|null;classId?:ClassId;welcomeBack?:boolean;welcomeReport?:WelcomeBackProgressReport;progressionMoments?:readonly RewardProgressionMoment[];reduceMotion?:boolean;numberMode?:'abbreviated'|'exact';onClose:()=>void;onInventory?:()=>void;onSkill?:(skillId:string)=>void;onCollections?:()=>void;onCompanions?:()=>void}){
 const {gt,gl,language}=useGameplayText();
  const C=useGameTheme(),s=useMemo(()=>makeStyles(C),[C]),classAccent=classId?classCreationPresentation[classId].accent:C.info,insets=useSafeAreaInsets(),{width,fontScale}=useWindowDimensions(),compactOffline=shouldUseCompactOfflineReport(welcomeBack,width),stackActions=width<360||fontScale>=1.25||compactOffline||(language==='de'&&width<=380),expandCard=width<360||fontScale>=1.2;
  const petDrops=reward?.petDrops??[];
  const companionUnlocks=reward?.companionUnlocks??[];
  const lootHighlights=reward?rewardLootHighlights(reward):[],spotlightLoot=lootHighlights.filter(row=>row.spotlight);
  const followUps=rewardFollowUpCandidates({progressionMoments,lootHighlights,companionUnlockCount:companionUnlocks.length,petDropCount:petDrops.length});
  const nextAction=followUps.flatMap(candidate=>{
    if(candidate.kind==='companion'&&onCompanions)return [{label:contentText(language,candidate.label),action:onCompanions}];
    if(candidate.kind==='pet'&&onCollections)return [{label:contentText(language,candidate.label),action:onCollections}];
    if(candidate.kind==='inventory'&&onInventory)return [{label:contentText(language,candidate.label),action:onInventory}];
    if(candidate.kind==='skill'&&candidate.skillId&&onSkill)return [{label:contentText(language,candidate.label),action:()=>onSkill(candidate.skillId!)}];
    return [];
  })[0];
  const followNext=()=>{if(!nextAction)return;onClose();nextAction.action();};
  // One sound per reward, scaled to the biggest moment in it. Epic+ equipment instead gets its rarity
  // stinger once the Exceptional Loot card is on screen (after the level-up fanfare when both happen).
  const level=progressionMoments.some(m=>m.kind==='character_level'),bestGear=highestRarity(spotlightLoot.filter(row=>row.type==='gear').map(row=>row.rarity));
  useEffect(()=>{
    if(!reward)return;
    const progress=progressionMoments.length>0;
    if(bestGear&&!level)return;
    playSound(level?'level_up':spotlightLoot.length?'rare_drop':companionUnlocks.length||petDrops.length?'unlock':progress?'quest_complete':'reward_collect');
  },[reward]); // eslint-disable-line react-hooks/exhaustive-deps
  useRarityRevealSound(reward?bestGear:null,reward,{reduceMotion,after:level?900:0});
  return <Modal transparent statusBarTranslucent visible={reward!==null} animationType={reduceMotion?'none':'fade'} onRequestClose={onClose}>
    <View accessibilityViewIsModal onAccessibilityEscape={onClose} style={s.backdrop}>
      <ImageBackground source={require('../../assets/world/asterfall-map-v1.webp')} resizeMode="cover" imageStyle={s.mapImage} style={[s.world,width<360&&s.worldCompact,compactOffline&&s.compactWorld,{paddingTop:compactOffline?Math.max(spacing.sm,insets.top+spacing.xs):Math.max(spacing.xl,insets.top+spacing.md),paddingBottom:compactOffline?Math.max(spacing.sm,insets.bottom+spacing.xs):Math.max(spacing.xl,insets.bottom+spacing.md)}]} accessibilityLabel={gt("Asterfall expedition rewards")}>
        <View style={s.worldShade}/><View style={s.grid}/>
        {reward&&<View style={[s.card,expandCard&&s.cardExpanded,compactOffline&&s.compactCard,{width:'100%',maxWidth:560,alignSelf:'center'}]}><ScrollView style={{flexShrink:1,flexGrow:0}} contentContainerStyle={[s.cardContent,compactOffline&&s.compactCardContent]} showsVerticalScrollIndicator={false} accessibilityLiveRegion="polite" showsHorizontalScrollIndicator={false}>
          <WelcomeBackSummary collected={!welcomeBack} reward={reward} activity={activity} report={welcomeReport} progressionMoments={progressionMoments} numberMode={numberMode} reduceMotion={reduceMotion} compact={compactOffline} classAccent={classAccent}/>
        </ScrollView><View style={[{padding:spacing.lg,borderTopWidth:1,borderTopColor:C.line},compactOffline&&s.compactActionArea]}>
          {nextAction?<View style={[s.rewardActions,stackActions&&s.rewardActionsStack]}><GameButton title={gl(nextAction.label)} style={[s.rewardAction,stackActions&&s.rewardActionStack]} onPress={followNext}/><GameButton testID="reward-continue" title={gt("Continue")} style={[s.rewardAction,stackActions&&s.rewardActionStack]} tone="secondary" onPress={onClose}/></View>:<GameButton testID="reward-continue" title={gt("Continue")} onPress={onClose}/>}
        </View></View>}
      </ImageBackground>
    </View>
  </Modal>;
}
function makeStyles(C:ThemeColors){return StyleSheet.create({backdrop:{flex:1,backgroundColor:C.bg,justifyContent:'center'},world:{flex:1,justifyContent:'center',padding:spacing.xl},worldCompact:{paddingHorizontal:spacing.md},mapImage:{opacity:.45},worldShade:{...StyleSheet.absoluteFill,backgroundColor:C.overlay},grid:{...StyleSheet.absoluteFill,opacity:.2,borderWidth:1,borderColor:C.accent},card:{maxHeight:'84%',backgroundColor:C.panel,borderWidth:1,borderColor:C.accent,borderRadius:radii.lg},cardExpanded:{maxHeight:'92%'},cardContent:{padding:spacing.lg,gap:spacing.md},rewardActions:{flexDirection:'row',alignItems:'stretch',gap:spacing.sm},rewardActionsStack:{flexDirection:'column'},rewardAction:{flex:1,minWidth:0},rewardActionStack:{flex:0,width:'100%',minWidth:0},compactWorld:{paddingHorizontal:spacing.sm},compactCard:{maxHeight:'96%'},compactCardContent:{padding:spacing.sm,gap:spacing.sm},compactActionArea:{padding:spacing.sm}});}
