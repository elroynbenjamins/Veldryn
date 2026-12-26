import {guildNavigationText} from '../i18n/guild-navigation-ui';
import {useEffect,useState} from 'react';
import {Modal,Pressable,ScrollView,StyleSheet,Text,View} from 'react-native';
import {GameModalSurface} from './GameModalSurface';
import {localizedGuildDetailedGuide} from '../i18n/guild-detailed-guide-locales';
import {guildGuideLibraryText,guildGuideSectionTitle,type GuildGuideLibraryLabel} from '../i18n/guild-guide-library';
import {useGameLanguage} from '../i18n/GameLanguageProvider';
import {useGameTheme} from '../theme/ThemeContext';
import {ThemedIcon} from './ThemedNavigationIcon';
import {GuideTopicAccordion} from './GuideTopicAccordion';

type GuildRole='member'|'officer'|'leader'|null;
const GROUPS:readonly {id:GuildGuideLibraryLabel|'Raid';sections:readonly string[];leadership?:boolean}[]=[
 {id:'Getting started',sections:['Home']},
 {id:'Activities',sections:['Activities/Muster','Activities/Quests','Progress/Projects']},
 {id:'Progress',sections:['Progress/Skills','Hall/Bank','Hall/Construction','Hall/Shop']},
 {id:'Raid',sections:['PvE']},
 {id:'Community',sections:['Roster','Chat']},
 {id:'Leadership',sections:['Manage','Appearance'],leadership:true},
];

