import {StandardSetAmbience} from './profile/StandardSetAmbience';
import {standardSetAmbienceKey} from '../core/standard-set-ambience';
import {StandardSetBanner} from './profile/StandardSetBanner';
import {standardSetBannerTheme} from '../core/standard-set-banner';
import {combatPowerRating} from '../core/combat-power';
import {useAuthSession} from '../online/AuthSessionProvider';
import {useUltraLuxeCollectionProjection} from '../online/useUltraLuxeCollectionProjection';
import {sixLuxeNamesEnabled} from '../online/ultra-luxe-name-readback';
import {candidateAppearanceIds,candidateAppearanceHint,candidateShowcase,ownedNewUltraLuxeCollections} from '../core/ultra-luxe-owned-wardrobe';
import {newLuxeBackground,newLuxeBorder} from '../theme/ultra-luxe-candidate-art';
import {VerifiedCandidateShowcase,VerifiedCandidateBorderEffects} from './profile/VerifiedCandidateShowcase';
import {useUltraLuxeNameSelection} from '../online/useUltraLuxeNameSelection';
import {UltraLuxeTitleText} from './profile/UltraLuxeIdentityMotion';
import {ultraLuxeVisualTier,resolveTesterUltraLuxeVisuals,ultraLuxeSceneEffectCompatible} from '../core/ultra-luxe-set-visuals';
import {playerBadgeIds,profileBadgeIds} from '../core/player-badges';
import {ownedUltraLuxeTitleColor,ownedUltraLuxeTitles} from '../core/ultra-luxe-titles';
import {DraconicDominionPreview,DraconicStandardEffects} from './profile/DraconicDominionPreview';
import {DRACONIC_IDS} from '../core/draconic-showcase-layout';
import {getDraconicAssets} from '../theme/draconic-integration-assets';
import {profileT} from '../i18n/profile';
import {useGameLanguage} from '../i18n/GameLanguageProvider';
import {useMemo,useState} from 'react';
import {Image,StyleSheet,Text,View} from 'react-native';
import {CLASSES} from '../content/classes';
import type {GameState} from '../core/types';
import {CharacterPortrait} from './CharacterVisual';
import {profileBackgroundPreviewById} from '../theme/profile-background-assets';
import {profileBorderSourceById} from '../theme/profile-border-assets';
import {petArtSource} from '../theme/pet-art';
import {BASE_PROFILE_BACKGROUNDS,canUseProfileCosmetic} from '../core/profile-cosmetics';
import {RegionArtwork} from './RegionArtwork';
import {type ThemeColors} from '../theme/theme';
import {profileShowcaseStyles} from '../theme/profile-showcase-styles';
import {useGameTheme} from '../theme/ThemeContext';
import {LIVE_EVENT_CATALOG} from '../content/live-events';
import {COLLECTIBLES} from '../content/collectibles';
import {effectivePlayerNameStyle,type PlayerNameStylePreference} from '../core/player-name-style';
import {PlayerStyledName} from './PlayerStyledName';
import {ProfileFrameOverlay} from './ProfileFrameOverlay';
import {StandardSetFrameLights} from './profile/StandardSetFrameLights';
import {STANDARD_SET_BANNER_THEMES} from '../core/standard-set-banner';
import {isStandardWholeFrame} from '../core/profile-frame-layout';
import {AnimatedProfileBorderGlows,ProceduralProfileBorderGlows,ProceduralProfileSceneEffect,ProfileSceneEffect} from './ProfileCosmeticMotion';
import {cosmeticArtByBorder,cosmeticArtByEffect} from '../theme/profile-cosmetic-render-art';
import {profileCosmeticRuntimeByBorder,profileCosmeticRuntimeByEffect} from '../theme/profile-cosmetic-runtime-v1';
import {profileAnimatedPieceEnabled} from '../core/profile-cosmetic-access';
import {ProfileBorderBackdrop} from './ProfileBorderBackdrop';
import {profileSceneContentAnchors,profileOrnateIdentityTop} from '../core/profile-frame-layout';
import {CardBackground} from './CardBackground';
import {personalBackgroundVariants} from '../theme/card-background-assets';
import {PlayerBadgeShowcase,useBadgeClock} from './PlayerBadges';
import {usePlayerBadges} from '../online/PlayerBadgeProvider';
import {CelestialSovereignPreview} from './profile/CelestialSovereignPreview';
import {CELESTIAL_IDS,getEnabledCelestialAssets} from '../theme/celestial-integration-assets';
import {CelestialStandardBackgroundEffects,CelestialStandardBorderEffects} from './profile/CelestialStandardEffects';

