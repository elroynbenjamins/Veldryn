import {contentText} from '../i18n/content-text';
import {useGameLanguage} from '../i18n/GameLanguageProvider';
import {gameErrorText} from '../i18n/game-error-text';
import {gameAlert} from '../core/game-alerts';
import {SectionHeadingV2} from './GameUiV2';
import {guildNavigationText} from '../i18n/guild-navigation-ui';
import {useSocialText} from '../i18n/social';
import {memo,useEffect,useMemo,useState,type ReactNode} from 'react';
import {Image,Pressable,StyleSheet,Text,View} from 'react-native';
import {GameButton} from './GameButton';
import {LoadingState} from './LoadingState';
import {GameTextInput} from './GameTextInput';
import {GuildCrest} from './SocialIdentity';
import {GuildIdentitySummary} from './GuildIdentitySummary';
import {GuildBannerArtwork,GuildFrameSwatch} from './GuildHeraldry';
import {guildBannerSourceByKey,guildBorderSourceByKey,guildNameplateSourceByKey} from '../theme/guild-customization-assets';
import {GuildBackgroundPicker} from './GuildBackgroundPicker';
import {Panel} from './Panel';
import {guildCosmeticVisible,isFrostfallGuildCosmetic,normalizeGuildBackgroundId,type GuildBackgroundId,GUILD_BANNERS,GUILD_FRAMES,GUILD_NAMEPLATES,visibleGuildNameColors,guildCosmeticUnlockLabel,isGuildCosmeticUnlocked,normalizeGuildBannerId,normalizeGuildFrameId,normalizeGuildMotto,normalizeGuildNameColorId,normalizeGuildNameplateId,type GuildAppearanceEntitlements,type GuildBannerId,type GuildFrameId,type GuildNameColorId,type GuildNameplateId} from '../core/guild-customization';
import {GUILD_TAG_COLORS,normalizeGuildTag,type GuildTagColorId} from '../core/guild-tags';
import {guildAppearanceEntitlements,guildDetails,myGuild,updateGuildAppearance,updateOnlineGuildTag,type OnlineGuild} from '../online/social';
import {loadOnlineGuildTokenShop} from '../online/guild-token-shop';
import {radii,spacing,typography,type ThemeColors} from '../theme/theme';
import {useGameTheme} from '../theme/ThemeContext';

