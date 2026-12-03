import {gameAlert} from '../core/game-alerts';
import {useMemo,useState} from 'react';
import {ScrollView,Share,StyleSheet,Text,View} from 'react-native';
import {GameButton} from '../components/GameButton';
import {useGameTheme} from '../theme/ThemeContext';
import {radii,spacing,typography,type ThemeColors} from '../theme/theme';
import type {ClassId,GameState} from '../core/types';
import {ADMIN_QA_CLASSES,buildAdminQaState,refillAdminQaResources} from '../dev/admin-qa-profile';
import {setLocalEventEnabled} from '../core/live-events';
import {enableNetworkRequestMetrics,networkRequestMetricsEnabled,networkRequestSnapshot,resetNetworkRequestMetrics,type NetworkRequestSummary} from '../core/network-request-metrics';

const labels:Record<ClassId,string>={
  IRONWARDEN:'Ironwarden',BASTION:'Bastion',DREADGUARD:'Dreadguard',DAWNKEEPER:'Dawnkeeper',
  WAYFINDER:'Wayfinder',RAVAGER:'Ravager',HEXWEAVER:'Hexweaver',KNIFE_DANCER:'Knife Dancer',STONECALLER:'Stonecaller',
};

type Props={
  state:GameState;
  onChange?:(state:GameState)=>void|Promise<void>;
  onApplyQa?:(classId:ClassId)=>void|Promise<void>;
  onRefillQa?:()=>void|Promise<void>;
  onClose:()=>void;
  onOpenDungeon:()=>void;
};