export function GuildGuideLibrary({visible,onClose,role,onOpenSection}:{visible:boolean;onClose:()=>void;role:GuildRole;onOpenSection?:(section:string)=>void}){
 const C=useGameTheme(),language=useGameLanguage(),t=(label:GuildGuideLibraryLabel)=>guildGuideLibraryText(language,label);
 const groupTitle=(id:GuildGuideLibraryLabel|'Raid')=>id==='Progress'?guildNavigationText(language,'Progression'):id==='Raid'?guildNavigationText(language,'Raid'):t(id);
 const [section,setSection]=useState<string|null>(null),[topicIndex,setTopicIndex]=useState(0);
 const leadership=role==='leader'||role==='officer';
 useEffect(()=>{if(!visible){setSection(null);setTopicIndex(0)}},[visible]);
 useEffect(()=>{if(!leadership&&(section==='Manage'||section==='Appearance')){setSection(null);setTopicIndex(0)}},[leadership,section]);
 if(!visible)return null;
 const guide=section?localizedGuildDetailedGuide(language,section):undefined;
 const canOpenSection=!!section&&GROUPS.some(group=>(!group.leadership||leadership)&&group.sections.includes(section));
 const choose=(id:string)=>{setSection(id);setTopicIndex(0)};
 const back=()=>{setSection(null);setTopicIndex(0)};
 return <GameModalSurface visible={visible} onClose={onClose} presentation="dialog" reduceMotion surfaceStyle={[s.modal,{borderColor:C.selectionLine}]}>
   <View style={s.shell}>
    <View style={s.header}>
     <View style={[s.icon,{backgroundColor:C.selection,borderColor:C.selectionLine}]}><ThemedIcon name="guild" size={23}/></View>
     <View style={s.flex}>
      <Text style={[s.eyebrow,{color:C.accent}]}>{t('Guild Guide').toUpperCase()}</Text>
      <Text accessibilityRole="header" style={[s.title,{color:C.text}]}>{guide&&section?guildGuideSectionTitle(language,section,guide.title):t('Browse guides')}</Text>
     </View>
     <Pressable accessibilityRole="button" accessibilityLabel={t('Close Guild Guide')} onPress={onClose} style={[s.close,{borderColor:C.line}]}><Text style={[s.closeText,{color:C.text}]}>×</Text></Pressable>
    </View>
    {!guide?<ScrollView style={s.libraryScroll} contentContainerStyle={s.body} showsVerticalScrollIndicator={false} showsHorizontalScrollIndicator={false}>
     <Text style={[s.intro,{color:C.muted}]}>{t('Choose a Guild topic to learn more.')}</Text>
     {GROUPS.filter(group=>!group.leadership||leadership).map(group=><View key={group.id} style={s.group}>
      <Text style={[s.groupTitle,{color:C.accent}]}>{groupTitle(group.id)}</Text>
      <View style={s.tiles}>{group.sections.map(id=>{
       const item=localizedGuildDetailedGuide(language,id);
       if(!item)return null;
       return <Pressable key={id} accessibilityRole="button" accessibilityLabel={guildGuideSectionTitle(language,id,item.title)} onPress={()=>choose(id)}
        style={({pressed})=>[s.tile,{backgroundColor:C.panel2,borderColor:C.line},pressed&&s.pressed]}>
        <Text style={[s.tileTitle,{color:C.text}]}>{guildGuideSectionTitle(language,id,item.title)}</Text>
        <Text numberOfLines={2} style={[s.tileDescription,{color:C.muted}]}>{item.body}</Text>
       </Pressable>;
      })}</View>
     </View>)}
    </ScrollView>:<View style={s.detail}>
     <Pressable accessibilityRole="button" accessibilityLabel={t('All guides')} onPress={back} style={s.back}><Text style={[s.backText,{color:C.accent}]}>‹ {t('All guides')}</Text></Pressable>
     <ScrollView key={section} style={s.topicScroll} contentContainerStyle={s.topicBody} showsVerticalScrollIndicator={false} showsHorizontalScrollIndicator={false}>
      <Text style={[s.intro,{color:C.muted}]}>{guide.body}</Text>
      <GuideTopicAccordion topics={guide.topics} expandedIndex={topicIndex} onChange={setTopicIndex}/>
     </ScrollView>
     {section&&canOpenSection&&onOpenSection?<Pressable accessibilityRole="button" testID="guild-guide-open-section" onPress={()=>{onClose();onOpenSection(section);}} style={({pressed})=>[s.openSection,{backgroundColor:C.selection,borderColor:C.selectionLine},pressed&&s.pressed]}><Text style={[s.backText,{color:C.text}]}>{t('Open section')} ›</Text></Pressable>:null}
    </View>}
   </View>
 </GameModalSurface>;
}
const s=StyleSheet.create({
 shell:{flexShrink:1,minHeight:0,gap:10},
 modal:{maxWidth:480,padding:13,overflow:'hidden'},
 libraryScroll:{flexShrink:1,minHeight:0},
 header:{flexDirection:'row',alignItems:'center',gap:9},flex:{flex:1,minWidth:0},icon:{width:42,height:42,borderWidth:1,borderRadius:10,alignItems:'center',justifyContent:'center'},
 eyebrow:{fontSize:10,fontWeight:'900',letterSpacing:.7},title:{fontSize:18,lineHeight:24,fontWeight:'800'},
 close:{width:44,height:44,borderWidth:1,borderRadius:10,alignItems:'center',justifyContent:'center'},closeText:{fontSize:22,lineHeight:27},
 body:{gap:13,paddingBottom:12},intro:{fontSize:13,lineHeight:20},group:{gap:7},groupTitle:{fontSize:11,fontWeight:'900',letterSpacing:.6},
 tiles:{flexDirection:'row',flexWrap:'wrap',gap:7},tile:{width:'48%',minWidth:130,flexGrow:1,gap:4,padding:10,minHeight:83,borderWidth:1,borderRadius:10,justifyContent:'center'},
 tileTitle:{fontSize:13,fontWeight:'800'},tileDescription:{fontSize:12,lineHeight:17},pressed:{opacity:.8},
 detail:{minHeight:0,flexShrink:1,gap:6},back:{minHeight:44,alignSelf:'flex-start',justifyContent:'center',paddingHorizontal:4},backText:{fontSize:12,fontWeight:'800'},
 openSection:{minHeight:44,borderWidth:1,borderRadius:6,alignItems:'center',justifyContent:'center',paddingHorizontal:8,paddingVertical:6},topicScroll:{flexShrink:1,minHeight:0},topicBody:{gap:10,paddingBottom:8},
});
