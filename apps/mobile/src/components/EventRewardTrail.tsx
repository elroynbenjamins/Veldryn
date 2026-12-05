import {useMemo,useState} from 'react';
import {Pressable,StyleSheet,Text,View,useWindowDimensions} from 'react-native';
import type {EventRewardKind} from '../content/live-events';
import type {GameState} from '../core/types';
import {eventRewardTrail} from '../core/event-reward-trail';
import {eventRewardText,type EventRewardMessage} from '../i18n/event-rewards';
import {useGameLanguage} from '../i18n/GameLanguageProvider';
import {localizeGameplay} from '../i18n/gameplay';
import {formatLocalizedDate,formatLocalizedNumber,type TranslationParams} from '../i18n/translator';
import {useGameTheme} from '../theme/ThemeContext';
import {GameButton} from './GameButton';
import {ProgressMark} from './StateMark';
import {RewardArt} from './EventRewardArt';
import {EventRewardDetails} from './EventRewardDetails';
import {FrostfallAmbient} from './FrostfallAmbient';
import {UiIcon} from './UiIcon';

const rewardKindLabels:Partial<Record<EventRewardKind,EventRewardMessage>>={profile_icon:'Profile icon',pet:'Cosmetic pet',companion:'Combat companion',background:'Profile background',border:'Profile frame',emote:'Emote',title:'Profile title',candy:'Consumable',gold:'Gold',companion_essence:'Companion Essence'};

