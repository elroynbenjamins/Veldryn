import {contentText} from '../i18n/content-text';
/** Unmounted review card. Navigation callbacks are user actions, not gameplay settlement. */
import {Image,Pressable,StyleSheet,Text,View} from 'react-native';
import type {GameCommand} from '../core/game-commands';
import {starterHandoffReview} from '../core/starter-companion-handoff-review';
import {combatCompanionDef} from '../content/combat-companions';
import {StarterCompanionChoice} from '../screens/CompanionsScreen';
import {companionArtSource} from '../theme/companion-art';
import {useGameTheme} from '../theme/ThemeContext';
import {useGameLanguage} from '../i18n/GameLanguageProvider';
import {companionContent,companionLabel} from '../i18n/companions';
import {starterHandoffText} from '../i18n/starter-companion-handoff-review';
export function StarterCompanionHandoffReview(props:Parameters<typeof starterHandoffReview>[0]&{onCommand:(command:GameCommand)=>Promise<void>;onOpenCombat:()=>void;onContinueScouting:()=>void}){
 const C=useGameTheme(),language=useGameLanguage(),t=starterHandoffText(language);
 const view=starterHandoffReview(props);
 if(view.kind==='hidden')return null;
 if(view.kind==='choose')return <StarterCompanionChoice state={props.state} onCommand={props.onCommand}/>;
 const companion=combatCompanionDef(view.companionId);
 if(!companion)return null;
 return <View style={[s.card,{backgroundColor:C.panel2,borderColor:C.line}]}>
  <View style={s.row}><Image source={companionArtSource(companion.id)} resizeMode="contain" style={s.portrait}/><View style={s.copy}>
   <Text accessibilityRole="header" style={[s.title,{color:C.text}]}>{contentText(language,companion.name)}</Text>
   <Text style={{color:C.accent}}>{companionLabel(language,companion.role)} · {view.equipped?t.equipped:t.recruited}</Text>
   <Text style={{color:C.muted}}>{companionContent(language,companion.description)}</Text>
  </View></View>
  <Text style={{color:C.text}}>{view.equipped?t.combat:t.notEquipped}</Text>
  <Text style={{color:C.muted}}>{t.guide}</Text>
  {view.equipped?<Pressable accessibilityRole="button" onPress={props.onOpenCombat} style={[s.action,{borderColor:C.line}]}><Text style={{color:C.text}}>{t.hunt}</Text></Pressable>:null}
  <Pressable accessibilityRole="button" onPress={props.onContinueScouting} style={[s.action,{borderColor:C.accent}]}><Text style={{color:C.text,fontWeight:'700'}}>{t.scouting}</Text></Pressable>
 </View>;
}
const s=StyleSheet.create({card:{gap:8,padding:12,borderWidth:1,borderRadius:12},row:{flexDirection:'row',alignItems:'center',gap:10},portrait:{width:64,height:64,flexShrink:0},copy:{flex:1,minWidth:0,gap:3},title:{fontSize:16,fontWeight:'700'},action:{borderWidth:1,borderRadius:8,minHeight:44,alignItems:'center',justifyContent:'center',paddingHorizontal:10,paddingVertical:8}});
