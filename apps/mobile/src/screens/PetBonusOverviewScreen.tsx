import {gameplayAccentV2} from '../theme/gameplay-identity-v2';
import {rewardSourceLabel} from '../core/activity-target-label';
import {useGameLanguage} from '../i18n/GameLanguageProvider';
import {companionUnlockRequirement,companionContent,companionMessage,companionTranslator,companionLabel,companionError} from '../i18n/companions';
import {useEffect,useMemo,useRef,useState} from 'react';
import {Image,Pressable,ScrollView,StyleSheet,Text,View,useWindowDimensions} from 'react-native';
import type {GameState} from '../core/types';
import {COLLECTIBLE_TARGET_LABELS} from '../content/collectibles';
import {collectibleCatalogForState,collectibleJournal,collectionBonusBreakdown,selectCollectible} from '../core/collectibles';
import {GameButton} from '../components/GameButton';
import {Panel} from '../components/Panel';
import {DisclosureV2,ScreenTitleV2,SectionHeadingV2} from '../components/GameUiV2';
import {labelCaseV2} from '../ui/label-case';
import {radii,spacing,typography,type ThemeColors} from '../theme/theme';
import {useGameTheme} from '../theme/ThemeContext';
import {GameModalHeader,GameModalSurface} from '../components/GameModalSurface';
import {petArtSource} from '../theme/pet-art';
import {earlyFeatureUnlockProgress} from '../core/feature-unlocks';
import {gameErrorText} from '../i18n/game-error-text';


const formatBonusPercent=(bps:number,language:string)=>{
 const amount=(bps/100).toFixed(2);
 return (language==='de'?amount.replace('.',','):amount)+'%';
};
const viewOptions=['All','Owned','Locked','Core','Event'] as const;
const regionOptions=['All regions','Asterfall','Sunscar','Frostmarch','Ashlands'] as const;
type ViewFilter=typeof viewOptions[number];
type RegionFilter=typeof regionOptions[number];

