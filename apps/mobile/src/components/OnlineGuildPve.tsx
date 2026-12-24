import {contentText} from '../i18n/content-text';
import {useEffect,useRef,useState,type ReactNode} from 'react';
import {AppState,Pressable,Text,View} from 'react-native';
import {useGameLanguage} from '../i18n/GameLanguageProvider';
import {useSocialText} from '../i18n/social';
import {useGameTheme} from '../theme/ThemeContext';
import {GameButton} from './GameButton';
import {Panel} from './Panel';
import {LoadingState} from './LoadingState';
import {GuildPveEncounterCard} from './GuildRaidEncounter';
export {GuildPveEncounterCard} from './GuildRaidEncounter';
import {onlineConfigured} from '../online/supabase';
import {attemptGuildPve,guildPveAttemptKey,claimGuildPve,guildPveTreasury} from '../online/social';
import {invalidateGuildPveBoard,loadGuildPveBoard} from '../online/guild-pve-read';
import {loadGuildBossGear} from '../online/guild-boss-gear';
import {readGuildBossGear,type GuildBossGearView} from '../core/guild-boss-attempt';
import {GuildBossGearStrip} from './GuildBossGearStrip';
import {guildEventBossSections,guildWeeklyBossSections,guildPveView,guildRaidEncountersForTab,type GuildBossTab,type GuildPveEncounter} from '../core/guild-pve-encounters';
import type {GameState} from '../core/types';
import {eventLifecycle} from '../core/live-events';
import {RaidAttemptRetryKeys,reconcileRaidRow,validRaidStartReceipt,type RaidStartReceipt} from '../core/guild-raid-recovery';
const sharedRetryKeys=new RaidAttemptRetryKeys(guildPveAttemptKey);

