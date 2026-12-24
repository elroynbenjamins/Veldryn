import {levelBadge} from '../i18n/unit-labels';
import {contentText} from '../i18n/content-text';
import {useGameLanguage} from '../i18n/GameLanguageProvider';
import {gameErrorText} from '../i18n/game-error-text';
import {gameAlert} from '../core/game-alerts';
import {useSocialText} from '../i18n/social';
import {useEffect,useMemo,useState} from 'react';
import {Pressable,StyleSheet,Text,View} from 'react-native';
import {GuildCrest} from './SocialIdentity';
import {GameTextInput as TextInput} from './GameTextInput';
import {GameButton} from './GameButton';
import {LoadingState} from './LoadingState';
import {Panel} from './Panel';
import {radii,readableAccent,spacing,typography,type ThemeColors} from '../theme/theme';
import {useGameTheme} from '../theme/ThemeContext';
import {guildTagAvailabilityMessage,normalizeGuildTag,type GuildTagAvailability} from '../core/guild-tags';
import {GUILD_NAME_MAX_LENGTH,guildNameError,normalizeGuildName} from '../core/identity-names';
import {onlineConfigured} from '../online/supabase';
import {browseGuilds,createOnlineGuild,guildTagAvailability,requestGuildMembership,type OnlineGuild} from '../online/social';
import {GuildTaggedPlayerName} from './GuildTaggedPlayerName';
import {GUILD_NAME_COLORS,normalizeGuildNameColorId} from '../core/guild-customization';

