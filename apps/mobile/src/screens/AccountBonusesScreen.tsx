import {countText} from '../i18n/context-text';
import {accountText,accountDuration} from '../i18n/account';
import {useEffect,useMemo,useState} from 'react';
import {Image,ScrollView,StyleSheet,Text,View} from 'react-native';
import type {GameState} from '../core/types';
import {accountBonusOverview} from '../core/account-bonuses';
import {dungeonShopCandyOfferArt} from '../theme/dungeon-shop-candy-art';
import {DisclosureV2,ScreenTitleV2,SectionV2} from '../components/GameUiV2';
import {radii,spacing,typography,type ThemeColors} from '../theme/theme';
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
 const [showRules,setShowRules]=useState(false);
 const language=state.settings.language;
 const a=(text:string,params?:Record<string,string|number>)=>accountText(language,text,params);

 const C=useGameTheme(),s=useMemo(()=>makeStyles(C),[C]);
 const overview=accountBonusOverview(state,currentTime);
 const permanentSources=overview.sources.filter(row=>row.scope!=='temporary');
 return <ScrollView contentContainerStyle={s.root} showsVerticalScrollIndicator={false} showsHorizontalScrollIndicator={false}>
  <ScreenTitleV2 title={a("Bonuses")} domain="magic" summary={a("Active right now on this character.")}/>

  {overview.temporaries.length?<SectionV2 title={a("Temporary bonuses")} domain="magic" summary={countText(language,overview.temporaries.length,a("Active"))}>
   {overview.temporaries.map(row=>{
    const candyArt=row.id.startsWith('dungeon-candy:')?dungeonShopCandyOfferArt('dshop_candy_'+row.id.slice('dungeon-candy:'.length)):undefined;
    return <View key={row.id} style={s.source}>
    {candyArt?<Image source={candyArt} resizeMode="contain" style={s.candyIcon} accessible={false}/>:null}
    <View style={s.flex}><Text style={s.name}>{a(row.label)}</Text><Text style={s.meta}>{a(row.source)} · {accountDuration(language,row.remainingSeconds)} · {a(row.clock==='real'?'Real time':'Activity time')}{row.queuedSeconds?' · '+countText(language,accountDuration(language,row.queuedSeconds),a('queued')):''}</Text>
    <Text style={s.meta}>{row.effects.map(effect=>a(effect.label)).join(' · ')}</Text></View>
    <View>{row.effects.map(effect=><Text key={effect.label} style={s.value}>+{pct(effect.percent)}</Text>)}</View>
   </View>})}
   <Text style={s.subhead}>{a("Combined")}</Text>
   {overview.combinedTemporary.map(effect=><View key={effect.label} style={s.row}><Text style={[s.name,s.flex]}>{a(effect.label)}</Text><Text style={s.value}>+{pct(effect.percent)}</Text></View>)}
  </SectionV2>:null}

  <SectionV2 title={a("Permanent modifiers")} domain="magic">
   {overview.modifiers.length?overview.modifiers.map(row=><View key={row.id} style={s.row}><View style={s.flex}><Text style={s.name}>{a(row.label)}</Text><Text style={s.meta}>{row.direction==='reduction'?a("Less taken / consumed"):a("Effective increase")}</Text></View><Text style={row.direction==='reduction'?s.reduction:s.value}>{row.direction==='reduction'?'−':'+'}{pct(row.percent)}</Text></View>):<Text style={s.empty}>{a("No permanent gameplay modifiers are active on this character yet.")}</Text>}
  </SectionV2>

  <SectionV2 title={a("Active sources")} domain="magic">
   {permanentSources.length?permanentSources.map(row=><View key={row.id} style={s.source}><View style={s.flex}><Text style={s.name}>{a(row.label)}</Text><Text style={s.meta}>{a(row.detail)}</Text></View><View style={[s.scope,row.scope==='account'?s.accountScope:s.characterScope]}><Text style={s.scopeText}>{row.scope==='account'?a("ACCOUNT"):a("CHARACTER")}</Text></View></View>):<Text style={s.empty}>{a("No permanent source is contributing a bonus yet.")}</Text>}
  </SectionV2>

  <DisclosureV2 title={a("What counts here")} expanded={showRules} onToggle={()=>setShowRules(value=>!value)}>
   <Text style={s.copy}>{a("A single view of modifiers that are actually active in gameplay right now. Collection ownership is account-wide; selected Faith and permanent boost sources follow the active character.")}</Text>
   <Text style={s.copy}>{a("This screen shows the bonuses that apply to combat, skilling and rewards right now. Locked collectibles and inactive entitlements are not counted. Collection caps are already applied before the totals are shown.")}</Text>
  </DisclosureV2>
 </ScrollView>;
}

function makeStyles(C:ThemeColors){return StyleSheet.create({
 root:{padding:spacing.lg,gap:spacing.md,paddingBottom:110},
 copy:{...typography.body,color:C.muted,lineHeight:20},
 subhead:{...typography.bodyStrong,color:C.muted,marginTop:spacing.xs},
 flex:{flex:1,minWidth:0},
 candyIcon:{width:36,height:36},
 row:{minHeight:48,flexDirection:'row',alignItems:'center',gap:spacing.sm,borderBottomWidth:1,borderBottomColor:C.line},
 name:{...typography.bodyStrong,color:C.text},
 meta:{...typography.caption,color:C.muted},
 value:{...typography.bodyStrong,color:C.good,fontSize:16},
 reduction:{...typography.bodyStrong,color:C.info,fontSize:16},
 source:{minHeight:52,flexDirection:'row',alignItems:'center',gap:spacing.sm,borderBottomWidth:1,borderBottomColor:C.line},
 scope:{paddingHorizontal:7,paddingVertical:4,borderWidth:1,borderRadius:radii.sm},
 accountScope:{borderColor:C.accent,backgroundColor:C.panel2},
 characterScope:{borderColor:C.info,backgroundColor:C.panel2},
 scopeText:{fontSize:10,color:C.text,fontWeight:'900',letterSpacing:.5},
 empty:{...typography.body,color:C.muted,paddingVertical:8},
});}