export function OnlineGuildCustomizationPanel({onDirtyChange,onAppearanceSaved,onSavingChange}:{onDirtyChange?:(dirty:boolean)=>void;onAppearanceSaved?:()=>void;onSavingChange?:(saving:boolean)=>void}={}){
 const language=useGameLanguage();
 const st=useSocialText();
 const C=useGameTheme(),s=useMemo(()=>makeStyles(C),[C]);
 const [guild,setGuild]=useState<OnlineGuild|null>(null),[role,setRole]=useState<'leader'|'officer'|'member'|null>(null),[backgroundId,setBackgroundId]=useState<GuildBackgroundId>('plain'),[bannerId,setBannerId]=useState<GuildBannerId>('world_tree_green'),[frameId,setFrameId]=useState<GuildFrameId>('classic'),[nameColorId,setNameColorId]=useState<GuildNameColorId>('name_ivory'),[nameplateId,setNameplateId]=useState<GuildNameplateId>('classic'),[motto,setMotto]=useState('Stronger together.'),[tag,setTag]=useState(''),[tagColorId,setTagColorId]=useState<GuildTagColorId>('tag_silver'),[entitlements,setEntitlements]=useState<GuildAppearanceEntitlements>({guildLevel:1,bannerGalleryTier:0,pveAchievementIds:[],eventCosmeticIds:[]}),[busy,setBusy]=useState(false),[loaded,setLoaded]=useState(false);
 const [colorEditingAllowed,setColorEditingAllowed]=useState(true);
 const [editor,setEditor]=useState<'banner'|'background'|'frame'|'nameplate'|'colors'|'motto'|'tag'|null>(null);
 const toggleEditor=(id:NonNullable<typeof editor>)=>setEditor(current=>current===id?null:id);
 const editable=role==='leader'||role==='officer';
 const apply=(next:OnlineGuild)=>{setGuild(next);setBackgroundId(normalizeGuildBackgroundId(next.background_id));setBannerId(normalizeGuildBannerId(next.banner_id));setFrameId(normalizeGuildFrameId(next.profile_frame_id));setNameColorId(normalizeGuildNameColorId(next.name_color_id));setNameplateId(normalizeGuildNameplateId(next.nameplate_id));setMotto(normalizeGuildMotto(next.motto));setTag(next.tag??'');setTagColorId(next.tag_color_id??'tag_silver');};
 const load=async()=>{setBusy(true);try{const membership=await myGuild();setRole(membership?.role??null);if(membership){const [details,unlocks,shop]=await Promise.all([guildDetails(membership.guild_id),guildAppearanceEntitlements(),loadOnlineGuildTokenShop().catch(()=>null)]);apply(details);setEntitlements(unlocks);
 const hallColorGateReleased=!!shop?.constructionTemplates.some(template=>template.id==='construction_hall_1'&&template.enabled);
 const hallColorEarned=!!shop?.construction.some(project=>project.templateId==='construction_hall_1'&&project.completed);
 setColorEditingAllowed(!hallColorGateReleased||hallColorEarned);}else setGuild(null);setLoaded(true);}catch(error){gameAlert.alert(st("Guild customization"),gameErrorText(language,error,"Unable to load guild customization."))}finally{setBusy(false)}};
 useEffect(()=>{void load()},[]);
 const save=async()=>{if(!editable||busy||!guild)return;
 const nameplate=GUILD_NAMEPLATES.find(entry=>entry.id===nameplateId);
 if(nameplateId!==normalizeGuildNameplateId(guild.nameplate_id)&&(!nameplate||guild.nameplate_id===undefined||!isGuildCosmeticUnlocked(nameplate.unlock,entitlements)))return;
 if(!colorEditingAllowed&&(nameColorId!==normalizeGuildNameColorId(guild?.name_color_id)||tagColorId!==(guild?.tag_color_id??'tag_silver'))){
  gameAlert.alert(contentText(language,'Guild Hall locked'),contentText(language,'Complete Guild Hall I to change the name or tag color. Only previously unlocked colors can be selected.'));return;
 }
 setBusy(true);try{const cleanMotto=normalizeGuildMotto(motto);const result=await updateGuildAppearance({backgroundId,bannerId,borderId:frameId,nameColorId,tagColorId,nameplateId,motto:cleanMotto});if(result&&guild){const pendingTag=tag;apply({...guild,background_id:result.background_id,banner_id:result.banner_id,profile_frame_id:result.border_id,name_color_id:result.name_color_id,tag_color_id:result.tag_color_id,nameplate_id:result.nameplate_id,motto:result.motto});setTag(pendingTag);onAppearanceSaved?.();}else return;gameAlert.alert(st("Guild updated"),st("Your entitlement-validated guild visuals are now visible across social surfaces."));}catch(error){gameAlert.alert(st("Guild customization"),gameErrorText(language,error,"Unable to save guild customization."))}finally{setBusy(false)}};
 const saveTag=async()=>{if(!editable||busy||normalizeGuildTag(tag)===guild?.tag)return;gameAlert.alert(st("Change guild tag?"),st("The old tag is permanently retired and can never be claimed again."),[{text:st("Cancel"),style:'cancel'},{text:st("Change tag"),style:'destructive',onPress:async()=>{setBusy(true);try{const result=await updateOnlineGuildTag(tag);if(result&&guild){setGuild({...guild,tag:result.tag});setTag(result.tag??'');onAppearanceSaved?.();}else return;gameAlert.alert(st("Guild tag updated"),contentText(language,'[{tag}] is now active.',{tag:result?.tag??normalizeGuildTag(tag)??''}))}catch(error){gameAlert.alert(st("Guild tag"),gameErrorText(language,error,"Unable to change the guild tag."))}finally{setBusy(false)}}}])};
 const appearanceDirty=!!guild&&(backgroundId!==normalizeGuildBackgroundId(guild.background_id)||bannerId!==normalizeGuildBannerId(guild.banner_id)||frameId!==normalizeGuildFrameId(guild.profile_frame_id)||nameColorId!==normalizeGuildNameColorId(guild.name_color_id)||nameplateId!==normalizeGuildNameplateId(guild.nameplate_id)||tagColorId!==(guild.tag_color_id??'tag_silver')||normalizeGuildMotto(motto)!==normalizeGuildMotto(guild.motto));
 const tagDirty=!!guild&&normalizeGuildTag(tag)!==(guild.tag??'');

 useEffect(()=>{onDirtyChange?.(appearanceDirty||tagDirty);},[appearanceDirty,tagDirty,onDirtyChange]);
 useEffect(()=>()=>onDirtyChange?.(false),[onDirtyChange]);
 useEffect(()=>{onSavingChange?.(busy&&loaded)},[busy,loaded,onSavingChange]);
 useEffect(()=>()=>onSavingChange?.(false),[onSavingChange]);
 if(!loaded)return <Panel><SectionHeadingV2 domain="social">{st("Guild customization")}</SectionHeadingV2>{busy?<LoadingState compact/>:<GameButton title={st('Retry')} tone="secondary" onPress={load}/>}</Panel>;
 if(!guild)return <Panel><SectionHeadingV2 domain="social">{st("Guild customization")}</SectionHeadingV2><Text style={s.help}>{st("Join or create a guild before choosing guild visuals.")}</Text></Panel>;
 const colorLocked=!colorEditingAllowed;
 const nameColorCount=visibleGuildNameColors(entitlements).filter(entry=>isGuildCosmeticUnlocked(entry.unlock,entitlements)).length;
 const selectedBanner=GUILD_BANNERS.find(entry=>entry.id===bannerId);
 const selectedNameplate=GUILD_NAMEPLATES.find(entry=>entry.id===nameplateId);
 const selectedFrame=GUILD_FRAMES.find(entry=>entry.id===frameId);
 const constructionArtReady=(!selectedBanner||selectedBanner.unlock.type!=='construction'||guildBannerSourceByKey.has(selectedBanner.assetKey))
  &&(!selectedFrame||selectedFrame.unlock.type!=='construction'||guildBorderSourceByKey.has(selectedFrame.assetKey));
 return <Panel>
  <View style={s.heading}><GuildCrest size={54} bannerId={bannerId} frameId={frameId}/><View style={s.flex}><Text style={s.eyebrow}>{st("GUILD APPEARANCE")}</Text><Text style={s.title}>{guild.name}</Text><Text style={s.help}>{editable?st("Leader / Officer access"):st("Read-only · Leader or Officer required")}</Text></View><View style={[s.saveState,(appearanceDirty||tagDirty)&&s.saveStateDirty]}><Text style={[s.saveStateText,(appearanceDirty||tagDirty)&&s.saveStateTextDirty]}>{(appearanceDirty||tagDirty)?st("UNSAVED"):st("SAVED")}</Text></View></View>
  <GuildIdentitySummary name={guild.name} tag={guild.tag} tagColorId={tagColorId} level={guild.level} backgroundId={backgroundId} bannerId={bannerId} frameId={frameId} nameColorId={nameColorId} nameplateId={nameplateId} motto={normalizeGuildMotto(motto)}/>

  <AppearanceEditor title={st("Banner / emblem")} detail={selectedBanner?contentText(language,selectedBanner.name):undefined} expanded={editor==='banner'} onToggle={()=>toggleEditor('banner')} C={C}>
<BannerGrid selected={bannerId} onSelect={setBannerId} entitlements={entitlements} disabled={!editable||busy}/>

  </AppearanceEditor>
  <AppearanceEditor title={st("Card background")} detail={undefined} expanded={editor==='background'} onToggle={()=>toggleEditor('background')} C={C}>
<GuildBackgroundPicker selected={backgroundId} onSelect={setBackgroundId} entitlements={entitlements} disabled={!editable||busy||guild.background_id===undefined}/>{guild.background_id===undefined?<Text style={s.help}>{st('Backgrounds will be available after the server update.')}</Text>:null}

  </AppearanceEditor>
  <AppearanceEditor title={st("Profile border")} detail={selectedFrame?contentText(language,selectedFrame.name):undefined} expanded={editor==='frame'} onToggle={()=>toggleEditor('frame')} C={C}>
<FrameRow selected={frameId} onSelect={setFrameId} entitlements={entitlements} disabled={!editable||busy}/>

  </AppearanceEditor>
  <AppearanceEditor title={guildNavigationText(language,"Nameplate")} detail={selectedNameplate?guildNavigationText(language,selectedNameplate.id==='classic'?'No Nameplate':'Royal Sapphire'):undefined} expanded={editor==='nameplate'} onToggle={()=>toggleEditor('nameplate')} C={C}>
  {GUILD_NAMEPLATES.map(entry=>{const unlocked=isGuildCosmeticUnlocked(entry.unlock,entitlements),selected=entry.id===nameplateId,source=entry.assetKey?guildNameplateSourceByKey.get(entry.assetKey):undefined;return <Pressable key={entry.id} accessibilityRole="button" accessibilityLabel={guildNavigationText(language,entry.id==='classic'?'No Nameplate':'Royal Sapphire')} accessibilityState={{selected,disabled:!editable||busy||!unlocked||guild.nameplate_id===undefined}} disabled={!editable||busy||!unlocked||guild.nameplate_id===undefined} onPress={()=>setNameplateId(entry.id)} style={[s.option,s.nameplateOption,selected&&s.selected,!unlocked&&s.locked]}><Text style={[s.optionText,{color:entry.accent}]}>{guildNavigationText(language,entry.id==='classic'?'No Nameplate':'Royal Sapphire')}</Text>{source?<Image accessible={false} source={source} resizeMode="contain" style={s.nameplateArtwork}/>:null}<Text style={s.help}>{entry.id==='classic'?contentText(language,guildCosmeticUnlockLabel(entry.unlock)):guildNavigationText(language,'Banner Gallery Tier 4')}</Text></Pressable>})}
  <Text style={s.help}>{guildNavigationText(language,'Nameplate selection is saved; guild names remain plain.')}</Text>
  </AppearanceEditor>
  <AppearanceEditor title={st("Guild name color")+" / "+st("Tag color")} detail={colorLocked?st("Colors locked"):undefined} expanded={editor==='colors'} onToggle={()=>toggleEditor('colors')} C={C}>
  <Text style={s.section}>{st("Tag color")}</Text>
  {colorLocked?<View style={s.lockCard}><Text style={s.lockTitle}>{st("Colors locked")}</Text><Text style={s.lockCopy}>{st("Complete Guild Hall I to change the guild name color and tag color. Your current colors stay as they are.")}</Text></View>:null}
  <TagColorRow selected={tagColorId} onSelect={setTagColorId} entitlements={entitlements} disabled={!editable||busy} colorLocked={colorLocked}/>

  <Text style={s.section}>{st("Guild name color")}</Text>
  {colorLocked?<View style={s.lockCard}><Text style={s.lockTitle}>{st("Colors locked")}</Text><Text style={s.lockCopy}>{st("Complete Guild Hall I to change the guild name color and tag color. Your current colors stay as they are.")}</Text></View>
   :nameColorCount<2?<Text style={s.help}>{st("Your Guild has only unlocked one name color so far. More arrive from events and milestones.")}</Text>
   :<Text style={s.help}>{st("Only colors already unlocked by your Guild are selectable. Construction never awards a color.")}</Text>}
  <NameColorRow selected={nameColorId} onSelect={setNameColorId} entitlements={entitlements} disabled={!editable||busy} colorLocked={colorLocked}/>

  </AppearanceEditor>
  <AppearanceEditor title={st("Guild motto")} detail={normalizeGuildMotto(motto)} expanded={editor==='motto'} onToggle={()=>toggleEditor('motto')} C={C}>
<GameTextInput editable={editable&&!busy} value={motto} onChangeText={value=>setMotto(value.slice(0,80))} maxLength={80} placeholder={st("Stronger together.")} placeholderTextColor={C.muted} style={s.input}/><Text style={s.counter}>{motto.length}/80</Text>

  </AppearanceEditor>
  <AppearanceEditor title={st("GUILD TAG")} detail={tagDirty?st("Change pending"):guild.tag||st("Permanent identity")} expanded={editor==='tag'} onToggle={()=>toggleEditor('tag')} C={C}>
  <View style={s.sectionHead}><Text style={s.section}>{st("GUILD TAG")}</Text><Text style={s.sectionMeta}>{tagDirty?st("Change pending"):st("Permanent identity")}</Text></View><View style={s.warningCard}><Text style={s.warning}>{st("Changing a tag permanently retires the old one. It will never return to the available pool.")}</Text></View><View style={s.tagRow}><GameTextInput editable={editable&&!busy} autoCapitalize="characters" value={tag} onChangeText={value=>setTag(normalizeGuildTag(value).slice(0,3))} maxLength={3} placeholder={st("TAG")} placeholderTextColor={C.muted} style={[s.input,s.tagInput]}/><GameButton title={st("Change tag")} tone="danger" disabled={!editable||busy||tag.length!==3||!tagDirty} onPress={()=>saveTag()}/></View>

  </AppearanceEditor>
  {editable?<GameButton title={busy?st("Saving…"):appearanceDirty?st("Save Guild Appearance"):st("Appearance Saved")} disabled={busy||!appearanceDirty||!constructionArtReady} onPress={()=>save()}/>:null}
 </Panel>;
}
/** One focused editor at a time; the draft identity stays visible above it. */
function AppearanceEditor({title,detail,expanded,onToggle,C,children}:{title:string;detail?:string;expanded:boolean;onToggle:()=>void;C:ThemeColors;children:ReactNode}){
 const s=useMemo(()=>makeStyles(C),[C]);
 return <View style={s.editor}><Pressable accessibilityRole="button" accessibilityLabel={title} accessibilityState={{expanded}} onPress={onToggle} style={s.editorRow}>
  <View style={s.flex}><Text style={s.editorTitle}>{title}</Text>{detail?<Text style={s.help}>{detail}</Text>:null}</View>
  <Text accessible={false} style={s.editorChevron}>{expanded?'▴':'›'}</Text>
 </Pressable>{expanded?<View style={s.editorBody}>{children}</View>:null}</View>;
}
/**
 * The cosmetic lists are memoized on purpose. Each one mounts a dozen pieces of
 * artwork, and before this every keystroke in the motto field and every colour
 * tap re-rendered all of them, which is what made this screen feel slow.
 */
