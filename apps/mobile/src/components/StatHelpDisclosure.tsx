import {useMemo,useState,type ReactNode} from 'react';
import {Pressable,StyleSheet,Text,View} from 'react-native';
import {useGameLanguage} from '../i18n/GameLanguageProvider';
import {statHelpText,type StatHelpId} from '../i18n/stat-help';
import {useGameTheme} from '../theme/ThemeContext';
import {spacing,typography,type ThemeColors} from '../theme/theme';

export type StatHelpEntry={id:StatHelpId;label:string};
export function StatHelpDisclosure({label,entries,summary,summaryLabel,inline=false,expanded:controlledExpanded,onExpandedChange,externalContent=false}:{label:string;entries:readonly StatHelpEntry[];summary?:ReactNode;summaryLabel?:string;inline?:boolean;expanded?:boolean;onExpandedChange?:(expanded:boolean)=>void;externalContent?:boolean}){
 const C=useGameTheme(),s=useMemo(()=>styles(C),[C]);
 const [localExpanded,setLocalExpanded]=useState(false);
 const expanded=controlledExpanded??localExpanded;
 const toggle=()=>{if(controlledExpanded===undefined)setLocalExpanded(!expanded);onExpandedChange?.(!expanded)};
 if(!entries.length)return null;
 return <View style={[s.wrap,inline&&s.inlineWrap]}>
  <Pressable accessibilityRole="button" accessibilityLabel={summaryLabel??label} accessibilityState={{expanded}} onPress={toggle} style={({pressed})=>[s.trigger,summary!=null&&s.compactTrigger,inline&&s.inlineTrigger,pressed&&s.pressed]}>
   {summary!=null?<View style={s.summary}>{summary}</View>:<Text style={s.label}>{label}</Text>}<Text accessible={false} style={s.icon}>{expanded?(inline?'⊖':'ⓘ −'):'ⓘ'}</Text>
  </Pressable>
  {expanded&&!externalContent?<StatHelpContent entries={entries}/>:null}
 </View>;
}
/** The Character inspector can keep its help content full-width below a narrow summary rail. */
export function StatHelpContent({entries}:{entries:readonly StatHelpEntry[]}){
 const language=useGameLanguage(),C=useGameTheme(),s=useMemo(()=>styles(C),[C]);
 return entries.length?<View style={s.content}>{entries.map(entry=><View key={entry.id} style={s.entry}><Text style={s.name}>{entry.label}</Text><Text style={s.copy}>{statHelpText(language,entry.id)}</Text></View>)}</View>:null;
}
function styles(C:ThemeColors){return StyleSheet.create({
 wrap:{borderColor:C.line,borderBottomWidth:StyleSheet.hairlineWidth},inlineWrap:{borderBottomWidth:0},
 trigger:{minHeight:44,flexDirection:'row',alignItems:'center',gap:spacing.sm,paddingHorizontal:spacing.sm,paddingVertical:spacing.xs},
 compactTrigger:{paddingHorizontal:0,paddingVertical:2},inlineTrigger:{gap:3},summary:{flex:1,minWidth:0},
 label:{...typography.caption,color:C.text,flex:1,fontWeight:'700'},icon:{color:C.accent,fontSize:18},
 pressed:{backgroundColor:C.panel2},content:{padding:spacing.sm,gap:spacing.sm,backgroundColor:C.panel2},entry:{gap:2},
 name:{...typography.bodyStrong,color:C.text},copy:{...typography.body,color:C.muted}
});}
