import {contentText} from '../i18n/content-text';
import {profileT,profileText,profileBadge,profileRecordValue} from '../i18n/profile';
import {gameplayAccentV2} from '../theme/gameplay-identity-v2';
import {useGameLanguage} from '../i18n/GameLanguageProvider';
import {socialIdentityT} from '../i18n/social-identity';
import {useCallback,useEffect,useMemo,useRef,useState} from 'react';
import {ActivityIndicator,ScrollView,StyleSheet,Text,View} from 'react-native';
import {Panel} from '../components/Panel';
import {SectionHeadingV2,StatStripV2,StatusDotV2} from '../components/GameUiV2';
import {recentScreenText} from '../i18n/recent-screens';
import {labelCaseV2} from '../ui/label-case';
import {GameButton} from '../components/GameButton';
import {ProfileScenePreview} from '../components/ProfileScenePreview';
import {PublicProfileScene} from '../components/PublicProfileScene';
import {ProfileAccountSince,accountCreationDayFromSession} from '../components/ProfileAccountSince';
import {ProfileCharacterSelector} from '../components/ProfileCharacterSelector';
import {ACCOUNT_SOCIAL_IDENTITY_RELEASED} from '../online/social-identity-client-gate';
import {ProfileShowcaseSection} from '../components/ProfileShowcaseSection';
import {ProfileFavoriteHighlights} from '../components/ProfileFavoriteHighlights';
import {ProfileEquippedGearShowcase} from '../components/ProfileEquippedGearShowcase';
import {localProfileGear} from '../core/profile-equipped-gear';
import {MasteryHallPanel} from '../components/MasteryHallPanel';
import type {GameState} from '../core/types';
import {JOURNAL_ACHIEVEMENTS_V42} from '../core/adventurers-journal-v42';
import {
 localProfileSummary,profileAchievementLabel,profileAchievementShowcase,
 profileCollectionLabel,profileCollectionShowcase,profileRecordLabel,profileRecordShowcase,
} from '../core/profile-presentation';
import {useAuthSession} from '../online/AuthSessionProvider';
import {onlineConfigured} from '../online/supabase';
import {publicPlayerProfileV43,type PublicPlayerProfileV43} from '../online/profile-extension-v43';
import {radii,spacing,typography,equipmentTheme,type ThemeColors} from '../theme/theme';
import {useGameTheme} from '../theme/ThemeContext';
import {profileShowcaseArt} from '../theme/profile-showcase-art';
import {profileAchievementPrestige,profileCollectionPrestige,profileMasteryPrestige,profileRecordPrestige} from '../core/profile-prestige';
import {professionMasteryActionDefinition,professionMasteryMasteredRecords,skillIdentity} from '../core/profession-mastery-presentation';

const label=(value?:string)=>value?value.replace(/[_:-]+/g,' ').replace(/\b\w/g,letter=>letter.toUpperCase()):'Default';

type ProfileDestination='Customize'|'Collections'|'Rankings'|'MasteryHall';

