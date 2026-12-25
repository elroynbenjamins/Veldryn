import {contextText} from '../i18n/context-text';
import {contentText} from '../i18n/content-text';
import {useEffect,useMemo,useRef,useState,type ReactNode} from 'react';
import {Animated,Image,Pressable,StyleSheet,Text,View,type LayoutChangeEvent} from 'react-native';
import type {ActiveActivity,ActivityKind,RewardBundle} from '../core/types';
import type {WelcomeBackProgressReport} from '../core/welcome-back-v46';
import {masteryProgressBar,queueSegmentShares,skillProgressBar,welcomeBackStatus,welcomeBackXpPerHour,type WelcomeBackProgressBar} from '../core/welcome-back-summary';
import {rewardLootHighlights,type RewardProgressionMoment} from '../core/reward-game-feel';
import {activityTargetLabel,rewardSourceLabel} from '../core/activity-target-label';
import {activityQueueLabel} from '../core/activity-queue';
import {activityIconId} from '../core/activity-icon';
import {eventDropTotals} from '../core/activity-rewards';
import {formatGameNumber} from '../core/number-format';
import {displayStat} from '../core/stat-display';
import {rarityMeta,rarityNameColor} from '../core/item-rarity';
import {itemDef} from '../content/items';
import {MONSTERS} from '../content/monsters';
import {COLLECTIBLES,COLLECTIBLE_TARGET_LABELS} from '../content/collectibles';
import {useGameplayText} from '../i18n/gameplay';
import {localizedCompactDuration,localizedXpUnit} from '../i18n/duration-format';
import {localizedItemName} from '../i18n/starter-item-names';
import {petArtSource} from '../theme/pet-art';
import {companionArtSource} from '../theme/companion-art';
import {hasResourceArtwork} from '../theme/resource-assets';
import {radii,spacing,typography,type ThemeColors} from '../theme/theme';
import {useGameTheme} from '../theme/ThemeContext';
import {ActivityArtwork} from './ActivityArtwork';
import {NavigationLinework,type navigationLinework} from './NavigationLinework';
import {MonsterPortraitFrame} from './MonsterPortraitFrame';
import {ItemArtwork} from './ItemArtwork';
import {EquipmentArtwork,hasEquipmentArtwork} from './EquipmentArtwork';
import {ResourceArtwork} from './ResourceArtwork';
import {StatusPill} from './StatusPill';
import {EventCurrencyArtwork,EventDiscoveryArtwork} from './RewardEventArtwork';

type NumberMode='abbreviated'|'exact';
type HighlightIcon=keyof typeof navigationLinework;
const rewardSkillIcons:Record<NonNullable<RewardProgressionMoment['skillId']>,HighlightIcon>={
 mining:'skillGathering',woodcutting:'rewardAxe',fishing:'rewardFish',herbalism:'rewardHerb',
 smithing:'skillCrafting',cooking:'rewardCooking',alchemy:'rewardAlchemy',exploration:'skillOther',
 tailoring:'rewardTailoring',enchanting:'rewardEnchanting',faith:'rewardFaith',forge:'rewardForge',
};
function progressionHighlightIcon(moment:RewardProgressionMoment):HighlightIcon{
 if(moment.kind==='character_level')return 'rewardCharacterLevel';
 if(moment.kind==='mastery_rank')return moment.mastered?'trophy':'mastery';
 return moment.skillId?rewardSkillIcons[moment.skillId]??'unlocks':'unlocks';
}
interface Highlight{key:string;accent:string;surface:string;art:ReactNode;title:string;titleColor?:string;detail?:string;trailing?:ReactNode}
interface LootTile{key:string;name:string;quantity:number;art:ReactNode;color?:string;surface?:string;testID?:string}

function awayDuration(seconds:number){const total=Math.max(0,Math.floor(seconds)),hours=Math.floor(total/3600),minutes=Math.floor((total%3600)/60);return hours?`${hours}h ${minutes}m`:minutes?`${minutes}m ${total%60}s`:`${total%60}s`;}
function displayLabel(value:string){return value.length?value.charAt(0).toLocaleUpperCase()+value.slice(1):value;}
function kindLabel(kind:ActivityKind|string){return kind==='combat'?'Hunt':displayLabel(kind);}

