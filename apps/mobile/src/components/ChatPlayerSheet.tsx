import {gameplayAccentV2} from '../theme/gameplay-identity-v2';
import type {AlertButton} from 'react-native';
import {useSocialText} from '../i18n/social';
import {recentScreenText} from '../i18n/recent-screens';
import {profileT} from '../i18n/profile';
import {useGameLanguage} from '../i18n/GameLanguageProvider';
import {sharedText} from '../i18n/shared';
import {useContext,useEffect,useLayoutEffect,useMemo,useRef,useState} from 'react';
import {ActiveProfileCharacterContext} from './ActiveProfileCharacterContext';
import {combatPowerRating} from '../core/combat-power';
import {ActivityIndicator,Pressable,ScrollView,StyleSheet,Text,View,useWindowDimensions} from 'react-native';
import {
 cancelFriendRequest,friendRelationshipState,removeFriend,respondFriendRequest,sendFriendRequest,setPlayerBlocked,
 sendPartyInvitation,sendGuildInvitation,socialInviteCapabilities,reportSocialPlayer,
 type FriendRelationship,type SocialInviteCapabilities,type SocialReportReason,
} from '../online/social';
import {publicPlayerProfileV43,type PublicPlayerProfileV43} from '../online/profile-extension-v43';
import {coopClient} from '../online/coop-client';
import {refreshChatFeedsAfterBlock} from '../online/useChatFeed';
import {radii,spacing,typography,type ThemeColors} from '../theme/theme';
import {useGameTheme} from '../theme/ThemeContext';
import {profileShowcaseArt} from '../theme/profile-showcase-art';
import {ProfileShowcaseSection} from './ProfileShowcaseSection';
import {ProfileEquippedGearShowcase} from './ProfileEquippedGearShowcase';
import {ProfileFavoriteHighlights} from './ProfileFavoriteHighlights';
import {GameButton} from './GameButton';
import {CompactPlayerIdentity} from './CompactPlayerIdentity';
import {formatProfileRecordValue,profileAchievementLabel,profileCollectionLabel,profileRecordLabel} from '../core/profile-presentation';
import {PublicProfileScene} from './PublicProfileScene';
import {ProfileAccountSince} from './ProfileAccountSince';
import {ProfileCharacterSelector} from './ProfileCharacterSelector';
import {ACCOUNT_SOCIAL_IDENTITY_RELEASED} from '../online/social-identity-client-gate';
import {useAuthSession} from '../online/AuthSessionProvider';
import {profileAchievementPrestige,profileCollectionPrestige,profileRecordPrestige} from '../core/profile-prestige';
import {friendRelationshipActionPresentation} from '../core/social-identity';
import {GameModalHeader,GameModalSurface} from './GameModalSurface';

// Supabase PostgREST errors are often plain objects rather than Error instances.
function socialErrorMessage(error:unknown,fallback:string):string{
 return error!==null&&typeof error==='object'&&'message' in error&&typeof error.message==='string'&&error.message.trim()?error.message:fallback;
}

export type ChatPlayerIdentity={player_badges?:import('../core/player-badges').PlayerBadgeIdentity;id?:string;message_id?:string;account_id:string;sender_name:string;guild_tag?:string|null;guild_tag_color_id?:string|null;relationship?:FriendRelationship};

type ChatPlayerSheetProps={
 message:ChatPlayerIdentity|null;onClose:()=>void;onBlocked:(accountId:string)=>void;reduceMotion?:boolean;
 onRelationshipChanged?:(accountId:string,relationship:FriendRelationship)=>void;
};
/** A new viewer/target/message owns a fresh native sheet. In-flight requests
 * from the previous identity cannot populate its profile or action state. */
