import {useAuthSession} from '../../online/AuthSessionProvider';
import {useUltraLuxeCollectionProjection} from '../../online/useUltraLuxeCollectionProjection';
import {candidateAppearanceHint,candidateAppearanceIds,ownedNewUltraLuxeCollections} from '../../core/ultra-luxe-owned-wardrobe';
import {newLuxeBackground,newLuxeBorder} from '../../theme/ultra-luxe-candidate-art';
import {sixLuxeNamesEnabled} from '../../online/ultra-luxe-name-readback';
import {useUltraLuxeNameSelection} from '../../online/useUltraLuxeNameSelection';
import {ownedUltraLuxeTitleColor,ownedUltraLuxeTitles} from '../../core/ultra-luxe-titles';
import {profileT} from '../../i18n/profile';
import {useGameLanguage} from '../../i18n/GameLanguageProvider';
import {useMemo} from 'react';
import {ProfileScenePreview} from '../ProfileScenePreview';
import {CELESTIAL_IDS} from '../../core/ascendant-cosmetics';
import {DRACONIC_IDS} from '../../core/draconic-showcase-layout';
import {resolveTesterUltraLuxeVisuals,ultraLuxeSceneEffectCompatible} from '../../core/ultra-luxe-set-visuals';
import {canUseProfileCosmetic} from '../../core/profile-cosmetics';
import {Image,Pressable,StyleSheet,Text,View} from 'react-native';
import {CLASSES} from '../../content/classes';
import type {GameState} from '../../core/types';
import {effectivePlayerNameStyle,type PlayerNameStylePreference} from '../../core/player-name-style';
import {BASE_PROFILE_BACKGROUNDS} from '../../core/profile-cosmetics';
import {profileBackgroundPreviewById} from '../../theme/profile-background-assets';
import {profileBorderSourceById} from '../../theme/profile-border-assets';
import {personalBackgroundVariants} from '../../theme/card-background-assets';
import {petArtSource} from '../../theme/pet-art';
import {radii,typography,type ThemeColors} from '../../theme/theme';
import {useGameTheme} from '../../theme/ThemeContext';
import {usePlayerBadges} from '../../online/PlayerBadgeProvider';
import {CardBackground} from '../CardBackground';
import {usesPremiumProfileBadgeShelf} from '../../core/player-badges';
import {PlayerBadges,PlayerBadgeShowcase,useBadgeClock} from '../PlayerBadges';
import {PlayerStyledName} from '../PlayerStyledName';
import {ProfileFrameOverlay} from '../ProfileFrameOverlay';
import {AnimatedProfileBorderGlows,ProceduralProfileBorderGlows,ProceduralProfileSceneEffect,ProfileSceneEffect} from '../ProfileCosmeticMotion';
import {cosmeticArtByBorder,cosmeticArtByEffect} from '../../theme/profile-cosmetic-render-art';
import {profileCosmeticRuntimeByBorder,profileCosmeticRuntimeByEffect} from '../../theme/profile-cosmetic-runtime-v1';
import {profileAnimatedPieceEnabled} from '../../core/profile-cosmetic-access';
import {ProfileBorderBackdrop} from '../ProfileBorderBackdrop';
import {profileSceneContentAnchors} from '../../core/profile-frame-layout';
import {ProfileIcon} from '../ProfileIcon';
import {RegionArtwork} from '../RegionArtwork';

/** The customization stage: always on screen while browsing, so a tap's effect is visible.
 * Collapses to a single strip on demand, with the preference owned by the customization screen. */
