import {timeUnits} from '../i18n/duration-format';
import {unitLabel} from '../i18n/unit-labels';
import {textD} from '../i18n/screen-copy-d';
import {localizedItemName} from '../i18n/starter-item-names';
import {useGameplayText} from '../i18n/gameplay';
import {useEffect,useMemo,useRef,useState} from 'react';
import {Animated,Easing,Pressable,StyleSheet,Text,View} from 'react-native';
import {ActiveActivity,RewardBundle,type ActivityKind} from '../core/types';
import {huntGoalProgress,huntMomentumStatus} from '../core/hunt-goals';
import {itemDef} from '../content/items';
import {GameButton} from './GameButton';
import {Panel} from './Panel';
import {spacing,typography,type ThemeColors} from '../theme/theme';
import {useGameTheme} from '../theme/ThemeContext';
import {formatGameNumber} from '../core/number-format';
import {activityProgressFeedback,formatBalanceDuration,type LevelPaceProjection} from '../core/balance-projection';
import {idleActivityInsights,type IdleResourceRate} from '../core/idle-activity-insights';
import {activityStopPresentation} from '../core/activity-stop-presentation';

function duration(seconds:number){
  const wholeSeconds=Math.ceil(Math.max(0,seconds));
  if(wholeSeconds<60)return `${wholeSeconds}s`;
  const hours=Math.floor(wholeSeconds/3600),minutes=Math.floor((wholeSeconds%3600)/60);
  return hours?`${hours}h ${minutes}m`:`${minutes}m`;
}

const kindLabel:Record<ActivityKind,string>={combat:'COMBAT',mining:'MINING',woodcutting:'WOODCUTTING',fishing:'FISHING',herbalism:'HERBALISM',alchemy:'ALCHEMY',processing:'PROCESSING',faith:'FAITH',training:'TRAINING',exploration:'EXPLORATION'};
const nextLabel:Record<ActivityKind,string>={combat:'NEXT ENCOUNTER',mining:'NEXT ACTION',woodcutting:'NEXT ACTION',fishing:'NEXT ACTION',herbalism:'NEXT ACTION',alchemy:'NEXT BREW',processing:'NEXT CRAFT',faith:'NEXT PRACTICE',training:'NEXT DRILL',exploration:'NEXT ROUTE'};
const rewardLabel:Record<ActivityKind,string>={combat:'kills ready',mining:'actions ready',woodcutting:'actions ready',fishing:'actions ready',herbalism:'actions ready',alchemy:'brews ready',processing:'crafts ready',faith:'practices ready',training:'drills ready',exploration:'routes ready'};
const feedbackKind=(kind:ActivityKind)=>kind==='combat'?'combat':kind==='alchemy'||kind==='processing'?'crafting':kind==='faith'?'faith':kind==='training'?'training':kind==='exploration'?'exploration':'gathering';

