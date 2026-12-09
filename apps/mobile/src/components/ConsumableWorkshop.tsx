import {useMemo,useRef,useState} from 'react';
import {Pressable,ScrollView,StyleSheet,Text,View,useWindowDimensions} from 'react-native';
import type {GameState} from '../core/types';
import {RECIPES,type Recipe} from '../content/skills';
import {itemDef} from '../content/items';
import {localizedItemName} from '../i18n/starter-item-names';
import {alchemyAvailability} from '../core/alchemy';
import {alchemyPotionRows} from '../core/alchemy-workshop-choices';
import {processingRunCapacity,processingRecipeDef} from '../core/processing';
import {alchemyRecipeDef} from '../content/alchemy';
import type {GameCommand} from '../core/game-commands';
import {QueueActivitySheet} from './QueueActivitySheet';
import {offlineCapSeconds} from '../core/game';
import {professionActionPace} from '../core/profession-action-pace';
import {potionDef,POTION_TIER_UNLOCK_LEVELS} from '../content/alchemy';
import {mealBonusDef,MAX_MEAL_BUFF_HOURS} from '../core/meal-buffs';
import {cookingRecipeXpPreview} from '../core/cooking-xp-preview';
import {craftingDetailText,cookingMealEffectText,type craftingDetailRows} from '../i18n/crafting-details';
import {formatGameNumber} from '../core/number-format';
import {displayStat} from '../core/stat-display';
import {useGameTheme} from '../theme/ThemeContext';
import {useGameplayText} from '../i18n/gameplay';
import {DisclosureMark} from './DisclosureControl';
import {ItemArtwork} from './ItemArtwork';
import {IngredientList} from './IngredientList';
import {CraftQuantitySelector} from './CraftQuantitySelector';
import {GameModalHeader,GameModalSurface} from './GameModalSurface';
import {isEq2GearRecipeId} from '../content/equipment-v2-ids';

type Skill='cooking'|'alchemy';
type Props={state:GameState;skillId:Skill;preferredRecipeId?:string;onStart:(id:string,batches:number)=>Promise<unknown>;onQueueCommand?:(command:GameCommand)=>Promise<void>};

const categories={
 cooking:['Fish','Meals'] as const,
 alchemy:['Potions','Infusions'] as const,
};
function categoryOf(recipe:Recipe):string{
 if(recipe.skillId==='cooking'){
   return mealBonusDef(recipe.output.itemId)?'Meals':'Fish';
 }
 const def=potionDef(recipe.output.itemId);
 return def?'Potions':'Infusions';
}
function timeLabel(seconds:number){
 const n=Math.max(0,Math.ceil(seconds));
 return n>=3600?Math.floor(n/3600)+'h '+Math.ceil(n%3600/60)+'m':n>=60?Math.floor(n/60)+'m '+(n%60?n%60+'s':''):n+'s';
}

