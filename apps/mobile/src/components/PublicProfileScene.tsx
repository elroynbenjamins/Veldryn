import {StandardSetAmbience} from './profile/StandardSetAmbience';
import {standardSetAmbienceKey} from '../core/standard-set-ambience';
import {StandardSetBanner} from './profile/StandardSetBanner';
import {standardSetBannerTheme} from '../core/standard-set-banner';
import {standardReplacementFor} from '../core/profile-standard-replacement-catalogue';
import {candidateAppearanceIds,candidateShowcase,candidateVerifiedTitle,verifiedPublicCandidateCollections} from '../core/ultra-luxe-owned-wardrobe';
import {newLuxeBackground,newLuxeBorder} from '../theme/ultra-luxe-candidate-art';
import {VerifiedCandidateShowcase,VerifiedCandidateBorderEffects} from './profile/VerifiedCandidateShowcase';
import {UltraLuxeTitleText} from './profile/UltraLuxeIdentityMotion';
import {ultraLuxeVisualTier,resolveTesterUltraLuxeVisuals,ultraLuxeSceneEffectCompatible} from '../core/ultra-luxe-set-visuals';
import {playerBadgeIds,profileBadgeIds} from '../core/player-badges';
import {verifiedUltraLuxeTitleColor} from '../core/ultra-luxe-titles';
import {DraconicDominionPreview,DraconicStandardEffects} from './profile/DraconicDominionPreview';
import {DRACONIC_IDS} from '../core/draconic-showcase-layout';
import {getDraconicAssets} from '../theme/draconic-integration-assets';
import {accountText} from '../i18n/account';
import {profileT} from '../i18n/profile';
import {useGameLanguage} from '../i18n/GameLanguageProvider';
import {useMemo} from 'react';
import {Image,StyleSheet,Text,View,type ImageSourcePropType} from 'react-native';
import type {PublicPlayerProfileV43} from '../online/profile-extension-v43';
import {CharacterPortraitSelection} from './CharacterVisual';
import {RegionArtwork} from './RegionArtwork';
import {profileBackgroundPreviewById} from '../theme/profile-background-assets';
import {profileBorderSourceById,resolveProfileBorderArtworkId} from '../theme/profile-border-assets';
import {petArtSource} from '../theme/pet-art';
import {BASE_PROFILE_BACKGROUNDS} from '../core/profile-cosmetics';
import {CLASSES} from '../content/classes';
import type {ClassId} from '../core/types';
import {radii,type ThemeColors} from '../theme/theme';
import {profileShowcaseStyles} from '../theme/profile-showcase-styles';
import {useGameTheme} from '../theme/ThemeContext';
import {ProfileFrameOverlay} from './ProfileFrameOverlay';
import {StandardSetFrameLights} from './profile/StandardSetFrameLights';
import {STANDARD_SET_BANNER_THEMES} from '../core/standard-set-banner';
import {isStandardWholeFrame} from '../core/profile-frame-layout';
import {ProfileBorderBackdrop} from './ProfileBorderBackdrop';
import {AnimatedProfileBorderGlows,ProceduralProfileBorderGlows,ProceduralProfileSceneEffect,ProfileCosmeticExteriorMatte,ProfileSceneEffect} from './ProfileCosmeticMotion';
import {cosmeticArtByBorder,cosmeticArtByEffect,type CosmeticRenderArt,type CosmeticSceneEffectArt} from '../theme/profile-cosmetic-render-art';
import {PROFILE_ANIMATED_COSMETICS_RELEASED} from '../core/release-flags';
import {wave2SetFor,wave2PublicRenderable} from '../core/profile-cosmetic-wave2';
import {profileCosmeticRuntimeByBorder,profileCosmeticRuntimeByEffect,type ProfileCosmeticRuntime} from '../theme/profile-cosmetic-runtime-v1';
import {profileSceneContentAnchors,profileOrnateIdentityTop} from '../core/profile-frame-layout';
import {CardBackground} from './CardBackground';
import {personalBackgroundVariants,type CardBackgroundSources} from '../theme/card-background-assets';
import {GuildTaggedPlayerName} from './GuildTaggedPlayerName';
import {PlayerBadgeShowcase,useBadgeClock} from './PlayerBadges';
import {ProfileGuildAffiliation} from './ProfileGuildAffiliation';
import {CelestialSovereignPreview} from './profile/CelestialSovereignPreview';
import {CELESTIAL_IDS,getEnabledCelestialAssets} from '../theme/celestial-integration-assets';
import {CelestialStandardBackgroundEffects,CelestialStandardBorderEffects} from './profile/CelestialStandardEffects';