export function ActivityCard({title,kind,activity,cycleSeconds,capHours,preview,rates,resourceRate,maxHp,levelPace,reduceMotion=false,numberMode='abbreviated',onClaim,onStop}:{title:string;kind:ActivityKind;activity?:ActiveActivity;cycleSeconds:number;capHours:number;preview:RewardBundle;rates:{actionsPerHour:number;xpPerHour:number;goldPerHour:number};resourceRate?:IdleResourceRate;maxHp?:number;levelPace?:LevelPaceProjection;reduceMotion?:boolean;numberMode?:'abbreviated'|'exact';onClaim:()=>void;onStop:()=>void}){
 const {gt,gl,language}=useGameplayText();
 const t=(source:string,params?:Record<string,string|number>)=>textD(language,source,params);
  const C=useGameTheme(),s=useMemo(()=>makeStyles(C),[C]);
  const [showDetails,setShowDetails]=useState(false);
  const insights=idleActivityInsights({kind,rates,preview,resource:resourceRate,maxHp});
  const formatRate=(value:number)=>value>0&&value<10&&value%1!==0
   ?value.toLocaleString(language,{maximumFractionDigits:1,minimumFractionDigits:1})
   :formatGameNumber(Math.round(value),numberMode,language);
  const pulse=useRef(new Animated.Value(0)).current;
  useEffect(()=>{pulse.setValue(0);if(reduceMotion)return;const loop=Animated.loop(Animated.timing(pulse,{toValue:1,duration:1100,easing:Easing.linear,useNativeDriver:true}));loop.start();return()=>loop.stop()},[pulse,reduceMotion]);
  const readyCount=kind==='combat'?preview.kills:kind==='alchemy'||kind==='processing'?(preview.craftingActions??0):kind==='faith'?(preview.faithActions??0):kind==='training'?(preview.trainingActions??0):preview.kills;
  const hasRewards=readyCount>0||!!preview.stoppedReason;
  const loot=preview.items.map(stack=>`${formatGameNumber(stack.quantity,numberMode,language)}× ${localizedItemName(language,stack.itemId)}`).join(' · ');
  const capped=preview.elapsedSeconds>=capHours*60*60;
  const reserveSeconds=Math.max(0,Math.floor(capHours*3600-preview.elapsedSeconds));
  const cycleProgress=preview.stoppedReason||capped?1:preview.nextProgressFraction??(preview.elapsedSeconds%cycleSeconds)/cycleSeconds;
  const remaining=Math.max(1,Math.ceil(cycleSeconds*(1-Math.max(0,Math.min(1,cycleProgress))))),goal=activity?.kind==='combat'?huntGoalProgress(activity,preview.kills,preview.championEncounters?.count??0):undefined,momentum=activity?.kind==='combat'?huntMomentumStatus((activity.sessionKills??0)+preview.kills):undefined;
  return <Panel>
    <View style={s.heading}>
      <View style={s.headingCopy}>
        <Text style={s.eyebrow}>{gl(kindLabel[kind])}</Text>
        <Text style={s.title}>{title}</Text>
      </View>
      <View style={[s.status,(capped||!!preview.stoppedReason)&&s.statusCapped]}><Text style={[s.statusText,preview.stoppedReason?s.statusStopped:capped?s.statusCappedText:s.statusActive]}>{preview.stoppedReason?gt("STOPPED"):capped?t('{hours}H CAP',{hours:capHours}):gt("ACTIVE")}</Text></View>
    </View>
    <View accessible accessibilityLabel={t('Estimated current activity rates')} style={s.insightGrid}>
      {insights.metrics.map(metric=><View key={metric.id} style={s.insightCell}>
        <Text numberOfLines={1} style={s.insightLabel}>{t(metric.label)}</Text>
        <Text numberOfLines={1} adjustsFontSizeToFit minimumFontScale={.8} style={s.insightValue}>≈ {formatRate(metric.perHour)}</Text>
      </View>)}
    </View>
    {!preview.stoppedReason&&<Text style={s.reserveHint}>{t('AFK reserve remaining: {time}',{time:reserveSeconds>0?duration(reserveSeconds):t('Full · collect to continue')})}</Text>}
    <View accessible accessibilityRole="progressbar" accessibilityLabel={t('{title} action progress',{title})} accessibilityValue={{min:0,max:100,now:Math.round(cycleProgress*100)}} style={s.progressBlock}><View style={s.progressMeta}><Text style={s.progressLabel}>{preview.stoppedReason?gt("ACTIVITY STOPPED"):capped?gt("OFFLINE STORAGE FULL"):t(nextLabel[kind])}</Text><Text style={s.progressTime}>{preview.stoppedReason||capped?'—':timeUnits(language,`${remaining}s`)}</Text></View><View style={s.track}><View style={[s.fill,{width:`${cycleProgress*100}%`}]}>{!reduceMotion&&<Animated.View style={[s.shine,{transform:[{translateX:pulse.interpolate({inputRange:[0,1],outputRange:[-90,260]})}]}]}/>}</View></View>{!preview.stoppedReason&&!capped?<Text style={s.phaseText}>{t(activityProgressFeedback(feedbackKind(kind),cycleProgress))}</Text>:null}</View>
    {levelPace?<View accessible accessibilityRole="progressbar" accessibilityLabel={t('{skill} level progress',{skill:gl(levelPace.label)})} accessibilityValue={{min:0,max:100,now:Math.round(levelPace.progress*100)}} style={s.levelProgress}><View style={s.progressMeta}><Text style={s.levelProgressLabel}>{gl(levelPace.label).toLocaleUpperCase(language)+' · '+(levelPace.level>=100?t('LEVEL 100'):t('LV {level} → {next}',{level:levelPace.level,next:levelPace.nextLevel}))}</Text><Text style={s.levelProgressEta}>{levelPace.level>=100?gt("MAX"):timeUnits(language,'~'+formatBalanceDuration(levelPace.etaSeconds))}</Text></View><View style={s.levelTrack}><View style={[s.levelFill,{width:((levelPace.level>=100?100:Math.max(2,levelPace.progress*100))+'%') as `${number}%`}]}/></View><Text style={s.levelProgressMeta}>{levelPace.level>=100?gt("Maximum level reached"):t('{xp} XP remaining · {rate} XP/hr',{xp:formatGameNumber(Math.ceil(levelPace.remainingXp),numberMode,language),rate:formatGameNumber(Math.round(levelPace.xpPerHour),numberMode,language)})}</Text></View>:null}
    {!!preview.stoppedReason&&<View accessibilityRole="alert" style={s.stopNotice}><Text style={s.noticeLabel}>{gl(activityStopPresentation(preview.stoppedReason).title.toUpperCase())}</Text><Text style={s.capNotice}>{gl(preview.stoppedReason)}. {gl(activityStopPresentation(preview.stoppedReason).detail)}</Text></View>}
    {goal&&<View style={s.goal}><View style={s.progressMeta}><Text style={s.goalLabel}>{gt("HUNT GOAL ·")} {t(goal.label).toLocaleUpperCase(language)}</Text><Text style={s.goalValue}>{goal.current}/{goal.target}</Text></View><View style={s.goalTrack}><View style={[s.goalFill,{width:`${Math.max(2,Math.min(100,goal.current/goal.target*100))}%`}]}/></View></View>}
    {momentum&&<View style={s.momentum}><View style={s.progressMeta}><Text style={s.momentumLabel}>{gt("HUNT MOMENTUM ·")} {t(momentum.tier.name).toLocaleUpperCase(language)}</Text><Text style={s.momentumValue}>{momentum.bonusPct?t('+{percent}% XP & GOLD',{percent:momentum.bonusPct}):gt("BUILDING")}</Text></View><View style={s.momentumTrack}><View style={[s.momentumFill,{width:`${Math.max(2,Math.round(momentum.progressPct*100))}%`}]}/></View><Text style={s.momentumHint}>{momentum.next?t('{count} kills to {tier} (+{percent}%)',{count:momentum.killsToNext,tier:t(momentum.next.name),percent:Math.round(momentum.next.bonus*100)}):t('Max momentum · {count} session kills',{count:momentum.kills})}</Text></View>}
    {preview.championEncounters?.count?<View style={s.champion}><Text style={s.championLabel}>{gt("CHAMPION ENCOUNTER")}</Text><Text style={s.championText}>{t(preview.championEncounters.count===1?'{count} champion defeated · +{xp} XP · +{gold} gold':'{count} champions defeated · +{xp} XP · +{gold} gold',{count:preview.championEncounters.count,xp:formatGameNumber(preview.championEncounters.bonusXp,numberMode,language),gold:formatGameNumber(preview.championEncounters.bonusGold,numberMode,language)})}</Text></View>:null}
    <View style={s.rewardRow}>
      <View><Text style={s.rewardNumber}>{formatGameNumber(readyCount,numberMode,language)}</Text><Text style={s.rewardLabel}>{t(rewardLabel[kind])}</Text></View>
      <View style={s.totals}><Text style={s.xp}>+{formatGameNumber(preview.xp,numberMode,language)} {unitLabel(language,'XP')}</Text>{preview.gold>0&&<Text style={s.gold}>{t('+{gold} gold',{gold:formatGameNumber(preview.gold,numberMode,language)})}</Text>}</View>
    </View>
    {!loot&&!hasRewards&&<Text style={s.emptyLoot}>{gt("Keep this activity running to earn your first reward.")}</Text>}
    {capped&&!preview.stoppedReason&&<View style={s.stopNotice}><Text style={s.noticeLabel}>{gt("STORAGE FULL")}</Text><Text style={s.capNotice}>{gt("Offline storage is full. Collect now to resume earning.")}</Text></View>}
    <View style={s.activityActions}><View style={s.action}><GameButton title={hasRewards?gt("Collect Rewards"):gt("Rewards building…")} onPress={onClaim} disabled={!hasRewards}/></View><View style={s.action}><GameButton title={gt("Collect & stop")} tone="secondary" onPress={onStop}/></View></View>
    <Pressable accessibilityRole="button" accessibilityState={{expanded:showDetails}} onPress={()=>setShowDetails(value=>!value)} style={s.detailsToggle}><Text style={s.detailsLabel}>{showDetails?gt("HIDE DETAILS"):gt("RATES & DETAILS")}</Text><Text style={s.detailsMark}>{showDetails?'−':'+'}</Text></Pressable>
    {showDetails&&<View style={s.details}>
      <Text style={s.detail}>{t('{time} since last claim · up to {hours} hours offline',{time:duration(preview.elapsedSeconds),hours:capHours})}</Text>
      <Text style={s.detail}>{t('Hourly rates are estimates at your current setup; rewards are only earned while the activity can run.')}</Text>
      {insights.resourceName?<Text style={s.detail}>{t('Main resource: {name} · actual yields vary per action.',{name:gl(insights.resourceName)})}</Text>:null}
      {kind==='combat'&&insights.combat?<View style={s.combatInsights}>
        <Text style={s.combatInsightsTitle}>{t('COMBAT EFFICIENCY · UNCLAIMED WINDOW')}</Text>
        <View style={s.rateRow}>
          {insights.combat.killsPerHour!==undefined?<Text style={s.rate}>{t('≈ {value} buffered kills/hr',{value:formatRate(insights.combat.killsPerHour)})}</Text>:<Text style={s.detail}>{t('Buffered kills: {count}',{count:insights.combat.bufferedKills})}</Text>}
          <Text style={s.detail}>{t('Food consumed: {count}',{count:insights.combat.foodUsed})}</Text>
          {insights.combat.foodPerHour!==undefined?<Text style={s.rate}>{t('≈ {value} food/hr',{value:formatRate(insights.combat.foodPerHour)})}</Text>:null}
        </View>
        <Text style={[s.detail,insights.combat.lowProjectedHp&&s.healthRisk]}>{t('Projected HP: {hp}',{hp:insights.combat.projectedHp===undefined?'—':Math.round(insights.combat.projectedHp)})}{insights.combat.lowProjectedHp?t(' · Low health; check food before continuing.'):''}</Text>
        {insights.combat.killsPerHour===undefined?<Text style={s.detail}>{t('Buffered hourly efficiency appears after 10 minutes of combat.')}</Text>:null}
        {(preview.explorationXp??0)>0?<Text style={s.detail}>{t('Regional familiarity · +{xp} Exploration XP',{xp:formatGameNumber(preview.explorationXp??0,numberMode,language)})}</Text>:null}
      </View>:null}
      {loot?<Text style={s.loot}>{loot}</Text>:null}
    </View>}

  </Panel>;
}

