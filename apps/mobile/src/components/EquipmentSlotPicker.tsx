import {setFocusText} from '../i18n/set-focus-text';
import {contentText} from '../i18n/content-text';
import {useEffect,useMemo,useRef,useState} from 'react';
import {Pressable,ScrollView,StyleSheet,Text,View,useWindowDimensions} from 'react-native';
import type {GameState,GearSlot} from '../core/types';
import {availableEquipmentChoicesForSlot} from '../core/equipment-slot-picker';
import {previewEquipmentForComparison} from '../core/equipment-preview';
import {combatPowerRating,signedCombatPower} from '../core/combat-power';
import {craftedGearDisplayQuality,craftedGearInstances,equippedCraftedGearRarity} from '../core/crafted-gear-instances';
import {gearEnhancement} from '../core/equipment-enhancement';
import {displayStat} from '../core/stat-display';
import {EQUIPMENT_SLOT_LABELS} from '../core/equipment-screen';
import {profileText} from '../i18n/profile';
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
import {equipmentSetDef} from '../content/equipment-sets';
import {localizedItemName} from '../i18n/starter-item-names';
import {equipmentPouchText} from '../i18n/equipment-pouch-ui';
import {weaponBonusStatText} from '../i18n/weapon-bonus-ux';
import {EquipmentPreview} from './EquipmentPreview';

type Props={
 state:GameState;slot:GearSlot;
 onEquip:(itemId:string)=>Promise<void>|void;
 onEquipInstance?:(instanceId:string)=>Promise<void>|void;
 onEquipPouch?:(itemId:string)=>Promise<void>|void;
 onClose:()=>void;onInventory?:()=>void;
};
const changeColor=(C:ThemeColors,value:number)=>displayStat(value)>0?C.good:displayStat(value)<0?C.bad:C.muted;

