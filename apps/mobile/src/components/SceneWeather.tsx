import {useMemo} from 'react';
import {Animated,StyleSheet,View} from 'react-native';
import type {GatheringSceneBiome} from '../core/gathering-scene';
import {BIOME_PARTICLES} from '../theme/pixel-scene-assets';
import {track,useLoopProgress} from './anim/motion';

const LOOP_MS=7_200;
type Mote={left:`${number}%`;top:`${number}%`;from:number;to:number;dx:number;dy:number;size:number;alpha:number;light?:boolean};
/** A handful of particles per region: enough to read as weather, few enough to stay cheap. */
const WEATHER:Record<'motes'|'snow'|'embers'|'sand',readonly Mote[]>={
  snow:[
    {left:'8%',top:'-4%',from:.0,to:.62,dx:14,dy:210,size:3,alpha:.85},{left:'24%',top:'-4%',from:.3,to:.96,dx:-10,dy:210,size:2,alpha:.7},
    {left:'42%',top:'-4%',from:.12,to:.7,dx:18,dy:210,size:2,alpha:.75},{left:'58%',top:'-4%',from:.44,to:.99,dx:-14,dy:210,size:3,alpha:.85},
    {left:'74%',top:'-4%',from:.04,to:.58,dx:10,dy:210,size:2,alpha:.7},{left:'90%',top:'-4%',from:.36,to:.92,dx:-16,dy:210,size:3,alpha:.8},
  ],
  embers:[
    {left:'12%',top:'96%',from:.02,to:.5,dx:16,dy:-150,size:3,alpha:.9},{left:'34%',top:'96%',from:.3,to:.84,dx:-12,dy:-170,size:2,alpha:.8,light:true},
    {left:'56%',top:'96%',from:.14,to:.6,dx:10,dy:-140,size:2,alpha:.85},{left:'72%',top:'96%',from:.5,to:.98,dx:-18,dy:-160,size:3,alpha:.9,light:true},
    {left:'88%',top:'96%',from:.24,to:.7,dx:8,dy:-150,size:2,alpha:.8},
  ],
  sand:[
    {left:'-4%',top:'58%',from:.0,to:.4,dx:260,dy:-10,size:2,alpha:.6},{left:'-4%',top:'74%',from:.22,to:.66,dx:300,dy:6,size:3,alpha:.5},
    {left:'-4%',top:'66%',from:.46,to:.86,dx:280,dy:-4,size:2,alpha:.6},{left:'-4%',top:'84%',from:.6,to:.99,dx:320,dy:-8,size:2,alpha:.5},
  ],
  motes:[
    {left:'14%',top:'70%',from:.0,to:.6,dx:10,dy:-46,size:2,alpha:.5,light:true},{left:'38%',top:'82%',from:.24,to:.86,dx:-8,dy:-54,size:2,alpha:.45},
    {left:'66%',top:'76%',from:.1,to:.7,dx:12,dy:-40,size:2,alpha:.5,light:true},{left:'86%',top:'84%',from:.42,to:.99,dx:-10,dy:-50,size:2,alpha:.45},
  ],
};

/**
 * Regional weather over a painted combat backdrop: snow, embers, blown sand or drifting motes.
 * Decorative only. It runs on the native driver and renders nothing while motion is off.
 */
export function SceneWeather({biome,enabled,rain=false}:{rain?:boolean;biome:GatheringSceneBiome;enabled:boolean}){
  const loop=useLoopProgress(rain?1300:LOOP_MS,enabled);
  const palette=BIOME_PARTICLES[biome],kind=rain?'snow':palette.ambient;
  const tracks=useMemo(()=>WEATHER[kind].map(mote=>({
    mote,
    opacity:{inputRange:[0,mote.from,mote.from+.04,mote.to-.06,mote.to,1],outputRange:[0,0,mote.alpha,mote.alpha,0,0]},
    x:{inputRange:[mote.from,mote.to],outputRange:[0,mote.dx]},
    y:{inputRange:[mote.from,mote.to],outputRange:[0,mote.dy]},
  })),[kind]);
  if(!enabled)return null;
  const color=kind==='snow'?'#ffffff':kind==='sand'?'#f6dfa8':kind==='embers'?'#ff7a3c':palette.leaf;
  const light=kind==='embers'?'#ffd08a':palette.glintLight;
  return <View pointerEvents="none" accessible={false} importantForAccessibility="no-hide-descendants" style={StyleSheet.absoluteFill}>
    {tracks.map(({mote,opacity,x,y},index)=><Animated.View key={index} style={{position:'absolute',left:mote.left,top:mote.top,width:rain?1:mote.size,height:rain?13:mote.size,borderRadius:mote.size/2,
      backgroundColor:mote.light?light:color,opacity:track(loop,opacity),transform:[{translateX:track(loop,x)},{translateY:track(loop,y)}]}}/>)}
  </View>;
}