export function OnlineGuildBrowser(){
 const language=useGameLanguage();
 const st=useSocialText();
 const C=useGameTheme(),s=useMemo(()=>makeStyles(C),[C]);
 const [guilds,setGuilds]=useState<OnlineGuild[]>([]),[busy,setBusy]=useState(false),[loaded,setLoaded]=useState(false),[name,setName]=useState(''),[tag,setTag]=useState(''),[tagStatus,setTagStatus]=useState<GuildTagAvailability|null>(null),[showCreate,setShowCreate]=useState(false),[policy,setPolicy]=useState<'open'|'apply'>('open');
 const load=async()=>{if(!onlineConfigured)return;setBusy(true);try{setGuilds(await browseGuilds());setLoaded(true)}catch(error){gameAlert.alert(st("Guilds"),gameErrorText(language,error,"Unable to load guilds."))}finally{setBusy(false)}};
 useEffect(()=>{void load()},[]);useEffect(()=>setTagStatus(null),[tag]);if(!onlineConfigured)return null;
 const nameIssue=name?guildNameError(name):'';
 const checkTag=async()=>{setBusy(true);try{const result=await guildTagAvailability(tag);setTagStatus(result);return result}catch(error){gameAlert.alert(st("Guild tag"),gameErrorText(language,error,"Unable to check that tag."));return null}finally{setBusy(false)}};
 const join=async(guild:OnlineGuild)=>{if(busy||(typeof guild.member_count==='number'&&guild.member_count>=guild.member_cap))return;setBusy(true);try{const result=await requestGuildMembership(guild.id);gameAlert.alert(contentText(language,result==='joined'?'Guild joined':'Application sent'),contentText(language,result==='joined'?'You joined {name}.':'{name} will review your application.',{name:guild.name}));await load()}catch(error){gameAlert.alert(st("Guilds"),gameErrorText(language,error,"Unable to join guild."))}finally{setBusy(false)}};
 const create=async()=>{setBusy(true);try{const status=tagStatus?.normalizedTag===normalizeGuildTag(tag)?tagStatus:await guildTagAvailability(tag);setTagStatus(status);if(!status.available)throw new Error(guildTagAvailabilityMessage(status));await createOnlineGuild(normalizeGuildName(name),status.normalizedTag!,policy,1);setName('');setTag('');setTagStatus(null);setShowCreate(false);gameAlert.alert(st("Guild created"),st("Your guild tag is permanently reserved and visible with your guild identity."));await load()}catch(error){gameAlert.alert(st("Create guild"),gameErrorText(language,error,"Unable to create guild."))}finally{setBusy(false)}};

 return <Panel>
  <View style={s.header}><View style={s.flex}><Text style={s.eyebrow}>{st("GUILD DIRECTORY")}</Text><Text style={s.title}>{st("Find a Guild")}</Text><Text style={s.sub}>{st("Browse live Guild identities and join policies. Three-letter tags are globally unique.")}</Text></View><View style={s.headerAction}><GameButton compact title={showCreate?st("Close create"):st("Create")} tone="secondary" onPress={()=>setShowCreate(v=>!v)}/></View></View>

  {showCreate?<View style={s.createCard}>
   <View style={s.sectionHead}><Text style={s.section}>{st("CREATE GUILD")}</Text><Text style={s.sectionMeta}>{st("Tag reserved permanently")}</Text></View>
   <TextInput accessibilityLabel={st("New guild name")} value={name} onChangeText={setName} maxLength={GUILD_NAME_MAX_LENGTH} placeholder={st("Guild name")} placeholderTextColor={C.muted} style={s.input}/>
   <Text style={s.helper}>{name.length}/{GUILD_NAME_MAX_LENGTH}</Text>
   {name?<Text style={[s.helper,nameIssue&&s.invalid]}>{contentText(language,nameIssue||'Latin letters, spaces, apostrophes and hyphens only.')}</Text>:null}
   <View style={s.tagRow}><TextInput accessibilityLabel={st("Guild tag")} autoCapitalize="characters" value={tag} onChangeText={value=>setTag(normalizeGuildTag(value).slice(0,3))} maxLength={3} placeholder={st("TAG")} placeholderTextColor={C.muted} style={[s.input,s.tagInput]}/><View style={s.check}><GameButton compact title={st("Check tag")} tone="secondary" disabled={busy||tag.length!==3} onPress={()=>checkTag()}/></View></View>
   <Text style={[s.helper,tagStatus?.available&&s.available,tagStatus&&!tagStatus.available&&s.invalid]}>{contentText(language,tagStatus?guildTagAvailabilityMessage(tagStatus):'Exactly three letters. A claimed tag can never be reused.')}</Text>
   <View style={s.sectionHead}><Text style={s.section}>{st("JOIN POLICY")}</Text><Text style={s.sectionMeta}>{policy==='open'?st("Instant join"):st("Officer review")}</Text></View>
   <View style={s.actions}><PolicyChip label={st("Open")} selected={policy==='open'} disabled={busy} onPress={()=>setPolicy('open')}/><PolicyChip label={st("Applications")} selected={policy==='apply'} disabled={busy} onPress={()=>setPolicy('apply')}/></View>
   <GameButton title={st("Create Guild")} disabled={busy||!!nameIssue||normalizeGuildName(name).length<3||tag.length!==3||!tagStatus?.available} onPress={()=>create()}/>
  </View>:null}

  <View style={s.directoryHead}><Text style={s.section}>{st("AVAILABLE GUILDS")}</Text><View style={s.directoryMeta}><Text style={s.sectionMeta}>{guilds.length} shown</Text><GameButton compact title={busy?st("Loading…"):st("Refresh")} tone="secondary" disabled={busy} onPress={()=>load()}/></View></View>
  {busy&&!loaded?<LoadingState compact/>:null}
  {loaded&&!guilds.length?<View style={s.emptyCard}><Text style={s.emptyTitle}>{st("No online Guilds yet")}</Text><Text style={s.empty}>{st("Create the first Guild, or refresh after other players have founded one.")}</Text></View>:null}
  {guilds.map(guild=>{
   const nameColor=GUILD_NAME_COLORS.find(row=>row.id===normalizeGuildNameColorId(guild.name_color_id))?.color??C.text;
   const full=typeof guild.member_count==='number'&&guild.member_count>=guild.member_cap;
   const policyLabel=full?'FULL':guild.join_policy==='open'?'OPEN':guild.join_policy==='apply'?'APPLICATION':'INVITE ONLY';
   return <View key={guild.id} style={s.guildCard}>
    <GuildCrest size={44} bannerId={guild.banner_id} frameId={guild.profile_frame_id}/>
    <View style={s.copy}>
     <GuildTaggedPlayerName name={guild.name} guildTag={guild.tag} tagColorId={guild.tag_color_id} style={[s.name,{color:readableAccent(C,nameColor)}]}/>
     <View style={s.metaRow}><View style={s.levelPill}><Text style={s.levelText}>{levelBadge(language,guild.level)}</Text></View><View style={[s.policyPill,guild.join_policy==='open'?s.policyOpen:guild.join_policy==='apply'?s.policyApply:s.policyInvite]}><Text style={[s.policyPillText,guild.join_policy==='open'?s.policyOpenText:guild.join_policy==='apply'?s.policyApplyText:s.policyInviteText]}>{policyLabel}</Text></View><Text style={s.meta}>{typeof guild.member_count==='number'?guild.member_count+'/'+guild.member_cap:String(guild.member_cap)+' cap'} · Min Lv. {guild.minimum_level}</Text></View>
     {guild.motto?<Text numberOfLines={1} style={s.motto}>“{guild.motto}”</Text>:null}
    </View>
    <View style={s.joinAction}><GameButton compact title={full?st("Full"):guild.join_policy==='open'?st("Join"):guild.join_policy==='apply'?st("Apply"):st("Invite only")} tone="secondary" disabled={busy||full||guild.join_policy==='invite'} onPress={()=>join(guild)}/></View>
   </View>;
  })}
 </Panel>;
}

