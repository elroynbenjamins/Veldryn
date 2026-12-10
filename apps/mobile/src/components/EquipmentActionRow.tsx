import {useEffect,useState} from 'react';
import {StyleSheet,Text,View} from 'react-native';
import {useGameTheme} from '../theme/ThemeContext';
import {typography} from '../theme/theme';
import {GameButton} from './GameButton';
import {EquipmentActionGlyph,type FooterGlyph} from './EquipmentActionGlyph';

export type EquipmentRowAction={glyph:FooterGlyph;label:string;onPress:()=>unknown;disabled?:boolean;loading?:boolean};
export function EquipmentActionRow({actions,scope}:{actions:EquipmentRowAction[];scope:string}){
 const C=useGameTheme();
 const [hint,setHint]=useState<{label:string}|null>(null);
 useEffect(()=>setHint(null),[scope]);
 useEffect(()=>{if(!hint)return;const timer=setTimeout(()=>setHint(null),2400);return ()=>clearTimeout(timer)},[hint]);
 if(!actions.length)return null;
 return <View style={s.root}><View style={s.row}>{actions.map(action=><GameButton key={action.glyph} compact style={s.cell} title={action.label}
  icon={<EquipmentActionGlyph name={action.glyph} color={action.glyph==='sell'?C.warning:action.glyph==='salvage'?C.dangerButtonText:C.secondaryButtonText}/>}
  tone={action.glyph==='salvage'?'danger':'secondary'} disabled={action.disabled} loading={action.loading}
  onLongPress={()=>setHint({label:action.label})} onPress={()=>{setHint(null);return action.onPress()}}/>)}</View>
  {hint?<Text accessibilityLiveRegion="polite" style={[s.hint,{color:C.muted}]}>{hint.label}</Text>:null}
 </View>;
}
const s=StyleSheet.create({root:{gap:4},row:{flexDirection:'row',flexWrap:'wrap',gap:6},cell:{flex:1,flexBasis:44,minWidth:44,minHeight:44,paddingHorizontal:4},hint:{...typography.caption,textAlign:'center'}});
