import {contextText} from '../i18n/context-text';
import {unitLabel} from '../i18n/unit-labels';
import {recentScreenText} from '../i18n/recent-screens';
import {useGameplayText} from '../i18n/gameplay';
import {localizedItemName} from '../i18n/starter-item-names';
import {useMemo,useState} from 'react';
import {ResourceCodexDetailSheet} from '../screens/ResourceCodexScreen';
import {resourceCodexEntryById} from '../core/resource-codex';
import {Image,Pressable,StyleSheet,Text,View} from 'react-native';
import type {GameState,GatheringSkillId} from '../core/types';
import {GATHERING,RECIPES} from '../content/skills';
import {HERB_NODES} from '../content/herbalism';
import type {Language} from '../i18n/languages';
import {currentRegionId} from '../core/combat-region';
import {WORLD_ZONES} from '../content/world-map';
import {gatheringNodeAvailability} from '../core/regional-gathering';
import {formatGameNumber} from '../core/number-format';
import {ResourceArtwork} from './ResourceArtwork';
import {type ThemeColors} from '../theme/theme';
import {useGameTheme} from '../theme/ThemeContext';
import {gatheringProgressionAction} from '../core/skill-progression-navigation';
import type {WorkingTowardDestination} from '../core/working-toward';
import {gatheringBalanceProjection} from '../core/balance-projection';
import {gatheringDropPercent,gatheringDropPreview,type GatheringDropPreviewRow} from '../core/gathering-drop-preview';
import {petArtSource} from '../theme/pet-art';
import {QueueActivitySheet} from './QueueActivitySheet';
import type {GameCommand} from '../core/game-commands';
import {activityQueueCapacity} from '../core/activity-queue';
import {progressionText} from '../i18n/progression';
import {EARLY_ACTION_FULL_PACE_LEVEL,earlyActionSpeedPercent} from '../core/early-action-pacing';

const IRONWOOD_T2_BINDING_RECIPE=RECIPES.find(recipe=>recipe.id==='BREW_IRONWOOD_BINDING_RESIN');