function PolicyChip({label,selected,disabled,onPress}:{label:string;selected:boolean;disabled:boolean;onPress:()=>void}){const C=useGameTheme(),s=useMemo(()=>makeStyles(C),[C]);return <Pressable accessibilityRole="button" accessibilityState={{selected,disabled}} disabled={disabled} onPress={onPress} style={({pressed})=>[s.policyChip,selected&&s.policyChipSelected,pressed&&s.pressed,disabled&&s.disabled]}><Text style={[s.policyText,selected&&s.policyTextSelected]}>{selected?'✓ ':''}{label}</Text></Pressable>}

function makeStyles(C:ThemeColors){return StyleSheet.create({
 header:{flexDirection:'row',alignItems:'flex-start',gap:8},flex:{flex:1,minWidth:0},headerAction:{width:92},
 eyebrow:{...typography.caption,color:C.accent,fontWeight:'900'},
 title:{...typography.title,color:C.text},sub:{fontSize:11,lineHeight:14,color:C.muted,marginTop:2},
 createCard:{gap:7,padding:9,borderWidth:1,borderColor:C.line,borderRadius:radii.md,backgroundColor:C.panel2},
 sectionHead:{flexDirection:'row',alignItems:'center',justifyContent:'space-between',gap:8},
 section:{fontSize:11,color:C.accent,fontWeight:'900'},sectionMeta:{fontSize:11,color:C.muted,fontWeight:'800'},
 input:{minHeight:44,borderWidth:1,borderColor:C.line,borderRadius:radii.sm,color:C.text,backgroundColor:C.inputBg,paddingHorizontal:10},
 tagRow:{flexDirection:'row',gap:6,alignItems:'center'},tagInput:{flex:1,fontWeight:'900'},check:{width:94},
 helper:{fontSize:11,lineHeight:14,color:C.muted},invalid:{color:C.bad},available:{color:C.good},
 actions:{flexDirection:'row',gap:6},
 policyChip:{flex:1,minHeight:38,justifyContent:'center',alignItems:'center',borderWidth:1,borderColor:C.line,borderRadius:99,backgroundColor:C.panel},
 policyChipSelected:{borderColor:C.selectionLine,backgroundColor:C.selection},policyText:{fontSize:11,fontWeight:'800',color:C.muted},policyTextSelected:{color:C.text},pressed:{opacity:.72},disabled:{opacity:.45},
 directoryHead:{flexDirection:'row',alignItems:'center',justifyContent:'space-between',gap:8,marginTop:2},directoryMeta:{flexDirection:'row',alignItems:'center',gap:8},
 emptyCard:{minHeight:72,alignItems:'center',justifyContent:'center',gap:3,padding:10,borderWidth:1,borderStyle:'dashed',borderColor:C.line,borderRadius:radii.md,backgroundColor:C.panel2},emptyTitle:{...typography.bodyStrong,color:C.text},empty:{fontSize:11,lineHeight:13,color:C.muted,textAlign:'center'},
 guildCard:{minHeight:70,flexDirection:'row',gap:8,alignItems:'center',paddingVertical:8,borderTopWidth:1,borderColor:C.line},
 copy:{flex:1,minWidth:0},name:{...typography.bodyStrong,color:C.text},
 metaRow:{flexDirection:'row',flexWrap:'wrap',alignItems:'center',gap:4,marginTop:3},meta:{fontSize:11,color:C.muted},
 levelPill:{paddingHorizontal:5,paddingVertical:2,borderWidth:1,borderColor:C.line,borderRadius:99,backgroundColor:C.panel2},levelText:{fontSize:11,color:C.text,fontWeight:'900'},
 policyPill:{paddingHorizontal:5,paddingVertical:2,borderWidth:1,borderRadius:99},policyPillText:{fontSize:11,fontWeight:'900'},
 policyOpen:{borderColor:C.good,backgroundColor:C.goodSurface},policyOpenText:{color:C.good},
 policyApply:{borderColor:C.info,backgroundColor:C.infoSurface},policyApplyText:{color:C.info},
 policyInvite:{borderColor:C.line,backgroundColor:C.panel2},policyInviteText:{color:C.muted},
 motto:{fontSize:11,lineHeight:14,color:C.muted,fontStyle:'italic',marginTop:2},
 joinAction:{width:88},
});}
