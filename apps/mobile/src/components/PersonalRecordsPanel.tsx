import {contentText} from '../i18n/content-text';
import {gameplayAccentV2} from '../theme/gameplay-identity-v2';
import {accountText,accountDuration} from '../i18n/account';
import type {Language} from '../i18n/languages';
import {useMemo,useState} from 'react';
import {Pressable,StyleSheet,Text,View} from 'react-native';
import {GameModalSurface} from './GameModalSurface';
import type {GameState} from '../core/types';
import {PERSONAL_RECORDS_V43,type PersonalRecordCategory,type PersonalRecordDefinition} from '../core/personal-records-v43';
import {Panel} from './Panel';
import {SectionHeadingV2} from './GameUiV2';
import {GameButton} from './GameButton';
import {radii,spacing,typography,type ThemeColors} from '../theme/theme';
import {useGameTheme} from '../theme/ThemeContext';

type Filter='all'|PersonalRecordCategory;
const categories:Filter[]=['all','combat','dungeon','raid','profession','activity','companion','party','guild'];
function formatValue(def:PersonalRecordDefinition,value:number,language:Language){
 if(def.unit==='milliseconds')return value<60000?(value/1000).toLocaleString(language,{maximumFractionDigits:2})+(language==='zh'?'秒':' s'):accountDuration(language,value/1000);
 if(def.unit==='seconds')return accountDuration(language,value);
 return Math.floor(value).toLocaleString(language);
}
const title=(value:Filter)=>value==='all'?'All categories':value[0].toUpperCase()+value.slice(1);

export function PersonalRecordsPanel({state}:{state:GameState}){
 const C=useGameTheme(),s=useMemo(()=>makeStyles(C),[C]);
 const language=state.settings.language;
 const a=(text:string,params?:Record<string,string|number>)=>accountText(language,text,params);

 const [filter,setFilter]=useState<Filter>('all'),[open,setOpen]=useState(false);
 const records=state.account.journalState?.records??{};
 const rows=PERSONAL_RECORDS_V43.filter(row=>filter==='all'||row.category===filter);
 const earned=PERSONAL_RECORDS_V43.filter(row=>records[row.id]).length;
 return <><Panel>
   <SectionHeadingV2 domain="quests" summary={earned+'/'+PERSONAL_RECORDS_V43.length}>{a("Best Performances")}</SectionHeadingV2>
   <Text style={s.copy}>{a("Trusted best-performance records. Lifetime totals remain in Achievements and statistics.")}</Text>
   <View style={s.filterRow}><View style={s.flex}><GameButton title={a('Category: {category} ▾',{category:a(title(filter))})} tone={filter==='all'?'secondary':'primary'} onPress={()=>setOpen(true)}/></View></View>
   {rows.map(def=>{const record=records[def.id];return <View key={def.id} style={[s.row,!record&&s.locked]}><View style={s.flex}><Text style={s.name}>{a(def.label)}</Text><Text style={s.meta}>{a(title(def.category))} · {a(def.description)}</Text>{record?.contextLabel?<Text style={s.context}>{contentText(language,record.contextLabel)}</Text>:null}</View><View style={s.valueCol}><Text style={record?s.value:s.empty}>{record?formatValue(def,record.value,language):'—'}</Text>{record?<Text style={s.date}>{new Date(record.achievedAtMs).toLocaleDateString(language)}</Text>:null}</View></View>})}
 </Panel>
 <GameModalSurface visible={open} onClose={()=>setOpen(false)} presentation="sheet"><View style={s.sheetBody}><Text style={s.title}>{a("Record Category")}</Text><Text style={s.copy}>{a("Choose which records to show.")}</Text>{categories.map(value=><Pressable key={value} onPress={()=>{setFilter(value);setOpen(false)}} style={[s.option,filter===value&&s.optionActive]}><Text style={[s.optionText,filter===value&&s.optionTextActive]}>{filter===value?'✓ ':''}{a(title(value))}</Text><Text style={s.optionCount}>{PERSONAL_RECORDS_V43.filter(row=>value==='all'||row.category===value).length}</Text></Pressable>)}<GameButton title={a("Close")} tone="secondary" onPress={()=>setOpen(false)}/></View></GameModalSurface></>;
}
const makeStyles=(C:ThemeColors)=>StyleSheet.create({flex:{flex:1,minWidth:0},title:{...typography.title,color:C.text},copy:{...typography.caption,color:C.muted,lineHeight:18,marginTop:4},filterRow:{flexDirection:'row',marginTop:8},row:{minHeight:64,flexDirection:'row',alignItems:'center',gap:8,paddingVertical:8,borderTopWidth:1,borderTopColor:C.line},locked:{opacity:.55},name:{...typography.bodyStrong,color:C.text},meta:{color:C.muted,fontSize:11,lineHeight:13},context:{color:gameplayAccentV2(C,'quests'),fontSize:11,marginTop:2},valueCol:{alignItems:'flex-end',maxWidth:100},value:{color:C.good,fontSize:15,fontWeight:'900'},empty:{color:C.muted,fontSize:16,fontWeight:'900'},date:{color:C.muted,fontSize:11,marginTop:2},sheetBody:{gap:6,paddingBottom:spacing.sm},option:{minHeight:48,flexDirection:'row',alignItems:'center',paddingHorizontal:12,borderWidth:1,borderColor:C.line,borderRadius:radii.md,backgroundColor:C.panel},optionActive:{borderColor:C.accent,backgroundColor:C.panel2},optionText:{flex:1,color:C.text,fontWeight:'800'},optionTextActive:{color:C.accent},optionCount:{color:C.muted,fontSize:11,fontWeight:'800'}});
