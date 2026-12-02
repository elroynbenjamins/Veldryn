import {profileT,profileText,profileSourceText} from '../i18n/profile';
import {useGameLanguage} from '../i18n/GameLanguageProvider';
import {memo,useEffect,useMemo,useRef,useState,type ReactNode} from 'react';
import {FlatList,Image,Pressable,ScrollView,StyleSheet,Text,View} from 'react-native';
import {GameTextInput} from './GameTextInput';
import {profileIconCollection,canUseProfileIcon} from '../core/profile-icons';
import {dungeonShopOfferName} from '../i18n/dungeon-shop';
import {useAuthSession} from '../online/AuthSessionProvider';
import {invalidatePlayerIdentity} from '../online/player-identity-cache';
import {ProfileIcon} from './ProfileIcon';
import {profileAnimatedCosmeticsEnabled} from '../core/profile-cosmetic-access';
import {GameButton} from './GameButton';
import {Panel} from './Panel';
import {ProfileFrameOverlay} from './ProfileFrameOverlay';
import {ProfileScenePreview} from './ProfileScenePreview';
import {RegionArtwork} from './RegionArtwork';
import type {GameState} from '../core/types';
import type {GameCommand} from '../core/game-commands';
import {BASE_PROFILE_BACKGROUNDS,canUseProfileCosmetic,profileCosmeticReleased} from '../core/profile-cosmetics';
import {PROFILE_TITLES,profileTitleUnlocked} from '../core/profile-unlocks';
import {profileRewardSource,type ProfileCustomizationDestination} from '../core/profile-customization';
import {PROFILE_BACKGROUND_PREVIEWS} from '../theme/profile-background-assets';
import {profileBorderSourceById} from '../theme/profile-border-assets';
import {petArtSource} from '../theme/pet-art';
import {collectibleJournal} from '../core/collectibles';
import {COLLECTIBLE_TARGET_LABELS} from '../content/collectibles';
import {LIVE_EVENT_CATALOG} from '../content/live-events';
import {radii,typography,type ThemeColors} from '../theme/theme';
import {useGameTheme} from '../theme/ThemeContext';
import {SavedLoadoutsPanel} from './SavedLoadoutsPanel';
import {JOURNAL_TITLES_V42} from '../core/adventurers-journal-v42';
import {normalizePlayerNameStyle,savePlayerNameStyle,type PlayerNameStylePreference} from '../core/player-name-style';
import type {SavePlayerNameStyle} from '../core/player-name-style-save';
import {PlayerNameStyleEditor} from './PlayerNameStyleEditor';
import {PlayerBadgeSettings} from './PlayerBadgeSettings';

type Tab='Icons'|'Backgrounds'|'Borders'|'Titles'|'Pets'|'Badges'|'Name Style';
const CosmeticTile=memo(function CosmeticTile({name,status,detail,selected,onPress,children,framed=false,compact=false}:{name:string;status:string;detail?:string;selected:boolean;onPress:()=>void;children:ReactNode;framed?:boolean;compact?:boolean}){
 const language=useGameLanguage();
 const C=useGameTheme(),s=useMemo(()=>makeStyles(C),[C]);
 return <Pressable accessibilityRole="button" accessibilityLabel={`${name}, ${status}`} accessibilityState={{selected}} onPress={onPress} style={({pressed})=>[s.choice,compact&&s.choiceCompact,selected&&s.choiceOn,pressed&&s.choicePressed]}>
  <View style={[s.artwork,compact&&s.artworkCompact,framed&&{borderRadius:0,overflow:'visible'}]}>{children}<View style={[s.statusBadge,selected&&s.statusBadgeOn]}><Text style={[s.badgeText,selected&&s.badgeTextOn]}>{selected?profileT(language,"Previewing"):status}</Text></View></View>
  <Text numberOfLines={compact?1:undefined} style={[s.name,compact&&s.compactName]}>{name}</Text>{detail?<Text numberOfLines={compact?2:undefined} style={[s.detail,compact&&s.compactDetail]}>{detail}</Text>:null}
 </Pressable>;
},(previous,next)=>previous.name===next.name&&previous.status===next.status&&previous.detail===next.detail&&previous.selected===next.selected&&previous.framed===next.framed&&previous.compact===next.compact);
/** Mobile-only labels; backend catalogue and account reward IDs remain stable. */
const DUNGEON_PORTRAIT_SKUS:Readonly<Record<string,string>>={
 'dungeon:asterfall:wardens-lantern':'dshop_asterfall_icon',
 'dungeon:sunscar:solar-vault-key':'dshop_sunscar_icon',
 'dungeon:frostmarch:resonant-bell':'dshop_frostmarch_icon',
};

