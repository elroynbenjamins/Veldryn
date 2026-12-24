import {countText} from '../i18n/context-text';
import {matchesName} from '../i18n/name-search';
import {contentText} from '../i18n/content-text';
import {useMemo,useState} from 'react';
import {Image,Pressable,StyleSheet,Text,View,useWindowDimensions} from 'react-native';
import {visibleCombatCompanions} from '../content/combat-companions';
import {UiIcon} from './UiIcon';
import {formatLocalizedNumber} from '../i18n/translator';
import {companionIndexGroup} from '../core/companion-index-availability';
import {GUILD_SHOP_CATALOGUE} from '../../../../packages/guild-shop/src/catalogue';
import type {CombatCompanionRole} from '../core/combat-companion-types';
import type {GameState} from '../core/types';
import {companionNextUnlockTargets,companionUnlockCompletion} from '../core/companion-presentation';
import {companionAvailability} from '../core/companion-runtime';
import {companionBondProgress} from '../core/companion-bond-progress';
import {companionArtSource} from '../theme/companion-art';
import {companionRarityBorder,companionRoleTone} from './CompanionPresentation';
import {SearchField} from './SearchField';
import {useGameTheme} from '../theme/ThemeContext';
import {spacing,typography,type ThemeColors} from '../theme/theme';
import {useGameLanguage} from '../i18n/GameLanguageProvider';
import {companionContent,companionLabel,companionTranslator,companionUnlockRequirement} from '../i18n/companions';

type IndexTab='owned'|'unlock'|'event';
type Role='all'|CombatCompanionRole;
const roleOrder:readonly Role[]=['all','damage','tank','support'];

export interface CompanionIndexProps{
 state:GameState;
 now?:number;
 hiddenIds:ReadonlySet<string>;
 onOpen:(id:string)=>void;
 onTrain:(id:string)=>void;
 onBond:(id:string)=>void;
 onCodex:()=>void;
}