/** Compact, one-tap Cooking/Alchemy. Only commands reserve materials; previews never mutate game state. */
export function ConsumableWorkshop({state,skillId,preferredRecipeId,onStart,onQueueCommand}:Props){
 const [queueBusy,setQueueBusy]=useState(false);
 const C=useGameTheme(),{gt,gl,language}=useGameplayText(),{width,fontScale}=useWindowDimensions();
 // Generate player-facing benefits from the same values used by combat and crafting.
 // Do not translate potion IDs, recipe IDs, or player-provided text.
 const itemName=(itemId:string)=>localizedItemName(language,itemId);
 const ct=(key:keyof typeof craftingDetailRows,params?:Record<string,string|number>)=>craftingDetailText(language,key,params);
 const cookingXpLabel=(recipe:Recipe)=>{
  const preview=cookingRecipeXpPreview(state,recipe);
  return preview?.maxed?ct('Cooking mastered · no more XP')
   :ct('+{xp} Cooking XP per batch',{xp:formatGameNumber(preview?.estimatedXp??0,state.settings.numberMode,language)});
 };
 const benefit=(recipe:Recipe):string=>{
  const output=itemDef(recipe.output.itemId);
  if(recipe.skillId==='cooking')return gt('Restores {hp} HP per food',{hp:displayStat(output.heal??0)});
  const potion=potionDef(recipe.output.itemId);
  if(!potion)return gl(output.passive??'Equipment infusion material');
  const effect=potion.effect;
  if(effect.kind==='healing')return gt('Restores {percent}% maximum HP between dungeon rooms.',{percent:Math.round(effect.maxHpFraction*100)});
  // One prepared tonic remains active for the entire dungeon run.
  if(effect.abilityPowerFraction>0)
   return gt('+{damage}% damage · +{percent}% ability power: class skills hit, heal and shield harder for a full dungeon run or boss fight.',{damage:Math.round(effect.damageDealtFraction*100),percent:Math.round(effect.abilityPowerFraction*100)});
  if(effect.damageReductionFraction>0)
   return gt('Takes {percent}% less damage for a full dungeon run or boss fight.',{percent:Math.round(effect.damageReductionFraction*100)});
  return gt('Deals {percent}% more damage for a full dungeon run or boss fight.',{percent:Math.round(effect.damageDealtFraction*100)});
 };
 const all=useMemo(()=>RECIPES.filter(r=>r.skillId===skillId&&!r.noviceSetId&&!isEq2GearRecipeId(r.id)).sort((a,b)=>a.level-b.level),[skillId]);
 const groups=categories[skillId],preferred=all.find(r=>r.id===preferredRecipeId)??all.find(r=>r.output.itemId===preferredRecipeId);
 const detailKey=(recipe:Recipe)=>recipe.skillId==='alchemy'&&!!potionDef(recipe.output.itemId)?recipe.output.itemId:recipe.id;
 const [category,setCategory]=useState<string>(preferred?categoryOf(preferred):groups[0]);
 const [readyOnly,setReadyOnly]=useState(false),[detailId,setDetailId]=useState<string|null>(preferred?detailKey(preferred):null);
 const [manualSourceByPotion,setManualSourceByPotion]=useState<Record<string,string>>({});
 const [busy,setBusy]=useState(false),[error,setError]=useState(''),[selectedBatches,setSelectedBatches]=useState<Record<string,number>>({});
 const busyRef=useRef(false);
 const activity=state.activity,activeId=activity?.kind==='alchemy'?activity.targetId:activity?.kind==='processing'&&activity.processing?.skillId==='cooking'?activity.targetId:undefined;
 const skillLevel=state.skills.find(sk=>sk.skillId===skillId)?.level??1;
 const afkCap=offlineCapSeconds(state);
 const capacities=useMemo(()=>all.map(recipe=>{
  const r=recipe;
  let capacity=0;
  try{
   const cycle=professionActionPace(state,r,'batch').cycleSeconds;
   const timeCount=Math.floor(afkCap/cycle);
   if(skillId==='alchemy'){const a=alchemyAvailability(state,r.id);capacity=a.ready?Math.max(0,Math.min(timeCount,a.maxBatches)):0;}
   else capacity=processingRunCapacity(state,r.id,afkCap,true).availableBatches;
  }catch{capacity=0;}
  return [r.id,capacity] as const;
 }),[all,state,skillId,afkCap]);
 const counts=new Map(capacities);
 const count=(recipe:Recipe)=>counts.get(recipe.id)??0;
 const queueable=(recipe:Recipe)=>!!onQueueCommand&&!!(recipe.skillId==='alchemy'?alchemyRecipeDef(recipe.id):processingRecipeDef(recipe.id))&&recipe.level<=skillLevel;
 const planningMax=(recipe:Recipe)=>queueable(recipe)?Math.min(10000,Math.floor(afkCap/professionActionPace(state,recipe,'batch').cycleSeconds)):count(recipe);
 const chosen=(recipe:Recipe)=>planningMax(recipe)>0?Math.max(1,Math.min(planningMax(recipe),selectedBatches[recipe.id]??1)):1;
 const canStart=(recipe:Recipe)=>count(recipe)>=chosen(recipe)&&recipe.id!==activeId;
 const visible=all.filter(r=>categoryOf(r)===category&&(!readyOnly||r.id===activeId||(r.level<=skillLevel&&count(r)>0)));
 const potionRows=skillId==='alchemy'&&category==='Potions'
  ?alchemyPotionRows(all.filter(r=>categoryOf(r)==='Potions'),count,skillLevel,{
    activeId,preferredId:preferred?.id,manualByOutput:manualSourceByPotion,readyOnly,
   }):[];
 const recipes=skillId==='alchemy'&&category==='Potions'?potionRows.map(row=>row.recipe):visible;
 const potionOptions=new Map<string,readonly Recipe[]>(potionRows.map(row=>[row.outputId,row.options] as const));
 const missingReason=(recipe:Recipe,batches=1):string=>{
  if(recipe.level>skillLevel)return gt('Requires {skill} level {level}.',{skill:gl(skillId),level:recipe.level});
  const goldShortfall=Math.max(0,recipe.gold*batches-(state.character?.gold??0));
  if(goldShortfall>0)return gt('Need {amount} more Gold',{amount:goldShortfall});
  const missing=recipe.inputs.find(input=>state.inventory.stacks.filter(row=>row.itemId===input.itemId).reduce((total,row)=>total+row.quantity,0)
    +state.bank.stacks.filter(row=>row.itemId===input.itemId).reduce((total,row)=>total+row.quantity,0)<input.quantity*batches);
  if(missing){
   const owned=[...state.inventory.stacks,...state.bank.stacks].filter(row=>row.itemId===missing.itemId).reduce((total,row)=>total+row.quantity,0);
   return gt('Need {amount} more {item}',{amount:missing.quantity*batches-owned,item:itemName(missing.itemId)});
  }
  if(professionActionPace(state,recipe,'batch').cycleSeconds*batches>afkCap)return gt('Not enough AFK time for one batch.');
  return gt('Requirements missing');
 };
 const detail=all.find(r=>r.id===detailId);
 const detailMeal=detail?mealBonusDef(detail.output.itemId):undefined,detailXp=detail?cookingRecipeXpPreview(state,detail):undefined;
 const submit=async(id:string,batches:number)=>{
  if(busyRef.current)return;
  busyRef.current=true;setBusy(true);setError('');
  try{await onStart(id,batches);setDetailId(null);}
  catch(e){setError(e instanceof Error?e.message:gt('Action failed. Please try again.'));if(skillId==='cooking')setDetailId(id);}
  finally{busyRef.current=false;setBusy(false);}
 };
 const start=(recipe:Recipe)=>{
  if(busyRef.current||queueBusy||recipe.id===activeId)return;
  setError('');
  // The player now chooses a fixed batch quantity in details before reserving.
  // A zero-max preview must never silently start a different run.
  if(!canStart(recipe)){setError(missingReason(recipe,chosen(recipe)));if(skillId==='cooking')setDetailId(recipe.id);return;}
  void submit(recipe.id,chosen(recipe));
 };
 const regionVariant=(recipe:Recipe)=>recipe.id.endsWith('_SUNSCAR')?'Sunscar':recipe.id.endsWith('_FROSTMARCH')?'Frostmarch':recipe.id.endsWith('_ASHLANDS')?'Ashlands':undefined;
 const effectiveScale=Math.max(fontScale,state.settings.textScale??1),mobile=width<(skillId==='cooking'?420:360)||effectiveScale>=1.3,stackPotion=width<340||effectiveScale>=1.3;
 /** Potion tiers are visual section breaks inside the existing Alchemy categories, not tabs. */
 const potionList=skillId==='alchemy'&&category==='Potions';
 const renderInlineDetails=(recipe:Recipe)=>(
  <View style={[s.inlineDetails,{borderTopColor:C.line,backgroundColor:C.panel2}]}>
    {(potionOptions.get(recipe.output.itemId)?.length??0)>1?<View style={s.sourceSelector}>
      <Text style={[s.caption,{color:C.muted}]}>{gt('Recipe source')}</Text>
      <View style={s.sourceChoices}>
       {([{id:'',label:gt('Auto')},...(potionOptions.get(recipe.output.itemId)??[]).map(option=>({id:option.id,label:regionVariant(option)??gt('Standard')}))]).map(option=>{
        const activeVariant=(potionOptions.get(recipe.output.itemId)??[]).some(candidate=>candidate.id===activeId);
        const selectedSource=readyOnly||activeVariant?'':manualSourceByPotion[recipe.output.itemId]??'';
        return <Pressable key={option.id||'auto'} accessibilityRole="button" accessibilityState={{selected:selectedSource===option.id,disabled:activeVariant}} disabled={activeVariant}
          onPress={()=>setManualSourceByPotion(current=>{
           const next={...current};if(option.id)next[recipe.output.itemId]=option.id;else delete next[recipe.output.itemId];return next;
          })} style={[s.sourceChip,{borderColor:selectedSource===option.id?C.selectionLine:C.line,backgroundColor:selectedSource===option.id?C.selection:C.panel}]}>
          <Text style={[s.caption,{color:selectedSource===option.id?C.text:C.muted}]}>{option.label}</Text>
        </Pressable>;
       })}
      </View>
    </View>:null}
    <Text style={[s.caption,{color:C.muted}]}>{gt('Per batch')}: {recipe.output.quantity} {gt('items')} · {recipe.gold} {gt('Gold')} · {timeLabel(professionActionPace(state,recipe,'batch').cycleSeconds)} · +{recipe.xp} {gt('Base XP')}</Text>
    {planningMax(recipe)>0?<CraftQuantitySelector key={recipe.id} value={chosen(recipe)} max={planningMax(recipe)} affordableMax={queueable(recipe)?count(recipe):undefined} presets={queueable(recipe)?[1,25,50,100]:undefined} onChange={value=>setSelectedBatches(prev=>({...prev,[recipe.id]:value}))} disabled={busy||queueBusy||(!queueable(recipe)&&activeId===recipe.id)} unit={gt('batches')} limitLabel={gt(queueable(recipe)?'Maximum craftable quantity':'Maximum production')+': '+count(recipe)}/>:null}
     {planningMax(recipe)>0?<Text style={[s.caption,{color:C.text}]}>{gt('Selected')}: {chosen(recipe)*recipe.output.quantity} {gt('items')} · {chosen(recipe)*recipe.gold} {gt('Gold')} · +{Math.floor(chosen(recipe)*professionActionPace(state,recipe,'batch').xpPerAction)} {gt('XP')} · {timeLabel(chosen(recipe)*professionActionPace(state,recipe,'batch').cycleSeconds)}</Text>:<Text style={[s.caption,{color:C.warning}]}>{activity?gt('Stop the current activity to release reserved materials before starting another recipe.'):missingReason(recipe)}</Text>}
    <IngredientList inputs={recipe.inputs.map(input=>({...input,quantity:input.quantity*Math.max(1,chosen(recipe)),inventory:state.inventory.stacks.filter(stack=>stack.itemId===input.itemId).reduce((total,stack)=>total+stack.quantity,0),bank:state.bank.stacks.filter(stack=>stack.itemId===input.itemId).reduce((total,stack)=>total+stack.quantity,0)}))} numberMode={state.settings.numberMode} showStorage/>
    {queueable(recipe)?<QueueActivitySheet key={recipe.id} state={state} entry={{kind:recipe.skillId==='alchemy'?'alchemy':'processing',targetId:recipe.id}} sharedCraftCount={chosen(recipe)} startAction={<Pressable accessibilityRole="button" disabled={busy||queueBusy||activeId===recipe.id||!canStart(recipe)} accessibilityState={{disabled:busy||queueBusy||activeId===recipe.id||!canStart(recipe)}} onPress={()=>start(recipe)} style={[s.primary,{backgroundColor:C.accent,opacity:(busy||queueBusy||activeId===recipe.id||!canStart(recipe))?0.5:1}]}><Text style={[s.bold,{color:C.panel}]}>{activeId===recipe.id?gt('Active'):!canStart(recipe)?gt('Requirements missing'):gt('Brew')+' '+chosen(recipe)}</Text></Pressable>} disabled={busy} onBusyChange={setQueueBusy} onClose={()=>setDetailId(null)} onCommand={onQueueCommand}/>:<Pressable accessibilityRole="button" disabled={busy||queueBusy||activeId===recipe.id||!canStart(recipe)} accessibilityState={{disabled:busy||queueBusy||activeId===recipe.id||!canStart(recipe)}} onPress={()=>start(recipe)} style={[s.primary,{backgroundColor:C.accent,opacity:(busy||queueBusy||activeId===recipe.id||!canStart(recipe))?0.5:1}]}><Text style={[s.bold,{color:C.panel}]}>{activeId===recipe.id?gt('Active'):!canStart(recipe)?gt('Requirements missing'):gt('Brew')+' '+chosen(recipe)}</Text></Pressable>}
     {potionDef(recipe.output.itemId)?.effect.kind==='healing'?<Text style={[s.caption,{color:C.info}]}>{gt('Healing potions work between dungeon rooms, where food is disabled. Boss fights allow no healing potions. Choose a potion from the HP menu.')}</Text>:null}
  </View>
 );
 const renderPotionRow=(recipe:Recipe)=>{
  const available=count(recipe),isActive=activeId===recipe.id,locked=recipe.level>skillLevel,isExpanded=detailId===detailKey(recipe),reason=missingReason(recipe);
  return <View key={recipe.output.itemId} style={[s.potionRow,{borderColor:isActive?C.good:C.line,backgroundColor:C.panel}]}>
    <Pressable accessibilityRole="button" accessibilityLabel={itemName(recipe.output.itemId)+'. '+benefit(recipe)+'. '+(isActive?gt('Active'):available>0?gt('Choose quantity'):reason)} accessibilityHint={gt('Show recipe details')} accessibilityState={{expanded:isExpanded}} onPress={()=>setDetailId(current=>current===detailKey(recipe)?null:detailKey(recipe))} style={({pressed})=>[s.potionRowMain,stackPotion&&s.potionRowWrap,pressed&&{opacity:.72}]}>
      <ItemArtwork itemId={recipe.output.itemId} size={44}/>
      <View style={s.potionRowCopy}>
        <Text style={[s.name,{color:C.text}]} numberOfLines={stackPotion?undefined:2}>{itemName(recipe.output.itemId)}{regionVariant(recipe)?' · '+regionVariant(recipe):''}</Text>
        <Text style={[s.caption,{color:C.muted}]} numberOfLines={mobile?undefined:2}>{benefit(recipe)}</Text>
        <Text style={[s.ready,{color:isActive||available?C.good:C.warning}]}>{isActive?'● '+gt('Active'):available?available+' '+gt('batches'):reason}</Text>
      </View>
      <View style={[s.potionRowSide,stackPotion&&s.potionRowSideWrap]}>
        <Text style={[s.tier,{color:locked?C.warning:C.muted}]}>{gt('Lv {level}',{level:recipe.level})}</Text>
        <Text style={[s.caption,{color:C.muted}]}>{recipe.gold} {gt('Gold')}</Text>
        {available>0&&!isActive?<Text style={[s.caption,{color:C.good}]}>{gt('Choose quantity')}</Text>:null}<DisclosureMark expanded={isExpanded}/>
      </View>
    </Pressable>
    {isExpanded?renderInlineDetails(recipe):null}
  </View>;
 };
 return <View style={s.root}>
  {activeId?<View style={[s.active,{backgroundColor:C.goodSurface,borderColor:C.good}]}>
    <View style={s.line}><Text style={[s.bold,{color:C.good}]}>{gt('Crafting')} · {gt('Active')}</Text><Text style={[s.name,{color:C.text}]}>{all.find(r=>r.id===activeId)?itemName(all.find(r=>r.id===activeId)!.output.itemId):activeId}</Text></View>
    <Text style={[s.caption,{color:C.muted}]}>{(activity?.kind==='alchemy'?activity?.brew?.remainingBatches:activity?.processing?.remainingBatches)??0} {gt('batches')} {gt('reserved')} · {gt('Production stops after your selected batches are completed.')}</Text>
    <Text style={[s.caption,{color:C.muted}]}>{gt('Use the main Activity bar to stop or claim production.')}</Text>
  </View>:null}
  <View style={[s.recipeHeader,{borderColor:C.line,backgroundColor:C.panel}]}><View style={s.line}><Text style={[s.title,{color:C.text}]}>{gt('Recipes')}</Text><Pressable accessibilityRole="checkbox" accessibilityState={{checked:readyOnly}} onPress={()=>setReadyOnly(x=>!x)} style={[s.toggle,{borderColor:C.line,backgroundColor:readyOnly?C.selection:C.panel2}]}><Text style={[s.caption,{color:C.text}]}>{readyOnly?'✓ ':''}{gt('Craftable only')}</Text></Pressable></View>
  <View accessibilityRole="tablist" style={s.categories}>{groups.map(g=><Pressable key={g} accessibilityRole="tab" accessibilityState={{selected:category===g}} onPress={()=>{setCategory(g);setDetailId(null)}} style={[s.category,{borderColor:category===g?C.selectionLine:C.line,backgroundColor:category===g?C.selection:C.panel2}]}><Text style={[s.categoryText,{color:category===g?C.text:C.muted}]}>{gt(g as 'Fish'|'Meals'|'Potions'|'Infusions')}</Text></Pressable>)}</View>
  </View>
  {busy?<Text accessibilityLiveRegion="polite" style={[s.caption,{color:C.info}]}>{gt('Starting…')}</Text>:null}
  {error?<Text accessibilityRole="alert" accessibilityLiveRegion="polite" style={[s.caption,{color:C.bad}]}>{error}</Text>:null}
  {potionList?<View style={s.potionList}>
    <Text style={[s.caption,{color:C.muted}]}>{gt('Draughts heal between dungeon rooms, never in boss fights. Select one buff tonic per dungeon run or boss attempt. It lasts until the end and is consumed even on failure.')}</Text>
    {([1,2,3] as const).map(tier=>{
      const rows=recipes.filter(recipe=>potionDef(recipe.output.itemId)?.tier===tier);
      return rows.length?<View key={tier} style={s.potionTierGroup}>
        <View style={s.potionTierHeading}>
          <Text style={[s.potionTierTitle,{color:C.text}]}>T{tier} {gt('Potions')}</Text>
          <View style={[s.potionTierDivider,{backgroundColor:C.line}]}/>
          <Text style={[s.caption,{color:C.muted}]}>{gt('Lv {level}',{level:POTION_TIER_UNLOCK_LEVELS[tier]})}+</Text>
        </View>
        {rows.map(renderPotionRow)}
      </View>:null;
    })}
  </View>:  <View style={s.grid}>{recipes.map(recipe=>{
    const available=count(recipe),isActive=activeId===recipe.id,meal=mealBonusDef(recipe.output.itemId);
    return <View key={recipe.id} style={[s.tile,{width:skillId==='alchemy'?'100%':mobile?'100%':'48.7%',borderColor:isActive?C.good:C.line,backgroundColor:C.panel}]}>
     <Pressable accessibilityRole="button" accessibilityLabel={itemName(recipe.output.itemId)+'. '+benefit(recipe)+(skillId==='cooking'?'. '+cookingXpLabel(recipe):'')+(meal?'. '+cookingMealEffectText(language,meal):'')+'. '+(isActive?gt('Active'):available?gt('Choose quantity'):skillId==='alchemy'?missingReason(recipe):gt('Requirements missing'))} accessibilityHint={gt('Show recipe details')} accessibilityState={skillId==='alchemy'?{expanded:detailId===recipe.id}:undefined} onPress={()=>setDetailId(current=>current===recipe.id?null:recipe.id)} style={({pressed})=>[s.tileTap,skillId==='alchemy'&&s.alchemyTileTap,pressed&&{opacity:.7}]}>
      <ItemArtwork itemId={recipe.output.itemId} size={48}/><View style={s.potionRowCopy}><View style={s.line}><Text style={[s.tier,{color:recipe.level>skillLevel?C.warning:C.muted}]}>{gt('Lv {level}',{level:recipe.level})}</Text><DisclosureMark expanded={detailId===recipe.id}/></View>
      <Text style={[s.name,{color:C.text}]} numberOfLines={mobile?undefined:2}>{itemName(recipe.output.itemId)}</Text>
      <Text style={[s.caption,{color:C.muted}]} numberOfLines={mobile?undefined:2}>{benefit(recipe)}</Text>
      {skillId==='cooking'?<Text style={[s.xp,{color:C.good}]}>{cookingXpLabel(recipe)}</Text>:null}
      {meal?<Text style={[s.buff,{color:C.info}]} numberOfLines={mobile?undefined:2}>{cookingMealEffectText(language,meal)} · {meal.durationHours}h</Text>:null}
      <Text style={[s.ready,{color:isActive||available?C.good:C.warning}]}>{isActive?'● '+gt('Active'):available?'▶ '+available+' '+gt('batches'):skillId==='alchemy'?missingReason(recipe):recipe.level>skillLevel?gt('Locked'):gt('Needs materials')}</Text></View>
     </Pressable>
     {skillId==='alchemy'&&detailId===recipe.id?renderInlineDetails(recipe):null}
    </View>;
   })}
  </View>}
  {!recipes.length?<Text style={[s.caption,{color:C.muted}]}>{gt('No recipes available.')}</Text>:null}
  <GameModalSurface visible={skillId==='cooking'&&!!detail} reduceMotion={state.settings.reduceMotion} onClose={()=>setDetailId(null)} surfaceStyle={s.detailModal}>
    {detail?<>
      <GameModalHeader domain="crafting" title={itemName(detail.output.itemId)+(regionVariant(detail)?' · '+regionVariant(detail):'')} onClose={()=>setDetailId(null)} closeDisabled={busy}/>
      <ScrollView style={s.detailScroll} contentContainerStyle={s.detailContent} keyboardShouldPersistTaps="handled" showsVerticalScrollIndicator={false} showsHorizontalScrollIndicator={false}>
        <View style={s.line}><ItemArtwork itemId={detail.output.itemId} size={52}/><Text style={[s.caption,{color:C.good,flex:1}]}>{benefit(detail)}</Text></View>
        {detail.skillId==='cooking'?<Text style={[s.xp,{color:C.good}]}>{cookingXpLabel(detail)}</Text>:null}
        {detailXp?.usingReservedRate?<Text style={[s.caption,{color:C.muted}]}>{ct('Current cooking run uses the XP rate reserved when it started.')}</Text>:null}
        {detailMeal?<><Text style={[s.buff,{color:C.info}]}>{cookingMealEffectText(language,detailMeal)} · {detailMeal.durationHours}h</Text><Text style={[s.caption,{color:C.muted}]}>{ct('Activate meal buffs from Inventory. Auto-eat only restores HP.')} {ct('Same meal extends duration up to {hours}h.',{hours:MAX_MEAL_BUFF_HOURS})}</Text></>:null}
        <Text style={[s.caption,{color:C.muted}]}>{gt('Per batch')}: {detail.output.quantity} {gt('items')} · {detail.gold} {gt('Gold')} · {timeLabel(professionActionPace(state,detail,'batch').cycleSeconds)}</Text>
        {planningMax(detail)>0?<CraftQuantitySelector key={detail.id} value={chosen(detail)} max={planningMax(detail)} affordableMax={queueable(detail)?count(detail):undefined} presets={queueable(detail)?[1,25,50,100]:undefined} onChange={value=>setSelectedBatches(prev=>({...prev,[detail.id]:value}))} disabled={busy||queueBusy||(!queueable(detail)&&activeId===detail.id)} unit={gt('batches')} limitLabel={gt(queueable(detail)?'Maximum craftable quantity':'Maximum production')+': '+count(detail)}/>:null}
         {planningMax(detail)>0?<Text style={[s.caption,{color:C.text}]}>{gt('Selected')}: {chosen(detail)*detail.output.quantity} {gt('items')} · {chosen(detail)*detail.gold} {gt('Gold')} ·  +{formatGameNumber(Math.min(detailXp?.remainingToCap??0,Math.floor((detailXp?.rawXpPerBatch??0)*chosen(detail)+1e-9)),state.settings.numberMode,language)} {gt('XP')} · {timeLabel(chosen(detail)*professionActionPace(state,detail,'batch').cycleSeconds)}</Text>:<Text style={[s.caption,{color:C.warning}]}>{activity?gt('Stop the current activity to release reserved materials before starting another recipe.'):missingReason(detail)}</Text>}
        <IngredientList inputs={detail.inputs.map(r=>({...r,quantity:r.quantity*Math.max(1,chosen(detail)),inventory:state.inventory.stacks.filter(s=>s.itemId===r.itemId).reduce((n,s)=>n+s.quantity,0),bank:state.bank.stacks.filter(s=>s.itemId===r.itemId).reduce((n,s)=>n+s.quantity,0)}))} numberMode={state.settings.numberMode} showStorage/>
        {skillId==='alchemy'&&potionDef(detail.output.itemId)?.effect.kind==='healing'?<Text style={[s.caption,{color:C.info}]}>{gt('Healing potions work between dungeon rooms, where food is disabled. Boss fights allow no healing potions. Choose a potion from the HP menu.')}</Text>:null}
      </ScrollView>
    {queueable(detail)?<QueueActivitySheet key={detail.id} state={state} entry={{kind:detail.skillId==='alchemy'?'alchemy':'processing',targetId:detail.id}} sharedCraftCount={chosen(detail)} startAction={<Pressable accessibilityRole="button" accessibilityState={{disabled:busy||queueBusy||!canStart(detail)||activeId===detail.id,busy}} disabled={busy||queueBusy||!canStart(detail)||activeId===detail.id} onPress={()=>start(detail)} style={[s.primary,{backgroundColor:C.accent,opacity:(busy||queueBusy||!canStart(detail))?0.5:1}]}><Text style={[s.bold,{color:C.panel}]}>{activeId===detail.id?gt('Active'):busy?gt('Starting…'):skillId==='cooking'?gt('Start Cooking'):gt('Start Brewing')}</Text></Pressable>} disabled={busy} onBusyChange={setQueueBusy} onClose={()=>setDetailId(null)} onCommand={onQueueCommand}/>:<Pressable accessibilityRole="button" accessibilityState={{disabled:busy||queueBusy||!canStart(detail)||activeId===detail.id,busy}} disabled={busy||queueBusy||!canStart(detail)||activeId===detail.id} onPress={()=>start(detail)} style={[s.primary,{backgroundColor:C.accent,opacity:(busy||queueBusy||!canStart(detail))?0.5:1}]}><Text style={[s.bold,{color:C.panel}]}>{activeId===detail.id?gt('Active'):busy?gt('Starting…'):skillId==='cooking'?gt('Start Cooking'):gt('Start Brewing')}</Text></Pressable>}
      {error?<Text accessibilityRole="alert" accessibilityLiveRegion="polite" style={[s.caption,{color:C.bad}]}>{error}</Text>:null}
    </>:null}
  </GameModalSurface>
  <Text style={[s.caption,{color:C.muted}]}>{gt('Select a recipe, choose a batch quantity, then start. Materials and Gold are reserved when the run begins.')}</Text>
 </View>;
}
const s=StyleSheet.create({
 root:{gap:8},recipeHeader:{gap:5,padding:8,borderWidth:1,borderRadius:10},line:{flexDirection:'row',flexWrap:'wrap',alignItems:'center',justifyContent:'space-between',gap:8},title:{fontSize:17,fontWeight:'800',lineHeight:22},name:{fontSize:13,fontWeight:'800',lineHeight:18},bold:{fontSize:12,fontWeight:'800'},caption:{fontSize:12,lineHeight:17},xp:{fontSize:12,lineHeight:18,fontWeight:'900'},tier:{fontSize:11,fontWeight:'800'},ready:{fontSize:12,lineHeight:17,fontWeight:'700',marginTop:2},buff:{fontSize:11,fontWeight:'800',lineHeight:16},toggle:{borderWidth:1,borderRadius:8,paddingHorizontal:10,minHeight:44,justifyContent:'center'},
 categories:{flexDirection:'row',flexWrap:'wrap',gap:6},category:{flex:1,minWidth:0,minHeight:44,borderWidth:1,borderRadius:8,justifyContent:'center',alignItems:'center',paddingHorizontal:4},categoryText:{fontSize:11,fontWeight:'800'},
 sourceSelector:{gap:5},sourceChoices:{flexDirection:'row',flexWrap:'wrap',gap:5},sourceChip:{borderRadius:7,borderWidth:1,paddingHorizontal:10,minHeight:44,justifyContent:'center'},
 potionList:{gap:14},potionTierGroup:{gap:7},potionTierHeading:{minHeight:28,flexDirection:'row',flexWrap:'wrap',alignItems:'center',gap:6},potionTierTitle:{fontSize:12,fontWeight:'900',letterSpacing:.6},potionTierDivider:{height:1,flex:1},
 potionRow:{borderWidth:1,borderRadius:11,overflow:'hidden'},potionRowMain:{minHeight:72,flexDirection:'row',alignItems:'center',gap:10,padding:10},potionRowWrap:{flexWrap:'wrap'},potionRowCopy:{flex:1,minWidth:0,gap:3},potionRowSide:{minWidth:54,maxWidth:112,alignItems:'flex-end',alignSelf:'stretch',justifyContent:'space-between'},potionRowSideWrap:{flexBasis:'100%',maxWidth:'100%',flexDirection:'row',flexWrap:'wrap',alignItems:'center',gap:5},inlineDetails:{gap:9,padding:11,borderTopWidth:1},
 grid:{flexDirection:'row',flexWrap:'wrap',justifyContent:'space-between',gap:8},tile:{borderWidth:1,borderRadius:11,overflow:'hidden'},tileTap:{minHeight:88,padding:10,gap:8,flexDirection:'row',alignItems:'center'},alchemyTileTap:{minHeight:80},detail:{borderWidth:1,borderRadius:11,padding:12,gap:10},detailModal:{maxHeight:'86%'},detailScroll:{flexGrow:0,flexShrink:1},detailContent:{gap:10,paddingBottom:8},primary:{minHeight:48,alignItems:'center',justifyContent:'center',borderRadius:8},
 secondary:{minHeight:44,flex:1,alignItems:'center',justifyContent:'center',borderWidth:1,borderRadius:8},active:{borderWidth:1,borderRadius:11,padding:12,gap:5}
});
