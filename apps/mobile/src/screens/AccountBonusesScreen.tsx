import {accountText,accountDuration} from '../i18n/account';
import {useEffect,useMemo,useState} from 'react';
import {ScrollView,StyleSheet,Text,View} from 'react-native';
import type {GameState} from '../core/types';
import {accountBonusOverview} from '../core/account-bonuses';
import {Panel} from '../components/Panel';
import {radii,spacing,typography,equipmentTheme,type ThemeColors} from '../theme/theme';
import {useGameTheme} from '../theme/ThemeContext';

function duration(seconds:number){
 const s=Math.max(0,Math.floor(seconds)),h=Math.floor(s/3600),m=Math.floor((s%3600)/60);
 return h?h+'h '+m+'m':m?m+'m':s+'s';
}
function pct(value:number){return value.toFixed(value>=10?0:2)+'%'}

export function AccountBonusesScreen({state,nowMs}:{state:GameState;nowMs?:number}){
 const [clock,setClock]=useState(Date.now);
 useEffect(()=>{const timer=setInterval(()=>setClock(Date.now()),1000);return()=>clearInterval(timer);},[]);
 const currentTime=nowMs??clock;
 const language=state.settings.language;
 const a=(text:string,params?:Record<string,string|number>)=>accountText(language,text,params);

  const C=useGameTheme(),equipmentColors=equipmentTheme(C),s=useMemo(()=>makeStyles(C),[C]);
 const overview=accountBonusOverview(state,currentTime);
 const permanentSources=overview.sources.filter(row=>row.scope!=='temporary');
 return <ScrollView contentContainerStyle={s.root} showsVerticalScrollIndicator={false} showsHorizontalScrollIndicator={false}>
  <Text style={s.kicker}>{a("ACCOUNT & CHARACTER")}</Text>
  <Text accessibilityRole="header" style={s.heading}>{a("Bonuses")}</Text>
  <Text style={s.copy}>{a("A single view of modifiers that are actually active in gameplay right now. Collection ownership is account-wide; selected Faith and permanent boost sources follow the active character.")}</Text>

  {overview.temporaries.length?<Panel>
   <View style={s.headRow}><Text style={[s.section,s.flex]}>{a("TEMPORARY BONUSES")}</Text><Text style={s.meta}>{overview.temporaries.length} {a("Active")}</Text></View>
   {overview.temporaries.map(row=><View key={row.id} style={s.source}>
    <View style={s.flex}><Text style={s.name}>{a(row.label)}</Text><Text style={s.meta}>{a(row.source)} · {accountDuration(language,row.remainingSeconds)} · {a(row.clock==='real'?'Real time':'Activity time')}{row.queuedSeconds?' · '+accountDuration(language,row.queuedSeconds)+' '+a('queued'):''}</Text>
    <Text style={s.meta}>{row.effects.map(effect=>a(effect.label)).join(' · ')}</Text></View>
    <View>{row.effects.map(effect=><Text key={effect.label} style={s.value}>+{pct(effect.percent)}</Text>)}</View>
   </View>)}
   <Text style={s.section}>{a("COMBINED TEMPORARY BONUSES")}</Text>
   {overview.combinedTemporary.map(effect=><View key={effect.label} style={s.headRow}><Text style={[s.name,s.flex]}>{a(effect.label)}</Text><Text style={s.value}>+{pct(effect.percent)}</Text></View>)}
  </Panel>:null}

  <Panel>
   <Text style={s.section}>{a("EFFECTIVE PERMANENT MODIFIERS")}</Text>
   {overview.modifiers.length?overview.modifiers.map(row=><View key={row.id} style={s.row}><View style={s.flex}><Text style={s.name}>{a(row.label)}</Text><Text style={s.meta}>{row.direction==='reduction'?a("Less taken / consumed"):a("Effective increase")}</Text></View><Text style={row.direction==='reduction'?s.reduction:s.value}>{row.direction==='reduction'?'−':'+'}{pct(row.percent)}</Text></View>):<Text style={s.empty}>{a("No permanent gameplay modifiers are active on this character yet.")}</Text>}
  </Panel>

  <Panel>
   <Text style={s.section}>{a("ACTIVE SOURCES")}</Text>
   {permanentSources.length?permanentSources.map(row=><View key={row.id} style={s.source}><View style={s.flex}><Text style={s.name}>{a(row.label)}</Text><Text style={s.copy}>{a(row.detail)}</Text></View><View style={[s.scope,row.scope==='account'?s.accountScope:s.characterScope]}><Text style={s.scopeText}>{row.scope==='account'?a("ACCOUNT"):a("CHARACTER")}</Text></View></View>):<Text style={s.empty}>{a("No permanent source is contributing a bonus yet.")}</Text>}
  </Panel>

  <Panel>
   <Text style={s.section}>{a("WHAT COUNTS HERE")}</Text>
   <Text style={s.copy}>{a("This screen reflects the same runtime multiplier calculation used by combat, skilling, rewards and other supported systems. Locked collectibles and inactive entitlements are not counted. Collection caps are already applied before the totals are shown.")}</Text>
  </Panel>
 </ScrollView>;
}

function makeStyles(C:ThemeColors){const equipmentColors=equipmentTheme(C);return StyleSheet.create({
 root:{padding:spacing.lg,gap:spacing.md,paddingBottom:110},
 kicker:{...typography.caption,color:C.accent,fontWeight:'900',letterSpacing:1},
 heading:{...typography.hero,color:C.text},
 copy:{...typography.body,color:C.muted,lineHeight:20},
 section:{...typography.caption,color:C.accent,fontWeight:'900',letterSpacing:.9},
 title:{...typography.title,color:C.text,marginTop:2},
 flex:{flex:1,minWidth:0},
 headRow:{flexDirection:'row',alignItems:'center',gap:spacing.sm},
 temporary:{color:C.good,fontSize:24,fontWeight:'900'},
 row:{minHeight:48,flexDirection:'row',alignItems:'center',gap:spacing.sm,borderBottomWidth:1,borderBottomColor:C.line},
 name:{...typography.bodyStrong,color:C.text},
 meta:{...typography.caption,color:C.muted},
 value:{...typography.bodyStrong,color:C.good,fontSize:16},
 reduction:{...typography.bodyStrong,color:C.info,fontSize:16},
 source:{minHeight:52,flexDirection:'row',alignItems:'center',gap:spacing.sm,borderBottomWidth:1,borderBottomColor:C.line},
 scope:{paddingHorizontal:7,paddingVertical:4,borderWidth:1,borderRadius:radii.sm},
 accountScope:{borderColor:C.accent,backgroundColor:C.panel2},
 characterScope:{borderColor:C.info,backgroundColor:C.panel2},
 scopeText:{fontSize:8,color:C.text,fontWeight:'900',letterSpacing:.5},
 empty:{...typography.body,color:C.muted,paddingVertical:8},
});}