/** Fades a section in shortly after the previous one; static when Reduce Motion is on. */
function Reveal({index,reduceMotion,children}:{index:number;reduceMotion:boolean;children:ReactNode}){
 const progress=useRef(new Animated.Value(reduceMotion?1:0)).current;
 useEffect(()=>{
  if(reduceMotion){progress.setValue(1);return;}
  progress.setValue(0);
  const animation=Animated.timing(progress,{toValue:1,duration:220,delay:Math.min(index,8)*70,useNativeDriver:true});
  animation.start();
  return()=>animation.stop();
 },[index,reduceMotion,progress]);
 return <Animated.View style={{opacity:progress,transform:[{translateY:progress.interpolate({inputRange:[0,1],outputRange:[8,0]})}]}}>{children}</Animated.View>;
}

function ProgressTrack({bar,color,C}:{bar:WelcomeBackProgressBar;color:string;C:ThemeColors}){
 const before=Math.round(bar.gainedFrom*1000)/10,gained=Math.max(0,Math.round((bar.fraction-bar.gainedFrom)*1000)/10);
 return <View style={{height:8,borderRadius:4,backgroundColor:C.stage,overflow:'hidden',flexDirection:'row'}}>
  <View style={{width:`${before}%`,backgroundColor:C.lineStrong}}/>
  <View style={{width:`${gained}%`,backgroundColor:color}}/>
 </View>;
}

/**
 * The rewards report, used after time away and after collecting in game: status first, then headline numbers, the biggest
 * moments, progress bars and a loot grid. Rewards are already committed; this
 * only presents them. Handles one activity or a finished activity queue.
 */
