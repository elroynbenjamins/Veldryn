/** Private 2.3 finale theater. An authorized host must deliver a matching
 * recorded replay and tier detail; this component performs no requests,
 * reward actions, local simulations or independent animation clock. */
import {useMemo} from 'react';
import {StyleSheet,Text,View} from 'react-native';
import {GroupVisualReviewPanelV2} from './GroupVisualReviewPanelV2';
import {validateGroupVisualReviewV2,type GroupPortraitBindingV2} from '../content/group-visual-review-v2';
import type {EffectQualityV2} from '../content/skill-effects-v2';
import {useGameTheme} from '../theme/ThemeContext';
import {gameplayAccentV2} from '../theme/gameplay-identity-v2';
import {spacing,typography} from '../theme/theme';

type Cue={
 atMs:number;kind:'warning'|'impact'|'interrupt'|'phase';
 abilityId:string;title:string;castTimeMs?:number;interruptible?:boolean;
 hpThresholdPct?:number;allyId?:string;
};
type Contribution={
 allyId:string;role:'tank'|'damage'|'support';
 damageDone:number;healingDone:number;shieldsCreated:number;damageTaken:number;interrupts:number;
};
type TierDetail={
 tier:number;result:'victory'|'wipe'|'timeout';durationMs:number;detailsDigest:string;
 bossMaxHp:number;bossRemainingHp:number;cues:readonly Cue[];
};
const record=(v:unknown):v is Record<string,unknown>=>!!v&&typeof v==='object'&&!Array.isArray(v);
const finite=(v:unknown):v is number=>typeof v==='number'&&Number.isFinite(v)&&v>=0;
const int=(v:unknown):v is number=>finite(v)&&Number.isSafeInteger(v);
const digest=(v:unknown):v is string=>typeof v==='string'&&/^[a-f0-9]{64}$/.test(v);
const title=(v:unknown):v is string=>typeof v==='string'&&v.length>0&&v.length<=80;
function decodeDetail(raw:unknown,expectedDigest:string,duration:number,allies:readonly string[]):TierDetail|null{
 if(!record(raw)||!digest(expectedDigest)||raw.detailsDigest!==expectedDigest||
  !int(raw.tier)||raw.tier<1||raw.tier>12||raw.durationMs!==duration||
  !['victory','wipe','timeout'].includes(String(raw.result))||
  !finite(raw.bossMaxHp)||raw.bossMaxHp<=0||!finite(raw.bossRemainingHp)||
  raw.bossRemainingHp>raw.bossMaxHp||!Array.isArray(raw.cues)||raw.cues.length>1024)return null;
 let last=-1;
 const cues:Cue[]=[];
 for(const c of raw.cues){
  if(!record(c)||!int(c.atMs)||c.atMs<last||c.atMs>duration||
   !['warning','impact','interrupt','phase'].includes(String(c.kind))||
   typeof c.abilityId!=='string'||!/^PE_V90_[A-Z0-9_]{1,96}$/.test(c.abilityId)||
   !title(c.title))return null;
  if(c.kind==='warning'&&(!int(c.castTimeMs)||c.castTimeMs<1||c.castTimeMs>3000||
   typeof c.interruptible!=='boolean'))return null;
  if(c.kind==='phase'&&c.hpThresholdPct!==70&&c.hpThresholdPct!==35)return null;
  if(c.kind==='interrupt'&&(typeof c.allyId!=='string'||!allies.includes(c.allyId)))return null;
  last=c.atMs;
  cues.push({atMs:c.atMs,kind:c.kind as Cue['kind'],abilityId:c.abilityId,title:c.title,
   ...(c.kind==='warning'?{castTimeMs:c.castTimeMs as number,interruptible:c.interruptible as boolean}:{}),
   ...(c.kind==='phase'?{hpThresholdPct:c.hpThresholdPct as number}:{}),
   ...(c.kind==='interrupt'?{allyId:c.allyId as string}:{})});
 }
 return {tier:raw.tier,result:raw.result as TierDetail['result'],durationMs:duration,
  detailsDigest:expectedDigest,bossMaxHp:raw.bossMaxHp,bossRemainingHp:raw.bossRemainingHp,cues};
}
function decodeContributions(raw:unknown,allies:readonly {id:string;role?:string}[]):Contribution[]|null{
 if(!Array.isArray(raw)||raw.length!==allies.length)return null;
 const fields=['damageDone','healingDone','shieldsCreated','damageTaken','interrupts'] as const;
 const output:Contribution[]=[];
 for(let i=0;i<raw.length;i++){
  const row=raw[i],ally=allies[i];
  if(!record(row)||row.allyId!==ally.id||row.role!==ally.role||
   !['tank','damage','support'].includes(String(row.role))||
   !fields.every(k=>finite(row[k]))||!int(row.interrupts))return null;
  output.push({allyId:ally.id,role:row.role as Contribution['role'],
   damageDone:row.damageDone as number,healingDone:row.healingDone as number,
   shieldsCreated:row.shieldsCreated as number,damageTaken:row.damageTaken as number,
   interrupts:row.interrupts});
 }
 return output;
}
const fmt=(n:number)=>Math.round(n).toLocaleString('en-US');
function visibleCues(cues:readonly Cue[],cursor:number){
 let phase:Cue|null=null,warning:Cue|null=null,recent:Cue|null=null;
 for(const cue of cues){
  if(cue.atMs>cursor)break;
  if(cue.kind==='phase')phase=cue;
  if(cue.kind==='warning')warning=cue;
  if((cue.kind==='interrupt'||cue.kind==='impact')&&warning?.abilityId===cue.abilityId)warning=null;
  recent=cue;
 }
 // A cast can disappear on death or control without an explicit completion.
 // Never keep a warning past its authored duration or infer an impact.
 if(warning&&cursor>=warning.atMs+(warning.castTimeMs??0))warning=null;
 return {phase,warning,recent:recent&&cursor-recent.atMs<=3000?recent:null};
}