export function ProfileScreen({state,onNavigate}:{state:GameState;onNavigate?:(destination:ProfileDestination)=>void}){
 const language=useGameLanguage();
 const C=useGameTheme(),equipmentColors=equipmentTheme(C),s=useMemo(()=>makeStyles(C),[C]);
 const c=state.character,account=state.account,{session}=useAuthSession();
 const [publicSelf,setPublicSelf]=useState<PublicPlayerProfileV43|null>(null),[loadingPublic,setLoadingPublic]=useState(false),[publicError,setPublicError]=useState('');
 const profileRequest=useRef(0);
 const summary=useMemo(()=>localProfileSummary(state),[state]);
 const refreshPublic=useCallback(async()=>{
  const version=++profileRequest.current,accountId=session?.user.id;
  if(!onlineConfigured||!accountId){setPublicSelf(null);setPublicError('');return;}
  setPublicSelf(null);setLoadingPublic(true);setPublicError('');
  try{
   const profile=await publicPlayerProfileV43(accountId);
   if(profileRequest.current===version)setPublicSelf(profile);
  }catch{
   if(profileRequest.current===version){setPublicSelf(null);setPublicError('Online profile could not refresh');}
  }finally{
   if(profileRequest.current===version)setLoadingPublic(false);
  }
 },[session?.user.id]);
 useEffect(()=>{void refreshPublic();return()=>{profileRequest.current++}},[refreshPublic]);
 const selectPublicHero=useCallback(async(characterId:string)=>{
  if(!session||!publicSelf||publicSelf.character.id===characterId)return;
  const version=++profileRequest.current;
  setLoadingPublic(true);setPublicError('');
  try{
   const chosen=await publicPlayerProfileV43(session.user.id,characterId);
   if(profileRequest.current!==version)return;
   if(chosen)setPublicSelf(chosen);
   else setPublicError('This character profile is unavailable.');
  }catch{
   if(profileRequest.current===version)setPublicError('Unable to load character profile.');
  }finally{
   if(profileRequest.current===version)setLoadingPublic(false);
  }
 },[session?.user.id,publicSelf]);
 if(!c)return <ScrollView contentContainerStyle={s.root} showsVerticalScrollIndicator={false} showsHorizontalScrollIndicator={false}><Text style={s.heading}>{profileT(language,"Profile")}</Text><Panel><Text style={s.copy}>{profileT(language,"Create a character to build your profile.")}</Text></Panel></ScrollView>;

 const achievementIds=profileAchievementShowcase(state,publicSelf),recordIds=profileRecordShowcase(state,publicSelf),collectionRefs=profileCollectionShowcase(state,publicSelf),masteryIds=publicSelf?publicSelf.masteryShowcaseActionIds??[]:professionMasteryMasteredRecords(state).slice(0,3).map(row=>row.actionId);
 const achievementEntries=achievementIds.map(id=>{const def=JOURNAL_ACHIEVEMENTS_V42.find(row=>row.id===id),prestige=profileAchievementPrestige(id);return {key:id,label:contentText(language,profileAchievementLabel(id)),meta:def?profileText(language,label(def.category)):profileT(language,'Achievement'),prestige:prestige.tone,badge:profileBadge(language,prestige.badge)}});
 const recordPrestige=profileRecordPrestige();
 const recordEntries=recordIds.map(id=>{const record=publicSelf?.recordEntries?.[id]??state.account.journalState?.records?.[id];return {key:id,label:profileText(language,profileRecordLabel(id)),value:record?profileRecordValue(language,id,record.value):'—',meta:record?.contextLabel,prestige:recordPrestige.tone,badge:profileBadge(language,recordPrestige.badge)}});
 const collectionEntries=collectionRefs.map(ref=>{const prestige=profileCollectionPrestige(ref);return {key:ref.kind+':'+ref.id,label:contentText(language,profileCollectionLabel(ref)),meta:profileText(language,label(ref.kind)),art:profileShowcaseArt(ref),artMode:ref.kind==='background'?'cover' as const:'contain' as const,prestige:prestige.tone,badge:profileBadge(language,prestige.badge)}});
 const masteryPrestige=profileMasteryPrestige(),masteryEntries=masteryIds.flatMap(id=>{const row=professionMasteryActionDefinition(id);return row?[{key:id,label:contentText(language,row.name),value:'R50',meta:profileText(language,skillIdentity(row.skillId).label)+' · '+profileT(language,'Account mastery'),prestige:masteryPrestige.tone,badge:profileBadge(language,masteryPrestige.badge)}]:[]});
 // Self-profile should reflect live equipment changes without waiting for a public
 // profile refetch. Only fall back to the server for a character not loaded locally.
 const selectedProfileCharacterId=publicSelf?.character.id??c.id;
 const selectedLocally=selectedProfileCharacterId===c.id||(state.otherCharacters??[]).some(row=>row.character.id===selectedProfileCharacterId);
 const displayedGear=selectedLocally?localProfileGear(state,selectedProfileCharacterId):publicSelf?.equippedGear??[];
 const favoriteSkillId=publicSelf?publicSelf.favoriteSkillId??undefined:summary.highestSkill?.skillId;
 const profileHero=selectedProfileCharacterId===c.id?c:(state.otherCharacters??[]).find(row=>row.character.id===selectedProfileCharacterId)?.character;
 const favoriteCompanionId=publicSelf?publicSelf.favoriteCompanionId??undefined:profileHero?.equippedCombatCompanionId??state.account.unlockedCombatCompanionIds?.[0];
 const online=!!publicSelf,background=c.profileBackgroundId??'asterfall-night',profileStateLabel=publicError?labelCaseV2(profileT(language,"SYNC ISSUE"),language):publicSelf?.visibility==='public'?recentScreenText(language,'Public profile'):publicSelf?.visibility==='guild'?labelCaseV2(profileT(language,"GUILD PROFILE"),language):publicSelf?.visibility==='private'?recentScreenText(language,'Private profile'):recentScreenText(language,'Local profile');
 const bioGuidance=onlineConfigured&&session?(session.user.is_anonymous?profileT(language,"Link this guest account before publishing biography and showcase changes."):profileT(language,"Add a short biography from Customize Profile to tell other players about your character or play style.")):profileT(language,"This local profile is fully usable on-device. Sign in when you want to publish social profile details.");

 return <ScrollView contentContainerStyle={s.root} showsVerticalScrollIndicator={false} showsHorizontalScrollIndicator={false}>
  <View style={s.profilePresentation}>
   <View style={s.presentationHeader}>
    <View style={s.headingRow}><View style={s.flex}><Text accessibilityRole="header" style={s.presentationTitle}>{profileT(language,"Profile")}</Text><View style={s.visibilityRow}>{loadingPublic?<ActivityIndicator color={C.accent}/>:<StatusDotV2 label={profileStateLabel} color={publicError?C.warning:online?C.good:C.muted}/>}</View></View><GameButton compact tone="secondary" title={profileT(language,"Customize")} onPress={()=>onNavigate?.('Customize')}/></View>
    {publicSelf?<Text style={s.socialLabel}>{socialIdentityT(language,'Social name')} · {publicSelf.displayName}</Text>:null}
   </View>
   {publicSelf?<PublicProfileScene profile={publicSelf} showGuild={false} active/>:<ProfileScenePreview state={state} backgroundId={background} active/>}
   <ProfileAccountSince day={(publicSelf?.accountId===session?.user.id?publicSelf?.accountCreatedDay:null)??accountCreationDayFromSession(session?.user.created_at)}/>
  </View>
  {publicSelf&&ACCOUNT_SOCIAL_IDENTITY_RELEASED?<ProfileCharacterSelector choices={publicSelf.characterChoices} selectedId={publicSelf.character.id} onSelect={id=>void selectPublicHero(id)} disabled={loadingPublic}/>:null}
  {publicError?<View accessibilityRole="alert" style={s.syncCard}><View style={s.flex}><Text style={s.syncTitle}>{profileT(language,"Online profile could not refresh")}</Text><Text style={s.syncText}>{profileT(language,"Your local identity is still shown safely. Retry to refresh privacy and showcase selections.")}</Text></View><View style={s.syncButton}><GameButton compact title={profileT(language,"Retry")} tone="secondary" onPress={()=>refreshPublic()}/></View></View>:null}

  <Panel>
   <View style={s.aboutRow}>
    <View style={s.flex}><SectionHeadingV2 domain="social">{labelCaseV2(profileT(language,"ABOUT"),language)}</SectionHeadingV2>{publicSelf?.bio?<Text style={s.bio}>{publicSelf.bio}</Text>:<Text style={s.copy}>{bioGuidance}</Text>}</View>
   </View>
   <View style={s.quickActions}>
    <View style={s.action}><GameButton compact title={profileT(language,"Collections")} tone="secondary" onPress={()=>onNavigate?.('Collections')}/></View>
    <View style={s.action}><GameButton compact title={profileT(language,"Rankings")} tone="secondary" onPress={()=>onNavigate?.('Rankings')}/></View>
   </View>
  </Panel>

  <View style={s.snapshot}>
   <SectionHeadingV2 domain="social" summary={profileT(language,"Account + active character")}>{labelCaseV2(profileT(language,"CAREER SNAPSHOT"),language)}</SectionHeadingV2>
   <StatStripV2 domain="social" items={[
    {label:recentScreenText(language,'Kills'),value:summary.totalKills.toLocaleString(language)},
    {label:labelCaseV2(profileT(language,"BOSSES"),language),value:summary.bossesDefeated.toLocaleString(language)},
    {label:labelCaseV2(profileT(language,"SKILL LEVELS"),language),value:summary.combinedSkillLevels.toLocaleString(language)},
    {label:labelCaseV2(profileT(language,"COMPANIONS"),language),value:String(summary.companionOwned)},
    {label:labelCaseV2(profileT(language,"ACHIEVEMENTS"),language),value:String(summary.achievementCount)},
    {label:labelCaseV2(profileT(language,"COLLECTIBLES"),language),value:String(summary.collectionOwned)},
   ]}/>
  </View>

  <MasteryHallPanel state={state} onOpen={()=>onNavigate?.('MasteryHall')}/>

  <View style={s.highlights}>
   <SectionHeadingV2 domain="social" summary={profileT(language,"Showcased by player")}>{labelCaseV2(profileT(language,"FAVORITES"),language)}</SectionHeadingV2>
   <ProfileFavoriteHighlights favoriteSkillId={favoriteSkillId} favoriteSkillDetail={!publicSelf&&summary.highestSkill&&favoriteSkillId===summary.highestSkill.skillId?profileT(language,'Highest current skill · Lv. {level}',{level:summary.highestSkill.level}):favoriteSkillId?profileT(language,'Showcased by player'):undefined} favoriteCompanionId={favoriteCompanionId}/>
  </View>

  <ProfileEquippedGearShowcase key={publicSelf?publicSelf.accountId+':'+publicSelf.character.id:c.id} gear={displayedGear} reduceMotion={state.settings.reduceMotion}/>
  <ProfileShowcaseSection title={profileT(language,"Achievement showcase")} entries={achievementEntries} emptyLabel={profileText(language,"Choose an earned achievement")}/>
  <ProfileShowcaseSection title={profileT(language,"Personal records")} entries={recordEntries} emptyLabel={profileText(language,"Choose a personal record")}/>
  <ProfileShowcaseSection title={profileT(language,"Collection showcase")} entries={collectionEntries} emptyLabel={profileText(language,"Choose a collectible")}/>
  <ProfileShowcaseSection title={profileT(language,"Mastery showcase")} entries={masteryEntries} emptyLabel={profileText(language,"Master a profession action at R50")} subtitle={profileText(language,"Selected R50 profession records")}/>
 </ScrollView>;
}