export function ProfileScenePreview({state,backgroundId,active=false,managedPrivateName}:{state:GameState;backgroundId:string;active?:boolean;managedPrivateName?:{style?:PlayerNameStylePreference}}){
 const language=useGameLanguage();
 const localPrivateName=useUltraLuxeNameSelection(!managedPrivateName&&active&&(ownedUltraLuxeTitles(state).length>0||sixLuxeNamesEnabled&&!!state.account.unlockedTitleIds?.some(id=>id.startsWith('ascendant-')))).style;
 const privateName=managedPrivateName?managedPrivateName.style:localPrivateName;
 const [previewWidth,setPreviewWidth]=useState(320),compact=previewWidth<300;
 const C=useGameTheme(),s=useMemo(()=>makeStyles(C),[C]),badges=usePlayerBadges();
 const character=state.character!;
 const accountId=useAuthSession().session?.user.id??'';
 const raw={background:backgroundId,border:character.profileBorderId,pet:character.selectedCosmeticPetId};
 const projection=useUltraLuxeCollectionProjection(candidateAppearanceHint(raw),sixLuxeNamesEnabled);
 const owned=ownedNewUltraLuxeCollections(state,{accountId,characterId:character.id},projection);
 const allowed=owned.map(c=>c.id);
 const safe=candidateAppearanceIds({...raw,displayedBadges:[]},allowed);
 const candidateTitle=owned.find(c=>c.titleName===character.profileTitle);
 const base=BASE_PROFILE_BACKGROUNDS.find(item=>item.id===(safe.background??'asterfall-night'));
 const badgeNow=useBadgeClock(badges.identity);
 const displayedBadges=[...playerBadgeIds(badges.identity,badgeNow),...profileBadgeIds(badges.identity,badgeNow)];
 const verifiedTitleId=candidateTitle?.titleId??ownedUltraLuxeTitles(state).find(t=>t.name===character.profileTitle)?.id;
 const visualSelection=resolveTesterUltraLuxeVisuals({...safe,verifiedTitleId,displayedBadges},{
  background:(state.account.unlockedProfileBackgroundIds?.includes(backgroundId)??false),
  border:(state.account.unlockedProfileBorderIds?.includes(character.profileBorderId??'')??false),
  pet:(state.account.unlockedCosmeticPetIds?.includes(character.selectedCosmeticPetId??'')??false),
 });
 const renderBackgroundId=visualSelection.background??safe.background??'asterfall-night';
 const renderBorderId=visualSelection.border??'';
 const renderPetId=visualSelection.pet??'';
 const newBackground=newLuxeBackground(renderBackgroundId);
 const background=newBackground??profileBackgroundPreviewById.get(renderBackgroundId);
 if(!background&&!base)return null;
 const className=CLASSES.find(item=>item.id===character.classId)?.name??character.classId;
 const rewards=LIVE_EVENT_CATALOG.flatMap(event=>[...event.milestones(character.classId).map(m=>m.reward),...event.shop.map(o=>o.reward)]);
 const pet=rewards.find(reward=>reward.id===character.selectedCosmeticPetId),petCollectible=COLLECTIBLES.find(row=>row.id===character.selectedCosmeticPetId&&row.kind==='pet'),petSource=petArtSource(renderPetId),borderAnimated=profileAnimatedPieceEnabled(state,'border',character.profileBorderId??''),effectAnimated=profileAnimatedPieceEnabled(state,'effect',character.profileEffectId??''),borderArt=borderAnimated?cosmeticArtByBorder.get(renderBorderId):undefined,effectArt=effectAnimated?cosmeticArtByEffect.get(character.profileEffectId??''):undefined,borderRuntime=borderAnimated?profileCosmeticRuntimeByBorder.get(renderBorderId):undefined,effectRuntime=effectAnimated?profileCosmeticRuntimeByEffect.get(character.profileEffectId??''):undefined,directBorder=newLuxeBorder(renderBorderId)??profileBorderSourceById.get(renderBorderId),borderSource=borderArt?.border??directBorder??(borderRuntime?profileBorderSourceById.get(borderRuntime.fallbackBorderId):undefined);
 const frameInset=borderSource?8:0,outerHeight=Math.max(190,Math.round(previewWidth*205/340));
 const identityTop=profileOrnateIdentityTop(borderSource?renderBorderId:undefined,outerHeight,frameInset);
 const anchors=profileSceneContentAnchors(frameInset);
 const celestialAssets=getEnabledCelestialAssets();
 const celestialBackground=!!celestialAssets&&renderBackgroundId===CELESTIAL_IDS.background;
 const celestialBorder=!!celestialAssets&&renderBorderId===CELESTIAL_IDS.border;
 const draconic=getDraconicAssets();
 const draconicBackground=!!draconic&&renderBackgroundId===DRACONIC_IDS.background;
 const draconicBorder=!!draconic&&renderBorderId===DRACONIC_IDS.border;
 const lightsId=borderSource?renderBorderId:undefined,frameLights=isStandardWholeFrame(lightsId)?STANDARD_SET_BANNER_THEMES[lightsId!]:undefined;
 const banner=compact?undefined:standardSetBannerTheme(borderSource?renderBorderId:undefined,outerHeight-frameInset*2);
 const ambience=standardSetAmbienceKey((effectArt??effectRuntime)?.motionProfile);
 const standard=<View onLayout={event=>setPreviewWidth(event.nativeEvent.layout.width)} accessibilityLabel={profileT(language,"{name}'s profile preview with {background}",{name:character.name,background:background?.name??base?.name??''})} style={s.frame}>
  <View style={[s.surface,!!borderSource&&s.framedSurface]}>
  <View style={[s.scene,{height:outerHeight-frameInset*2}]}>
   <ProfileBorderBackdrop borderId={borderArt||directBorder?renderBorderId:(borderRuntime?.fallbackBorderId??renderBorderId)} source={borderSource} existingInset={8}>
   {background?<CardBackground sources={newBackground?.variants??personalBackgroundVariants.get(renderBackgroundId)??{wide:background.source,square:background.source}}/>:<RegionArtwork regionId={base!.region}/>}
   {banner?null:<View pointerEvents="none" accessible={false} style={s.shade}/>}
   {active&&draconicBackground&&draconic?<DraconicStandardEffects ember={draconic.scene.ember} kind="background" active={active} reduceMotion={state.settings.reduceMotion}/>:null}
   {active&&celestialBackground?<CelestialStandardBackgroundEffects active={active} reduceMotion={state.settings.reduceMotion}/>:null}
   {ambience?<StandardSetAmbience set={ambience} active={active} reduceMotion={state.settings.reduceMotion}/>:effectArt?<ProfileSceneEffect art={effectArt} active={active} reduceMotion={state.settings.reduceMotion}/>:effectRuntime?<ProceduralProfileSceneEffect runtime={effectRuntime} active={active} reduceMotion={state.settings.reduceMotion}/>:null}
   </ProfileBorderBackdrop>{banner?<StandardSetBanner theme={banner} active={active} reduceMotion={state.settings.reduceMotion} combatPower={combatPowerRating(state).total}
    portrait={<CharacterPortrait state={state} style={{width:'100%',height:'100%'}}/>}
    identity={<>
     <View style={s.nameRow}><PlayerStyledName fit name={character.name} nameStyle={privateName??effectivePlayerNameStyle(state)} reduceMotion={!active||state.settings.reduceMotion} numberOfLines={1} style={s.bannerName}/></View>
     <Text numberOfLines={1} style={[s.bannerTitle,{color:ownedUltraLuxeTitleColor(state,character.profileTitle,true)??banner.accent}]}>{character.profileTitle??profileT(language,"New Adventurer")}</Text>
     <Text numberOfLines={1} style={s.bannerMeta}>{profileT(language,'Lv. {level}',{level:character.level})} · {className}</Text>
    </>}/>:<><View style={[s.identityPlate,compact?s.identityStackCompact:s.identityStack,compact&&s.compactIdentity,{top:identityTop}]}>
    <View style={s.nameRow}><PlayerStyledName fit name={character.name} nameStyle={privateName??effectivePlayerNameStyle(state)} reduceMotion={!active||state.settings.reduceMotion} numberOfLines={1} style={[s.name,compact&&s.compactName]}/></View>
    <Text numberOfLines={1} style={[s.title,{color:ownedUltraLuxeTitleColor(state,character.profileTitle,C.dark)??(C.dark?C.accentSoft:C.text)}]}>{character.profileTitle??profileT(language,"New Adventurer")}</Text>
    <Text numberOfLines={1} style={s.meta}>{profileT(language,'Lv. {level}',{level:character.level})} · {className}</Text>
    <View style={s.identityFill}/>
    <PlayerBadgeShowcase identity={badges.identity} includeNameBadges size={compact?12:15}/>
   </View>
   <CharacterPortrait state={state} style={[s.character,compact&&s.compactCharacter,{top:identityTop}]}/>
   {petSource&&<View style={[s.petBadge,{right:anchors.side,bottom:anchors.bottom}]}><Image source={petSource} accessibilityLabel={pet?.name??petCollectible?.name??profileT(language,"Pet preview")} resizeMode="contain" style={s.petImage}/></View>}</>}
  </View>
  </View>
  {borderSource?<ProfileFrameOverlay source={borderSource} sceneSafe borderId={borderArt||directBorder?renderBorderId:(borderRuntime?.fallbackBorderId??renderBorderId)}/>:null}
  {frameLights?<StandardSetFrameLights borderId={lightsId!} accent={frameLights.accent} rim={frameLights.rim} active={active} reduceMotion={state.settings.reduceMotion}/>:borderArt?<AnimatedProfileBorderGlows art={borderArt} active={active} reduceMotion={state.settings.reduceMotion}/>:borderRuntime?<ProceduralProfileBorderGlows runtime={borderRuntime} active={active} reduceMotion={state.settings.reduceMotion}/>:null}
  {active&&draconicBorder&&draconic?<DraconicStandardEffects ember={draconic.scene.ember} kind="border" active={active} reduceMotion={state.settings.reduceMotion}/>:null}
  {active&&celestialBorder?<CelestialStandardBorderEffects active={active} reduceMotion={state.settings.reduceMotion}/>:null}
  {newLuxeBorder(renderBorderId)?<VerifiedCandidateBorderEffects id={renderBorderId} active={active} reduceMotion={state.settings.reduceMotion}/>:null}
 </View>;
 const candidate=candidateShowcase({...visualSelection,effect:character.profileEffectId},allowed);
 const abyssalText=candidate?.id==='ascendant-abyssal-majesty';
 if(candidate)return <VerifiedCandidateShowcase collectionId={candidate.id} combatPower={candidate.id==='ascendant-abyssal-majesty'?undefined:combatPowerRating(state).total} fullSet={candidate.fullSet} alternatePetSource={petSource} active={active} reduceMotion={state.settings.reduceMotion} fallback={standard}
  portrait={<CharacterPortrait state={state} compact style={{width:'100%',height:'100%'}}/>}
  identity={<View style={abyssalText?s.draconicIdentity:s.luxeIdentity}>
   <View style={s.nameRow}><PlayerStyledName fit name={character.name} nameStyle={privateName??effectivePlayerNameStyle(state)} reduceMotion={!active||state.settings.reduceMotion} numberOfLines={1} style={abyssalText?s.draconicName:s.luxeName}/></View>
   <UltraLuxeTitleText title={character.profileTitle??profileT(language,'New Adventurer')} verified={!!candidateTitle} color={candidateTitle?.accent??'#EDEBFF'} style={abyssalText?s.draconicTitle:s.luxeTitle}/>
   <Text numberOfLines={1} style={abyssalText?s.draconicMeta:s.luxeMeta}>{profileT(language,'Lv. {level}',{level:character.level})} · {className}</Text>
  </View>} badges={<PlayerBadgeShowcase identity={badges.identity} includeNameBadges size={12} variant="bare"/>}/>;
 const ownsDedicated=canUseProfileCosmetic(state,'background',backgroundId)&&!!character.profileBorderId&&canUseProfileCosmetic(state,'border',character.profileBorderId);
 const celestial=ownsDedicated&&ultraLuxeSceneEffectCompatible(character.profileEffectId,'premium:celestial-sovereign:celestial-alignment')&&visualSelection.background===CELESTIAL_IDS.background&&visualSelection.border===CELESTIAL_IDS.border?celestialAssets:undefined;
 if(ownsDedicated&&draconic&&ultraLuxeSceneEffectCompatible(character.profileEffectId,'premium:draconic-dominion:awakening-of-the-dragon')&&visualSelection.background===DRACONIC_IDS.background&&visualSelection.border===DRACONIC_IDS.border){
 return <DraconicDominionPreview combatPower={combatPowerRating(state).total} fullSet={ultraLuxeVisualTier({...DRACONIC_IDS,title:'ascendant-draconic-title'},visualSelection)==='ascendant'} assets={draconic.scene} alternatePetSource={petSource} petAccessibilityLabel={pet?.name??petCollectible?.name??profileT(language,'Pet preview')} active={active} reduceMotion={state.settings.reduceMotion} fallback={standard}
  portrait={<CharacterPortrait state={state} compact style={{width:'100%',height:'100%'}}/>}
  identity={<View style={s.luxeIdentity}>
   <View style={s.nameRow}><PlayerStyledName fit name={character.name} nameStyle={privateName??effectivePlayerNameStyle(state)} reduceMotion={!active||state.settings.reduceMotion} numberOfLines={1} style={s.luxeName}/></View>
   <UltraLuxeTitleText title={character.profileTitle??profileT(language,'New Adventurer')} verified={!!verifiedTitleId} color={ownedUltraLuxeTitleColor(state,character.profileTitle,true)??'#ffb76b'} style={s.luxeTitle}/>
   <Text numberOfLines={1} style={s.luxeMeta}>{profileT(language,'Lv. {level}',{level:character.level})} · {className}</Text>
  </View>} badges={<PlayerBadgeShowcase identity={badges.identity} includeNameBadges size={12} variant="bare"/>}/>;
 }
 if(!celestial)return standard;
 return <CelestialSovereignPreview fullSet={ultraLuxeVisualTier({...CELESTIAL_IDS,title:'ascendant-celestial-title'},visualSelection)==='ascendant'} assets={celestial.scene} alternatePetSource={petSource} petAccessibilityLabel={pet?.name??petCollectible?.name??profileT(language,'Pet preview')} active={active} reduceMotion={state.settings.reduceMotion} fallback={standard}
  portrait={<CharacterPortrait state={state} compact style={{width:'100%',height:'100%'}}/>}
  identity={<View style={s.celestialIdentity}>
   <View style={s.nameRow}><PlayerStyledName fit name={character.name} nameStyle={privateName??effectivePlayerNameStyle(state)} reduceMotion={!active||state.settings.reduceMotion} numberOfLines={1} style={s.celestialName}/></View>
   <UltraLuxeTitleText title={character.profileTitle??profileT(language,'New Adventurer')} verified={!!verifiedTitleId} color={ownedUltraLuxeTitleColor(state,character.profileTitle,true)??'#efd69b'} style={s.celestialTitle}/>
   <Text numberOfLines={1} style={s.celestialMeta}>{profileT(language,'Lv. {level}',{level:character.level})} · {className}</Text>
   <PlayerBadgeShowcase identity={badges.identity} includeNameBadges size={13} variant="bare"/>
  </View>}/>;
}
function makeStyles(C:ThemeColors){return StyleSheet.create({
 ...profileShowcaseStyles(C),
 // Shared Luxe nameplate text. Three lines total 35dp, inside the 40-unit identity slot at every supported width.
 luxeIdentity:{flex:1,minWidth:0,overflow:'hidden',justifyContent:'center'},
 bannerName:{fontSize:12.5,lineHeight:15,includeFontPadding:false,color:'#ffffff',fontWeight:'800',flexShrink:1,minWidth:0,textAlign:'center'},
 bannerTitle:{fontSize:9.5,lineHeight:12,includeFontPadding:false,fontWeight:'700',textAlign:'center'},
 bannerMeta:{fontSize:9,lineHeight:11.5,includeFontPadding:false,color:'#cfd3e2',textAlign:'center'},
 luxeName:{fontSize:14.5,lineHeight:17,includeFontPadding:false,color:'#fff6ea',fontWeight:'800',flexShrink:1,minWidth:0},
 luxeTitle:{fontSize:11,lineHeight:13,includeFontPadding:false,fontWeight:'600'},
 luxeMeta:{fontSize:9.5,lineHeight:11.5,includeFontPadding:false,color:'rgba(255,244,236,.8)',flexShrink:1,minWidth:0},
 draconicIdentity:{flex:1,minWidth:0,overflow:'hidden'},
 draconicName:{fontSize:11,lineHeight:12,includeFontPadding:false,color:'#fff0d6',fontWeight:'800',flexShrink:1,minWidth:0},
 draconicTitle:{fontSize:9,lineHeight:10,includeFontPadding:false,color:'#ffb76b'},
 draconicMeta:{fontSize:8,lineHeight:10,includeFontPadding:false,color:'#f6d4b9',flexShrink:1,minWidth:0},
 draconicMetaRow:{flexDirection:'row',gap:3,alignItems:'baseline'},
 celestialIdentity:{flex:1,minWidth:0,overflow:'hidden'},
 celestialName:{fontSize:12,lineHeight:15,color:'#fff0c8',fontWeight:'800',flexShrink:1,minWidth:0,includeFontPadding:false},
 celestialTitle:{fontSize:10,lineHeight:12,color:'#efd69b',includeFontPadding:false},
 celestialMeta:{fontSize:9,lineHeight:12,color:'#d6e0f4',includeFontPadding:false},
 frame:{width:'100%',maxWidth:480,alignSelf:'center',position:'relative'},
 surface:{borderRadius:14,overflow:'hidden',backgroundColor:C.panel},
 framedSurface:{margin:8,borderRadius:4},
 scene:{width:'100%',minHeight:174,alignItems:'center',overflow:'hidden',backgroundColor:C.stage},
 character:{position:'absolute',left:20,top:24,width:96,height:96,zIndex:2},
 compactCharacter:{left:12,top:24,width:64,height:64},compactIdentity:{left:88,right:12},compactName:{fontSize:16,lineHeight:22},
 petBadge:{position:'absolute',zIndex:3},petImage:{width:56,height:56},
 nameRow:{flexDirection:'row',alignItems:'center',gap:5},
});}
