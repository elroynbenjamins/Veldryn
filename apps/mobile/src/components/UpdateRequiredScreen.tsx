import {useMemo,useState} from 'react';
import {Linking,SafeAreaView,ScrollView,StyleSheet,Text,View} from 'react-native';
import {GameButton} from './GameButton';
import {DiscordButton} from './DiscordButton';
import {type ThemeColors} from '../theme/theme';
import {useGameTheme} from '../theme/ThemeContext';
import {useGameLanguage} from '../i18n/GameLanguageProvider';
import {sharedText} from '../i18n/shared';

export function UpdateRequiredScreen({title,message,currentVersion,minimumVersion,onUpdate,onRetry,maintenance=false,verificationError=false}:{title:string;message:string;currentVersion:string;minimumVersion?:string;onUpdate:()=>void|Promise<void>;onRetry?:()=>Promise<void>;maintenance?:boolean;verificationError?:boolean}){
 const C=useGameTheme(),s=useMemo(()=>makeStyles(C),[C]);
  const language=useGameLanguage();
  const [discordFailed,setDiscordFailed]=useState(false);
  const required=!maintenance&&!verificationError;
  const openDiscord=()=>{setDiscordFailed(false);void Linking.openURL('https://discord.gg/cnUDHhQ7Qb').catch(()=>setDiscordFailed(true));};
  return <SafeAreaView style={s.root}><ScrollView contentContainerStyle={s.content} keyboardShouldPersistTaps="handled" showsVerticalScrollIndicator={false} showsHorizontalScrollIndicator={false}><View style={s.card}>
    <Text style={s.kicker}>{sharedText(language,maintenance||verificationError?'SERVICE STATUS':'UPDATE REQUIRED')}</Text>
    <Text accessibilityRole="header" style={s.title}>{sharedText(language,title)}</Text>
    <Text style={s.message}>{sharedText(language,message)}</Text>
    {required?<><View style={s.versionRow}><Text style={s.versionLabel}>{sharedText(language,'Installed')}</Text><Text style={s.versionValue}>{currentVersion}</Text></View>{minimumVersion?<View style={s.versionRow}><Text style={s.versionLabel}>{sharedText(language,'Required')}</Text><Text style={s.versionValue}>{minimumVersion}+</Text></View>:null}<GameButton title={sharedText(language,'Update VELDRYN')} onPress={onUpdate}/><Text style={s.note}>{sharedText(language,'The game will continue normally after the supported version is installed.')}</Text></>:maintenance?<Text style={s.note}>{sharedText(language,'Try again after maintenance has finished.')}</Text>:null}
    {required?<View style={s.guidance}><Text style={s.guidanceTitle}>{sharedText(language,'Update not showing yet?')}</Text><Text style={s.note}>{sharedText(language,'Store updates can take time to appear in every region. If you do not see the update, check the store again later or join Discord for release news.')}</Text></View>:null}
    {onRetry?<GameButton tone="secondary" title={sharedText(language,'Retry')} onPress={onRetry}/>:null}
    {required?<><DiscordButton label={sharedText(language,'Join Discord')} onPress={openDiscord}/>{discordFailed?<Text accessibilityRole="alert" style={s.note}>{sharedText(language,'Could not open Discord. Please try again.')}</Text>:null}</>:null}
  </View></ScrollView></SafeAreaView>;
}
const makeStyles=(C:ThemeColors)=>StyleSheet.create({
  root:{flex:1,backgroundColor:C.bg},
  content:{flexGrow:1,justifyContent:'center',padding:20},
  card:{width:'100%',maxWidth:440,alignSelf:'center',gap:14,padding:20,borderWidth:1,borderColor:C.line,borderRadius:18,backgroundColor:C.panel},
  kicker:{fontSize:10,lineHeight:14,color:C.accent,fontWeight:'900',letterSpacing:1.4},
  title:{fontSize:25,lineHeight:32,color:C.text,fontWeight:'900'},
  message:{fontSize:15,lineHeight:22,color:C.muted},
  versionRow:{flexDirection:'row',justifyContent:'space-between',gap:12,paddingVertical:8,borderBottomWidth:1,borderColor:C.line},
  versionLabel:{fontSize:12,color:C.muted,fontWeight:'700'},
  versionValue:{fontSize:12,color:C.text,fontWeight:'900'},
  guidance:{gap:6,padding:12,borderRadius:10,borderWidth:1,borderColor:C.line,backgroundColor:C.bg},
  guidanceTitle:{fontSize:13,fontWeight:'800',color:C.accent,textAlign:'center'},
  note:{fontSize:12,lineHeight:18,color:C.muted,textAlign:'center'},
});