/** A single intent per tab: manage what you own, earn available recruits, or review past events. */
export function CompanionIndex({state,now=Date.now(),hiddenIds,onOpen,onTrain,onBond,onCodex}:CompanionIndexProps){
 const C=useGameTheme(),s=useMemo(()=>styles(C),[C]),language=useGameLanguage(),t=companionTranslator(language);
 const {width}=useWindowDimensions(),wide=width>=680,tileWidth=wide?'15.4%':'31.5%';
 const [tab,setTab]=useState<IndexTab>(()=>(state.account.unlockedCombatCompanionIds?.length??0)>0?'owned':'unlock'),[role,setRole]=useState<Role>('all'),[roleMenuOpen,setRoleMenuOpen]=useState(false),[query,setQuery]=useState('');
 const ownedIds=new Set(state.account.unlockedCombatCompanionIds??[]);
 const roster=visibleCombatCompanions(state.account,now);
 const groupFor=(def:typeof roster[number])=>def.origin.type==='event'?'event':companionIndexGroup(def);
 const inIndex=roster.filter(def=>groupFor(def)!=='comingSoon');
 const unlocked=inIndex.filter(def=>ownedIds.has(def.id)).length;
 const publicTotal=inIndex.length;
 const unlockCount=inIndex.filter(def=>groupFor(def)==='available'&&!ownedIds.has(def.id)).length;
 const tabs:{id:IndexTab;title:string;count:number}[]=[
  {id:'owned',title:t('My companions'),count:unlocked},
  {id:'unlock',title:t('Unlock'),count:unlockCount},
  {id:'event',title:t('Past events'),count:inIndex.filter(def=>groupFor(def)==='event').length},
 ];
 const sectionTitle=tab==='owned'?t('Your companions'):tab==='unlock'?t('Companions to unlock'):t('Previously released companions');
 const visible=useMemo(()=>{
  const q=query.trim().toLocaleLowerCase(language);
  return roster.filter(def=>{
   const group=groupFor(def);
   if(group==='comingSoon')return false;
   const owned=ownedIds.has(def.id),hidden=!owned&&hiddenIds.has(def.id);
   if(tab==='owned'&&!owned)return false;
   if(tab==='unlock'&&(owned||group!=='available'))return false;
   if(tab==='event'&&group!=='event')return false;
   if(role!=='all'&&def.role!==role)return false;
   // Never expose the identity of an undiscovered prestige companion through search.
   if(q&&!matchesName(language,hidden?'Unknown Prestige Companion':def.name,q))return false;
   return true;
  }).sort((a,b)=>{
   const aOwned=ownedIds.has(a.id),bOwned=ownedIds.has(b.id);
   const rewardReady=(id:string)=>{const p=state.account.combatCompanionProgress?.[id];return !!p&&([2,4,6,8] as const).some(level=>p.bondLevel>=level&&!state.account.companionBondRewardClaims?.includes(id+':'+level));};
   const aEquipped=a.id===state.character?.equippedCombatCompanionId,bEquipped=b.id===state.character?.equippedCombatCompanionId;
   if(aEquipped!==bEquipped)return aEquipped?-1:1;
   if(aOwned!==bOwned)return aOwned?-1:1;
   if(tab==='owned'&&rewardReady(a.id)!==rewardReady(b.id))return rewardReady(a.id)?-1:1;
   const aHidden=hiddenIds.has(a.id),bHidden=hiddenIds.has(b.id);
   if(aHidden!==bHidden)return aHidden?1:-1;
   if(!aOwned&&!aHidden&&!bHidden){
    const ap=companionUnlockCompletion(state,a),bp=companionUnlockCompletion(state,b);
    if(ap.ratio!==bp.ratio)return bp.ratio-ap.ratio;
   }
   return contentText(language,a.name).localeCompare(contentText(language,b.name),language);
  });
 },[state,now,tab,role,query,hiddenIds,language]);
 const candidate=companionNextUnlockTargets(state,roster.length)
  .find(({def})=>groupFor(def)==='available'&&!hiddenIds.has(def.id)&&def.origin.id!=='GUILD_TOKEN_SHOP');
 const candidateArt=candidate?companionArtSource(candidate.def.id):undefined;
 const switchTab=(next:IndexTab)=>{setTab(next);setRole('all');setQuery('');setRoleMenuOpen(false);};
 const resetFilters=()=>{setRole('all');setQuery('');setRoleMenuOpen(false);};
 return <View style={s.root}>
  <View style={s.header}>
   <View style={s.headingBlock}>
    <Text accessibilityRole="header" style={s.heading}>{t('Companion Index')}</Text>
    <Text style={s.caption}>{t('{value0} collected · {value1} total',{value0:unlocked,value1:publicTotal})}</Text>
   </View>
   <Pressable accessibilityRole="button" onPress={onCodex} style={({pressed})=>[s.codexAction,pressed&&s.pressed]}>
    <UiIcon name="rewards" size={18}/><Text numberOfLines={1} style={s.codexText}>{t('Codex & rewards')}</Text>
   </Pressable>
  </View>
  <View accessibilityRole="tablist" style={s.tabs}>
   {tabs.map(item=><Pressable key={item.id} accessibilityRole="tab" accessibilityState={{selected:tab===item.id}} accessibilityLabel={item.title+' · '+item.count} onPress={()=>switchTab(item.id)} style={({pressed})=>[s.tab,tab===item.id&&s.tabActive,pressed&&s.pressed]}>
    <Text style={[s.tabCount,tab===item.id&&s.tabCountActive]}>{item.count}</Text>
    <Text numberOfLines={2} style={[s.tabLabel,tab===item.id&&s.tabLabelActive]}>{item.title}</Text>
   </Pressable>)}
  </View>
  {tab==='unlock'&&role==='all'&&!query.trim()&&candidate?<Pressable accessibilityRole="button" accessibilityLabel={t('Next unlock: {value0}',{value0:contentText(language,candidate.def.name)})} onPress={()=>onOpen(candidate.def.id)} style={({pressed})=>[s.nextUnlock,pressed&&s.pressed]}>
    <View style={s.nextPortrait}>{candidateArt?<Image source={candidateArt} resizeMode="contain" style={s.nextArt}/>:<UiIcon name="companions" size={32}/>}</View>
    <View style={s.nextCopy}>
     <Text style={s.overline}>{t('NEXT TO UNLOCK')}</Text>
     <Text numberOfLines={1} style={s.nextName}>{contentText(language,candidate.def.name)}</Text>
     <Text style={s.nextProgress}>{countText(language,`${candidate.progress.completeCount}/${candidate.progress.totalCount}`,t('requirements'))}</Text>
    </View>
    <Text style={s.nextArrow}>›</Text>
   </Pressable>:null}
  <View style={s.filterRow}>
   <View style={s.searchBox}><SearchField value={query} onChangeText={setQuery} placeholder={t('Search companions')} accessibilityLabel={t('Search companions')}/></View>
   <Pressable accessibilityRole="button" accessibilityState={{expanded:roleMenuOpen}} accessibilityLabel={t('Filter roles')} onPress={()=>setRoleMenuOpen(open=>!open)} style={({pressed})=>[s.roleToggle,roleMenuOpen&&s.roleToggleActive,pressed&&s.pressed]}>
    <UiIcon name="filter" size={18}/><Text numberOfLines={1} style={s.roleToggleText}>{role==='all'?t('All roles'):companionLabel(language,role)}</Text>
    <Text style={s.roleArrow}>{roleMenuOpen?'⌃':'⌄'}</Text>
   </Pressable>
  </View>
  {roleMenuOpen?<View style={s.roleMenu}>
   {roleOrder.map(id=><Pressable key={id} accessibilityRole="button" accessibilityState={{selected:role===id}} onPress={()=>{setRole(id);setRoleMenuOpen(false);}} style={({pressed})=>[s.roleChoice,role===id&&s.roleChoiceActive,pressed&&s.pressed]}>
    <Text style={[s.roleChoiceText,role===id&&s.roleChoiceTextActive]}>{id==='all'?t('All roles'):companionLabel(language,id)}</Text>
    {role===id?<Text style={s.roleCheck}>✓</Text>:null}
   </Pressable>)}
  </View>:null}
  <View style={s.sectionRow}>
   <Text style={s.sectionTitle}>{sectionTitle}</Text>
   <Text style={s.resultsLabel}>{t('{value0} companions shown',{value0:visible.length})}</Text>
  </View>
  {visible.length===0?<View style={s.empty}>
   <UiIcon name="search" size={30}/>
   {tab==='owned'&&unlocked===0?<>
    <Text style={s.cardName}>{t('No companions owned yet.')}</Text>
    <Text style={s.caption}>{t('Unlock your first companion to see it here.')}</Text>
    <Pressable onPress={()=>switchTab('unlock')} accessibilityRole="button" style={s.resetAction}><Text style={s.codexText}>{t('Unlock')} ›</Text></Pressable>
   </>:tab==='unlock'&&unlockCount===0?<>
    <Text style={s.cardName}>{t('All available companions unlocked.')}</Text>
    <Pressable onPress={()=>switchTab('owned')} accessibilityRole="button" style={s.resetAction}><Text style={s.codexText}>{t('My companions')} ›</Text></Pressable>
   </>:<>
    <Text style={s.cardName}>{t('No companions found')}</Text>
    <Text style={s.caption}>{t('Try another filter or search.')}</Text>
    <Pressable onPress={resetFilters} accessibilityRole="button" style={s.resetAction}><Text style={s.codexText}>{t('Show all companions')}</Text></Pressable>
   </>}
  </View>:null}
  <View style={s.grid}>{visible.map(def=>{
   const owned=ownedIds.has(def.id),hidden=!owned&&hiddenIds.has(def.id),progress=state.account.combatCompanionProgress?.[def.id],equipped=state.character?.equippedCombatCompanionId===def.id;
   const status=owned?companionAvailability(state,def.id).label:undefined;
   const bond=owned&&progress?companionBondProgress(progress.bondLevel,progress.bondXp):undefined;
   const bondRewardReady=owned&&progress?([2,4,6,8] as const).some(level=>progress.bondLevel>=level&&!state.account.companionBondRewardClaims?.includes(def.id+':'+level)):false;
   const guildShopEntry=def.origin.id==='GUILD_TOKEN_SHOP'?GUILD_SHOP_CATALOGUE.find(entry=>entry.category==='companion'&&entry.id==='guild_companion_'+def.id.slice(-2)):undefined;
   const achievement=!owned&&!hidden&&def.origin.type!=='event'&&def.origin.id!=='GUILD_TOKEN_SHOP'?companionUnlockCompletion(state,def):undefined;
   const percent=achievement?Math.round(achievement.ratio*100):0;
   const label=hidden?t('Unknown Prestige Companion'):contentText(language,def.name),art=hidden?undefined:companionArtSource(def.id);
   /** One state word per tile. Rarity, role, requirements and costs all live in the detail sheet. */
   const stateWord=equipped?t('EQUIPPED'):bondRewardReady?t('Reward ready'):owned?t('Lv. {value0}',{value0:progress?.level??1}):hidden?t('Undiscovered'):def.origin.type==='event'?t('Event reward'):guildShopEntry?t('Guild Token Shop'):achievement&&percent>0?t('{value0}% unlocked',{value0:percent}):t('Locked');
   const stateStyle=equipped?s.tileStateEquipped:bondRewardReady?s.tileStateReady:owned?s.tileStateOwned:hidden?s.tileStateHidden:s.tileStateLocked;
   // The full requirement list is in the sheet; screen readers still get it here.
   const requirementHint=achievement?def.unlockRequirements.map((req,index)=>{
    const p=achievement.requirements[index];
    return companionUnlockRequirement(language,req.description)+' '+(p.complete?'✓':p.current+'/'+p.total);
   }).join(' · '):guildShopEntry?t('Guild Lv. {level} · {cost} tokens',{level:guildShopEntry.guildLevel,cost:formatLocalizedNumber(language,guildShopEntry.tokenCost)}):undefined;
   return <Pressable key={def.id} accessibilityRole="button" accessibilityLabel={label+' · '+(owned?t('Owned'):t('Locked'))+' · '+stateWord} accessibilityHint={requirementHint} onPress={()=>onOpen(def.id)} style={({pressed})=>[s.tile,{width:tileWidth},pressed&&s.pressed]}>
    <View style={[s.tilePortrait,{borderColor:hidden?C.line:companionRarityBorder(def.rarity,C.dark)},equipped&&s.tilePortraitEquipped]}>
     {art?<Image source={art} accessible={false} resizeMode="contain" style={[s.tileArt,!owned&&s.tileArtLocked]}/>:<Text style={s.unknown}>?</Text>}
     {hidden?null:<View style={[s.rarityPip,{backgroundColor:companionRarityBorder(def.rarity,C.dark)}]}/>}
     {hidden?null:<View style={[s.roleBadge,{borderColor:companionRoleTone(def.role,C)}]}><Text style={[s.roleBadgeText,{color:companionRoleTone(def.role,C)}]}>{companionLabel(language,def.role).slice(0,1).toLocaleUpperCase(language)}</Text></View>}
     {bond&&!bond.maxed?<View style={s.tileTrack}><View style={[s.tileTrackFill,{width:(bond.percent+'%') as any}]}/></View>:achievement&&percent>0&&percent<100?<View style={s.tileTrack}><View style={[s.tileTrackFill,s.tileUnlockFill,{width:(percent+'%') as any}]}/></View>:null}
     {bondRewardReady?<Pressable accessibilityRole="button" accessibilityLabel={t('Claim Bond reward')} onPress={event=>{event.stopPropagation();onBond(def.id)}} hitSlop={10} style={s.tileClaim}><Text style={s.tileClaimText}>✦</Text></Pressable>:null}
    </View>
    <Text numberOfLines={2} style={[s.tileName,!owned&&!hidden&&s.tileNameLocked]}>{label}</Text>
    <Text numberOfLines={1} style={[s.tileState,stateStyle]}>{stateWord}</Text>
    {owned&&status&&!equipped?<Text numberOfLines={1} style={s.tileBusy}>{companionContent(language,status)}</Text>:null}
   </Pressable>;
  })}</View>
  {tab==='owned'&&unlocked>0?<Pressable accessibilityRole="button" onPress={()=>{const equipped=state.character?.equippedCombatCompanionId;const first=equipped&&ownedIds.has(equipped)?equipped:inIndex.find(def=>ownedIds.has(def.id))?.id;if(first)onTrain(first);}} style={({pressed})=>[s.trainShortcut,pressed&&s.pressed]}>
   <UiIcon name="training" size={21}/><Text style={s.codexText}>{t('Train & Bond your companions')}</Text><Text style={s.nextArrow}>›</Text>
  </Pressable>:null}
 </View>;
}

