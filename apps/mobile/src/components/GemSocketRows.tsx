/** The gem sockets of one piece of gear, drawn as the pressable rows the Character
 * screen uses. Both the Character screen and the inspect sheet render this, so a
 * socket cannot come to look like two different things depending on where you opened
 * the item. The style values are the Character screen's originals, moved here.
 *
 * The row is a button only when onPress is given; the inspect sheet is read-only, so
 * there it renders as the same shape without the affordance or the chevron. */
import {Pressable,StyleSheet,Text,View} from 'react-native';
import {GemArtwork} from './GemArtwork';
import {hasGemArtworkV1} from '../theme/gem-assets';
import {hasGemArtworkV2} from '../theme/gem-assets-v2';
import {radii,typography,equipmentTheme,type ThemeColors} from '../theme/theme';
import {useGameTheme} from '../theme/ThemeContext';
import {identityTintV2} from '../theme/gameplay-identity-v2';

export type GemSocketKind='stat'|'effect';
export interface GemSocketRowModel{
 kind:GemSocketKind;
 /** The socketed gem's item id, or undefined for an empty socket. */
 gemId?:string;
 /** First line: the gem's title, or the socket's own name, e.g. "Stat Gem". Localised by the caller. */
 name:string;
 /** Second line: what the gem rolled, or "Empty". */
 label:string;
 /** Names the socket as well as the gem, for a screen reader. Defaults to both lines. */
 accessibilityLabel?:string;
}

export function GemSocketRows({rows,accent,onPress,disabled=false,stacked=false}:{
 rows:readonly GemSocketRowModel[];
 /** The identity accent the sockets are tinted with, so each screen keeps its own. */
 accent:string;
 onPress?:()=>void;
 disabled?:boolean;
 /** Stack the rows when the panel is too narrow, or the text too large, to sit them side by side. */
 stacked?:boolean;
}){
 const C=useGameTheme(),s=makeStyles(C);
 return <View style={[s.socketGrid,stacked&&s.stacked]}>{rows.map(row=>{
  const filled=!!row.gemId;
  const tint={backgroundColor:identityTintV2(C.panel,accent,filled?.08:.04),borderColor:identityTintV2(C.line,accent,filled?.45:.2)};
  const inner=<>
   {row.gemId&&(hasGemArtworkV1(row.gemId)||hasGemArtworkV2(row.gemId))
    ?<View style={s.gemFrame}><GemArtwork itemId={row.gemId} size={23} framed={false}/></View>
    :<View accessible={false} style={s.socketWell}>
      <View style={[row.kind==='stat'?s.socketDiamond:s.socketRound,filled&&s.socketShapeFilled]}>
       <View style={[s.socketCore,row.kind==='effect'&&s.socketCoreRound,filled&&s.socketCoreFilled]}/>
      </View>
     </View>}
   <View style={s.detailCopy}>
    <Text style={s.socketLabel}>{row.name}</Text>
    <Text style={s.detailStats}>{row.label}</Text>
   </View>
   {onPress?<Text style={s.gemActionMark}>›</Text>:null}
  </>;
  if(!onPress)return <View key={row.kind} style={[s.compactGemRow,tint,stacked&&s.stackedRow]}>{inner}</View>;
  return <Pressable key={row.kind} accessibilityRole="button"
    accessibilityLabel={row.accessibilityLabel??row.name+': '+row.label}
    accessibilityState={{disabled}} disabled={disabled} onPress={onPress}
    style={({pressed})=>[s.compactGemRow,tint,stacked&&s.stackedRow,pressed&&s.rowPressed,disabled&&s.disabled]}>{inner}</Pressable>;
 })}</View>;
}

function makeStyles(C:ThemeColors){const equipmentColors=equipmentTheme(C);return StyleSheet.create({
 socketGrid:{flexDirection:'row',gap:5},
 stacked:{flexDirection:'column'},
 stackedRow:{flex:0,minWidth:0,width:'100%'},
 compactGemRow:{flex:1,minWidth:0,flexDirection:'row',alignItems:'center',gap:4,minHeight:44,paddingHorizontal:5,paddingVertical:3,borderWidth:StyleSheet.hairlineWidth,borderColor:C.line,borderRadius:radii.sm},
 rowPressed:{opacity:.72},
 disabled:{opacity:.4},
 gemFrame:{width:26,height:26,borderWidth:1,borderColor:C.line,borderRadius:radii.sm,alignItems:'center',justifyContent:'center'},
 socketWell:{width:26,height:26,alignItems:'center',justifyContent:'center'},
 socketDiamond:{width:15,height:15,borderWidth:1.5,borderColor:C.muted,borderRadius:2,backgroundColor:C.bg,alignItems:'center',justifyContent:'center',transform:[{rotate:'45deg'}]},
 socketRound:{width:19,height:19,borderWidth:1.5,borderColor:C.muted,borderRadius:10,backgroundColor:C.bg,alignItems:'center',justifyContent:'center'},
 socketShapeFilled:{borderColor:C.info},
 socketCore:{width:5,height:5,borderRadius:1,backgroundColor:C.muted,opacity:.5},
 socketCoreRound:{width:7,height:7,borderRadius:4},
 socketCoreFilled:{backgroundColor:C.info,opacity:1},
 detailCopy:{flex:1,minWidth:0},
 socketLabel:{...typography.caption,color:C.text,fontWeight:'700'},
 detailStats:{...typography.caption,color:C.muted},
 gemActionMark:{fontSize:18,color:equipmentColors.goldSoft,paddingHorizontal:1},
});}
