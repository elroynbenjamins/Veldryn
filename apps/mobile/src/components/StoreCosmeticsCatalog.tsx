import {useMemo,useState} from 'react';
import {Image,Pressable,ScrollView,StyleSheet,Text,View,useWindowDimensions} from 'react-native';
import type {GameState} from '../core/types';
import {COSMETIC_STORE_SETS,cosmeticStoreOwnedPieces,type CosmeticStorePieceKind,type CosmeticStoreSet} from '../content/cosmetic-set-store';
import {combatPowerRating} from '../core/combat-power';
import type {PublicPlayerProfileV43} from '../online/profile-extension-v43';
import {profileText} from '../i18n/profile';
import {useGameLanguage} from '../i18n/GameLanguageProvider';
import {useGameTheme} from '../theme/ThemeContext';
import {radii,typography,type ThemeColors} from '../theme/theme';
import {PublicProfileScene} from './PublicProfileScene';
import {profileIconArtwork} from '../theme/profile-icon-assets';
import {STANDARD_SCENE_ART} from '../theme/profile-standard-scene-assets';
import {standardSetNameStyle,ultraLuxeGradient} from '../core/ultra-luxe-name-gradients';
import type {PlayerNameStylePreference} from '../core/player-name-style';

const PIECE_LABEL:Record<CosmeticStorePieceKind,string>={frame:'ANIMATED FRAME',background:'BACKGROUND',effect:'SCENE EFFECT',portrait:'PORTRAIT',title:'TITLE',badge:'BADGE',name:'NAME STYLE'};
const PIECE_ACCENT:Record<CosmeticStorePieceKind,string>={frame:'#63CFFF',background:'#8BC34A',effect:'#FFD54F',portrait:'#F5A6C8',title:'#B388FF',badge:'#FF8A65',name:'#F5A6C8'};
function nameStyleForSet(set:CosmeticStoreSet):PlayerNameStylePreference|undefined{
 const namePiece=set.pieces.find(p=>p.kind==='name');
 if(!namePiece)return undefined;
 const solid=standardSetNameStyle(namePiece.id);
 if(solid)return {mode:'solid',solidColor:solid.color,animation:'none'};
 const grad=ultraLuxeGradient(namePiece.id);
 if(grad)return {mode:'gradient',gradientColors:[...grad.colors],animation:'flow'};
 return undefined;
}
function previewProfile(state:GameState,set:CosmeticStoreSet,portrait:0|1):PublicPlayerProfileV43{
 const hero=state.character!;
 return {accountId:'store-preview',displayName:hero.name,visibility:'public',combatPower:combatPowerRating(state).total,
  character:{id:'store-preview',name:hero.name,classId:hero.classId,level:hero.level,bodyPresentation:portrait===0?'female':'male',profileIconId:set.portraitIds[portrait]},
  title:set.titleName??hero.profileTitle??'New Adventurer',ultraLuxeTitleId:set.titleId??null,
  ultraLuxeAppearanceVerified:set.tier==='luxe',ultraLuxeAppearanceVersion:set.tier==='luxe'?2:undefined,cosmeticsPreview:set.tier==='standard',
  backgroundId:set.backgroundId,borderId:set.borderId,effectId:set.effectId,petId:null,bio:'',
  nameStyle:nameStyleForSet(set),
  achievementShowcaseIds:[],collectionShowcase:[],recordShowcaseIds:[],masteryShowcaseActionIds:[],revision:0};
}
const STAGE_OUTER_INSET=26;
const sceneThumbById=new Map(STANDARD_SCENE_ART.map(row=>[row.id,row.thumb]));

