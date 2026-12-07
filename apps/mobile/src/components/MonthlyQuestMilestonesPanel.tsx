import {useEffect,useMemo,useRef,useState} from 'react';
import {Pressable,ScrollView,StyleSheet,Text,View} from 'react-native';
import type {GameState,SkillId,SkillState} from '../core/types';
import {MONTHLY_QUEST_MILESTONES,monthlyQuestMilestoneStatus,type MonthlyQuestMilestoneThreshold} from '../core/monthly-quest-milestones';
import {totalXpAtLevel} from '../core/progression';
import {monthlyQuestText} from '../i18n/monthly-quest-copy';
import {useGameTheme} from '../theme/ThemeContext';
import {type ThemeColors} from '../theme/theme';
import {GameButton} from './GameButton';
import {GameModalHeader,GameModalSurface} from './GameModalSurface';

type Selection={month:string;threshold:MonthlyQuestMilestoneThreshold};
type Props={
 state:GameState;nowMs:number;
 onClaim:(month:string,threshold:number,characterId:string,skillId:SkillId)=>Promise<boolean>;
 onClaimed?:(reward:{characterName:string;skillId:SkillId;xp:number})=>void;
};
const MAX_SKILL_XP=totalXpAtLevel(100);
const skillName=(id:SkillId)=>id.slice(0,1).toUpperCase()+id.slice(1);