/** A normal gathering skill is deliberately one tap: select a resource and begin. */
export function GatheringActivityList({state,skillId,skillLevel,preferredActionId,startingGatherId,onGather,onQueue,onQueueCommand,onNavigate,currentRegionOnly=false,showInstruction=true}:{state:GameState;skillId:GatheringSkillId;skillLevel:number;preferredActionId?:string;startingGatherId?:string|null;onGather:(id:string)=>void;onQueue?:(id:string)=>void;onQueueCommand?:(command:GameCommand)=>Promise<void>;onNavigate?:(destination:WorkingTowardDestination)=>void;currentRegionOnly?:boolean;showInstruction?:boolean}){
 const {gt,gl,language}=useGameplayText();
 const C=useGameTheme(),s=useMemo(()=>makeStyles(C),[C]);
 const [expandedDropId,setExpandedDropId]=useState<string|null>(null),[materialId,setMaterialId]=useState<string|null>(null);
 // New players see what they can do now; locked resources stay one tap away.
 const [doableOnly,setDoableOnly]=useState(true);
 const [queueTarget,setQueueTarget]=useState<string|null>(null);
 const regionId=currentRegionId(state),region=WORLD_ZONES.find(row=>row.id===regionId)??WORLD_ZONES[0];
 // Use one availability rule for every profession and both gathering screens.
 const entries=useMemo(()=>[...GATHERING,...HERB_NODES]
  .filter(activity=>activity.skillId===skillId&&(!currentRegionOnly||activity.zoneId===region.id))
  .map(activity=>gatheringNodeAvailability(state,activity,skillLevel))
  .sort((a,b)=>a.rank-b.rank||Number(b.activity.id===preferredActionId)-Number(a.activity.id===preferredActionId)||a.activity.unlockLevel-b.activity.unlockLevel)
  .map(entry=>({...entry,cycleSeconds:entry.readyHere&&!entry.active?Math.ceil(gatheringBalanceProjection(state,entry.activity,0).cycleSeconds):0})),
  [state,skillId,skillLevel,currentRegionOnly,region.id,preferredActionId]);
 const earlyPacePercent=earlyActionSpeedPercent(skillLevel);
 const queueFull=(state.character?.activityQueue?.length??0)>=activityQueueCapacity(state);
 const readyCount=entries.filter(entry=>entry.readyHere||entry.active).length;
 const travelCount=entries.filter(entry=>entry.travelReady).length;
 const lockedCount=entries.length-readyCount-travelCount;
 const hideLocked=doableOnly&&readyCount+travelCount>0;
 const visibleEntries=hideLocked?entries.filter(entry=>entry.readyHere||entry.travelReady||entry.active||entry.activity.id===preferredActionId):entries;
 const stock=(itemId:string)=>[...state.inventory.stacks,...state.bank.stacks].filter(row=>row.itemId===itemId).reduce((total,row)=>total+row.quantity,0);
 return <View style={s.root}>
  {showInstruction?<Text style={s.instruction}>{gt('Ready resources appear first. Travel to other unlocked regions for more.')}</Text>:null}
  {earlyPacePercent>0?<Text style={s.earlyPace}>{recentScreenText(language,'Early practice: actions finish {percent}% faster until this skill reaches Lv {level}.',{percent:earlyPacePercent,level:EARLY_ACTION_FULL_PACE_LEVEL})}</Text>:null}
  {entries.length>0?<View style={s.availabilitySummary}>
   <View style={s.summaryCounts}>
    <Text style={s.summaryReady}>{contextText(language,'gatherable',gt('Ready'))}: {readyCount}</Text>
    {!currentRegionOnly?<Text style={s.summaryTravel}>{contextText(language,'inOtherRegions',gt('Travel'))}: {travelCount}</Text>:null}
    <Text style={s.summaryLocked}>{gt('Locked')}: {lockedCount}</Text>
   </View>
   {lockedCount>0&&readyCount+travelCount>0?<Pressable accessibilityRole="button" accessibilityState={{selected:hideLocked}}
    accessibilityLabel={hideLocked?gt('Show all resources'):gt('Show doable resources only')}
    onPress={()=>setDoableOnly(value=>!value)} style={s.filterButton}>
    <Text style={s.filterText}>{hideLocked?gt('Show locked ({count})',{count:lockedCount}):gt('Hide locked')}</Text>
   </Pressable>:null}
  </View>:null}
  {visibleEntries.map(({activity,cycleSeconds,zone,inCurrentRegion,skillReady,zoneStatus,active,status,readyHere,travelReady,zoneLockReason})=>{
   const starting=startingGatherId===activity.id;
   const canTap=!active&&!(readyHere&&startingGatherId)&&(readyHere||(travelReady&&!!onNavigate)||(status==='skill-locked'&&inCurrentRegion&&!!onNavigate));
   const start=()=>{
    if(active)return;
    setQueueTarget(null);
    if(readyHere){onGather(activity.id);return;}
    if(travelReady){
     onNavigate?.({kind:'skills',skillId,mode:'gathering',actionId:activity.id,regionId:activity.zoneId,quickTravelEligible:true,
      button:gt('Travel to {region}',{region:gl(zone?.name??activity.zoneId)}),
      detail:gt('Travel here to gather {name}.',{name:gl(activity.name)})});
     return;
    }
    if(status==='skill-locked'&&inCurrentRegion)onNavigate?.(gatheringProgressionAction(state,activity).destination);
   };
   const expanded=expandedDropId===activity.id;
   // Drop rows are not assembled until the player expands this resource.
   const drops=expanded?gatheringDropPreview(activity,state):[];
   const activityName=gl(activity.name),resourceName=localizedItemName(language,activity.itemId),regionName=gl(zone?.name??activity.zoneId);
   const locked=!readyHere&&!travelReady&&!active;
   const statusLabel=starting?gt('Starting…'):active?gt('ACTIVE'):readyHere?gt('TAP TO GATHER'):travelReady?gt('CAN TRAVEL')
    :status==='upcoming'?gt('COMING SOON'):status==='zone-locked'?gt('ZONE LOCKED')
    :gt('SKILL LOCKED');
   const missingRequirements:string[]=[];
   if(!skillReady)missingRequirements.push(gt('{skill} Lv {level}',{skill:gl(skillId),level:activity.unlockLevel}));
   if(zoneStatus==='locked')missingRequirements.push(zoneLockReason??gt('Region not unlocked'));
   const detail=active?gt('Gathering now')
    :readyHere?gt('Have: {count} {resource} · {seconds}s',{count:formatGameNumber(stock(activity.itemId),state.settings.numberMode,language),resource:resourceName,seconds:cycleSeconds})
    :travelReady?gt('Ready to gather after travel')
    :status==='upcoming'?gt('Region in development')
    :missingRequirements.join(' · ');
   const actionLabel=active?gt('{name} is currently gathering',{name:activityName})
    :readyHere?gt('Gather {name}',{name:activityName})
    :travelReady?gt('Travel to {region} to gather {name}',{region:regionName,name:activityName})
    :gt('{name} is locked. {reason}',{name:activityName,reason:detail});
   return <View key={activity.id} style={[s.card,readyHere&&s.cardReady,travelReady&&s.cardTravel,active&&s.cardActive,readyHere&&!active&&activity.id===preferredActionId&&s.cardPreferred]}>
    <View style={s.cardRow}>
     <Pressable accessibilityRole="button" testID={'gather-'+activity.id} accessibilityLabel={actionLabel}
      accessibilityState={{disabled:!canTap,busy:starting,selected:active}}
      disabled={!canTap} onPress={start}
      style={({pressed})=>[s.activityTap,locked&&s.cardLocked,pressed&&canTap&&s.pressed]}>
      <ResourceArtwork itemId={activity.itemId} size={34}/>
      <View style={s.copy}>
       <View style={s.topLine}>
        <Text numberOfLines={2} style={s.name}>{activityName}</Text>
        <Text style={s.xp}>{`+${formatGameNumber(Math.round(activity.xp),state.settings.numberMode,state.settings.language)} ${unitLabel(language,'XP')}`}</Text>
       </View>
       <View style={s.metaLine}>
        <Text style={[s.statusTag,(active||readyHere)&&s.statusReady,travelReady&&s.statusTravel,locked&&s.statusLocked]}>{statusLabel}</Text>
        <Text numberOfLines={1} style={s.locationMeta}>{inCurrentRegion?gt('Here'):regionName}</Text>
       </View>
       <Text numberOfLines={2} style={[s.meta,(active||readyHere)&&s.activeMeta]}>{detail}</Text>
       {readyHere&&!active&&activity.id===preferredActionId?<Text style={s.preferredLabel}>{gt('Selected destination')}</Text>:null}
      </View>
     </Pressable>
     <View style={s.inlineActions}>
      {state.activity&&readyHere&&!active&&onQueue?<Pressable accessibilityRole="button" accessibilityLabel={queueFull?gt('Queue full'):gt('Queue')} disabled={queueFull||!!startingGatherId} onPress={()=>onQueueCommand?setQueueTarget(value=>value===activity.id?null:activity.id):onQueue(activity.id)} style={({pressed})=>[s.ghostAction,pressed&&s.ghostPressed,(queueFull||!!startingGatherId)&&s.ghostDisabled]}>
       <Text style={s.ghostLabel}>{queueFull?gt('Queue full'):queueTarget===activity.id?gt('Close'):'+ '+gt('Queue')}</Text>
      </Pressable>:null}
      <Pressable accessibilityRole="button" accessibilityLabel={gt('Drop %')} accessibilityState={{expanded}} onPress={()=>setExpandedDropId(value=>value===activity.id?null:activity.id)} style={({pressed})=>[s.ghostAction,pressed&&s.ghostPressed]}>
       <Text style={[s.ghostLabel,expanded&&s.ghostLabelActive]}>{gt('Drop %')}</Text>
      </Pressable>
     </View>
    </View>
    {queueTarget===activity.id&&!active&&readyHere&&onQueueCommand?<QueueActivitySheet key={activity.id} state={state} entry={{kind:'gathering',targetId:activity.id}} onClose={()=>setQueueTarget(null)} onCommand={onQueueCommand}/>:null}
    {expanded&&queueTarget!==activity.id?<View style={s.dropDetails}>
     {drops.map(drop=><GatheringDropLine key={drop.id} drop={drop} gl={gl} language={language} s={s}
      suffix={drop.kind==='yield'?gt('per action'):drop.kind==='essence'?gt('base chance'):drop.kind==='event_discovery'?gt('per event minute'):drop.kind==='event_currency'?gt('Event'):''}
      petLabel={gt('Pet')} ownedLabel={gt('Owned')} onInspect={drop.itemId&&resourceCodexEntryById(drop.itemId)?()=>setMaterialId(drop.itemId!):undefined}/>)}
     {drops.some(drop=>drop.kind==='pet')?<Text style={s.dropHint}>{drops.some(drop=>drop.kind==='pet'&&drop.locked)?gt('Pet drops unlock with the Pet collection.'):gt('Pet chances are per completed gathering action.')}</Text>:null}
     {drops.some(drop=>drop.kind==='essence')?<Text style={s.dropHint}>{gt('Essence chances are base rates; bonuses may change them.')}</Text>:null}
     {activity.id==='IRONWOOD_TREE'&&IRONWOOD_T2_BINDING_RECIPE?<Pressable accessibilityRole="button" accessibilityLabel={gt('Open Alchemy recipe for {name}',{name:localizedItemName(language,IRONWOOD_T2_BINDING_RECIPE.output.itemId)})} disabled={!onNavigate} onPress={()=>onNavigate?.({kind:'skills',skillId:'alchemy',mode:'crafting',recipeId:IRONWOOD_T2_BINDING_RECIPE.id,button:gt('Open Alchemy'),detail:gt('Craft the T2 equipment binding resin in Alchemy.')})} style={s.relatedCraft}>
      <ResourceArtwork itemId={IRONWOOD_T2_BINDING_RECIPE.output.itemId} size={24} framed={false}/>
      <View style={s.copy}>
       <Text numberOfLines={1} style={s.relatedCraftName}>{gt('T2 equipment')} · {localizedItemName(language,IRONWOOD_T2_BINDING_RECIPE.output.itemId)}</Text>
       <Text style={s.dropHint}>{gt('Alchemy Lv {level} · Crafted, not a Woodcutting drop',{level:IRONWOOD_T2_BINDING_RECIPE.level})}</Text>
      </View>
      {onNavigate?<Text style={s.chevron}>›</Text>:null}
     </Pressable>:null}
    </View>:null}
   </View>;
  })}
  {hideLocked&&visibleEntries.length===0&&entries.length>0?<Text style={s.empty}>{gt('Nothing doable yet. Show all resources to check unlock requirements.')}</Text>:null}
  {!entries.length&&<Text style={s.empty}>{gt('No {skill} resources are configured.',{skill:gl(skillId)})}</Text>}
  {materialId?<ResourceCodexDetailSheet key={materialId} itemId={materialId} state={state} onClose={()=>setMaterialId(null)} onNavigateSource={onNavigate}/>:null}
 </View>;
}