export function ProfileStage({state,collapsed,onToggle,onAudiencePreview,trailing,active=true,managedPrivateName}:{
 state:GameState;collapsed:boolean;onToggle:()=>void;onAudiencePreview?:()=>void;trailing?:string;active?:boolean;managedPrivateName?:{style?:PlayerNameStylePreference};
}){
 const language=useGameLanguage();
 const localPrivateName=useUltraLuxeNameSelection(!managedPrivateName&&active&&(ownedUltraLuxeTitles(state).length>0||sixLuxeNamesEnabled&&!!state.account.unlockedTitleIds?.some(id=>id.startsWith('ascendant-')))).style;
 const privateName=managedPrivateName?managedPrivateName.style:localPrivateName;
 const C=useGameTheme(),s=useMemo(()=>makeStyles(C),[C]),badges=usePlayerBadges();
 const badgeNow=useBadgeClock(badges.identity);
 const character=state.character;
 const accountId=useAuthSession().session?.user.id??'';
 const raw={background:character?.profileBackgroundId,border:character?.profileBorderId,pet:character?.selectedCosmeticPetId};
 const candidate=candidateAppearanceHint(raw);
 const projection=useUltraLuxeCollectionProjection(collapsed&&candidate,sixLuxeNamesEnabled);
 const allowed=ownedNewUltraLuxeCollections(state,{accountId,characterId:character?.id??''},projection).map(c=>c.id);
 const safe=candidateAppearanceIds({...raw,displayedBadges:[]},allowed);
 if(!character)return null;
 const backgroundId=character.profileBackgroundId??'asterfall-night';
 const ownsBackground=canUseProfileCosmetic(state,'background',backgroundId),ownsBorder=!!character.profileBorderId&&canUseProfileCosmetic(state,'border',character.profileBorderId);
 const visual=resolveTesterUltraLuxeVisuals({background:backgroundId,border:character.profileBorderId,displayedBadges:[]},{background:ownsBackground,border:ownsBorder,pet:false});
 const dedicated=ownsBackground&&ownsBorder&&((visual.background===CELESTIAL_IDS.background&&visual.border===CELESTIAL_IDS.border&&ultraLuxeSceneEffectCompatible(character.profileEffectId,'premium:celestial-sovereign:celestial-alignment'))||(visual.background===DRACONIC_IDS.background&&visual.border===DRACONIC_IDS.border&&ultraLuxeSceneEffectCompatible(character.profileEffectId,'premium:draconic-dominion:awakening-of-the-dragon')));
 const safeBackground=safe.background??'asterfall-night',newBackground=newLuxeBackground(safeBackground);
 const moveBadges=usesPremiumProfileBadgeShelf(badges.identity,badgeNow,safeBackground,safe.border,character.profileEffectId);
 const scene=newBackground??profileBackgroundPreviewById.get(safeBackground),base=BASE_PROFILE_BACKGROUNDS.find(row=>row.id===safeBackground);
 const borderAnimated=profileAnimatedPieceEnabled(state,'border',character.profileBorderId??''),effectAnimated=profileAnimatedPieceEnabled(state,'effect',character.profileEffectId??'');
 const borderArt=borderAnimated?cosmeticArtByBorder.get(character.profileBorderId??''):undefined,effectArt=effectAnimated?cosmeticArtByEffect.get(character.profileEffectId??''):undefined;
 const borderRuntime=borderAnimated?profileCosmeticRuntimeByBorder.get(character.profileBorderId??''):undefined,effectRuntime=effectAnimated?profileCosmeticRuntimeByEffect.get(character.profileEffectId??''):undefined;
 const directFrame=newLuxeBorder(safe.border)??profileBorderSourceById.get(safe.border??'');
 const frame=borderArt?.border??directFrame??(borderRuntime?profileBorderSourceById.get(borderRuntime.fallbackBorderId):undefined),pet=petArtSource(safe.pet??'');
 const anchors=profileSceneContentAnchors(frame?8:1,true);
 const className=CLASSES.find(row=>row.id===character.classId)?.name??character.classId;
 const title=character.profileTitle??profileT(language,"New Adventurer");
 const art=scene?<CardBackground sources={newBackground?.variants??personalBackgroundVariants.get(safeBackground)??{wide:scene.source,square:scene.source}}/>:base?<RegionArtwork regionId={base.region}/>:null;

 if(collapsed)return <Pressable accessibilityRole="button" accessibilityLabel={profileT(language,"Expand the profile stage")} accessibilityState={{expanded:false}} onPress={onToggle} style={({pressed})=>[s.strip,pressed&&s.pressed]}>
  <View style={[s.stripArt,!!frame&&s.stripArtFramed]}><ProfileBorderBackdrop borderId={borderArt||directFrame?character.profileBorderId:(borderRuntime?.fallbackBorderId??character.profileBorderId)} source={frame} existingInset={5}>{art}<View style={s.stripScrim}/>{effectArt?<ProfileSceneEffect art={effectArt} active={false} reduceMotion/>:effectRuntime?<ProceduralProfileSceneEffect runtime={effectRuntime} active={false} reduceMotion/>:null}</ProfileBorderBackdrop></View>
  <ProfileIcon id={character.profileIconId} classId={character.classId} size={38} style={[s.stripIcon,!!frame&&s.stripIconFramed]}/>
  <View style={s.stripCopy}>
   <PlayerStyledName name={character.name} nameStyle={privateName??effectivePlayerNameStyle(state)} reduceMotion numberOfLines={1} style={s.stripName}/>
   <Text numberOfLines={1} style={[s.stripMeta,ownedUltraLuxeTitleColor(state,title,C.dark)?{color:ownedUltraLuxeTitleColor(state,title,C.dark)}:undefined]}>{title}</Text>
  </View>
  <View style={s.chip}><Text style={s.chipText}>{profileT(language,"Expand")}</Text><View accessible={false} style={[s.chevron,s.chevronDown]}/></View>
  {frame?<ProfileFrameOverlay source={frame} sceneSafe borderId={borderArt||directFrame?safe.border:(borderRuntime?.fallbackBorderId??safe.border)}/>:null}
 </Pressable>;

 if(dedicated||candidate)return <View style={s.dedicatedRoot}>
  <ProfileScenePreview state={state} backgroundId={backgroundId} active={active}/>
  <View style={s.dedicatedTools}>
   {onAudiencePreview?<Pressable accessibilityRole="button" accessibilityLabel={profileT(language,"Preview as others see me")} onPress={onAudiencePreview} style={({pressed})=>[s.tool,pressed&&s.pressed]}><Text style={s.toolMark}>◎</Text></Pressable>:null}
   <Pressable accessibilityRole="button" accessibilityLabel={profileT(language,"Collapse the profile stage")} accessibilityState={{expanded:true}} onPress={onToggle} style={({pressed})=>[s.tool,pressed&&s.pressed]}><View accessible={false} style={[s.chevron,s.chevronUp]}/></Pressable>
  </View>
 </View>;
 return <View style={s.root}>
  <View style={[s.surface,!!frame&&s.surfaceFramed]}>
   <ProfileBorderBackdrop borderId={borderArt||directFrame?character.profileBorderId:(borderRuntime?.fallbackBorderId??character.profileBorderId)} source={frame} existingInset={8}>
   {art}
   <View style={s.scrim}/>
   {effectArt?<ProfileSceneEffect art={effectArt} active={active} reduceMotion={state.settings.reduceMotion}/>:effectRuntime?<ProceduralProfileSceneEffect runtime={effectRuntime} active={active} reduceMotion={state.settings.reduceMotion}/>:null}
   </ProfileBorderBackdrop>
   {pet?<Image accessibilityLabel={profileT(language,"Pet preview")} source={pet} resizeMode="contain" style={[s.pet,{right:anchors.side,bottom:anchors.bottom}]}/>:null}
   <View style={[s.identity,!!frame&&s.identityFramed,!!pet&&{right:anchors.guildRightWithPet}]}>
    <ProfileIcon id={character.profileIconId} classId={character.classId} size={62} style={s.avatar}/>
    <View style={s.copy}>
     <View style={s.nameRow}>
      <PlayerStyledName name={character.name} nameStyle={privateName??effectivePlayerNameStyle(state)} reduceMotion={!active||state.settings.reduceMotion} numberOfLines={1} fitToWidth={moveBadges} style={s.name}/>
      {moveBadges?null:<PlayerBadges identity={badges.identity}/>}
     </View>
     <Text numberOfLines={1} style={[s.title,ownedUltraLuxeTitleColor(state,title,C.dark)?{color:ownedUltraLuxeTitleColor(state,title,C.dark)}:undefined]}>{title}</Text>
     <Text numberOfLines={1} style={s.meta}>{profileT(language,'Lv. {level}',{level:character.level})} · {className}{trailing?' · '+trailing:''}</Text>
     <PlayerBadgeShowcase identity={badges.identity} includeEquipped={moveBadges} size={15} style={s.badgeShelf}/>
    </View>
   </View>
  </View>
  {frame?<ProfileFrameOverlay source={frame} sceneSafe borderId={borderArt||directFrame?safe.border:(borderRuntime?.fallbackBorderId??safe.border)}/>:null}
  {borderArt?<AnimatedProfileBorderGlows art={borderArt} active={active} reduceMotion={state.settings.reduceMotion}/>:borderRuntime?<ProceduralProfileBorderGlows runtime={borderRuntime} active={active} reduceMotion={state.settings.reduceMotion}/>:null}
  <View style={[s.tools,!!frame&&s.toolsFramed]}>
   {onAudiencePreview?<Pressable accessibilityRole="button" accessibilityLabel={profileT(language,"Preview as others see me")} onPress={onAudiencePreview} style={({pressed})=>[s.tool,pressed&&s.pressed]}><Text style={s.toolMark}>◎</Text></Pressable>:null}
   <Pressable accessibilityRole="button" accessibilityLabel={profileT(language,"Collapse the profile stage")} accessibilityState={{expanded:true}} onPress={onToggle} style={({pressed})=>[s.tool,pressed&&s.pressed]}><View accessible={false} style={[s.chevron,s.chevronUp]}/></Pressable>
  </View>
 </View>;
}