export function WelcomeBackSummary({reward,activity,report,progressionMoments,numberMode,reduceMotion,compact,classAccent,collected=false}:{/** Shown right after pressing Collect in game, instead of after time away. Same layout, different heading. */collected?:boolean;reward:RewardBundle;activity:ActiveActivity|null;report?:WelcomeBackProgressReport;progressionMoments:readonly RewardProgressionMoment[];numberMode:NumberMode;reduceMotion:boolean;compact:boolean;classAccent:string}){
 const {gt,gl,language}=useGameplayText();
 const C=useGameTheme(),s=useMemo(()=>makeStyles(C),[C]);
 const [showAllLoot,setShowAllLoot]=useState(false),[pickedLoot,setPickedLoot]=useState<string|null>(null),[gridWidth,setGridWidth]=useState(0);
 useEffect(()=>{setShowAllLoot(false);setPickedLoot(null);},[reward]);
 const fmt=(value:number)=>formatGameNumber(value,numberMode,language);
 const itemName=(itemId:string)=>localizedItemName(language,itemId);

 const queue=reward.activityResults,current=reward.continuingActivity;
 const status=welcomeBackStatus(reward,activity,report),xpPerHour=welcomeBackXpPerHour(reward);
 const duration=localizedCompactDuration(language,awayDuration(reward.elapsedSeconds));
 const heroActivity:{kind:ActivityKind;targetId:string}|null=queue?(current??queue[queue.length-1]?.activity??null):activity;
 const heroMonster=heroActivity?.kind==='combat'?MONSTERS.find(row=>row.id===heroActivity.targetId):undefined;
 const progressText=gt('{duration} of progress',{duration});
 const collectedTitle=queue?gt("Activity summary"):activity?gl(activityTargetLabel(activity)):gt("REWARDS COLLECTED");
 const collectedSubtitle=queue?gt('{count} activities · {duration}',{count:queue.length,duration}):activity?gl(kindLabel(activity.kind))+' · '+progressText:progressText;
 const subtitle=collected?collectedSubtitle:queue?gt('{count} activities · {duration}',{count:queue.length,duration}):activity?[gl(kindLabel(activity.kind)),gl(activityTargetLabel(activity)),duration].join(' · '):duration;
 const combatOnly=queue?queue.every(row=>row.activity.kind==='combat'):activity?.kind==='combat';
 const actionCount=reward.kills||reward.craftingActions||reward.faithActions||reward.trainingActions||0;

 const statusText=status.kind==='running'?gt("Still active")
  :status.kind==='queue_running'?gt('Still {activity}',{activity:gl(kindLabel(status.continuingKind??''))})
  :status.kind==='queue_goals_done'?gt('ALL QUEUE GOALS COMPLETED')+' · '+gt('Still {activity}',{activity:gl(kindLabel(status.continuingKind??''))})
  :status.kind==='queue_paused'?gt('Queue paused: {reason}',{reason:gl(status.reason)})
  :status.kind==='queue_waiting'?gt('Queued activity waiting: {reason}',{reason:gl(status.reason)})
  :status.kind==='stopped'?gt("Activity stopped safely"):gt("Completed");
 const statusDetail=status.kind==='stopped'?gl(status.reason):undefined;
 const combatLine=!queue&&activity?.kind==='combat'?gt('Finished at {hp} HP · {food} food used',{hp:reward.endHp===undefined?'—':fmt(displayStat(Math.floor(reward.endHp))),food:reward.foodConsumed??0}):undefined;
 const warning=status.tone==='warning',statusColor=warning?C.warning:C.good;

 const lootHighlights=useMemo(()=>rewardLootHighlights(reward),[reward]);
 const highlights:Highlight[]=[];
 const highlightIcon=(name:HighlightIcon,color:string)=><NavigationLinework name={name} size={compact?24:28} color={color}/>;
 const momentRank=(moment:RewardProgressionMoment)=>moment.kind==='character_level'?0:moment.kind==='mastery_rank'&&moment.mastered?1:moment.kind==='skill_level'?2:3;
 const momentRows=[...progressionMoments].sort((a,b)=>momentRank(a)-momentRank(b)).map(moment=>{const major=momentRank(moment)<=2;
  const mastery=moment.kind==='mastery_rank',character=moment.kind==='character_level',mastered=mastery&&moment.mastered;
  const accent=character?C.accent:mastered?C.special:mastery?C.info:C.good,surface=character?C.accentSurface:mastered?C.specialSurface:mastery?C.infoSurface:C.goodSurface;
  const unlocks=moment.unlocks.map(gl),extra=unlocks.length>2?' · '+gt('+{count} more',{count:unlocks.length-2}):'';
  return {major,key:'moment:'+moment.kind+':'+moment.id,accent,surface,
   art:highlightIcon(progressionHighlightIcon(moment),accent),
   title:gl(moment.label),detail:unlocks.length?gt('Unlocked · {items}',{items:unlocks.slice(0,2).join(language==='zh'?'、':', ')})+extra:undefined,
   trailing:<Text style={[s.trailingText,{color:accent}]}>{mastery?'R':gt('Lv')+' '}{moment.beforeLevel} → {mastery?'R':''}{moment.afterLevel}</Text>};
 });
 highlights.push(...momentRows.filter(row=>row.major));
 for(const entry of reward.companionUnlocks??[]){const art=companionArtSource(entry.companionId);highlights.push({key:'companion:'+entry.companionId,accent:C.info,surface:C.infoSurface,art:art?<Image source={art} resizeMode="contain" style={s.artImage}/>:highlightIcon('rewardCompanion',C.info),title:contentText(language,entry.name),detail:`${gl(entry.rarity).toLocaleUpperCase(language)} · ${gl(entry.role).toLocaleUpperCase(language)} · ${gt('Combat Companion')}`,trailing:<StatusPill label={gt("New").toLocaleUpperCase(language)} tone="special"/>});}
 for(const drop of reward.petDrops??[]){const def=COLLECTIBLES.find(row=>row.id===drop.petId),art=petArtSource(drop.petId);highlights.push({key:'pet:'+drop.petId,accent:C.good,surface:C.goodSurface,art:art?<Image source={art} resizeMode="contain" style={s.artImage}/>:highlightIcon('companions',C.good),title:contentText(language,drop.name),detail:def?gt('{target} · +{passive}% passive · +{active}% active',{target:gl(COLLECTIBLE_TARGET_LABELS[def.target]),passive:(def.ownedBps/100).toFixed(2),active:(def.activeBps/100).toFixed(2)}):gt("Added to your pet collection"),trailing:<StatusPill label={gt("New").toLocaleUpperCase(language)} tone="special"/>});}
 for(const row of lootHighlights.filter(entry=>entry.spotlight)){
  const item=itemDef(row.itemId),meta=rarityMeta(row.rarity);
  highlights.push({key:'loot:'+row.itemId,accent:meta.color,surface:meta.surface,
   art:item.type==='gear'&&hasEquipmentArtwork(item)?<EquipmentArtwork item={item} compact framed={false}/>:hasResourceArtwork(row.itemId)?<ResourceArtwork itemId={row.itemId} size={compact?30:34} framed={false}/>:highlightIcon(item.type==='gear'?'skillCombat':item.type==='gem'?'rewardGem':'supplies',meta.color),
   title:localizedItemName(language,row.itemId),titleColor:rarityNameColor(row.rarity,C.dark,C.text),
   detail:`${gl(meta.label).toLocaleUpperCase(language)} · ${gl(row.type).toLocaleUpperCase(language)}`,
   trailing:<Text style={[s.trailingText,{color:meta.color}]}>×{fmt(row.quantity)}</Text>});
 }
 highlights.push(...momentRows.filter(row=>!row.major));
 for(const find of report?.rareDiscoveries??[])highlights.push({key:'find:'+find.findId,accent:C.special,surface:C.specialSurface,art:highlightIcon('rewardGem',C.special),title:contentText(language,find.name),detail:`${gl(find.rarity).toLocaleUpperCase(language)} · ${gl(find.rewardLabel)}`,trailing:<StatusPill label={gt("New").toLocaleUpperCase(language)} tone="special"/>});
 for(const find of (reward.eventDiscoveries??[]).filter(row=>row.quantity>0))highlights.push({key:'event-find:'+find.eventId+':'+find.discoveryId,accent:C.special,surface:C.specialSurface,art:<EventDiscoveryArtwork eventId={find.eventId} discoveryId={find.discoveryId} size={compact?30:34}/>,title:gt('Rare discovery · {name}',{name:contentText(language,find.name)}),trailing:<Text style={[s.trailingText,{color:C.special}]}>×{fmt(find.quantity)}</Text>});
 for(const order of (report?.weeklyOrderChanges??[]).filter(row=>row.completed))highlights.push({key:'order:'+order.orderId,accent:C.good,surface:C.goodSurface,art:highlightIcon('quests',C.good),title:gl(order.title),detail:`${order.afterProgress} / ${order.target}`,trailing:<StatusPill label={gt("COMPLETE")} tone="good"/>});
 (report?.milestones??[]).forEach((milestone,index)=>highlights.push({key:'milestone:'+index,accent:C.accent,surface:C.accentSurface,art:highlightIcon('trophy',C.accent),title:gl(milestone)}));

 const skillRows=report?.skillChanges??[],masteryRows=report?.masteryChanges??[],openOrders=(report?.weeklyOrderChanges??[]).filter(row=>!row.completed);
 const classXpTotal=(reward.classSkillXp??[]).reduce((sum,row)=>sum+Math.max(0,row.xp),0);
 const hasProgress=skillRows.length||masteryRows.length||openOrders.length||classXpTotal>0||reward.trainingActions!==undefined;

 const tiles:LootTile[]=[
  ...lootHighlights.filter(row=>row.quantity>0).map(row=>{const meta=row.rarity!=='common'?rarityMeta(row.rarity):undefined;return {key:row.itemId,name:itemName(row.itemId),quantity:row.quantity,art:<ItemArtwork itemId={row.itemId} size={compact?28:32}/>,color:meta?.color,surface:meta?.surface,testID:'reward-loot-'+row.itemId};}),
  ...eventDropTotals(reward.eventDrops).map(row=>({key:'event:'+row.eventId+':'+row.currencyId,name:contentText(language,row.name),quantity:row.quantity,art:<EventCurrencyArtwork eventId={row.eventId} size={compact?24:28}/>,color:C.accent,surface:C.accentSurface})),
 ];
 const columns=compact?5:6,gap=6,collapsedCount=columns*2-1,overflow=tiles.length>columns*2&&!showAllLoot;
 const visibleTiles=overflow?tiles.slice(0,collapsedCount):tiles,hiddenCount=tiles.length-visibleTiles.length;
 const tileSize=gridWidth>0?Math.floor((gridWidth-gap*(columns-1))/columns):compact?52:54;
 const picked=tiles.find(tile=>tile.key===pickedLoot);
 const segmentColors=[C.info,C.accent,C.special,C.good,C.warning];

 let section=0;
 return <View style={[s.root,compact&&s.rootCompact]}>
  <Reveal index={section++} reduceMotion={reduceMotion}>
   <View style={s.hero}>
    <View style={[s.heroArt,compact&&s.heroArtCompact]}>{heroMonster?<MonsterPortraitFrame monster={heroMonster} size={compact?40:46} framed={false}/>:heroActivity?<ActivityArtwork id={activityIconId(heroActivity)} size={compact?34:38}/>:<Text style={[s.glyph,{color:C.accent}]}>✦</Text>}</View>
    <View style={s.flex}>
     {collected?<Text testID="reward-collected" style={s.eyebrow}>{gt("REWARDS COLLECTED")}</Text>:<Text testID="reward-offline-progress" style={s.eyebrow}>{gt("OFFLINE PROGRESS")}</Text>}
     <Text accessibilityRole="header" numberOfLines={2} style={[s.title,compact&&s.titleCompact]}>{collected?collectedTitle:gt("Welcome back")}</Text>
     <Text style={s.subtitle}>{subtitle}</Text>
    </View>
   </View>
  </Reveal>

  <Reveal index={section++} reduceMotion={reduceMotion}>
   <View style={{gap:6}}>
    <View accessibilityRole="summary" style={[s.status,{borderColor:statusColor,backgroundColor:warning?C.warningSurface:C.goodSurface}]}>
     <View style={s.statusHead}>
      <Text style={[s.statusMark,{color:statusColor}]}>{warning?'!':'●'}</Text>
      <Text style={[s.statusText,{color:statusColor}]}>{statusText}</Text>
      {!warning&&xpPerHour!==undefined?<Text style={[s.statusRate,{color:statusColor}]}>{gt('{value} XP/h',{value:fmt(xpPerHour)})}</Text>:null}
     </View>
     {statusDetail?<Text style={[s.statusDetail,{color:statusColor}]}>{statusDetail}</Text>:null}
     {combatLine?<Text style={[s.statusDetail,{color:warning?C.warning:C.muted}]}>{combatLine}</Text>:null}
    </View>
    {reward.offlineCapReached?<Text style={s.warningLine}>{gt("Offline limit reached. Additional time away earned no rewards.")}</Text>:null}
    {report?.overflowed?<Text style={s.warningLine}>{gt("Some rewards were routed to Overflow because storage filled while you were away.")}</Text>:null}
   </View>
  </Reveal>

  <Reveal index={section++} reduceMotion={reduceMotion}>
   <View style={s.stats}>
    <View style={s.stat}><Text numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.7} style={[s.statValue,compact&&s.statValueCompact,{color:C.good}]}>+{fmt(reward.xp)}</Text><Text style={s.statLabel}>{localizedXpUnit(language).toLocaleUpperCase(language)}</Text></View>
    {reward.gold>0?<View style={s.stat}><Text numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.7} style={[s.statValue,compact&&s.statValueCompact,{color:C.accent}]}>+{fmt(reward.gold)}</Text><Text style={s.statLabel}>{gt("Gold").toLocaleUpperCase(language)}</Text></View>:null}
    {actionCount>0?<View style={s.stat}><Text numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.7} style={[s.statValue,compact&&s.statValueCompact]}>{fmt(actionCount)}</Text><Text style={s.statLabel}>{combatOnly&&reward.kills?gt("Kills").toLocaleUpperCase(language):contextText(language,'actionsDone',gt("ACTIONS"))}</Text></View>:null}
    {/* Food used is already stated in the stopped-safely line above, where it
        sits beside the ending HP that explains it. A fourth tile only wrapped
        onto its own row and repeated the number. */}
   </View>
  </Reveal>

  <Reveal index={section++} reduceMotion={reduceMotion}>
   <View style={{gap:8}}>
    <Text accessibilityRole="header" style={s.heading}>{gl('LOOT GATHERED')}</Text>
    {tiles.length?<View onLayout={(event:LayoutChangeEvent)=>setGridWidth(event.nativeEvent.layout.width)} style={[s.grid,{gap}]}>
     {visibleTiles.map(tile=>{const selected=tile.key===pickedLoot;return <Pressable key={tile.key} accessibilityRole="button" accessibilityLabel={`${tile.name} ×${fmt(tile.quantity)}`} accessibilityState={{selected}} onPress={()=>setPickedLoot(value=>value===tile.key?null:tile.key)} style={({pressed})=>[s.tile,{width:tileSize,height:tileSize},tile.color?{borderColor:tile.color,borderWidth:1.5}:null,tile.surface?{backgroundColor:tile.surface}:null,selected&&{borderColor:C.selectionLine,borderWidth:2},pressed&&s.pressed]}>
      {tile.art}
      <Text testID={tile.testID} numberOfLines={1} style={s.tileQuantity}>{fmt(tile.quantity)}</Text>
     </Pressable>;})}
     {hiddenCount>0||showAllLoot&&tiles.length>columns*2?<Pressable accessibilityRole="button" accessibilityLabel={hiddenCount>0?gt('Show {count} more',{count:hiddenCount}):gt("Show less")} onPress={()=>setShowAllLoot(value=>!value)} style={({pressed})=>[s.tile,s.moreTile,{width:tileSize,height:tileSize},pressed&&s.pressed]}>
      <Text style={s.moreText}>{hiddenCount>0?`+${hiddenCount}`:'−'}</Text>
     </Pressable>:null}
    </View>:<Text style={s.rowMeta}>{gt("No material, equipment, pet, companion, or event drops this time.")}</Text>}
    {picked?<Text accessibilityLiveRegion="polite" style={[s.pickedText,picked.color?{color:picked.color}:null]}>{picked.name} ×{fmt(picked.quantity)}</Text>:null}
   </View>
  </Reveal>

  {queue?<Reveal index={section++} reduceMotion={reduceMotion}>
   <View style={s.panel}>
    <Text accessibilityRole="header" style={s.heading}>{gt("Activity timeline").toLocaleUpperCase(language)}</Text>
    <View style={s.segments}>{queueSegmentShares(reward).map((share,index)=><View key={index} style={{flex:Math.max(share,0.02),backgroundColor:segmentColors[index%segmentColors.length]}}/>)}</View>
    {queue.map((row,index)=>{
     const monster=row.activity.kind==='combat'?MONSTERS.find(entry=>entry.id===row.activity.targetId):undefined,last=index===queue.length-1;
     const continuing=Boolean(current&&last&&row.activity.kind===current.kind&&row.activity.targetId===current.targetId);
     const rowStatus=row.goalReached?gt("Goal reached"):row.reward.stoppedReason?gl(row.reward.stoppedReason):continuing?gt("Still active"):gt("Completed");
     return <View key={index} style={s.queueRow}>
      <View style={[s.queueDot,{backgroundColor:segmentColors[index%segmentColors.length]}]}/>
      {monster?<MonsterPortraitFrame monster={monster} size={28} framed={false}/>:<ActivityArtwork id={activityIconId(row.activity)} size={28}/>}
      <View style={s.flex}>
       <Text numberOfLines={2} style={s.rowTitle}>{gl(activityTargetLabel(row.activity))}</Text>
       <Text style={[s.rowMeta,row.goalReached&&{color:C.good},row.reward.stoppedReason?{color:C.warning}:null]}>{rowStatus} · {localizedCompactDuration(language,awayDuration(row.reward.elapsedSeconds))}</Text>
      </View>
      <Text style={s.rowValue}>+{fmt(row.reward.xp)} {localizedXpUnit(language)}</Text>
     </View>;
    })}
    {reward.pendingQueue?.map((entry,index)=><Text key={'pending:'+index} style={s.rowMeta}>{gt('Waiting · {activity}',{activity:gl(activityQueueLabel(entry))})}</Text>)}
   </View>
  </Reveal>:null}

  {hasProgress?<Reveal index={section+highlights.length} reduceMotion={reduceMotion}>
   <View style={s.panel}>
    <Text accessibilityRole="header" style={s.heading}>{gt("Progress").toLocaleUpperCase(language)}</Text>
    {skillRows.map(row=>{const bar=skillProgressBar(row);return <View key={row.skillId} style={s.barRow}>
     <View style={s.barHead}><Text style={s.rowTitle}>{displayLabel(gl(row.skillId.replace(/_/g,' ')))}</Text><Text style={s.rowMeta}>{bar.maxed?gt('Lv {level} · Max',{level:bar.level}):gt('Lv {level} · {percent}% to {next}',{level:bar.level,percent:Math.floor(bar.fraction*100),next:bar.next??bar.level})} · +{fmt(row.xpGained)}</Text></View>
     <ProgressTrack bar={bar} color={C.good} C={C}/>
    </View>;})}
    {masteryRows.map(row=>{const bar=masteryProgressBar(row);return <View key={row.actionId} style={s.barRow}>
     <View style={s.barHead}><Text style={s.rowTitle}>{gl(rewardSourceLabel(row.actionId))}</Text><Text style={s.rowMeta}>{bar.maxed?gt('R{rank} · Mastered',{rank:bar.level}):gt('R{rank} · {percent}% to R{next}',{rank:bar.level,percent:Math.floor(bar.fraction*100),next:bar.next??bar.level})}</Text></View>
     <ProgressTrack bar={bar} color={C.info} C={C}/>
    </View>;})}
    {openOrders.map(row=>{const target=Math.max(1,row.target),bar={level:0,fraction:Math.min(1,row.afterProgress/target),gainedFrom:Math.min(1,row.beforeProgress/target),maxed:false};return <View key={row.orderId} style={s.barRow}>
     <View style={s.barHead}><Text style={s.rowTitle}>{gl(row.title)}</Text><Text style={s.rowMeta}>{row.afterProgress} / {row.target}</Text></View>
     <ProgressTrack bar={bar} color={C.accent} C={C}/>
    </View>;})}
    {classXpTotal>0?<Text style={[s.rowMeta,{color:classAccent}]}>✦ {gt('{skill}: +{xp} class XP',{skill:'Combat',xp:fmt(classXpTotal)})}</Text>:null}
    {reward.trainingActions!==undefined?<Text style={s.rowMeta}>{gt('Safe training · {count} completed drills',{count:reward.trainingActions})}</Text>:null}
   </View>
  </Reveal>:null}

  {highlights.length?<Reveal index={section+highlights.length+1} reduceMotion={reduceMotion}>
   <View style={{gap:8}}>
    <Text accessibilityRole="header" style={s.heading}>{gt("Highlights").toLocaleUpperCase(language)}</Text>
    {highlights.map((row,index)=><Reveal key={row.key} index={section+highlights.length+1+index} reduceMotion={reduceMotion}>
     <View style={[s.highlight,{borderColor:row.accent,backgroundColor:row.surface}]}>
      <View style={[s.highlightArt,compact&&s.highlightArtCompact]}>{row.art}</View>
      <View style={s.flex}>
       <Text style={[s.highlightTitle,row.titleColor?{color:row.titleColor}:null]}>{row.title}</Text>
       {row.detail?<Text numberOfLines={2} style={[s.highlightDetail,{color:row.accent}]}>{row.detail}</Text>:null}
      </View>
      {row.trailing}
     </View>
    </Reveal>)}
   </View>
  </Reveal>:null}
 </View>;
}