type CosmeticCatalogProps={state:GameState;priceOf?:(sku:string)=>string|undefined;onBuy?:(sku:string)=>void;buying?:boolean};
export function StoreCosmeticsCatalog({state,priceOf,onBuy,buying}:CosmeticCatalogProps){
 const C=useGameTheme(),s=useMemo(()=>styles(C),[C]);
 const language=useGameLanguage(),copy=(source:string)=>language==='de'?profileText(language,source):source;
 const {width}=useWindowDimensions();
 const [selected,setSelected]=useState(COSMETIC_STORE_SETS[0].id),[portrait,setPortrait]=useState<0|1>(0);
 const set=COSMETIC_STORE_SETS.find(row=>row.id===selected)??COSMETIC_STORE_SETS[0];
 const owned=cosmeticStoreOwnedPieces(state,set),setOwned=owned.size===set.pieces.length;
 const profile=useMemo(()=>state.character?previewProfile(state,set,portrait):undefined,[state,set,portrait]);
 const sceneHeight=Math.max(205,Math.round(Math.min(480,width-STAGE_OUTER_INSET)*205/340));
 const portraits=set.pieces.filter(piece=>piece.kind==='portrait');
 const luxeSets=COSMETIC_STORE_SETS.filter(row=>row.tier==='luxe');
 const standardSets=COSMETIC_STORE_SETS.filter(row=>row.tier==='standard');

 return <View style={s.root}>
  <View><Text accessibilityRole="header" style={s.title}>{copy("Animated Profile Sets")}</Text><Text style={s.subtitle}>{copy("Tap a set to try it on your own profile.")}</Text></View>

  {/* ── Luxe section ── */}
  <View style={s.sectionHeader}><View style={[s.headerBar,{backgroundColor:'#F5A6C8'}]}/><View><Text accessibilityRole="header" style={[s.sectionTitle,{color:'#F5A6C8'}]}>{copy("Luxe sets")}</Text><Text style={s.sectionSub}>{copy("Signature scene, title, badge and animated name colours.")}</Text></View></View>

  {/* Luxe stage preview (the selected Luxe set's full scene) */}
  {set.tier==='luxe'&&<View style={[s.stage,{borderColor:set.accent}]}>
   {profile?<PublicProfileScene key={set.id} profile={profile} height={sceneHeight} showGuild={false} reduceMotion={state.settings.reduceMotion}/>:null}
   <View style={s.stageFoot}>
    <View style={s.flex}>
     <View style={s.badgeRow}><View style={[s.tierBadge,{borderColor:'#F5A6C8'}]}><Text style={[s.tierBadgeText,{color:'#F5A6C8'}]}>{copy("Luxe set")}</Text></View></View>
     <Text style={[s.setName,{color:set.accent}]}>{set.name}</Text><Text style={s.tagline}>{copy(set.tagline)}</Text>
    </View>
    <View accessibilityRole="radiogroup" accessibilityLabel={copy("Preview portrait")} style={s.portraits}>
     {portraits.map((piece,index)=>{const src=profileIconArtwork(piece.id);return <Pressable key={piece.id} accessibilityRole="radio" accessibilityState={{selected:portrait===index}} accessibilityLabel={piece.name} onPress={()=>setPortrait(index as 0|1)}
      style={({pressed})=>[s.portrait,{borderColor:portrait===index?set.accent:C.line,backgroundColor:portrait===index?C.selection:C.panel},pressed&&s.pressed]}>
      {src?<Image source={src} style={s.portraitImg} accessibilityLabel={copy("Profile icon")}/>:<Text style={[s.portraitFallback,{color:portrait===index?C.text:C.muted}]}>{index===0?'A':'B'}</Text>}
     </Pressable>;})}
    </View>
   </View>
  </View>}

  {/* Luxe tile rail */}
  <ScrollView horizontal showsHorizontalScrollIndicator={false} accessibilityRole="tablist" accessibilityLabel={copy("Luxe sets")} contentContainerStyle={s.rail} showsVerticalScrollIndicator={false}>
   {luxeSets.map(row=>{
    const on=row.id===set.id,have=cosmeticStoreOwnedPieces(state,row).size===row.pieces.length;
    const thumb=sceneThumbById.get(row.backgroundId);
    const icon=profileIconArtwork(row.portraitIds[0]);
    return <Pressable key={row.id} accessibilityRole="tab" accessibilityState={{selected:on}} accessibilityLabel={row.name} onPress={()=>{setSelected(row.id);setPortrait(0);}}
     style={({pressed})=>[s.luxeTile,{borderColor:on?row.accent:C.line},pressed&&s.pressed]}>
     {thumb?<Image source={thumb} style={s.luxeTileImg}/>:<View style={[s.luxeTileImg,s.luxeTilePlaceholder,{backgroundColor:row.accent+'18'}]}>
      {icon?<Image source={icon} style={s.luxeTileCenterIcon}/>:null}
     </View>}
     <View style={s.luxeTileOverlay}>
      <View style={[s.tierBadge,{borderColor:'#F5A6C8',position:'absolute',top:8,left:8}]}><Text style={[s.tierBadgeText,{color:'#F5A6C8'}]}>{copy("Luxe")}</Text></View>
      <View style={s.luxeTileFoot}>
       {icon?<Image source={icon} style={s.luxeTileIcon}/>:null}
       <View style={s.flex}><Text numberOfLines={1} style={s.luxeTileName}>{row.name}</Text><Text numberOfLines={1} style={[s.luxeTileTag,{color:row.accent}]}>{copy(row.tagline)}</Text></View>
      </View>
     </View>
     {have?<View style={[s.ownedDot,{backgroundColor:C.good}]}/>:null}
    </Pressable>;
   })}
  </ScrollView>

  {/* ── Premium / Standard section ── */}
  <View style={s.sectionHeader}><View style={[s.headerBar,{backgroundColor:'#63CFFF'}]}/><View><Text accessibilityRole="header" style={[s.sectionTitle,{color:'#63CFFF'}]}>{copy("Premium sets")}</Text><Text style={s.sectionSub}>{copy("Animated frame, background, scene effect, two portraits and a matching name colour.")}</Text></View></View>

  {/* Standard stage preview */}
  {set.tier==='standard'&&<View style={[s.stage,{borderColor:set.accent}]}>
   {profile?<PublicProfileScene key={set.id} profile={profile} height={sceneHeight} showGuild={false} reduceMotion={state.settings.reduceMotion}/>:null}
   <View style={s.stageFoot}>
    <View style={s.flex}>
     <View style={s.badgeRow}><View style={[s.tierBadge,{borderColor:'#63CFFF'}]}><Text style={[s.tierBadgeText,{color:'#63CFFF'}]}>{copy("Premium set")}</Text></View></View>
     <Text style={[s.setName,{color:set.accent}]}>{set.name}</Text><Text style={s.tagline}>{copy(set.tagline)}</Text>
    </View>
    <View accessibilityRole="radiogroup" accessibilityLabel={copy("Preview portrait")} style={s.portraits}>
     {portraits.map((piece,index)=>{const src=profileIconArtwork(piece.id);return <Pressable key={piece.id} accessibilityRole="radio" accessibilityState={{selected:portrait===index}} accessibilityLabel={piece.name} onPress={()=>setPortrait(index as 0|1)}
      style={({pressed})=>[s.portrait,{borderColor:portrait===index?set.accent:C.line,backgroundColor:portrait===index?C.selection:C.panel},pressed&&s.pressed]}>
      {src?<Image source={src} style={s.portraitImg} accessibilityLabel={copy("Profile icon")}/>:<Text style={[s.portraitFallback,{color:portrait===index?C.text:C.muted}]}>{index===0?'A':'B'}</Text>}
     </Pressable>;})}
    </View>
   </View>
  </View>}

  {/* Standard tile rail with scene thumbnails */}
  <ScrollView horizontal showsHorizontalScrollIndicator={false} accessibilityRole="tablist" accessibilityLabel={copy("Premium sets")} contentContainerStyle={s.rail} showsVerticalScrollIndicator={false}>
   {standardSets.map(row=>{
    const on=row.id===set.id,have=cosmeticStoreOwnedPieces(state,row).size===row.pieces.length;
    const thumb=sceneThumbById.get(row.backgroundId);
    const icon=profileIconArtwork(row.portraitIds[0]);
    return <Pressable key={row.id} accessibilityRole="tab" accessibilityState={{selected:on}} accessibilityLabel={row.name} onPress={()=>{setSelected(row.id);setPortrait(0);}}
     style={({pressed})=>[s.sceneTile,{borderColor:on?row.accent:C.line,borderWidth:on?2:1},pressed&&s.pressed]}>
     {thumb?<Image source={thumb} style={s.sceneTileImg}/>:<View style={[s.sceneTileImg,{backgroundColor:C.panel}]}/>}
     <View style={s.sceneTileOverlay}>
      {icon?<Image source={icon} style={s.sceneTileIcon}/>:null}
      <Text numberOfLines={1} style={s.sceneTileName}>{row.name}</Text>
     </View>
     {have?<View style={[s.ownedDot,{backgroundColor:C.good}]}/>:null}
    </Pressable>;
   })}
  </ScrollView>

  {/* ── What you get card ── */}
  <View style={s.card}>
   <View style={s.between}>
    <View><Text style={s.cardTitle}>{copy("What you get")}</Text><Text style={[s.cardSetName,{color:set.accent}]}>{set.name}</Text></View>
    <Text style={[s.count,{color:setOwned?C.good:set.accent}]}>{set.pieces.length} {copy("pieces")}</Text>
   </View>
   {set.pieces.map(piece=><View key={piece.id} style={s.row}>
    <View style={[s.rowAccent,{backgroundColor:PIECE_ACCENT[piece.kind]}]}/>
    <View style={s.flex}><Text style={[s.rowLabel,{color:PIECE_ACCENT[piece.kind]}]}>{copy(PIECE_LABEL[piece.kind])}</Text><Text style={s.rowName}>{piece.name}</Text></View>
    <Text style={[s.status,{color:owned.has(piece.id)?C.good:C.muted}]}>{copy(owned.has(piece.id)?'OWNED':'INCLUDED')}</Text>
   </View>)}
   <Text style={s.footnote}>{copy("Sold as a complete set. Once owned, every piece can be equipped on its own and mixed with your other cosmetics.")}</Text>
  </View>

  {/* ── Buy / owned / not on sale ── */}
  {(()=>{
   const price=priceOf?.(set.sku);
   const canBuy=!setOwned&&!!onBuy&&!!price&&!buying;
   if(setOwned)return <View accessibilityRole="button" accessibilityState={{disabled:true}} style={[s.buy,{borderColor:C.good}]}>
    <Text style={[s.buyText,{color:C.good}]}>{copy('You own this set')}</Text></View>;
   if(price)return <Pressable accessibilityRole="button" accessibilityState={{disabled:!canBuy}} onPress={canBuy?()=>onBuy!(set.sku):undefined}
    style={({pressed})=>[s.buy,{borderColor:set.accent,backgroundColor:pressed?C.selection:C.panel,opacity:canBuy?1:.6}]}>
    <Text style={[s.buyText,{color:set.accent}]}>{buying?copy('Purchasing…'):price}</Text></Pressable>;
   return <View accessibilityRole="button" accessibilityState={{disabled:true}} style={[s.buy,{borderColor:C.line}]}>
    <Text style={[s.buyText,{color:C.muted}]}>{copy('Not on sale yet')}</Text>
    <Text style={s.footnote}>{copy("The price will appear here when the set goes on sale.")}</Text></View>;
  })()}

  <View style={s.supportBanner}><Text style={[s.supportText,{color:C.muted}]}>{copy("Support Veldryn and look cool doing it. Every cosmetic purchase helps the game grow — no gameplay advantages, just style.")}</Text></View>
 </View>;
}
function styles(C:ThemeColors){return StyleSheet.create({
 root:{gap:14},flex:{flex:1,minWidth:0},between:{flexDirection:'row',alignItems:'flex-start',justifyContent:'space-between',gap:8},pressed:{opacity:.72},
 title:{...typography.title,color:C.text},subtitle:{fontSize:12,lineHeight:17,color:C.muted,marginTop:2},
 // Section headers
 sectionHeader:{flexDirection:'row',alignItems:'flex-start',gap:10,marginTop:6},headerBar:{width:3,borderRadius:1.5,alignSelf:'stretch',minHeight:28},
 sectionTitle:{fontSize:15,lineHeight:20,fontWeight:'900'},sectionSub:{fontSize:11.5,lineHeight:16,color:C.muted},
 // Tile rails
 rail:{gap:8,paddingRight:4},
 // Luxe tiles (large image cards)
 luxeTile:{width:200,height:120,borderRadius:radii.md,borderWidth:1,overflow:'hidden'},luxeTileImg:{...StyleSheet.absoluteFillObject,width:'100%',height:'100%'},
 luxeTileOverlay:{...StyleSheet.absoluteFillObject,justifyContent:'flex-end'},
 luxeTileFoot:{flexDirection:'row',alignItems:'center',gap:8,padding:8,paddingTop:20,
  backgroundColor:'rgba(0,0,0,0.55)'},
 luxeTileIcon:{width:32,height:32,borderRadius:16,borderWidth:1,borderColor:'rgba(255,255,255,0.3)'},luxeTilePlaceholder:{alignItems:'center',justifyContent:'center'},luxeTileCenterIcon:{width:56,height:56,borderRadius:28,opacity:0.4},
 luxeTileName:{fontSize:12,lineHeight:16,fontWeight:'900',color:'#fff'},luxeTileTag:{fontSize:10,lineHeight:14,fontWeight:'700'},
 // Standard scene tiles
 sceneTile:{width:120,height:110,borderRadius:radii.md,overflow:'hidden'},sceneTileImg:{width:'100%',height:80},
 sceneTileOverlay:{flexDirection:'row',alignItems:'center',gap:6,paddingHorizontal:6,paddingVertical:5,backgroundColor:C.panel},
 sceneTileIcon:{width:22,height:22,borderRadius:11,borderWidth:1,borderColor:C.line},sceneTileName:{fontSize:10.5,lineHeight:14,fontWeight:'800',color:C.text,flex:1},
 // Tier badge
 tierBadge:{paddingHorizontal:8,paddingVertical:2,borderRadius:4,borderWidth:1,alignSelf:'flex-start'},tierBadgeText:{fontSize:9,lineHeight:13,fontWeight:'900',letterSpacing:.5},badgeRow:{marginBottom:2},
 // Stage + scene
 stage:{gap:10,paddingBottom:10,borderWidth:1,borderRadius:radii.md,backgroundColor:C.panelRaised,overflow:'hidden'},stageFoot:{flexDirection:'row',alignItems:'center',gap:10,paddingHorizontal:12},
 setName:{fontSize:19,lineHeight:24,fontWeight:'900'},tagline:{fontSize:11.5,lineHeight:16,color:C.muted},
 // Portrait selector
 portraits:{flexDirection:'row',gap:6},portrait:{width:44,height:44,alignItems:'center',justifyContent:'center',borderWidth:1,borderRadius:22,overflow:'hidden'},
 portraitImg:{width:40,height:40,borderRadius:20},portraitFallback:{fontSize:13,fontWeight:'900'},
 // What-you-get card
 card:{gap:7,padding:11,borderWidth:1,borderColor:C.line,borderRadius:radii.md,backgroundColor:C.panelRaised},cardTitle:{fontSize:14,lineHeight:19,fontWeight:'900',color:C.text},
 cardSetName:{fontSize:12,lineHeight:16,fontWeight:'800'},count:{fontSize:11,lineHeight:15,fontWeight:'900'},
 row:{flexDirection:'row',alignItems:'center',gap:10,paddingVertical:7,paddingHorizontal:9},
 rowAccent:{width:3,borderRadius:1.5,alignSelf:'stretch',minHeight:24},
 rowLabel:{fontSize:8.5,lineHeight:12,fontWeight:'900',letterSpacing:.5},rowName:{fontSize:12,lineHeight:17,fontWeight:'800',color:C.text},status:{fontSize:8.5,lineHeight:12,fontWeight:'900'},
 footnote:{fontSize:11,lineHeight:16,color:C.muted,marginTop:2},
 // Buy button
 buy:{gap:2,minHeight:52,alignItems:'center',justifyContent:'center',padding:10,borderWidth:1,borderRadius:radii.md,backgroundColor:C.panel},buyText:{fontSize:14,lineHeight:19,fontWeight:'900'},
 // Support
 supportBanner:{alignItems:'center',paddingVertical:8,paddingHorizontal:12},supportText:{fontSize:11,lineHeight:16,textAlign:'center'},
 // Owned dot
 ownedDot:{position:'absolute',top:6,right:6,width:8,height:8,borderRadius:4},
});}
