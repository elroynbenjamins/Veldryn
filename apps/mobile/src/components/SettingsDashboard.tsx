import {useMemo} from 'react';
import {Pressable,StyleSheet,Text,View,useWindowDimensions} from 'react-native';
import type {Language} from '../i18n/languages';
import {LANGUAGE_NAMES} from '../i18n/languages';
import {t} from '../i18n';
import {recentScreenText} from '../i18n/recent-screens';
import {settingsDashboardText,type SettingsDashboardKey} from '../i18n/settings-dashboard';
import {appBuildText} from '../i18n/app-build';
import {APP_BUILD_INFO} from '../app-build';
import {LineworkIcon} from './LineworkIcon';
import type {UiIconName} from '../theme/ui-icons';
import {useGameTheme} from '../theme/ThemeContext';
import type {ThemeColors} from '../theme/theme';

export type SettingsDashboardCategory='gameplay'|'chat'|'display'|'sound'|'language'|'account'|'data'|'guide'|'developer';
interface Props{
 language:Language;themeName:string;online:boolean;textScale:number;musicOn:boolean;effectsOn:boolean;reduceMotion:boolean;hapticsOn:boolean;
 savingSettings:boolean;onToggleMusic:()=>void;onToggleEffects:()=>void;onToggleMotion:()=>void;onToggleHaptics:()=>void;
 onCategory:(category:SettingsDashboardCategory)=>void;onOpenUpdates?:()=>void;onBuildDetails:()=>void;developerAvailable?:boolean;
}
type Card={id:SettingsDashboardCategory;title:string;description:string;icon:UiIconName|'music'};
/** Home only: real preferences and a compact, predictable set of category destinations. */
export function SettingsDashboard({language,themeName,online,textScale,musicOn,effectsOn,reduceMotion,hapticsOn,savingSettings,onToggleMusic,onToggleEffects,onToggleMotion,onToggleHaptics,onCategory,onOpenUpdates,onBuildDetails,developerAvailable=false}:Props){
 const C=useGameTheme(),s=useMemo(()=>styles(C),[C]),{width,fontScale}=useWindowDimensions();
 const scale=Math.max(fontScale,textScale),stackCards=width<340||scale>=1.3,stackSwitches=width<360||scale>1.25;
 const a=(key:string)=>recentScreenText(language,key),ui=(key:SettingsDashboardKey)=>settingsDashboardText(language,key);
 const heading=(label:string)=><Text accessibilityRole="header" style={s.groupTitle}>{label}</Text>;
 const toggle=(id:string,label:string,checked:boolean,onPress:()=>void,disabled=false)=><Pressable testID={'settings-quick-'+id}
  accessibilityRole="switch" accessibilityLabel={label} accessibilityState={{checked,disabled}} disabled={disabled} onPress={onPress}
  style={({pressed})=>[s.switchTarget,pressed&&s.pressed,disabled&&s.disabled]}>
   <View style={[s.switchCard,stackSwitches&&s.switchCardStack,checked&&s.selected]}>
    <Text style={s.switchText}>{label}</Text>
    <View accessible={false} importantForAccessibility="no-hide-descendants" style={[s.track,checked&&s.trackOn]}><View style={[s.thumb,checked&&s.thumbOn]}/></View>
   </View>
 </Pressable>;
 const icon=(name:Card['icon'])=><View accessible={false} importantForAccessibility="no-hide-descendants" style={s.iconFrame}>{name==='music'?<Text style={s.musicIcon}>♫</Text>:<LineworkIcon name={name} size={20} tint={C.info}/>}</View>;
 const category=(item:Card)=><Pressable key={item.id} testID={'settings-category-'+item.id} accessibilityRole="button" accessibilityLabel={item.title}
  accessibilityHint={item.description} onPress={()=>onCategory(item.id)} style={({pressed})=>[s.card,pressed&&s.pressed]}>
   {icon(item.icon)}<View style={s.copy}><Text style={s.title}>{item.title}</Text><Text style={s.detail}>{item.description}</Text></View>
   <Text accessible={false} style={s.chevron}>›</Text>
 </Pressable>;
 const group=(title:string,items:Card[])=><View style={s.group}>{heading(title)}
  {Array.from({length:Math.ceil(items.length/2)},(_,i)=><View key={i} style={[s.cardRow,stackCards&&s.cardRowStack]}>{items.slice(i*2,i*2+2).map(category)}</View>)}
 </View>;
 const support=(id:string,title:string,description:string,mark:UiIconName,onPress:()=>void)=><Pressable testID={'settings-support-'+id} accessibilityRole="button" accessibilityLabel={title} accessibilityHint={description} onPress={onPress}
  style={({pressed})=>[s.supportRow,pressed&&s.pressed]}>{icon(mark)}<View style={s.copy}><Text style={s.title}>{title}</Text><Text style={s.detail}>{description}</Text></View><Text accessible={false} style={s.chevron}>›</Text></Pressable>;
 return <View style={s.root}>
  <View style={s.group}>{heading(ui('Quick settings'))}
   <View style={s.switchRows}>
    <View style={s.switchRow}>{toggle('music',a('Music'),musicOn,onToggleMusic)}{toggle('effects',a('Sound effects'),effectsOn,onToggleEffects)}</View>
    <View style={s.switchRow}>{toggle('motion',a('Reduced motion'),reduceMotion,onToggleMotion,savingSettings)}{toggle('haptics',a('Haptic feedback'),hapticsOn,onToggleHaptics)}</View>
   </View>
  </View>
  {group(ui('Game'),[{id:'gameplay',title:a('Gameplay'),description:ui('Safety & travel'),icon:'skills'},{id:'chat',title:a('Chat'),description:ui('Dock & emotes'),icon:'chat'}])}
  {group(ui('Device'),[{id:'display',title:a('Display'),description:themeName+' · '+t(language,'settings.accessibility'),icon:'settings'},{id:'sound',title:a('Music & Audio'),description:ui('Levels & area themes'),icon:'music'},{id:'language',title:t(language,'settings.language'),description:LANGUAGE_NAMES[language],icon:'world'}])}
  {group(ui('Account'),[{id:'account',title:ui('Account & security'),description:a(online?'Online save':'Local save'),icon:'account'},{id:'data',title:a('Data & Privacy'),description:ui('Save & data'),icon:'inventory'}])}
  <View style={s.group}>{heading(ui('Support'))}<View style={s.support}>
   {support('guide',a('Help & Guide'),ui('Tutorials and guides'),'quests',()=>onCategory('guide'))}
   {onOpenUpdates?<><View style={s.divider}/>{support('updates',a("What's New & Updates"),ui('Release notes and history'),'events',onOpenUpdates)}</>:null}
   {developerAvailable?<><View style={s.divider}/>{support('developer',a('Developer tools'),a('Development tools.'),'settings',()=>onCategory('developer'))}</>:null}
  </View></View>
  <Pressable testID="settings-build-details" accessibilityRole="button" accessibilityLabel={ui('Build details')} onPress={onBuildDetails} style={({pressed})=>[s.buildRow,pressed&&s.pressed]}><Text style={s.buildText}>{appBuildText(language,'version',{version:APP_BUILD_INFO.version})} · {ui('Build details')} ›</Text></Pressable>
 </View>;
}
function styles(C:ThemeColors){return StyleSheet.create({
 root:{gap:10,minWidth:0},group:{gap:5},groupTitle:{fontSize:12,lineHeight:17,color:C.selectionLine,fontWeight:'800',letterSpacing:.2},
 switchRows:{gap:0},switchRow:{flexDirection:'row',gap:6,alignItems:'stretch'},
 switchTarget:{flex:1,minWidth:0,minHeight:48,paddingVertical:4,justifyContent:'center'},
 switchCard:{flexGrow:1,minHeight:40,paddingHorizontal:7,paddingVertical:4,gap:5,flexDirection:'row',alignItems:'center',justifyContent:'space-between',borderWidth:1,borderColor:C.line,borderRadius:8,backgroundColor:C.panel},
 switchCardStack:{flexDirection:'column',alignItems:'center',justifyContent:'center'},
 switchText:{fontSize:12,lineHeight:17,color:C.text,fontWeight:'700',textAlign:'center',flexShrink:1},
 selected:{borderColor:C.selectionLine,backgroundColor:C.selection},track:{width:28,height:16,borderRadius:8,padding:2,flexShrink:0,borderWidth:1,borderColor:C.lineStrong,backgroundColor:C.panel2,justifyContent:'center',alignItems:'flex-start'},
 trackOn:{backgroundColor:C.selectionLine,borderColor:C.selectionLine,alignItems:'flex-end'},thumb:{width:10,height:10,borderRadius:5,backgroundColor:C.muted},thumbOn:{backgroundColor:C.dark?C.bg:C.primaryButtonText},
 cardRow:{flexDirection:'row',alignItems:'stretch',gap:6},cardRowStack:{flexDirection:'column'},
 card:{flex:1,minWidth:0,minHeight:56,paddingHorizontal:8,paddingVertical:7,gap:6,flexDirection:'row',alignItems:'center',borderWidth:1,borderColor:C.line,borderRadius:8,backgroundColor:C.panel},
 iconFrame:{width:32,height:32,borderWidth:1,borderColor:C.lineStrong,borderRadius:7,backgroundColor:C.panel2,alignItems:'center',justifyContent:'center',flexShrink:0},
 musicIcon:{fontSize:18,color:C.info,fontWeight:'800'},copy:{flex:1,minWidth:0,gap:2},title:{fontSize:12,lineHeight:17,fontWeight:'800',color:C.text},detail:{fontSize:11,lineHeight:15,color:C.muted},chevron:{fontSize:18,color:C.selectionLine,flexShrink:0},
 support:{backgroundColor:C.panel,borderWidth:1,borderColor:C.line,borderRadius:8,overflow:'hidden'},
 supportRow:{minHeight:52,flexDirection:'row',alignItems:'center',gap:8,paddingHorizontal:8,paddingVertical:7},divider:{height:StyleSheet.hairlineWidth,backgroundColor:C.line,marginHorizontal:8},
 buildRow:{minHeight:48,alignItems:'center',justifyContent:'center',paddingHorizontal:6},buildText:{fontSize:11,lineHeight:17,color:C.muted,textAlign:'center'},
 pressed:{opacity:.76},disabled:{opacity:.4},
});}
