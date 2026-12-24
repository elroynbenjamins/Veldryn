import {countText} from '../i18n/context-text';
import {contentText} from '../i18n/content-text';
import {useGameplayText} from '../i18n/gameplay';
import {useEffect,useMemo,useState} from 'react';
import {AppState,Pressable,StyleSheet,Text,View,useWindowDimensions} from 'react-native';
import type {GameState} from '../core/types';
import type {ForgeCraftResult} from '../core/game-commands';
import {equipmentCraftQueueModel} from '../core/equipment-crafting-queue';
import {TARGET_CRAFTED_GEAR_COPIES_PER_ITEM} from '../core/crafted-gear-instances';
import {equipmentTheme,radii,spacing,typography,type ThemeColors} from '../theme/theme';
import {useGameTheme} from '../theme/ThemeContext';
import {GameButton} from './GameButton';
import {EquipmentActionGlyph} from './EquipmentActionGlyph';
import {ForgeClaimBanner,type ForgeResultAction} from './ForgeResultFeedback';
import {ItemArtwork} from './ItemArtwork';
import {forgeAnticipation} from '../core/progress-anticipation';
import {localizedItemName} from '../i18n/starter-item-names';
import {localizedCompactDuration} from '../i18n/duration-format';
import {textA} from '../i18n/screen-copy-a';

const NOOP=()=>{};

function duration(seconds:number){
  const s=Math.max(0,Math.ceil(seconds));
  if(s<60)return s+'s';
  const m=Math.ceil(s/60);
  return m<60?m+'m':Math.floor(m/60)+'h '+(m%60)+'m';
}

