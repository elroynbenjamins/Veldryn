import {socialLabel,useSocialText} from '../i18n/social';
import {useGameLanguage} from '../i18n/GameLanguageProvider';
import {germanSocialManagementText} from '../i18n/social-management-de';
import {useMemo,useState,type ReactNode} from 'react';
import {SearchField} from './SearchField';
import {GameTextInput as TextInput} from './GameTextInput';
import {Pressable,Text,View,StyleSheet,Switch} from 'react-native';
import {radii,spacing,touchTargetMin,typography,type ThemeColors} from '../theme/theme';
import {useGameTheme} from '../theme/ThemeContext';
import {EMPTY_RECRUITMENT_FILTERS} from '../core/party-social';
import type {RecruitmentClientFilters,RecruitmentPostType,RecruitmentActivityLevel} from '../core/party-social';

export const recruitmentTags=(text:string)=>text.split(',').map(value=>value.trim().toLowerCase()).filter(Boolean);
const tagFieldLabel={activityTags:'Activities',playstyleTags:'Playstyle',availabilityTags:'Availability',guildInterestTags:'Guild interests'} as const;

export function RecruitmentFiltersPanel({value,onChange,hidePostType=false,partyMode=false}:{value:RecruitmentClientFilters;onChange:(value:RecruitmentClientFilters)=>void;hidePostType?:boolean;partyMode?:boolean}){
 const st=useSocialText(),language=useGameLanguage();
 const display=(source:string)=>germanSocialManagementText(language,source);
 const C=useGameTheme(),s=useMemo(()=>makeStyles(C),[C]);
 const [expanded,setExpanded]=useState(false);
 const [showAdvanced,setShowAdvanced]=useState(false);
 const count=Object.entries(value).filter(([key,v])=>key!=='query'&&(Array.isArray(v)?v.length>0:!!v)).length;
 const update=(patch:Partial<RecruitmentClientFilters>)=>onChange({...value,...patch});
 const toggle=<T,>(items:T[],item:T)=>items.includes(item)?items.filter(x=>x!==item):[...items,item];
 const advancedCount=((value.activityTags?.length??0)+(value.playstyleTags?.length??0)+(value.availabilityTags?.length??0)+(value.guildInterestTags?.length??0))+(value.language?1:0)+(value.region?1:0)+(value.maxMinCombatLevel?1:0)+(value.maxMinTotalLevel?1:0)+(value.requireOpenPartySpot?1:0);
 return <View style={s.root}>
  <View style={s.searchRow}><View style={s.search}><SearchField accessibilityLabel={st("Search recruitment")} placeholder={st("Search adverts")} placeholderTextColor={C.muted} value={value.query} onChangeText={query=>update({query})}/></View><Pressable accessibilityRole="button" accessibilityState={{expanded}} onPress={()=>setExpanded(v=>!v)} style={({pressed})=>[s.filterToggle,expanded&&s.filterToggleActive,pressed&&s.pressed]}><Text style={s.filterToggleText}>{expanded?st("Hide filters"):st("Filters")}</Text>{count>0?<View style={s.countBadge}><Text style={s.count}>{count}</Text></View>:null}</Pressable></View>
  {partyMode&&!expanded&&count>0?<View style={s.filterHead}><Text style={[s.filterTitle,{flex:1}]}>{value.requireOpenPartySpot?display('Open spots only'):st('Filters')+' · '+count}</Text><Pressable accessibilityRole="button" onPress={()=>onChange({...EMPTY_RECRUITMENT_FILTERS,query:value.query})} style={s.clear}><Text style={s.clearText}>{st('Clear')}</Text></Pressable></View>:null}
  {expanded?<View style={s.filterBody}>
   <FilterGroup label={display("QUICK MATCH")}>{[
    ['party','LFG + LFM'],['combat','Combat parties'],['skilling','Skilling parties'],['open','Open spots only']
   ].filter(([key])=>partyMode?key==='open':!hidePostType||key!=='party').map(([key,label])=><FilterChip key={key} label={display(label)} selected={key==='open'?!!value.requireOpenPartySpot:key==='party'?value.postTypes.includes('looking_for_party')||value.postTypes.includes('party_recruiting'):value.focuses.includes(key as 'combat'|'skilling')} onPress={()=>key==='open'?update({requireOpenPartySpot:!value.requireOpenPartySpot}):key==='party'?update({postTypes:value.postTypes.length===2?[]:['looking_for_party','party_recruiting']}):update({focuses:value.focuses.includes(key as 'combat'|'skilling')?value.focuses.filter(item=>item!==key):[...value.focuses,key as 'combat'|'skilling']})}/>)}</FilterGroup>
   <View style={s.filterHead}><Text style={s.filterTitle}>{st("RECRUITMENT FILTERS")}</Text>{count>0?<Pressable accessibilityRole="button" onPress={()=>onChange({...EMPTY_RECRUITMENT_FILTERS,query:value.query})} style={({pressed})=>[s.clear,pressed&&s.pressed]}><Text style={s.clearText}>{st("Clear")} {count}</Text></Pressable>:null}</View>
   {!hidePostType?<FilterGroup label={st("POST TYPE")}>{(['looking_for_party','party_recruiting','looking_for_guild','guild_recruiting'] as RecruitmentPostType[]).map(type=><FilterChip key={type} label={type==='looking_for_party'?st("LFG"):type==='party_recruiting'?st("LFM"):type==='looking_for_guild'?st("Guild seeker"):st("Guild recruiting")} selected={value.postTypes.includes(type)} onPress={()=>update({postTypes:toggle(value.postTypes,type)})}/>)}</FilterGroup>:null}
   {!partyMode?<FilterGroup label={st("FOCUS")}>{(['combat','skilling','mixed'] as const).map(focus=><FilterChip key={focus} label={socialLabel(language,focus)} selected={value.focuses.includes(focus)} onPress={()=>update({focuses:toggle(value.focuses,focus)})}/>)}</FilterGroup>:null}
   {!partyMode?<FilterGroup label={st("ROLE")}>{(['tank','damage','support'] as const).map(role=><FilterChip key={role} label={socialLabel(language,role)} selected={value.roles.includes(role)} onPress={()=>update({roles:toggle(value.roles,role)})}/>)}</FilterGroup>:null}
   <FilterGroup label={partyMode?display("ACTIVITY LEVEL"):st("PACE")}>{(['casual','regular','active','hardcore'] as RecruitmentActivityLevel[]).map(level=><FilterChip key={level} label={socialLabel(language,level==='hardcore'?'Tryhard':level.charAt(0).toUpperCase()+level.slice(1))} selected={value.activityLevels?.includes(level)??false} onPress={()=>update({activityLevels:toggle(value.activityLevels??[],level)})}/>)}</FilterGroup>
   <Pressable accessibilityRole="button" accessibilityState={{expanded:showAdvanced}} onPress={()=>setShowAdvanced(v=>!v)} style={({pressed})=>[s.advancedToggle,pressed&&s.pressed]}><Text style={s.advancedLabel}>{display(showAdvanced?'Hide advanced filters':'Advanced filters')}{advancedCount>0?' · '+advancedCount:''}</Text><Text style={s.chevron}>{showAdvanced?'−':'+'}</Text></Pressable>
   {showAdvanced?<>
    {(['activityTags','playstyleTags','availabilityTags','guildInterestTags'] as const).map(key=><TextInput key={key} accessibilityLabel={display(tagFieldLabel[key])} placeholder={display(tagFieldLabel[key])+display(' · comma separated')} placeholderTextColor={C.muted} style={s.input} defaultValue={value[key]?.join(', ')} onEndEditing={event=>update({[key]:recruitmentTags(event.nativeEvent.text)})}/>)}
    <View style={s.row}>{(['language','region'] as const).map(key=><TextInput key={key} accessibilityLabel={key==='language'?st('Language'):st('Region')} placeholder={key==='language'?st("Language"):st("Region")} placeholderTextColor={C.muted} style={[s.input,s.grow]} value={value[key]??''} maxLength={40} onChangeText={text=>update({[key]:text})}/>)}</View>
    <View style={s.row}>{(['maxMinCombatLevel','maxMinTotalLevel'] as const).map(key=><TextInput key={key} accessibilityLabel={key} placeholder={key==='maxMinCombatLevel'?st("My Combat level"):st("My Total level")} placeholderTextColor={C.muted} style={[s.input,s.grow]} keyboardType="number-pad" value={value[key]?.toString()??''} onChangeText={text=>update({[key]:text?Math.max(0,parseInt(text,10)||0):undefined})}/>)}</View>
    <View style={s.switchRow}><View style={s.switchCopy}><Text style={s.switchTitle}>{st("Open Party spots only")}</Text><Text style={s.switchHint}>{st("Hide full LFM posts.")}</Text></View><Switch accessibilityLabel={st("Only Parties with open spots")} value={value.requireOpenPartySpot??false} trackColor={{false:C.line,true:C.selectionLine}} thumbColor={value.requireOpenPartySpot?C.accent:C.muted} onValueChange={requireOpenPartySpot=>update({requireOpenPartySpot})}/></View>
   </>:null}
  </View>:null}
 </View>;
}

