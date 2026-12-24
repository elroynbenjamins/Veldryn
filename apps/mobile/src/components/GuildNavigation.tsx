import {Pressable,StyleSheet,Text,View} from 'react-native';
import {useGameTheme} from '../theme/ThemeContext';
import {gameplayAccentV2} from '../theme/gameplay-identity-v2';
import {useSocialText} from '../i18n/social';
import {ThemedIcon} from './ThemedNavigationIcon';
import {useGameLanguage} from '../i18n/GameLanguageProvider';
import {textC} from '../i18n/screen-copy-c';

export type GuildPrimarySection='Home'|'PvE'|'Activities'|'Hall'|'Progress';
const destinations=[
 {id:'Home',label:'Home',icon:'home'},
 {id:'PvE',label:'The Raid Gate',icon:'dungeon'},
 {id:'Activities',label:'Activities',icon:'quests'},
 {id:'Hall',label:'Hall',icon:'guild'},
 {id:'Progress',label:'Progress',icon:'skills'},
] as const;

/** 2.0 guild tabs: one social accent, a 3px underline on the open tab and no box. */
export function GuildNavigation({value,onChange,voteReminder=false}:{value:string;onChange:(next:GuildPrimarySection)=>void;voteReminder?:boolean}){
 const language=useGameLanguage();
 const C=useGameTheme(),st=useSocialText(),accent=gameplayAccentV2(C,'social');
 // Roster, member management and other secondary pages are not Home.
 // Leave the primary tabs unselected rather than misleading the player.
 const active=destinations.some(item=>item.id===value)?value:null;
 return <View accessibilityRole="tablist" accessibilityLabel={textC(language,'Guild sections')} style={[s.tabs,{backgroundColor:C.panel,borderBottomColor:C.line}]}>
  {destinations.map(item=>{const selected=active===item.id,tint=selected?accent:C.muted;return <Pressable
   key={item.id}
   accessibilityRole="tab"
   accessibilityLabel={st(item.label)+(item.id==='Progress'&&voteReminder?' · '+st('Vote open'):'')}
   accessibilityState={{selected}}
   onPress={()=>onChange(item.id)}
   style={({pressed})=>[s.tab,{borderBottomColor:selected?accent:'transparent'},pressed&&s.pressed]}
  ><View><ThemedIcon name={item.icon} size={19} tint={tint}/>{item.id==='Progress'&&voteReminder?<View accessible={false} style={[s.voteDot,{backgroundColor:C.notification,borderColor:C.panel}]}/>:null}</View><Text numberOfLines={1} style={[s.label,{color:tint},selected&&s.labelSelected]}>{item.id==='PvE'?st('Raid'):st(item.label)}</Text></Pressable>})}
 </View>;
}
const s=StyleSheet.create({
 tabs:{flexDirection:'row',borderBottomWidth:StyleSheet.hairlineWidth},
 tab:{flex:1,minWidth:0,minHeight:54,alignItems:'center',justifyContent:'center',gap:3,borderBottomWidth:3,paddingTop:3},
 label:{fontSize:12,lineHeight:16,fontWeight:'600'},labelSelected:{fontWeight:'800'},
 voteDot:{position:'absolute',right:-6,top:-3,width:9,height:9,borderRadius:5,borderWidth:1.5},
 pressed:{opacity:.7},
});