export function PetBonusOverviewScreen({state,onChange}:{state:GameState;onChange:(next:GameState)=>void|Promise<void>}){
 const language=useGameLanguage(),t=companionTranslator(language),label=(value:string)=>companionLabel(language,value);
 const pct=(bps:number)=>formatBonusPercent(bps,language);

 const C=useGameTheme(),s=useMemo(()=>makeStyles(C),[C]),{width,fontScale}=useWindowDimensions(),singleColumn=width<360||fontScale>=1.25;
 const [pickerOpen,setPickerOpen]=useState(false),[viewFilter,setViewFilter]=useState<ViewFilter>('All'),[regionFilter,setRegionFilter]=useState<RegionFilter>('All regions'),[filterOpen,setFilterOpen]=useState<'view'|'region'|null>(null),[showBonusHelp,setShowBonusHelp]=useState(false);
 const [selectionError,setSelectionError]=useState('');
 const latest=useRef({state,onChange});latest.current={state,onChange};
 const mounted=useRef(false);useEffect(()=>{mounted.current=true;return()=>{mounted.current=false}},[]);
 useEffect(()=>{setPickerOpen(false);setSelectionError('')},[state.character?.id]);
 const unlock=earlyFeatureUnlockProgress(state,'pets');
 if(!unlock.unlocked)return <ScrollView contentContainerStyle={s.root} showsVerticalScrollIndicator={false} showsHorizontalScrollIndicator={false}><ScreenTitleV2 title={t("Pet Bonus Overview")} domain="companions"/><Panel><View style={s.lockedBox}><Text style={s.lockGlyph}>◆</Text><Text style={s.title}>{t("Pet system locked")}</Text><Text style={s.sub}>{t("Pets are introduced after the early combat and gathering loop so the opening game stays focused.")}</Text><Text style={s.lockRequirement}>{t("UNLOCK · {value0}", {value0: companionUnlockRequirement(language,unlock.requirement)})}</Text><Text style={s.sub}>{companionContent(language,unlock.description)}</Text></View></Panel></ScrollView>;
 const PETS=collectibleCatalogForState(state).filter(row=>row.kind==='pet');
 const journal=collectibleJournal(state,PETS),owned=journal.filter(row=>row.owned),active=journal.find(row=>row.selected),breakdown=collectionBonusBreakdown(state,PETS);
 const corePets=journal.filter(row=>row.collectionGroup==='core'),eventPets=journal.filter(row=>row.collectionGroup==='event');
 const visiblePets=journal.filter(row=>{
  if(viewFilter==='Owned'&&!row.owned)return false;if(viewFilter==='Locked'&&row.owned)return false;
  if(viewFilter==='Core'&&row.collectionGroup!=='core')return false;if(viewFilter==='Event'&&row.collectionGroup!=='event')return false;
  if(regionFilter!=='All regions'&&row.region!==regionFilter)return false;return true;
 });
 const choose=async(id?:string)=>{
  if(!mounted.current)return;
  setSelectionError('');const current=latest.current.state;
  try{
   if(!current.character||current.character.id!==state.character?.id)throw new Error('stale_state');
   if(!earlyFeatureUnlockProgress(current,'pets').unlocked)throw new Error('pet_system_locked');
   await latest.current.onChange(selectCollectible(current,'pet',id));if(mounted.current&&latest.current.state.character?.id===current.character.id)setPickerOpen(false);
  }catch(error){if(mounted.current)setSelectionError(gameErrorText(language,error,'Unable to complete action.'));}
 };
 return <><ScrollView contentContainerStyle={s.root} showsVerticalScrollIndicator={false} showsHorizontalScrollIndicator={false}>
  <ScreenTitleV2 title={t("Pet Bonus Overview")} domain="companions" summary={t("Every owned pet contributes its small account-wide passive bonus. Your selected pet also contributes its stronger active bonus.")}/>
  {selectionError?<Text accessibilityRole="alert" style={s.sub}>{selectionError}</Text>:null}
  <View style={[s.columns,singleColumn&&s.columnsStack]}>
   <Panel><SectionHeadingV2 domain="companions">{t("Account-Wide Pet Bonus")}</SectionHeadingV2><Text style={s.sub}>{t("Passive bonus from all owned pets")}</Text>{breakdown.length?breakdown.map(row=><View key={row.target} style={s.bonusRow}><Text style={s.bonusLabel}>{label(COLLECTIBLE_TARGET_LABELS[row.target])}</Text><Text style={s.passive}>+{pct(row.ownedAppliedBps)}</Text></View>):<Text style={s.empty}>{t("Collect your first pet to begin building passive bonuses.")}</Text>}</Panel>
  <Panel><SectionHeadingV2 domain="companions">{t("Active Pet Bonus")}</SectionHeadingV2>{active?<><View style={s.activeCard}><View style={s.petGlyph}>{petArtSource(active.id)?<Image source={petArtSource(active.id)} resizeMode="contain" style={s.petArt}/>:<Text style={s.petGlyphText}>◆</Text>}</View><View style={s.flex}><Text style={s.activeName}>{active.name}</Text><Text style={s.sub}>{label(COLLECTIBLE_TARGET_LABELS[active.target])}</Text><Text style={s.activeBonus}>{t("+{value0} active", {value0: pct(active.activeBps)})}</Text><Text style={s.passive}>{t("+{value0} owned passive", {value0: pct(active.ownedBps)})}</Text></View></View></>:<Text style={s.empty}>{t("No active pet selected.")}</Text>}<GameButton title={t("Change Active Pet ▾")} disabled={!state.character||!owned.length} onPress={()=>{setSelectionError('');setPickerOpen(true)}}/></Panel>
  </View>
  <Panel><SectionHeadingV2 domain="companions">{t("Bonus Categories")}</SectionHeadingV2><View style={s.grid}>{breakdown.map(row=><View key={row.target} style={s.category}><Text style={s.categoryTitle}>{label(COLLECTIBLE_TARGET_LABELS[row.target])}</Text><Text style={s.categoryValue}>+{pct(row.appliedBps)}</Text><Text style={s.categoryMeta}>{t("{value0} passive{value1}", {value0: pct(row.ownedAppliedBps), value1: row.activeAppliedBps ? t(" · {value0} active", {value0: pct(row.activeAppliedBps)}) : ''})}</Text>{row.suppressedBps>0?<Text style={s.cap}>{t("Cap applied: {value0} suppressed", {value0: pct(row.suppressedBps)})}</Text>:null}</View>)}</View></Panel>
  <DisclosureV2 title={t("How pet bonuses work")} summary={t("Passive + active bonuses, duplicate-family rules and caps")} expanded={showBonusHelp} onToggle={()=>setShowBonusHelp(value=>!value)}><Text style={s.sub}>{t("Owned pets contribute +0.50% in their authored bonus family. Selecting one pet adds its active bonus of at least +2.00%. Duplicate-family and category caps prevent collection bonuses from growing without limit.")}</Text></DisclosureV2>
  <View style={s.progressRow}><View style={s.progressCard}><Text style={s.progressTitle}>{t("Core Pets")}</Text><Text style={s.progressValue}>{corePets.filter(row=>row.owned).length}/ {corePets.length}</Text></View><View style={s.progressCard}><Text style={s.progressTitle}>{t("Event Pets")}</Text><Text style={s.progressValue}>{eventPets.filter(row=>row.owned).length}/ {eventPets.length}</Text></View></View>
  <Panel><SectionHeadingV2 domain="companions">{t("Pet Collection · {value0}/{value1}", {value0: owned.length, value1: journal.length})}</SectionHeadingV2><Text style={s.sub}>{t("{value0} shown", {value0: visiblePets.length})}</Text><View style={[s.filterRow,singleColumn&&s.filterRowStack]}><View style={[s.filterWrap,singleColumn&&s.filterWrapStack,filterOpen==='view'&&s.filterWrapOpen]}><Pressable accessibilityRole="button" accessibilityState={{expanded:filterOpen==='view'}} onPress={()=>setFilterOpen(filterOpen==='view'?null:'view')} style={s.filterButton}><Text style={s.filterText}>{t("View: {value0}", {value0: label(viewFilter)})}</Text><Text style={s.filterArrow}>{filterOpen==='view' ? '▴' : '▾'}</Text></Pressable>{filterOpen==='view'?<View style={s.filterMenu}>{viewOptions.map(option=><Pressable key={option} onPress={()=>{setViewFilter(option);setFilterOpen(null)}} style={[s.filterOption,option===viewFilter&&s.filterOptionActive]}><Text style={[s.filterText,option===viewFilter&&s.filterTextActive]}>{label(option)}</Text></Pressable>)}</View>:null}</View><View style={[s.filterWrap,singleColumn&&s.filterWrapStack,filterOpen==='region'&&s.filterWrapOpen]}><Pressable accessibilityRole="button" accessibilityState={{expanded:filterOpen==='region'}} onPress={()=>setFilterOpen(filterOpen==='region'?null:'region')} style={s.filterButton}><Text style={s.filterText}>{t("Region: {value0}", {value0: label(regionFilter)})}</Text><Text style={s.filterArrow}>{filterOpen==='region' ? '▴' : '▾'}</Text></Pressable>{filterOpen==='region'?<View style={s.filterMenu}>{regionOptions.map(option=><Pressable key={option} onPress={()=>{setRegionFilter(option);setFilterOpen(null)}} style={[s.filterOption,option===regionFilter&&s.filterOptionActive]}><Text style={[s.filterText,option===regionFilter&&s.filterTextActive]}>{label(option)}</Text></Pressable>)}</View>:null}</View></View>{visiblePets.length?<View style={s.petGrid}>{visiblePets.map(row=><Pressable key={row.id} disabled={!state.character||!row.owned} accessibilityRole="button" accessibilityState={{disabled:!state.character||!row.owned,selected:row.selected}} onPress={()=>{if(row.owned)void choose(row.id)}} style={[s.petCard,singleColumn&&s.petCardStack,row.selected&&s.petSelected,!row.owned&&s.locked]}><View style={s.petMini}>{petArtSource(row.id)?<Image source={petArtSource(row.id)} resizeMode="contain" style={s.petArt}/>:<Text style={s.petGlyphText}>{row.owned ? '◆' : '?'}</Text>}</View><View style={s.petTagRow}><Text style={s.petTag}>{label(row.collectionGroup??'legacy')}</Text>{row.selected?<Text style={s.activeTag}>{labelCaseV2(t("ACTIVE"),language)}</Text>:null}</View><Text numberOfLines={1} style={s.petName}>{row.name}</Text>{row.region||row.rarity?<Text numberOfLines={1} style={s.petContext}>{[row.region?label(row.region):undefined,row.rarity?label(row.rarity):undefined].filter(Boolean).join(' · ')}</Text>:null}<Text numberOfLines={2} style={s.petSource}>{companionContent(language,rewardSourceLabel(row.source))}</Text><Text numberOfLines={2} style={s.petBonus}>{t("{value0} · +{value1} active", {value0: label(COLLECTIBLE_TARGET_LABELS[row.target]), value1: pct(row.activeBps)})}</Text><Text style={s.petMeta}>{row.owned ? t("+{value0} passive", {value0: pct(row.ownedBps)}) : t("Locked")}</Text></Pressable>)}</View>:<Text style={s.empty}>{t("No pets match these filters.")}</Text>}</Panel>
 </ScrollView>
 <GameModalSurface visible={pickerOpen} reduceMotion={state.settings.reduceMotion} onClose={()=>setPickerOpen(false)} backdropLabel={t("Close active pet picker")}>
  <GameModalHeader domain="companions" eyebrow={labelCaseV2(t("PET COLLECTION"),language)} title={t("Choose Active Pet")} onClose={()=>setPickerOpen(false)}/>
  <Text style={s.sub}>{t("The pet remains owned account-wide; this only changes the stronger active bonus.")}</Text>
  <ScrollView style={s.pickerList} contentContainerStyle={s.pickerContent} keyboardShouldPersistTaps="handled" showsVerticalScrollIndicator={false} showsHorizontalScrollIndicator={false}>{owned.map(row=><Pressable key={row.id} accessibilityRole="radio" disabled={!state.character} accessibilityState={{selected:row.selected,disabled:!state.character}} onPress={()=>choose(row.id)} style={[s.option,row.selected&&s.optionActive]}><View style={s.petMini}>{petArtSource(row.id)?<Image source={petArtSource(row.id)} resizeMode="contain" style={s.petArt}/>:<Text style={s.petGlyphText}>◆</Text>}</View><View style={s.flex}><Text style={s.petName}>{row.name}</Text><Text style={s.petMeta}>{t("{value0} · +{value1} active", {value0: label(COLLECTIBLE_TARGET_LABELS[row.target]), value1: pct(row.activeBps)})}</Text></View><Text style={s.check}>{row.selected ? '✓' : ''}</Text></Pressable>)}</ScrollView>
  {selectionError?<Text accessibilityRole="alert" style={s.sub}>{selectionError}</Text>:null}
  <GameButton title={t("Clear Active Pet")} disabled={!state.character} tone="secondary" onPress={()=>choose(undefined)}/>
 </GameModalSurface>
 </>;
}
function makeStyles(C:ThemeColors){return StyleSheet.create({
 root:{padding:spacing.lg,gap:spacing.md,paddingBottom:110},lockedBox:{alignItems:'center',gap:7,padding:14},lockGlyph:{fontSize:28,color:C.muted},lockRequirement:{fontSize:11,color:C.accent,fontWeight:'900',textAlign:'center'},title:{...typography.title,color:C.text},sub:{...typography.body,color:C.muted},
 columns:{gap:spacing.md},columnsStack:{gap:spacing.sm},
 bonusRow:{minHeight:44,flexDirection:'row',alignItems:'center',justifyContent:'space-between',borderBottomWidth:1,borderBottomColor:C.line},bonusLabel:{color:C.text,fontWeight:'800'},passive:{color:gameplayAccentV2(C,'companions'),fontWeight:'900'},
 activeCard:{flexDirection:'row',gap:12,alignItems:'center',paddingVertical:8},petGlyph:{width:72,height:72,borderWidth:2,borderColor:C.accent,borderRadius:14,backgroundColor:C.panel2,alignItems:'center',justifyContent:'center'},petGlyphText:{color:C.accent,fontSize:28,fontWeight:'900'},petArt:{width:'100%',height:'100%'},activeName:{color:C.text,fontSize:19,fontWeight:'900'},activeBonus:{color:C.good,fontSize:16,fontWeight:'900'},flex:{flex:1,minWidth:0},empty:{color:C.muted,paddingVertical:14},
 grid:{flexDirection:'row',flexWrap:'wrap',gap:8,marginTop:8},category:{flexGrow:1,flexBasis:140,minWidth:140,borderWidth:1,borderColor:C.line,borderRadius:radii.md,backgroundColor:C.panel2,padding:10},categoryTitle:{color:C.text,fontWeight:'800'},categoryValue:{color:C.accent,fontSize:20,fontWeight:'900',marginTop:4},categoryMeta:{color:C.muted,fontSize:11,marginTop:3},cap:{color:C.warning,fontSize:11,marginTop:3},
 progressRow:{flexDirection:'row',flexWrap:'wrap',gap:8},progressCard:{flexGrow:1,flexBasis:'30%',minWidth:100,borderWidth:1,borderColor:C.line,borderRadius:radii.lg,backgroundColor:C.panel,padding:12},progressTitle:{color:C.text,fontWeight:'800'},progressValue:{color:C.accent,fontSize:20,fontWeight:'900',marginTop:4},
 filterRow:{flexDirection:'row',flexWrap:'wrap',gap:8,marginTop:8,zIndex:10},filterRowStack:{flexDirection:'column'},filterWrap:{width:'48%',minWidth:128,position:'relative',zIndex:2},filterWrapStack:{width:'100%',minWidth:0},filterWrapOpen:{zIndex:20},filterButton:{minHeight:44,flexDirection:'row',alignItems:'center',justifyContent:'space-between',gap:6,paddingHorizontal:10,borderWidth:1,borderColor:C.line,borderRadius:radii.sm,backgroundColor:C.bg},filterText:{fontSize:11,color:C.text,fontWeight:'800'},filterTextActive:{color:C.accent},filterArrow:{fontSize:11,color:C.accent},filterMenu:{position:'absolute',top:46,left:0,right:0,padding:4,borderWidth:1,borderColor:C.line,borderRadius:radii.sm,backgroundColor:C.panel,zIndex:50},filterOption:{minHeight:44,justifyContent:'center',paddingHorizontal:8,borderRadius:6},filterOptionActive:{backgroundColor:C.selection},
 petGrid:{flexDirection:'row',flexWrap:'wrap',gap:8,marginTop:10,zIndex:1},petCard:{width:'48%',minWidth:142,borderWidth:1,borderColor:C.line,borderRadius:radii.md,backgroundColor:C.panel2,padding:8},petCardStack:{width:'100%',minWidth:0},petSelected:{borderColor:C.accent,backgroundColor:C.accentSurface},locked:{opacity:.45},petMini:{height:70,borderRadius:8,backgroundColor:C.bg,alignItems:'center',justifyContent:'center'},petTagRow:{flexDirection:'row',alignItems:'center',justifyContent:'space-between',gap:4,marginTop:6},petTag:{fontSize:11,color:C.muted,fontWeight:'900'},activeTag:{fontSize:11,color:C.good,fontWeight:'900'},petName:{color:C.text,fontSize:11,fontWeight:'800',marginTop:5},petContext:{color:gameplayAccentV2(C,'companions'),fontSize:11,fontWeight:'700',marginTop:2},petSource:{color:C.muted,fontSize:11,lineHeight:12,marginTop:4},petBonus:{color:C.accent,fontSize:11,fontWeight:'800',marginTop:5},petMeta:{color:C.muted,fontSize:11,marginTop:2},
 pickerList:{maxHeight:460},pickerContent:{gap:6,paddingVertical:4},option:{minHeight:64,flexDirection:'row',alignItems:'center',gap:10,borderWidth:1,borderColor:C.line,borderRadius:radii.md,padding:8,backgroundColor:C.panel},optionActive:{borderColor:C.accent,backgroundColor:C.selection},check:{color:C.good,fontSize:20,fontWeight:'900'}
});}
