/** Developer-only: the Class Codex and the Account menu that opens it, for layout review in a browser
 * (EXPO_PUBLIC_VISUAL_QA=1, EXPO_PUBLIC_VISUAL_QA_SCREEN=class-codex). No account and no server.
 * ?lang=de shows another language, ?screen=account the menu, ?class=RAVAGER another own class and ?class=none no character. */
import {View} from 'react-native';
import {SafeAreaProvider} from 'react-native-safe-area-context';
import {CLASSES} from '../content/classes';
import {GameLanguageProvider} from '../i18n/GameLanguageProvider';
import {isSupportedLanguage} from '../i18n/languages';
import {ClassCodexScreen} from '../screens/ClassCodexScreen';
import {MoreScreen} from '../screens/MoreScreen';
import {GameThemeProvider} from '../theme/ThemeContext';
import {resolveTheme,UI_THEME_IDS} from '../theme/theme';

const noop=()=>{};
export default function ClassCodexReview(){
 const query=new URLSearchParams(typeof window==='undefined'?'':window.location?.search??'');
 const asked=query.get('lang'),language=isSupportedLanguage(asked)?asked:'en',theme=UI_THEME_IDS.find(id=>id===query.get('theme'))??'obsidian';
 const own=query.get('class')==='none'?undefined:CLASSES.find(row=>row.id===query.get('class'))?.id??'IRONWARDEN';
 return <SafeAreaProvider><GameThemeProvider themeId={theme}><GameLanguageProvider language={language}><View style={{flex:1,backgroundColor:resolveTheme(theme).bg}}>
  {query.get('screen')==='account'?<MoreScreen language={language} accountStatus="local" onNavigate={noop} onOpenAdminQa={noop} onOpenRoadmap={noop}/>:<ClassCodexScreen currentClassId={own}/>}
 </View></GameLanguageProvider></GameThemeProvider></SafeAreaProvider>;
}
