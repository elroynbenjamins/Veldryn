import {memo,useMemo,type ReactNode} from 'react';
import {Animated,Image,StyleSheet,View,type ImageSourcePropType} from 'react-native';
import {luxeShowcaseCard,luxeShowcasePetBox,type LuxeCardSide} from '../../core/luxe-showcase-identity-layout';
import {LUXE_BACKDROP_SCALE,LUXE_IDLE_PHASE,LUXE_PET_BOB,LUXE_PET_SHADOW,luxeRimLight,type LuxeAccentTheme} from '../../core/luxe-showcase-accents';
import {LuxeCombatPower} from './LuxeCombatPower';
import {LuxeShowcaseAccents} from './LuxeShowcaseAccents';
import {UltraLuxeIdentityMotionProvider} from './UltraLuxeIdentityMotion';

const GLOSS=require('../../../assets/ascendant/shared/luxe_gloss.webp') as ImageSourcePropType;
const RULE=require('../../../assets/ascendant/shared/luxe_rule.webp') as ImageSourcePropType;
const SOFT=require('../../../assets/ascendant/shared/soft_glow.webp') as ImageSourcePropType;

/** One nameplate language, four materials. Geometry is shared; only colour, corner
 * radius and the portrait's cut change with the set. */
export const LUXE_CARD_THEMES={
 draconic:{fill:'rgba(34,13,18,.78)',outline:'#b9772f',accent:'#f6bd75',rim:'#ffcf8a',radius:5,portraitRadius:8,guild:'rgba(58,18,22,.92)'},
 paradox:{fill:'rgba(21,15,42,.76)',outline:'#8773af',accent:'#c4a4ff',rim:'#e2d2ff',radius:8,portraitRadius:12,guild:'rgba(33,24,50,.92)'},
 sakura:{fill:'rgba(40,18,38,.74)',outline:'#c47aa3',accent:'#f5a6c8',rim:'#ffd3e6',radius:11,portraitRadius:33,guild:'rgba(54,32,51,.92)'},
 stormforged:{fill:'rgba(10,22,36,.78)',outline:'#47779e',accent:'#63cfff',rim:'#bfeaff',radius:3,portraitRadius:5,guild:'rgba(24,42,64,.92)'},
} as const;

type Props={
 theme:LuxeAccentTheme;ratio:number;side:LuxeCardSide;clock:Animated.Value;running:boolean;fullSet:boolean;
 glow:ImageSourcePropType;particle:ImageSourcePropType;
 portrait?:ReactNode;identity:ReactNode;badges?:ReactNode;guild?:ReactNode;combatPower?:number;
};
/** The protected identity group of every Luxe showcase: plate, portrait medallion,
 * name block, badge shelf, the power crest on its top edge and the guild tab below.
 * Motion is light on the plate only; the text itself never moves or fades out. */
export const LuxeIdentityCard=memo(function LuxeIdentityCard({theme,ratio:k,side,clock,running,fullSet,glow,particle,portrait,identity,badges,guild,combatPower}:Props){
 const b=useMemo(()=>luxeShowcaseCard(side),[side]),t=LUXE_CARD_THEMES[theme];
 const box=(r:{x:number;y:number;w:number;h:number})=>({position:'absolute' as const,left:r.x*k,top:r.y*k,width:r.w*k,height:r.h*k});
 const rim=useMemo(()=>running?clock.interpolate({inputRange:LUXE_IDLE_PHASE,outputRange:luxeRimLight(theme)}):undefined,[running,clock,theme]);
 const stud=5*k,line=Math.max(1,k);
 const studs=[[b.plate.x,b.plate.y],[b.plate.x+b.plate.w,b.plate.y],[b.plate.x,b.plate.y+b.plate.h],[b.plate.x+b.plate.w,b.plate.y+b.plate.h]];
 return <>
  <View pointerEvents="none" accessible={false} style={[box(b.plate),s.clip,{backgroundColor:t.fill,borderColor:t.outline,borderWidth:line,borderRadius:t.radius*k}]}>
   <Image accessible={false} source={GLOSS} resizeMode="stretch" fadeDuration={0} style={[s.gloss,{tintColor:t.accent}]}/>
   <View style={[s.inner,{margin:2.5*k,borderRadius:Math.max(0,t.radius-2.5)*k,borderColor:t.accent}]}/>
   {running?<LuxeShowcaseAccents clock={clock} ratio={k} theme={theme} layer="plate" plate={b.plate} glow={glow} particle={particle}/>:null}
  </View>
  {rim?<Animated.View pointerEvents="none" accessible={false} style={[box(b.plate),{borderColor:t.rim,borderWidth:line,borderRadius:t.radius*k,opacity:rim}]}/>:null}
  {t.radius<=8?studs.map(([x,y],i)=><View key={i} pointerEvents="none" accessible={false} style={{position:'absolute',left:x*k-stud/2,top:y*k-stud/2,width:stud,height:stud,backgroundColor:t.accent,borderColor:t.outline,borderWidth:line*.75,transform:[{rotate:'45deg'}]}}/>):null}
  {rim&&portrait!=null?<Animated.Image accessible={false} source={SOFT} resizeMode="stretch" fadeDuration={0} style={[box({x:b.portrait.x-9,y:b.portrait.y-9,w:b.portrait.w+18,h:b.portrait.h+18}),{tintColor:t.accent,opacity:Animated.multiply(rim,.5)}]}/>:null}
  {portrait!=null?<View style={[box(b.portrait),s.clip,{borderColor:t.accent,borderWidth:1.5*k,borderRadius:t.portraitRadius*k,backgroundColor:t.fill}]}>{portrait}</View>:null}
  <UltraLuxeIdentityMotionProvider clock={clock} fullSet={fullSet} active={running}>
   <View style={[box(portrait!=null?b.identity:{...b.identity,x:b.plate.x+12,w:b.plate.w-24}),s.identity]}>{identity}</View>
   {badges!=null?<>
    <Image accessible={false} source={RULE} resizeMode="stretch" fadeDuration={0} style={[box(b.rule),{tintColor:t.accent,opacity:.55}]}/>
    <View style={[box(b.badges),s.badges]}>{badges}</View>
   </>:null}
  </UltraLuxeIdentityMotionProvider>
  {guild!=null?<View style={[box(b.guild),s.guild,{backgroundColor:t.guild,borderColor:t.outline,borderWidth:line,borderBottomLeftRadius:Math.max(4,t.radius)*k,borderBottomRightRadius:Math.max(4,t.radius)*k}]}>{guild}</View>:null}
  <LuxeCombatPower value={combatPower} ratio={k} theme={theme} box={b.power}/>
  {running?<LuxeShowcaseAccents clock={clock} ratio={k} theme={theme} layer="card" plate={b.plate} glow={glow} particle={particle} omit={portrait!=null?undefined:'portrait-'}/>:null}
 </>;
});