function FilterGroup({label,children}:{label:string;children:ReactNode}){const C=useGameTheme(),s=useMemo(()=>makeStyles(C),[C]);return <View style={s.group}><Text style={s.groupLabel}>{label}</Text><View accessibilityRole="tablist" style={s.row}>{children}</View></View>}
function FilterChip({label,selected,onPress}:{label:string;selected:boolean;onPress:()=>void}){const C=useGameTheme(),s=useMemo(()=>makeStyles(C),[C]);return <Pressable accessibilityRole="button" accessibilityState={{selected}} onPress={onPress} style={({pressed})=>[s.chip,selected&&s.chipSelected,pressed&&s.pressed]}><Text style={[s.chipText,selected&&s.chipTextSelected]}>{selected?'✓ ':''}{label}</Text></Pressable>}

function makeStyles(C:ThemeColors){return StyleSheet.create({
 root:{gap:spacing.sm},
 searchRow:{flexDirection:'row',alignItems:'center',gap:spacing.sm},search:{flex:1,minWidth:0},
 filterToggle:{minHeight:48,paddingHorizontal:11,flexDirection:'row',alignItems:'center',gap:6,borderWidth:1,borderColor:C.line,borderRadius:radii.md,backgroundColor:C.panel2},
 filterToggleActive:{borderColor:C.selectionLine,backgroundColor:C.selection},
 filterToggleText:{fontSize:11,fontWeight:'900',color:C.text},
 countBadge:{minWidth:19,height:19,paddingHorizontal:4,borderRadius:10,alignItems:'center',justifyContent:'center',backgroundColor:C.accent},
 count:{fontSize:10,color:C.dark?C.bg:C.primaryButtonText,fontWeight:'900'},
 filterBody:{gap:8,padding:9,borderWidth:1,borderColor:C.line,borderRadius:radii.md,backgroundColor:C.panel},
 filterHead:{flexDirection:'row',alignItems:'center',justifyContent:'space-between',gap:8},
 filterTitle:{...typography.caption,color:C.accent,fontWeight:'900',letterSpacing:.8},
 clear:{minHeight:44,justifyContent:'center',paddingHorizontal:4},clearText:{fontSize:11,color:C.info,fontWeight:'900'},
 group:{gap:6},groupLabel:{fontSize:10,color:C.accentSoft,fontWeight:'900',letterSpacing:1},
 row:{flexDirection:'row',flexWrap:'wrap',gap:5,alignItems:'center'},
 chip:{minHeight:44,paddingHorizontal:10,justifyContent:'center',borderWidth:1,borderColor:C.line,borderRadius:99,backgroundColor:C.panel2},
 chipSelected:{borderColor:C.selectionLine,backgroundColor:C.selection},
 chipText:{fontSize:12,color:C.muted,fontWeight:'800',textTransform:'capitalize'},chipTextSelected:{color:C.text},
 advancedToggle:{minHeight:40,paddingHorizontal:12,flexDirection:'row',alignItems:'center',gap:8,borderWidth:1,borderColor:C.line,borderRadius:8,backgroundColor:C.panel2},
 advancedLabel:{flex:1,fontSize:11,lineHeight:15,color:C.muted,fontWeight:'800'},
 chevron:{fontSize:16,color:C.muted,fontWeight:'900'},
 grow:{flex:1,minWidth:110},
 input:{minHeight:touchTargetMin,borderWidth:1,borderColor:C.line,borderRadius:radii.sm,paddingHorizontal:spacing.sm,color:C.text,backgroundColor:C.inputBg},
 switchRow:{minHeight:48,flexDirection:'row',alignItems:'center',gap:8,paddingVertical:4,borderTopWidth:StyleSheet.hairlineWidth,borderTopColor:C.line},
 switchCopy:{flex:1,minWidth:0},switchTitle:{fontSize:10.5,color:C.text,fontWeight:'800'},switchHint:{fontSize:8.5,color:C.muted,marginTop:1},
 pressed:{opacity:.72},
});}
