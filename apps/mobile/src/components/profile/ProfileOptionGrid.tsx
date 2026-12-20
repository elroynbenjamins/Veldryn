import {useMemo,type ReactNode} from 'react';
import {Image,Pressable,StyleSheet,Text,View,type ImageSourcePropType} from 'react-native';
import {radii,type ThemeColors} from '../../theme/theme';
import {useGameTheme} from '../../theme/ThemeContext';

/**
 * Shared three-column picker grid for profile customization sheets.
 *
 * Text-only option rows made every showcase picker read as a settings list.
 * Each option now carries its own artwork, and collectibles keep the rarity
 * border they already use everywhere else in the game.
 */
export function OptionGrid({children}:{children:ReactNode}){
 const C=useGameTheme(),s=useMemo(()=>makeStyles(C),[C]);
 return <View style={s.grid}>{children}</View>;
}

export interface OptionTileProps{
 label:string;
 meta?:string;
 /** Artwork for the tile. `icon` wins when both are given. */
 art?:ImageSourcePropType;
 icon?:ReactNode;
 /** Shown when neither art nor icon resolves. */
 fallback?:string;
 /** Rarity line, when the option has one. Falls back to the neutral panel line. */
 tone?:string;
 selected?:boolean;
 disabled?:boolean;
 accessibilityLabel?:string;
 onPress:()=>void;
}

export function OptionTile({label,meta,art,icon,fallback='◇',tone,selected,disabled,accessibilityLabel,onPress}:OptionTileProps){
 const C=useGameTheme(),s=useMemo(()=>makeStyles(C),[C]);
 return <Pressable accessibilityRole="button" accessibilityState={{selected:!!selected,disabled:!!disabled}}
   accessibilityLabel={accessibilityLabel??(meta?label+', '+meta:label)} disabled={disabled} onPress={onPress}
   style={({pressed})=>[s.tile,selected&&s.tileActive,pressed&&s.pressed,disabled&&s.tileDisabled]}>
  <View style={[s.art,tone?{borderColor:tone}:null,selected&&{borderColor:C.selectionLine}]}>
   {icon??(art?<Image source={art} resizeMode="contain" style={s.artImage}/>:<Text style={s.artMark}>{fallback}</Text>)}
   {selected?<View style={s.check}><Text style={s.checkMark}>✓</Text></View>:null}
  </View>
  <Text numberOfLines={2} style={s.label}>{label}</Text>
  {meta?<Text numberOfLines={1} style={[s.meta,tone?{color:tone}:null]}>{meta}</Text>:null}
 </Pressable>;
}

function makeStyles(C:ThemeColors){return StyleSheet.create({
 grid:{flexDirection:'row',flexWrap:'wrap',gap:6},
 tile:{flexGrow:1,flexBasis:'30%',maxWidth:'31.5%',minWidth:0,minHeight:104,alignItems:'center',gap:4,
  paddingVertical:8,paddingHorizontal:5,borderRadius:radii.md,borderWidth:1,borderColor:C.line,backgroundColor:C.panel},
 tileActive:{borderColor:C.selectionLine,backgroundColor:C.selection},
 tileDisabled:{opacity:.4},
 pressed:{opacity:.74},
 art:{width:54,height:54,borderRadius:radii.sm,borderWidth:1,borderColor:C.line,backgroundColor:C.bg,
  alignItems:'center',justifyContent:'center',overflow:'hidden'},
 artImage:{width:'86%',height:'86%'},
 artMark:{fontSize:19,color:C.muted,fontWeight:'800'},
 check:{position:'absolute',right:-1,top:-1,minWidth:17,height:17,paddingHorizontal:3,borderRadius:9,
  alignItems:'center',justifyContent:'center',backgroundColor:C.selectionLine},
 checkMark:{fontSize:11,lineHeight:14,color:C.bg,fontWeight:'900'},
 label:{fontSize:11,lineHeight:14,color:C.text,fontWeight:'700',textAlign:'center'},
 meta:{fontSize:10,lineHeight:13,color:C.muted,fontWeight:'800',textAlign:'center',letterSpacing:.3},
});}
