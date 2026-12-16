import {useEffect,useMemo,useState} from 'react';
import {Text,type StyleProp,type TextStyle} from 'react-native';
import {renderedPlayerNameColors} from './player-name-render-colors';
import type {PlayerNameStylePreference} from '../core/player-name-style';
import {ULTRA_LUXE_NAME_TICK_MS,ULTRA_LUXE_NAME_CYCLE_MS,ultraLuxeGradientForColors} from '../core/ultra-luxe-name-gradients';
import {subscribeSharedTicker,useMotionEnabled} from './anim/motion';

const DEFAULT_NAME_STYLE:PlayerNameStylePreference={mode:'default',animation:'none'};

/** A fitted name shrinks rather than clipping. The floor has to clear the worst
 * real case: a 20-character name at fontSize 21 wants ~230px, and the profile
 * identity plate is only ~160px wide on a 320pt device, so .72 still cut names
 * off there. */
export const NAME_MIN_FONT_SCALE=.6;
export function PlayerStyledName({name,nameStyle,reduceMotion=false,style,numberOfLines=1,fit=false}:{name:string;nameStyle?:PlayerNameStylePreference;reduceMotion?:boolean;style?:StyleProp<TextStyle>;numberOfLines?:number;fit?:boolean}){
 const normalized=nameStyle??DEFAULT_NAME_STYLE;
 const animated=useMotionEnabled(reduceMotion,normalized.mode==='gradient'&&normalized.animation!=='none');
 const [phase,setPhase]=useState(0);
 const luxe=normalized.animation==='flow'&&!!ultraLuxeGradientForColors(normalized.gradientColors);
 useEffect(()=>{
  if(!animated){setPhase(0);return;}
  // One shared interval for every animated name; it sleeps while the app is in the background.
  return subscribeSharedTicker(ULTRA_LUXE_NAME_TICK_MS,()=>setPhase(value=>(value+(luxe?ULTRA_LUXE_NAME_TICK_MS/ULTRA_LUXE_NAME_CYCLE_MS:.035))%1));
 },[animated,luxe]);
 const colors=useMemo(()=>renderedPlayerNameColors(name,normalized,animated?phase:0),[name,normalized,phase,animated]);
 if(!colors.length)return <Text numberOfLines={numberOfLines} adjustsFontSizeToFit={fit} minimumFontScale={NAME_MIN_FONT_SCALE} style={style}>{name}</Text>;
 return <Text numberOfLines={numberOfLines} adjustsFontSizeToFit={fit} minimumFontScale={NAME_MIN_FONT_SCALE} style={style}>{Array.from(name).map((char,index)=><Text key={index} style={{color:colors[index]}}>{char}</Text>)}</Text>;
}
