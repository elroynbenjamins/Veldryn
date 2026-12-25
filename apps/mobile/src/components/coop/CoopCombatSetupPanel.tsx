import {contentText} from '../../i18n/content-text';
import {gameErrorText} from '../../i18n/game-error-text';
import {useMemo,useState,type ReactNode} from 'react';
import {Image,Modal,Pressable,ScrollView,StyleSheet,Text,View} from 'react-native';
import {GameModalSurface} from '../GameModalSurface';
import type {GameState} from '../../core/types';
import {POTIONS} from '../../content/alchemy';
import type {DungeonTonicPreference} from '../../core/coop-dungeon-tonic-preference';
import {coopCombatSetup} from '../../core/coop-combat-setup';
import {companionArtSource} from '../../theme/companion-art';
import {ItemArtwork} from '../ItemArtwork';
import {UiIcon} from '../UiIcon';
import {useSocialText} from '../../i18n/social';
import {useCoopStyles} from '../../theme/useCoopStyles';
import type {CoopColors} from '../../theme/coop-ui-theme';
import {useGameLanguage} from '../../i18n/GameLanguageProvider';
import {textC} from '../../i18n/screen-copy-c';
import type {Language} from '../../i18n/languages';

/** The tonic picker saves only a preference. Consumption remains server-owned. */
function tonicEffect(language:Language,potion:(typeof POTIONS)[number]):string{
 const effect=potion.effect;
 if(effect.kind!=='preparation')return '';
 const parts:string[]=[];
 if(effect.damageDealtFraction)parts.push(textC(language,'+{value}% damage',{value:Math.round(effect.damageDealtFraction*100)}));
 if(effect.damageReductionFraction)parts.push(textC(language,'−{value}% damage taken',{value:Math.round(effect.damageReductionFraction*100)}));
 if(effect.healingStrengthFraction)parts.push(textC(language,'+{value}% healing/shields',{value:Math.round(effect.healingStrengthFraction*100)}));
 if(effect.abilityPowerFraction)parts.push(textC(language,'+{value}% ability power',{value:Math.round(effect.abilityPowerFraction*100)}));
 return parts.join(' · ');
}
type SetupProps={state:GameState;compact?:boolean;companionMatchup?:ReactNode;onChooseCompanion?:()=>void;companionDisabled?:boolean;tonicPreference?:DungeonTonicPreference;onTonicPreferenceChange?:(next:DungeonTonicPreference)=>void;onSelectHealingPotion?:(id:string)=>Promise<void>};
export function CoopCombatSetupPanel({state,compact=false,companionMatchup,onChooseCompanion,companionDisabled=false,tonicPreference,onTonicPreferenceChange,onSelectHealingPotion}:SetupProps){
 const {colors:C,styles:s}=useCoopStyles(makeStyles);
 const st=useSocialText(),language=useGameLanguage();
 const setup=useMemo(()=>coopCombatSetup(state),[state]);
 const [expanded,setExpanded]=useState<'companion'|'healing'|null>(null);
 const [tonicPickerVisible,setTonicPickerVisible]=useState(false);
 const [healingPickerVisible,setHealingPickerVisible]=useState(false);
 const [healingBusy,setHealingBusy]=useState(false),[healingError,setHealingError]=useState('');
 const tonics=useMemo(()=>POTIONS.filter(p=>p.effect.kind==='preparation').map(p=>({
  id:p.id,name:p.name,tier:p.tier,effect:tonicEffect(language,p),
  owned:state.inventory.stacks.filter(stack=>stack.itemId===p.id&&Number.isFinite(stack.quantity)&&stack.quantity>0).reduce((sum,stack)=>sum+Math.floor(stack.quantity),0),
 })).sort((a,b)=>a.tier-b.tier||a.name.localeCompare(b.name)),[state.inventory.stacks,language]);
 const healingPotions=useMemo(()=>POTIONS.filter(p=>p.effect.kind==='healing').map(p=>({
  id:p.id,name:p.name,tier:p.tier,percent:p.effect.kind==='healing'?Math.round(p.effect.maxHpFraction*100):0,
  owned:state.inventory.stacks.filter(stack=>stack.itemId===p.id&&Number.isFinite(stack.quantity)&&stack.quantity>0).reduce((sum,stack)=>sum+Math.floor(stack.quantity),0),
 })).sort((a,b)=>a.tier-b.tier),[state.inventory.stacks]);
 const selectedTonic=tonics.find(p=>p.id===tonicPreference?.potionId);
  const canEdit=Boolean(onTonicPreferenceChange&&tonicPreference);
 const chooseTonic=(id:string|null)=>{
  if(!canEdit||!tonicPreference)return;
  onTonicPreferenceChange?.({potionId:id,autoUse:Boolean(id)});
  setTonicPickerVisible(false);
 };
 const chooseHealing=async(id:string)=>{
  if(!onSelectHealingPotion||healingBusy)return;
  setHealingBusy(true);setHealingError('');
  try{await onSelectHealingPotion(id);setHealingPickerVisible(false);}
  catch(error){setHealingError(gameErrorText(language,error));}
  finally{setHealingBusy(false);}
 };
 const art=setup.companion?companionArtSource(setup.companion.id):undefined;
 const toggle=(id:'companion'|'healing')=>setExpanded(current=>current===id?null:id);
 return <><View style={[s.panel,compact&&s.compactPanel]}>
  <View style={s.heading}>
   <Text style={s.headingText}>{st('Your combat setup')}</Text>
   <Text style={s.caption}>{st('Current selection')}</Text>
  </View>
  <View style={s.twoColumns}>
   <Pressable accessibilityRole="button" accessibilityLabel={st('Companion')+': '+(contentText(language,setup.companion?.name)||st('None equipped'))}
    accessibilityState={{expanded:!onChooseCompanion&&expanded==='companion',disabled:Boolean(onChooseCompanion&&companionDisabled)}} accessibilityHint={onChooseCompanion?st('Choose dungeon companion'):st('Tap to view companion')}
    disabled={Boolean(onChooseCompanion&&companionDisabled)}
    onPress={onChooseCompanion??(()=>toggle('companion'))} style={({pressed})=>[s.tile,compact&&s.compactTile,pressed&&s.pressed]}>
    <View style={s.itemTop}>
     <View style={s.artFrame}>
      {art?<Image source={art} resizeMode="contain" style={s.art}/>:<UiIcon name="companions" size={30}/>}
     </View>
     <View style={s.itemContent}>
      <Text style={s.tileLabel}>{st('Companion')}</Text>
      <Text style={s.itemName} numberOfLines={2}>{contentText(language,setup.companion?.name)||st('None equipped')}</Text>
     </View>
    </View>
    <View style={s.tileFooter}>
     <Text style={[s.status,setup.companion?s.positive:s.muted]} numberOfLines={1}>{setup.companion?st('Equipped'):st('Not equipped')}</Text>
     {onChooseCompanion?<Text style={s.change}>{st('Change companion')} ›</Text>:null}
    </View>
   </Pressable>
   <Pressable accessibilityRole="button" accessibilityLabel={st('Healing potion')+': '+(contentText(language,setup.healing?.name)||st('None selected'))}
    accessibilityState={{expanded:Boolean(onSelectHealingPotion?healingPickerVisible:expanded==='healing'),disabled:healingBusy}} accessibilityHint={st('Choose the healing potion type to use in this dungeon.')}
    onPress={onSelectHealingPotion?()=>{setHealingError('');setHealingPickerVisible(true)}:()=>toggle('healing')} style={({pressed})=>[s.tile,compact&&s.compactTile,pressed&&s.pressed]}>
    <View style={s.itemTop}>
     <View style={s.artFrame}>{setup.healing?<ItemArtwork itemId={setup.healing.id} size={30}/>:<UiIcon name="inventory" size={30}/>}</View>
     <View style={s.itemContent}>
      <Text style={s.tileLabel}>{st('Healing potion')}</Text>
      <Text style={s.itemName} numberOfLines={2}>{contentText(language,setup.healing?.name)||st('None selected')}</Text>
     </View>
    </View>
    <Text style={[s.status,setup.healing&&setup.healing.carried>0?s.positive:setup.healing?s.warning:s.muted]} numberOfLines={1}>
     {setup.healing?st('{percent}% HP · {count} carried',{percent:setup.healing.percent,count:setup.healing.carried}):onSelectHealingPotion?st('Tap to choose potion ›'):st('Select in HP menu')}
    </Text>
   </Pressable>
  </View>
  {companionMatchup}
  <View style={s.tonicContainer}>
   <Pressable accessibilityRole="button" accessibilityLabel={st('Choose dungeon tonic')}
    accessibilityHint={st('Choose one buff tonic for the run. It is spent before the first room, never while queueing.')}
    disabled={!canEdit} onPress={()=>setTonicPickerVisible(true)}
    style={({pressed})=>[s.tonicRow,compact&&s.compactTonic,pressed&&s.pressed]}>
    <View style={s.tonicIcon}>{selectedTonic?<ItemArtwork itemId={selectedTonic.id} size={26}/>:setup.tonicPreviewId?<ItemArtwork itemId={setup.tonicPreviewId} size={26}/>:<UiIcon name="skills" size={23}/>}</View>
    <View style={s.tonicText}>
     <Text style={s.tonicTitle}>{contentText(language,selectedTonic?.name)||st('Choose enhancement tonic')}</Text>
     <Text style={s.caption} numberOfLines={2}>{selectedTonic?selectedTonic.effect:st('Tap to choose your dungeon tonic')}</Text>
    </View>
    <Text numberOfLines={1} style={[s.count,selectedTonic?.owned?s.positive:s.muted]}>{selectedTonic?st('{count} carried',{count:selectedTonic.owned}):st('{count} total',{count:setup.tonicCount})}</Text>
    <Text style={s.chevron}>›</Text>
   </Pressable>

  </View>
  {expanded?<View style={s.detail} accessibilityLiveRegion="polite">
   <Text style={s.detailText}>{expanded==='companion'?
    (setup.companion?st('Companion assists are part of your dungeon loadout.'):st('Equip a companion before joining a queue.')):
    (setup.healing?st('Healing uses carried potions; food is disabled in dungeons.'):st('Choose your healing potion in the HP menu before queuing.'))}</Text>
  </View>:null}
 </View>
 <GameModalSurface visible={tonicPickerVisible} onClose={()=>setTonicPickerVisible(false)} presentation="dialog" surfaceStyle={s.sheet}>
    <View style={s.modalHeader}>
     <View style={s.tonicText}>
      <Text accessibilityRole="header" style={s.modalTitle}>{st('Choose dungeon tonic')}</Text>
      <Text style={s.caption}>{st('Select one buff tonic for your dungeon. It is consumed before the first room, lasts the whole run, and is not refunded on failure.')}</Text>
     </View>
     <Pressable accessibilityRole="button" accessibilityLabel={st('Close')} onPress={()=>setTonicPickerVisible(false)} style={s.close}><Text style={s.closeText}>×</Text></Pressable>
    </View>
    <ScrollView style={s.tonicScroll} contentContainerStyle={s.tonicList} keyboardShouldPersistTaps="handled" showsVerticalScrollIndicator={false} showsHorizontalScrollIndicator={false}>
     {tonics.map(option=>{
      const selected=tonicPreference?.potionId===option.id,disabled=option.owned<=0;
      return <Pressable key={option.id} accessibilityRole="radio" accessibilityLabel={textC(language,'{name}, {count} carried',{name:contentText(language,option.name),count:option.owned})} accessibilityState={{selected,disabled}}
       disabled={disabled} onPress={()=>chooseTonic(option.id)}
       style={({pressed})=>[s.option,selected&&s.optionSelected,disabled&&s.optionUnavailable,pressed&&s.pressed]}>
       <ItemArtwork itemId={option.id} size={34}/>
       <View style={s.tonicText}>
        <Text style={s.optionTitle}>{contentText(language,option.name)} · T{option.tier}</Text>
        <Text style={s.caption}>{option.effect}</Text>
       </View>
       <Text style={[s.optionCount,disabled?s.muted:s.positive]}>{option.owned}× {selected?'✓':''}</Text>
      </Pressable>;
     })}
     <Pressable accessibilityRole="radio" accessibilityState={{selected:!tonicPreference?.potionId}} onPress={()=>chooseTonic(null)}
      style={[s.option,!tonicPreference?.potionId&&s.optionSelected]}>
      <UiIcon name="skills" size={30}/>
      <View style={s.tonicText}><Text style={s.optionTitle}>{st('No tonic for this run')}</Text><Text style={s.caption}>{st('No buff tonic will be consumed. You can still prepare one manually before the first room.')}</Text></View>
      {!tonicPreference?.potionId?<Text style={s.optionCount}>✓</Text>:null}
     </Pressable>
    </ScrollView>
    <Text style={s.caption}>{st('One buff tonic per run, plus one selected healing potion type. You can use multiple carried healing potions between rooms.')}</Text>
 </GameModalSurface>
 <GameModalSurface visible={healingPickerVisible} onClose={()=>{if(!healingBusy)setHealingPickerVisible(false)}} presentation="dialog" surfaceStyle={s.sheet}>
    <View style={s.modalHeader}>
     <View style={s.tonicText}>
      <Text accessibilityRole="header" style={s.modalTitle}>{st('Choose healing potion')}</Text>
      <Text style={s.caption}>{st('Select one healing potion type. Potions are only consumed when you heal during the dungeon; choosing one is free.')}</Text>
     </View>
     <Pressable accessibilityRole="button" accessibilityLabel={st('Close')} disabled={healingBusy} onPress={()=>setHealingPickerVisible(false)} style={s.close}><Text style={s.closeText}>×</Text></Pressable>
    </View>
    <ScrollView style={s.tonicScroll} contentContainerStyle={s.tonicList} keyboardShouldPersistTaps="handled" showsVerticalScrollIndicator={false} showsHorizontalScrollIndicator={false}>
     {healingPotions.map(option=>{
      const selected=state.character?.equippedHealingPotionId===option.id,disabled=healingBusy||option.owned<=0;
      return <Pressable key={option.id} accessibilityRole="radio" accessibilityLabel={textC(language,'{name}, {count} carried',{name:contentText(language,option.name),count:option.owned})} accessibilityState={{selected,disabled}}
       disabled={disabled} onPress={()=>void chooseHealing(option.id)}
       style={({pressed})=>[s.option,selected&&s.optionSelected,disabled&&s.optionUnavailable,pressed&&s.pressed]}>
       <ItemArtwork itemId={option.id} size={34}/>
       <View style={s.tonicText}>
        <Text style={s.optionTitle}>{contentText(language,option.name)} · T{option.tier}</Text>
        <Text style={s.caption}>{st('Restores {percent}% maximum HP',{percent:option.percent})}</Text>
       </View>
       <Text style={[s.optionCount,option.owned>0?s.positive:s.muted]}>{option.owned}× {selected?'✓':''}</Text>
      </Pressable>;
     })}
     <Pressable accessibilityRole="radio" accessibilityState={{selected:!state.character?.equippedHealingPotionId,disabled:healingBusy}}
      disabled={healingBusy} onPress={()=>void chooseHealing('none')}
      style={[s.option,!state.character?.equippedHealingPotionId&&s.optionSelected]}>
      <UiIcon name="inventory" size={30}/>
      <View style={s.tonicText}><Text style={s.optionTitle}>{st('No healing potion')}</Text><Text style={s.caption}>{st('Keep your healing potion slot empty for this dungeon.')}</Text></View>
      {!state.character?.equippedHealingPotionId?<Text style={s.optionCount}>✓</Text>:null}
     </Pressable>
    </ScrollView>
    {healingError?<Text accessibilityRole="alert" style={s.warning}>{healingError}</Text>:null}
    {healingBusy?<Text style={s.caption}>{st('Saving healing potion selection…')}</Text>:null}
    <Text style={s.caption}>{st('Healing potion charges still follow dungeon difficulty limits. Food is disabled.')}</Text>
 </GameModalSurface></>;
}
const makeStyles=(C:CoopColors)=>StyleSheet.create({
 panel:{padding:12,gap:10,borderWidth:1,borderColor:C.line,borderRadius:14,backgroundColor:C.surface},
 compactPanel:{padding:9,gap:7},compactTile:{minHeight:76,padding:7,gap:4},compactTonic:{minHeight:44,paddingHorizontal:7},
 heading:{flexDirection:'row',alignItems:'center',justifyContent:'space-between',gap:8},
 headingText:{color:C.text,fontSize:14,lineHeight:19,fontWeight:'700',flexShrink:1},
 caption:{color:C.textMuted,fontSize:11,lineHeight:16},
 twoColumns:{flexDirection:'row',gap:8},
 tile:{flex:1,minWidth:0,minHeight:90,borderWidth:1,borderColor:C.line,borderRadius:10,padding:8,gap:6,justifyContent:'space-between',backgroundColor:C.surfaceRaised},
 itemTop:{flexDirection:'row',gap:7,alignItems:'center'},
 artFrame:{width:34,height:34,alignItems:'center',justifyContent:'center',flexShrink:0},
 art:{width:34,height:34},
 itemContent:{flex:1,minWidth:0},
 tileLabel:{fontSize:10,lineHeight:14,fontWeight:'700',color:C.textMuted},
 itemName:{fontSize:12,lineHeight:16,fontWeight:'700',color:C.text},
 status:{fontSize:11,lineHeight:15,fontWeight:'600'},tileFooter:{flexDirection:'row',gap:4,alignItems:'center',justifyContent:'space-between'},change:{fontSize:10,lineHeight:15,fontWeight:'700',color:C.cyan},
 positive:{color:C.success},muted:{color:C.textMuted},warning:{color:C.danger},
 tonicContainer:{gap:5},autoRow:{flexDirection:'row',alignItems:'center',gap:9,paddingHorizontal:7,paddingVertical:6},checkBox:{width:20,height:20,borderWidth:1,borderColor:C.lineStrong,borderRadius:5,alignItems:'center',justifyContent:'center'},checkBoxOn:{backgroundColor:C.success,borderColor:C.success},checkMark:{color:C.surface,fontWeight:'900',fontSize:14},
 tonicRow:{flexDirection:'row',alignItems:'center',gap:8,borderWidth:1,borderColor:C.line,borderRadius:10,paddingHorizontal:9,minHeight:46,backgroundColor:C.surfaceRaised},
 tonicIcon:{width:26,height:30,alignItems:'center',justifyContent:'center'},
 tonicText:{flex:1,minWidth:0},
 tonicTitle:{color:C.text,fontWeight:'700',fontSize:12,lineHeight:17},
 count:{fontSize:11,lineHeight:16,fontWeight:'700'},
 chevron:{fontSize:20,lineHeight:24,color:C.textMuted},
 detail:{backgroundColor:C.surfaceRaised,borderRadius:10,paddingVertical:8,paddingHorizontal:10,borderLeftWidth:2,borderLeftColor:C.lineStrong},
 detailText:{fontSize:12,lineHeight:18,color:C.textSecondary},
 overlay:{flex:1,backgroundColor:'rgba(0,0,0,.74)',justifyContent:'center',paddingHorizontal:12,paddingVertical:24},
 sheet:{maxHeight:'85%',borderRadius:14,backgroundColor:C.surface,borderColor:C.lineStrong,borderWidth:1,padding:12,gap:10},
 modalHeader:{flexDirection:'row',alignItems:'center',gap:10},modalTitle:{color:C.gold,fontSize:16,fontWeight:'800'},
 close:{minWidth:44,minHeight:44,alignItems:'center',justifyContent:'center'},closeText:{fontSize:26,color:C.text},
 tonicScroll:{flexGrow:0},tonicList:{gap:7,paddingVertical:4},option:{flexDirection:'row',alignItems:'center',gap:9,padding:9,minHeight:60,borderWidth:1,borderColor:C.line,borderRadius:10,backgroundColor:C.surfaceRaised},
 optionSelected:{borderColor:C.gold},optionUnavailable:{opacity:.48},optionTitle:{color:C.text,fontWeight:'700',fontSize:12},optionCount:{color:C.textSecondary,fontWeight:'700',fontSize:11},
 pressed:{opacity:.74}
});
