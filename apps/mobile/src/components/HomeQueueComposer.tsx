import {useEffect,useMemo,useState} from 'react';
import {Pressable,ScrollView,StyleSheet,Text,View} from 'react-native';
import type {ActivityQueueGoal,GameState,QueuedActivity} from '../core/types';
import {MONSTERS} from '../content/monsters';
import {GATHERING,RECIPES} from '../content/skills';
import {processingRecipeDef} from '../core/processing';
import {HERB_NODES} from '../content/herbalism';
import {ALCHEMY_RECIPES} from '../content/alchemy';
import {FAITH_TIERS} from '../content/faith';
import {WORLD_ZONES} from '../content/world-map';
import {activityQueueAvailableRegions,activityQueueCrossRegionAllowed,activityQueueCapacity,normalizeActivityQueue,queuedActivityPlanningReadiness,queuedActivityReadiness} from '../core/activity-queue';
import {GameModalHeader,GameModalSurface} from './GameModalSurface';
import {GameButton} from './GameButton';
import {QueueActivitySheet} from './QueueActivitySheet';
import {ActivityArtwork} from './ActivityArtwork';
import {MonsterPortraitFrame} from './MonsterPortraitFrame';
import {useGameTheme} from '../theme/ThemeContext';
import {useGameplayText,type GameplayKey} from '../i18n/gameplay';
import {localizedRecipeName} from '../i18n/crafting-recipe-names';
import {radii,spacing,touchTargetMin,type ThemeColors} from '../theme/theme';
import {gameplayAccentV2,identityTintV2,type GameplayDomainV2} from '../theme/gameplay-identity-v2';
import type {ActivityIconId} from '../theme/skill-assets';

type Category='combat'|'gathering'|'faith'|'crafting';
type Candidate={id:string;name:string;subtitle:string;activity:QueuedActivity;level?:number};
type CurrentHandoffPlan={targetId:string;goal?:ActivityQueueGoal;keepCurrentRunning?:true};
type Props={visible:boolean;state:GameState;onClose:()=>void;onAdd:(entry:QueuedActivity,handoff?:CurrentHandoffPlan)=>Promise<boolean>;onOpenSkills:()=>void};

/** One identity per category so the tab, the list heading and the selected row read as the same job family. */
const CATEGORIES=[
 {id:'combat',label:'Combat',icon:'combat',domain:'combat'},
 {id:'gathering',label:'Gathering',icon:'mining',domain:'gathering'},
 {id:'faith',label:'Faith',icon:'faith',domain:'magic'},
 {id:'crafting',label:'Crafting',icon:'smithing',domain:'crafting'},
] as const satisfies readonly {id:Category;label:GameplayKey;icon:ActivityIconId;domain:GameplayDomainV2}[];

