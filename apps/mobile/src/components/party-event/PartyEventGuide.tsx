import {Modal,Pressable,ScrollView,Text,View} from 'react-native';
import {useGameTheme} from '../../theme/ThemeContext';
import {PartyEventPathGlyph} from './PartyEventPathGlyph';
import {GameButton} from '../GameButton';
import type {PartyEventShared} from './party-event-styles';

export interface PartyEventGuideRow{glyph?:string;mark?:string;title:string;text:string}

/** The small "?" that opens a guide. Rules live behind it so the screens stay short. */
export function PartyEventHelpButton({s,gl,onPress}:Pick<PartyEventShared,'s'|'gl'>&{onPress:()=>void}){
 return <Pressable accessibilityRole="button" accessibilityLabel={gl('How this works')} hitSlop={8} onPress={onPress} style={s.help}>
  <Text style={s.helpText}>?</Text></Pressable>;
}

/** A guide sheet: a title, one line of what it is, rows of "mark, name, what it does", and notes. */
export function PartyEventGuide({visible,onClose,title,intro,rows,notes,s,gl}:Pick<PartyEventShared,'s'|'gl'>&{
 visible:boolean;onClose:()=>void;title:string;intro?:string;rows:readonly PartyEventGuideRow[];notes?:readonly string[]}){
 const C=useGameTheme();
 return <Modal visible={visible} transparent animationType="fade" onRequestClose={onClose}>
  <View style={s.guideScrim}>
   <Pressable accessibilityRole="button" accessibilityLabel={gl('Close')} onPress={onClose} style={s.guideBackdrop}/>
   <View style={s.guideSheet} accessibilityViewIsModal>
    <Text accessibilityRole="header" style={s.guideTitle}>{gl(title)}</Text>
    <ScrollView showsVerticalScrollIndicator={false} showsHorizontalScrollIndicator={false} style={s.guideScroll} contentContainerStyle={s.guideBody}>
     {intro?<Text style={s.copy}>{gl(intro)}</Text>:null}
     {rows.map(row=><View key={row.title} style={s.guideRow}>
      {row.mark?<View style={s.guideMark}>{row.glyph?<PartyEventPathGlyph kind={row.glyph} fallback={row.mark} color={C.accentSoft} size={22}/>:<Text style={s.guideMarkText}>{row.mark}</Text>}</View>:null}
      <View style={s.flex}><Text style={s.optionTitle}>{gl(row.title)}</Text><Text style={s.meta}>{gl(row.text)}</Text></View>
     </View>)}
     {notes?.map(note=><Text key={note} style={s.meta}>{gl(note)}</Text>)}
    </ScrollView>
    <GameButton title={gl('Close')} onPress={onClose}/>
   </View>
  </View>
 </Modal>;
}