export function PartyFinaleReviewPanel23({
 visual,tierDetail,expectedEncounterId,expectedRevision,expectedDetailsDigest,
 cursorMs,quality,reduceMotion=false,portraitBinding,
}:{
 visual:unknown;tierDetail:unknown;expectedEncounterId:string;expectedRevision:string;
 expectedDetailsDigest:string;cursorMs:number;
 quality?:EffectQualityV2;reduceMotion?:boolean;
 portraitBinding?:GroupPortraitBindingV2;
}){
 const C=useGameTheme(),accent=gameplayAccentV2(C,'social');
 const replay=useMemo(()=>validateGroupVisualReviewV2(visual,{
  encounterId:expectedEncounterId,revision:expectedRevision,
 }),[visual,expectedEncounterId,expectedRevision]);
 const allies=replay?.actors.slice(0,-1)??[];
 const detail=useMemo(()=>replay?.mode==='party_event'?decodeDetail(
  tierDetail,expectedDetailsDigest,replay.durationMs,replay.actors.slice(0,-1).map(a=>a.id),
 ):null,[replay,tierDetail,expectedDetailsDigest]);
 const rows=decodeContributions(record(tierDetail)?tierDetail.contributions:undefined,allies);
 if(!replay||!detail||!rows||!int(cursorMs)||cursorMs>replay.durationMs)return null;
 const bossState=replay.finalStates.find(x=>x.actorId==='enemy-1');
 if(!bossState||bossState.hp!==detail.bossRemainingHp||bossState.maxHp!==detail.bossMaxHp)return null;
 const finished=cursorMs===replay.durationMs;
 const {phase,warning,recent}=visibleCues(detail.cues,cursorMs);
 const activeWarning=finished?null:warning;
 const remaining=activeWarning?Math.max(0,activeWarning.atMs+(activeWarning.castTimeMs??0)-cursorMs):0;
 const stage=phase?.hpThresholdPct===35?3:phase?.hpThresholdPct===70?2:1;
 return <View style={s.root}>
  <View style={s.row}><Text accessibilityRole="header" style={[typography.hero,s.flex,{color:accent}]}>Finale · Tier {detail.tier}</Text><Text style={[typography.caption,{color:C.muted}]}>{(cursorMs/1000).toFixed(1)}s</Text></View>
  <View style={s.row}>{[1,2,3].map(p=><View key={p} style={[s.phaseCell,{backgroundColor:p<=stage?accent:C.panelRaised}]} />)}</View>
  <View style={[s.phaseCard,{backgroundColor:C.panelRaised,borderColor:accent}]}>
   <Text style={[typography.bodyStrong,{color:accent}]}>Phase {stage} · {phase?.title??'Opening encounter'}</Text>
   <Text style={[typography.caption,{color:C.muted}]}>{phase?'Recorded boss transition at '+phase.hpThresholdPct+'% HP':'Awaiting recorded boss transition'}</Text>
  </View>
  <View style={[s.warning,{backgroundColor:C.panelRaised}]}>
   <Text style={[typography.bodyStrong,{color:activeWarning?accent:C.text}]}>{activeWarning?'Incoming: '+activeWarning.title:finished?'Encounter ended':recent?.kind==='interrupt'?'Interrupted: '+recent.title:recent?.kind==='impact'?'Cast resolved: '+recent.title:'No active recorded boss cast'}</Text>
   <Text style={[typography.caption,{color:C.muted}]}>{activeWarning?(remaining/1000).toFixed(1)+'s · '+(activeWarning.interruptible?'Interruptible':'Not interruptible'):finished?'Recorded replay complete':'Automatic combat · no manual action required'}</Text>
  </View>
  <GroupVisualReviewPanelV2 payload={visual} expectedEncounterId={expectedEncounterId}
   expectedRevision={expectedRevision} serverCursorMs={cursorMs} quality={quality}
   reduceMotion={reduceMotion} portraitBinding={portraitBinding}/>
  {finished?<View style={[s.phaseCard,{backgroundColor:C.panelRaised,borderColor:accent}]}>
   <Text accessibilityRole="header" style={[typography.bodyStrong,{color:accent}]}>{detail.result==='victory'?'Tier cleared':detail.result==='wipe'?'Party defeated':'Time limit reached'}</Text>
   <Text style={[typography.caption,{color:C.muted}]}>Boss HP remaining: {fmt(detail.bossRemainingHp)} / {fmt(detail.bossMaxHp)}</Text>
   {rows?.map(row=><View key={row.allyId} style={s.resultRow}>
    <Text style={[typography.bodyStrong,{color:C.text}]}>{row.allyId.replace('ally-','Member ')} · {row.role}</Text>
    <Text style={[typography.caption,{color:C.muted}]}>Damage {fmt(row.damageDone)} · Healing {fmt(row.healingDone)} · Shields created {fmt(row.shieldsCreated)}</Text>
    <Text style={[typography.caption,{color:C.muted}]}>Damage taken {fmt(row.damageTaken)} · Interrupts {row.interrupts}</Text>
   </View>)}
   <Text style={[typography.caption,{color:C.muted}]}>Private review · no rewards or claims.</Text>
  </View>:null}
 </View>;
}
const s=StyleSheet.create({root:{gap:spacing.sm},row:{flexDirection:'row',alignItems:'center',gap:spacing.xs},flex:{flex:1,minWidth:0},phaseCell:{flex:1,height:5,borderRadius:3},phaseCard:{borderWidth:1,borderRadius:10,padding:spacing.sm,gap:spacing.xs},warning:{borderRadius:10,padding:spacing.sm,gap:spacing.xs,minHeight:58},resultRow:{gap:spacing.xs,paddingVertical:spacing.xs}});