function makeStyles(C:ThemeColors){const equipmentColors=equipmentTheme(C);return StyleSheet.create({
 root:{padding:spacing.md,gap:10,paddingBottom:104},
 profilePresentation:{borderWidth:1,borderColor:C.line,borderRadius:12,backgroundColor:C.panel,overflow:'hidden'},presentationHeader:{padding:8,gap:3},presentationTitle:{...typography.hero,color:gameplayAccentV2(C,'social')},visibilityRow:{flexDirection:'row',alignItems:'center',flexWrap:'wrap'},headingRow:{flexWrap:'wrap',flexDirection:'row',alignItems:'center',gap:spacing.sm},flex:{flex:1,minWidth:0},
 kicker:{...typography.caption,color:equipmentColors.goldSoft,fontWeight:'900'},
 heading:{...typography.hero,color:C.text},
 socialLabel:{...typography.caption,color:C.muted,fontWeight:'800'},
 syncCard:{minHeight:54,flexDirection:'row',alignItems:'center',gap:8,padding:spacing.sm,borderWidth:1,borderColor:C.warning,borderRadius:radii.md,backgroundColor:C.warningSurface},syncTitle:{...typography.bodyStrong,color:C.warning},syncText:{...typography.caption,color:C.muted},syncButton:{width:82},
 aboutRow:{flexDirection:'row',alignItems:'center',gap:spacing.sm},copy:{...typography.body,color:C.muted,lineHeight:19},bio:{...typography.body,color:C.text,lineHeight:20},
 quickActions:{flexDirection:'row',flexWrap:'wrap',gap:5,marginTop:8},customizeAction:{flex:1.2,minWidth:94},action:{flex:1,minWidth:88},
 snapshot:{gap:6,padding:9,borderWidth:1,borderColor:C.line,borderRadius:radii.md,backgroundColor:C.panel},
 highlights:{gap:6},
});}
