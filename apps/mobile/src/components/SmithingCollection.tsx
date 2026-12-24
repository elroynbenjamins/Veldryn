import {countText,ordinalText} from '../i18n/context-text';
import {timeUnits} from '../i18n/duration-format';
import {unitLabel} from '../i18n/unit-labels';
import {contentText} from '../i18n/content-text';
import {useEffect,useMemo,useRef,useState,type ComponentProps,type ReactNode} from 'react';
import {Pressable,StyleSheet,Text,View,useWindowDimensions} from 'react-native';
import {EQUIPMENT_SETS} from '../content/equipment-sets';
import {EQUIPMENT_CRAFT_SKILL_BY_CLASS} from '../content/equipment-recipes-v33';
import {isReleasedEquipmentTier} from '../content/equipment-release';
import {RECIPES} from '../content/skills';
import {itemDef} from '../content/items';
import {equipmentCraftAvailability,equipmentCraftDurationSeconds,equipmentCraftQueueModel} from '../core/equipment-crafting-queue';
import {formatQueueTimeV31} from '../core/equipment-crafting-v31';
import {displaySetBonusText,displaySetFocus,displayStat} from '../core/stat-display';
import {useGameTheme} from '../theme/ThemeContext';
import {useGameplayText} from '../i18n/gameplay';
import {profileSourceText} from '../i18n/profile';
import {ItemArtwork} from './ItemArtwork';
import {hasEquipmentArtwork} from './EquipmentArtwork';
import {RecipeCard} from './RecipeCard';
import {CraftQuantitySelector} from './CraftQuantitySelector';
import {forgeCraftBatchLimit} from '../core/craft-batch-limit';
import {localizedItemName} from '../i18n/starter-item-names';
import {CraftingRecipeBrowser} from './CraftingRecipeBrowser';
import {EquipmentCraftQueuePanel} from './EquipmentCraftQueuePanel';
import {ActivityArtwork} from './ActivityArtwork';
import {progressWithinLevel} from '../core/progression';
import {nextEq2TierGoal} from '../core/equipment-tier-progression';
import {craftingDetailText} from '../i18n/crafting-details';
import {ownedEquipmentDefinitionIds} from '../core/equipment-collection-ownership';
import {rememberedEquipmentTier,rememberEquipmentTier} from '../core/equipment-tier-memory';
import {OptionPager,type PagerOption} from './OptionPager';
import {isEq2GearRecipeId} from '../content/equipment-v2-ids';
type EquipmentCraftingSkill='smithing'|'tailoring';
type Props=Omit<ComponentProps<typeof CraftingRecipeBrowser>,'skillId'|'category'> & {queueProps:ComponentProps<typeof EquipmentCraftQueuePanel>;skillId?:EquipmentCraftingSkill;onOpenForge?:()=>void;
 /** Equipment 2.0 Workshop for this profession. Legacy recipe links must never reopen the old set picker. */
 equipmentView?:ReactNode};