function makeStyles(C:ThemeColors){return StyleSheet.create({
 dedicatedRoot:{width:'100%',position:'relative',gap:4},
 dedicatedTools:{flexDirection:'row',justifyContent:'flex-end',gap:6},
 root:{width:'100%',height:168,position:'relative'},
 surface:{...StyleSheet.absoluteFill,borderRadius:radii.lg,overflow:'hidden',borderWidth:1,borderColor:C.lineStrong,backgroundColor:C.stage},
 surfaceFramed:{top:7,left:7,right:7,bottom:7,borderRadius:5,borderColor:C.line},
 scrim:{...StyleSheet.absoluteFill,backgroundColor:C.dark?'rgba(3,4,5,.54)':'rgba(255,255,255,.66)'},
 tools:{position:'absolute',top:8,right:8,flexDirection:'row',gap:6,zIndex:12},
 toolsFramed:{top:18,right:58},
 tool:{width:44,height:44,alignItems:'center',justifyContent:'center',borderRadius:radii.sm,borderWidth:1,borderColor:C.dark?'rgba(185,192,198,.44)':'rgba(40,46,52,.28)',backgroundColor:C.dark?'rgba(3,4,5,.62)':'rgba(255,255,255,.72)'},
 toolMark:{fontSize:15,lineHeight:18,color:C.text,fontWeight:'800'},
 chevron:{width:10,height:10,borderRightWidth:2,borderBottomWidth:2,borderColor:C.text},
 chevronUp:{transform:[{rotate:'225deg'}],marginTop:4},
 chevronDown:{width:7,height:7,borderColor:C.info,transform:[{rotate:'45deg'}],marginBottom:3},
 pressed:{opacity:.72},
 pet:{position:'absolute',width:58,height:58,zIndex:3},
 identity:{position:'absolute',left:12,right:12,bottom:10,flexDirection:'row',alignItems:'flex-end',gap:10,zIndex:2},
 identityFramed:{left:24,right:24,bottom:22},
 avatar:{width:62,height:62,borderRadius:radii.lg,borderWidth:1,borderColor:C.lineStrong,backgroundColor:C.dark?'rgba(3,4,5,.42)':'rgba(255,255,255,.52)'},
 copy:{flex:1,minWidth:0},
 nameRow:{flexDirection:'row',alignItems:'center',gap:5},
 name:{...typography.title,color:C.text,flexShrink:1,minWidth:0},
 title:{...typography.caption,color:C.dark?C.accentSoft:C.text,fontWeight:'700',marginTop:1},
 meta:{fontSize:10,lineHeight:14,color:C.dark?C.muted:C.disabled,fontWeight:'700',marginTop:2},
 badgeShelf:{marginTop:5},
 strip:{height:58,flexDirection:'row',alignItems:'center',gap:10,paddingHorizontal:10,borderRadius:radii.md,overflow:'hidden',borderWidth:1,borderColor:C.lineStrong,backgroundColor:C.stage},
 stripArt:{...StyleSheet.absoluteFill},
 stripArtFramed:{top:4,left:4,right:4,bottom:4,borderRadius:4,overflow:'hidden'},
 stripScrim:{...StyleSheet.absoluteFill,backgroundColor:C.dark?'rgba(3,4,5,.76)':'rgba(255,255,255,.7)'},
 stripIcon:{width:38,height:38,borderRadius:radii.sm,borderWidth:1,borderColor:C.lineStrong},
 stripIconFramed:{marginLeft:10},
 stripCopy:{flex:1,minWidth:0},
 stripName:{...typography.bodyStrong,color:C.text},
 stripMeta:{fontSize:10,lineHeight:13,color:C.muted},
 chip:{flexDirection:'row',alignItems:'center',gap:6,paddingHorizontal:8,paddingVertical:4,borderRadius:99,borderWidth:1,borderColor:C.info,backgroundColor:C.infoSurface},
 chipText:{fontSize:9.5,color:C.info,fontWeight:'900',letterSpacing:.5},
});}
