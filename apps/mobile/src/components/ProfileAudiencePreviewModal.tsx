import {profileT,profileText} from '../i18n/profile';
import {useGameLanguage} from '../i18n/GameLanguageProvider';
import {useEffect,useMemo,useState} from 'react';
import {Pressable,ScrollView,StyleSheet,Text,View,useWindowDimensions} from 'react-native';
import type {GameState} from '../core/types';
import {profileAudienceCanView,type ProfilePreviewAudience} from '../core/profile-customization';
import {profileAchievementLabel,profileCollectionLabel,profileRecordLabel} from '../core/profile-presentation';
import {professionMasteryActionDefinition,skillIdentity} from '../core/profession-mastery-presentation';
import {COMBAT_COMPANIONS} from '../content/combat-companions';
import type {ProfileExtensionSelfV43,PublicPlayerProfileV43} from '../online/profile-extension-v43';
import {radii,spacing,typography,type ThemeColors} from '../theme/theme';
import {useGameTheme} from '../theme/ThemeContext';
import {GameModalHeader,GameModalSurface} from './GameModalSurface';
import {PublicProfileScene} from './PublicProfileScene';
import {useCosmeticScrollVisibility} from './ProfileCosmeticMotion';
import {ProfileEquippedGearShowcase} from './ProfileEquippedGearShowcase';
import {localProfileGear} from '../core/profile-equipped-gear';
import {effectivePlayerNameStyle} from '../core/player-name-style';
import {useSelfProfileGuild} from '../online/useSelfProfileGuild';
import {usePlayerBadges} from '../online/PlayerBadgeProvider';
import {profileAnimatedCosmeticsEnabled,profileCosmeticsTester,normalAnimatedCollectionVisible,normalAnimatedOwnedVisible} from '../core/profile-cosmetic-access';
import {useAuthSession} from '../online/AuthSessionProvider';
import {useUltraLuxeCollectionProjection} from '../online/useUltraLuxeCollectionProjection';
import {useUltraLuxeNameSelection} from '../online/useUltraLuxeNameSelection';
import {sixLuxeNamesEnabled} from '../online/ultra-luxe-name-readback';
import {candidateAppearanceHint,verifiedLocalLuxeAppearance} from '../core/ultra-luxe-owned-wardrobe';
import {ownedUltraLuxeTitles} from '../core/ultra-luxe-titles';

const audienceRows:ReadonlyArray<{id:ProfilePreviewAudience;label:string;detail:string}>=[
 {id:'public',label:'Public viewer',detail:'Signed-in player outside your guild'},
 {id:'guild',label:'Guild member',detail:'A member of your current guild'},
 {id:'self',label:'You',detail:'Your own profile view'},
];

const visibilityLabel={public:'Public',guild:'Guild only',private:'Private'} as const;
const words=(value?:string|null)=>value?value.replace(/[_:-]+/g,' ').replace(/\b\w/g,c=>c.toUpperCase()):'Not selected';