const slots=['helmet','chest','gloves','legs','boots','weapon','offhand','cape','amulet','ring'];
const slotLabels:Record<string,string>={helmet:'Helmet',chest:'Chest',gloves:'Gloves',legs:'Legs',boots:'Boots',weapon:'Weapon',offhand:'Off-hand',cape:'Cape',amulet:'Necklace',ring:'Ring'};
export function EquipmentCraftingHeader({state,skillId='smithing'}:{state:Props['state'];onBack?:()=>void;skillId?:EquipmentCraftingSkill}){
 const C=useGameTheme(),{gl,language}=useGameplayText(),skill=state.skills.find(row=>row.skillId===skillId),p=progressWithinLevel(skill?.xp??0,skill?.level??1),ratio=(skill?.level??1)>=100?1:Math.max(0,Math.min(1,p.current/Math.max(1,p.need)));
 // The Workshop (Equipment 2.0) owns tier gates now, so the next goal follows its recipes.
 const nextTier=nextEq2TierGoal(skillId,skill?.level??1,skill?.xp??0);
 const nextTierXp=nextTier?craftingDetailText(language,'{xp} XP to {skill} {level}',{xp:nextTier.remainingXp.toLocaleString(language),skill:gl(skillId),level:nextTier.requiredLevel}):'';
 return <View style={[s.professionHeader,{borderColor:C.line,backgroundColor:C.panel}]}><View style={s.between}><View style={{flexDirection:'row',alignItems:'center',gap:8,flexShrink:1}}><ActivityArtwork id={skillId} size={36}/><Text accessibilityRole="header" style={{fontSize:22,fontWeight:'700',color:C.text,flexShrink:1}}>{gl(skillId)}</Text></View><Text style={[s.body,{color:C.text}]}>{gl('Level')} {skill?.level??1}</Text></View><View style={{flexDirection:'row',flexWrap:'wrap',alignItems:'center',gap:6}}><View style={{flexGrow:1,flexBasis:100,height:6,backgroundColor:C.line,borderRadius:3,overflow:'hidden'}}><View style={{height:6,width:`${ratio*100}%`,backgroundColor:C.accent}}/></View><Text style={[s.caption,{color:C.muted}]}>{(skill?.level??1)>=100?gl('Mastered'):Math.floor(p.current)+' / '+p.need+' '+unitLabel(language,'XP')}</Text></View>{nextTier?<View accessible accessibilityLabel={craftingDetailText(language,'Next equipment tier')+' '+nextTier.tier+', '+nextTierXp} style={{borderTopWidth:1,borderColor:C.line,paddingTop:6,gap:3}}><Text style={[s.caption,{color:C.muted}]}>{craftingDetailText(language,'Next equipment tier')}</Text><View style={[s.between,{flexWrap:'wrap'}]}><Text style={[s.body,{color:C.text,fontWeight:'700'}]}>{ordinalText(language,'tier',gl('Tier'),nextTier.tier.slice(1))} · {gl(skillId)} {gl('Level')} {nextTier.requiredLevel}</Text><Text style={[s.caption,{color:C.muted}]}>{nextTierXp}</Text></View></View>:null}</View>;
}
/** @deprecated Use EquipmentCraftingHeader so Tailoring and Smithing stay in the same set browser. */
export const SmithingHeader=EquipmentCraftingHeader;
/** Collection browsing is presentation only; existing forge commands own all costs and gates. */
export function SmithingCollection(props:Props){
 const {state,preferredRecipeId,onCraft,craftFeedback,queueProps,onOpenForge,skillId='smithing'}=props,C=useGameTheme(),{gl,gt,language}=useGameplayText(),{width:viewportWidth,fontScale}=useWindowDimensions();
 const [showAllClasses,setShowAllClasses]=useState(false),[requestedCraftCount,setRequestedCraftCount]=useState(1);
 const ownProfession=!!state.character&&EQUIPMENT_CRAFT_SKILL_BY_CLASS[state.character.classId]===skillId;
 // Forging another class's V33 equipment is allowed; its equip class restriction remains.
 const recipes=useMemo(()=>RECIPES.filter(r=>r.skillId===skillId&&!r.noviceSetId&&!r.v33SetId&&!isEq2GearRecipeId(r.id)&&(!r.classId||(!r.v33SetId?r.classId===state.character?.classId:showAllClasses||!ownProfession||r.classId===state.character?.classId))&&(!r.v33EquipmentTier||isReleasedEquipmentTier(r.v33EquipmentTier))),[state.character?.classId,skillId,showAllClasses,ownProfession]);
 const preferred=recipes.find(r=>r.id===preferredRecipeId),characterId=state.character?.id;
 const [tab,setTab]=useState<'equipment'|'materials'|'tools'>(preferred&&!preferred.v33SetId?(itemDef(preferred.output.itemId).type==='tool'?'tools':'materials'):'equipment');
 const sets=useMemo(()=>EQUIPMENT_SETS.filter(set=>recipes.some(r=>r.v33SetId===set.id)&&set.itemIds.every(id=>hasEquipmentArtwork(itemDef(id)))),[recipes]);
 const [setId,setSetId]=useState<string|undefined>(preferred?.v33SetId??sets[0]?.id),[itemId,setItemId]=useState(preferred?.output.itemId),[bonusesOpen,setBonusesOpen]=useState(false),[queueOpen,setQueueOpen]=useState(()=>!onOpenForge&&!preferred&&equipmentCraftQueueModel(state,Date.now()).ready>0),[width,setWidth]=useState(Math.max(260,viewportWidth-32)),[now,setNow]=useState(Date.now());
 useEffect(()=>{const timer=setInterval(()=>setNow(Date.now()),1000);return()=>clearInterval(timer)},[]);
 useEffect(()=>{if(!preferred)return;setTab(preferred.v33SetId?'equipment':itemDef(preferred.output.itemId).type==='tool'?'tools':'materials');setSetId(preferred.v33SetId);setItemId(preferred.output.itemId);setQueueOpen(false)},[preferredRecipeId]);
 const set=sets.find(row=>row.id===setId)??sets[0],tierSets=sets.filter(row=>row.tier===set?.tier),setIndex=tierSets.findIndex(row=>row.id===set?.id);
 const tiers=[...new Set(sets.map(row=>row.tier))].sort((a,b)=>Number(a.slice(1))-Number(b.slice(1)));
 const pieces=set?[...set.itemIds].sort((a,b)=>slots.indexOf(itemDef(a).slot??'')-slots.indexOf(itemDef(b).slot??'')):[];
 const selected=pieces.includes(itemId??'')?itemId!:pieces[0],recipe=recipes.find(row=>row.output.itemId===selected),item=selected?itemDef(selected):undefined;
 const status=recipe?equipmentCraftAvailability(state,recipe.id):undefined,queue=equipmentCraftQueueModel(state,now),full=queue.freeSlots<=0&&queue.freeWaiting<=0,ready=!!status?.ready&&!full;
  const currentCraftFeedback=craftFeedback?.recipeId===recipe?.id?craftFeedback:null,craftConfirmed=currentCraftFeedback?.phase==='success',craftPending=craftFeedback?.phase==='pending';
 const craftMax=recipe&&ready?forgeCraftBatchLimit(state,recipe,now):0,craftCount=craftMax?Math.min(craftMax,Math.max(1,requestedCraftCount)):1;
 const materialUnits=(status?.inputs??[]).reduce((total,input)=>total+input.quantity*craftCount,0);
  const missingMaterials=!!status?.inputs.some(input=>input.inventory+input.bank<input.quantity),missingGold=!!recipe&&(state.character?.gold??0)<recipe.gold;
 const unavailableCraftLabel=missingMaterials?gt('Missing materials'):missingGold?gt('Need {amount} more Gold',{amount:recipe!.gold-(state.character?.gold??0)}):full||queue.ready>=20?gt('Forge + backlog full'):gt('Requirements missing');
 const owned=ownedEquipmentDefinitionIds(state);
 const v2Equipment=tab==='equipment'&&!!props.equipmentView;
 // Keep the familiar two-row, five-column equipment grid on regular phones.
 // Switch to larger touch targets only on narrow screens or enlarged system text.
 const effectiveScale=Math.max(fontScale,state.settings.textScale??1),stackControls=width<320||effectiveScale>=1.3;
 const tileColumns=width<295||effectiveScale>=1.6?3:width<345||effectiveScale>=1.3?4:5;
 const tileWidth=(width-8*(tileColumns-1))/tileColumns,artSize=Math.max(32,Math.min(78,tileWidth-12));
 const chooseSet=(id:string)=>{
  setSetId(id);setItemId(undefined);setBonusesOpen(false);
  const tier=sets.find(row=>row.id===id)?.tier;
  if(tier)void rememberEquipmentTier(characterId,skillId,tier);
 };
 // A smith at T7 should not have to walk back up from T1 on every visit. Restore the last
 // tier they browsed, but never over a set the caller asked for or one already chosen here.
 const restoredFor=useRef('');
 useEffect(()=>{
  const key=(characterId??'')+'|'+skillId;
  if(preferred||!sets.length||restoredFor.current===key)return;
  restoredFor.current=key;
  let active=true;
  void rememberedEquipmentTier(characterId,skillId).then(tier=>{
   if(!active||!tier)return;
   const landing=sets.find(row=>row.tier===tier);
   if(landing)setSetId(current=>current===undefined||current===sets[0]?.id?landing.id:current);
  });
  return()=>{active=false};
 },[characterId,skillId,sets,preferred]);
 const tierOptions:PagerOption[]=tiers.map(tier=>{
  const ids=sets.filter(row=>row.tier===tier).flatMap(row=>row.itemIds);
  return {key:tier,label:ordinalText(language,'tier',gl('Tier'),tier.slice(1)),meta:ids.filter(id=>owned.has(id)).length+'/'+ids.length};
 });
 const panel={backgroundColor:C.panel,borderColor:C.line},text={color:C.text},muted={color:C.muted};
 const button=(title:string,onPress:()=>void,extra?:object,accessibleLabel=title)=><Pressable accessibilityRole="button" accessibilityLabel={accessibleLabel} onPress={onPress} style={({pressed})=>[s.control,panel,extra,pressed&&s.pressed]}><Text style={[s.body,text]}>{title}</Text></Pressable>;
 const active=queue.jobs.find(job=>job.status==='active'),progress=active?Math.max(0,Math.min(1,1-active.remainingSeconds/Math.max(1,active.durationSeconds))):0;
 const classScope=ownProfession?<Pressable accessibilityRole="button" accessibilityState={{selected:showAllClasses}} onPress={()=>{setShowAllClasses(value=>!value);setItemId(undefined);}} style={[s.control,panel,s.classScope]}><Text style={[s.body,text]}>{gt('Equipment for all classes')}</Text><Text style={[s.caption,{color:showAllClasses?C.good:C.muted}]}>{showAllClasses?gt('All classes'):gt('My class')}</Text></Pressable>:null;
 return <View style={s.root} onLayout={e=>setWidth(e.nativeEvent.layout.width)}>
  {props.equipmentView?(queue.jobs.length?<Pressable accessibilityRole="button" accessibilityLabel={gt('Open Forge')+' · '+countText(language,queue.ready,gt('Ready'))} onPress={onOpenForge} style={({pressed})=>[s.slimQueue,panel,queue.ready>0&&{borderColor:C.good,backgroundColor:C.goodSurface},pressed&&s.pressed]}>
   <ActivityArtwork id="forge" size={20}/>
   <Text numberOfLines={1} style={[s.body,s.flex,{color:queue.ready>0?C.good:C.text,fontWeight:'700'}]}>{gt('Forge')} · {[queue.ready?countText(language,queue.ready,gt('Ready')):'',queue.active?countText(language,queue.active,gl('active')):'',queue.waiting?countText(language,queue.waiting,gl('Waiting')):''].filter(Boolean).join(' · ')}</Text>
   <Text style={muted}>›</Text>
  </Pressable>:null):<Pressable accessibilityRole="button" accessibilityLabel={gt("Forge")+" · "+countText(language,queue.ready,gt("Ready"))} accessibilityState={{expanded:!onOpenForge&&queueOpen}} onPress={onOpenForge??(()=>setQueueOpen(value=>!value))} style={({pressed})=>[s.queue,panel,queue.ready>0&&{borderColor:C.good,backgroundColor:C.goodSurface},pressed&&s.pressed]}>
    <ActivityArtwork id={skillId} size={28}/>
    <View style={s.flex}><Text style={[s.body,text,{fontWeight:'700'}]}>{gt("Forge")} · {queue.ready>0?countText(language,queue.ready,gt("Ready")):countText(language,queue.active,gl("active"))}</Text><Text style={[s.caption,muted]}>{countText(language,`${queue.active}/${queue.slotInfo.capacity}`,gl("active"))} · {countText(language,queue.waiting,gl("Waiting"))}{queue.ready>0?" · "+gt("Collect finished equipment"):''}</Text>{active&&(!queueOpen||!!onOpenForge)?<View style={[s.track,{backgroundColor:C.line}]}><View style={{width:`${progress*100}%`,height:4,backgroundColor:C.accent}}/></View>:null}</View>
    <Text numberOfLines={stackControls?undefined:1} adjustsFontSizeToFit={!stackControls} minimumFontScale={0.75} style={[s.caption,{color:queue.ready>0?C.good:C.muted,fontWeight:'700',maxWidth:92,textAlign:'right'}]}>{!onOpenForge&&queueOpen?gt("Back to crafting"):gt("Manage & collect")}</Text>
    <Text style={muted}>{!onOpenForge&&queueOpen?'⌃':'›'}</Text>
  </Pressable>}
  {queueOpen&&!onOpenForge&&!props.equipmentView?<EquipmentCraftQueuePanel {...queueProps}/>:<>
  <View accessibilityRole="tablist" style={[s.tabs,{borderBottomColor:C.line}]}>{(['equipment','materials','tools'] as const).filter(value=>value!=='tools'||skillId==='smithing').map(value=><Pressable key={value} accessibilityRole="tab" accessibilityState={{selected:tab===value}} onPress={()=>{setTab(value);}} style={[s.tab,{borderBottomColor:tab===value?C.selectionLine:'transparent'}]}><Text style={[s.body,{color:tab===value?C.text:C.muted,fontWeight:tab===value?'700':'400'}]}>{value==='materials'?gt('Components'):gl(value[0].toUpperCase()+value.slice(1))}</Text></Pressable>)}</View>
  {v2Equipment?props.equipmentView:null}
  {!v2Equipment&&tab==='equipment'&&!(set&&item&&recipe&&status)?classScope:null}
  {v2Equipment?null:tab==='equipment'&&set&&item&&recipe&&status?<>
   <View style={[s.equipmentSelector,panel]}>{classScope}<View style={s.between}><Text style={[s.body,{color:C.text,fontWeight:'700'}]}>{gl('Tier')}</Text><Text style={[s.body,muted]}>{set.classId.toLowerCase().replace(/_/g,' ').replace(/\b\w/g,c=>c.toUpperCase())}</Text></View>
   <OptionPager options={tierOptions} value={contentText(language,set.tier)} onChange={tier=>{const first=sets.find(row=>row.tier===tier);if(first)chooseSet(first.id)}}
    accessibilityLabel={gt('Equipment tier')} previousLabel={gt('Previous tier')} nextLabel={gt('Next tier')}
    reduceMotion={state.settings.reduceMotion}/>
   <View style={s.setHeader}>
    {button('‹',()=>chooseSet(tierSets[(setIndex-1+tierSets.length)%tierSets.length].id),undefined,gt('Previous set'))}
    <View style={s.center}>
     <Text style={[s.caption,muted]}>{gt('Set {number} / {total}',{number:setIndex+1,total:tierSets.length})}</Text>
     <Text style={[s.setName,text]}>{contentText(language,set.name)}</Text>
     <Text style={[s.caption,text,{textAlign:'center'}]}>{language==='en'?displaySetFocus(set.buildFocus):profileSourceText(language,set.buildFocus)}</Text>
     <Text style={[s.caption,muted]}>{pieces.filter(id=>owned.has(id)).length} / {pieces.length} {gl('pieces owned')}</Text>
    </View>
    {button('›',()=>chooseSet(tierSets[(setIndex+1)%tierSets.length].id),undefined,gt('Next set'))}
   </View>
   </View>
   <View style={s.grid}>{pieces.map(id=>{const def=itemDef(id),chosen=id===selected;return <Pressable key={id} accessibilityRole="button" accessibilityLabel={localizedItemName(language,def.id)+(owned.has(id)?', '+gl('Owned'):'')} accessibilityState={{selected:chosen}} onPress={()=>{setItemId(id);}} style={({pressed})=>[s.tile,panel,{width:tileWidth,borderColor:chosen?C.selectionLine:C.line,backgroundColor:chosen?C.selection:C.panel},pressed&&s.pressed]}><ItemArtwork itemId={id} size={artSize}/><Text numberOfLines={stackControls?undefined:1} adjustsFontSizeToFit={!stackControls} style={[s.slot,chosen?text:muted]}>{gl(slotLabels[def.slot??'']??'Equipment')}</Text>{owned.has(id)?<View style={[s.check,{backgroundColor:C.good}]}><Text style={{color:C.bg,fontSize:10,fontWeight:'800'}}>✓</Text></View>:null}</Pressable>})}</View>
   <View style={[s.detail,panel]}>
    <View style={s.between}><Text style={[s.title,text]}>{localizedItemName(language,item.id)}</Text><Text style={[s.badge,muted,{borderColor:C.line}]}>{contentText(language,set.tier)}</Text></View>
    <View style={[s.itemHero,stackControls&&s.itemHeroStack]}><ItemArtwork itemId={item.id} size={Math.min(100,width*.25)}/><View style={s.stats}>{[['Attack',item.attack],['Defense',item.defense],['Health',item.hp]].filter(([,value])=>Number(value)>0).map(([label,value])=><View key={label} style={[s.stat,{borderBottomColor:C.line}]}><Text style={[s.body,muted]}>{gl(String(label))}</Text><Text style={[s.body,text]}>+{displayStat(Number(value))}</Text></View>)}<Text accessibilityLiveRegion="polite" style={[s.caption,{color:currentCraftFeedback?.phase==='error'?C.bad:craftConfirmed||ready?C.good:C.warning}]}>{currentCraftFeedback?.phase==='error'?currentCraftFeedback.error:craftConfirmed?gt('Added to queue'):ready?gl('Ready to craft'):full?gl('Forge + backlog full'):gl(status.reason)}</Text></View></View>
    <View style={[s.productionControls,{borderColor:C.line,backgroundColor:C.panel2}]}>{craftMax>0?<CraftQuantitySelector key={recipe.id} value={craftCount} max={craftMax} onChange={setRequestedCraftCount} unit={gt('crafts')} limitLabel={gt('Forge capacity')+': '+craftMax}/>:null}
    <View style={s.craftSummary}><Text style={[s.caption,text,{fontWeight:'800'}]}>{gt('Crafting summary')} · {craftCount} × {localizedItemName(language,item.id)}</Text><Text style={[s.caption,muted]}>{gt('Total cost')}: {recipe.gold*craftCount} {gt('Gold')} · {materialUnits} {gt('Materials')} · {timeUnits(language,formatQueueTimeV31(equipmentCraftDurationSeconds(state,recipe.id)))} {gt('per craft')}</Text></View>
    </View>
    <Pressable accessibilityRole="button" accessibilityLabel={craftConfirmed?gt('Added to queue'):craftMax<1?unavailableCraftLabel:gt('Add to forge')} accessibilityState={{disabled:!ready||craftMax<1||craftPending,busy:craftPending}} disabled={!ready||craftMax<1||craftPending} onPress={()=>{if(ready&&craftMax>0)void onCraft(recipe.id,craftCount)}} style={({pressed})=>[s.craft,{backgroundColor:craftConfirmed?C.good:C.primaryButton,borderColor:craftConfirmed?C.good:C.primaryButtonBorder,opacity:craftConfirmed||ready&&craftMax>0?1:.5},pressed&&s.pressed]}><ActivityArtwork id={skillId} size={24}/><View style={s.flex}><Text accessibilityLiveRegion="polite" style={[s.body,{color:craftConfirmed?C.bg:C.primaryButtonText,fontWeight:'700',textAlign:'center'}]}>{craftConfirmed?'✓ '+currentCraftFeedback!.quantity+' × '+gt('Added to queue'):craftMax<1?unavailableCraftLabel:craftCount+' × '+gl(queue.freeSlots<=0?'Queue craft':'Add to forge')}</Text><Text style={[s.caption,{color:craftConfirmed?C.bg:C.primaryButtonText,textAlign:'center'}]}>{craftConfirmed?gt('Crafting Queue')+' · '+countText(language,queue.active+'/'+queue.slotInfo.capacity,gl('active')):timeUnits(language,formatQueueTimeV31(equipmentCraftDurationSeconds(state,recipe.id)))+' '+gt('per craft')+' · '+recipe.gold*craftCount+' '+gl('Gold')}</Text></View></Pressable>
    <RecipeCard key={recipe.id} state={state} recipe={recipe} status={status} onCraft={onCraft} onNavigate={props.onNavigate} onCraftPrerequisites={props.onCraftPrerequisites} onTrackPreparation={props.onTrackPreparation} detailsOnly externalQuantity={craftCount}/>
   </View>
   <Pressable accessibilityRole="button" accessibilityState={{expanded:bonusesOpen}} onPress={()=>setBonusesOpen(!bonusesOpen)} style={[s.disclosure,panel]}><Text style={[s.body,text]}>{gl('Set bonuses')}</Text><Text style={muted}>{bonusesOpen?'⌃':'⌄'}</Text></Pressable>
   {bonusesOpen?<View style={[s.detail,panel]}>{[set.twoPiece,set.fourPiece,set.sixPiece,set.eightPiece,set.tenPiece].map((bonus,i)=><Text key={i} style={[s.body,muted]}>{(i+1)*2} · {gl(displaySetBonusText(bonus))}</Text>)}</View>:null}
  </>:tab==='equipment'?<Text style={[s.body,muted]}>{gl('No recipes available.')}</Text>:<CraftingRecipeBrowser key={tab} {...props} skillId={skillId} category={tab} initialQuery={preferred&&!preferred.v33SetId?props.initialQuery:''}/>}
  </>}
 </View>;
}
const s=StyleSheet.create({root:{gap:8},slimQueue:{minHeight:44,flexDirection:'row',alignItems:'center',gap:8,paddingHorizontal:10,borderWidth:1,borderRadius:10},professionHeader:{borderWidth:1,borderRadius:12,padding:10,gap:6},equipmentSelector:{borderWidth:1,borderRadius:10,padding:8,gap:6},classScope:{flexDirection:'row',flexWrap:'wrap',justifyContent:'space-between',gap:4},tabs:{flexDirection:'row',borderBottomWidth:1},tab:{flex:1,minHeight:44,alignItems:'center',justifyContent:'center',borderBottomWidth:2},between:{flexDirection:'row',flexWrap:'wrap',alignItems:'center',justifyContent:'space-between',gap:6},control:{minHeight:44,minWidth:44,paddingHorizontal:12,borderWidth:1,borderRadius:8,justifyContent:'center',alignItems:'center'},body:{fontSize:14,lineHeight:20},caption:{fontSize:12,lineHeight:17},setHeader:{flexDirection:'row',alignItems:'center',gap:6},center:{flex:1,minWidth:0,alignItems:'center',gap:3},setName:{fontSize:16,lineHeight:22,fontWeight:'700',textAlign:'center'},grid:{flexDirection:'row',flexWrap:'wrap',gap:8},tile:{borderWidth:1,borderRadius:9,paddingVertical:10,alignItems:'center',justifyContent:'center',gap:8,minHeight:84},slot:{fontSize:11,lineHeight:16,paddingHorizontal:2},check:{position:'absolute',right:4,top:4,width:16,height:16,borderRadius:8,alignItems:'center',justifyContent:'center'},disclosure:{minHeight:44,paddingHorizontal:12,flexDirection:'row',alignItems:'center',justifyContent:'space-between',borderWidth:1,borderRadius:8},detail:{padding:10,gap:8,borderWidth:1,borderRadius:10},title:{flex:1,fontSize:19,lineHeight:25,fontWeight:'700'},badge:{borderWidth:1,borderRadius:5,paddingVertical:3,paddingHorizontal:7,fontSize:12},itemHero:{flexDirection:'row',alignItems:'center',gap:12},itemHeroStack:{flexDirection:'column',alignItems:'stretch'},stats:{flex:1,minWidth:0,gap:5},stat:{flexDirection:'row',flexWrap:'wrap',justifyContent:'space-between',gap:4,borderBottomWidth:1,paddingBottom:5},materials:{borderTopWidth:1,paddingTop:12,gap:10},ingredients:{flexDirection:'row',flexWrap:'wrap',gap:8},ingredient:{flexGrow:1,flexBasis:120,flexDirection:'row',alignItems:'center',gap:8,padding:8,minHeight:60,borderWidth:1,borderRadius:8},flex:{flex:1,minWidth:0},productionControls:{borderWidth:1,borderRadius:8,padding:8,gap:5},craftSummary:{gap:3},craft:{minHeight:50,borderWidth:1.5,borderRadius:8,flexDirection:'row',alignItems:'center',justifyContent:'center',gap:8,padding:8},queue:{minHeight:58,borderWidth:1,borderRadius:10,padding:12,flexDirection:'row',alignItems:'center',gap:12},track:{height:4,borderRadius:2,overflow:'hidden',marginTop:6},pressed:{opacity:.75}});