const BannerGrid=memo(function BannerGrid({selected,onSelect,entitlements,disabled}:{selected:GuildBannerId;onSelect:(id:GuildBannerId)=>void;entitlements:GuildAppearanceEntitlements;disabled:boolean}){
 const language=useGameLanguage();
 const st=useSocialText(),C=useGameTheme(),s=useMemo(()=>makeStyles(C),[C]);
 return <View style={s.grid}>{GUILD_BANNERS.filter(entry=>guildCosmeticVisible(entry.id,entitlements)).map(entry=>{
  const unlocked=isGuildCosmeticUnlocked(entry.unlock,entitlements);
  const artworkReady=entry.unlock.type!=='construction'||guildBannerSourceByKey.has(entry.assetKey);
  const selectable=unlocked&&artworkReady;
  return <Pressable key={entry.id} disabled={disabled||!selectable} accessibilityRole="button"
   accessibilityState={{selected:entry.id===selected,disabled:!selectable}}
   onPress={()=>onSelect(entry.id)}
   style={[s.bannerCard,entry.id===selected&&s.selected,!selectable&&s.locked]}>
   <View style={s.bannerArt}><GuildBannerArtwork height={88} bannerId={entry.id}/></View>
   <Text style={s.cardName}>{contentText(language,entry.name)}</Text>
   {isFrostfallGuildCosmetic(entry.id)?<Text style={s.meta}>{contentText(language,guildCosmeticUnlockLabel(entry.unlock))} · {unlocked?st('Available'):st('Locked')}</Text>
    :entry.unlock.type==='construction'?<Text style={s.meta}>{!artworkReady?st('Artwork pending'):unlocked?st('Built by your Guild'):contentText(language,guildCosmeticUnlockLabel(entry.unlock))}</Text>:<Text style={s.meta}>{unlocked?st('Available'):contentText(language,guildCosmeticUnlockLabel(entry.unlock))}</Text>}
  </Pressable>;
 })}</View>;
});

