import {contentText} from '../i18n/content-text';
import {useMemo} from 'react';
import {useGameLanguage} from '../i18n/GameLanguageProvider';
import {progressionT,progressionText,type ProgressionKey} from '../i18n/progression';
import {StyleSheet,Text,View} from 'react-native';
import type {GameState} from '../core/types';
import type {WorkingTowardDestination} from '../core/working-toward';
import {regionalStoryLeads,nextRegionalStoryLead} from '../core/regional-story-leads';
import {equipmentColors,radii,spacing,typography,type ThemeColors} from '../theme/theme';
import {useGameTheme} from '../theme/ThemeContext';
import {GameButton} from './GameButton';

const regionLabel:Record<string,string>={SUNSCAR:'SUNSCAR',FROSTMARCH:'FROSTMARCH',ASHLANDS:'ASHLANDS'};
export function RegionalStoryLeadsPanel({state,regionId,onOpenCombat}:{state:GameState;regionId:'SUNSCAR'|'FROSTMARCH'|'ASHLANDS';onOpenCombat:(destination:WorkingTowardDestination)=>void}){
 const C=useGameTheme(),s=useMemo(()=>makeStyles(C),[C]);
  const contextLanguage=useGameLanguage(),language=state.settings.language??contextLanguage;
  const t=(key:ProgressionKey,params?:Record<string,string|number>)=>progressionT(language,key,params);
  const p=(text:string)=>progressionText(language,text);

 const leads=regionalStoryLeads(regionId,state),lead=nextRegionalStoryLead(regionId,state);
 const studied=leads.filter(row=>row.status==='mastered').length,allStudied=studied===leads.length;
 if(!lead)return null;
 return <View style={s.root}>
  <View style={s.head}>
    <View style={s.flex}><Text style={s.eyebrow}>{regionLabel[regionId]} · {contentText(language,'OPTIONAL STORY')}</Text><Text style={s.title}>{t("Story leads")}</Text></View>
    <Text style={s.progressValue}>{studied}/{leads.length}</Text>
  </View>
  {allStudied?<Text style={s.copy}>{p("All regional story leads studied.")}</Text>:<View style={[s.card,lead.status==='available'&&s.active,lead.status==='locked'&&s.locked]}>
    <View style={s.head}><View style={s.flex}><Text style={s.chapter}>{contentText(language,"LEAD")} {lead.chapter} · {contentText(language,lead.location).toUpperCase()}</Text><Text style={s.name}>{contentText(language,lead.title)}</Text></View><Text style={[s.status,lead.status==='available'?s.statusReady:s.statusLocked]}>{lead.status==='locked'?contentText(language,'LV {level}',{level:lead.minLevel}):t("AVAILABLE")}</Text></View>
    <Text numberOfLines={2} style={s.story}>{contentText(language,lead.lore)}</Text>
    <Text style={s.objective}>{contentText(language,'HUNT')} · {contentText(language,lead.monsterName)}</Text>
    <Text numberOfLines={2} style={s.copy}>{contentText(language,lead.objective)}</Text>
    <View style={s.progress}><Text style={s.progressLabel}>{t("MASTERY")}</Text><Text style={s.progressValue}>{Math.min(lead.masteryRank,lead.requiredMasteryRank)} / {lead.requiredMasteryRank}</Text></View>
    <View accessibilityRole="progressbar" accessibilityLabel={t("MASTERY")} accessibilityValue={{min:0,max:lead.requiredMasteryRank,now:Math.min(lead.masteryRank,lead.requiredMasteryRank)}} style={s.track}><View style={[s.trackFill,{width:`${Math.min(100,lead.masteryRank/lead.requiredMasteryRank*100)}%` as `${number}%`}]}/></View>
    {lead.regionId==='SUNSCAR'?<Text style={s.milestone}>{t("Rank 5 unlocks +1% damage against this monster.")}</Text>:null}
    {lead.status==='available'&&lead.huntDestination&&<GameButton compact title={t("Open hunt")} tone="secondary" onPress={()=>{if(lead.huntDestination)onOpenCombat(lead.huntDestination);}}/>}
  </View>}
 </View>;
}
const makeStyles=(C:ThemeColors)=>StyleSheet.create({
 root:{gap:spacing.sm,padding:spacing.md,borderWidth:1,borderColor:C.line,borderRadius:radii.lg,backgroundColor:C.panel},
 eyebrow:{...typography.caption,color:equipmentColors.goldSoft,fontWeight:'900',letterSpacing:1},
 title:{...typography.title,color:C.text},copy:{...typography.body,color:C.muted,lineHeight:19},
 card:{gap:7,padding:spacing.sm,borderWidth:1,borderColor:C.line,borderRadius:radii.md,backgroundColor:C.panel2},
 active:{borderColor:C.info},mastered:{borderColor:C.good},locked:{opacity:.55},
 head:{flexDirection:'row',alignItems:'flex-start',gap:8},flex:{flex:1,minWidth:0},
 chapter:{...typography.caption,color:C.accent,fontWeight:'900'},name:{...typography.bodyStrong,color:C.text,fontSize:15},
 status:{fontSize:9,lineHeight:12,fontWeight:'900',letterSpacing:.6},statusDone:{color:C.good},statusReady:{color:C.info},statusLocked:{color:C.muted},
 story:{...typography.body,color:C.text,lineHeight:19},objective:{...typography.caption,color:equipmentColors.goldSoft,fontWeight:'900',letterSpacing:.6},
 progress:{flexDirection:'row',justifyContent:'space-between',paddingTop:5,borderTopWidth:1,borderTopColor:C.line},track:{height:5,backgroundColor:C.line,borderRadius:8,overflow:'hidden'},trackFill:{height:'100%',backgroundColor:C.info},milestone:{...typography.caption,color:C.good,lineHeight:17},progressLabel:{...typography.caption,color:C.muted,fontWeight:'900'},progressValue:{...typography.caption,color:C.text,fontWeight:'900'},
});