function makeStyles(C:ThemeColors){return StyleSheet.create({
 root:{gap:4},
 instruction:{fontSize:11,lineHeight:16,color:C.muted,textAlign:'center',fontWeight:'600'},
 earlyPace:{fontSize:11,lineHeight:16,color:C.good,textAlign:'center',fontWeight:'700'},
 availabilitySummary:{flexDirection:'row',flexWrap:'wrap',alignItems:'center',justifyContent:'space-between',gap:6,paddingHorizontal:2},
 summaryCounts:{flexDirection:'row',alignItems:'center',flexWrap:'wrap',gap:8},
 filterButton:{minHeight:36,justifyContent:'center',paddingHorizontal:8,borderWidth:1,borderColor:C.lineStrong,borderRadius:6,backgroundColor:C.panel2},
 filterText:{fontSize:11,lineHeight:15,fontWeight:'800',color:C.text},
 summaryReady:{fontSize:11,fontWeight:'800',color:C.good},
 summaryTravel:{fontSize:11,fontWeight:'800',color:C.info},
 summaryLocked:{fontSize:11,fontWeight:'700',color:C.muted},
 card:{minHeight:44,paddingHorizontal:10,paddingVertical:5,borderWidth:1,borderColor:C.line,borderRadius:10,backgroundColor:C.panel},
 cardReady:{borderColor:C.good,backgroundColor:C.goodSurface},cardTravel:{borderColor:C.info,backgroundColor:C.infoSurface},cardActive:{borderColor:C.good,backgroundColor:C.goodSurface},
 cardPreferred:{borderColor:C.info,borderWidth:2},preferredLabel:{fontSize:10,lineHeight:14,color:C.info,fontWeight:'800'},
 cardRow:{flexDirection:'row',alignItems:'center',gap:8},
 inlineActions:{flexShrink:0,alignItems:'flex-end',gap:0},
 ghostAction:{minHeight:44,paddingHorizontal:6,justifyContent:'center',alignItems:'center'},
 ghostPressed:{opacity:.5},ghostDisabled:{opacity:.35},
 ghostLabel:{fontSize:11,lineHeight:15,fontWeight:'800',color:C.accent},
 ghostLabelActive:{color:C.good},
 activityTap:{flex:1,minWidth:0,minHeight:44,flexDirection:'row',alignItems:'center',gap:10},
 cardLocked:{opacity:.75},pressed:{opacity:.76},
 chevron:{color:C.accent,fontSize:17,lineHeight:20,fontWeight:'700'}, 
 copy:{flex:1,minWidth:0,gap:1},
 topLine:{flexDirection:'row',alignItems:'flex-start',justifyContent:'space-between',gap:7,minWidth:0},
 name:{flex:1,minWidth:0,fontSize:14,lineHeight:19,color:C.text,fontWeight:'800',flexShrink:1},
 xp:{flexShrink:0,fontSize:11,lineHeight:18,color:C.accentSoft,fontWeight:'800',textAlign:'right'},
 metaLine:{flexDirection:'row',alignItems:'center',gap:6,minWidth:0},
 statusTag:{fontSize:9,lineHeight:15,fontWeight:'900',letterSpacing:.3,paddingHorizontal:6,paddingVertical:2,borderRadius:6,borderWidth:1,overflow:'hidden',flexShrink:0},
 statusReady:{color:C.good,borderColor:C.good,backgroundColor:C.goodSurface},
 statusTravel:{color:C.info,borderColor:C.info,backgroundColor:C.infoSurface},
 statusLocked:{color:C.warning,borderColor:C.lineStrong,backgroundColor:C.panel2},
 locationMeta:{flex:1,minWidth:0,fontSize:11,lineHeight:16,color:C.muted},
 meta:{minWidth:0,fontSize:11,lineHeight:16,color:C.muted},
 activeMeta:{flex:1,minWidth:0,fontSize:11,lineHeight:16,color:C.good,fontWeight:'800'},
 dropDetails:{marginTop:8,paddingTop:8,borderTopWidth:1,borderColor:C.line,gap:5},
 dropRow:{minHeight:24,flexDirection:'row',alignItems:'center',gap:7},
 dropIcon:{width:20,height:20},dropSymbol:{width:20,fontSize:16,textAlign:'center',color:C.accent},
 dropName:{flex:1,minWidth:0,fontSize:12,lineHeight:17,color:C.text},
 dropRate:{fontSize:11,lineHeight:17,fontWeight:'700',color:C.accentSoft},
 dropHint:{fontSize:10,lineHeight:14,color:C.muted},
 relatedCraft:{minHeight:48,flexDirection:'row',alignItems:'center',gap:8,borderTopWidth:1,borderTopColor:C.line,marginTop:4,paddingTop:8,paddingBottom:2},
 relatedCraftName:{fontSize:11,lineHeight:16,fontWeight:'800',color:C.text},
 empty:{fontSize:13,lineHeight:20,color:C.muted,textAlign:'center',padding:12,borderWidth:1,borderColor:C.line,borderRadius:12,backgroundColor:C.panel}
});}