/** The showcase painting. While motion runs it breathes with a slow push-in on the scene
 * clock; otherwise it is a plain image and no animated node exists. */
export const LuxeBackdrop=memo(function LuxeBackdrop({source,clock,running,resizeMode='cover'}:{source:ImageSourcePropType;clock:Animated.Value;running:boolean;resizeMode?:'cover'|'stretch'}){
 const scale=useMemo(()=>running?clock.interpolate({inputRange:LUXE_IDLE_PHASE,outputRange:LUXE_BACKDROP_SCALE}):undefined,[running,clock]);
 if(!scale)return <Image accessible={false} source={source} fadeDuration={0} resizeMode={resizeMode} style={s.backdrop}/>;
 return <Animated.Image accessible={false} source={source} fadeDuration={0} resizeMode={resizeMode} style={[s.backdrop,{transform:[{scale}]}]}/>;
});
/** An ordinary pet on the open side of the artwork: grounded by a soft shadow and
 * given the same slow breath as the scene. Static when motion is off. */
export const LuxeShowcasePet=memo(function LuxeShowcasePet({source,label,ratio:k,cardSide,clock,running}:{source:ImageSourcePropType;label?:string;ratio:number;cardSide:'left'|'right';clock:Animated.Value;running:boolean}){
 const p=luxeShowcasePetBox(cardSide);
 const motion=useMemo(()=>running?{
  bob:clock.interpolate({inputRange:LUXE_IDLE_PHASE,outputRange:LUXE_PET_BOB.map(v=>v*k)}),
  shadow:clock.interpolate({inputRange:LUXE_IDLE_PHASE,outputRange:LUXE_PET_SHADOW}),
 }:undefined,[running,clock,k]);
 const at={position:'absolute' as const,left:p.x*k,top:p.y*k,width:p.w*k,height:p.h*k};
 const shadow={position:'absolute' as const,left:(p.x+5)*k,top:(p.y+p.h-9)*k,width:(p.w-10)*k,height:13*k,tintColor:'#000000'};
 // Still artwork is a plain image: no animated node exists unless motion is running.
 if(!motion)return <>
  <Image accessible={false} source={SOFT} resizeMode="stretch" fadeDuration={0} style={[shadow,{opacity:.34}]}/>
  <Image accessible={!!label} accessibilityLabel={label} source={source} resizeMode="contain" fadeDuration={0} style={at}/>
 </>;
 return <>
  <Animated.Image accessible={false} source={SOFT} resizeMode="stretch" fadeDuration={0} style={[shadow,{opacity:motion.shadow}]}/>
  <Animated.Image accessible={!!label} accessibilityLabel={label} source={source} resizeMode="contain" fadeDuration={0} style={[at,{transform:[{translateY:motion.bob}]}]}/>
 </>;
});
const s=StyleSheet.create({
 clip:{overflow:'hidden'},
 backdrop:{position:'absolute',left:0,top:0,width:'100%',height:'100%'},
 gloss:{position:'absolute',left:0,top:0,width:'100%',height:'58%',opacity:.13},
 inner:{...StyleSheet.absoluteFill,borderWidth:StyleSheet.hairlineWidth,opacity:.34},
 identity:{overflow:'hidden',justifyContent:'center'},
 badges:{alignItems:'flex-start',justifyContent:'center',overflow:'hidden'},
 guild:{justifyContent:'center',alignItems:'stretch',overflow:'hidden',borderTopWidth:0},
});