const FrameRow=memo(function FrameRow({selected,onSelect,entitlements,disabled}:{selected:GuildFrameId;onSelect:(id:GuildFrameId)=>void;entitlements:GuildAppearanceEntitlements;disabled:boolean}){
 const language=useGameLanguage();
 const st=useSocialText(),C=useGameTheme(),s=useMemo(()=>makeStyles(C),[C]);
 return <View style={s.row}>{GUILD_FRAMES.filter(entry=>guildCosmeticVisible(entry.id,entitlements)).map(entry=>{
  const unlocked=isGuildCosmeticUnlocked(entry.unlock,entitlements);
  const artworkReady=entry.unlock.type!=='construction'||guildBorderSourceByKey.has(entry.assetKey);
  const selectable=unlocked&&artworkReady;
  return <Pressable key={entry.id} disabled={disabled||!selectable}
   accessibilityRole="button" accessibilityState={{selected:entry.id===selected,disabled:!selectable}}
   onPress={()=>onSelect(entry.id)}
   style={[s.option,entry.id===selected&&{borderColor:entry.accent,backgroundColor:C.selection},!selectable&&s.locked]}>
   <GuildFrameSwatch frameId={entry.id}/><Text style={s.optionText}>{contentText(language,entry.name)}</Text>
   <Text style={s.meta}>{!artworkReady?st('Artwork pending'):unlocked?st("Available")+(isFrostfallGuildCosmetic(entry.id)?' · '+contentText(language,'Frostfall 2026'):''):contentText(language,guildCosmeticUnlockLabel(entry.unlock))}</Text>
  </Pressable>;
 })}</View>;
});