export function ChatPlayerSheet(props:ChatPlayerSheetProps){
 const {session}=useAuthSession(),message=props.message;
 if(!message)return null;
 const key=JSON.stringify([session?.user.id,message.account_id,message.id,message.message_id]);
 return <ChatPlayerSheetContent key={key} {...props}/>;
}
function ChatPlayerSheetContent({
 message,onClose,onBlocked,onRelationshipChanged,reduceMotion=false,
}:ChatPlayerSheetProps){
 const st=useSocialText(),language=useGameLanguage();
 const C=useGameTheme(),s=useMemo(()=>makeStyles(C),[C]),{width,fontScale}=useWindowDimensions(),stackActions=width<360||fontScale>=1.25;
 const {session}=useAuthSession();
 const activeCharacter=useContext(ActiveProfileCharacterContext);
 const profileRequest=useRef(0);
 const [profileRetry,setProfileRetry]=useState(0);
 const [profile,setProfile]=useState<PublicPlayerProfileV43|null>(null),[combatPower,setCombatPower]=useState<number|undefined>(undefined),[loading,setLoading]=useState(false),[busy,setBusy]=useState(false),[unavailable,setUnavailable]=useState(false),[loadError,setLoadError]=useState('');
 const [featuredCharacterId,setFeaturedCharacterId]=useState(''),[heroLoading,setHeroLoading]=useState(false),[heroError,setHeroError]=useState('');
 const [relationship,setRelationship]=useState<{relationship:FriendRelationship;requestId?:string}>({relationship:'none'}),[relationshipLoading,setRelationshipLoading]=useState(false),[relationshipError,setRelationshipError]=useState('');
 const [inviteCapabilities,setInviteCapabilities]=useState<SocialInviteCapabilities|null>(null),[inviteLoading,setInviteLoading]=useState(false),[inviteError,setInviteError]=useState('');

 // Keep all confirmations and feedback in this native modal. Opening a second
 // root-level native Modal while the profile sheet is visible is unreliable on iOS.
 type ProfileDialog={scope:string;title:string;message?:string;buttons:AlertButton[]};
 const scope=JSON.stringify([session?.user.id,message?.account_id,message?.id,message?.message_id]);
 const scopeRef=useRef(scope);scopeRef.current=scope;
 const mounted=useRef(true),actionLock=useRef(false),heroLock=useRef(false);
 useLayoutEffect(()=>{mounted.current=true;return()=>{mounted.current=false;profileRequest.current++;};},[]);
 const currentScope=()=>mounted.current&&scopeRef.current===scope;
 function beginAction(){if(!currentScope()||actionLock.current)return false;actionLock.current=true;setBusy(true);return true;}
 function endAction(){actionLock.current=false;if(currentScope())setBusy(false);}
 const [pendingDialog,setPendingDialog]=useState<ProfileDialog|null>(null);
 const dialogRef=useRef<ProfileDialog|null>(null);
 const dialog=pendingDialog?.scope===scope?pendingDialog:null;
 useEffect(()=>{dialogRef.current=null;setPendingDialog(null)},[scope]);
 function showAlert(title:string,message?:string,buttons?:AlertButton[]){
  if(!currentScope())return;
  const next={scope,title,message,buttons:buttons?.length?buttons:[{text:sharedText(language,'OK')}]};
  dialogRef.current=next;setPendingDialog(next);
 }
 function dismissDialog(){dialogRef.current=null;setPendingDialog(null);}
 function pressDialog(current:ProfileDialog,index:number){
  if(!currentScope()||actionLock.current||dialogRef.current!==current||scopeRef.current!==current.scope)return;
  const button=current.buttons[index];if(!button)return;
  dismissDialog();button.onPress?.();
 }
 function closeSheet(){if(actionLock.current)return;if(dialog){dismissDialog();return;}onClose();}

 const isSelf=!!session?.user.id&&!!message&&message.account_id===session.user.id;
 // A self inspection follows gameplay; other viewers still land on the public featured hero.
 const selfCharacterId=isSelf&&ACCOUNT_SOCIAL_IDENTITY_RELEASED?activeCharacter?.id:undefined;
 const setRelationshipAndNotify=(next:{relationship:FriendRelationship;requestId?:string})=>{if(!currentScope())return;setRelationship(next);if(message)onRelationshipChanged?.(message.account_id,next.relationship);};
 function loadProfile(){setProfileRetry(previous=>previous+1);}
 async function chooseCharacter(characterId:string){
  if(!currentScope()||!message||!profile||heroLock.current||characterId===profile.character.id)return;
  heroLock.current=true;
  const account=message.account_id,request=++profileRequest.current;
  setHeroLoading(true);setHeroError('');
  try{
   const next=await publicPlayerProfileV43(account,characterId);
   if(profileRequest.current!==request)return;
   if(next?.accountId===account&&next.character.id===characterId)setProfile(next);
   else setHeroError('Character profile is unavailable.');
  }catch{
   if(profileRequest.current===request)setHeroError('Unable to load this character profile.');
  }finally{
   if(profileRequest.current===request&&currentScope()){heroLock.current=false;setHeroLoading(false);}
  }
 }
 async function loadRelationship(){
  if(!message||isSelf){setRelationship({relationship:'none'});setRelationshipError('');return;}
  if(!currentScope())return;
  setRelationshipLoading(true);setRelationshipError('');
  try{setRelationshipAndNotify(await friendRelationshipState(message.account_id))}
  catch(error){if(currentScope()){setRelationship({relationship:message.relationship??'none'});setRelationshipError(socialErrorMessage(error,st("Friend status could not refresh.")))}}
  finally{if(currentScope())setRelationshipLoading(false)}
 }
 async function loadInviteCapabilities(){
  if(!message||isSelf){setInviteCapabilities(null);setInviteError('');return;}
  if(!currentScope())return;
  setInviteLoading(true);setInviteError('');
  try{const next=await socialInviteCapabilities(message.account_id);if(currentScope())setInviteCapabilities(next)}
  catch(error){if(currentScope()){setInviteCapabilities(null);setInviteError(socialErrorMessage(error,st("Invitation actions are unavailable.")))}}
  finally{if(currentScope())setInviteLoading(false)}
 }
 useEffect(()=>{
  const request=++profileRequest.current;
  heroLock.current=false;setHeroLoading(false);setHeroError('');setProfile(null);setFeaturedCharacterId('');setCombatPower(undefined);setUnavailable(false);setLoadError('');
  if(!message){setLoading(false);return;}
  const account=message.account_id;
  setLoading(true);
  void (async()=>{
   try{
    const row=await publicPlayerProfileV43(account,selfCharacterId);
    if(profileRequest.current!==request)return;
    if(row&&(row.accountId!==account||(selfCharacterId&&row.character.id!==selfCharacterId)))throw new Error(st("Unable to load this player profile."));
    setProfile(row);setUnavailable(!row);setFeaturedCharacterId(row?.character.id??'');
    if(row){
     if(selfCharacterId){
      // The account-level power endpoint scores the featured hero, not the
      // explicitly requested hero. Use the matching local gameplay snapshot.
      const state=activeCharacter?.stateRef.current;
      if(state?.character?.id===selfCharacterId)setCombatPower(combatPowerRating(state).total);
     }else{
      const power=await coopClient.profilePower(account).catch(()=>null);
      if(profileRequest.current===request)setCombatPower(power?.combatPower);
     }
    }
   }catch(error){
    if(profileRequest.current===request){setProfile(null);setLoadError(socialErrorMessage(error,st("Unable to load this player profile.")));}
   }finally{
    if(profileRequest.current===request)setLoading(false);
   }
  })();
  return()=>{profileRequest.current++;};
 },[message?.id,message?.account_id,session?.user.id,selfCharacterId,profileRetry]);

 useEffect(()=>{
  let active=true;
  if(!message){setRelationship({relationship:'none'});setRelationshipError('');setInviteCapabilities(null);setInviteError('');return;}
  if(message.account_id===session?.user.id){setRelationship({relationship:'none'});setRelationshipError('');setInviteCapabilities(null);setInviteError('');}
  else{
   setRelationshipLoading(true);setRelationshipError('');
   void friendRelationshipState(message.account_id).then(next=>{if(active&&currentScope()){setRelationship(next);onRelationshipChanged?.(message.account_id,next.relationship)}}).catch(error=>{if(active&&currentScope()){setRelationship({relationship:message.relationship??'none'});setRelationshipError(socialErrorMessage(error,st("Friend status could not refresh.")))}}).finally(()=>{if(active&&currentScope())setRelationshipLoading(false)});
   setInviteLoading(true);setInviteError('');
   void socialInviteCapabilities(message.account_id).then(next=>{if(active&&currentScope())setInviteCapabilities(next)}).catch(error=>{if(active&&currentScope()){setInviteCapabilities(null);setInviteError(socialErrorMessage(error,st("Invitation actions are unavailable.")))}}).finally(()=>{if(active&&currentScope())setInviteLoading(false)});
  }
  return()=>{active=false};
 },[message?.id,message?.account_id,session?.user.id]);

 if(!message)return null;
 const target=message;

 async function runRelationship(action:()=>Promise<void>){if(!beginAction())return;try{await action()}catch(error){showAlert(st("Friends"),socialErrorMessage(error,st("Unable to update this friendship.")))}finally{endAction()}}
 async function addFriend(){await runRelationship(async()=>{const result=await sendFriendRequest(target.account_id);if(result==='sent'||result==='already_pending')setRelationshipAndNotify({relationship:'outgoing_pending'});else if(result==='already_friends')setRelationshipAndNotify({relationship:'friend'});else await loadRelationship();});}
 function confirmRemoveFriend(){showAlert(st('Remove {name}?',{name:target.sender_name}),st("They will be removed from your Friends list. You can send a new request later."),[{text:st("Cancel"),style:'cancel'},{text:st("Remove friend"),style:'destructive',onPress:()=>void runRelationship(async()=>{await removeFriend(target.account_id);setRelationshipAndNotify({relationship:'none'});})}]);}
 async function cancelRequest(){if(!relationship.requestId){await loadRelationship();return;}await runRelationship(async()=>{await cancelFriendRequest(relationship.requestId!);setRelationshipAndNotify({relationship:'none'});});}
 async function acceptRequest(){if(!relationship.requestId){await loadRelationship();return;}await runRelationship(async()=>{await respondFriendRequest(relationship.requestId!,true);setRelationshipAndNotify({relationship:'friend'});});}
 async function declineRequest(){if(!relationship.requestId){await loadRelationship();return;}await runRelationship(async()=>{await respondFriendRequest(relationship.requestId!,false);setRelationshipAndNotify({relationship:'none'});});}
 function confirmBlock(){showAlert(st('Block {name}?',{name:target.sender_name}),st("Their messages will be hidden and they will be removed from your social lists."),[{text:st("Cancel"),style:'cancel'},{text:st("Block"),style:'destructive',onPress:async()=>{if(!beginAction())return;try{await setPlayerBlocked(target.account_id,true);refreshChatFeedsAfterBlock(session?.user.id??'',target.account_id,true);if(currentScope()){setRelationshipAndNotify({relationship:'none'});onBlocked(target.account_id);onClose();}}catch(error){showAlert(st("Block player"),socialErrorMessage(error,st("Unable to block player.")));}finally{endAction()}}}]);}
 async function submitReport(reason:SocialReportReason){if(!beginAction())return;try{const result=await reportSocialPlayer(target.account_id,reason,reason==='harassment_spam'?target.message_id:undefined);showAlert(st("Report player"),result==='already_reported'?st("You already submitted this report recently."):st("Report submitted for review. Blocking is separate and remains your choice."))}catch(error){showAlert(st("Report player"),socialErrorMessage(error,st("Unable to submit this report.")))}finally{endAction()}}
 function reportPlayer(){showAlert(st('Report {name}',{name:target.sender_name}),st("Choose what needs review."),[{text:st("Cancel"),style:'cancel'},{text:st("Name / profile"),onPress:()=>void submitReport('identity')},{text:st("Harassment / spam"),style:'destructive',onPress:()=>void submitReport('harassment_spam')}]);}
 async function inviteToParty(){if(!beginAction())return;try{const result=await sendPartyInvitation(target.account_id);showAlert(st("Party invitation"),result.status==='already_pending'?st("A Party invitation is already pending."):st("Party invitation sent for 24 hours."));await loadInviteCapabilities()}catch(error){showAlert(st("Party invitation"),socialErrorMessage(error,st("Unable to send Party invitation.")))}finally{endAction()}}
 async function inviteToGuild(){if(!beginAction())return;try{const result=await sendGuildInvitation(target.account_id);showAlert(st("Guild invitation"),result.status==='already_pending'?st("A Guild invitation is already pending."):st("Guild invitation sent for 24 hours."));await loadInviteCapabilities()}catch(error){showAlert(st("Guild invitation"),socialErrorMessage(error,st("Unable to send Guild invitation.")))}finally{endAction()}}

 const achievementEntries=profile?.achievementShowcaseIds.map(id=>{const prestige=profileAchievementPrestige(id);return {key:id,label:profileAchievementLabel(id),prestige:prestige.tone,badge:prestige.badge}})??[];
 const recordPrestige=profileRecordPrestige();
 const recordEntries=profile?.recordShowcaseIds.map(id=>{const record=profile.recordEntries?.[id];return {key:id,label:profileRecordLabel(id),value:record?formatProfileRecordValue(id,record.value):'—',meta:record?.contextLabel,prestige:recordPrestige.tone,badge:recordPrestige.badge}})??[];
 const collectionEntries=profile?.collectionShowcase.map(ref=>{const prestige=profileCollectionPrestige(ref);return {key:ref.kind+':'+ref.id,label:profileCollectionLabel(ref),meta:ref.kind.replace(/_/g,' '),art:profileShowcaseArt(ref),artMode:ref.kind==='background'?'cover' as const:'contain' as const,prestige:prestige.tone,badge:prestige.badge}})??[];
 const relationshipPresentation=friendRelationshipActionPresentation(relationship.relationship);
 const partyInviteHint=inviteCapabilities?.party.reason==='leader_required'?st('Only your Party leader can invite other players.'):inviteCapabilities?.party.reason==='target_in_party'?st('This player already belongs to another Party.'):null;
 const showInviteActions=!!inviteCapabilities&&(inviteCapabilities.party.available||inviteCapabilities.party.pending||inviteCapabilities.guild.available||inviteCapabilities.guild.pending||!!partyInviteHint);
 const socialActions=isSelf?<View style={s.selfNotice}><Text style={s.selfNoticeLabel}>{st("THIS IS YOUR PROFILE")}</Text><Text style={s.selfNoticeText}>{st("Edit your biography, favorites, privacy and showcases from Account → Profile.")}</Text></View>:<View style={s.actionArea}>
  <View style={s.actionHead}><Text style={s.hint}>{st("PLAYER ACTIONS")}</Text><View style={[s.relationshipPill,relationshipPresentation.tone==='friend'&&s.relationshipFriend]}>{relationshipLoading?<ActivityIndicator size="small" color={gameplayAccentV2(C,'social')}/>:<Text style={[s.relationshipText,relationshipPresentation.tone==='friend'&&s.relationshipFriendText]}>{relationshipPresentation.status}</Text>}</View></View>
  {relationshipError?<Text style={s.relationshipError}>{st("Friend status could not refresh; showing the last known state.")}</Text>:null}
  <View style={[s.actions,stackActions&&s.actionsStack]}>
   {relationship.relationship==='none'?<View style={[s.primaryAction,stackActions&&s.actionStack]}><GameButton title={st("Add friend")} disabled={busy||relationshipLoading} onPress={()=>addFriend()}/></View>:null}
   {relationship.relationship==='friend'?<View style={[s.primaryAction,stackActions&&s.actionStack]}><GameButton title={st("Remove friend")} tone="secondary" disabled={busy||relationshipLoading} onPress={confirmRemoveFriend}/></View>:null}
   {relationship.relationship==='outgoing_pending'?<View style={[s.primaryAction,stackActions&&s.actionStack]}><GameButton title={relationship.requestId?st("Cancel request"):st("Refresh request")} tone="secondary" disabled={busy||relationshipLoading} onPress={()=>cancelRequest()}/></View>:null}
   {relationship.relationship==='incoming_pending'?<><View style={[s.primaryAction,stackActions&&s.actionStack]}><GameButton title={relationship.requestId?st("Accept request"):st("Refresh request")} disabled={busy||relationshipLoading} onPress={()=>acceptRequest()}/></View><View style={[s.secondaryAction,stackActions&&s.actionStack]}><GameButton title={st("Decline")} tone="secondary" disabled={busy||relationshipLoading||!relationship.requestId} onPress={()=>declineRequest()}/></View></>:null}
   <Pressable accessibilityRole="button" disabled={busy} onPress={confirmBlock} style={({pressed})=>[s.blockButton,stackActions&&s.actionStack,(pressed||busy)&&s.pressed]}><Text style={s.blockText}>{st("Block")}</Text></Pressable>
   <Pressable accessibilityRole="button" disabled={busy} onPress={reportPlayer} style={({pressed})=>[s.reportButton,stackActions&&s.actionStack,(pressed||busy)&&s.pressed]}><Text style={s.reportText}>{st("Report")}</Text></Pressable>
  </View>
  {showInviteActions?<><View style={s.inviteHead}><Text style={s.hint}>{st("DIRECT INVITATIONS")}</Text>{inviteLoading?<ActivityIndicator size="small" color={gameplayAccentV2(C,'social')}/>:null}</View><View style={[s.actions,stackActions&&s.actionsStack]}>
   {inviteCapabilities?.party.available?<View style={[s.primaryAction,stackActions&&s.actionStack]}><GameButton title={st("Invite to Party")} tone="secondary" disabled={busy||inviteLoading} onPress={()=>inviteToParty()}/></View>:inviteCapabilities?.party.pending?<View style={[s.primaryAction,stackActions&&s.actionStack]}><GameButton title={st("Party invite sent")} tone="secondary" disabled onPress={()=>{}}/></View>:null}
   {inviteCapabilities?.guild.available?<View style={[s.primaryAction,stackActions&&s.actionStack]}><GameButton title={st("Invite to Guild")} tone="secondary" disabled={busy||inviteLoading} onPress={()=>inviteToGuild()}/></View>:inviteCapabilities?.guild.pending?<View style={[s.primaryAction,stackActions&&s.actionStack]}><GameButton title={st("Guild invite sent")} tone="secondary" disabled onPress={()=>{}}/></View>:null}
  </View>{partyInviteHint?<Text style={s.inviteError}>{partyInviteHint}</Text>:null}</>:inviteError?<Text style={s.inviteError}>{st("Direct invitations are temporarily unavailable.")}</Text>:null}
 </View>;

 return <GameModalSurface visible presentation="sheet" reduceMotion={reduceMotion} onClose={closeSheet} dismissOnBackdrop={!busy} backdropLabel="Close player profile" surfaceStyle={s.sheet}>
  <GameModalHeader domain="social" eyebrow={st("PLAYER PROFILE")} title={dialog?.title??profile?.displayName??target.sender_name} onClose={closeSheet} closeDisabled={busy}/>
  {dialog?<View accessibilityViewIsModal style={s.dialogBody}>
   {dialog.message?<Text style={s.dialogMessage}>{dialog.message}</Text>:null}
   <View style={s.dialogActions}>{dialog.buttons.map((button,index)=><GameButton key={index} title={button.text??sharedText(language,'OK')} tone={button.style==='destructive'?'danger':button.style==='cancel'?'secondary':'primary'} onPress={()=>pressDialog(dialog,index)}/>)}</View>
  </View>:<ScrollView style={s.scrollView} showsVerticalScrollIndicator={false} contentContainerStyle={s.scroll} showsHorizontalScrollIndicator={false}>
    {loading?<View style={s.limitedCard}><CompactPlayerIdentity accountId={message.account_id} badges={message.player_badges} name={message.sender_name} guildTag={message.guild_tag} guildTagColorId={message.guild_tag_color_id} status={st("LOADING PROFILE")}/><ActivityIndicator color={C.accent}/></View>:profile?.accountId===message.account_id?<><PublicProfileScene profile={{...profile,combatPower:profile.character.id===featuredCharacterId?combatPower:undefined}}/>
    <ProfileAccountSince day={profile.accountCreatedDay}/>
    {ACCOUNT_SOCIAL_IDENTITY_RELEASED?<ProfileCharacterSelector choices={profile.characterChoices} selectedId={profile.character.id}
     onSelect={id=>void chooseCharacter(id)} disabled={heroLoading||busy}/>:null}
    {heroLoading?<ActivityIndicator color={C.accent}/>:null}
    {heroError?<Text accessibilityRole="alert" style={s.inviteError}>{heroError}</Text>:null}
    {socialActions}
    {profile.bio?<View style={s.bioCard}><Text style={s.bioLabel}>{st("PROFILE BIO")}</Text><Text style={s.bio}>{profile.bio}</Text></View>:null}
    {(profile.favoriteSkillId||profile.favoriteCompanionId)?<ProfileFavoriteHighlights favoriteSkillId={profile.favoriteSkillId} favoriteCompanionId={profile.favoriteCompanionId}/>:null}
    {profile.equippedGear?<ProfileEquippedGearShowcase key={profile.accountId+':'+profile.character.id} gear={profile.equippedGear} reduceMotion={reduceMotion}/>:null}
    <ProfileShowcaseSection title={profileT(language,'Achievement showcase')} entries={achievementEntries} emptyLabel="No achievement selected"/>
    <ProfileShowcaseSection title={profileT(language,'Personal records')} entries={recordEntries} emptyLabel="No record selected"/>
    <ProfileShowcaseSection title={profileT(language,'Collection showcase')} entries={collectionEntries} emptyLabel="No collectible selected"/>
   </>:<View style={s.limitedCard}><CompactPlayerIdentity accountId={message.account_id} badges={message.player_badges} name={message.sender_name} guildTag={message.guild_tag} guildTagColorId={message.guild_tag_color_id} status={recentScreenText(language,loadError?'Profile unavailable':'Limited profile')}/><View style={s.limitedCopy}><Text style={s.privateTitle}>{loadError?st("Public profile could not load"):unavailable?st("Full profile unavailable"):st("No published profile")}</Text><Text style={s.limitedText}>{loadError?st("The profile service did not respond successfully. The player identity and social actions below are still available."):st("This player may use Private or Guild visibility, may not have published a social profile yet, or may be hidden by a relationship rule.")}</Text></View>{loadError?<GameButton title={st("Retry profile")} tone="secondary" onPress={()=>loadProfile()}/>:null}</View>}
   {!profile&&socialActions}
  </ScrollView>}
 </GameModalSurface>;
}