type GatheringDropStyles=ReturnType<typeof makeStyles>;
function GatheringDropLine({drop,gl,language,s,suffix,petLabel,ownedLabel,onInspect}:{
 drop:GatheringDropPreviewRow;gl:(text:string)=>string;language:Language;s:GatheringDropStyles;
 suffix:string;petLabel:string;ownedLabel:string;onInspect?:()=>void;
}){
 const petSource=drop.petId?petArtSource(drop.petId):undefined;
 const amount=drop.min===drop.max?String(drop.min):`${drop.min}–${drop.max}`;
 const rate=drop.kind==='yield'?`${amount} / ${suffix}`
  :drop.chance!==undefined?`${gatheringDropPercent(drop.chance)}${suffix?' '+suffix:''}`:suffix;
 const content=<>
  {drop.itemId?<ResourceArtwork itemId={drop.itemId} size={20} framed={false}/>:petSource?<Image source={petSource} resizeMode="contain" style={s.dropIcon}/>:<Text style={s.dropSymbol}>✦</Text>}
  <Text numberOfLines={1} style={s.dropName}>{drop.itemId?localizedItemName(language,drop.itemId):gl(drop.name)}{drop.kind==='pet'?` · ${petLabel}${drop.owned?` (${ownedLabel})`:''}`:''}</Text>
  <Text style={s.dropRate}>{rate}</Text>
 </>;
 return onInspect?<Pressable accessibilityRole="button" accessibilityLabel={localizedItemName(language,drop.itemId!)+', '+rate} onPress={onInspect} style={[s.dropRow,{minHeight:40}]}>{content}<Text style={s.chevron}>›</Text></Pressable>:<View style={s.dropRow}>{content}</View>;
}