export function MonthlyQuestMilestonesPanel({state,nowMs,onClaim,onClaimed}:Props){
 const C=useGameTheme(),styles=useMemo(()=>makeStyles(C),[C]);
 const language=state.settings.language;
 const t=(source:Parameters<typeof monthlyQuestText>[1],params?:Record<string,string|number>)=>monthlyQuestText(language,source,params);
 const months=monthlyQuestMilestoneStatus(state,nowMs);
 const [selection,setSelection]=useState<Selection|null>(null);
 const [characterId,setCharacterId]=useState(state.character?.id??'');
 const [skillId,setSkillId]=useState<SkillId|null>(null);
 const [error,setError]=useState('');
 const [busy,setBusy]=useState(false);
 const claimInFlight=useRef(false);
 const pendingReceipt=useRef<{month:string;threshold:MonthlyQuestMilestoneThreshold;characterId:string;characterName:string;skillId:SkillId}|null>(null);
 useEffect(()=>{
  const pending=pendingReceipt.current;
  if(!pending)return;
  const receipt=state.account.monthlyQuestMilestones?.months.find(row=>row.key===pending.month)?.claimed[pending.threshold];
  if(!receipt||receipt.characterId!==pending.characterId||receipt.skillId!==pending.skillId||!Number.isFinite(receipt.xpGranted)||receipt.xpGranted<=0)return;
  pendingReceipt.current=null;
  onClaimed?.({characterName:pending.characterName,skillId:receipt.skillId,xp:receipt.xpGranted});
 },[state.account.monthlyQuestMilestones,onClaimed]);
 const characters=[
  ...(state.character?[{id:state.character.id,name:state.character.name,skills:state.skills,faithXp:state.character.faith?.xp??0}]:[]),
  ...(state.otherCharacters??[]).map(row=>({id:row.character.id,name:row.character.name,skills:row.skills,faithXp:row.character.faith?.xp??0})),
 ];
 const selectedCharacter=characters.find(row=>row.id===characterId);
 const availableSkills=(selectedCharacter?.skills??[]).filter(skill=>Math.max(skill.xp,skill.skillId==='faith'?selectedCharacter?.faithXp??0:0)<MAX_SKILL_XP);
 const selectedMonth=selection?months.find(row=>row.key===selection.month):undefined;
 const selectedReward=selection?MONTHLY_QUEST_MILESTONES.find(row=>row.points===selection.threshold):undefined;
 const selectedSkill=availableSkills.find(skill=>skill.skillId===skillId);
 const selectedXp=selectedSkill?Math.max(selectedSkill.xp,selectedSkill.skillId==='faith'?selectedCharacter?.faithXp??0:0):0;
 const actualXp=selectedReward&&selectedSkill?Math.min(selectedReward.xp,Math.max(0,MAX_SKILL_XP-selectedXp)):0;
 const open=(month:string,threshold:MonthlyQuestMilestoneThreshold)=>{
  setSelection({month,threshold});setCharacterId(state.character?.id??characters[0]?.id??'');setSkillId(null);setError('');
 };
 const close=()=>{if(!busy){setSelection(null);setError('');}};
 const claim=async()=>{
  if(!selection||!selectedMonth||!selectedReward||!skillId||!characterId||busy||claimInFlight.current)return;
  claimInFlight.current=true;
  const attempt={month:selection.month,threshold:selection.threshold,characterId,characterName:selectedCharacter?.name??'',skillId};
  pendingReceipt.current=attempt;
  setBusy(true);setError('');
  try{
   const saved=await onClaim(selection.month,selection.threshold,characterId,skillId);
   if(!saved)throw new Error(t('Reward confirmation failed. Please try again.'));
   setSelection(null);setSkillId(null);
  }catch(err){if(pendingReceipt.current===attempt)pendingReceipt.current=null;setError(err instanceof Error?err.message:t('Could not claim reward. Please try again.'));}
  finally{claimInFlight.current=false;setBusy(false);}
 };
 return <View style={styles.panel}>
  <View style={styles.heading}>
   <View style={styles.fill}>
    <Text style={styles.eyebrow}>{t('MONTHLY QUEST MILESTONES')}</Text>
    <Text style={styles.title}>{t('Choose your Skill XP rewards')}</Text>
   </View>
  </View>
  <Text style={styles.muted}>{t('Daily +1 · Weekly +3 · Monthly +5 Quest Points · Account-wide.')}</Text>
  {months.map(month=><View key={month.key} style={styles.month}>
   <View style={styles.heading}>
    <Text style={styles.monthTitle}>{month.isPrevious?t('Previous month'):t('This month')} · {month.key}</Text>
    <Text style={styles.monthPoints}>{month.points} / 100 {t('pts')}</Text>
   </View>
   <View style={styles.progressTrack}><View style={[styles.progressFill,{width:(Math.min(100,month.points)+'%') as `${number}%`}]}/></View>
   {month.isPrevious?<Text style={styles.muted}>{t('Earned rewards can be claimed during the first 7 UTC days of the next month.')}</Text>:null}
   <View style={styles.milestoneList}>
    {MONTHLY_QUEST_MILESTONES.map((milestone,index)=>{
     const claimed=month.claimed.includes(milestone.points),ready=month.points>=milestone.points;
     return <Pressable key={milestone.points} accessibilityRole="button" accessibilityLabel={t('Milestone')+' '+(index+1)+', '+milestone.points+' '+t('points')+', '+milestone.xp+' '+t('Skill XP')+', '+(claimed?t('claimed'):ready?t('ready to claim'):t('Locked'))} accessibilityState={{disabled:claimed||!ready}}
      disabled={claimed||!ready} onPress={()=>open(month.key,milestone.points)}
      style={({pressed})=>[styles.milestone,{borderColor:ready?claimed?C.line:C.good:C.line,backgroundColor:ready&&!claimed?C.goodSurface:C.panel2},pressed&&{opacity:.8}]}>
      <View style={styles.milestoneInfo}>
       <Text style={styles.milestoneTitle}>{index+1}. {milestone.points} {t('points')}</Text>
       <Text style={styles.milestoneXp}>{milestone.xp.toLocaleString(language)} {t('Skill XP')}</Text>
      </View>
      <Text style={[styles.milestoneState,{color:claimed?C.muted:ready?C.good:C.muted}]}>{claimed?t('✓ Claimed'):ready?t('Choose skill'):t('Locked')}</Text>
     </Pressable>;
    })}
   </View>
  </View>)}
  <GameModalSurface visible={selection!==null} onClose={close} reduceMotion={state.settings.reduceMotion} dismissOnBackdrop={!busy}>
   <GameModalHeader domain="quests" eyebrow={t('MONTHLY MILESTONE')} title={(selectedReward?.xp??0).toLocaleString(language)+' '+t('Skill XP')} onClose={close} closeDisabled={busy}/>
   <ScrollView style={{maxHeight:480}} contentContainerStyle={styles.sheetContent} keyboardShouldPersistTaps="handled" showsVerticalScrollIndicator={false} showsHorizontalScrollIndicator={false}>
    <Text style={styles.muted}>{t('Choose one character and an eligible skill. The reward is granted immediately and cannot be reassigned.')}</Text>
    <Text style={styles.sectionTitle}>{t('Character')}</Text>
    <View style={styles.choices}>
     {characters.map(row=><Pressable key={row.id} accessibilityRole="button" accessibilityState={{selected:characterId===row.id}} onPress={()=>{setCharacterId(row.id);setSkillId(null);setError('');}} style={[styles.choice,{backgroundColor:characterId===row.id?C.accentSurface:C.panel2,borderColor:characterId===row.id?C.accent:C.line}]}>
      <Text style={styles.choiceText}>{row.name}</Text>
     </Pressable>)}
    </View>
    <Text style={styles.sectionTitle}>{t('Skill')}</Text>
    <View style={styles.choices}>
     {availableSkills.map((skill:SkillState)=><Pressable key={skill.skillId} accessibilityRole="button" accessibilityState={{selected:skillId===skill.skillId}} onPress={()=>{setSkillId(skill.skillId);setError('');}} style={[styles.choice,{backgroundColor:skillId===skill.skillId?C.accentSurface:C.panel2,borderColor:skillId===skill.skillId?C.accent:C.line}]}>
      <Text style={styles.choiceText}>{skillName(skill.skillId)} · {t('Lv')} {skill.level}</Text>
     </Pressable>)}
     {!availableSkills.length?<Text style={styles.muted}>{t('All skills for this character have reached the XP cap. Select another character.')}</Text>:null}
    </View>
    {selectedReward&&selectedSkill&&actualXp<selectedReward.xp?<Text style={[styles.muted,{color:C.warning}]}>{t('Near level 100: only {amount} of {total} XP will be applied. Choose another skill for the full reward.',{amount:actualXp.toLocaleString(language),total:selectedReward.xp.toLocaleString(language)})}</Text>:null}
    {error?<Text accessibilityLiveRegion="polite" style={[styles.muted,{color:C.bad}]}>{error}</Text>:null}
    <GameButton title={t('Claim Skill XP')} disabled={!selection||!selectedMonth||!skillId||busy} loading={busy} onPress={claim}/>
   </ScrollView>
  </GameModalSurface>
 </View>;
}
function makeStyles(C:ThemeColors){return StyleSheet.create({
 panel:{padding:10,gap:6,borderRadius:14,borderWidth:1,borderColor:C.lineStrong,backgroundColor:C.panelRaised},
 heading:{flexDirection:'row',alignItems:'center',justifyContent:'space-between',gap:8},
 fill:{flex:1,minWidth:0},
 eyebrow:{fontSize:10,color:C.accent,fontWeight:'900',letterSpacing:1},
 title:{fontSize:14,color:C.text,fontWeight:'800',marginTop:3},
 muted:{fontSize:11,color:C.muted,lineHeight:16},
 month:{gap:5,marginTop:2},
 monthTitle:{fontSize:12,color:C.text,fontWeight:'800',flex:1,minWidth:0},
 monthPoints:{fontSize:12,color:C.accent,fontWeight:'800'},
 progressTrack:{height:7,borderRadius:8,backgroundColor:C.line,overflow:'hidden'},
 progressFill:{height:'100%',backgroundColor:C.accent,borderRadius:8},
 milestoneList:{gap:4},
 milestone:{flexDirection:'row',alignItems:'center',minHeight:44,paddingVertical:5,paddingHorizontal:8,borderRadius:8,borderWidth:1,gap:6},
 milestoneInfo:{flex:1,minWidth:0,flexDirection:'row',flexWrap:'wrap',alignItems:'center',columnGap:8,rowGap:2},
 milestoneXp:{fontSize:11,lineHeight:15,color:C.muted},
 milestoneTitle:{fontSize:12,fontWeight:'800',color:C.text},
 milestoneState:{fontSize:11,fontWeight:'800',flexShrink:1,maxWidth:'42%',textAlign:'right'},
 sheetContent:{gap:12,paddingBottom:18},
 sectionTitle:{fontSize:13,fontWeight:'800',color:C.text,marginTop:8},
 choices:{flexDirection:'row',flexWrap:'wrap',gap:8},
 choice:{minHeight:42,paddingVertical:10,paddingHorizontal:12,borderWidth:1,borderRadius:9,justifyContent:'center'},
 choiceText:{fontSize:12,color:C.text,fontWeight:'700'},
});}