type OnlineGuildPveProps={raidScope?:string;state?:GameState;numberMode?:'abbreviated'|'exact';authoritative?:boolean;initialEncounterKind?:GuildBossTab;onCombat?:()=>void;onRewardsChanged?:()=>void|Promise<unknown>;headerHelp?:ReactNode};
// A different viewer or authority mode must not inherit pending writes, rows or treasury.
export function OnlineGuildPve(props:OnlineGuildPveProps){
 const key=JSON.stringify([props.raidScope??null,props.state?.character?.id??null,Boolean(props.authoritative)]);
 return <ScopedGuildPve key={key} {...props}/>;
}
function ScopedGuildPve({state,numberMode='abbreviated',authoritative=false,initialEncounterKind='weekly',onCombat,onRewardsChanged,headerHelp,raidScope}:OnlineGuildPveProps){
 const st=useSocialText(),C=useGameTheme(),language=useGameLanguage();const [rows,setRows]=useState<GuildPveEncounter[]>([]),[treasury,setTreasury]=useState<{gold:number;materials:Record<string,number>;guildXp:number}|null>(null),[busy,setBusy]=useState(false),[loaded,setLoaded]=useState(false),[manualRefreshing,setManualRefreshing]=useState(false),[error,setError]=useState(''),[encounterKind,setEncounterKind]=useState<GuildBossTab>(initialEncounterKind),[clockNow,setClockNow]=useState(Date.now());const treasuryLastRead=useRef(0),treasuryRead=useRef<Promise<void>|null>(null),pending=useRef(false),reading=useRef(false),revision=useRef(0),mounted=useRef(true),queuedForce=useRef(false),localRetryKeys=useRef(new RaidAttemptRetryKeys(guildPveAttemptKey)),confirmedStarts=useRef<Record<string,RaidStartReceipt>>({}),confirmedClaims=useRef<Record<string,number[]>>({});
 const retryKeys=raidScope?sharedRetryKeys:localRetryKeys.current,scope=raidScope??'local';
 // What gear adds to the next attempt, and the build it comes from. Re-read when the worn gear or the assignment changes.
 const [gear,setGear]=useState<GuildBossGearView|null>(null);
 const gearKey=JSON.stringify([state?.character?.id,state?.character?.equipment,state?.character?.equipmentInstanceIds,state?.character?.activityLoadoutAutoSwitch,state?.character?.activityLoadoutBindings]);
 useEffect(()=>{if(!onlineConfigured||!authoritative)return;let live=true;void loadGuildBossGear().then(next=>{if(live)setGear(next)});return()=>{live=false}},[gearKey,authoritative]);
 // Confirmed receipts protect against a stale board following a successful write.
 const applyBoard=(next:GuildPveEncounter[])=>{const reconciled=next.map(row=>{retryKeys.observe(scope,row);const result=reconcileRaidRow(row,confirmedStarts.current[row.id],confirmedClaims.current[row.id]??[]);if(!result.startPending)delete confirmedStarts.current[row.id];if(!result.claimsPending)delete confirmedClaims.current[row.id];return result.row});setRows(reconciled);setLoaded(true);setError('')};
 const refreshTreasury=async(expected=revision.current,force=false)=>{if(treasuryRead.current){if(!force)return;await treasuryRead.current;if(!mounted.current||expected!==revision.current)return;}if(!force&&Date.now()-treasuryLastRead.current<60000)return;const work=(async()=>{try{const next=await guildPveTreasury();if(mounted.current&&expected===revision.current){setTreasury(next);treasuryLastRead.current=Date.now()}}catch{/* retain last confirmed treasury */}})();treasuryRead.current=work;try{await work}finally{if(treasuryRead.current===work)treasuryRead.current=null}};
 const load=async(force=false)=>{if(!mounted.current||!onlineConfigured||!authoritative)return;if(pending.current||reading.current){if(force)queuedForce.current=true;return;}queuedForce.current=false;reading.current=true;const expected=revision.current;try{const next=await loadGuildPveBoard(force,state?.character?.id);if(mounted.current&&expected===revision.current){applyBoard(next);if(next.length)void refreshTreasury(expected);else {setTreasury(null);treasuryLastRead.current=0}}}catch{if(mounted.current&&expected===revision.current){setLoaded(true);setError(st('Guild PvE is unavailable. Please try again.'))}}finally{reading.current=false;if(queuedForce.current&&!pending.current&&mounted.current&&AppState.currentState==='active')void load(true)}};
 useEffect(()=>{mounted.current=true;if(AppState.currentState!=='background')void load(true);const subscription=AppState.addEventListener('change',status=>{if(status==='active'){setClockNow(Date.now());void load(true)}});const timer=setInterval(()=>{if(AppState.currentState==='active')void load()},60000);return()=>{mounted.current=false;revision.current++;queuedForce.current=false;subscription.remove();clearInterval(timer)}},[authoritative]);
 useEffect(()=>{const timer=setInterval(()=>{if(AppState.currentState==='active')setClockNow(Date.now())},30000);return()=>clearInterval(timer)},[]);
 const claim=async(id:string,percent:number)=>{if(pending.current||!mounted.current||!authoritative)return;const row=rows.find(candidate=>candidate.id===id);if(!row||!guildPveView(row,Date.now()).milestones.some(m=>m.percent===percent&&m.ready))return;pending.current=true;revision.current++;setBusy(true);let confirmed=false;try{const receipt=await claimGuildPve(id,percent);if(!receipt||typeof receipt.alreadyClaimed!=='boolean')throw new Error('Invalid raid claim receipt');confirmed=true;confirmedClaims.current[id]=[...(confirmedClaims.current[id]??[]),percent];if(mounted.current){setRows(previous=>previous.map(row=>row.id===id?reconcileRaidRow(row,undefined,[percent]).row:row));setError('')}invalidateGuildPveBoard();if(mounted.current)void Promise.resolve().then(()=>{if(mounted.current)return onRewardsChanged?.()}).catch(()=>{})}catch{invalidateGuildPveBoard();if(mounted.current){queuedForce.current=true;setError(st('Unable to claim. Refresh and try again.'))}}finally{pending.current=false;if(mounted.current){setBusy(false);if(confirmed){void load(true);void refreshTreasury(revision.current,true)}else if(queuedForce.current)void load(true)}}};
 const attempt=async(id:string)=>{if(pending.current||!mounted.current||!authoritative)return;const row=rows.find(candidate=>candidate.id===id);if(!row||!guildPveView(row,Date.now()).canContribute)return;pending.current=true;revision.current++;setBusy(true);const key=retryKeys.get(scope,row);let confirmed=false;try{const receipt=await attemptGuildPve(id,key);if(!validRaidStartReceipt(receipt))throw new Error('Invalid raid start receipt');{const used=readGuildBossGear(receipt);if(used&&mounted.current)setGear(used);}retryKeys.confirm(scope,id,key);confirmed=true;confirmedStarts.current[id]=receipt;if(mounted.current){setRows(previous=>previous.map(row=>row.id===id?reconcileRaidRow(row,receipt,[]).row:row));setError('')}invalidateGuildPveBoard();if(mounted.current)void Promise.resolve().then(()=>{if(mounted.current)return onRewardsChanged?.()}).catch(()=>{})}catch(cause){if(mounted.current){
 const code=cause&&typeof cause==='object'&&'message' in cause?String(cause.message):'';
 const reason=code==='PERSONAL_DAMAGE_CAP_REACHED'?'Contribution limit reached':code==='ATTEMPT_CAP_REACHED'?'No attempts remaining':code==='RAID_IN_PROGRESS'?'Raid already in progress':code==='ENCOUNTER_ROSTER_REQUIRED'?'Next encounter':code==='ENCOUNTER_CLOSED'||code==='EVENT_UNAVAILABLE'?'This encounter is no longer available.':code==='CHARACTER_LEVEL_10_REQUIRED'?'Requires level 10':'Unable to start raid. Refresh and try again.';
 setError(st(reason));queuedForce.current=true;invalidateGuildPveBoard();
 }}finally{pending.current=false;if(mounted.current){setBusy(false);if(confirmed||queuedForce.current)void load(true)}}};
 // The board owns settlement polling, including while the theater is open.
 const hasPendingResolution=rows.some(row=>(row.pendingAttempts??0)>0);
 const nextResolution=rows.filter(row=>(row.pendingAttempts??0)>0&&row.nextAttemptResolvesAt).map(row=>Date.parse(row.nextAttemptResolvesAt!)).filter(Number.isFinite).sort((a,b)=>a-b)[0];
 useEffect(()=>{if(!hasPendingResolution)return;let retry:ReturnType<typeof setInterval>|undefined;const refresh=()=>{if(AppState.currentState==='active')void load(true)};const timeout=setTimeout(()=>{refresh();retry=setInterval(refresh,12000)},nextResolution===undefined?0:Math.min(2147483647,Math.max(0,nextResolution-Date.now())));return()=>{clearTimeout(timeout);if(retry)clearInterval(retry)}},[nextResolution,hasPendingResolution,authoritative]);
 const manualRefresh=async()=>{if(reading.current||pending.current)return;setManualRefreshing(true);try{await load(true)}finally{if(mounted.current)setManualRefreshing(false)}};
 const {active:eventBosses,rewards:expiredEventRewards}=guildEventBossSections(rows,clockNow);
 const {rewards:expiredWeeklyRewards}=guildWeeklyBossSections(rows,clockNow);
 const visibleEncounters=guildRaidEncountersForTab(rows,encounterKind,clockNow);
 useEffect(()=>{if(encounterKind==='event'&&rows.length>0&&eventBosses.length===0)setEncounterKind('weekly')},[encounterKind,rows.length,eventBosses.length]);
 const guildRewards=state?.character?eventLifecycle(state)?.definition.milestones(state.character.classId).filter(entry=>entry.reward.kind.startsWith('guild_')).map(entry=>entry.reward)??[]:[];
 if(!onlineConfigured||!authoritative)return <Panel><Text style={{color:C.text,fontSize:18,fontWeight:'800'}}>{st('Guild PvE')}</Text><Text style={{color:C.muted,lineHeight:21}}>{st('Connect to your online guild to fight shared bosses and claim rewards.')}</Text></Panel>;
 return <View style={{gap:12}}>{!rows.length&&headerHelp?<View style={{alignItems:'flex-end'}}>{headerHelp}</View>:null}{error?<Text accessibilityRole="alert" style={{color:C.bad}}>{error}</Text>:null}{!rows.length&&!error?(!loaded?<LoadingState compact label={st('Loading Guild PvE…')}/>:<Panel><Text style={{color:C.muted}}>{st('Join a guild to unlock shared encounters.')}</Text></Panel>):null}{rows.length>0?<View style={{gap:12}}><View><View style={{flexDirection:'row',alignItems:'center',justifyContent:'space-between',gap:8}}><Text accessibilityRole="header" style={{flex:1,color:C.text,fontSize:22,lineHeight:28,fontWeight:'800'}}>{st('The Raid Gate')}</Text>{headerHelp}</View>{treasury?<Text style={{color:C.muted,fontSize:12,lineHeight:17,marginTop:2}}>{st('Guild Bank')} · {treasury.gold.toLocaleString(language)} {st('Gold')} · {Object.values(treasury.materials).reduce((sum,n)=>sum+n,0).toLocaleString(language)} {st('Materials')} · {treasury.guildXp.toLocaleString(language)} {st('Guild XP')}</Text>:null}</View>{eventBosses.length?<View accessibilityRole="tablist" style={{flexDirection:'row',borderBottomWidth:1,borderBottomColor:C.line}}>{(['weekly','event'] as GuildBossTab[]).map(kind=>{const selected=encounterKind===kind,tint=kind==='event'?C.special:C.accent;return <Pressable key={kind} accessibilityRole="tab" accessibilityState={{selected}} onPress={()=>setEncounterKind(kind)} style={({pressed})=>({minHeight:46,paddingHorizontal:14,justifyContent:'center',borderBottomWidth:3,borderBottomColor:selected?tint:'transparent',marginBottom:-1,opacity:pressed?.7:1})}><Text style={{fontSize:14,lineHeight:19,fontWeight:selected?'800':'600',color:selected?tint:C.muted}}>{st(kind==='event'?'Event boss':'Weekly boss')}</Text></Pressable>})}</View>:null}</View>:null}{encounterKind==='weekly'&&expiredWeeklyRewards.length>0?<Panel flat>
 <Text accessibilityRole="header" style={{color:C.text,fontSize:17,fontWeight:'800'}}>{st('Previous weekly rewards')}</Text>
 <Text style={{color:C.muted,lineHeight:20}}>{st('This boss has rotated out. You can still claim earned milestones until the claim deadline.')}</Text>
 {expiredWeeklyRewards.map(row=><View key={row.id} style={{gap:8}}>
  <Text style={{color:C.text,fontWeight:'700'}}>{contentText(language,row.name)} · {st('Claim by {date}',{date:new Date(row.claimEndsAt).toLocaleDateString(language)})}</Text>
  {guildPveView(row,clockNow).milestones.filter(m=>m.ready).map(m=><View key={m.percent} style={{flexDirection:'row',alignItems:'center',gap:8,justifyContent:'space-between'}}>
   <Text style={{color:C.muted,flex:1}}>{st('{percent}% milestone unlocked',{percent:m.percent})}</Text>
   <GameButton compact title={st('Claim')} loading={busy} disabled={busy} onPress={()=>void claim(row.id,m.percent)}/>
  </View>)}
 </View>)}
</Panel>:null}{expiredEventRewards.length>0?<Panel flat>
 <Text accessibilityRole="header" style={{color:C.text,fontSize:17,fontWeight:'800'}}>{st('Unclaimed event rewards')}</Text>
 <Text style={{color:C.muted,lineHeight:20}}>{st('The event boss has ended. Earned rewards remain claimable until the deadline.')}</Text>
 {expiredEventRewards.map(row=><View key={row.id} style={{gap:8}}>
  <Text style={{color:C.text,fontWeight:'700'}}>{contentText(language,row.name)} · {st('Claim by {date}',{date:new Date(row.claimEndsAt).toLocaleDateString(language)})}</Text>
  {guildPveView(row,clockNow).milestones.filter(m=>m.ready).map(m=><View key={m.percent} style={{flexDirection:'row',alignItems:'center',gap:8,justifyContent:'space-between'}}>
   <Text style={{color:C.muted,flex:1}}>{st('{percent}% milestone unlocked',{percent:m.percent})}</Text>
   <GameButton compact title={st('Claim')} loading={busy} disabled={busy} onPress={()=>void claim(row.id,m.percent)}/>
  </View>)}
 </View>)}
</Panel>:null}{gear&&visibleEncounters.length>0?<GuildBossGearStrip gear={gear}/>:null}{visibleEncounters.map(row=><GuildPveEncounterCard state={state} key={row.id} row={row} numberMode={numberMode} busy={busy} guildRewards={row.kind==='event'?guildRewards:[]} onClaim={percent=>claim(row.id,percent)} onAttempt={()=>attempt(row.id)} onCombat={onCombat} onRefresh={()=>load(true)}/>)}{rows.length>0&&encounterKind==='event'&&visibleEncounters.length===0?<Text style={{color:C.muted,lineHeight:20}}>{st('Event bosses appear here during active festivals.')}</Text>:null}<GameButton compact title={st('Refresh')} tone="secondary" loading={manualRefreshing} disabled={busy||manualRefreshing} onPress={()=>void manualRefresh()}/></View>;
}
