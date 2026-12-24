/** Hidden Skills 2.0 read-only Mastery card. */
import {useGameLanguage} from '../i18n/GameLanguageProvider';
import {textD} from '../i18n/screen-copy-d';
import React,{useEffect,useState} from 'react';
import {Text,View,StyleSheet} from 'react-native';
import type {ClassId} from '../core/types';
import {projectCombinedClassMasteryUiV2,type CombinedClassMasteryEvidenceV2,type CombinedMasteryReadV2} from '../core/combined-class-mastery-preview-v2';
import {SKILLS_V2_CLASS_NAMES} from '../content/skills-v2-preview';
import {Panel} from './Panel';
import {GameButton} from './GameButton';
import {useGameTheme} from '../theme/ThemeContext';
import {typography,radii} from '../theme/theme';
export function CombinedClassMasteryV2({classId,characterId,evidence,reader}:{classId:ClassId;characterId?:string;evidence?:CombinedClassMasteryEvidenceV2;reader?:CombinedMasteryReadV2}){
 // Remount on character switch; state never crosses character/class identity.
 return <MasteryCard key={(characterId??'none')+'|'+classId} classId={classId} characterId={characterId} evidence={evidence} reader={reader}/>;
}
function MasteryCard({classId,characterId,evidence,reader}:{classId:ClassId;characterId?:string;evidence?:CombinedClassMasteryEvidenceV2;reader?:CombinedMasteryReadV2}){
 const C=useGameTheme();
 const [loaded,setLoaded]=useState<{reader:CombinedMasteryReadV2;evidence:CombinedClassMasteryEvidenceV2&{bankRevision:number};generation:number}|null>(null);
 const [generation,setGeneration]=useState(0);
 const language=useGameLanguage(),t=(source:string,params?:Record<string,string|number>)=>textD(language,source,params);
 const [failed,setFailed]=useState<{reader:CombinedMasteryReadV2;generation:number}|null>(null);
 useEffect(()=>{
  let cancelled=false;
  if(!reader||!characterId)return;
  void reader(characterId).then(next=>{
   if(cancelled)return;
   if(!Number.isSafeInteger(next?.bankRevision)||next.bankRevision<0||!projectCombinedClassMasteryUiV2(next,characterId,classId))throw Error('mastery_read_scope');
   setLoaded(previous=>previous?.reader===reader&&previous.evidence.bankRevision>next.bankRevision?null:{reader,evidence:next,generation});
  }).catch(()=>{if(!cancelled){setLoaded(null);setFailed({reader,generation});}});
  return ()=>{cancelled=true;};
 },[reader,characterId,classId,generation]);
 const current=reader?(loaded?.reader===reader&&loaded.generation===generation?loaded.evidence:undefined):evidence;
 const value=projectCombinedClassMasteryUiV2(current,characterId,classId);
 const readFailed=!!reader&&failed?.reader===reader&&failed.generation===generation;
 const name=t('{name} Mastery',{name:SKILLS_V2_CLASS_NAMES[classId]});
 return <Panel style={s.card}>
  <Text style={[typography.caption,{color:C.accent,fontWeight:'800'}]}>{t('CLASS MASTERY')}</Text>
  <View style={s.heading}>
   <View style={s.copy}><Text style={[typography.bodyStrong,{color:C.text}]}>{name}</Text><Text style={[typography.caption,{color:C.muted}]}>{t('One class skill · All earned class XP')}</Text></View>
   <Text style={[typography.title,{color:C.accent}]}>{value?t('Lv {level}',{level:value.level}):'—'}</Text>
  </View>
  {value?<><View accessibilityRole="progressbar" accessibilityLabel={t('{name} progress',{name})} accessibilityValue={{min:0,max:100,now:Math.floor(value.ratio*100)}} style={[s.track,{backgroundColor:C.panel2,borderColor:C.line}]}>
   <View style={[s.fill,{backgroundColor:C.accent,width:`${value.ratio*100}%` as `${number}%`}]}/>
  </View><Text style={[typography.caption,{color:C.muted}]}>{value.maxed?t('Mastered'):t('{current} / {need} XP to next level',{current:Math.floor(value.current).toLocaleString(language),need:value.need.toLocaleString(language)})}</Text></>:
  <Text style={[typography.caption,{color:C.muted}]}>{t(reader?(readFailed?'Mastery unavailable. Refresh to try again.':'Mastery progress unavailable until a verified read completes.'):'Mastery progress unavailable until verified migration data is supplied.')}</Text>}
  {reader&&characterId?<GameButton compact title={t('Refresh Mastery')} tone="secondary" onPress={()=>setGeneration(n=>n+1)}/>:null}
 </Panel>;
}
const s=StyleSheet.create({card:{gap:6},heading:{flexDirection:'row',alignItems:'center',gap:8},copy:{flex:1,minWidth:0,gap:2},track:{height:9,borderWidth:1,borderRadius:radii.sm,overflow:'hidden'},fill:{height:'100%'}});