const TagColorRow=memo(function TagColorRow({selected,onSelect,entitlements,disabled,colorLocked}:{selected:GuildTagColorId;onSelect:(id:GuildTagColorId)=>void;entitlements:GuildAppearanceEntitlements;disabled:boolean;colorLocked:boolean}){
 const language=useGameLanguage();
 const st=useSocialText(),C=useGameTheme(),s=useMemo(()=>makeStyles(C),[C]);
 return <View style={s.row}>{GUILD_TAG_COLORS.map(entry=>{
  const unlocked=entry.minimumGuildLevel?entitlements.guildLevel>=entry.minimumGuildLevel
   :entry.achievementId?entitlements.pveAchievementIds.includes(entry.achievementId):true;
  const selectable=unlocked&&!colorLocked;
  return <Pressable key={entry.id} accessibilityRole="button" accessibilityState={{selected:entry.id===selected,disabled:disabled||!selectable}}
   disabled={disabled||!selectable} onPress={()=>onSelect(entry.id)}
   style={[s.option,entry.id===selected&&s.selected,!selectable&&s.locked]}>
   <View style={[s.colorDot,{backgroundColor:entry.color}]}/><Text style={s.optionText}>{contentText(language,entry.name)}</Text>
   <Text style={[s.meta,!selectable&&{color:C.warning}]}>{!unlocked?(entry.minimumGuildLevel?st('Guild Level {level}',{level:entry.minimumGuildLevel}):st("Guild achievement required"))
    :colorLocked?st("Guild Hall I required"):st("Available")}</Text>
  </Pressable>;
 })}</View>;
});

