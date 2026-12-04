import {Image,StyleSheet,View} from 'react-native';
import {combatGlyphSource,type CombatGlyphKind} from '../theme/combat-glyph-assets.generated';

const labels:Readonly<Record<CombatGlyphKind,string>>={
 cast_time:'Cast time',charges:'Charges',cleanse:'Cleanse',cooldown:'Cooldown',dispel:'Dispel',
 duration:'Duration',execute:'Execute',life_steal:'Life steal',multi_target:'Multiple targets',
 range:'Range',resource_cost:'Resource cost',single_target:'Single target',
};

export function CombatGlyph({kind,size=20,label=labels[kind]}:{kind:CombatGlyphKind;size?:number;label?:string}){
 return <View accessibilityRole="image" accessibilityLabel={label} style={{width:size,height:size}}>
  <Image source={combatGlyphSource(kind)} resizeMode="contain" fadeDuration={0} style={StyleSheet.absoluteFill}/>
 </View>;
}
