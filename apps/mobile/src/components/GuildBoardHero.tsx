import {useGameLanguage} from '../i18n/GameLanguageProvider';
import {contentText} from '../i18n/content-text';
import {ImageBackground,Pressable,StyleSheet,Text,View} from 'react-native';

export function GuildBoardHero({title,subtitle,compact=false,onBack,backLabel='Back'}:{title:string;subtitle:string;compact?:boolean;onBack?:()=>void;backLabel?:string}){
 const language=useGameLanguage();
 return <ImageBackground source={require('../../assets/card-backgrounds/guild_plaza_wide_v2.webp')} resizeMode="cover" style={[s.hero,compact&&{minHeight:100},onBack&&{paddingTop:52}]}>
  <View style={s.shade}/><View style={[s.copy,compact&&{padding:12,gap:3}]}>{!compact?<Text style={s.eyebrow}>{contentText(language,"GUILD")}</Text>:null}<Text accessibilityRole="header" style={[s.title,compact&&{fontSize:22,lineHeight:28}]}>{title}</Text><Text style={s.subtitle}>{subtitle}</Text></View>
  {onBack?<Pressable accessibilityRole="button" accessibilityLabel={backLabel} onPress={onBack} style={({pressed})=>[s.back,pressed&&{opacity:.7}]}><Text accessible={false} style={s.backText}>‹</Text></Pressable>:null}
 </ImageBackground>;
}
const s=StyleSheet.create({back:{position:'absolute',top:8,left:8,width:44,height:44,borderRadius:8,backgroundColor:'rgba(6,9,12,.82)',borderWidth:1,borderColor:'rgba(255,255,255,.35)',alignItems:'center',justifyContent:'center'},backText:{fontSize:29,lineHeight:34,color:'#FFFFFF',fontWeight:'600'},hero:{minHeight:140,borderRadius:12,overflow:'hidden',justifyContent:'flex-end'},shade:{...StyleSheet.absoluteFill,backgroundColor:'rgba(3,7,9,.65)'},copy:{padding:16,gap:5},eyebrow:{fontSize:11,lineHeight:16,color:'#D5DADD',fontWeight:'700',letterSpacing:1},title:{fontSize:25,lineHeight:31,color:'#FFFFFF',fontWeight:'700'},subtitle:{fontSize:13,lineHeight:19,color:'#E8ECEF'}});