/** Local-only QA overrides. Never derive effects from a border or grant ownership. */
export type ProfileCosmeticReviewSelection={backgroundSources?:CardBackgroundSources;borderSource?:ImageSourcePropType;reviewFrameId?:string;borderArt?:CosmeticRenderArt;effectArt?:CosmeticSceneEffectArt;borderRuntime?:ProfileCosmeticRuntime;effectRuntime?:ProfileCosmeticRuntime;active:boolean;surroundColor:string};
export function PublicProfileScene({profile,height=205,reduceMotion=false,showGuild=true,reviewCosmetics,allowUnreleasedCosmetics=false,cosmeticsActive=true,active:stageActive}:{profile:PublicPlayerProfileV43;height?:number;reduceMotion?:boolean;showGuild?:boolean;reviewCosmetics?:ProfileCosmeticReviewSelection;allowUnreleasedCosmetics?:boolean;cosmeticsActive?:boolean;active?:boolean}){
 const language=useGameLanguage();
 const C=useGameTheme(),s=useMemo(()=>makeStyles(C),[C]);
 const badgeNow=useBadgeClock(profile.playerBadges);
 const displayedBadges=[...playerBadgeIds(profile.playerBadges,badgeNow),...profileBadgeIds(profile.playerBadges,badgeNow)];
 const allowed=verifiedPublicCandidateCollections(profile.ultraLuxeAppearanceVerified,profile.ultraLuxeAppearanceVersion);
 const safe=candidateAppearanceIds({background:profile.backgroundId,border:profile.borderId,pet:profile.petId,displayedBadges},allowed);
 const candidateTitle=candidateVerifiedTitle(profile.title,profile.ultraLuxeTitleId,allowed);
 const verifiedTitleId=candidateTitle?.titleId??(verifiedUltraLuxeTitleColor(profile.title,profile.ultraLuxeTitleId)?profile.ultraLuxeTitleId:undefined);
 const testerPreview=profile.cosmeticsPreview===true;
 const visualSelection=resolveTesterUltraLuxeVisuals({...safe,verifiedTitleId,displayedBadges},{
  background:testerPreview,border:testerPreview,pet:testerPreview,
 });
 const requestedBackground=visualSelection.background??safe.background??'asterfall-night';
 const requestedBorder=visualSelection.border??'';
 const renderBackgroundId=standardReplacementFor('scene',requestedBackground)&&!testerPreview?'asterfall-night':requestedBackground;
 const renderBorderId=standardReplacementFor('border',requestedBorder)&&!testerPreview?'':requestedBorder;
 const renderPetId=visualSelection.pet??'';
 const newBackground=newLuxeBackground(renderBackgroundId);
 const background=newBackground??profileBackgroundPreviewById.get(renderBackgroundId),base=BASE_PROFILE_BACKGROUNDS.find(row=>row.id===renderBackgroundId);
 const review=__DEV__?reviewCosmetics:undefined;
 const active=cosmeticsActive&&(stageActive??true)&&(review?.active??true);
 const animated=PROFILE_ANIMATED_COSMETICS_RELEASED||allowUnreleasedCosmetics||profile.cosmeticsPreview===true;
 const borderAnimated=wave2SetFor('border',renderBorderId)?wave2PublicRenderable('border',renderBorderId):animated;
 const effectAnimated=standardReplacementFor('effect',profile.effectId??'')?testerPreview:wave2SetFor('effect',profile.effectId??'')?wave2PublicRenderable('effect',profile.effectId??''):animated;
 const equippedBorderArt=!review&&borderAnimated&&renderBorderId?cosmeticArtByBorder.get(renderBorderId):undefined;
 const borderArt=review?.borderArt??equippedBorderArt,effectArt=review?.effectArt??(!review&&effectAnimated&&profile.effectId?cosmeticArtByEffect.get(profile.effectId):undefined);
 const borderRuntime=review?.borderRuntime??(!review&&borderAnimated&&renderBorderId?profileCosmeticRuntimeByBorder.get(renderBorderId):undefined),effectRuntime=review?.effectRuntime??(!review&&effectAnimated&&profile.effectId?profileCosmeticRuntimeByEffect.get(profile.effectId):undefined);
 const reviewBorderId=review?.reviewFrameId??review?.borderRuntime?.borderId;
 const runtimeFallbackBorderId=review?.borderRuntime?.fallbackBorderId??borderRuntime?.fallbackBorderId;
 const directBorder=!review&&renderBorderId?(newLuxeBorder(renderBorderId)??profileBorderSourceById.get(renderBorderId)):undefined;
 const reviewArtworkId=review?resolveProfileBorderArtworkId(reviewBorderId,runtimeFallbackBorderId):undefined;
 const border=review?(review.borderSource??borderArt?.border??(reviewArtworkId?profileBorderSourceById.get(reviewArtworkId):undefined)):borderArt?.border??directBorder??(borderRuntime?profileBorderSourceById.get(borderRuntime.fallbackBorderId):undefined),pet=renderPetId?petArtSource(renderPetId):undefined;
 const frameInset=border?8:0;
 const identityTop=profileOrnateIdentityTop(border?renderBorderId:undefined,height+frameInset*2,frameInset);
 const anchors=profileSceneContentAnchors(frameInset);
 const classId=(CLASSES.some(row=>row.id===profile.character.classId)?profile.character.classId:'IRONWARDEN') as ClassId;
 const className=CLASSES.find(row=>row.id===classId)!.name;
 const guild=profile.guild===undefined?(profile.guildTag?{tag:profile.guildTag,tagColorId:profile.guildTagColorId}:null):profile.guild;
 const celestialAssets=getEnabledCelestialAssets();
 const celestialBackground=!review&&!!celestialAssets&&renderBackgroundId===CELESTIAL_IDS.background;
 const celestialBorder=!review&&!!celestialAssets&&renderBorderId===CELESTIAL_IDS.border;
 const draconic=getDraconicAssets();
 const draconicBackground=!review&&!!draconic&&renderBackgroundId===DRACONIC_IDS.background;
 const draconicBorder=!review&&!!draconic&&renderBorderId===DRACONIC_IDS.border;
 const lightsId=border?(review?reviewBorderId:renderBorderId):undefined,frameLights=isStandardWholeFrame(lightsId)?STANDARD_SET_BANNER_THEMES[lightsId!]:undefined;
 const banner=standardSetBannerTheme(border?(review?reviewBorderId:renderBorderId):undefined,height);
 const ambience=standardSetAmbienceKey((effectArt??effectRuntime)?.motionProfile);
 const standard=<View accessibilityLabel={profileT(language,'{name} profile scene',{name:profile.character.name})} style={s.card}>
  <View style={[s.surface,!!border&&s.framedSurface]}>
  <View style={[s.scene,{height}]}>
   <ProfileBorderBackdrop borderId={borderArt||directBorder?(review?reviewBorderId:renderBorderId):(reviewArtworkId??runtimeFallbackBorderId??(review?reviewBorderId:renderBorderId))} source={border} existingInset={8}>
   {review?.backgroundSources?<CardBackground sources={review.backgroundSources}/>:background?<CardBackground sources={newBackground?.variants??personalBackgroundVariants.get(renderBackgroundId)??{wide:background.source,square:background.source}}/>:base?<RegionArtwork regionId={base.region}/>:null}
   {banner?null:<View pointerEvents="none" accessible={false} style={s.shade}/>}
   {active&&draconicBackground&&draconic?<DraconicStandardEffects ember={draconic.scene.ember} kind="background" active={active} reduceMotion={reduceMotion}/>:null}
   {active&&celestialBackground?<CelestialStandardBackgroundEffects active={active} reduceMotion={reduceMotion}/>:null}
   {ambience?<StandardSetAmbience set={ambience} active={active} reduceMotion={reduceMotion}/>:effectArt?<ProfileSceneEffect art={effectArt} active={active} reduceMotion={reduceMotion}/>:effectRuntime?<ProceduralProfileSceneEffect runtime={effectRuntime} active={active} reduceMotion={reduceMotion}/>:null}
   </ProfileBorderBackdrop>
   {borderArt?.matte&&!frameLights?<View pointerEvents="none" style={{position:'absolute',top:-8,left:-8,right:-8,bottom:-8}}><ProfileCosmeticExteriorMatte source={borderArt.matte} color={review?.surroundColor??C.bg} borderId={borderArt.borderId}/></View>:null}
  {banner?<StandardSetBanner theme={banner} active={active} reduceMotion={reduceMotion} combatPower={profile.combatPower}
   portrait={<CharacterPortraitSelection classId={classId} body={profile.character.bodyPresentation} profileIconId={profile.character.profileIconId} compact style={{width:'100%',height:'100%'}}/>}
   identity={<>
    <GuildTaggedPlayerName accountId={profile.accountId} badges={profile.playerBadges} name={profile.character.name||profile.displayName} nameStyle={profile.nameStyle??undefined} reduceMotion={!active||reduceMotion} style={s.bannerName} badgeSize={11}/>
    <Text numberOfLines={1} style={[s.bannerTitle,{color:verifiedUltraLuxeTitleColor(profile.title,profile.ultraLuxeTitleId,true)??banner.accent}]}>{profile.title}</Text>
    <Text numberOfLines={1} style={s.bannerMeta}>{profileT(language,'Lv. {level}',{level:profile.character.level})} · {className}</Text>
   </>}
   guild={showGuild&&guild?<ProfileGuildAffiliation guild={guild} showcase/>:undefined}/>:<>
  <View style={[s.identityPlate,s.identityStack,{top:identityTop}]}>
   <GuildTaggedPlayerName hideBadges accountId={profile.accountId} badges={profile.playerBadges} name={profile.character.name||profile.displayName} nameStyle={profile.nameStyle??undefined} reduceMotion={!active||reduceMotion} style={s.name}/>
   <Text numberOfLines={1} style={[s.title,{color:verifiedUltraLuxeTitleColor(profile.title,profile.ultraLuxeTitleId,C.dark)??(C.dark?C.accentSoft:C.text)}]}>{profile.title}</Text>
   <View style={s.metaRow}>
    <Text numberOfLines={1} style={[s.meta,s.metaInRow]}>{profileT(language,'Lv. {level}',{level:profile.character.level})} · {className}</Text>
    {profile.combatPower!==undefined?<Text numberOfLines={1} style={s.power}>{accountText(language,'Combat power')} {profile.combatPower.toLocaleString()}</Text>:null}
   </View>
   <View style={s.identityFill}/>
   <PlayerBadgeShowcase identity={profile.playerBadges} includeNameBadges/>
  </View>
  {showGuild&&guild?<View style={[s.guildAnchor,{left:anchors.side,bottom:anchors.bottom,right:pet?anchors.guildRightWithPet:anchors.side}]}><ProfileGuildAffiliation guild={guild}/></View>:null}
  <CharacterPortraitSelection classId={classId} body={profile.character.bodyPresentation} profileIconId={profile.character.profileIconId} compact style={[s.character,{top:identityTop}]}/>
  {pet?<Image source={pet} resizeMode="contain" style={[s.pet,{right:anchors.side,bottom:anchors.bottom}]}/>:null}
  </>}
  </View>
  </View>
  {border?<ProfileFrameOverlay source={border} sceneSafe borderId={borderArt||directBorder?(review?reviewBorderId:renderBorderId):(reviewArtworkId??runtimeFallbackBorderId??(review?reviewBorderId:renderBorderId))}/>:null}
  {frameLights?<StandardSetFrameLights borderId={lightsId!} accent={frameLights.accent} rim={frameLights.rim} active={active} reduceMotion={reduceMotion}/>:borderArt?<AnimatedProfileBorderGlows art={borderArt} active={active} reduceMotion={reduceMotion}/>:borderRuntime?<ProceduralProfileBorderGlows runtime={borderRuntime} active={active} reduceMotion={reduceMotion}/>:null}
  {active&&draconicBorder&&draconic?<DraconicStandardEffects ember={draconic.scene.ember} kind="border" active={active} reduceMotion={reduceMotion}/>:null}
  {active&&celestialBorder?<CelestialStandardBorderEffects active={active} reduceMotion={reduceMotion}/>:null}
  {!review&&newLuxeBorder(renderBorderId)?<VerifiedCandidateBorderEffects id={renderBorderId} active={active} reduceMotion={reduceMotion}/>:null}
 </View>;
 const candidate=!review&&height>=205?candidateShowcase({...visualSelection,effect:profile.effectId},allowed):undefined;
 const abyssalText=candidate?.id==='ascendant-abyssal-majesty';
 if(candidate)return <VerifiedCandidateShowcase collectionId={candidate.id} combatPower={candidate.id==='ascendant-abyssal-majesty'?undefined:profile.combatPower} fullSet={candidate.fullSet} alternatePetSource={pet} active={active} reduceMotion={reduceMotion} fallback={standard}
  portrait={<CharacterPortraitSelection classId={classId} body={profile.character.bodyPresentation} profileIconId={profile.character.profileIconId} compact style={{width:'100%',height:'100%'}}/>}
  identity={<View style={abyssalText?s.draconicIdentity:s.luxeIdentity}>
   <GuildTaggedPlayerName hideBadges accountId={profile.accountId} badges={profile.playerBadges} name={profile.character.name||profile.displayName} nameStyle={profile.nameStyle??undefined} reduceMotion={!active||reduceMotion} style={abyssalText?s.draconicName:s.luxeName} badgeSize={11}/>
   <UltraLuxeTitleText title={profile.title} verified={!!candidateTitle} color={candidateTitle?.accent??'#EDEBFF'} style={abyssalText?s.draconicTitle:s.luxeTitle}/>
   <Text numberOfLines={1} style={abyssalText?s.draconicMeta:s.luxeMeta}>{profileT(language,'Lv. {level}',{level:profile.character.level})} · {className}</Text>{candidate.id==='ascendant-abyssal-majesty'&&profile.combatPower!==undefined?<Text numberOfLines={1} style={s.draconicMeta}>{profile.combatPower.toLocaleString()} CP</Text>:null}
  </View>} badges={<PlayerBadgeShowcase identity={profile.playerBadges} includeNameBadges size={12} variant="bare"/>} guild={showGuild&&guild?<ProfileGuildAffiliation guild={guild} showcase/>:undefined}/>;
 const celestial=!review&&height>=205&&ultraLuxeSceneEffectCompatible(profile.effectId,'premium:celestial-sovereign:celestial-alignment')&&visualSelection.background===CELESTIAL_IDS.background&&visualSelection.border===CELESTIAL_IDS.border?celestialAssets:undefined;
 if(!review&&draconic&&ultraLuxeSceneEffectCompatible(profile.effectId,'premium:draconic-dominion:awakening-of-the-dragon')&&visualSelection.background===DRACONIC_IDS.background&&visualSelection.border===DRACONIC_IDS.border&&height>=205){
 return <DraconicDominionPreview combatPower={profile.combatPower} fullSet={ultraLuxeVisualTier({...DRACONIC_IDS,title:'ascendant-draconic-title'},visualSelection)==='ascendant'} assets={draconic.scene} alternatePetSource={pet} petAccessibilityLabel={profileT(language,'Pet preview')} active={active} reduceMotion={reduceMotion} fallback={standard}
  portrait={<CharacterPortraitSelection classId={classId} body={profile.character.bodyPresentation} profileIconId={profile.character.profileIconId} compact style={{width:'100%',height:'100%'}}/>}
  identity={<View style={s.luxeIdentity}>
   <GuildTaggedPlayerName hideBadges accountId={profile.accountId} badges={profile.playerBadges} name={profile.character.name||profile.displayName} nameStyle={profile.nameStyle??undefined} reduceMotion={!active||reduceMotion} style={s.luxeName} badgeSize={11}/>
   <UltraLuxeTitleText title={profile.title} verified={!!verifiedTitleId} color={verifiedUltraLuxeTitleColor(profile.title,profile.ultraLuxeTitleId,true)??'#ffb76b'} style={s.luxeTitle}/>
   <Text numberOfLines={1} style={s.luxeMeta}>{profileT(language,'Lv. {level}',{level:profile.character.level})} · {className}</Text>
  </View>}
  badges={<PlayerBadgeShowcase identity={profile.playerBadges} includeNameBadges size={12} variant="bare"/>}
  guild={showGuild&&guild?<ProfileGuildAffiliation guild={guild} showcase/>:undefined}/>;
 }
 if(!celestial)return standard;
 return <CelestialSovereignPreview fullSet={ultraLuxeVisualTier({...CELESTIAL_IDS,title:'ascendant-celestial-title'},visualSelection)==='ascendant'} assets={celestial.scene} alternatePetSource={pet} petAccessibilityLabel={profileT(language,'Pet preview')} active={active} reduceMotion={reduceMotion} fallback={standard}
  portrait={<CharacterPortraitSelection classId={classId} body={profile.character.bodyPresentation} profileIconId={profile.character.profileIconId} compact style={{width:'100%',height:'100%'}}/>}
  identity={<View style={s.celestialIdentity}>
   <GuildTaggedPlayerName hideBadges accountId={profile.accountId} badges={profile.playerBadges} name={profile.character.name||profile.displayName} nameStyle={profile.nameStyle??undefined} reduceMotion={!active||reduceMotion} style={s.celestialName}/>
   <UltraLuxeTitleText title={profile.title} verified={!!verifiedTitleId} color={verifiedUltraLuxeTitleColor(profile.title,profile.ultraLuxeTitleId,true)??'#efd69b'} style={s.celestialTitle}/>
   <View style={s.celestialMetaRow}><Text numberOfLines={1} style={s.celestialMeta}>{profileT(language,'Lv. {level}',{level:profile.character.level})} · {className}</Text>{profile.combatPower!==undefined?<Text numberOfLines={1} style={s.celestialPower}>{profile.combatPower.toLocaleString()}</Text>:null}</View>
   <PlayerBadgeShowcase identity={profile.playerBadges} includeNameBadges size={13} variant="bare"/>
  </View>}
  guild={showGuild&&guild?<ProfileGuildAffiliation guild={guild} showcase/>:undefined}/>;
}
function makeStyles(C:ThemeColors){return StyleSheet.create({
 ...profileShowcaseStyles(C),
 // Shared Luxe nameplate text. Three lines total 35dp, inside the 40-unit identity slot at every supported width.
 luxeIdentity:{flex:1,minWidth:0,overflow:'hidden',justifyContent:'center'},
 // Centre banner of the standard animated sets: three centred lines inside its 44dp identity slot.
 bannerName:{fontSize:12.5,lineHeight:15,includeFontPadding:false,color:'#ffffff',fontWeight:'800',flexShrink:1,minWidth:0,textAlign:'center'},
 bannerTitle:{fontSize:9.5,lineHeight:12,includeFontPadding:false,fontWeight:'700',textAlign:'center'},
 bannerMeta:{fontSize:9,lineHeight:11.5,includeFontPadding:false,color:'#cfd3e2',textAlign:'center'},
 luxeName:{fontSize:14.5,lineHeight:17,includeFontPadding:false,color:'#fff6ea',fontWeight:'800',flexShrink:1,minWidth:0},
 luxeTitle:{fontSize:11,lineHeight:13,includeFontPadding:false,fontWeight:'600'},
 luxeMeta:{fontSize:9.5,lineHeight:11.5,includeFontPadding:false,color:'rgba(255,244,236,.8)',flexShrink:1,minWidth:0},
 draconicIdentity:{flex:1,minWidth:0,overflow:'hidden'},
 draconicName:{fontSize:11,lineHeight:12,includeFontPadding:false,color:'#fff0d6',fontWeight:'800',flexShrink:1,minWidth:0},
 draconicTitle:{fontSize:9,lineHeight:10,includeFontPadding:false,color:'#ffb76b'},
 draconicMeta:{fontSize:8,lineHeight:9,includeFontPadding:false,color:'#f6d4b9',flexShrink:1,minWidth:0},
 celestialIdentity:{flex:1,minWidth:0,overflow:'hidden'},
 celestialName:{fontSize:12,lineHeight:15,color:'#fff0c8',fontWeight:'800',flexShrink:1,minWidth:0,includeFontPadding:false},
 celestialTitle:{fontSize:10,lineHeight:12,color:'#efd69b',includeFontPadding:false},
 celestialMetaRow:{flexDirection:'row',gap:3,alignItems:'baseline'},
 celestialMeta:{flex:1,minWidth:0,fontSize:9,lineHeight:12,color:'#d6e0f4',includeFontPadding:false},
 celestialPower:{flexShrink:0,fontSize:9,lineHeight:12,color:'#d6e0f4',includeFontPadding:false},
 card:{width:'100%',maxWidth:480,alignSelf:'center',position:'relative'},
 scene:{position:'relative',alignItems:'center',justifyContent:'flex-end',overflow:'hidden'},
 surface:{borderRadius:radii.lg,overflow:'hidden',backgroundColor:C.stage},
 framedSurface:{margin:8,borderRadius:4},
 guildAnchor:{position:'absolute',maxWidth:'58%',alignItems:'flex-start',zIndex:4},
 character:{position:'absolute',left:20,top:24,width:96,height:96,zIndex:2},
 pet:{position:'absolute',width:58,height:58,zIndex:3},
 /** Combat power rides on the level line rather than taking one of its own: a second line
  * pushed the badge shelf past the portrait edge it is meant to finish level with. The class
  * name gives way first, so the number a visitor came to read is never the part truncated. */
 metaRow:{flexDirection:'row',alignItems:'baseline',gap:6,marginTop:3},
 metaInRow:{flexShrink:1,minWidth:0,marginTop:0},
 power:{flexShrink:0,fontSize:8,lineHeight:14,color:C.good,fontWeight:'800',letterSpacing:.15},
});}