/** Character slots select a physical item; the shared EquipmentPreview owns all comparison rendering. */
export function EquipmentSlotPicker({state,slot,onEquip,onEquipInstance,onEquipPouch,onClose,onInventory}:Props){
 const C=useGameTheme(),s=useMemo(()=>makeStyles(C),[C]),language=useGameLanguage(),{gt,gl}=useGameplayText();
 const {height,fontScale}=useWindowDimensions(),short=height<700||fontScale>=1.3;
 const [selectedKey,setSelectedKey]=useState<string|null>(null);
 const [choosing,setChoosing]=useState(false),[sort,setSort]=useState<'power'|'quality'|'rarity'>('power');
 const pending=useRef(false);
 useEffect(()=>{setSelectedKey(null);setChoosing(false);},[slot]);
 const beforeCP=useMemo(()=>combatPowerRating(state).total,[state]);
 const instances=useMemo(()=>new Map<string,import('../core/types').CraftedGearInstance>(craftedGearInstances(state).map(row=>[row.id,row] as const)),[state.account.craftedGearInstances]);
 const choices=useMemo(()=>availableEquipmentChoicesForSlot(state,slot).flatMap(choice=>{
  try{
   const projected=previewEquipmentForComparison(state,choice.itemId,choice.instanceId,choice.source);
   const item=itemDef(choice.itemId),afterCP=combatPowerRating(projected).total;
   const instance=choice.instanceId?instances.get(choice.instanceId):undefined;
   return [{...choice,item,instance,projected,key:choice.instanceId?'copy:'+choice.instanceId:'legacy:'+choice.source+':'+choice.itemId,
    afterCP,powerDelta:afterCP-beforeCP}];
  }catch{return []}
 }).sort((a,b)=>b.powerDelta-a.powerDelta),[state,slot,instances,beforeCP]);
 // A stale exact selection must never silently select the next duplicate.
 const selected=selectedKey===null?choices[0]:choices.find(choice=>choice.key===selectedKey);
 const oldId=state.character?.equipment[slot],old=oldId?itemDef(oldId):undefined;
 const oldInstance=state.character?.equipmentInstanceIds?.[slot];
 const same=selected&&oldId===selected.itemId&&(selected.instanceId?oldInstance===selected.instanceId:!oldInstance);
 const sortedChoices=useMemo(()=>[...choices].sort((a,b)=>{
  const quality=(choice:typeof a)=>choice.instance?craftedGearDisplayQuality(choice.instance):-1;
  const rarity=(choice:typeof a)=>GEAR_RARITIES.findIndex(row=>row.id===(choice.instance?.rarity??itemRarity(choice.item)));
  return (sort==='quality'?quality(b)-quality(a):sort==='rarity'?rarity(b)-rarity(a):0)||b.powerDelta-a.powerDelta||a.key.localeCompare(b.key);
 }),[choices,sort]);
 const ui=(label:string)=>equipmentPouchText(language,label);
 const close=()=>{if(!pending.current)onClose()};
 async function equip(){
  if(!selected||same||pending.current||choosing)return;
  if(selected.instanceId&&!onEquipInstance){onInventory?.();return;}
  pending.current=true;
  try{
   if(selected.instanceId)await onEquipInstance!(selected.instanceId);
   else if(selected.source==='equipment_pouch'){
    if(!onEquipPouch)throw new Error('Equipment Pouch equip is unavailable');
    await onEquipPouch(selected.itemId);
   }else await onEquip(selected.itemId);
   onClose();
  }finally{pending.current=false}
 }
 if(!choosing&&selected)return <EquipmentPreview key={selected.key} state={state} itemId={selected.itemId} instanceId={selected.instanceId} source={selected.source}
  onClose={close} onChooseEquipment={()=>{if(!pending.current)setChoosing(true)}} choiceCount={choices.length} onEquip={equip}
  equipActionLabel={selected.instanceId&&!onEquipInstance?gl('View in Inventory'):undefined}/>;
 return <GameModalSurface visible onClose={close} reduceMotion={state.settings.reduceMotion} surfaceStyle={[s.surface,{height:Math.min(height*.82,short?570:690)}]}>
  <GameModalHeader domain="inventory" eyebrow={profileText(language,'Compare & Swap')} title={profileText(language,EQUIPMENT_SLOT_LABELS[slot])} onClose={close}/>
  <ScrollView style={s.scroll} contentContainerStyle={s.body} showsVerticalScrollIndicator={false} showsHorizontalScrollIndicator={false}>
   <View style={s.pickerToggle}>
    <Text style={s.heading}>{gl('AVAILABLE EQUIPMENT')} ({choices.length})</Text><Text style={s.moreText}>{ui('Choose equipment')}</Text>
   </View>
   {old?<View style={s.itemPanel}><Text style={s.kicker}>{gl('CURRENTLY EQUIPPED')}</Text><View style={s.choice}><EquipmentArtwork item={old} rarity={equippedCraftedGearRarity(state,slot)??itemRarity(old)} size={42} framed={false}/><Text style={s.currentName}>{localizedItemName(language,old.id)}</Text></View></View>:null}
   {state.activity?.kind==='combat'?<Text style={s.huntHint}>{gt('Equipment swaps keep your hunt running. Health is not restored.')}</Text>:null}
   {choices.length>0?<View style={s.sortRow}>{(['power','quality','rarity'] as const).map(mode=><Pressable key={mode} accessibilityRole="button" accessibilityState={{selected:sort===mode}} onPress={()=>setSort(mode)} style={[s.sortButton,sort===mode&&s.choiceActive]}><Text style={s.moreText}>{mode==='power'?'CP':gl(mode==='quality'?'Quality':'Rarity')}</Text></Pressable>)}</View>:null}
   {choices.length?sortedChoices.map(choice=>{
    const rarity=rarityMeta(choice.instance?.rarity??itemRarity(choice.item)),rank=gearEnhancement(choice.projected,choice.itemId).rank;
    const candidateSet=equipmentSetDef(choice.item.equipmentSetId);
    const active=choice.key===(selected?.key);
    return <Pressable key={choice.key} accessibilityRole="button" accessibilityState={{selected:active,disabled:pending.current}}
     accessibilityLabel={localizedItemName(language,choice.item.id)+' · '+contentText(language,rarity.label)+(choice.instance?' · Q'+craftedGearDisplayQuality(choice.instance):'')+' · '+profileText(language,'Combat Power')+' '+signedCombatPower(choice.powerDelta,language)}
     disabled={pending.current} onPress={()=>{setSelectedKey(choice.key);setChoosing(false);}}
     style={({pressed})=>[s.choice,active&&s.choiceActive,pressed&&!pending.current&&s.choicePressed]}>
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
   }):<View style={s.empty}><Text style={s.note}>{gt('No spare equipment in Inventory or Equipment Pouch.')}</Text><GameButton compact tone="secondary" title={gl('Open Inventory')} onPress={()=>{close();onInventory?.()}} disabled={!onInventory}/></View>}
  </ScrollView>
  <View style={s.footer}>{choices.length>0?<Text style={s.footerHint}>{gl('Choose equipment to preview before equipping.')}</Text>:null}</View>
 </GameModalSurface>;
}
function makeStyles(C:ThemeColors){
 const E=equipmentTheme(C);
 return StyleSheet.create({
  surface:{maxWidth:530,backgroundColor:E.panel,borderColor:C.lineStrong},
  scroll:{flex:1,minHeight:0},
  body:{gap:9,paddingTop:7,paddingBottom:13},
  itemPanel:{flex:1,minWidth:0,gap:5,padding:8,borderRadius:radii.md,borderWidth:1,borderColor:C.line,backgroundColor:C.panel2},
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
  
  
  moreText:{...typography.caption,color:C.text,fontWeight:'800'},
  note:{...typography.caption,color:C.muted,lineHeight:18},
  empty:{padding:12,gap:10,alignItems:'center'},
  footer:{gap:7,paddingTop:10,paddingBottom:2,borderTopWidth:1,borderTopColor:C.lineStrong,backgroundColor:E.panel},
  footerHint:{...typography.caption,fontSize:10,color:C.muted,textAlign:'center'},
 });
}