function makeStyles(C:ThemeColors){return StyleSheet.create({
 dialogBody:{gap:16,paddingVertical:16},dialogMessage:{...typography.body,color:C.text,lineHeight:22},dialogActions:{gap:8},
 sheet:{maxWidth:640,maxHeight:'92%',backgroundColor:C.panel,borderColor:C.line},scrollView:{maxHeight:'100%'},scroll:{gap:spacing.md,paddingBottom:spacing.md},
 limitedCard:{gap:10,padding:spacing.md,borderWidth:1,borderColor:C.line,borderRadius:radii.md,backgroundColor:C.panel2},limitedCopy:{gap:3},limitedText:{...typography.body,color:C.muted,lineHeight:20},privateTitle:{...typography.title,color:C.text},
 bioCard:{gap:3,padding:10,borderWidth:1,borderColor:C.line,borderRadius:radii.md,backgroundColor:C.panel2},bioLabel:{fontSize:11,color:C.accent,fontWeight:'900'},bio:{...typography.body,color:C.text,lineHeight:20},
 selfNotice:{gap:2,marginTop:spacing.sm,padding:spacing.sm,borderWidth:1,borderColor:gameplayAccentV2(C,'social'),borderRadius:radii.md,backgroundColor:C.panelRaised},selfNoticeLabel:{...typography.caption,color:gameplayAccentV2(C,'social'),fontWeight:'900'},selfNoticeText:{...typography.caption,color:C.muted},
 actionArea:{gap:6,marginTop:spacing.sm},actionHead:{minHeight:28,flexDirection:'row',alignItems:'center',justifyContent:'space-between',gap:8},inviteHead:{minHeight:24,flexDirection:'row',alignItems:'center',justifyContent:'space-between',gap:8,marginTop:2},inviteError:{fontSize:11,lineHeight:12,color:C.muted},hint:{...typography.caption,color:C.muted,textTransform:'uppercase'},relationshipPill:{minHeight:24,minWidth:82,alignItems:'center',justifyContent:'center',paddingHorizontal:7,paddingVertical:3,borderWidth:1,borderColor:C.line,borderRadius:99,backgroundColor:C.panel2},relationshipFriend:{borderColor:C.good,backgroundColor:C.goodSurface},relationshipText:{fontSize:11,color:C.muted,fontWeight:'900'},relationshipFriendText:{color:C.good},relationshipError:{fontSize:11,lineHeight:12,color:C.warning},
 actions:{flexDirection:'row',flexWrap:'wrap',gap:6},actionsStack:{flexDirection:'column'},primaryAction:{flex:1,minWidth:124},secondaryAction:{minWidth:92},actionStack:{flex:0,width:'100%',minWidth:0},blockButton:{minWidth:76,minHeight:44,alignItems:'center',justifyContent:'center',paddingHorizontal:10,borderRadius:radii.md,backgroundColor:C.panel2,borderWidth:StyleSheet.hairlineWidth,borderColor:C.line},blockText:{...typography.bodyStrong,color:C.bad},reportButton:{minWidth:76,minHeight:44,alignItems:'center',justifyContent:'center',paddingHorizontal:10,borderRadius:radii.md,backgroundColor:C.panel2,borderWidth:StyleSheet.hairlineWidth,borderColor:C.line},reportText:{...typography.bodyStrong,color:C.warning},pressed:{opacity:.62},
});}
