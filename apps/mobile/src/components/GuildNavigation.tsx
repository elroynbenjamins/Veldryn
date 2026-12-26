import {Pressable,StyleSheet,Text,View} from 'react-native';
import {useGameTheme} from '../theme/ThemeContext';
import {useSocialText} from '../i18n/social';
import {useGameLanguage} from '../i18n/GameLanguageProvider';
import {textC} from '../i18n/screen-copy-c';
import {guildNavigationText} from '../i18n/guild-navigation-ui';

/** Keep the stable route IDs for the application, guide and deep links; only
 * five destinations appear in the visible primary strip. */
export type GuildPrimarySection='Home'|'Hall'|'Activities'|'PvE'|'Roster';
const destinations=[
 {id:'Home',label:'Hub'},
 {id:'Hall',label:'Progression'},
 {id:'Activities',label:'Activities'},
 {id:'PvE',label:'Raid'},
 {id:'Roster',label:'Members'},
] as const;

/** A nested activity or management route keeps its actual parent selected. */
export function guildPrimarySection(value:string,progressTab?:'Projects'|'Skills'):GuildPrimarySection|null{
 switch(value){
  case 'Home':return 'Home';
  case 'Hall':case 'Skills':case 'Bank':return 'Hall';
  case 'Progress':return progressTab==='Skills'?'Hall':'Activities';
  case 'Activities':case 'Events':return 'Activities';
  case 'PvE':return 'PvE';
  case 'Roster':case 'Manage':case 'Appearance':case 'Chat':return 'Roster';
  default:return null;
 }
}

/** Persistent five-way navigation. Wrap long translated text rather than
 * shrinking or clipping labels and preserve a 44dp minimum touch target. */
export function GuildNavigation({value,progressTab,onChange,voteReminder=false,chatUnread=0}:{value:string;progressTab?:'Projects'|'Skills';onChange:(next:GuildPrimarySection)=>void;voteReminder?:boolean;chatUnread?:number}){
 const language=useGameLanguage(),st=useSocialText(),C=useGameTheme();
 const active=guildPrimarySection(value,progressTab);
 return <View accessibilityRole="tablist" accessibilityLabel={textC(language,'Guild sections')} style={[s.tabs,{backgroundColor:C.bg}]}>
  {destinations.map(item=>{const selected=active===item.id,vote=item.id==='Activities'&&voteReminder,unread=item.id==='Roster'&&chatUnread>0,label=item.id==='PvE'?st('Raid'):guildNavigationText(language,item.label);return <Pressable
   key={item.id}
   accessibilityRole="tab"
   accessibilityLabel={label+(vote?' · '+st('Vote open'):unread?' · '+st('{count} unread',{count:chatUnread}):'')}
   accessibilityState={{selected}}
   onPress={()=>onChange(item.id)}
   style={({pressed})=>[s.tab,{backgroundColor:selected?C.selection:C.panel,borderColor:selected?C.selectionLine:C.line},pressed&&s.pressed]}
  ><Text style={[s.label,{color:selected?C.selectionLine:C.text},selected&&s.labelSelected]}>{label}</Text>{vote||unread?<View accessible={false} style={[s.attention,{backgroundColor:C.notification,borderColor:C.panel}]}/>:null}</Pressable>})}
 </View>;
}
const s=StyleSheet.create({
 tabs:{flexDirection:'row',paddingHorizontal:12,paddingVertical:6,gap:4,alignItems:'stretch'},
 tab:{flex:1,minWidth:0,minHeight:44,alignItems:'center',justifyContent:'center',borderWidth:1,borderRadius:8,paddingHorizontal:3,paddingVertical:7},
 label:{fontSize:12,lineHeight:17,fontWeight:'600',textAlign:'center'},labelSelected:{fontWeight:'800'},
 attention:{position:'absolute',right:4,top:4,width:9,height:9,borderRadius:5,borderWidth:1.5},
 pressed:{opacity:.72},
});
