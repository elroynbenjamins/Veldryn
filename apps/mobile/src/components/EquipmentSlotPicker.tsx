import {setFocusText} from '../i18n/set-focus-text';
import {contentText} from '../i18n/content-text';
import {useEffect,useMemo,useRef,useState,type ComponentRef} from 'react';
import {Pressable,ScrollView,StyleSheet,Text,View,useWindowDimensions} from 'react-native';
import type {GameState,GearSlot} from '../core/types';
import {availableEquipmentChoicesForSlot} from '../core/equipment-slot-picker';
import {previewEquipmentForComparison} from '../core/equipment-preview';
import {effectiveStats} from '../core/game';
import {combatPowerRating,signedCombatPower} from '../core/combat-power';
import {equipmentTradeOff} from '../core/equipment-trade-off';
import {craftedGearDisplayQuality,craftedGearInstances,equippedCraftedGearRarity} from '../core/crafted-gear-instances';
import {enhancedGearStats,gearEnhancement,gemSocketState,legacyGemBonusValue,gemEffectDescription} from '../core/equipment-enhancement';
import {displayPercent,displayStat} from '../core/stat-display';
import {EQUIPMENT_SLOT_LABELS} from '../core/equipment-screen';
import {profileError,profileText} from '../i18n/profile';
import {useGameLanguage} from '../i18n/GameLanguageProvider';
import {useGameplayText} from '../i18n/gameplay';
import {useGameTheme} from '../theme/ThemeContext';
import {equipmentTheme,radii,typography,type ThemeColors} from '../theme/theme';
import {GameModalSurface,GameModalHeader} from './GameModalSurface';
import {EquipmentArtwork} from './EquipmentArtwork';
import {GameButton} from './GameButton';
import {SelectMark} from './StateMark';
import {itemDef} from '../content/items';
import {itemRarity,rarityMeta,rarityNameColor,GEAR_RARITIES} from '../core/item-rarity';
import {equipmentComparison} from '../core/equipment-comparison';
import {weaponBonusComparisonRows} from '../core/weapon-bonus-display';
import {equipmentSetDef,equippedSetPieceCount} from '../content/equipment-sets';
import {localizedItemName} from '../i18n/starter-item-names';
import {equipmentPouchText} from '../i18n/equipment-pouch-ui';
import {itemDetailContent} from '../i18n/item-details';
import {weaponBonusStatText} from '../i18n/weapon-bonus-ux';
import {canonicalGemMetaV1,formatGemValueV1} from '../core/gem-progression-v1';
import {gemRolledValueV1} from '../content/gems-v1';

type Props={
 state:GameState;slot:GearSlot;
 onEquip:(itemId:string)=>Promise<void>|void;
 onEquipInstance?:(instanceId:string)=>Promise<void>|void;
 onEquipPouch?:(itemId:string)=>Promise<void>|void;
 onClose:()=>void;onInventory?:()=>void;
};
const percent=displayPercent;
const delta=(value:number)=>{const n=displayStat(value);return n>=0?'+'+n:String(n)};
const changeColor=(C:ThemeColors,value:number)=>displayStat(value)>0?C.good:displayStat(value)<0?C.bad:C.muted;