export function EventRewardTrail({state,now,busy=false,pendingRewardId,onClaim,onClaimAll}:{state:GameState;now:number;busy?:boolean;pendingRewardId?:string|null;onClaim:(id:string)=>unknown;onClaimAll?:()=>unknown}){
 const C=useGameTheme(),language=useGameLanguage(),{width,fontScale}=useWindowDimensions();
 const [selectedId,setSelectedId]=useState<string|null>(null);
 const trail=useMemo(()=>eventRewardTrail(state,now),[state,now]);
 const t=(key:EventRewardMessage,params?:TranslationParams)=>eventRewardText(language,key,params),gl=(text:string)=>localizeGameplay(language,text),n=(value:number)=>formatLocalizedNumber(language,value);
 const narrow=width<360||fontScale>=1.25||(language==='de'&&(width<=400||state.settings.textScale>=1.2));
 if(!trail||!trail.rows.length)return <Text style={[s.meta,{color:C.muted}]}>{t('No personal milestone rewards for this event.')}</Text>;
 const claiming=trail.event.phase==='claiming';
 const frostfall=trail.event.definition.visualKey==='frostfall';
 const readyRows=trail.rows.filter(row=>row.status==='ready');
 const selected=trail.rows.find(row=>row.reward.id===selectedId)??null;
 return <View style={s.root}>
  <View style={s.headingRow}><View style={s.grow}><Text accessibilityRole="header" style={[s.title,language==='de'&&width<=380&&Math.max(fontScale,state.settings.textScale)<=1&&s.germanTitle,{color:C.text}]}>{t('Reward trail')}</Text><Text style={[s.meta,{color:C.muted}]}>{t('Festival reputation')}</Text></View><View style={[s.edition,{borderColor:C.line,backgroundColor:C.panel}]}><Text style={[s.meta,{color:C.muted}]}>{t('{year} edition',{year:trail.edition})}</Text></View></View>
  <View style={s.progressCopy}><Text style={[s.progress,{color:C.text}]}>{n(trail.progress)}<Text style={[s.progressTarget,{color:C.muted}]}> / {n(trail.target)}</Text></Text><Text style={[s.meta,{color:trail.readyCount?C.accent:C.muted}]}>{trail.readyCount?(trail.readyCount===1?t('1 reward ready'):t('{count} rewards ready',{count:n(trail.readyCount)})):t('{claimed} / {total} claimed',{claimed:n(trail.claimedCount),total:n(trail.rows.length)})}</Text></View>
  {!frostfall&&trail.readyCount>1&&onClaimAll?<GameButton compact title={pendingRewardId==='milestones'?t('Claiming…'):t('Claim all ({count})',{count:n(trail.readyCount)})} loading={pendingRewardId==='milestones'} disabled={busy} onPress={onClaimAll}/>:null}
  <View accessibilityRole="progressbar" accessibilityLabel={t('Festival reputation')} accessibilityValue={{min:0,max:Math.max(1,trail.target),now:Math.min(trail.progress,Math.max(1,trail.target)),text:`${n(trail.progress)} / ${n(trail.target)}`}} style={[s.track,{backgroundColor:C.panel2}]}><View style={{height:'100%',width:`${trail.percent}%`,backgroundColor:C.special}}/></View>
  <Text style={[s.meta,{color:C.muted}]}>{trail.allClaimed?t('Your collection is complete'):trail.allUnlocked?t('All personal rewards unlocked'):claiming?t('Reputation earning has ended.'):t('{points} reputation to {reward}',{points:n(trail.remaining),reward:gl(trail.next!.reward.name)})}</Text>
  {claiming?<View style={[s.claimWindow,{backgroundColor:C.infoSurface}]}><Text style={[s.meta,{color:C.info}]}>{t('Claim available rewards before {date}.',{date:formatLocalizedDate(language,trail.event.claimEndsAtMs,{day:'numeric',month:'short'})})}</Text></View>:null}
  {frostfall&&readyRows.length?<View style={[s.readyPanel,{backgroundColor:C.accentSurface,borderColor:C.accent}]}><FrostfallAmbient variant="reward" reduceMotion={state.settings.reduceMotion}/><Text accessibilityRole="header" style={[s.rewardName,{color:C.text}]}>{readyRows.length===1?t('1 reward ready'):t('{count} rewards ready',{count:n(readyRows.length)})}</Text>{readyRows.map(row=><View key={row.reward.id} style={s.readyRow}><Pressable accessibilityRole="button" accessibilityLabel={`${gl('Inspect')} ${gl(row.reward.name)}`} onPress={()=>setSelectedId(row.reward.id)} style={({pressed})=>[s.rewardCopy,{flex:1,minHeight:48},pressed&&{opacity:.76}]}><RewardArt reward={row.reward} definition={trail.event.definition} size={42}/><Text style={[s.rewardName,s.readyName,{color:C.text}]}>{gl(row.reward.name)}</Text><Text accessible={false} style={{color:C.muted,fontSize:22}}>›</Text></Pressable><View style={s.readyAction}><GameButton compact title={pendingRewardId===row.reward.id?t('Claiming…'):t('Claim reward')} disabled={busy} loading={pendingRewardId===row.reward.id} onPress={()=>onClaim(row.reward.id)}/></View></View>)}{readyRows.length>1&&onClaimAll?<GameButton compact title={t('Claim all ({count})',{count:n(readyRows.length)})} loading={pendingRewardId==='milestones'} disabled={busy} onPress={onClaimAll}/>:null}</View>:null}
  <View style={s.trail}>{trail.rows.map((row,index)=>{
   const ready=row.status==='ready',claimed=row.status==='claimed',next=row===trail.next,pending=pendingRewardId===row.reward.id;
   const status=claimed?t('Claimed'):ready?t('Ready to claim'):claiming?t('Not earned · event ended'):next?t('Up next'):t('Locked');
   const color=claimed?C.good:ready?C.accent:C.muted;
   return <View key={row.reward.id} style={s.milestone}>
    <View style={s.rail}>{index<trail.rows.length-1?<View style={[s.connector,{backgroundColor:C.lineStrong}]}/>:null}<View accessible={false} style={[s.node,{backgroundColor:C.panel,borderColor:ready?C.accent:claimed?C.good:C.lineStrong}]}><ProgressMark shape={claimed?'check':ready?'diamond':next&&!claiming?'outline':'dot'} size={17} color={color}/></View></View>
    <View style={[s.reward,{backgroundColor:ready?C.accentSurface:C.panel,borderColor:ready?C.accent:C.line}]}>
     <View style={[s.statusRow,narrow&&s.statusStack]}><Text style={[s.status,{color}]}>{status}</Text><Text style={[s.meta,{color:C.muted}]}>{t('{points} reputation',{points:n(row.points)})}</Text></View>
     <Pressable accessibilityRole="button" accessibilityLabel={`${gl('Inspect')} ${gl(row.reward.name)}`} onPress={()=>setSelectedId(row.reward.id)} style={({pressed})=>[s.rewardCopy,fontScale>=1.5&&s.copyStack,{minHeight:48},pressed&&{opacity:.76}]}><RewardArt reward={row.reward} definition={trail.event.definition} size={narrow?42:48}/><View style={s.grow}><Text accessibilityRole="header" style={[s.rewardName,{color:C.text}]}>{gl(row.reward.name)}</Text><Text style={[s.meta,{color:C.muted}]}>{t(rewardKindLabels[row.reward.kind]??'Reward trail')}{row.reward.quantity!=null?` · ×${n(row.reward.quantity)}`:''}</Text></View><Text accessible={false} style={{color:C.muted,fontSize:22}}>›</Text></Pressable>
     {next&&!claiming?<Text style={[s.meta,{color:C.muted}]}>{t('{points} more reputation needed',{points:n(Math.max(0,row.points-trail.progress))})}</Text>:null}
     {ready&&!frostfall?<GameButton compact title={pending?t('Claiming…'):t('Claim reward')} loading={pending} disabled={busy} onPress={()=>onClaim(row.reward.id)}/>:null}
    </View>
   </View>;
  })}</View>
  <EventRewardDetails milestone={selected} definition={trail.event.definition} progress={trail.progress} status={selected?selected.status==='claimed'?t('Claimed'):selected.status==='ready'?t('Ready to claim'):claiming?t('Not earned · event ended'):t('Locked'):undefined} reduceMotion={state.settings.reduceMotion} onClose={()=>setSelectedId(null)}/>
  {trail.hasGuildRewards?<View style={[s.guildNote,{borderColor:C.line}]}><UiIcon name="guild" size={22}/><Text style={[s.meta,s.grow,{color:C.muted}]}>{t('Guild rewards are separate · Guild → PvE')}</Text></View>:null}
 </View>;
}
const s=StyleSheet.create({readyPanel:{overflow:'hidden',borderWidth:1,borderRadius:12,padding:10,gap:10},readyAction:{width:'100%'},readyName:{flexGrow:1,flexBasis:120,minWidth:0},readyRow:{flexDirection:'row',flexWrap:'wrap',alignItems:'center',gap:8},root:{gap:10},headingRow:{flexDirection:'row',alignItems:'center',flexWrap:'wrap',gap:10},grow:{flex:1,minWidth:0},title:{fontSize:21,lineHeight:27,fontWeight:'800'},germanTitle:{fontSize:20,lineHeight:26},meta:{fontSize:12,lineHeight:18},edition:{paddingHorizontal:9,paddingVertical:5,borderRadius:8,borderWidth:1},progressCopy:{flexDirection:'row',flexWrap:'wrap',justifyContent:'space-between',alignItems:'baseline',gap:8},progress:{fontSize:25,lineHeight:32,fontWeight:'800'},progressTarget:{fontSize:14,fontWeight:'500'},track:{height:6,borderRadius:6,overflow:'hidden'},claimWindow:{padding:10,borderRadius:9},trail:{marginTop:10},milestone:{flexDirection:'row',alignItems:'stretch',gap:10},rail:{width:32,alignItems:'center'},connector:{position:'absolute',top:26,bottom:0,width:1},node:{width:32,height:32,borderWidth:1,borderRadius:16,alignItems:'center',justifyContent:'center',marginTop:1},reward:{flex:1,minWidth:0,borderWidth:1,borderRadius:13,padding:12,gap:10,marginBottom:14},statusRow:{flexDirection:'row',alignItems:'center',justifyContent:'space-between',flexWrap:'wrap',gap:4},statusStack:{flexDirection:'column',alignItems:'flex-start'},status:{fontSize:11,lineHeight:16,fontWeight:'800',letterSpacing:.6},rewardCopy:{flexDirection:'row',alignItems:'center',gap:10},copyStack:{flexDirection:'column',alignItems:'flex-start'},rewardName:{fontSize:15,lineHeight:21,fontWeight:'700'},guildNote:{borderTopWidth:1,paddingTop:14,flexDirection:'row',alignItems:'center',gap:10}});