export function HomeQueueComposer({visible,state,onClose,onAdd,onOpenSkills}:Props){
 const C=useGameTheme(),s=useMemo(()=>styles(C),[C]),{gt,gl,language}=useGameplayText();
 const [category,setCategory]=useState<Category>('combat');
 const [selectedId,setSelectedId]=useState('');
 const [busy,setBusy]=useState(false);
 const [regionId,setRegionId]=useState(state.currentRegionId);
 const [craftSkill,setCraftSkill]=useState<'all'|'alchemy'|'smithing'|'cooking'>('all');
 const regions=activityQueueAvailableRegions(state),premium=activityQueueCrossRegionAllowed(state);
 const selectedRegionId=regions.some(row=>row.id===regionId)?regionId:state.currentRegionId;
 const region=WORLD_ZONES.find(row=>row.id===selectedRegionId);
 useEffect(()=>{if(visible){setRegionId(state.currentRegionId);setSelectedId('');setCraftSkill('all');}},[visible,state.currentRegionId]);
 const alchemyLevel=state.skills.find(row=>row.skillId==='alchemy')?.level??1;
 const faithLevel=state.skills.find(row=>row.skillId==='faith')?.level??1;
 const combat:Candidate[]=MONSTERS.filter(row=>!row.boss&&row.zone===region?.name&&state.unlockedMonsterIds.includes(row.id)).map(row=>({id:row.id,name:gl(row.name),subtitle:gt('Level {value}',{value:row.level})+' · '+gl(region?.name),activity:{kind:'combat',targetId:row.id}}));
 const gathering:Candidate[]=[...GATHERING,...HERB_NODES].filter(row=>row.zoneId===selectedRegionId&&(state.skills.find(skill=>skill.skillId===row.skillId)?.level??1)>=row.unlockLevel).map(row=>({id:row.id,name:gl(row.name),subtitle:gl(row.skillId)+' · '+gt('Level {value}',{value:row.unlockLevel}),activity:{kind:'gathering',targetId:row.id},level:state.skills.find(skill=>skill.skillId===row.skillId)?.level??1}));
 const faith:Candidate[]=FAITH_TIERS.filter(row=>faithLevel>=row.level).map(row=>({id:row.id,name:gl(row.name),subtitle:gt('Faith')+' · '+gt('Level {value}',{value:row.level})+' · '+gt('{count} Holy Water each',{count:row.water}),activity:{kind:'faith',targetId:row.id,faithPracticeCount:'all'},level:faithLevel}));
 const craftingAll:Candidate[]=[...ALCHEMY_RECIPES.filter(row=>row.level<=alchemyLevel).map(row=>({id:row.id,name:localizedRecipeName(language,row),subtitle:gl(row.skillId)+' · '+gt('Level {value}',{value:row.level}),activity:{kind:'alchemy' as const,targetId:row.id}})),...RECIPES.filter(row=>!!processingRecipeDef(row.id)&&(state.skills.find(skill=>skill.skillId===row.skillId)?.level??0)>=row.level).map(row=>({id:row.id,name:localizedRecipeName(language,row),subtitle:gl(row.skillId)+' · '+gt('Level {value}',{value:row.level}),activity:{kind:'processing' as const,targetId:row.id}}))];
 const craftSkillOf=(row:Candidate)=>row.activity.kind==='alchemy'?'alchemy':(processingRecipeDef(row.id)?.skillId??'smithing');
 const craftSkills=Array.from(new Set(craftingAll.map(craftSkillOf))) as Array<'alchemy'|'smithing'|'cooking'>;
 const crafting=craftSkill==='all'?craftingAll:craftingAll.filter(row=>craftSkillOf(row)===craftSkill);
 const candidates=category==='combat'?combat:category==='gathering'?gathering:category==='faith'?faith:crafting;
 const counts:Record<Category,number>={combat:combat.length,gathering:gathering.length,faith:faith.length,crafting:craftingAll.length};
 const capacity=activityQueueCapacity(state),queue=normalizeActivityQueue(state.character?.activityQueue,capacity);
 const free=Math.max(0,capacity-queue.length);
 const accent=gameplayAccentV2(C,CATEGORIES.find(row=>row.id===category)!.domain);
 const heading=category==='crafting'?gt('Unlocked crafting recipes'):category==='faith'?gt('Unlocked faith tiers'):region?.name?gt('Available in {region}',{region:gl(region.name)}):gt('Available here');
 const selectCategory=(next:Category)=>{if(!busy){setCategory(next);setSelectedId('');}};
 const submit=async(entry:QueuedActivity,handoff?:CurrentHandoffPlan)=>{if(!await onAdd(entry,handoff))throw new Error(gl('Could not update the queue.'));};
 const filterChip=(key:string,label:string,selected:boolean,press:()=>void)=><Pressable key={key} accessibilityRole="radio" accessibilityState={{checked:selected,disabled:busy}} disabled={busy} onPress={press} style={[s.chip,selected&&{borderColor:accent,backgroundColor:identityTintV2(C.panel2,accent,.2)}]}><Text numberOfLines={1} style={[s.chipText,selected&&s.chipTextSelected]}>{label}</Text></Pressable>;
 return <GameModalSurface visible={visible} reduceMotion={state.settings.reduceMotion} onClose={()=>{if(!busy)onClose()}} dismissOnBackdrop={!busy} surfaceStyle={s.surface}>
   <GameModalHeader domain="quests" eyebrow={gt('HOME · COMMAND DECK')} title={gt('Add to activity queue')} onClose={onClose} closeDisabled={busy}/>
   <View accessible accessibilityLabel={gt('{count} of {total} queue slots used',{count:queue.length,total:capacity})} style={s.status}>
    <View style={s.pips}>{Array.from({length:capacity},(_,index)=><View key={index} style={[s.pip,index<queue.length?{backgroundColor:C.accent,borderColor:C.accent}:undefined]}/>)}</View>
    <View style={s.statusCopy}>
     <Text style={s.statusTitle}>{free>0?gt(free===1?'{count} free queue slot':'{count} free queue slots',{count:free}):gt('Queue is full')}</Text>
     <Text style={s.muted}>{free>0?gt('Pick the job that runs next.'):gt('Clear a queued job before planning another.')}</Text>
    </View>
   </View>
   <View style={s.tabs}>
    {CATEGORIES.map(tab=>{
     const active=category===tab.id,tone=gameplayAccentV2(C,tab.domain);
     return <Pressable key={tab.id} accessibilityRole="tab" accessibilityLabel={gt(tab.label)+' · '+counts[tab.id]} accessibilityState={{selected:active,disabled:busy}} disabled={busy} onPress={()=>selectCategory(tab.id)} style={[s.tab,active?{borderColor:tone,backgroundColor:identityTintV2(C.panel2,tone,.18)}:counts[tab.id]===0?s.tabEmpty:undefined]}>
      <ActivityArtwork id={tab.icon} size={22}/>
      <Text numberOfLines={1} style={[s.tabLabel,active&&{color:C.text,fontWeight:'800'}]}>{gt(tab.label)}</Text>
     </Pressable>;
    })}
   </View>
   <ScrollView style={s.scroll} contentContainerStyle={s.content} keyboardShouldPersistTaps="handled" showsVerticalScrollIndicator={false} showsHorizontalScrollIndicator={false}>
    {category==='crafting'&&craftSkills.length>1?<View style={s.filter}><Text style={s.filterLabel}>{gt('Skill')}</Text><View style={s.chipRow}>{([['all','All'],['alchemy','Alchemy'],['smithing','Smithing'],['cooking','Cooking']] as const).filter(([id])=>id==='all'||craftSkills.includes(id as any)).map(([id,label])=>filterChip(id,gt(label),craftSkill===id,()=>{setCraftSkill(id);setSelectedId('');}))}</View></View>:null}
    {category==='crafting'?<Text style={s.hint}>{gt('Ingredients and Gold are reserved only when the batch begins. The Equipment Forge stays separate.')}</Text>:null}
    {category!=='crafting'&&category!=='faith'&&premium?<View style={s.filter}><Text style={s.filterLabel}>{gt('Region')}</Text><View style={s.chipRow}>{regions.map(zone=>filterChip(zone.id,gl(zone.name),zone.id===selectedRegionId,()=>{setRegionId(zone.id);setSelectedId('');}))}</View></View>:null}
    {category!=='crafting'&&category!=='faith'&&premium&&selectedRegionId!==state.currentRegionId?<View style={[s.notice,{borderLeftColor:state.settings.autoTravelQueuedActivities?C.info:C.warning}]}><Text style={state.settings.autoTravelQueuedActivities?s.noticeInfo:s.noticeWarning}>{state.settings.autoTravelQueuedActivities?gt('Auto-travel will switch to this unlocked region at a normal queue handoff.'):gt('Auto-travel is disabled. You can plan this activity now, but you must enable Auto-travel in Gameplay Settings or travel manually before it starts.')}</Text></View>:null}
    <View style={s.sectionRow}><Text style={[s.section,{color:accent}]}>{heading.toLocaleUpperCase(language)}</Text><View style={[s.sectionRule,{backgroundColor:C.line}]}/><Text style={s.sectionCount}>{candidates.length}</Text></View>
    {candidates.length===0?<View style={s.empty}><Text style={s.emptyTitle}>{gt('Nothing unlocked here yet')}</Text><Text style={s.muted}>{gt('Visit the matching Combat or Skills screen to unlock more options, or pick another region.')}</Text></View>:candidates.map(row=>{
      const ready=queuedActivityReadiness(state,row.activity),plan=queuedActivityPlanningReadiness(state,row.activity),open=selectedId===row.id;
      return <View key={row.id} style={[s.candidate,open&&{borderColor:accent,backgroundColor:identityTintV2(C.panel,accent,.14)}]}><Pressable accessibilityRole="button" accessibilityState={{expanded:open,disabled:!plan.ready||busy}} disabled={!plan.ready||busy} onPress={()=>setSelectedId(id=>id===row.id?'':row.id)} style={[s.option,!plan.ready&&s.unavailable]}>
       <View style={s.artwork}>{row.activity.kind==='combat'?<MonsterPortraitFrame monster={MONSTERS.find(monster=>monster.id===row.id)!} size={36} framed={false} reduceMotion={state.settings.reduceMotion}/>:<ActivityArtwork id={row.activity.kind==='alchemy'?'alchemy':row.activity.kind==='processing'?(processingRecipeDef(row.id)?.skillId??'smithing'):row.activity.kind==='faith'?'faith':([...GATHERING,...HERB_NODES].find(node=>node.id===row.id)?.skillId??'mining')} size={34}/>}</View>
       <View style={s.optionCopy}>
        <View style={s.nameRow}><Text style={s.name}>{row.name}</Text><View style={[s.badge,{backgroundColor:ready.ready?C.goodSurface:plan.ready?C.infoSurface:C.warningSurface}]}><Text style={[s.badgeText,{color:ready.ready?C.good:plan.ready?C.info:C.warning}]}>{gt(ready.ready?'Ready':plan.ready?'Planned':'Locked').toLocaleUpperCase(language)}</Text></View></View>
        <Text style={s.muted}>{row.subtitle}</Text>{!ready.ready?<Text style={s.warning}>{ready.blocker?gl(ready.blocker):gt('Not ready')}</Text>:null}
       </View>
       {plan.ready?<Text style={[s.chevron,open&&{color:accent}]}>{open?'▾':'▸'}</Text>:null}
      </Pressable>{selectedId===row.id?<QueueActivitySheet key={row.id} state={state} entry={row.activity} onClose={()=>setSelectedId('')} onSubmit={submit} onComplete={onClose} onBusyChange={setBusy}/>:null}</View>;
    })}
    {category==='crafting'?<GameButton compact title={gt('Open Skills / Forge')} tone="secondary" onPress={()=>{onClose();onOpenSkills();}}/>:null}
   </ScrollView>
 </GameModalSurface>;
}
function styles(C:ThemeColors){return StyleSheet.create({
 surface:{maxWidth:640},
 muted:{fontSize:12,lineHeight:16,color:C.muted},
 status:{flexDirection:'row',alignItems:'center',gap:spacing.md,marginBottom:spacing.md,paddingHorizontal:spacing.md,paddingVertical:10,borderRadius:radii.md,borderWidth:1,borderColor:C.line,backgroundColor:C.panel},
 pips:{flexDirection:'row',gap:4},pip:{width:9,height:18,borderRadius:3,borderWidth:1,borderColor:C.lineStrong,backgroundColor:'transparent'},
 statusCopy:{flex:1,minWidth:0,gap:2},statusTitle:{fontSize:13,fontWeight:'800',color:C.text},
 tabs:{flexDirection:'row',gap:spacing.xs,paddingBottom:spacing.md},
 tab:{flex:1,minWidth:0,minHeight:60,paddingHorizontal:2,paddingVertical:spacing.xs,gap:3,borderWidth:1,borderColor:C.line,borderRadius:radii.md,alignItems:'center',justifyContent:'center',backgroundColor:C.panel},
 tabEmpty:{opacity:.5},tabLabel:{fontSize:11,fontWeight:'700',color:C.muted},
 scroll:{flexGrow:0,maxHeight:440},content:{gap:spacing.sm,paddingBottom:spacing.lg},
 filter:{gap:spacing.xs},filterLabel:{fontSize:10,fontWeight:'900',letterSpacing:.8,color:C.muted},
 chipRow:{flexDirection:'row',flexWrap:'wrap',gap:spacing.xs},
 chip:{minHeight:touchTargetMin,minWidth:64,paddingHorizontal:spacing.md,alignItems:'center',justifyContent:'center',borderWidth:1,borderColor:C.line,borderRadius:radii.sm,backgroundColor:C.panel2},
 chipText:{fontSize:12,fontWeight:'700',color:C.muted},chipTextSelected:{color:C.text,fontWeight:'800'},
 hint:{fontSize:12,lineHeight:17,color:C.muted},
 notice:{paddingLeft:spacing.md,paddingVertical:2,borderLeftWidth:3},
 noticeInfo:{fontSize:12,lineHeight:17,color:C.info},noticeWarning:{fontSize:12,lineHeight:17,color:C.warning},
 sectionRow:{flexDirection:'row',alignItems:'center',gap:spacing.sm,paddingTop:spacing.xs},
 section:{fontSize:10,fontWeight:'900',letterSpacing:.8},sectionRule:{flex:1,height:1},sectionCount:{fontSize:11,fontWeight:'800',color:C.muted},
 candidate:{borderWidth:1,borderColor:C.line,borderRadius:radii.md,backgroundColor:C.panel,overflow:'hidden'},
 option:{minHeight:64,paddingHorizontal:10,paddingVertical:10,flexDirection:'row',alignItems:'center',gap:spacing.md},
 unavailable:{opacity:.55},
 artwork:{width:42,height:42,alignItems:'center',justifyContent:'center',borderRadius:radii.sm,borderWidth:1,borderColor:C.line,backgroundColor:C.stage},
 optionCopy:{flex:1,minWidth:0,gap:3},nameRow:{flexDirection:'row',alignItems:'center',gap:spacing.sm},name:{flex:1,minWidth:0,fontSize:14,lineHeight:19,fontWeight:'800',color:C.text},
 badge:{paddingHorizontal:7,paddingVertical:3,borderRadius:99},badgeText:{fontSize:9,fontWeight:'900',letterSpacing:.5},
 chevron:{fontSize:12,fontWeight:'900',color:C.muted},
 warning:{fontSize:12,lineHeight:16,color:C.warning},
 empty:{gap:spacing.xs,padding:spacing.md,borderRadius:radii.md,borderWidth:1,borderColor:C.line,backgroundColor:C.panel},
 emptyTitle:{fontSize:13,fontWeight:'800',color:C.text},
});}