const NameColorRow=memo(function NameColorRow({selected,onSelect,entitlements,disabled,colorLocked}:{selected:GuildNameColorId;onSelect:(id:GuildNameColorId)=>void;entitlements:GuildAppearanceEntitlements;disabled:boolean;colorLocked:boolean}){
 const language=useGameLanguage();
 const st=useSocialText(),C=useGameTheme(),s=useMemo(()=>makeStyles(C),[C]);
 return <View style={s.row}>{visibleGuildNameColors(entitlements).map(entry=>{
  const unlocked=isGuildCosmeticUnlocked(entry.unlock,entitlements);
  const selectable=unlocked&&!colorLocked;
  return <Pressable key={entry.id} accessibilityRole="button" accessibilityState={{selected:entry.id===selected,disabled:disabled||!selectable}}
   disabled={disabled||!selectable} onPress={()=>onSelect(entry.id)}
   style={[s.option,entry.id===selected&&s.selected,!selectable&&s.locked]}>
   <View style={[s.colorDot,{backgroundColor:entry.color}]}/><Text style={s.optionText}>{contentText(language,entry.name)}</Text>
   <Text style={[s.meta,!selectable&&{color:C.warning}]}>{!unlocked?contentText(language,guildCosmeticUnlockLabel(entry.unlock)):colorLocked?st("Guild Hall I required"):st("Available")}</Text>
  </Pressable>;
 })}</View>;
});