export function ProfileAudiencePreviewModal({visible,state,identityDraft,onClose}:{visible:boolean;state:GameState;identityDraft:ProfileExtensionSelfV43|null;onClose:()=>void}){
 const cosmeticViewport=useCosmeticScrollVisibility();
 const guild=useSelfProfileGuild(state,visible),badges=usePlayerBadges();
 const language=useGameLanguage();
 const C=useGameTheme(),s=useMemo(()=>makeStyles(C),[C]),{width,fontScale}=useWindowDimensions(),stackLayout=width<400||fontScale>=1.2;
 const [audience,setAudience]=useState<ProfilePreviewAudience>('public');
 useEffect(()=>{if(visible)setAudience(identityDraft?'public':'self')},[visible,!!identityDraft]);
 const characters=[...(state.character?[state.character]:[]),...(state.otherCharacters??[]).map(row=>row.character)];
 const selectedId=identityDraft?.selectedCharacterId??state.character?.id;
 const character=characters.find(row=>row.id===selectedId)??state.character;
 const accountId=useAuthSession().session?.user.id??'';
 const raw={background:character?.profileBackgroundId,border:character?.profileBorderId,pet:character?.selectedCosmeticPetId,displayedBadges:[]};
 const projection=useUltraLuxeCollectionProjection(visible&&candidateAppearanceHint(raw),sixLuxeNamesEnabled);
 const hasPrivateTitle=ownedUltraLuxeTitles(state).length>0||sixLuxeNamesEnabled&&!!state.account.unlockedTitleIds?.some(id=>id.startsWith('ascendant-'));
 const privateName=useUltraLuxeNameSelection(visible&&hasPrivateTitle).style;
 if(!character)return null;
 const luxe=verifiedLocalLuxeAppearance({...state,character},{accountId,characterId:character.id},projection,raw,character.profileTitle??'',sixLuxeNamesEnabled);
 const visibility=identityDraft?.visibility??'private';
 const canView=profileAudienceCanView(visibility,audience);
 const profile:PublicPlayerProfileV43={
  guild,
  accountId:identityDraft?.accountId??'preview',
  displayName:character.name,
  visibility,
  nameStyle:privateName??effectivePlayerNameStyle(state),
  playerBadges:badges.identity,
  character:{id:character.id,name:character.name,classId:character.classId,level:character.level,bodyPresentation:character.bodyPresentation??'male',profileIconId:normalAnimatedOwnedVisible(state,'icon',character.profileIconId??'')?character.profileIconId??'':''},
  title:character.profileTitle??'New Adventurer',
  ...luxe,
  ultraLuxeTitleId:luxe.ultraLuxeTitleId??ownedUltraLuxeTitles(state).find(row=>row.name===character.profileTitle)?.id,
  cosmeticsPreview:profileCosmeticsTester(state),
  backgroundId:normalAnimatedOwnedVisible(state,'background',luxe.backgroundId??'')?luxe.backgroundId:'asterfall-night',
  borderId:normalAnimatedOwnedVisible(state,'border',luxe.borderId??'')?luxe.borderId:null,
  effectId:normalAnimatedOwnedVisible(state,'effect',character.profileEffectId??'')?character.profileEffectId??null:null,
  bio:identityDraft?.bio??'',
  favoriteSkillId:identityDraft?.favoriteSkillId??null,
  favoriteCompanionId:identityDraft?.favoriteCompanionId??null,
  achievementShowcaseIds:identityDraft?.achievementShowcaseIds??[],
  collectionShowcase:identityDraft?.collectionShowcase??[],
  recordShowcaseIds:identityDraft?.recordShowcaseIds??[],
  masteryShowcaseActionIds:identityDraft?.masteryShowcaseActionIds??[],
  revision:identityDraft?.revision??0,
 };
 const companion=profile.favoriteCompanionId?COMBAT_COMPANIONS.find(row=>row.id===profile.favoriteCompanionId)?.name:undefined;
 const achievements=profile.achievementShowcaseIds.map(profileAchievementLabel);
 const records=profile.recordShowcaseIds.map(id=>profileText(language,profileRecordLabel(id)));
 const collections=profile.collectionShowcase.filter(normalAnimatedCollectionVisible).map(profileCollectionLabel);
 const masteries=profile.masteryShowcaseActionIds.flatMap(id=>{const row=professionMasteryActionDefinition(id);return row?[row.name+' · '+profileText(language,skillIdentity(row.skillId).label)]:[]});
 const hiddenReason=visibility==='private'
  ?'Private profiles are visible only to you.'
  :visibility==='guild'&&audience==='public'
   ?'Guild-only profiles are hidden from players outside your guild.'
   :'This viewer cannot open the profile with the current privacy setting.';
 return <GameModalSurface visible={visible} reduceMotion={state.settings.reduceMotion} onClose={onClose} backdropLabel={profileT(language,"Close profile preview")} surfaceStyle={s.sheet}>
    <GameModalHeader eyebrow={profileT(language,"AUDIENCE PREVIEW")} title={profileT(language,"As other players see you")} onClose={onClose} trailing={<View style={[s.visibilityPill,!identityDraft&&s.localPill]}><Text style={[s.visibilityText,!identityDraft&&s.localText]}>{identityDraft?profileText(language,visibilityLabel[visibility]).toUpperCase():profileT(language,"LOCAL ONLY")}</Text></View>}/>
    <Text style={s.copy}>{profileT(language,"Switch audiences to test profile visibility. This preview never publishes or saves changes.")}</Text>
    <View accessibilityRole="tablist" style={[s.audiences,stackLayout&&s.audiencesStack]}>{audienceRows.map(row=><Pressable key={row.id} accessibilityRole="tab" accessibilityLabel={profileText(language,row.label)} accessibilityHint={profileText(language,row.detail)} accessibilityState={{selected:audience===row.id}} onPress={()=>setAudience(row.id)} style={({pressed})=>[s.audience,stackLayout&&s.audienceStack,audience===row.id&&s.audienceOn,pressed&&s.pressed]}><Text numberOfLines={2} style={[s.audienceLabel,audience===row.id&&s.audienceLabelOn]}>{profileText(language,row.label)}</Text><Text numberOfLines={3} style={s.audienceDetail}>{profileText(language,row.detail)}</Text></Pressable>)}</View>
    <ScrollView onLayout={cosmeticViewport.onViewportLayout} onScroll={cosmeticViewport.onScroll} scrollEventThrottle={64} showsVerticalScrollIndicator={false} contentContainerStyle={s.scroll} showsHorizontalScrollIndicator={false}>
     {!canView?<View style={s.hiddenCard}><Text style={s.hiddenMark}>◇</Text><Text style={s.hiddenTitle}>{profileT(language,"Profile hidden from this viewer")}</Text><Text style={s.hiddenCopy}>{profileText(language,hiddenReason)}</Text></View>:<>
      <View onLayout={cosmeticViewport.onSceneLayout}><PublicProfileScene cosmeticsActive={visible&&cosmeticViewport.visible} profile={profile} reduceMotion={state.settings.reduceMotion} allowUnreleasedCosmetics={profileAnimatedCosmeticsEnabled(state)}/></View>
      {profile.bio?<View style={s.bioCard}><Text style={s.section}>{profileT(language,"BIOGRAPHY")}</Text><Text style={s.bio}>{profile.bio}</Text></View>:<View style={s.bioCard}><Text style={s.section}>{profileT(language,"BIOGRAPHY")}</Text><Text style={s.muted}>{profileT(language,"No biography selected.")}</Text></View>}
      <ProfileEquippedGearShowcase key={character.id} gear={localProfileGear(state,character.id)} reduceMotion={state.settings.reduceMotion}/>
      <View style={s.card}>
       <Text style={s.section}>{profileT(language,"PROFILE HIGHLIGHTS")}</Text>
       <PreviewRow stack={stackLayout} label={profileT(language,"Favorite skill")} value={profileText(language,words(profile.favoriteSkillId))}/>
       <PreviewRow stack={stackLayout} label={profileT(language,"Favorite companion")} value={companion??profileText(language,"Not selected")}/>
       <PreviewRow stack={stackLayout} label={profileT(language,"Achievements")} value={achievements.length?achievements.join(' · '):profileText(language,"No featured achievements")}/>
       <PreviewRow stack={stackLayout} label={profileT(language,"Personal records")} value={records.length?records.join(' · '):profileText(language,"No featured records")}/>
       <PreviewRow stack={stackLayout} label={profileT(language,"Collection")} value={collections.length?collections.join(' · '):profileText(language,"No featured collectibles")}/>
       <PreviewRow stack={stackLayout} label={profileT(language,"Mastery")} value={masteries.length?masteries.join(' · '):profileText(language,"No featured R50 masteries")}/>
      </View>
      {identityDraft?.worldFeedOptOut?<View style={s.feedNote}><Text style={s.feedNoteTitle}>{profileT(language,"WORLD MILESTONES HIDDEN")}</Text><Text style={s.copy}>{profileT(language,"Your profile remains viewable to the selected audience, but your recent milestone cards stay out of the World feed.")}</Text></View>:null}
      <Text style={s.footnote}>{profileT(language,"Guild tag and guild-name styling come from your live guild identity and are not changed by this preview.")}</Text>
     </>}
    </ScrollView>
 </GameModalSurface>;
}