/** Compact character-screen picker, selecting the exact forged copy first. */
export function EquipmentSlotPicker({state,slot,onEquip,onEquipInstance,onEquipPouch,onClose,onInventory}:Props){
 const C=useGameTheme(),s=useMemo(()=>makeStyles(C),[C]),language=useGameLanguage(),{gt,gl}=useGameplayText();
 const {width,height,fontScale}=useWindowDimensions(),short=height<700||fontScale>=1.3,stacked=width<350||fontScale>=1.3;
 const [selectedKey,setSelectedKey]=useState<string|null>(null),[details,setDetails]=useState(true),[busy,setBusy]=useState(false),[error,setError]=useState('');
 const [choosing,setChoosing]=useState(false),[sort,setSort]=useState<'power'|'quality'|'rarity'>('power');
 const scrollRef=useRef<ComponentRef<typeof ScrollView>>(null);
 const pending=useRef(false);
 useEffect(()=>{setSelectedKey(null);setDetails(true);setChoosing(false);setError('');},[slot]);
 const before=effectiveStats(state),beforeCP=useMemo(()=>combatPowerRating(state).total,[state]);
 const instances=useMemo(()=>new Map<string,import('../core/types').CraftedGearInstance>(craftedGearInstances(state).map(row=>[row.id,row] as const)),[state.account.craftedGearInstances]);
 const choices=useMemo(()=>availableEquipmentChoicesForSlot(state,slot).flatMap(choice=>{
  try{
  const projected=previewEquipmentForComparison(state,choice.itemId,choice.instanceId,choice.source);
  const after=effectiveStats(projected),item=itemDef(choice.itemId),afterCP=combatPowerRating(projected).total;
  const instance=choice.instanceId?instances.get(choice.instanceId):undefined;
  return [{...choice,item,instance,after,projected,key:choice.instanceId?'copy:'+choice.instanceId:'legacy:'+choice.source+':'+choice.itemId,
   afterCP,powerDelta:afterCP-beforeCP}];
  }catch{return []}
 }).sort((a,b)=>b.powerDelta-a.powerDelta),[state,slot,instances,beforeCP]);
 const selected=selectedKey===null?choices[0]:choices.find(choice=>choice.key===selectedKey);
 const comparison=selected?equipmentComparison(state,selected.projected):undefined;
 const oldId=state.character?.equipment[slot],old=oldId?itemDef(oldId):undefined;
 const oldRarity=old?rarityMeta(equippedCraftedGearRarity(state,slot)??itemRarity(old)):undefined;
 const oldSockets=oldId?gemSocketState(state,oldId):undefined;
 const trade=selected?equipmentTradeOff(before,selected.after):undefined;
 const oldInstance=state.character?.equipmentInstanceIds?.[slot];
 const same=selected&&oldId===selected.itemId&&(selected.instanceId?oldInstance===selected.instanceId:!oldInstance);
  const socket=selected?gemSocketState(selected.projected,selected.itemId):undefined;
  const sets=comparison?.sets??[];
 const changes=selected?[
  {label:gl('Attack'),value:selected.after.attack-before.attack},
  {label:gl('Defense'),value:selected.after.defense-before.defense},
  {label:gl('Max health'),value:selected.after.hp-before.hp},
 ]:[];
 const sortedChoices=useMemo(()=>[...choices].sort((a,b)=>{
  const quality=(choice:typeof a)=>choice.instance?craftedGearDisplayQuality(choice.instance):-1;
  const rarity=(choice:typeof a)=>GEAR_RARITIES.findIndex(row=>row.id===(choice.instance?.rarity??itemRarity(choice.item)));
  return (sort==='quality'?quality(b)-quality(a):sort==='rarity'?rarity(b)-rarity(a):0)||b.powerDelta-a.powerDelta||a.key.localeCompare(b.key);
 }),[choices,sort]);
 const ui=(label:string)=>equipmentPouchText(language,label);
 const changeView=(next:boolean)=>{setChoosing(next);scrollRef.current?.scrollTo({y:0,animated:false});};
 function itemPanel(snapshot:GameState,item:ReturnType<typeof itemDef>|undefined,instanceId:string|undefined,label:string,power:number,rarityId?:ReturnType<typeof itemRarity>){
  if(!item)return <View style={s.itemPanel}><Text style={s.kicker}>{label}</Text><Text style={s.note}>{gl('Empty slot')}</Text></View>;
  const record=instanceId?instances.get(instanceId):undefined;
  const copy=record&&record.itemId===item.id&&record.ownerCharacterId===snapshot.character?.id?record:undefined;
  const rarity=rarityMeta(rarityId??copy?.rarity??itemRarity(item)),rank=gearEnhancement(snapshot,item.id).rank;
  const stats=enhancedGearStats(snapshot,item.id),gems=gemSocketState(snapshot,item.id);
  const rolls=[...(copy?.weaponBonuses??[]),...(copy?.equipmentBonuses??[])];
  const set=equipmentSetDef(item.equipmentSetId);
  const gemLine=(id:string,roll:number|undefined,effect:boolean)=>{
   const meta=canonicalGemMetaV1(id);
   const detail=effect?(meta?percent(gemRolledValueV1(meta.familyId,meta.grade,roll))+' · ':'')+gemEffectDescription(id,roll):meta?formatGemValueV1(meta.familyId,meta.grade,roll):percent(legacyGemBonusValue(id,roll))+' '+gl(itemDef(id).gemStat??'Stat');
   return localizedItemName(language,id)+' · '+contentText(language,detail);
  };
  return <View style={[s.itemPanel,{borderColor:rarity.color}]}>
   <Text style={s.kicker}>{label}</Text>
   <EquipmentArtwork item={item} rarity={rarity.id} size={42} framed={false}/>
   <Text style={[s.currentName,{color:rarityNameColor(rarity.id,C.dark,C.text)}]}>{localizedItemName(language,item.id)}{rank?' +'+rank:''}</Text>
   <Text style={s.meta}>{contentText(language,rarity.label)}{copy?' · Q'+craftedGearDisplayQuality(copy):''}{set?' · '+contentText(language,set.tier):''}</Text>
   <Text style={s.itemValue}>{ui('Character power')} (CP) {power.toLocaleString(language)}</Text>
   {copy?<View accessibilityLabel={'Q'+craftedGearDisplayQuality(copy)} style={s.qualityTrack}><View style={[s.qualityFill,{width:`${craftedGearDisplayQuality(copy)}%`,backgroundColor:rarity.color}]}/></View>:null}
   <Text style={s.groupHeading}>{gl('BASE STATS')}</Text>
   {([[gl('Attack'),stats.attack],[gl('Defense'),stats.defense],[gl('Max health'),stats.hp]] as const).map(([name,value])=><View key={name} style={s.itemStat}><Text style={s.itemLabel}>{name}</Text><Text style={s.itemValue}>{displayStat(value)}</Text></View>)}
   <Text style={s.groupHeading}>{ui('INNATE TRAIT')}</Text>
   <Text style={item.passive?s.innate:s.note}>{item.passive?contentText(language,item.passive):'—'}</Text>
   <Text style={s.groupHeading}>{ui('RANDOM BONUS ROLLS')}</Text>
   {rolls.length?rolls.map(roll=><View key={roll.stat} style={s.itemStat}><Text style={s.itemLabel}>{weaponBonusStatText(language,roll.stat)}</Text><Text style={[s.itemValue,{color:rarityNameColor(rarity.id,C.dark,C.good)}]}>+{(roll.basisPoints/100).toFixed(1)}%</Text></View>):<Text style={s.note}>—</Text>}
   <Text style={s.groupHeading}>{gl('Enhancement')} · +{rank}</Text>
   <Text style={s.itemLabel}>{gl('Stat gem')}: {gems.statGemId?gemLine(gems.statGemId,gems.statGemRollPercent,false):gl('Empty')}</Text>
   <Text style={s.itemLabel}>{gl('Effect gem')}: {gems.effectGemId?gemLine(gems.effectGemId,gems.effectGemRollPercent,true):gl('Empty')}</Text>
   {set&&snapshot.character?<><Text style={s.groupHeading}>{gl('Set progress')}</Text><Text style={s.itemValue}>{contentText(language,set.name)} · {equippedSetPieceCount(snapshot.character.equipment,set)}/{set.itemIds.length||10}</Text><Text style={s.note}>{contentText(language,set.path)} · {setFocusText(language,set.buildFocus)}</Text></>:null}
  </View>;
 }
  const currentRecord=oldInstance?instances.get(oldInstance):undefined;
 const currentCopy=currentRecord&&currentRecord.itemId===oldId&&currentRecord.ownerCharacterId===state.character?.id?currentRecord:undefined;
 const currentRolls=[...(currentCopy?.weaponBonuses??[]),...(currentCopy?.equipmentBonuses??[])];
 const nextRolls=[...(selected?.instance?.weaponBonuses??[]),...(selected?.instance?.equipmentBonuses??[])];
 const rollChanges=weaponBonusComparisonRows(currentRolls,nextRolls).map(row=>({stat:row.stat,before:row.beforeBps,after:row.afterBps})).filter(row=>row.before!==row.after);
 const close=()=>{if(!pending.current)onClose()};
 async function equip(){
  if(!selected||same||pending.current||choosing)return;
  if(selected.instanceId&&!onEquipInstance){onInventory?.();return;}
  pending.current=true;setBusy(true);setError('');
  try{
   if(selected.instanceId)await onEquipInstance!(selected.instanceId);
   else if(selected.source==='equipment_pouch'){
    if(!onEquipPouch)throw new Error('Equipment Pouch equip is unavailable');
    await onEquipPouch(selected.itemId);
   }else await onEquip(selected.itemId);
   onClose();
  }catch(cause){setError(profileError(language,cause,'Action failed. Please try again.'))}
  finally{pending.current=false;setBusy(false)}
 }
 return <GameModalSurface visible onClose={close} dismissOnBackdrop={!busy} reduceMotion={state.settings.reduceMotion} surfaceStyle={[s.surface,{height:Math.min(height*.82,short?570:690)}]}>
  <GameModalHeader domain="inventory" eyebrow={profileText(language,'Compare & Swap')} title={profileText(language,EQUIPMENT_SLOT_LABELS[slot])} onClose={close} closeDisabled={busy}/>
  <ScrollView ref={scrollRef} style={s.scroll} contentContainerStyle={s.body} showsVerticalScrollIndicator={false} showsHorizontalScrollIndicator={false}>
   <Pressable accessibilityRole="button" accessibilityState={{expanded:choosing,disabled:busy}} disabled={busy} onPress={()=>changeView(!choosing)} style={s.pickerToggle}>
    <Text style={s.heading}>{gl('AVAILABLE EQUIPMENT')} ({choices.length})</Text><Text style={s.moreText}>{choosing?gl('SWAP PREVIEW')+' ↑':ui('Choose equipment')+' ↓'}</Text>
   </Pressable>
   {!choosing&&selected?<View style={s.previewHead}><Text style={s.heading}>CP</Text><Text style={[s.previewPower,{color:changeColor(C,selected.powerDelta)}]} >{signedCombatPower(selected.powerDelta,language)}</Text></View>:null}
   {!choosing?<View style={[s.comparePanels,stacked&&s.compareStack]}>
    {itemPanel(state,old,oldInstance??undefined,gl('CURRENTLY EQUIPPED'),beforeCP,oldRarity?.id)}
    {selected?itemPanel(selected.projected,selected.item,selected.instanceId,ui('Selected equipment'),selected.afterCP):null}
   </View>:null}
   {state.activity?.kind==='combat'?<Text style={s.huntHint}>{gt('Equipment swaps keep your hunt running. Health is not restored.')}</Text>:null}
   {choosing&&choices.length>0?<View style={s.sortRow}>{(['power','quality','rarity'] as const).map(mode=><Pressable key={mode} accessibilityRole="button" accessibilityState={{selected:sort===mode}} onPress={()=>setSort(mode)} style={[s.sortButton,sort===mode&&s.choiceActive]}><Text style={s.moreText}>{mode==='power'?'CP':gl(mode==='quality'?'Quality':'Rarity')}</Text></Pressable>)}</View>:null}
   {choices.length?(choosing?sortedChoices.map(choice=>{
    const rarity=rarityMeta(choice.instance?.rarity??itemRarity(choice.item)),rank=gearEnhancement(choice.projected,choice.itemId).rank;
    const candidateSet=equipmentSetDef(choice.item.equipmentSetId);
    const active=choice.key===(selected?.key);
    return <Pressable key={choice.key} accessibilityRole="button" accessibilityState={{selected:active,disabled:busy}}
     accessibilityLabel={localizedItemName(language,choice.item.id)+' · '+contentText(language,rarity.label)+(choice.instance?' · Q'+craftedGearDisplayQuality(choice.instance):'')+' · '+profileText(language,'Combat Power')+' '+signedCombatPower(choice.powerDelta,language)}
     disabled={busy} onPress={()=>{setSelectedKey(choice.key);setDetails(true);setError('');changeView(false);}}
     style={({pressed})=>[s.choice,active&&s.choiceActive,pressed&&!busy&&s.choicePressed]}>
      <EquipmentArtwork item={choice.item} rarity={rarity.id} size={44} framed={false}/>
      <View style={s.flex}>
       <Text numberOfLines={1} style={[s.choiceName,{color:rarityNameColor(rarity.id,C.dark,C.text)}]}>{localizedItemName(language,choice.item.id)}{rank?' +'+rank:''}</Text>
       <Text numberOfLines={1} style={s.meta}>{contentText(language,rarity.label)}{choice.instance?' · Q'+craftedGearDisplayQuality(choice.instance):''}{' · '+(choice.source==='equipment_pouch'?gl('Equipment Pouch'):gl('Inventory'))}</Text>
       {choice.instance?<View style={s.qualityTrack}><View style={[s.qualityFill,{width:`${craftedGearDisplayQuality(choice.instance)}%`,backgroundColor:rarity.color}]}/></View>:null}
       {[...(choice.instance?.weaponBonuses??[]),...(choice.instance?.equipmentBonuses??[])].map(roll=><Text key={roll.stat} style={s.innate}>{weaponBonusStatText(language,roll.stat)} +{(roll.basisPoints/100).toFixed(1)}%</Text>)}
       {choice.item.passive?<Text style={s.note}>{contentText(language,choice.item.passive)}</Text>:null}
       {candidateSet?<Text numberOfLines={1} style={s.meta}>{contentText(language,candidateSet.path)+' · '+setFocusText(language,candidateSet.buildFocus)}</Text>:null}
      </View>
      <View style={s.choiceEnd}><Text style={[s.choiceDelta,{color:changeColor(C,choice.powerDelta)}]}>{signedCombatPower(choice.powerDelta,language)}</Text><Text style={s.powerLabel}>CP</Text></View>
      <SelectMark state={active?'on':'off'} size={16} color={equipmentTheme(C).goldSoft}/>
     </Pressable>
   }):null):<View style={s.empty}><Text style={s.note}>{gt('No spare equipment in Inventory or Equipment Pouch.')}</Text><GameButton compact tone="secondary" title={gl('Open Inventory')} onPress={()=>{close();onInventory?.()}} disabled={!onInventory}/></View>}
   {!choosing&&selected&&trade?<View style={s.preview}>
    <View style={s.previewHead}><Text style={s.heading}>{gl('SWAP PREVIEW')}</Text>
     <Text style={[s.previewPower,{color:changeColor(C,selected.powerDelta)}]}>CP {signedCombatPower(selected.powerDelta,language)}</Text>
    </View>
    <Text style={[s.trade,{color:trade.grade==='downgrade'?C.bad:trade.grade==='improvement'?C.good:trade.grade==='tradeoff'?C.warning:C.muted}]}>{trade.grade==='neutral'&&comparison&&(selected?.powerDelta!==0||comparison.secondary.length>0||comparison.effects.length>0)?gl('Other combat bonuses changed'):gl(trade.title)}</Text>
    {rollChanges.length?<View style={s.detailBox}>
     <Text style={s.heading}>{ui('RANDOM BONUS ROLLS')}</Text>
     {rollChanges.map(row=><View key={row.stat} style={s.detailRow}><Text style={s.detailLabel}>{weaponBonusStatText(language,row.stat)}</Text><Text style={s.detailValue}>{(row.before/100).toFixed(1)}% → {(row.after/100).toFixed(1)}%</Text><Text style={[s.detailChange,{color:row.after>row.before?C.good:C.bad}]}>{row.after>row.before?'+':''}{((row.after-row.before)/100).toFixed(1)} pp</Text></View>)}
    </View>:null}
    <View style={s.chips}>{changes.map(stat=><View key={stat.label} style={s.chip}><Text style={s.chipLabel}>{stat.label}</Text><Text style={[s.chipValue,{color:changeColor(C,stat.value)}]}>{delta(stat.value)}</Text></View>)}</View>
    {sets.length?<Text style={s.warning}>{gl('Set progress')}: {sets.map(set=>contentText(language,set.name)+' '+set.before+' → '+set.after+'/'+set.total+set.milestones.map(m=>' · '+(m.status==='pending'?gl('6-piece trigger not active'):contentText(language,'{count} pieces',{count:m.threshold})+' '+(m.direction==='gained'?gl('bonus active'):gl('bonus lost')))).join('')).join(' · ')}</Text>:null}
    {oldSockets?.effectGemId!==socket?.effectGemId?<Text style={s.warning}>{gl('Effect gem')}: {oldSockets?.effectGemId?localizedItemName(language,oldSockets.effectGemId):gl('Empty')} → {socket?.effectGemId?localizedItemName(language,socket.effectGemId):gl('Empty')}</Text>:null}
    <Pressable accessibilityRole="button" accessibilityState={{expanded:details}} onPress={()=>setDetails(v=>!v)} style={s.more}>
     <Text style={s.moreText}>{gl('Full stats, gems & set bonuses')}</Text><Text style={s.moreIcon}>{details?'−':'+'}</Text>
    </Pressable>
    {details?<View style={s.detailBox}>
     {([
      [gl('Attack'),before.attack,selected.after.attack],
      [gl('Defense'),before.defense,selected.after.defense],
      [gl('Max health'),before.hp,selected.after.hp],
     ] as Array<[string,number,number]>).map(([label,current,next])=><View key={label} style={s.detailRow}><Text style={s.detailLabel}>{label}</Text><Text style={s.detailValue}>{displayStat(current)} → {displayStat(next)}</Text><Text style={[s.detailChange,{color:changeColor(C,next-current)}]}>{delta(next-current)}</Text></View>)}
     <View style={s.detailRow}><Text style={s.detailLabel}>{profileText(language,'Combat Power')}</Text><Text style={s.detailValue}>{beforeCP.toLocaleString(language)} → {selected.afterCP.toLocaleString(language)}</Text><Text style={[s.detailChange,{color:changeColor(C,selected.powerDelta)}]}>{signedCombatPower(selected.powerDelta,language)}</Text></View>
     {sets.map(set=><Text key={set.id} style={s.note}>{contentText(language,set.name)} · {set.before} → {set.after}/10</Text>)}
     {[...(comparison?.secondary??[]),...(comparison?.effects??[])].map(row=><View key={row.key} style={s.detailRow}><Text style={s.detailLabel}>{gl(row.label)}</Text><Text style={s.detailValue}>{percent(row.before)} → {percent(row.after)}</Text><Text style={[s.detailChange,{color:row.after>row.before?C.good:C.bad}]}>{row.after>row.before?'+':''}{Number(((row.after-row.before)*100).toFixed(3))} pp</Text></View>)}
    </View>:null}
   </View>:null}
  </ScrollView>
  <View style={s.footer}>
   {!!error?<Text accessibilityRole="alert" style={s.error}>{error}</Text>:null}
   {selected&&!choosing?<GameButton title={same?gl('Currently equipped'):selected.instanceId&&!onEquipInstance?gl('View in Inventory'):busy?gl('Equipping…'):old?gl('Swap Equipment'):gt('Equip {slot}',{slot:gl(slot)})}
     loading={busy} disabled={!!same||busy} onPress={()=>void equip()}/>:null}
   {choosing||!selected&&choices.length>0?<Text style={s.footerHint}>{gl('Choose equipment to preview before equipping.')}</Text>:null}
  </View>
 </GameModalSurface>;
}
function makeStyles(C:ThemeColors){
 const E=equipmentTheme(C);
 return StyleSheet.create({
  surface:{maxWidth:530,backgroundColor:E.panel,borderColor:C.lineStrong},
  scroll:{flex:1,minHeight:0},
  body:{gap:9,paddingTop:7,paddingBottom:13},
  comparePanels:{flexDirection:'row',alignItems:'stretch',gap:7},
  compareStack:{flexDirection:'column'},
  itemPanel:{flex:1,minWidth:0,gap:5,padding:8,borderRadius:radii.md,borderWidth:1,borderColor:C.line,backgroundColor:C.panel2},
  groupHeading:{...typography.caption,fontSize:10,fontWeight:'900',color:E.goldSoft,borderTopWidth:1,borderTopColor:C.line,paddingTop:6,marginTop:3},
  itemStat:{flexDirection:'row',alignItems:'center',gap:4,flexWrap:'wrap',justifyContent:'space-between'},
  itemLabel:{...typography.caption,color:C.muted,flexShrink:1},
  itemValue:{...typography.caption,color:C.text,fontWeight:'800'},
  innate:{...typography.caption,color:E.goldSoft},
  qualityTrack:{height:4,borderRadius:2,overflow:'hidden',backgroundColor:C.line},
  qualityFill:{height:4,borderRadius:2},
  pickerToggle:{minHeight:44,flexDirection:'row',alignItems:'center',justifyContent:'space-between',gap:8,paddingHorizontal:9,borderRadius:radii.md,borderWidth:1,borderColor:C.lineStrong,backgroundColor:E.stage},
  sortRow:{flexDirection:'row',flexWrap:'wrap',gap:6},
  sortButton:{flex:1,minHeight:44,padding:7,justifyContent:'center',alignItems:'center',borderRadius:radii.sm,borderWidth:1,borderColor:C.line,backgroundColor:C.panel2},
  flex:{flex:1,minWidth:0},
  kicker:{...typography.caption,fontSize:9,fontWeight:'900',letterSpacing:.5,color:E.goldSoft},
  currentName:{...typography.bodyStrong,color:C.text},
  huntHint:{...typography.caption,color:C.muted,lineHeight:17,paddingHorizontal:2},
  meta:{...typography.caption,color:C.muted},
  heading:{...typography.caption,fontSize:10,fontWeight:'900',color:E.goldSoft,letterSpacing:.7},
  choice:{minHeight:60,padding:7,flexDirection:'row',alignItems:'center',gap:8,borderWidth:1,borderColor:C.line,borderRadius:radii.md,backgroundColor:C.panel2},
  choiceActive:{borderWidth:2,borderColor:E.selectedLine,backgroundColor:E.stage,padding:6},choicePressed:{backgroundColor:C.selection},
  choiceName:{...typography.bodyStrong,color:C.text},
  choiceEnd:{alignItems:'flex-end',minWidth:38},
  choiceDelta:{...typography.bodyStrong,fontWeight:'900'},
  powerLabel:{fontSize:9,fontWeight:'900',color:C.muted},
  
  
  preview:{padding:10,gap:9,borderRadius:radii.md,borderWidth:1,borderColor:C.lineStrong,backgroundColor:E.panel},
  previewHead:{flexDirection:'row',alignItems:'center',justifyContent:'space-between'},
  previewPower:{...typography.bodyStrong,fontWeight:'900'},
  trade:{...typography.caption,fontWeight:'800'},
  chips:{flexDirection:'row',flexWrap:'wrap',gap:6},
  chip:{flexGrow:1,flexBasis:'29%',minWidth:88,paddingVertical:7,alignItems:'center',backgroundColor:C.panel2,borderRadius:radii.sm,borderWidth:1,borderColor:C.line},
  chipLabel:{...typography.caption,fontSize:10,color:C.muted,textAlign:'center'},
  chipValue:{...typography.bodyStrong,fontSize:16,fontWeight:'900'},
  warning:{...typography.caption,color:C.warning,lineHeight:17},
  more:{minHeight:44,flexDirection:'row',alignItems:'center',justifyContent:'space-between',borderTopWidth:1,borderTopColor:C.line},
  moreText:{...typography.caption,color:C.text,fontWeight:'800'},
  moreIcon:{fontSize:19,color:E.goldSoft},
  detailBox:{gap:8,padding:8,borderWidth:1,borderColor:C.line,borderRadius:radii.sm,backgroundColor:C.panel2},
  detailRow:{minHeight:29,flexDirection:'row',alignItems:'center',gap:7,flexWrap:'wrap'},
  detailLabel:{...typography.caption,flex:1,minWidth:85,color:C.muted},
  detailValue:{...typography.caption,color:C.text},
  detailChange:{...typography.bodyStrong,minWidth:48,textAlign:'right'},
  note:{...typography.caption,color:C.muted,lineHeight:18},
  empty:{padding:12,gap:10,alignItems:'center'},
  footer:{gap:7,paddingTop:10,paddingBottom:2,borderTopWidth:1,borderTopColor:C.lineStrong,backgroundColor:E.panel},
  footerHint:{...typography.caption,fontSize:10,color:C.muted,textAlign:'center'},
  error:{...typography.caption,color:C.bad},
 });
}
