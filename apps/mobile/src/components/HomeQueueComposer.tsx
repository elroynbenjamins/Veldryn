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
import {useGameplayText} from '../i18n/gameplay';
import type {ThemeColors} from '../theme/theme';

type Category='combat'|'gathering'|'faith'|'crafting';
type Candidate={id:string;name:string;subtitle:string;activity:QueuedActivity;level?:number};
type CurrentHandoffPlan={targetId:string;goal?:ActivityQueueGoal;keepCurrentRunning?:true};
type Props={visible:boolean;state:GameState;onClose:()=>void;onAdd:(entry:QueuedActivity,handoff?:CurrentHandoffPlan)=>Promise<boolean>;onOpenSkills:()=>void};

export function HomeQueueComposer({visible,state,onClose,onAdd,onOpenSkills}:Props){
 const C=useGameTheme(),s=useMemo(()=>styles(C),[C]),{gl}=useGameplayText();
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
 const combat:Candidate[]=MONSTERS.filter(row=>!row.boss&&row.zone===region?.name&&state.unlockedMonsterIds.includes(row.id)).map(row=>({id:row.id,name:row.name,subtitle:'Level '+row.level+' · '+region?.name,activity:{kind:'combat',targetId:row.id}}));
 const gathering:Candidate[]=[...GATHERING,...HERB_NODES].filter(row=>row.zoneId===selectedRegionId&&(state.skills.find(skill=>skill.skillId===row.skillId)?.level??1)>=row.unlockLevel).map(row=>({id:row.id,name:row.name,subtitle:row.skillId+' · Level '+row.unlockLevel,activity:{kind:'gathering',targetId:row.id},level:state.skills.find(skill=>skill.skillId===row.skillId)?.level??1}));
 const faith:Candidate[]=FAITH_TIERS.filter(row=>faithLevel>=row.level).map(row=>({id:row.id,name:row.name,subtitle:'Faith · Level '+row.level+' · '+row.water+' Holy Water each',activity:{kind:'faith',targetId:row.id,faithPracticeCount:'all'},level:faithLevel}));
 const craftingAll:Candidate[]=[...ALCHEMY_RECIPES.filter(row=>row.level<=alchemyLevel).map(row=>({id:row.id,name:row.name,subtitle:'Alchemy · Level '+row.level,activity:{kind:'alchemy' as const,targetId:row.id}})),...RECIPES.filter(row=>!!processingRecipeDef(row.id)&&(state.skills.find(skill=>skill.skillId===row.skillId)?.level??0)>=row.level).map(row=>({id:row.id,name:row.name,subtitle:row.skillId+' · Level '+row.level,activity:{kind:'processing' as const,targetId:row.id}}))];
 const craftSkills=Array.from(new Set(craftingAll.map(row=>row.activity.kind==='alchemy'?'alchemy':(processingRecipeDef(row.id)?.skillId??'smithing')))) as Array<'alchemy'|'smithing'|'cooking'>;
 const crafting=craftSkill==='all'?craftingAll:craftingAll.filter(row=>craftSkill==='alchemy'?row.activity.kind==='alchemy':(processingRecipeDef(row.id)?.skillId??'smithing')===craftSkill);
 const candidates=category==='combat'?combat:category==='gathering'?gathering:category==='faith'?faith:crafting;
 const capacity=activityQueueCapacity(state),queue=normalizeActivityQueue(state.character?.activityQueue,capacity);
 const selectCategory=(next:Category)=>{if(!busy){setCategory(next);setSelectedId('');}};
 const submit=async(entry:QueuedActivity,handoff?:CurrentHandoffPlan)=>{if(!await onAdd(entry,handoff))throw new Error(gl('Could not update the queue.'));};
 return <GameModalSurface visible={visible} reduceMotion={state.settings.reduceMotion} onClose={()=>{if(!busy)onClose()}} dismissOnBackdrop={!busy} surfaceStyle={s.surface}>
   <GameModalHeader domain="quests" eyebrow="HOME · COMMAND DECK" title="Add to activity queue" onClose={onClose} closeDisabled={busy}/>
   <View style={s.headline}><Text style={s.muted}>Choose a job for the next free queue slot.</Text><Text style={s.count}>{queue.length}/{capacity} queued</Text></View>
   <View style={s.tabs}>
    {([['combat','Combat'],['gathering','Gathering'],['faith','Faith'],['crafting','Crafting']] as const).map(([id,label])=><Pressable key={id} accessibilityRole="tab" accessibilityState={{selected:category===id,disabled:busy}} disabled={busy} onPress={()=>selectCategory(id)} style={[s.tab,category===id&&s.activeTab]}><Text style={[s.tabLabel,category===id&&s.activeTabLabel]}>{label}</Text></Pressable>)}
   </View>
   <ScrollView style={s.scroll} contentContainerStyle={s.content} keyboardShouldPersistTaps="handled" showsVerticalScrollIndicator={false} showsHorizontalScrollIndicator={false}>
    {category==='crafting'?<View style={s.note}><Text style={s.infoStrong}>Repeatable crafting</Text><Text style={s.muted}>Plan exact batches. Ingredients and Gold are reserved only when work begins. Equipment Forge remains separate.</Text><View style={s.goalGrid}>{([['all','All'],['alchemy','Alchemy'],['smithing','Smithing'],['cooking','Cooking']] as const).filter(([id])=>id==='all'||craftSkills.includes(id as any)).map(([id,label])=><Pressable key={id} accessibilityRole="radio" accessibilityState={{checked:craftSkill===id}} disabled={busy} onPress={()=>{setCraftSkill(id);setSelectedId('');}} style={[s.chip,craftSkill===id&&s.chipSelected]}><Text style={[s.chipText,craftSkill===id&&s.chipTextSelected]}>{label}</Text></Pressable>)}</View><GameButton compact title="Open Skills / Forge" tone="secondary" onPress={()=>{onClose();onOpenSkills();}}/></View>:null}
    {category!=='crafting'&&category!=='faith'&&premium?<View style={s.note}><Text style={s.section}>UNLOCKED QUEUE REGIONS</Text><View style={s.goalGrid}>{regions.map(zone=><Pressable key={zone.id} accessibilityRole="radio" accessibilityState={{checked:zone.id===selectedRegionId}} disabled={busy} onPress={()=>{setRegionId(zone.id);setSelectedId('');}} style={[s.chip,zone.id===selectedRegionId&&s.chipSelected]}><Text style={[s.chipText,zone.id===selectedRegionId&&s.chipTextSelected]}>{zone.id===selectedRegionId?'✓ ':''}{zone.name}</Text></Pressable>)}</View>{selectedRegionId!==state.currentRegionId?<Text style={s.muted}>{state.settings.autoTravelQueuedActivities?'Auto-travel will switch to this unlocked region at a normal queue handoff.':'Auto-travel is disabled. You can plan this activity now, but must enable Auto-travel in Gameplay Settings or travel manually before it starts.'}</Text>:null}</View>:null}
    {category==='crafting'?<Text style={s.section}>UNLOCKED CRAFTING RECIPES</Text>:category==='faith'?<Text style={s.section}>UNLOCKED FAITH TIERS</Text>:<Text style={s.section}>AVAILABLE IN {region?.name?.toUpperCase()??'THIS REGION'}</Text>}
    {candidates.length===0?<View style={s.note}><Text style={s.name}>No activities unlocked here yet</Text><Text style={s.muted}>Visit the appropriate Combat or Skills screen to unlock more options, or travel to another region.</Text></View>:candidates.map(row=>{
      const ready=queuedActivityReadiness(state,row.activity),plan=queuedActivityPlanningReadiness(state,row.activity);
      return <View key={row.id} style={s.candidate}><Pressable accessibilityRole="button" accessibilityState={{expanded:selectedId===row.id,disabled:!plan.ready||busy}} disabled={!plan.ready||busy} onPress={()=>setSelectedId(id=>id===row.id?'':row.id)} style={[s.option,selectedId===row.id&&s.optionSelected,!plan.ready&&s.unavailable]}>
       <View style={[s.radio,selectedId===row.id&&s.radioSelected]}/><View style={s.artwork}>{row.activity.kind==='combat'?<MonsterPortraitFrame monster={MONSTERS.find(monster=>monster.id===row.id)!} size={34} framed={false} reduceMotion={state.settings.reduceMotion}/>:<ActivityArtwork id={row.activity.kind==='alchemy'?'alchemy':row.activity.kind==='processing'?(processingRecipeDef(row.id)?.skillId??'smithing'):row.activity.kind==='faith'?'faith':([...GATHERING,...HERB_NODES].find(node=>node.id===row.id)?.skillId??'mining')} size={32}/>}</View>
       <View style={s.optionCopy}><Text style={s.name}>{row.name}</Text><Text style={s.muted}>{row.subtitle}</Text>{!ready.ready?<Text style={s.warning}>{ready.blocker??'Not ready'}</Text>:null}</View>
       <Text style={[s.ready,ready.ready?s.good:!plan.ready?s.warning:s.info]}>{ready.ready?'READY':plan.ready?'PLANNED':'LOCKED'}</Text>
      </Pressable>{selectedId===row.id?<QueueActivitySheet key={row.id} state={state} entry={row.activity} onClose={()=>setSelectedId('')} onSubmit={submit} onComplete={onClose} onBusyChange={setBusy}/>:null}</View>;
    })}
   </ScrollView>
 </GameModalSurface>;
}
function styles(C:ThemeColors){return StyleSheet.create({
 surface:{maxWidth:640},
 headline:{flexDirection:'row',justifyContent:'space-between',alignItems:'center',gap:8,paddingBottom:12},
 muted:{fontSize:11,lineHeight:16,color:C.muted},count:{fontSize:11,fontWeight:'800',color:C.accent},
 tabs:{flexDirection:'row',gap:5,paddingBottom:8},tab:{flex:1,minHeight:44,borderWidth:1,borderColor:C.line,borderRadius:9,alignItems:'center',justifyContent:'center',backgroundColor:C.panel},
 activeTab:{backgroundColor:C.selection,borderColor:C.selectionLine},tabLabel:{fontSize:12,fontWeight:'700',color:C.muted},activeTabLabel:{color:C.text},
 scroll:{flexGrow:0,maxHeight:440},content:{gap:8,paddingBottom:14},
 section:{fontSize:10,fontWeight:'900',letterSpacing:.7,color:C.accent},
 candidate:{borderRadius:9,overflow:'hidden'},option:{minHeight:58,padding:9,borderWidth:1,borderRadius:9,borderColor:C.line,backgroundColor:C.panel,flexDirection:'row',alignItems:'center',gap:10},
 optionSelected:{borderColor:C.selectionLine,backgroundColor:C.selection},
 unavailable:{opacity:.55},radio:{width:15,height:15,borderRadius:8,borderWidth:2,borderColor:C.lineStrong},radioSelected:{borderColor:C.accent,backgroundColor:C.accent},
 artwork:{width:40,height:40,alignItems:'center',justifyContent:'center',borderRadius:7,backgroundColor:C.stage},optionCopy:{flex:1,minWidth:0,gap:3},name:{fontSize:12,fontWeight:'800',color:C.text},ready:{fontSize:9,fontWeight:'900'},
 good:{color:C.good},info:{color:C.info},warning:{color:C.warning},
 batchInput:{minHeight:44,minWidth:80,paddingHorizontal:10,borderWidth:1,borderColor:C.lineStrong,borderRadius:8,color:C.text,backgroundColor:C.bg,fontSize:15},
 goals:{gap:9,padding:11,borderWidth:1,borderColor:C.line,borderRadius:10,backgroundColor:C.panel},
 goalGrid:{flexDirection:'row',flexWrap:'wrap',gap:6},chip:{minHeight:44,minWidth:68,paddingHorizontal:10,alignItems:'center',justifyContent:'center',borderWidth:1,borderColor:C.line,borderRadius:8,backgroundColor:C.panel2},chipSelected:{borderColor:C.selectionLine,backgroundColor:C.selection},chipText:{fontSize:11,fontWeight:'700',color:C.muted},chipTextSelected:{color:C.text},
 safety:{gap:8,padding:11,borderLeftWidth:3,borderLeftColor:C.info,backgroundColor:C.infoSurface,borderRadius:8},
 note:{gap:7,padding:10,backgroundColor:C.panelRaised,borderRadius:8},infoStrong:{fontSize:12,fontWeight:'800',color:C.info},
 footer:{flexDirection:'row',alignItems:'center',gap:8,paddingVertical:10,borderTopWidth:1,borderColor:C.line},action:{flex:1}
});}