export function AdminQaScreen({state,onChange,onApplyQa,onRefillQa,onClose,onOpenDungeon}:Props){
  const C=useGameTheme(),s=useMemo(()=>styles(C),[C]);
  const [busy,setBusy]=useState(false),online=!!onApplyQa;
  const [requestMetrics,setRequestMetrics]=useState(networkRequestSnapshot),[captureActive,setCaptureActive]=useState(networkRequestMetricsEnabled);
  const run=async(work:()=>void|Promise<void>)=>{if(busy)return;setBusy(true);try{await work()}catch(error){gameAlert.alert('Admin QA',error instanceof Error?error.message:String(error))}finally{setBusy(false)}};
  const apply=async(classId:ClassId)=>{
    if(onApplyQa){await onApplyQa(classId);return;}
    if(!onChange)throw new Error('Admin QA mutation is unavailable.');
    await onChange(buildAdminQaState(state,classId));
  };
  const refill=async()=>{
    if(onRefillQa){await onRefillQa();return;}
    if(!onChange)throw new Error('Admin QA refill is unavailable.');
    await onChange(refillAdminQaResources(state));
  };
  return <ScrollView contentContainerStyle={s.root} showsVerticalScrollIndicator={false} showsHorizontalScrollIndicator={false}>
    <View style={s.header}><View style={{flex:1}}><Text style={s.eyebrow}>{online?'ONLINE ADMIN QA':'DEVELOPER / QA'}</Text><Text accessibilityRole="header" style={s.title}>Admin QA Console</Text><Text style={s.body}>Test-only access to progression, crafting and dungeon systems. Online actions are authorized by the server-side admin_qa role.</Text></View><GameButton title="Close" onPress={onClose}/></View>
    <View style={s.card}><Text style={s.cardTitle}>Full-access profile</Text><Text style={s.body}>Level 100, max test skills, all monsters/bosses unlocked, five character slots, VIP/VIP+/Supporter flags, large storage, premium currency and enough materials to exercise crafting recipes.</Text><GameButton title={state.character?'Apply / reset QA profile':'Create Admin QA character'} disabled={busy} onPress={()=>run(()=>apply(state.character?.classId??'IRONWARDEN'))}/><GameButton title="Refill gold + materials" disabled={busy||!state.character} onPress={()=>run(refill)}/>{onChange?<GameButton title="Enable Veilbreak" disabled={busy} tone="secondary" onPress={()=>run(()=>onChange(setLocalEventEnabled(state,true,Date.now(),'EVT_ANNUAL_010_2026')))}/>:null}</View>
    <View style={s.card}><Text style={s.cardTitle}>Class switcher</Text><Text style={s.body}>Reuse the same QA account and character ID while changing its class test profile, so all nine class-restricted equipment paths can be exercised.</Text><View style={s.grid}>{ADMIN_QA_CLASSES.map(classId=><View key={classId} style={s.cell}><GameButton title={labels[classId]} disabled={busy||state.character?.classId===classId} onPress={()=>run(()=>apply(classId))}/></View>)}</View></View>
    <View style={s.card}><Text style={s.cardTitle}>Dungeon lab</Text><Text style={s.body}>Use the normal online dungeon runtime. Q-mode can fill missing roles from the tested QA Echo pool; Live mode still requires real connected clients.</Text><GameButton title="Open Dungeon" disabled={!state.character} onPress={onOpenDungeon}/></View>
    <View style={s.card}><Text style={s.cardTitle}>Network requests (session)</Text>
      <Text style={s.body}>Optional QA capture. Counts actual Supabase HTTP calls by screen and RPC, without player identifiers, URLs or payloads. Realtime socket frames and other services are excluded.</Text>
      <Text style={s.body}>Capture: {captureActive?'ON':'OFF'} · Started: {requestMetrics.started} · Completed: {requestMetrics.count} · Pending: {requestMetrics.pending} · Failures: {requestMetrics.failures}</Text>
      <View style={s.grid}><View style={s.cell}><GameButton title={captureActive?'Pause capture':'Start capture'} tone="secondary" onPress={()=>{enableNetworkRequestMetrics(!captureActive);setCaptureActive(!captureActive);setRequestMetrics(networkRequestSnapshot());}}/></View><View style={s.cell}><GameButton title="Update counts" tone="secondary" onPress={()=>setRequestMetrics(networkRequestSnapshot())}/></View><View style={s.cell}><GameButton title="Reset counts" tone="secondary" onPress={()=>{resetNetworkRequestMetrics();setRequestMetrics(networkRequestSnapshot());}}/></View></View>
      <GameButton compact title="Share sanitized capture" tone="secondary" disabled={captureActive} onPress={()=>run(async()=>{const snapshot=networkRequestSnapshot();await Share.share({message:JSON.stringify({schema:'veldryn-network-capture-v1',snapshot})});})}/>
      {requestMetrics.abandoned||requestMetrics.discontinuities?<Text style={s.body}>Interrupted capture. Reset counts and repeat before acceptance testing.</Text>:null}
      <Text style={s.body}>Reported response size: {(requestMetrics.reportedResponseBytes/1024).toFixed(1)} KiB · {requestMetrics.responsesWithLength}/{requestMetrics.count} requests had a length header. Unknown sizes excluded.</Text>
      {requestMetrics.rows.slice(0,16).map((row:NetworkRequestSummary)=><Text key={row.route+':'+row.operation} style={s.body}>{row.route} · {row.operation} · {row.count} req · {row.count?Math.round(row.totalMs/row.count):0}ms avg{row.failures?' · '+row.failures+' failed':''}{row.responsesWithLength?' · '+(row.reportedResponseBytes/1024).toFixed(1)+' KiB ('+row.responsesWithLength+'/'+row.count+')':''}</Text>)}
      {requestMetrics.evictedGroups>0?<Text style={s.body}>Some older groups were evicted. Global totals retained; per-route budgets cannot be verified from this capture.</Text>:null}
      {requestMetrics.rows.length>16?<Text style={s.body}>Only the 16 most frequent request groups are shown.</Text>:null}
    </View>
    <View style={s.warning}><Text style={s.warningTitle}>QA isolation</Text><Text style={s.body}>Admin QA gameplay contributions are suppressed from the normal progression/ranking contribution pipeline. Keep this role limited to dedicated test accounts.</Text></View>
  </ScrollView>;
}

function styles(C:ThemeColors){return StyleSheet.create({
  root:{padding:spacing.md,gap:spacing.md,paddingBottom:spacing.xl},
  header:{flexDirection:'row',alignItems:'flex-start',gap:spacing.sm},
  eyebrow:{...typography.caption,color:C.accentSoft,fontWeight:'900',letterSpacing:1},
  title:{...typography.hero,color:C.text},
  body:{...typography.body,color:C.muted},
  card:{gap:spacing.sm,padding:spacing.md,borderWidth:StyleSheet.hairlineWidth,borderColor:C.line,borderRadius:radii.md,backgroundColor:C.panel},
  cardTitle:{...typography.bodyStrong,color:C.text},
  grid:{flexDirection:'row',flexWrap:'wrap',gap:spacing.sm},
  cell:{minWidth:145,flexGrow:1,flexBasis:'45%'},
  warning:{gap:spacing.xs,padding:spacing.md,borderWidth:1,borderColor:C.warning,borderRadius:radii.md,backgroundColor:C.panel2},
  warningTitle:{...typography.bodyStrong,color:C.warning},
});}