function makeStyles(C:ThemeColors){return StyleSheet.create({editor:{borderWidth:1,borderColor:C.line,borderRadius:radii.md,backgroundColor:C.panel2,marginTop:5},editorRow:{minHeight:50,paddingHorizontal:10,paddingVertical:7,flexDirection:'row',alignItems:'center',gap:8},editorTitle:{...typography.body,color:C.text,fontWeight:'800'},editorChevron:{fontSize:19,color:C.accent},editorBody:{paddingHorizontal:10,paddingBottom:10,gap:6},bannerArt:{alignItems:'center'},lockCard:{padding:8,gap:2,borderWidth:1,borderColor:C.warning,borderRadius:radii.sm,backgroundColor:C.warningSurface,marginBottom:6},lockTitle:{...typography.caption,color:C.warning,fontWeight:'900'},lockCopy:{...typography.caption,color:C.muted},heading:{flexDirection:'row',alignItems:'center',gap:spacing.sm},flex:{flex:1,minWidth:0},eyebrow:{...typography.caption,color:C.accent,fontWeight:'900',letterSpacing:.8},title:{...typography.title,color:C.text},help:{...typography.caption,color:C.muted},saveState:{paddingHorizontal:7,paddingVertical:4,borderWidth:1,borderColor:C.good,borderRadius:99,backgroundColor:C.goodSurface},saveStateDirty:{borderColor:C.warning,backgroundColor:C.warningSurface},saveStateText:{fontSize:8,color:C.good,fontWeight:'900',letterSpacing:.6},saveStateTextDirty:{color:C.warning},sectionHead:{flexDirection:'row',alignItems:'center',justifyContent:'space-between',gap:8,marginTop:12},sectionMeta:{fontSize:8.5,color:C.muted,fontWeight:'800'},warningCard:{padding:7,borderWidth:1,borderColor:C.warning,borderRadius:radii.sm,backgroundColor:C.warningSurface,marginBottom:6},warning:{...typography.caption,color:C.warning},meta:{color:C.muted,fontSize:10,marginTop:5},section:{...typography.caption,color:C.accent,fontWeight:'900',letterSpacing:.75,marginTop:12,marginBottom:6},grid:{flexDirection:'row',flexWrap:'wrap',gap:7},bannerCard:{width:'47%',minWidth:88,padding:6,borderWidth:1,borderColor:C.line,borderRadius:radii.md,backgroundColor:C.panel2},selected:{borderColor:C.accent,backgroundColor:'#272417'},locked:{opacity:.42},cardName:{color:C.text,fontSize:10,fontWeight:'800',marginTop:5},row:{flexDirection:'row',flexWrap:'wrap',gap:7},tagRow:{flexDirection:'row',gap:8,alignItems:'flex-start'},tagInput:{flex:1,fontWeight:'900',letterSpacing:3},option:{minWidth:120,flexGrow:1,padding:8,borderWidth:1,borderColor:C.line,borderRadius:radii.md,backgroundColor:C.panel2},nameplateOption:{minHeight:48},nameplateArtwork:{width:'100%',height:32},optionText:{color:C.text,fontSize:11,fontWeight:'800',marginTop:5},colorDot:{width:24,height:24,borderRadius:12,borderWidth:1,borderColor:C.line},input:{minHeight:44,borderWidth:1,borderColor:C.line,borderRadius:radii.md,backgroundColor:C.inputBg,color:C.text,paddingHorizontal:12},counter:{color:C.muted,textAlign:'right',fontSize:10,marginTop:3}});}
