import {contentText} from '../i18n/content-text';
import {memo,startTransition,useDeferredValue,useEffect,useMemo,useRef,useState} from 'react';
import {Image,Pressable,ScrollView,StyleSheet,Text,View,useWindowDimensions,type ImageSourcePropType} from 'react-native';
import type {GameState} from '../core/types';
import {COSMETIC_STORE_SETS,cosmeticStoreOwnedPieces,type CosmeticStorePieceKind,type CosmeticStoreSet} from '../content/cosmetic-set-store';
import {combatPowerRating} from '../core/combat-power';
import type {PublicPlayerProfileV43} from '../online/profile-extension-v43';
import {profileText} from '../i18n/profile';
import {useGameLanguage} from '../i18n/GameLanguageProvider';
import {useGameTheme} from '../theme/ThemeContext';
import {radii,typography,type ThemeColors} from '../theme/theme';
import {PublicProfileScene} from './PublicProfileScene';
import {PlayerStyledName} from './PlayerStyledName';
import {ProfileIcon} from './ProfileIcon';
import {newLuxeBackground} from '../theme/ultra-luxe-candidate-art';
import {personalBackgroundVariants} from '../theme/card-background-assets';
import {profileBackgroundPreviewById} from '../theme/profile-background-assets';
import {standardSetNameStyle,ultraLuxeGradient} from '../core/ultra-luxe-name-gradients';
import type {PlayerNameStylePreference} from '../core/player-name-style';

const PIECE_LABEL:Record<CosmeticStorePieceKind,string>={frame:'ANIMATED FRAME',background:'BACKGROUND',effect:'SCENE EFFECT',portrait:'PORTRAIT',title:'TITLE',badge:'BADGE',name:'NAME STYLE'};
/** The name colours a set brings: an animated name style for Luxe sets, one solid
 * colour matched to the set for the others. */
function previewNameStyle(set:CosmeticStoreSet):PlayerNameStylePreference|undefined{
 const id=set.pieces.find(piece=>piece.kind==='name')?.id,solid=standardSetNameStyle(id),gradient=ultraLuxeGradient(id);
 return solid?{mode:'solid',solidColor:solid.color,animation:'none'}:gradient?{mode:'gradient',gradientColors:[...gradient.colors],animation:'flow'}:undefined;
}
const TIER_GROUPS:readonly {tier:CosmeticStoreSet['tier'];title:string;note:string}[]=[
 {tier:'luxe',title:'Luxe sets',note:'Signature scene, title, badge and animated name colours.'},
 {tier:'standard',title:'Premium sets',note:'Animated frame, background, scene effect, two portraits and a matching name colour.'},
];
/** The player's own hero wearing a set, for the Store preview only. Built on the device,
 * never sent anywhere, and it unlocks nothing: equipping still needs real ownership. */
function previewProfile(state:GameState,set:CosmeticStoreSet,portrait:0|1):PublicPlayerProfileV43{
 const language=state.settings.language;
 const hero=state.character!;
 return {accountId:'store-preview',displayName:hero.name,visibility:'public',combatPower:combatPowerRating(state).total,
  character:{id:'store-preview',name:hero.name,classId:hero.classId,level:hero.level,bodyPresentation:portrait===0?'female':'male',profileIconId:set.portraitIds[portrait]},
  title:set.titleName??hero.profileTitle??contentText(language,'New Adventurer'),ultraLuxeTitleId:set.titleId??null,
  ultraLuxeAppearanceVerified:set.tier==='luxe',ultraLuxeAppearanceVersion:set.tier==='luxe'?2:undefined,cosmeticsPreview:set.tier==='standard',
  backgroundId:set.backgroundId,borderId:set.borderId,effectId:set.effectId,petId:null,bio:'',nameStyle:previewNameStyle(set),
  achievementShowcaseIds:[],collectionShowcase:[],recordShowcaseIds:[],masteryShowcaseActionIds:[],revision:0};
}
const LUXE_GOLD='#E9C46A',INK='#070A12';
type Tier=CosmeticStoreSet['tier'];
const firstOf=(tier:Tier)=>COSMETIC_STORE_SETS.find(row=>row.tier===tier)??COSMETIC_STORE_SETS[0];
/** A set accent at a given opacity. Accents are six-digit hex colours. */
const tint=(hex:string,opacity:number)=>hex+Math.round(opacity*255).toString(16).padStart(2,'0');
/** The set's own background painting, used as the face of its Store card. */
function setArt(set:CosmeticStoreSet):ImageSourcePropType|undefined{
 return newLuxeBackground(set.backgroundId)?.variants.wide??personalBackgroundVariants.get(set.backgroundId)?.wide??profileBackgroundPreviewById.get(set.backgroundId)?.source;
}
/** One set tried on the player's profile. Every set keeps its scene mounted so switching
 * is a visibility change, not a rebuild: only the shown scene runs its animation. */