function PreviewRow({label,value,stack=false}:{label:string;value:string;stack?:boolean}){
 const language=useGameLanguage();
 const C=useGameTheme(),s=useMemo(()=>makeStyles(C),[C]);
 return <View accessible accessibilityLabel={`${label}: ${value}`} style={[s.row,stack&&s.rowStack]}><Text style={[s.rowLabel,stack&&s.rowLabelStack]}>{label}</Text><Text numberOfLines={stack?6:3} style={[s.rowValue,stack&&s.rowValueStack]}>{value}</Text></View>;
}

function makeStyles(C:ThemeColors){return StyleSheet.create({
 sheet:{maxHeight:'94%',paddingHorizontal:spacing.lg},
 flex:{flex:1,minWidth:0},
 copy:{...typography.caption,color:C.muted,lineHeight:17},
 visibilityPill:{paddingHorizontal:8,paddingVertical:5,borderWidth:1,borderColor:C.info,borderRadius:99,backgroundColor:C.infoSurface},
 visibilityText:{fontSize:8,color:C.info,fontWeight:'900',letterSpacing:.65},
 localPill:{borderColor:C.line,backgroundColor:C.panel2},
 localText:{color:C.muted},
 audiences:{flexDirection:'row',gap:5,padding:4,borderWidth:1,borderColor:C.line,borderRadius:radii.lg,backgroundColor:C.panel},audiencesStack:{flexDirection:'column'},
 audience:{flex:1,minHeight:58,justifyContent:'center',paddingHorizontal:7,paddingVertical:6,borderWidth:1,borderColor:'transparent',borderRadius:radii.md},audienceStack:{flex:0,width:'100%',minHeight:52},
 audienceOn:{borderColor:C.selectionLine,backgroundColor:C.selection},
 audienceLabel:{fontSize:10,color:C.muted,fontWeight:'900'},
 audienceLabelOn:{color:C.text},
 audienceDetail:{fontSize:7.5,lineHeight:10,color:C.muted,marginTop:2},
 pressed:{opacity:.68},
 scroll:{gap:spacing.sm,paddingBottom:spacing.md},
 hiddenCard:{minHeight:220,alignItems:'center',justifyContent:'center',gap:7,padding:spacing.lg,borderWidth:1,borderColor:C.line,borderRadius:radii.lg,backgroundColor:C.panel},
 hiddenMark:{fontSize:34,color:C.disabled,fontWeight:'900'},
 hiddenTitle:{...typography.title,color:C.text,textAlign:'center'},
 hiddenCopy:{...typography.body,color:C.muted,textAlign:'center',lineHeight:20},
 bioCard:{gap:5,padding:10,borderWidth:1,borderColor:C.line,borderRadius:radii.md,backgroundColor:C.panel2},
 section:{...typography.caption,color:C.accent,fontWeight:'900',letterSpacing:.8},
 bio:{...typography.body,color:C.text,lineHeight:20},
 muted:{...typography.body,color:C.muted},
 card:{padding:10,borderWidth:1,borderColor:C.line,borderRadius:radii.md,backgroundColor:C.panel2},
 row:{minHeight:38,flexDirection:'row',alignItems:'center',gap:8,borderTopWidth:StyleSheet.hairlineWidth,borderTopColor:C.line},rowStack:{alignItems:'stretch',flexDirection:'column',gap:3,paddingVertical:7},
 rowLabel:{width:110,...typography.caption,color:C.muted},rowLabelStack:{width:'100%'},
 rowValue:{flex:1,...typography.bodyStrong,color:C.text,textAlign:'right'},rowValueStack:{flex:0,width:'100%',textAlign:'left'},
 feedNote:{gap:3,padding:9,borderWidth:1,borderColor:C.info,borderRadius:radii.md,backgroundColor:C.infoSurface},
 feedNoteTitle:{fontSize:8,color:C.info,fontWeight:'900',letterSpacing:.7},
 footnote:{fontSize:9,lineHeight:13,color:C.disabled,textAlign:'center'},
});}