export function EquipmentCraftQueuePanel({state,onClaim,onClaimAll,onCancel,onMoveWaiting,forgeResults,onDismissForgeResults,forgeResultAction,onSetAutoSell}:{state:GameState;onClaim:(jobId:string)=>void;onClaimAll:()=>void;onSetAutoSell?:(enabled:boolean)=>void|Promise<unknown>;onCancel:(jobId:string)=>void;onMoveWaiting:(jobId:string,direction:'up'|'down')=>void;forgeResults?:readonly ForgeCraftResult[]|null;onDismissForgeResults?:()=>void;forgeResultAction?:ForgeResultAction}){
 const {gt,gl,language}=useGameplayText();
  const C=useGameTheme(),E=equipmentTheme(C),s=useMemo(()=>makeStyles(C),[C]);
  const [now,setNow]=useState(Date.now),[projectionVersion,setProjectionVersion]=useState(0),[showUnlocks,setShowUnlocks]=useState(false),[showAutoSell,setShowAutoSell]=useState(false);
   const {width,fontScale}=useWindowDimensions(),narrow=width<380||(language==='de'&&(width<=400||Math.max(fontScale,state.settings.textScale)>=1.2));
   const jobName=(job:{name:string;outputItemId?:string;forgeKind:string})=>job.outputItemId&&job.forgeKind!=='gem'?localizedItemName(language,job.outputItemId):contentText(language,job.name);
   const timeLabel=(seconds:number)=>localizedCompactDuration(language,duration(seconds));
   const copy=(source:string,params?:Record<string,string|number>)=>textA(language,source,params);
  const model=useMemo(()=>equipmentCraftQueueModel(state,Date.now()),[state,projectionVersion]);
  const nextTransition=Math.min(...model.jobs.flatMap(job=>job.waiting?[job.startedAtMs]:job.active?[job.completesAtMs]:[]));
  useEffect(()=>{
    if(!Number.isFinite(nextTransition))return;
    let timer:ReturnType<typeof setInterval>|undefined;
    function stop(){
      if(timer!==undefined)clearInterval(timer);
      timer=undefined;
    }
    function tick(){
      const current=Date.now();
      setNow(current);
      if(current>=nextTransition){
        stop();
        setProjectionVersion(version=>version+1);
      }
    }
    function start(){
      stop();
      timer=setInterval(tick,1000);
      tick();
    }
    const subscription=AppState.addEventListener('change',status=>{
      if(status==='active')start();
      else stop();
    });
    if(AppState.currentState===null||AppState.currentState==='active')start();
    return ()=>{stop();subscription.remove();};
  },[nextTransition]);
  const earnedBonus=model.slotInfo.sources.filter(row=>row.id!=='base'&&row.earned).length;
  const readyJobs=model.jobs.filter(job=>job.status==='ready'),activeJobs=model.jobs.filter(job=>job.status==='active'),waitingJobs=model.jobs.filter(job=>job.status==='waiting');
  const mergeOdds=(job:{recipeId:string;combineSuccessChancePercent?:number})=>job.recipeId.startsWith('gem_combine:')
    ?<Text style={[s.mergeOdds,{color:(job.combineSuccessChancePercent??100)>=70?C.good:C.warning}]}>{job.combineSuccessChancePercent??100}% {gt("success chance")}</Text>
    :null;
  return <View style={s.card}>
    <View style={s.head}><View style={s.flex}><Text accessibilityRole="header" style={s.title}>{gt("Crafting Queue")}</Text><Text style={s.meta}>{countText(language,`${model.active}/${model.slotInfo.capacity}`,gl('active'))} · {countText(language,`${model.waiting}/${model.waitingCapacity}`,gl('Waiting'))}{readyJobs.length?' · '+countText(language,readyJobs.length,gt('Ready')):''}</Text></View><View style={[s.slotBadge,{borderColor:model.freeSlots?C.good:C.warning}]}><Text style={[s.slotValue,{color:model.freeSlots?C.good:C.warning}]}>{model.slotInfo.capacity}</Text><Text style={s.slotLabel}>{gt("ACTIVE")}</Text></View></View>
    {!!forgeResults?.length&&<ForgeClaimBanner results={forgeResults} reduceMotion={state.settings.reduceMotion} onDismiss={onDismissForgeResults??NOOP} action={forgeResultAction}/>}
    {readyJobs.length>0&&<View style={[s.group,s.collectGroup]}><View style={s.groupHead}><View style={s.flex}><Text style={s.collectLabel}>{gt("Ready to collect")} · {readyJobs.length}</Text><Text style={s.meta}>{gt("Finished · ready to claim")}</Text></View>{readyJobs.length>1?<GameButton compact title={gt("Claim All")} onPress={onClaimAll}/>:null}</View>{readyJobs.map(job=>
      <View key={job.id} style={[s.job,narrow&&s.jobNarrow,s.jobReady]}>{job.outputItemId?<ItemArtwork itemId={job.outputItemId} size={narrow?34:44}/>:null}<View style={s.flex}><Text numberOfLines={language==='de'?undefined:2} style={s.jobName}>{jobName(job)}</Text>{mergeOdds(job)}<Text style={s.meta}>{gt("Finished · ready to claim")}{job.forgeKind==='equipment'?' · '+gt("Rarity revealed on claim"):job.forgeKind==='tool'?' · '+gt('Tool bonus revealed on claim'):''}</Text></View><GameButton compact title={gt("Claim")} onPress={()=>onClaim(job.id)}/></View>
    )}</View>}

    {activeJobs.length>0&&<View style={s.group}><Text style={s.groupLabel}>{gt("CRAFTING NOW")}</Text>{activeJobs.map(job=>{const remainingSeconds=Math.max(0,Math.ceil((job.completesAtMs-now)/1000));const progress=Math.max(2,Math.min(100,100-(remainingSeconds/job.durationSeconds)*100)),anticipation=forgeAnticipation(remainingSeconds,job.durationSeconds),near=anticipation.band!=='none';return <View key={job.id} style={[s.job,narrow&&s.jobNarrow,near&&s.jobNear]}>{job.outputItemId?<ItemArtwork itemId={job.outputItemId} size={narrow?34:44}/>:null}<View style={s.flex}><Text style={s.jobName}>{jobName(job)}</Text>{mergeOdds(job)}<Text style={[s.meta,near&&s.nearText]}>{near?(anticipation.band==='urgent'?gt("ALMOST DONE ·"):gt("FINISHING SOON ·"))+' ':''}{copy('{remaining} remaining · {craft} craft',{remaining:timeLabel(remainingSeconds),craft:timeLabel(job.durationSeconds)})}</Text><View style={s.track}><View style={[s.fill,near&&s.fillNear,{width:(progress+'%') as `${number}%`}]}/></View></View><View style={s.jobActions}><Text style={[s.running,near&&s.runningNear]}>{near?gt("SOON"):gt("Crafting").toLocaleUpperCase(language)}</Text><GameButton compact title={gt("Cancel")} tone="secondary" onPress={()=>onCancel(job.id)}/><Text style={s.refundHint}>{gt('No Gold refunded')}</Text></View></View>})}</View>}

    {waitingJobs.length>0&&<View style={s.group}><View style={s.groupHead}><Text style={s.groupLabel}>{gt("WAITING BACKLOG")}</Text><Text style={s.meta}>{waitingJobs.length}/{model.waitingCapacity}</Text></View>{waitingJobs.map((job,index)=><View key={job.id} style={[s.job,narrow&&s.jobNarrow,s.jobWaiting,narrow&&s.waitJobNarrow]}>{job.outputItemId?<ItemArtwork itemId={job.outputItemId} size={narrow?34:44}/>:null}<View style={s.waitBadge}><Text style={s.waitNumber}>#{job.waitingPosition}</Text><Text style={s.waitText}>{gt("WAIT")}</Text></View><View style={s.flex}><Text style={s.jobName}>{jobName(job)}</Text>{mergeOdds(job)}<Text style={s.meta}>{copy('Starts in ~{time} · {craft} craft',{time:timeLabel(Math.max(0,(job.startedAtMs-now)/1000)),craft:timeLabel(job.durationSeconds)})}</Text><Text style={s.waitRefund}>{gt("Reserved · materials returned on cancel; no Gold")}</Text></View><View style={[s.waitActions,narrow&&s.waitActionsNarrow]}><View style={s.priorityRow}><Pressable accessibilityRole="button" accessibilityLabel={copy('Move {name} earlier',{name:jobName(job)})} accessibilityState={{disabled:index===0}} disabled={index===0} onPress={()=>onMoveWaiting(job.id,'up')} style={[s.priority,index===0&&s.disabled]}><EquipmentActionGlyph name="up" color={C.text}/></Pressable><Pressable accessibilityRole="button" accessibilityLabel={copy('Move {name} later',{name:jobName(job)})} accessibilityState={{disabled:index===waitingJobs.length-1}} disabled={index===waitingJobs.length-1} onPress={()=>onMoveWaiting(job.id,'down')} style={[s.priority,index===waitingJobs.length-1&&s.disabled]}><EquipmentActionGlyph name="down" color={C.text}/></Pressable></View><GameButton compact title={gt("Cancel")} tone="secondary" onPress={()=>onCancel(job.id)}/></View></View>)}</View>}

    {!model.jobs.length?<Text style={s.empty}>{gt("No equipment or tools are being crafted. Craft equipment in the Forge Workshop, or tools in Smithing.")}</Text>:null}
    {activeJobs.length+waitingJobs.length>0?<Text style={s.cancelNote}>{gt("Cancelling returns all reserved materials and no Gold.")}</Text>:null}

    <Pressable accessibilityRole="button" accessibilityState={{expanded:showAutoSell}} onPress={()=>setShowAutoSell(value=>!value)} style={s.unlockToggle}>
      <View style={s.flex}><Text style={s.unlockTitle}>{gt("Auto-sell settings")}</Text><Text style={s.meta}>{state.account.craftedGearAutoSellMode==='keep_best_seven'?gt("Auto-sell ON"):gt("Auto-sell OFF")} · {gt("Keep best {count}",{count:TARGET_CRAFTED_GEAR_COPIES_PER_ITEM})}</Text></View>
      <Text style={s.chevron}>{showAutoSell?'−':'+'}</Text>
    </Pressable>
    {showAutoSell?<View style={s.settingsContent}><Text style={s.groupLabel}>{gt('Keep best {count}',{count:TARGET_CRAFTED_GEAR_COPIES_PER_ITEM}).toLocaleUpperCase(language)} · {gt('Per equipment type').toLocaleUpperCase(language)}</Text><Text style={s.meta}>{gl('Optional auto-sell compares rarity and quality for regular gear. At the copy limit, equipment with random bonus stats requires your choice; rolled copies are never auto-sold. Equipped, locked, upgraded and saved-loadout gear remain protected.')}</Text><GameButton compact tone={state.account.craftedGearAutoSellMode==='keep_best_seven'?'primary':'secondary'} title={gt(state.account.craftedGearAutoSellMode==='keep_best_seven'?'Auto-sell ON':'Auto-sell OFF')} disabled={!onSetAutoSell} onPress={()=>onSetAutoSell?.(state.account.craftedGearAutoSellMode!=='keep_best_seven')}/></View>:null}

    <Pressable accessibilityRole="button" accessibilityState={{expanded:showUnlocks}} onPress={()=>setShowUnlocks(value=>!value)} style={s.unlockToggle}><View style={s.flex}><Text style={s.unlockTitle}>{copy('Forge capacity · {active}/{max} active + {waiting} waiting',{active:model.slotInfo.capacity,max:model.slotInfo.max,waiting:model.waitingCapacity})}</Text><Text style={s.meta}>{earnedBonus?copy(earnedBonus===1?'{count} bonus source active':'{count} bonus sources active',{count:earnedBonus}):copy('3 base slots active')}</Text></View><Text style={s.chevron}>{showUnlocks?'−':'+'}</Text></Pressable>
    {showUnlocks&&<View style={s.sources}>{model.slotInfo.sources.map(row=><View key={row.id} style={s.source}><Text style={[s.sourceMark,row.earned?s.earned:s.locked]}>{row.earned?'✓':'○'}</Text><View style={s.flex}><Text style={s.sourceName}>{copy(row.label)}</Text><Text style={s.meta}>{row.id==='base'?copy('+3 base slots'):copy('+1 active slot')+(model.slotInfo.capacity>=model.slotInfo.max&&row.earned?' · '+copy('active cap reached'):'')}</Text></View></View>)}<Text style={s.capNote}>{gt("Forge supports up to {active} active slots and {waiting} waiting jobs.",{active:model.slotInfo.max,waiting:model.waitingCapacity})}</Text></View>}
  </View>;
}

function makeStyles(C:ThemeColors){const E=equipmentTheme(C);return StyleSheet.create({
  card:{gap:spacing.sm,padding:spacing.md,borderWidth:1,borderColor:E.line,borderRadius:radii.md,backgroundColor:E.panel},collectGroup:{padding:spacing.sm,borderWidth:1,borderColor:C.good,borderRadius:radii.sm,backgroundColor:C.goodSurface},collectLabel:{...typography.bodyStrong,fontWeight:'900',color:C.good},settingsContent:{gap:6,padding:spacing.sm,backgroundColor:C.panel2,borderRadius:radii.sm},
  head:{flexDirection:'row',alignItems:'center',gap:spacing.sm},flex:{flex:1,minWidth:0},eyebrow:{...typography.caption,color:E.goldSoft,fontWeight:'900'},title:{...typography.title,color:C.text},meta:{...typography.caption,color:C.muted},
  slotBadge:{width:58,minHeight:48,alignItems:'center',justifyContent:'center',borderWidth:1,borderRadius:radii.sm,backgroundColor:C.panel2},slotValue:{fontSize:20,lineHeight:23,fontWeight:'900'},slotLabel:{fontSize:11,color:C.muted,fontWeight:'900'},
  group:{gap:5},groupHead:{flexDirection:'row',justifyContent:'space-between',alignItems:'center'},groupLabel:{fontSize:11,lineHeight:14,color:C.muted,fontWeight:'900'},
  jobNarrow:{minHeight:56,gap:6,padding:6},refundHint:{fontSize:11,color:C.muted,textAlign:'right'},job:{minHeight:64,flexDirection:'row',alignItems:'center',gap:spacing.sm,padding:spacing.sm,borderWidth:1,borderColor:C.line,borderRadius:radii.sm,backgroundColor:C.panel2},jobReady:{borderColor:C.good,backgroundColor:C.goodSurface},jobWaiting:{borderColor:C.info,backgroundColor:C.infoSurface},jobNear:{borderColor:C.good,backgroundColor:C.goodSurface},jobName:{...typography.bodyStrong,color:C.text},mergeOdds:{...typography.caption,fontWeight:'900',letterSpacing:.15},jobActions:{alignItems:'flex-end',gap:4},running:{...typography.caption,color:E.goldSoft,fontWeight:'900'},runningNear:{color:C.good},nearText:{color:C.good,fontWeight:'900'},
  track:{height:5,marginTop:5,borderRadius:99,backgroundColor:C.bg,overflow:'hidden'},fill:{height:'100%',backgroundColor:E.selectedLine},fillNear:{backgroundColor:C.good},empty:{...typography.body,color:C.muted,paddingVertical:4},cancelNote:{fontSize:11,lineHeight:13,color:C.muted},
  waitBadge:{width:38,minHeight:42,alignItems:'center',justifyContent:'center',borderWidth:1,borderColor:C.info,borderRadius:radii.sm},waitNumber:{fontSize:12,color:C.info,fontWeight:'900'},waitText:{fontSize:11,color:C.muted,fontWeight:'900'},waitRefund:{fontSize:11,lineHeight:14,color:C.good,fontWeight:'800'},waitActions:{alignItems:'flex-end',gap:4},waitJobNarrow:{flexWrap:'wrap'},waitActionsNarrow:{width:'100%',flexDirection:'row',justifyContent:'flex-end',alignItems:'center'},priorityRow:{flexDirection:'row',gap:4},priority:{width:44,height:44,alignItems:'center',justifyContent:'center',borderWidth:1,borderColor:C.line,borderRadius:radii.sm,backgroundColor:C.bg},priorityText:{fontSize:16,lineHeight:18,color:C.text,fontWeight:'900'},disabled:{opacity:.3},
  unlockToggle:{minHeight:44,flexDirection:'row',alignItems:'center',gap:8,borderTopWidth:1,borderTopColor:C.line,paddingTop:spacing.sm},unlockTitle:{...typography.bodyStrong,color:C.text},chevron:{fontSize:18,color:C.muted,fontWeight:'900'},
  sources:{gap:4},source:{minHeight:36,flexDirection:'row',alignItems:'center',gap:8},sourceMark:{width:18,textAlign:'center',fontWeight:'900'},earned:{color:C.good},locked:{color:C.muted},sourceName:{...typography.caption,color:C.text,fontWeight:'800'},capNote:{fontSize:11,lineHeight:13,color:C.muted,paddingTop:4},
});}