const SetStage=memo(function SetStage({state,set,portrait,shown,running,height}:{state:GameState;set:CosmeticStoreSet;portrait:0|1;shown:boolean;running:boolean;height:number}){
 const profile=useMemo(()=>state.character?previewProfile(state,set,portrait):undefined,[state,set,portrait]);
 const reduceMotion=state.settings.reduceMotion;
 // Showing a set only flips this wrapper; the scene itself is untouched by the swap.
 const scene=useMemo(()=>profile?<PublicProfileScene profile={profile} height={height} showGuild={false} active={running} reduceMotion={reduceMotion}/>:null,[profile,height,running,reduceMotion]);
 return <View pointerEvents={shown?'auto':'none'} accessibilityElementsHidden={!shown} importantForAccessibility={shown?'auto':'no-hide-descendants'} style={shown?undefined:stageHidden.layer}>{scene}</View>;
});
const stageHidden=StyleSheet.create({layer:{position:'absolute',top:0,left:0,right:0,opacity:0}});
/** Store catalogue of the animated profile sets. Each set is tried on the player's own
 * profile before buying. Prices and the purchase itself come from the Store screen; this
 * component only shows them and writes no entitlement. */
type CosmeticCatalogProps={state:GameState;priceOf?:(sku:string)=>string|undefined;onBuy?:(sku:string)=>void;buying?:boolean};
export function StoreCosmeticsCatalog({state,priceOf,onBuy,buying}:CosmeticCatalogProps){
 const C=useGameTheme(),s=useMemo(()=>styles(C),[C]);
 const language=useGameLanguage(),copy=(source:string)=>profileText(language,source);
 const {width}=useWindowDimensions();
 // Each tier keeps its own preview and its own picked set; the last one touched is the
 // set the piece list and the buy bar describe, and the only one that animates.
 const [picked,setPicked]=useState<Record<Tier,string>>(()=>({luxe:firstOf('luxe').id,standard:firstOf('standard').id}));
 const [portraits,setPortraits]=useState<Record<Tier,0|1>>({luxe:0,standard:0}),[activeTier,setActiveTier]=useState<Tier>(COSMETIC_STORE_SETS[0].tier);
 const pickedSet=(tier:Tier)=>COSMETIC_STORE_SETS.find(row=>row.id===picked[tier])??firstOf(tier);
 const set=pickedSet(activeTier);
 const owned=cosmeticStoreOwnedPieces(state,set),setOwned=owned.size===set.pieces.length,nameStyle=previewNameStyle(set);
 const price=priceOf?.(set.sku),canBuy=!setOwned&&!!onBuy&&!!price&&!buying;
 const sceneHeight=Math.max(205,Math.round(Math.min(480,width-32)*205/340));
 const classId=state.character?.classId;
 // Sets are readied one at a time behind the shown one, so the first tap on any card
 // finds its art decoded and its scene already laid out.
 const [ready,setReady]=useState(0),seen=useRef(new Set<string>()).current;
 seen.add(picked.luxe);seen.add(picked.standard);
 useEffect(()=>{if(ready>=COSMETIC_STORE_SETS.length)return;const timer=setTimeout(()=>startTransition(()=>setReady(ready+1)),220);return()=>clearTimeout(timer);},[ready]);
 const warming=ready<COSMETIC_STORE_SETS.length?COSMETIC_STORE_SETS[ready]?.id:undefined;
 // The tapped set appears at once; starting its animation follows without blocking the tap.
 const runningId=useDeferredValue(set.id);
 return <View style={s.root}>
  <View><Text accessibilityRole="header" style={s.title}>{copy("Animated Profile Sets")}</Text><Text style={s.copy}>{copy("Tap a set to try it on your own profile.")}</Text></View>

  {TIER_GROUPS.map(group=>{
   const luxe=group.tier==='luxe',rows=COSMETIC_STORE_SETS.filter(row=>row.tier===group.tier);
   const shown=pickedSet(group.tier),live=group.tier===activeTier,portrait=portraits[group.tier];
   const tierColor=luxe?LUXE_GOLD:shown.accent,faces=shown.pieces.filter(piece=>piece.kind==='portrait');
   const stage=<View style={[s.stage,{borderColor:tint(shown.accent,live?.7:.3),shadowColor:shown.accent,shadowOpacity:live?.45:0,elevation:live?5:0}]}>
    <View>{rows.map(row=>{const index=COSMETIC_STORE_SETS.indexOf(row);return row.id===shown.id||index<=ready||seen.has(row.id)
     ?<SetStage key={row.id} state={state} set={row} portrait={row.id===shown.id?portrait:0} shown={row.id===shown.id} running={row.id===runningId||row.id===warming} height={sceneHeight}/>:null;})}</View>
    <View style={s.stageFoot}>
     <View style={s.flex}>
      <View style={[s.tier,{borderColor:tint(tierColor,.6),backgroundColor:tint(tierColor,.14)}]}><Text style={[s.tierText,{color:tierColor}]}>{copy(luxe?'Luxe set':'Premium set')}</Text></View>
      <Text style={[s.setName,{color:shown.accent}]}>{contentText(language,shown.name)}</Text><Text style={s.stageCopy}>{copy(shown.tagline)}</Text>
     </View>
     {classId?<View accessibilityRole="radiogroup" accessibilityLabel={copy("Preview portrait")} style={s.portraits}>
      {faces.map((piece,index)=><Pressable key={piece.id} accessibilityRole="radio" accessibilityState={{selected:portrait===index}} accessibilityLabel={contentText(language,piece.name)} onPress={()=>{setPortraits(now=>({...now,[group.tier]:index as 0|1}));setActiveTier(group.tier);}}
       style={({pressed})=>[s.portrait,{borderColor:portrait===index?shown.accent:tint('#ffffff',.18),opacity:portrait===index?1:.55},pressed&&s.pressed]}>
       <ProfileIcon id={piece.id} classId={classId} size={44}/>
      </Pressable>)}
     </View>:null}
    </View>
   </View>;
   const cards=rows.map(row=>{
    const on=row.id===shown.id,have=cosmeticStoreOwnedPieces(state,row).size===row.pieces.length,art=setArt(row),edge=luxe?LUXE_GOLD:row.accent;
    return <Pressable key={row.id} accessibilityRole="tab" accessibilityState={{selected:on}} accessibilityLabel={contentText(language,row.name)} onPress={()=>{if(row.id!==shown.id){setPicked(now=>({...now,[group.tier]:row.id}));setPortraits(now=>({...now,[group.tier]:0}));}setActiveTier(group.tier);}}
     style={({pressed})=>[luxe?s.luxeCard:s.card,{borderColor:on?edge:tint(edge,.32),shadowColor:edge,shadowOpacity:on?.55:0,elevation:on?6:0},pressed&&s.pressed]}>
     {art?<Image source={art} resizeMode="cover" style={s.cardArt}/>:null}
     <View style={[s.cardVeil,{opacity:on?0:.34}]}/>
     <View style={s.cardFade}/><View style={s.cardPlate}/>
     {luxe?<View style={s.luxeMark}><Text style={s.luxeMarkText}>{copy("Luxe")}</Text></View>:null}
     {have?<View style={s.ownedMark}><Text style={s.ownedText}>{copy("Owned")}</Text></View>:null}
     <View style={luxe?s.cardFoot:s.cardStack}>
      {classId?<View style={[luxe?s.luxeFace:s.face,{borderColor:row.accent}]}><ProfileIcon id={row.portraitIds[0]} classId={classId} size={luxe?40:30}/></View>:null}
      <View style={luxe?s.flex:undefined}><Text numberOfLines={2} style={[luxe?s.luxeName:s.cardName,{color:on?'#ffffff':'#e6e9f2'}]}>{contentText(language,row.name)}</Text>{luxe?<Text numberOfLines={1} style={[s.cardTag,{color:row.accent}]}>{copy(row.tagline)}</Text>:null}</View>
     </View>
     {on?<View style={[s.cardBar,{backgroundColor:edge}]}/>:null}
    </Pressable>;
   });
   return <View key={group.tier} style={s.group}>
    <View style={s.groupHead}><View style={[s.groupRule,{backgroundColor:luxe?LUXE_GOLD:C.accent}]}/><View style={s.flex}><Text accessibilityRole="header" style={[s.groupTitle,luxe&&{color:LUXE_GOLD}]}>{copy(group.title)}</Text><Text style={s.copy}>{copy(group.note)}</Text></View></View>
    {stage}
    {luxe?<View accessibilityRole="tablist" accessibilityLabel={copy(group.title)} style={s.luxeRow}>{cards}</View>
     :<ScrollView horizontal showsHorizontalScrollIndicator={false} accessibilityRole="tablist" accessibilityLabel={copy(group.title)} contentContainerStyle={s.rail} showsVerticalScrollIndicator={false}>{cards}</ScrollView>}
   </View>;
  })}

  <View style={[s.panel,{borderColor:tint(set.accent,.35)}]}>
   <View style={s.between}><View style={s.flex}><Text style={s.cardTitle}>{copy("What you get")}</Text><Text numberOfLines={1} style={[s.panelSet,{color:set.accent}]}>{contentText(language,set.name)}</Text></View><Text style={[s.count,{color:setOwned?C.good:set.accent}]}>{set.pieces.length} {copy("pieces")}</Text></View>
   {set.pieces.map((piece,index)=><View key={piece.id} style={[s.row,index>0&&{borderTopWidth:StyleSheet.hairlineWidth,borderTopColor:C.line}]}>
    <View style={[s.rowBar,{backgroundColor:owned.has(piece.id)?C.good:set.accent}]}/>
    <View style={s.flex}><Text style={[s.rowLabel,{color:set.accent}]}>{copy(PIECE_LABEL[piece.kind])}</Text>{piece.kind==='name'&&state.character&&nameStyle?<PlayerStyledName fit numberOfLines={1} name={state.character.name} nameStyle={nameStyle} reduceMotion={state.settings.reduceMotion} style={s.rowName}/>:<Text style={s.rowName}>{contentText(language,piece.name)}</Text>}</View>
    <Text style={[s.status,{color:owned.has(piece.id)?C.good:C.muted}]}>{copy(owned.has(piece.id)?'OWNED':'INCLUDED')}</Text>
   </View>)}
   <Text style={s.copy}>{copy("Sold as a complete set. Once owned, every piece can be equipped on its own and mixed with your other cosmetics.")}</Text>
  </View>

  {setOwned?<View accessibilityRole="button" accessibilityState={{disabled:true}} style={[s.buy,{borderColor:C.good,backgroundColor:tint(LUXE_GOLD,.06)}]}>
   <Text style={[s.buyText,{color:C.good}]}>{copy('You own this set')}</Text>
  </View>
  :price?<Pressable accessibilityRole="button" accessibilityState={{disabled:!canBuy}} onPress={canBuy?()=>onBuy!(set.sku):undefined}
   style={({pressed})=>[s.buy,{borderColor:set.accent,backgroundColor:tint(set.accent,pressed?.3:.16),opacity:canBuy?1:.6}]}>
   <Text style={[s.buyText,{color:set.accent}]}>{buying?copy('Purchasing…'):price}</Text><Text style={s.stageCopy}>{contentText(language,set.name)}</Text>
  </Pressable>
  :<View accessibilityRole="button" accessibilityState={{disabled:true}} style={[s.buy,{borderColor:set.accent,backgroundColor:tint(set.accent,.16)}]}>
   <Text style={[s.buyText,{color:set.accent}]}>{copy('Not on sale yet')}</Text>
   <Text style={s.stageCopy}>{copy("The price will appear here when the set goes on sale.")}</Text>
  </View>}

  <View style={s.support}><Text style={s.supportText}>{copy("Support Veldryn and look cool doing it. Every cosmetic purchase helps the game grow — no gameplay advantages, just style.")}</Text></View>
 </View>;
}
function styles(C:ThemeColors){return StyleSheet.create({
 root:{gap:14},flex:{flex:1,minWidth:0},between:{flexDirection:'row',alignItems:'center',justifyContent:'space-between',gap:8},pressed:{opacity:.78,transform:[{scale:.98}]},
 title:{...typography.title,color:C.text},copy:{fontSize:11.5,lineHeight:17,color:C.muted},
 stage:{gap:10,padding:8,borderWidth:1,borderRadius:radii.md,backgroundColor:INK,shadowRadius:14,shadowOffset:{width:0,height:0},},
 stageFoot:{flexDirection:'row',alignItems:'center',gap:10,paddingHorizontal:4,paddingBottom:2},stageCopy:{fontSize:11.5,lineHeight:17,color:'#aab1c4'},
 tier:{alignSelf:'flex-start',paddingHorizontal:7,paddingVertical:2,borderWidth:1,borderRadius:radii.sm,marginBottom:3},tierText:{fontSize:9.5,lineHeight:13,fontWeight:'900',letterSpacing:.4},
 setName:{fontSize:20,lineHeight:25,fontWeight:'900'},
 portraits:{flexDirection:'row',gap:7},portrait:{width:48,height:48,alignItems:'center',justifyContent:'center',overflow:'hidden',borderWidth:2,borderRadius:24,backgroundColor:INK},
 group:{gap:9},groupHead:{flexDirection:'row',alignItems:'stretch',gap:8},groupRule:{width:3,borderRadius:2},groupTitle:{fontSize:15,lineHeight:20,fontWeight:'900',color:C.text},
 rail:{gap:9,paddingRight:4,paddingVertical:3,paddingLeft:1},luxeRow:{flexDirection:'row',gap:9},
 card:{width:116,height:150,overflow:'hidden',borderWidth:1.5,borderRadius:radii.md,backgroundColor:INK,shadowRadius:9,shadowOffset:{width:0,height:0}},
 luxeCard:{flex:1,minWidth:0,height:156,overflow:'hidden',borderWidth:2,borderRadius:radii.md,backgroundColor:INK,shadowRadius:12,shadowOffset:{width:0,height:0}},
 cardArt:{position:'absolute',top:0,left:0,width:'100%',height:'100%'},cardVeil:{position:'absolute',top:0,left:0,right:0,bottom:0,backgroundColor:INK},
 cardFade:{position:'absolute',left:0,right:0,bottom:50,height:22,backgroundColor:tint(INK,.4)},cardPlate:{position:'absolute',left:0,right:0,bottom:0,height:54,backgroundColor:tint(INK,.8)},
 cardFoot:{position:'absolute',left:7,right:7,bottom:8,flexDirection:'row',alignItems:'center',gap:6},cardStack:{position:'absolute',left:7,right:7,bottom:8,gap:4},cardBar:{position:'absolute',left:0,right:0,bottom:0,height:3},
 face:{width:32,height:32,overflow:'hidden',alignItems:'center',justifyContent:'center',borderWidth:1.5,borderRadius:16,backgroundColor:INK},
 luxeFace:{width:42,height:42,overflow:'hidden',alignItems:'center',justifyContent:'center',borderWidth:1.5,borderRadius:21,backgroundColor:INK},
 cardName:{fontSize:11,lineHeight:14,fontWeight:'900'},luxeName:{fontSize:13,lineHeight:17,fontWeight:'900'},cardTag:{fontSize:9.5,lineHeight:13,fontWeight:'700'},
 luxeMark:{position:'absolute',top:7,left:7,paddingHorizontal:7,paddingVertical:2,borderRadius:radii.sm,backgroundColor:LUXE_GOLD},luxeMarkText:{fontSize:9.5,lineHeight:13,fontWeight:'900',letterSpacing:.4,color:'#2a1d00'},
 ownedMark:{position:'absolute',top:7,right:7,paddingHorizontal:6,paddingVertical:2,borderRadius:radii.sm,backgroundColor:tint(INK,.82)},ownedText:{fontSize:9,lineHeight:12,fontWeight:'900',color:C.good},
 panel:{gap:4,padding:12,borderWidth:1,borderRadius:radii.md,backgroundColor:C.panelRaised},cardTitle:{fontSize:14,lineHeight:19,fontWeight:'900',color:C.text},panelSet:{fontSize:12,lineHeight:16,fontWeight:'900'},count:{fontSize:11,lineHeight:15,fontWeight:'900'},
 row:{flexDirection:'row',alignItems:'center',gap:10,paddingVertical:8},rowBar:{width:3,alignSelf:'stretch',borderRadius:2},
 rowLabel:{fontSize:8.5,lineHeight:12,fontWeight:'900',letterSpacing:.5},rowName:{fontSize:12.5,lineHeight:17,fontWeight:'800',color:C.text},status:{fontSize:8.5,lineHeight:12,fontWeight:'900'},
 support:{alignItems:'center',paddingVertical:8,paddingHorizontal:12},supportText:{fontSize:11,lineHeight:16,textAlign:'center',color:C.muted},
 buy:{gap:2,minHeight:58,alignItems:'center',justifyContent:'center',padding:10,borderWidth:1.5,borderRadius:radii.md},buyText:{fontSize:15,lineHeight:20,fontWeight:'900'},
});}