function makeStyles(C:ThemeColors){return StyleSheet.create({
 root:{gap:spacing.md},
 rootCompact:{gap:spacing.sm},
 flex:{flex:1,minWidth:0},
 hero:{flexDirection:'row',alignItems:'center',gap:spacing.md},
 heroArt:{width:56,height:56,borderRadius:radii.md,backgroundColor:C.panel2,borderWidth:1,borderColor:C.lineStrong,alignItems:'center',justifyContent:'center',overflow:'hidden'},
 heroArtCompact:{width:48,height:48},
 eyebrow:{...typography.caption,color:C.accent,fontWeight:'900'},
 title:{...typography.hero,color:C.text},
 titleCompact:{fontSize:23,lineHeight:29},
 subtitle:{...typography.caption,color:C.muted,fontWeight:'700'},
 status:{borderWidth:1,borderRadius:radii.md,paddingHorizontal:spacing.md,paddingVertical:spacing.sm,gap:4},
 statusHead:{flexDirection:'row',alignItems:'center',gap:spacing.sm},
 statusMark:{fontSize:12,fontWeight:'900',width:14,textAlign:'center'},
 statusText:{...typography.bodyStrong,flex:1,fontWeight:'800'},
 statusRate:{...typography.caption,fontWeight:'800'},
 statusDetail:{...typography.caption,paddingLeft:22},
 warningLine:{...typography.caption,color:C.warning,fontWeight:'700',paddingHorizontal:spacing.xs},
 stats:{flexDirection:'row',flexWrap:'wrap',gap:spacing.sm},
 stat:{flexGrow:1,flexBasis:0,minWidth:76,alignItems:'center',backgroundColor:C.panel2,borderWidth:1,borderColor:C.line,borderRadius:radii.md,paddingVertical:spacing.sm,paddingHorizontal:6},
 statValue:{...typography.title,color:C.text,fontWeight:'900'},
 statValueCompact:{fontSize:18,lineHeight:24},
 statLabel:{fontSize:11,lineHeight:14,color:C.muted,fontWeight:'900'},
 heading:{...typography.caption,color:C.accent,fontWeight:'900'},
 panel:{gap:spacing.sm,padding:spacing.md,borderWidth:1,borderColor:C.line,borderRadius:radii.md,backgroundColor:C.panel2},
 segments:{height:8,borderRadius:4,overflow:'hidden',flexDirection:'row',gap:2,backgroundColor:C.stage},
 queueRow:{minHeight:44,flexDirection:'row',alignItems:'center',gap:spacing.sm,borderTopWidth:1,borderTopColor:C.line,paddingTop:6},
 queueDot:{width:6,height:28,borderRadius:3},
 rowTitle:{...typography.bodyStrong,color:C.text},
 rowMeta:{...typography.caption,color:C.muted},
 rowValue:{...typography.caption,color:C.good,fontWeight:'800'},
 highlight:{minHeight:60,flexDirection:'row',alignItems:'center',gap:spacing.md,borderWidth:1,borderRadius:radii.md,paddingHorizontal:spacing.md,paddingVertical:spacing.sm},
 highlightArt:{width:42,height:42,flexShrink:0,borderRadius:radii.sm,backgroundColor:C.stage,alignItems:'center',justifyContent:'center',overflow:'hidden'},
 highlightArtCompact:{width:36,height:36},
 highlightTitle:{...typography.bodyStrong,color:C.text,fontWeight:'900'},
 highlightDetail:{...typography.caption,fontWeight:'700'},
 trailingText:{...typography.bodyStrong,fontWeight:'900'},
 glyph:{fontSize:20,fontWeight:'900',textAlign:'center'},
 artImage:{width:38,height:38},
 barRow:{gap:5},
 barHead:{flexDirection:'row',flexWrap:'wrap',alignItems:'baseline',justifyContent:'space-between',columnGap:spacing.sm},
 grid:{flexDirection:'row',flexWrap:'wrap'},
 tile:{borderRadius:radii.sm,backgroundColor:C.panel2,borderWidth:1,borderColor:C.line,alignItems:'center',justifyContent:'center'},
 tileQuantity:{position:'absolute',right:4,bottom:2,fontSize:11,lineHeight:14,fontWeight:'900',color:C.text,textShadowColor:C.bg,textShadowRadius:3},
 moreTile:{borderStyle:'dashed',borderColor:C.lineStrong,backgroundColor:C.panel},
 moreText:{...typography.bodyStrong,color:C.info,fontWeight:'900'},
 pressed:{opacity:.8},
 pickedText:{...typography.caption,color:C.text,fontWeight:'800'},
});}
