import {useMemo,useState} from 'react';
import {Pressable,ScrollView,StyleSheet,Text,View,useWindowDimensions} from 'react-native';
import type {GameState} from '../core/types';
import {COSMETIC_STORE_SETS,cosmeticStoreOwnedPieces,type CosmeticStorePieceKind,type CosmeticStoreSet} from '../content/cosmetic-set-store';
import {combatPowerRating} from '../core/combat-power';
import type {PublicPlayerProfileV43} from '../online/profile-extension-v43';
import {profileText} from '../i18n/profile';
import {useGameLanguage} from '../i18n/GameLanguageProvider';
import {useGameTheme} from '../theme/ThemeContext';
import {radii,typography,type ThemeColors} from '../theme/theme';
import {PublicProfileScene} from './PublicProfileScene';

const PIECE_LABEL:Record<CosmeticStorePieceKind,string>={frame:'ANIMATED FRAME',background:'BACKGROUND',effect:'SCENE EFFECT',portrait:'PORTRAIT',title:'TITLE',badge:'BADGE',name:'NAME STYLE'};
/** The player's own hero wearing a set, for the Store preview only. Built on the device,
 * never sent anywhere, and it unlocks nothing: equipping still needs real ownership. */
function previewProfile(state:GameState,set:CosmeticStoreSet,portrait:0|1):PublicPlayerProfileV43{
 const hero=state.character!;
 return {accountId:'store-preview',displayName:hero.name,visibility:'public',combatPower:combatPowerRating(state).total,
  character:{id:'store-preview',name:hero.name,classId:hero.classId,level:hero.level,bodyPresentation:portrait===0?'female':'male',profileIconId:set.portraitIds[portrait]},
  title:set.titleName??hero.profileTitle??'New Adventurer',ultraLuxeTitleId:set.titleId??null,
  ultraLuxeAppearanceVerified:set.tier==='luxe',ultraLuxeAppearanceVersion:set.tier==='luxe'?2:undefined,cosmeticsPreview:set.tier==='standard',
  backgroundId:set.backgroundId,borderId:set.borderId,effectId:set.effectId,petId:null,bio:'',
  achievementShowcaseIds:[],collectionShowcase:[],recordShowcaseIds:[],masteryShowcaseActionIds:[],revision:0};
}
/** Store screen padding (12dp each side) plus the stage border (1dp each side). */
const STAGE_OUTER_INSET=26;
type CosmeticCatalogProps={state:GameState;priceOf?:(sku:string)=>string|undefined;onBuy?:(sku:string)=>void;buying?:boolean};
export function StoreCosmeticsCatalog({state,priceOf,onBuy,buying}:CosmeticCatalogProps){
 const C=useGameTheme(),s=useMemo(()=>styles(C),[C]);
 const language=useGameLanguage(),copy=(source:string)=>language==='de'?profileText(language,source):source;
 const {width}=useWindowDimensions();
 const [selected,setSelected]=useState(COSMETIC_STORE_SETS[0].id),[portrait,setPortrait]=useState<0|1>(0);
 const set=COSMETIC_STORE_SETS.find(row=>row.id===selected)??COSMETIC_STORE_SETS[0];
 const owned=cosmeticStoreOwnedPieces(state,set),setOwned=owned.size===set.pieces.length;
 const profile=useMemo(()=>state.character?previewProfile(state,set,portrait):undefined,[state,set,portrait]);
 // The scene runs edge to edge inside the stage border. On a 360dp phone that leaves it
 // 334dp, above the 320dp a Luxe showcase needs; with the old inner padding it was 318dp
 // and every Luxe set silently previewed as its plain fallback.
 const sceneHeight=Math.max(205,Math.round(Math.min(480,width-STAGE_OUTER_INSET)*205/340));
 const portraits=set.pieces.filter(piece=>piece.kind==='portrait');
 return <View style={s.root}>
  <View><Text accessibilityRole="header" style={s.title}>{copy("Animated Profile Sets")}</Text><Text style={s.copy}>{copy("Try any set on your own profile before you buy. Sets are owned by your whole account.")}</Text></View>

  <ScrollView horizontal showsHorizontalScrollIndicator={false} accessibilityRole="tablist" accessibilityLabel={copy("Cosmetic sets")} contentContainerStyle={s.rail} showsVerticalScrollIndicator={false}>
   {COSMETIC_STORE_SETS.map(row=>{
    const on=row.id===set.id,have=cosmeticStoreOwnedPieces(state,row).size===row.pieces.length;
    return <Pressable key={row.id} accessibilityRole="tab" accessibilityState={{selected:on}} accessibilityLabel={row.name} onPress={()=>{setSelected(row.id);setPortrait(0);}}
     style={({pressed})=>[s.tile,{borderColor:on?row.accent:C.line,backgroundColor:on?C.selection:C.panel},pressed&&s.pressed]}>
     <View style={s.tileTop}><View style={[s.swatch,{backgroundColor:row.accent}]}/><Text style={[s.tier,{color:row.tier==='luxe'?row.accent:C.muted}]}>{copy(row.tier==='luxe'?'LUXE':'STANDARD')}</Text></View>
     <Text numberOfLines={2} style={[s.tileName,{color:on?C.text:C.muted}]}>{row.name}</Text>
     {have?<Text style={[s.tileOwned,{color:C.good}]}>{copy("OWNED")}</Text>:null}
    </Pressable>;
   })}
  </ScrollView>

  <View style={[s.stage,{borderColor:set.accent}]}>
   {profile?<PublicProfileScene key={set.id} profile={profile} height={sceneHeight} showGuild={false} reduceMotion={state.settings.reduceMotion}/>:null}
   <View style={s.stageFoot}>
    <View style={s.flex}><Text style={s.eyebrow}>{copy(set.tier==='luxe'?'LUXE ANIMATED SET':'ANIMATED SET')}</Text><Text style={[s.setName,{color:set.accent}]}>{set.name}</Text><Text style={s.copy}>{copy(set.tagline)}</Text></View>
    <View accessibilityRole="radiogroup" accessibilityLabel={copy("Preview portrait")} style={s.portraits}>
     {portraits.map((piece,index)=><Pressable key={piece.id} accessibilityRole="radio" accessibilityState={{selected:portrait===index}} accessibilityLabel={piece.name} onPress={()=>setPortrait(index as 0|1)}
      style={({pressed})=>[s.portrait,{borderColor:portrait===index?set.accent:C.line,backgroundColor:portrait===index?C.selection:C.panel},pressed&&s.pressed]}>
      <Text style={[s.portraitText,{color:portrait===index?C.text:C.muted}]}>{index===0?'A':'B'}</Text>
     </Pressable>)}
    </View>
   </View>
  </View>

  <View style={s.card}>
   <View style={s.between}><Text style={s.cardTitle}>{copy("What you get")}</Text><Text style={[s.count,{color:setOwned?C.good:set.accent}]}>{set.pieces.length} {copy("pieces")}</Text></View>
   {set.pieces.map(piece=><View key={piece.id} style={s.row}>
    <View style={s.flex}><Text style={s.rowLabel}>{copy(PIECE_LABEL[piece.kind])}</Text><Text style={s.rowName}>{piece.name}</Text></View>
    <Text style={[s.status,{color:owned.has(piece.id)?C.good:C.muted}]}>{copy(owned.has(piece.id)?'OWNED':'INCLUDED')}</Text>
   </View>)}
   <Text style={s.copy}>{copy("Sold as a complete set. Once owned, every piece can be equipped on its own and mixed with your other cosmetics.")}</Text>
  </View>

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
    <Text style={s.copy}>{copy("The price will appear here when the set goes on sale.")}</Text></View>;
  })()}
  <View style={s.supportBanner}><Text style={[s.supportText,{color:C.muted}]}>{copy("Support Veldryn and look cool doing it. Every cosmetic purchase helps the game grow — no gameplay advantages, just style.")}</Text></View>
 </View>;
}
function styles(C:ThemeColors){return StyleSheet.create({
 root:{gap:12},flex:{flex:1,minWidth:0},between:{flexDirection:'row',alignItems:'center',justifyContent:'space-between',gap:8},pressed:{opacity:.72},
 title:{...typography.title,color:C.text},copy:{fontSize:11.5,lineHeight:17,color:C.muted},
 rail:{gap:8,paddingRight:4},tile:{width:104,minHeight:76,gap:4,padding:9,borderWidth:1,borderRadius:radii.md},
 tileTop:{flexDirection:'row',alignItems:'center',gap:6},swatch:{width:10,height:10,borderRadius:5},tier:{fontSize:8.5,lineHeight:12,fontWeight:'900',letterSpacing:.6},
 tileName:{fontSize:11.5,lineHeight:15,fontWeight:'800'},tileOwned:{fontSize:8.5,lineHeight:12,fontWeight:'900',letterSpacing:.5},
 stage:{gap:10,paddingBottom:10,borderWidth:1,borderRadius:radii.md,backgroundColor:C.panelRaised,overflow:'hidden'},stageFoot:{flexDirection:'row',alignItems:'center',gap:10,paddingHorizontal:12},
 eyebrow:{fontSize:9,lineHeight:13,fontWeight:'900',letterSpacing:.65,color:C.accent},setName:{fontSize:19,lineHeight:24,fontWeight:'900'},
 portraits:{flexDirection:'row',gap:6},portrait:{width:44,height:44,alignItems:'center',justifyContent:'center',borderWidth:1,borderRadius:radii.sm},portraitText:{fontSize:13,fontWeight:'900'},
 card:{gap:7,padding:11,borderWidth:1,borderColor:C.line,borderRadius:radii.md,backgroundColor:C.panelRaised},cardTitle:{fontSize:14,lineHeight:19,fontWeight:'900',color:C.text},count:{fontSize:11,lineHeight:15,fontWeight:'900'},
 row:{flexDirection:'row',alignItems:'center',justifyContent:'space-between',gap:10,paddingVertical:7,paddingHorizontal:9,borderWidth:1,borderColor:C.line,borderRadius:radii.sm,backgroundColor:C.panel},
 rowLabel:{fontSize:8.5,lineHeight:12,fontWeight:'900',letterSpacing:.5,color:C.accent},rowName:{fontSize:12,lineHeight:17,fontWeight:'800',color:C.text},status:{fontSize:8.5,lineHeight:12,fontWeight:'900'},
 buy:{gap:2,minHeight:52,alignItems:'center',justifyContent:'center',padding:10,borderWidth:1,borderRadius:radii.md,backgroundColor:C.panel},buyText:{fontSize:14,lineHeight:19,fontWeight:'900'},
 supportBanner:{alignItems:'center',paddingVertical:8,paddingHorizontal:12},supportText:{fontSize:11,lineHeight:16,textAlign:'center'},
});}
