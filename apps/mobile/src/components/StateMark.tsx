import {StyleSheet,View} from 'react-native';
import {useGameTheme} from '../theme/ThemeContext';

/**
 * Drawn replacements for text glyphs (◇ ◆ ○ ● ✓) used as state markers.
 * Font glyphs render at different sizes and weights per platform; these are
 * plain Views so they look the same everywhere. All marks are decorative:
 * the surrounding control carries the accessible label and state.
 */

/** Gem socket: a diamond for Stat sockets, a ring for Effect sockets. */
export function SocketMark({kind,filled=false,size=26,color}:{kind:'stat'|'effect';filled?:boolean;size?:number;color?:string}){
  const C=useGameTheme(),tone=color??(filled?C.info:C.muted),border=Math.max(1,size*.06);
  const shape=kind==='stat'?size*.58:size*.73,core=kind==='stat'?shape*.34:shape*.37;
  return <View accessible={false} style={[s.center,{width:size,height:size}]}>
    <View style={[s.center,{width:shape,height:shape,borderWidth:border,borderColor:tone,backgroundColor:C.bg,borderRadius:kind==='stat'?Math.max(1,size*.08):shape/2},kind==='stat'&&s.rotated]}>
      <View style={{width:core,height:core,borderRadius:kind==='stat'?1:core/2,backgroundColor:tone,opacity:filled?1:.5}}/>
    </View>
  </View>;
}

/** Selection marker: an empty ring (off), a ring with a dot (on) or a filled disc with a check (done). */
export function SelectMark({state,size=20,color}:{state:'off'|'on'|'done';size?:number;color?:string}){
  const C=useGameTheme(),tone=state==='off'?C.muted:color??C.info,border=Math.max(1,size*.09);
  return <View accessible={false} style={[s.center,{width:size,height:size,borderRadius:size/2,borderWidth:border,borderColor:tone},state==='done'&&{backgroundColor:tone}]}>
    {state==='on'?<View style={{width:size*.45,height:size*.45,borderRadius:size/2,backgroundColor:tone}}/>:null}
    {state==='done'?<View style={[s.check,{width:size*.26,height:size*.46,borderRightWidth:Math.max(1.5,size*.11),borderBottomWidth:Math.max(1.5,size*.11),borderColor:C.bg,marginTop:-size*.08}]}/>:null}
  </View>;
}

const s=StyleSheet.create({center:{alignItems:'center',justifyContent:'center'},rotated:{transform:[{rotate:'45deg'}]},check:{transform:[{rotate:'45deg'}]}});