function makeStyles(C:ThemeColors){return StyleSheet.create({
  heading:{flexDirection:'row',justifyContent:'space-between',alignItems:'flex-start',gap:spacing.sm},
  insightGrid:{flexDirection:'row',flexWrap:'wrap',gap:5},
  insightCell:{minWidth:0,flex:1,borderRadius:7,borderWidth:1,borderColor:C.line,backgroundColor:C.panel2,paddingHorizontal:6,paddingVertical:5,gap:1},
  insightLabel:{fontSize:11,lineHeight:14,fontWeight:'800',color:C.muted},
  insightValue:{fontSize:13,lineHeight:18,fontWeight:'900',color:C.text,fontVariant:['tabular-nums']},
  headingCopy:{flex:1},eyebrow:{...typography.caption,color:C.accent,fontWeight:'900'},
  title:{...typography.title,color:C.text},detail:{...typography.body,color:C.muted},reserveHint:{...typography.caption,color:C.info,fontWeight:'800'},
  status:{borderWidth:1,borderColor:C.good,borderRadius:99,paddingHorizontal:spacing.sm,paddingVertical:spacing.xs},
  statusCapped:{borderColor:C.warning},statusText:{...typography.caption,fontWeight:'900'},statusActive:{color:C.good},statusCappedText:{color:C.warning},statusStopped:{color:C.bad},
  goal:{gap:4,padding:spacing.sm,borderWidth:1,borderColor:C.info,borderRadius:8,backgroundColor:C.infoSurface},goalLabel:{...typography.caption,color:C.info,fontWeight:'900'},goalValue:{...typography.caption,color:C.text,fontWeight:'900'},goalTrack:{height:7,borderRadius:4,overflow:'hidden',backgroundColor:C.bg},goalFill:{height:'100%',backgroundColor:C.info},
  momentum:{gap:4,padding:spacing.sm,borderWidth:1,borderColor:C.good,borderRadius:8,backgroundColor:C.panel2},momentumLabel:{...typography.caption,color:C.good,fontWeight:'900'},momentumValue:{...typography.caption,color:C.text,fontWeight:'900'},momentumHint:{...typography.caption,color:C.muted},momentumTrack:{height:7,borderRadius:4,overflow:'hidden',backgroundColor:C.bg},momentumFill:{height:'100%',backgroundColor:C.good},
  champion:{gap:2,padding:spacing.sm,borderWidth:1,borderColor:C.accent,borderRadius:8,backgroundColor:C.accentSurface},championLabel:{...typography.caption,color:C.accent,fontWeight:'900'},championText:{...typography.bodyStrong,color:C.text},
  rewardRow:{flexDirection:'row',flexWrap:'wrap',gap:6,justifyContent:'space-between',alignItems:'center',paddingVertical:spacing.xs},
  rewardNumber:{fontSize:36,lineHeight:40,color:C.text,fontWeight:'900'},rewardLabel:{...typography.caption,color:C.muted},
  totals:{alignItems:'flex-end'},xp:{...typography.bodyStrong,color:C.good},gold:{...typography.bodyStrong,color:C.accent},
  loot:{...typography.body,color:C.text},emptyLoot:{...typography.body,color:C.muted},
  detailsToggle:{minHeight:42,flexDirection:'row',alignItems:'center',justifyContent:'space-between',borderTopWidth:1,borderTopColor:C.line},detailsLabel:{...typography.caption,color:C.accent,fontWeight:'900'},detailsMark:{fontSize:22,color:C.accent},details:{gap:spacing.xs},
  capNotice:{...typography.body,color:C.text},noticeLabel:{...typography.caption,color:C.warning,fontWeight:'900'},stopNotice:{gap:4,padding:spacing.sm,borderWidth:1,borderColor:C.warning,borderRadius:8,backgroundColor:C.warningSurface},
  progressBlock:{gap:3,paddingVertical:3},progressMeta:{flexDirection:'row',flexWrap:'wrap',gap:6,justifyContent:'space-between'},progressLabel:{...typography.caption,color:C.accent,fontWeight:'900'},progressTime:{...typography.bodyStrong,color:C.text},phaseText:{...typography.caption,color:C.muted,fontWeight:'700'},levelProgress:{gap:4,padding:spacing.sm,borderWidth:1,borderColor:C.info,borderRadius:8,backgroundColor:C.infoSurface},levelProgressLabel:{fontSize:11,color:C.info,fontWeight:'900'},levelProgressEta:{...typography.caption,color:C.text,fontWeight:'900'},levelTrack:{height:6,borderRadius:3,overflow:'hidden',backgroundColor:C.bg},levelFill:{height:'100%',backgroundColor:C.info},levelProgressMeta:{fontSize:11,lineHeight:14,color:C.muted,fontWeight:'700'},activityActions:{flexDirection:'row',gap:8},action:{flex:1,minWidth:0},track:{height:12,borderRadius:8,overflow:'hidden',backgroundColor:C.bg,borderWidth:1,borderColor:C.line},fill:{height:'100%',overflow:'hidden',backgroundColor:C.good,borderRadius:8},shine:{position:'absolute',width:54,height:'100%',backgroundColor:'rgba(255,255,255,.28)'},
  rateRow:{flexDirection:'row',flexWrap:'wrap',gap:spacing.sm},
  rate:{...typography.caption,color:C.info,fontWeight:'800'},
  combatInsights:{gap:5,padding:spacing.sm,borderRadius:8,backgroundColor:C.panel2,borderWidth:1,borderColor:C.line},
  combatInsightsTitle:{...typography.caption,color:C.info,fontWeight:'900'},
  healthRisk:{color:C.warning,fontWeight:'800'},
});}