function styles(C:ThemeColors){return StyleSheet.create({
 root:{gap:spacing.sm},
 header:{flexDirection:'row',alignItems:'center',justifyContent:'space-between',gap:8},
 headingBlock:{flex:1,minWidth:0,gap:2},
 heading:{...typography.title,color:C.text,fontWeight:'900'},
 caption:{fontSize:11,lineHeight:16,color:C.muted},
 codexAction:{minHeight:44,maxWidth:'48%',paddingHorizontal:10,flexDirection:'row',alignItems:'center',justifyContent:'center',gap:5,borderWidth:1,borderColor:C.line,borderRadius:9,backgroundColor:C.panel2},
 codexText:{fontSize:11,color:C.accent,fontWeight:'800',flexShrink:1},
 tabs:{flexDirection:'row',gap:6,alignItems:'stretch'},
 tab:{flex:1,minWidth:0,minHeight:62,alignItems:'center',justifyContent:'center',gap:3,paddingHorizontal:4,paddingVertical:9,borderRadius:9,borderWidth:1,borderColor:C.line,backgroundColor:C.panel},
 tabActive:{backgroundColor:C.selection,borderColor:C.selectionLine},
 tabCount:{fontSize:16,lineHeight:19,fontWeight:'900',color:C.accent},
 tabCountActive:{color:C.text},
 tabLabel:{fontSize:10,lineHeight:14,flexShrink:1,textAlign:'center',fontWeight:'800',color:C.muted},
 tabLabelActive:{color:C.text},
 nextUnlock:{flexDirection:'row',alignItems:'center',gap:10,padding:9,borderWidth:1,borderColor:C.selectionLine,borderRadius:10,backgroundColor:C.panel2,minHeight:69},
 nextPortrait:{width:51,height:51,justifyContent:'center',alignItems:'center',borderRadius:8,backgroundColor:C.panelRaised,overflow:'hidden'},
 nextArt:{width:49,height:51},
 nextCopy:{flex:1,minWidth:0,gap:3},
 overline:{fontSize:9,color:C.warning,fontWeight:'900',letterSpacing:.7},
 nextName:{...typography.bodyStrong,color:C.text},
 nextProgress:{fontSize:10,color:C.muted,fontWeight:'800'},
 nextArrow:{fontSize:18,color:C.accent,paddingHorizontal:3},
 filterRow:{flexDirection:'row',alignItems:'stretch',gap:7},
 searchBox:{flex:1,minWidth:0},
 roleToggle:{minHeight:48,maxWidth:'40%',minWidth:112,paddingHorizontal:9,flexDirection:'row',alignItems:'center',justifyContent:'space-between',gap:4,borderWidth:1,borderColor:C.line,borderRadius:9,backgroundColor:C.panel2},
 roleToggleActive:{borderColor:C.selectionLine,backgroundColor:C.selection},
 roleToggleText:{fontSize:11,color:C.text,fontWeight:'800',flexShrink:1},
 roleArrow:{fontSize:16,color:C.muted},
 roleMenu:{padding:4,gap:3,borderWidth:1,borderColor:C.lineStrong,borderRadius:9,backgroundColor:C.panel2},
 roleChoice:{minHeight:44,paddingHorizontal:12,flexDirection:'row',alignItems:'center',justifyContent:'space-between',borderRadius:7},
 roleChoiceActive:{backgroundColor:C.selection},
 roleChoiceText:{fontSize:12,color:C.muted,fontWeight:'700'},
 roleChoiceTextActive:{color:C.text},
 roleCheck:{fontSize:13,color:C.good,fontWeight:'900'},
 sectionRow:{flexDirection:'row',alignItems:'baseline',justifyContent:'space-between',gap:6,paddingTop:3},
 sectionTitle:{fontSize:12,lineHeight:17,color:C.text,fontWeight:'900',flexShrink:1},
 resultsLabel:{fontSize:10,fontWeight:'700',color:C.muted},
 grid:{flexDirection:'row',flexWrap:'wrap',gap:8,alignItems:'flex-start'},
 tile:{gap:3,alignItems:'center',minHeight:44},
 tilePortrait:{width:'100%',aspectRatio:1,borderRadius:10,borderWidth:2,backgroundColor:C.panel,alignItems:'center',justifyContent:'center',overflow:'hidden'},
 tilePortraitEquipped:{borderColor:C.accent,borderWidth:2},
 tileArt:{width:'84%',height:'84%'},
 tileArtLocked:{opacity:.38},
 rarityPip:{position:'absolute',top:4,right:4,width:7,height:7,borderRadius:4},
 roleBadge:{position:'absolute',top:3,left:3,width:15,height:15,borderRadius:8,borderWidth:1,alignItems:'center',justifyContent:'center',backgroundColor:C.panel},
 roleBadgeText:{fontSize:9,lineHeight:12,fontWeight:'900'},
 tileTrack:{position:'absolute',left:4,right:4,bottom:4,height:3,borderRadius:2,backgroundColor:C.line,overflow:'hidden'},
 tileTrackFill:{height:3,borderRadius:2,backgroundColor:C.accent},
 tileUnlockFill:{backgroundColor:C.info},
 tileClaim:{position:'absolute',bottom:3,right:3,width:18,height:18,borderRadius:9,alignItems:'center',justifyContent:'center',backgroundColor:C.accent},
 tileClaimText:{fontSize:11,lineHeight:14,fontWeight:'900',color:C.bg},
 tileName:{fontSize:10,lineHeight:13,textAlign:'center',fontWeight:'800',color:C.text},
 tileNameLocked:{color:C.muted},
 tileState:{fontSize:9,lineHeight:12,textAlign:'center',fontWeight:'800'},
 tileStateEquipped:{color:C.accent},
 tileStateReady:{color:C.good},
 tileStateOwned:{color:C.muted},
 tileStateLocked:{color:C.disabled},
 tileStateHidden:{color:C.disabled,fontStyle:'italic'},
 tileBusy:{fontSize:9,lineHeight:12,textAlign:'center',color:C.warning},
 list:{flexDirection:'row',flexWrap:'wrap',gap:8,alignItems:'stretch'},
 entry:{minHeight:114,gap:8,padding:10,borderWidth:1,borderLeftWidth:3,borderColor:C.line,borderRadius:10,backgroundColor:C.panel},
 bondRow:{flexDirection:'row',alignItems:'center',gap:7,paddingTop:2},bondTrack:{flex:1,minWidth:24,height:6,borderRadius:4,backgroundColor:C.panelRaised,overflow:'hidden'},bondFill:{height:'100%',backgroundColor:C.good},bondText:{fontSize:10,fontWeight:'800',color:C.muted},bondReady:{fontSize:11,fontWeight:'900',color:C.good},bondClaimAction:{minHeight:36,justifyContent:'center',paddingHorizontal:4},
 entryTop:{flexDirection:'row',alignItems:'center',gap:9},
 artBox:{width:62,height:62,justifyContent:'center',alignItems:'center',backgroundColor:C.panel2,borderRadius:7,overflow:'hidden'},
 art:{width:58,height:58},
 unknown:{fontSize:25,fontWeight:'700',color:C.muted},
 entryBody:{flex:1,minWidth:0,gap:2},
 cardName:{fontSize:14,lineHeight:19,color:C.text,fontWeight:'900'},
 meta:{fontSize:11,lineHeight:15,color:C.accent,fontWeight:'700'},
 statusTag:{alignSelf:'flex-start',paddingHorizontal:6,paddingVertical:5,borderWidth:1,borderRadius:6,maxWidth:108},
 statusOwned:{backgroundColor:C.goodSurface,borderColor:C.good},
 statusEvent:{backgroundColor:C.panel2,borderColor:C.lineStrong},
 statusLocked:{backgroundColor:C.warningSurface,borderColor:C.warning},
 statusText:{fontSize:10,lineHeight:14,fontWeight:'900',textAlign:'center'},
 statusOwnedText:{color:C.good},statusEventText:{color:C.muted},statusLockedText:{color:C.warning},
 requirementList:{paddingTop:8,borderTopWidth:1,borderTopColor:C.line,gap:7},
 requirementHeading:{fontSize:10,fontWeight:'900',color:C.muted,letterSpacing:.35},
 requirementRow:{flexDirection:'row',alignItems:'center',gap:8,minHeight:26},
 requirementIcon:{width:24,height:24,alignItems:'center',justifyContent:'center',borderRadius:6,borderWidth:1,borderColor:C.line,backgroundColor:C.panel2},
 requirementIconDone:{borderColor:C.good,backgroundColor:C.goodSurface},
 requirementGlyphDone:{fontSize:13,fontWeight:'900',color:C.good},
 requirementLabel:{fontSize:12,lineHeight:17,color:C.text,flex:1,minWidth:0},
 requirementLabelDone:{color:C.muted},
 requirementValue:{fontSize:10,fontWeight:'800',color:C.muted,textAlign:'right'},
 requirementValueDone:{color:C.good},
 cardFooter:{flexDirection:'row',alignItems:'center',gap:12,justifyContent:'space-between'},
 footerSpacer:{flex:1},
 progressArea:{flex:1,minWidth:0,gap:4},
 progressRail:{height:5,borderRadius:5,backgroundColor:C.panelRaised,overflow:'hidden'},
 progressFill:{height:5,backgroundColor:C.accent},
 progressText:{fontSize:9,color:C.muted,fontWeight:'700'},
 cardAction:{fontSize:11,color:C.accent,fontWeight:'900',paddingVertical:4},
 ownedStatus:{fontSize:10,color:C.good,fontWeight:'800'},
 empty:{padding:16,alignItems:'center',gap:7,borderColor:C.line,borderWidth:1,borderRadius:10},
 resetAction:{minHeight:44,paddingHorizontal:12,alignItems:'center',justifyContent:'center',borderColor:C.lineStrong,borderWidth:1,borderRadius:8},
 trainShortcut:{minHeight:44,paddingHorizontal:12,flexDirection:'row',alignItems:'center',justifyContent:'center',gap:9,borderColor:C.line,borderWidth:1,borderRadius:10,backgroundColor:C.panel2},
 pressed:{opacity:.72},
});}