export function ProfileEditor({state,onChange,onCommand,onSaveNameStyle,active=true,showLoadouts=true,onNavigateSource,onDirtyChange,onPreviewStateChange}:{state:GameState;onChange:(next:GameState)=>void|Promise<void>;onCommand?:(command:GameCommand)=>void|Promise<void>;onSaveNameStyle?:SavePlayerNameStyle;active?:boolean;showLoadouts?:boolean;onNavigateSource?:(destination:ProfileCustomizationDestination)=>void;onDirtyChange?:(dirty:boolean)=>void;onPreviewStateChange?:(preview:GameState)=>void}){
 const language=useGameLanguage();
 const C=useGameTheme(),s=useMemo(()=>makeStyles(C),[C]);
 const character=state.character!;
 const [tab,setTab]=useState<Tab>('Icons'),[title,setTitle]=useState(character.profileTitle??'New Adventurer');
 const accountId=useAuthSession().session?.user.id??'';
 const [icon,setIcon]=useState(character.profileIconId??`class:${character.classId}`);
 const [iconGroup,setIconGroup]=useState('All');
 const [background,setBackground]=useState(character.profileBackgroundId??'asterfall-night'),[border,setBorder]=useState(character.profileBorderId??''),[pet,setPet]=useState(character.selectedCosmeticPetId??'');
 const [nameStyle,setNameStyle]=useState<PlayerNameStylePreference>(normalizePlayerNameStyle(state.account.playerNameStyle));
 const [nameInputDirty,setNameInputDirty]=useState(false),[nameResetVersion,setNameResetVersion]=useState(0);
 const savedNameStyleKey=JSON.stringify(normalizePlayerNameStyle(state.account.playerNameStyle)),previousSavedNameStyle=useRef(savedNameStyleKey);
 useEffect(()=>{
  const previous=previousSavedNameStyle.current;previousSavedNameStyle.current=savedNameStyleKey;
  if(previous!==savedNameStyleKey&&!nameInputDirty)setNameStyle(draft=>JSON.stringify(normalizePlayerNameStyle(draft))===previous?JSON.parse(savedNameStyleKey) as PlayerNameStylePreference:draft);
 },[savedNameStyleKey,nameInputDirty]);
 const applyNameStyle:SavePlayerNameStyle=async style=>{
  let saved:PlayerNameStylePreference;
  if(onSaveNameStyle)saved=await onSaveNameStyle(style);
  else{const next=savePlayerNameStyle(state,style);await onChange(next);saved=normalizePlayerNameStyle(next.account.playerNameStyle);}
  setNameStyle(normalizePlayerNameStyle(saved));if(accountId)invalidatePlayerIdentity(accountId);return saved;
 };
 const rewards=useMemo(()=>[...new Map(LIVE_EVENT_CATALOG.flatMap(event=>[...event.milestones(character.classId).map(m=>m.reward),...event.shop.map(o=>o.reward)]).map(r=>[r.id,r])).values()],[character.classId]),journalTitles=useMemo(()=>JOURNAL_TITLES_V42.filter(def=>state.account.journalState?.unlockedTitles?.[def.id]!==undefined),[state.account.journalState?.unlockedTitles]),petRows=useMemo(()=>collectibleJournal(state).filter(row=>row.kind==='pet'&&(row.owned||row.collectionGroup==='event')).sort((a,b)=>Number(b.selected)-Number(a.selected)||a.name.localeCompare(b.name)),[state]);
 const visibleIcons=useMemo(()=>profileIconCollection(state).filter(row=>iconGroup==='All'||row.group===iconGroup),[state,iconGroup]);
 const iconColumns=useMemo(()=>visibleIcons.reduce<Array<typeof visibleIcons>>((columns,row,index)=>{const column=Math.floor(index/2);(columns[column]??=[]).push(row);return columns;},[]),[visibleIcons]);
 const borderName=(id:string)=>profileRewardSource(state,'border',id).name;
 const preview={...state,account:{...state.account,playerNameStyle:nameStyle},character:{...character,profileIconId:icon,profileTitle:title,profileBackgroundId:background,profileBorderId:border||undefined,selectedCosmeticPetId:pet||undefined}};
 const kind=tab==='Icons'?'profile_icon':tab==='Backgrounds'?'background':tab==='Borders'?'border':'pet',id=tab==='Icons'?icon:tab==='Backgrounds'?background:tab==='Borders'?border:pet;
 const usable=kind==='profile_icon'?canUseProfileIcon(state,id):canUseProfileCosmetic(state,kind,id);
 const applied=tab==='Icons'?icon===(character.profileIconId??`class:${character.classId}`):tab==='Backgrounds'?background===(character.profileBackgroundId??'asterfall-night'):tab==='Borders'?border===(character.profileBorderId??''):pet===(character.selectedCosmeticPetId??'');
 const apply=async()=>{if(!usable)return;const patch=kind==='profile_icon'?{profileIconId:id}:kind==='background'?{profileBackgroundId:id}:kind==='border'?{profileBorderId:id||undefined}:{selectedCosmeticPetId:id||undefined};await onChange({...state,character:{...character,...patch}});};
 const previewing=icon!==(character.profileIconId??`class:${character.classId}`)||title.trim()!==(character.profileTitle??'New Adventurer')||background!==(character.profileBackgroundId??'asterfall-night')||border!==(character.profileBorderId??'')||pet!==(character.selectedCosmeticPetId??'')||nameInputDirty||JSON.stringify(normalizePlayerNameStyle(nameStyle))!==savedNameStyleKey;
 useEffect(()=>{onDirtyChange?.(previewing)},[previewing,onDirtyChange]);
 useEffect(()=>{onPreviewStateChange?.(preview)},[state,icon,title,background,border,pet,nameStyle,onPreviewStateChange]);
 const resetPreview=()=>{setIcon(character.profileIconId??`class:${character.classId}`);setTitle(character.profileTitle??'New Adventurer');setBackground(character.profileBackgroundId??'asterfall-night');setBorder(character.profileBorderId??'');setPet(character.selectedCosmeticPetId??'');setNameStyle(normalizePlayerNameStyle(state.account.playerNameStyle));setNameResetVersion(value=>value+1);};
 const selectedSource=tab==='Backgrounds'&&!usable?profileRewardSource(state,'background',background):tab==='Borders'&&!usable&&border?profileRewardSource(state,'border',border):undefined;
 return <Panel>
  <View style={s.editorHead}><View style={s.flex}><Text style={s.eyebrow}>{profileT(language,"PROFILE APPEARANCE")}</Text><Text style={s.heading}>{profileT(language,"Build your look")}</Text></View><View style={[s.previewState,previewing&&s.previewStateOn]}><Text style={[s.previewStateText,previewing&&s.previewStateTextOn]}>{previewing?profileT(language,"PREVIEW"):profileT(language,"EQUIPPED")}</Text></View></View>
  <Text style={s.sub}>{profileT(language,"Preview profile icons, backgrounds, borders, titles and Pets before applying them. Locked cosmetics can be inspected without being equipped.")}</Text>
  <ProfileScenePreview state={preview} backgroundId={background}/>
  {previewing?<GameButton compact title={profileT(language,"Reset preview")} tone="secondary" onPress={resetPreview}/>:null}
  {tab==='Pets'&&<Text style={s.sub}>{profileT(language,"Cosmetic Pets are separate from Combat Companions. This gallery only shows owned Pets you can equip now; browse Collections to discover locked Pets and their sources.")}</Text>}
  <ScrollView horizontal keyboardShouldPersistTaps="handled" showsHorizontalScrollIndicator={false} contentContainerStyle={s.tabs} showsVerticalScrollIndicator={false}>{(['Icons','Backgrounds','Borders','Titles','Pets','Badges','Name Style'] as Tab[]).map(value=><Pressable key={value} accessibilityRole="tab" accessibilityState={{selected:tab===value}} onPress={()=>setTab(value)} style={[s.tab,tab===value&&s.tabOn]}><Text style={[s.tabText,tab===value&&s.selectedText]}>{profileText(language,value)}</Text>{tab===value?<View style={s.tabIndicator}/>:null}</Pressable>)}</ScrollView>
  {tab==='Icons'&&<>
   <ScrollView horizontal keyboardShouldPersistTaps="handled" showsHorizontalScrollIndicator={false} contentContainerStyle={s.tabs} showsVerticalScrollIndicator={false}>{['All','Starter','Class','Combat','Event'].map(group=><Pressable key={group} accessibilityRole="button" accessibilityLabel={group+' profile icons'} accessibilityState={{selected:iconGroup===group}} onPress={()=>setIconGroup(group)} style={[s.tab,iconGroup===group&&s.tabOn]}><Text style={[s.tabText,iconGroup===group&&s.selectedText]}>{group}</Text></Pressable>)}</ScrollView>
   <FlatList horizontal data={iconColumns} keyExtractor={(_,index)=>'icon-column:'+index} keyboardShouldPersistTaps="handled" showsHorizontalScrollIndicator={false} contentContainerStyle={s.iconGallery} initialNumToRender={3} maxToRenderPerBatch={3} windowSize={3} removeClippedSubviews renderItem={({item:column})=><View style={s.iconColumn}>{column.map(row=><CosmeticTile compact key={row.id} name={dungeonShopOfferName(language,DUNGEON_PORTRAIT_SKUS[row.id]??"",row.name)} status={profileT(language,row.unlocked?"Available":"LOCKED")} detail={row.group+' · '+row.source} selected={icon===row.id} onPress={()=>setIcon(row.id)}><ProfileIcon id={row.id} classId={character.classId} size={58} allowNormalPreview={profileAnimatedCosmeticsEnabled(state)}/></CosmeticTile>)}</View>} showsVerticalScrollIndicator={false}/>
  </>}
  {tab==='Backgrounds'&&<ScrollView horizontal keyboardShouldPersistTaps="handled" showsHorizontalScrollIndicator={false} contentContainerStyle={s.gallery} showsVerticalScrollIndicator={false}>
   {BASE_PROFILE_BACKGROUNDS.map(item=><CosmeticTile key={item.id} name={item.name} status={profileT(language,"Available")} selected={background===item.id} onPress={()=>setBackground(item.id)}><View style={s.sceneThumb}><RegionArtwork regionId={item.region}/></View></CosmeticTile>)}
   {PROFILE_BACKGROUND_PREVIEWS.filter(item=>profileCosmeticReleased(state,'background',item.id)).map(item=>{const unlocked=canUseProfileCosmetic(state,'background',item.id),source=profileRewardSource(state,'background',item.id);return <CosmeticTile key={item.id} name={item.name} status={unlocked?profileT(language,"Unlocked"):profileT(language,"Event reward")} detail={unlocked?profileT(language,"Owned profile background"):profileSourceText(language,source.label)+' · '+profileSourceText(language,source.detail)} selected={background===item.id} onPress={()=>setBackground(item.id)}><Image source={item.source} style={s.sceneThumb} resizeMode="cover"/></CosmeticTile>})}
  </ScrollView>}
  {tab==='Borders'&&<ScrollView horizontal keyboardShouldPersistTaps="handled" showsHorizontalScrollIndicator={false} contentContainerStyle={s.gallery} showsVerticalScrollIndicator={false}>
   <CosmeticTile name={profileT(language,"No event border")} status={profileT(language,"Available")} selected={!border} onPress={()=>setBorder('')}><View style={[s.sceneThumb,s.blank]}><Text style={s.blankMark}>◇</Text></View></CosmeticTile>
   {[...profileBorderSourceById].filter(([key])=>profileCosmeticReleased(state,'border',key)).map(([key,source])=>{const unlocked=canUseProfileCosmetic(state,'border',key),unlockSource=profileRewardSource(state,'border',key);return <CosmeticTile framed key={key} name={borderName(key)} status={unlocked?profileT(language,"Unlocked"):profileSourceText(language,unlockSource.label)} detail={unlocked?profileT(language,"Owned profile border"):profileSourceText(language,unlockSource.detail)} selected={border===key} onPress={()=>setBorder(key)}><View style={s.sceneThumb}><RegionArtwork regionId="KINGS_ROAD" muted/><ProfileFrameOverlay source={source}/></View></CosmeticTile>})}
  </ScrollView>}
  {tab==='Pets'&&<ScrollView horizontal keyboardShouldPersistTaps="handled" showsHorizontalScrollIndicator={false} contentContainerStyle={s.gallery} showsVerticalScrollIndicator={false}>
   <CosmeticTile name={profileT(language,"No Pet")} status={profileT(language,"Available")} detail={profileT(language,"Show your character without a cosmetic Pet.")} selected={!pet} onPress={()=>setPet('')}><View style={[s.sceneThumb,s.blank]}><Text style={s.blankMark}>{profileT(language,"Solo")}</Text></View></CosmeticTile>
   {petRows.map(row=>{const source=petArtSource(row.id),active=(row.activeBps/100).toFixed(2)+'%',passive=(row.ownedBps/100).toFixed(2)+'%',detail=profileT(language,'{target} · +{passive} owned · +{active} selected',{target:profileText(language,COLLECTIBLE_TARGET_LABELS[row.target]),passive,active});return <CosmeticTile key={row.id} name={row.name} status={profileT(language,row.owned?"Unlocked":"LOCKED")} detail={detail} selected={pet===row.id} onPress={()=>setPet(row.id)}><View style={[s.sceneThumb,s.petThumb]}>{source?<Image source={source} style={s.petImage} resizeMode="contain"/>:<Text style={s.petFallback}>?</Text>}</View></CosmeticTile>})}
   {!petRows.length?<View style={s.emptyPets}><Text style={s.name}>{profileT(language,"No Pets owned yet")}</Text><Text style={s.detail}>{profileT(language,"Unlock Pets through hunts, events, dungeons and other collection sources. They will appear here automatically.")}</Text></View>:null}
  </ScrollView>}
  {tab==='Badges'&&<PlayerBadgeSettings/>}
  <View style={tab==='Name Style'?s.nameStyleSection:s.hiddenSection} pointerEvents={tab==='Name Style'?'auto':'none'}>
   <PlayerNameStyleEditor state={state} draft={nameStyle} onDraftChange={setNameStyle} onSaveNameStyle={applyNameStyle} onInputDirtyChange={setNameInputDirty} resetVersion={nameResetVersion} active={active&&tab==='Name Style'}/>
  </View>
  {tab==='Name Style'||tab==='Badges'?null:tab==='Titles'?<><View style={s.sectionHead}><Text style={s.sectionLabel}>{profileT(language,"CUSTOM TITLE")}</Text><Text style={s.sectionHint}>{profileT(language,"Up to 32 characters")}</Text></View><GameTextInput accessibilityLabel={profileT(language,"Profile title")} value={title} onChangeText={setTitle} maxLength={32} placeholder={profileT(language,"New Adventurer")}/><GameButton title={profileT(language,"Save title")} disabled={title.trim()===(character.profileTitle??'New Adventurer')} onPress={()=>onChange({...state,character:{...character,profileTitle:title.trim()||'New Adventurer'}})}/>
   <View style={s.sectionHead}><Text style={s.sectionLabel}>{profileT(language,"EARNED TITLES")}</Text><Text style={s.sectionHint}>{PROFILE_TITLES.filter(def=>profileTitleUnlocked(state,def.id)).length+rewards.filter(r=>r.kind==='title'&&state.account.unlockedTitleIds?.includes(r.id)).length+journalTitles.length} {profileT(language,'Unlocked')}</Text></View>
   {journalTitles.map(def=><Pressable key={'journal:'+def.id} accessibilityRole="button" accessibilityState={{selected:title===def.name}} accessibilityHint={profileT(language,"Preview this earned Journal title")} onPress={()=>setTitle(def.name)} style={s.titleChoice}><View style={s.titleCopy}><Text style={s.name}>{def.name}</Text><Text style={s.status}>{profileT(language,"Adventurer's Journal · {description}",{description:profileSourceText(language,def.description)})}</Text></View><Text style={s.titleActionOwned}>{profileT(language,"PREVIEW")}</Text></Pressable>)}
   {PROFILE_TITLES.map(def=>{const owned=profileTitleUnlocked(state,def.id),source=profileRewardSource(state,'title',def.id),action=owned?()=>setTitle(def.name):onNavigateSource?()=>onNavigateSource(source.destination):undefined;return <Pressable key={def.id} accessibilityRole="button" disabled={!action} accessibilityState={{selected:title===def.name,disabled:!action}} accessibilityHint={owned?profileT(language,"Preview this earned title"):profileT(language,"Open the unlock source")} onPress={action} style={[s.titleChoice,!owned&&s.locked]}><View style={s.titleCopy}><Text style={s.name}>{def.name}</Text><Text style={s.status}>{owned?profileT(language,"Unlocked · tap to preview"):profileSourceText(language,source.label)+' · '+profileSourceText(language,source.detail)}</Text></View><Text style={[s.titleAction,owned&&s.titleActionOwned]}>{owned?profileT(language,"PREVIEW"):profileT(language,"SOURCE ›")}</Text></Pressable>})}
   {rewards.filter(r=>r.kind==='title').map(reward=>{const owned=state.account.unlockedTitleIds?.includes(reward.id),source=profileRewardSource(state,'title',reward.id),action=owned?()=>setTitle(reward.name):onNavigateSource?()=>onNavigateSource(source.destination):undefined;return <Pressable key={reward.id} accessibilityRole="button" disabled={!action} accessibilityState={{selected:title===reward.name,disabled:!action}} accessibilityHint={owned?profileT(language,"Preview this earned title"):profileT(language,"Open the unlock source")} onPress={action} style={[s.titleChoice,!owned&&s.locked]}><View style={s.titleCopy}><Text style={s.name}>{reward.name}</Text><Text style={s.status}>{owned?profileT(language,"Unlocked · tap to preview"):profileSourceText(language,source.label)+' · '+profileSourceText(language,source.detail)}</Text></View><Text style={[s.titleAction,owned&&s.titleActionOwned]}>{owned?profileT(language,"PREVIEW"):profileT(language,"SOURCE ›")}</Text></Pressable>})}
  </>:<>{selectedSource?<View style={s.sourceCard}><View style={s.flex}><Text style={s.sourceEyebrow}>{profileT(language,"HOW TO UNLOCK")}</Text><Text style={s.sourceTitle}>{profileSourceText(language,selectedSource.label)}</Text><Text style={s.sourceDetail}>{profileSourceText(language,selectedSource.detail)}</Text></View>{onNavigateSource?<View style={s.sourceAction}><GameButton compact title={profileSourceText(language,selectedSource.actionLabel)} tone="secondary" onPress={()=>onNavigateSource(selectedSource.destination)}/></View>:null}</View>:null}<GameButton title={applied?profileT(language,"Currently equipped"):usable?profileText(language,tab==='Icons'?'Apply icon':tab==='Pets'?'Apply Pet':tab==='Borders'?'Apply border':'Apply background'):profileT(language,"Preview only · not unlocked")} disabled={!usable||applied} onPress={apply}/>{!usable&&!selectedSource&&<Text style={s.sub}>{profileT(language,"You can inspect this cosmetic here. Applying it requires an available unlock.")}</Text>}</>}
  {showLoadouts?<SavedLoadoutsPanel state={state} onChange={onChange} onCommand={onCommand}/>:null}
 </Panel>;
}
function makeStyles(C:ThemeColors){return StyleSheet.create({editorHead:{flexDirection:'row',alignItems:'center',gap:8},flex:{flex:1,minWidth:0},eyebrow:{...typography.caption,color:C.accent,fontWeight:'900',letterSpacing:.9},heading:{...typography.title,color:C.text},sub:{...typography.body,color:C.muted,lineHeight:19},previewState:{paddingHorizontal:7,paddingVertical:4,borderWidth:1,borderColor:C.line,borderRadius:99,backgroundColor:C.panel},previewStateOn:{borderColor:C.info,backgroundColor:C.infoSurface},previewStateText:{fontSize:9,color:C.muted,fontWeight:'900',letterSpacing:.6},previewStateTextOn:{color:C.info},sectionHead:{flexWrap:'wrap',flexDirection:'row',alignItems:'center',justifyContent:'space-between',gap:8,marginTop:4},sectionLabel:{...typography.caption,color:C.accent,fontWeight:'900',letterSpacing:.7},sectionHint:{fontSize:9,color:C.muted,fontWeight:'800'},tabs:{gap:4,padding:4,borderWidth:1,borderColor:C.line,borderRadius:radii.md,backgroundColor:C.bg},tab:{minHeight:44,justifyContent:'center',paddingHorizontal:12,borderRadius:radii.sm,position:'relative'},tabOn:{backgroundColor:C.selection},tabText:{...typography.bodyStrong,color:C.muted},selectedText:{color:C.accentSoft},tabIndicator:{position:'absolute',left:10,right:10,bottom:0,height:3,borderTopLeftRadius:3,borderTopRightRadius:3,backgroundColor:C.accent},gallery:{gap:12,paddingVertical:8,paddingRight:8},iconGallery:{gap:8,paddingVertical:8,paddingHorizontal:8,alignItems:'center'},iconColumn:{gap:8},choice:{width:160,minHeight:132,padding:7,gap:8,borderWidth:StyleSheet.hairlineWidth,borderColor:C.line,borderRadius:radii.lg,backgroundColor:C.panel2},choiceCompact:{width:116,height:128,minHeight:128,padding:5,gap:4},choiceOn:{borderWidth:1,borderColor:C.selectionLine,backgroundColor:C.selection},choicePressed:{opacity:.76},artwork:{width:'100%',height:88,borderRadius:radii.md,overflow:'hidden',backgroundColor:C.bg},artworkCompact:{height:62,flexShrink:0},sceneThumb:{width:'100%',height:'100%',overflow:'hidden'},petThumb:{padding:8,backgroundColor:C.bg},petImage:{width:'100%',height:'100%'},statusBadge:{position:'absolute',left:6,bottom:6,maxWidth:'90%',paddingHorizontal:7,paddingVertical:3,borderRadius:99,backgroundColor:C.dark?'rgba(7,17,28,.88)':'rgba(255,255,255,.92)',borderWidth:StyleSheet.hairlineWidth,borderColor:C.line},statusBadgeOn:{borderColor:C.selectionLine,backgroundColor:C.dark?'rgba(18,57,78,.94)':'rgba(228,241,248,.96)'},badgeText:{fontSize:10,lineHeight:13,color:C.muted,fontWeight:'800'},badgeTextOn:{color:C.info},name:{...typography.bodyStrong,color:C.text},compactName:{height:18,lineHeight:18},detail:{...typography.caption,color:C.muted,lineHeight:15},compactDetail:{height:28,lineHeight:14},status:{...typography.caption,color:C.muted},petFallback:{...typography.title,color:C.muted,textAlign:'center',marginTop:28},blank:{justifyContent:'center',alignItems:'center',backgroundColor:C.panel},blankMark:{...typography.bodyStrong,color:C.muted},titleChoice:{minHeight:58,flexDirection:'row',alignItems:'center',gap:8,paddingVertical:8,borderBottomWidth:1,borderColor:C.line},titleCopy:{flex:1,minWidth:0,gap:3},titleAction:{fontSize:9,color:C.accent,fontWeight:'900',letterSpacing:.55},titleActionOwned:{color:C.good},locked:{opacity:.72},sourceCard:{flexDirection:'row',alignItems:'center',gap:8,padding:10,borderWidth:1,borderColor:C.info,borderRadius:radii.md,backgroundColor:C.infoSurface},sourceEyebrow:{fontSize:8,color:C.info,fontWeight:'900',letterSpacing:.75},sourceTitle:{...typography.bodyStrong,color:C.text,marginTop:2},sourceDetail:{...typography.caption,color:C.muted,marginTop:1},sourceAction:{width:112},emptyPets:{width:190,minHeight:132,padding:12,justifyContent:'center',gap:5,borderWidth:1,borderStyle:'dashed',borderColor:C.line,borderRadius:radii.lg,backgroundColor:C.panel},nameStyleSection:{gap:12},hiddenSection:{display:'none'}});}

