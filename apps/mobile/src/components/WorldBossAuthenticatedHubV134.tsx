/** Unmounted review host for all authenticated World Boss panels.
 * No demo fallback, no production route. Use the existing auth provider.
 * Intent recovery is explicit; read refresh never sends a pending mutation. */
import {useEffect,useMemo,useRef,useState} from 'react';
import {AppState,Pressable,Text,View} from 'react-native';
import {useGameTheme} from '../theme/ThemeContext';
import {useAuthSession} from '../online/AuthSessionProvider';
import {createWorldBossReviewClientV131,type WorldBossReviewClientV131} from '../online/world-boss-review-client-v131';
import type {WorldBossPendingIntentV134} from '../online/world-boss-intent-journal-v134';
import type {RaidViewV132} from '../online/world-boss-review-decode-v132';
import {WorldBossAuthenticatedPreparationV131} from './WorldBossAuthenticatedPreparationV131';
import {WorldBossAuthenticatedRaidV132,WorldBossAuthenticatedGatheringV132} from './WorldBossAuthenticatedRaidV132';
import {WorldBossAuthenticatedSigilShopV133} from './WorldBossAuthenticatedSigilShopV133';
import {WorldBossRewardHistoryV153} from './WorldBossRewardHistoryV153';
type Tab='camp'|'raid'|'gear'|'sigils';
const TABS:readonly {id:Tab;name:string}[]=[{id:'camp',name:'War Camp'},{id:'raid',name:'Raid & loot'},{id:'gear',name:'Gear'},{id:'sigils',name:'Sigil shop'}];
const LABEL:Record<WorldBossPendingIntentV134['intent']['action'],string>={donate_points:'Resource donation',buy_premium_set:'Cosmetic purchase',buy:'Sigil purchase',attack:'Raid attempt',open_chest:'Chest opening',gathering_equip:'Gathering equipment change'};
export function WorldBossAuthenticatedHubV134({enabled,endpoint,reduceMotion=false}:{enabled:boolean;endpoint:string;reduceMotion?:boolean}){
 const C=useGameTheme(),auth=useAuthSession(),accountId=auth.session?.user.id;
 const client=useMemo(()=>{
  if(!enabled||!__DEV__||!accountId||auth.loading||auth.recovering)return null;
  try{return createWorldBossReviewClientV131({enabled:true,endpoint,accountId});}catch{return null;}
 },[enabled,endpoint,accountId,auth.loading,auth.recovering]);
 if(!enabled||!__DEV__)return null;
 if(!accountId||!client)return <Text style={{color:C.muted}}>Authenticated World Boss review unavailable.</Text>;
 return <Hub key={accountId+':'+endpoint} client={client} accountId={accountId} reduceMotion={reduceMotion}/>;
}
function Hub({client,accountId,reduceMotion}:{client:WorldBossReviewClientV131;accountId:string;reduceMotion:boolean}){
 const C=useGameTheme(),[raid,setRaid]=useState<RaidViewV132|null>(null),[tab,setTab]=useState<Tab>('camp'),[visited,setVisited]=useState<readonly Tab[]>(['camp']);
 const [serverPending,setServerPending]=useState<Awaited<ReturnType<WorldBossReviewClientV131['pendingAttack']>>>(null);
 const [pending,setPending]=useState<WorldBossPendingIntentV134|null>(null),[ready,setReady]=useState(false),[busy,setBusy]=useState(false),[error,setError]=useState(''),[notice,setNotice]=useState(''),[revision,setRevision]=useState(0);
 const [historyOpen,setHistoryOpen]=useState(false),[historyVerified,setHistoryVerified]=useState(false);
 const historyOpenRef=useRef(false);
 const epoch=useRef(0),active=useRef(true),locked=useRef(false),mounted=useRef(false),refreshQueued=useRef(false);
 const reload=async()=>{
  if(!mounted.current||!active.current)return;
  if(locked.current){refreshQueued.current=true;return;}
  locked.current=true;refreshQueued.current=false;const g=++epoch.current;setBusy(true);setError('');setReady(false);setHistoryVerified(false);
  try{
   const p=await client.pendingIntent();
   if(g!==epoch.current)return;
   setPending(p);setServerPending(null);
   if(p)return; // No new panel commands while an old mutation is unresolved.
   const reservation=await client.pendingAttack();
   if(g!==epoch.current)return;
   setServerPending(reservation);
   if(reservation)return; // Includes older cycles and another device's reservation.
   setHistoryVerified(true);
   if(historyOpenRef.current)return;
   const v=await client.raid();
   if(g!==epoch.current)return;
   setRaid(v);setReady(true);setRevision(n=>n+1);
  }catch{if(g===epoch.current)setError('Could not verify account or transaction recovery state. Refresh before continuing.');}
  finally{
   locked.current=false;
   if(mounted.current&&g===epoch.current)setBusy(false);
   if(mounted.current&&active.current&&refreshQueued.current)void reload();
  }
 };
 useEffect(()=>{
  mounted.current=true;active.current=AppState.currentState==='active';if(active.current)void reload();
  const sub=AppState.addEventListener('change',state=>{
   active.current=state==='active';
   if(!active.current){++epoch.current;setReady(false);setHistoryVerified(false);}
   else void reload();
  });
  return()=>{mounted.current=false;refreshQueued.current=false;++epoch.current;sub.remove();};
 },[client]);
 const recover=async()=>{
  if(locked.current||!active.current||!mounted.current)return;
  locked.current=true;const g=++epoch.current;setBusy(true);setError('');setNotice('');setReady(false);
  try{
   const result=serverPending&&!pending?(await client.resumeServerAttack(serverPending),{kind:'recovered' as const}):await client.recoverIntent();
   if(g!==epoch.current)return;
   setPending(null);setServerPending(null);setNotice(result.kind==='recovered'?'Previous request confirmed. Review the refreshed account and raid history.':'No pending request remains.');
  }catch{if(g===epoch.current)setError('Previous request outcome not confirmed. Refresh and check whether it still needs recovery.');}
  finally{
   locked.current=false;
   if(mounted.current&&active.current&&(g===epoch.current||refreshQueued.current)){setBusy(false);await reload();}
  }
 };
 const select=(next:Tab)=>{setTab(next);setVisited(old=>old.includes(next)?old:[...old,next]);};
 const button=(label:string,action:()=>void,disabled=false)=><Pressable accessibilityRole="button" disabled={disabled} onPress={action} style={{minHeight:44,backgroundColor:C.panel2,borderWidth:1,borderColor:C.line,borderRadius:8,alignItems:'center',justifyContent:'center',opacity:disabled?.5:1}}><Text style={{color:C.text,fontWeight:'700'}}>{label}</Text></Pressable>;
 return <View style={{gap:10}}>
  <Text style={{color:C.accent,fontSize:10,fontWeight:'800'}}>PRIVATE 2.2 REVIEW · VERIFIED ACCOUNT</Text>
  <Text accessibilityRole="header" style={{color:C.text,fontSize:23,fontWeight:'800'}}>World Boss</Text>
  {button(busy?'Checking…':'Refresh / check pending request',()=>void reload(),busy)}
  {error?<Text accessibilityLiveRegion="polite" style={{color:C.warning}}>{error}</Text>:null}
  {notice?<Text accessibilityLiveRegion="polite" style={{color:C.good}}>{notice}</Text>:null}
  {pending?<View style={{backgroundColor:C.panel2,borderRadius:10,padding:12,gap:8}}>
   <Text style={{color:C.warning,fontWeight:'800'}}>Unconfirmed previous request</Text>
   <Text style={{color:C.text}}>{LABEL[pending.intent.action]} · {new Date(pending.createdAtMs).toLocaleString()}</Text>
   <Text style={{color:C.muted,fontSize:12}}>Checking this request may complete the action you already confirmed. Its original identifiers and quantities will be reused. No new action is created.</Text>
   {button('Resume original request',()=>void recover(),busy)}
  </View>:null}
  {serverPending&&!pending?<View style={{backgroundColor:C.panel2,borderRadius:10,padding:12,gap:8}}>
   <Text style={{color:C.warning,fontWeight:'800'}}>Unfinished raid attempt</Text>
   <Text style={{color:C.text}}>Reserved {new Date(serverPending.reservedAtMs).toLocaleString()}</Text>
   <Text style={{color:C.muted,fontSize:12}}>Your original raid can be completed even if its event has ended. No new attempt is spent.</Text>
   {button('Resume reserved raid',()=>void recover(),busy)}
  </View>:null}
  {historyVerified&&!pending&&!serverPending?button(historyOpen?'Back to current event':'Previous event rewards',()=>{historyOpenRef.current=!historyOpenRef.current;setHistoryOpen(historyOpenRef.current);void reload();},busy):null}
  {historyOpen&&historyVerified&&!pending&&!serverPending?<WorldBossRewardHistoryV153 client={client} onRecoveryNeeded={()=>void reload()}/>:null}
  {!historyOpen&&ready&&raid&&!pending&&!serverPending?<View key={revision} style={{gap:10}}>
   <View style={{flexDirection:'row',flexWrap:'wrap',gap:6}}>{TABS.map(t=><Pressable key={t.id} accessibilityRole="tab" accessibilityState={{selected:t.id===tab}} onPress={()=>select(t.id)} style={{flexGrow:1,flexBasis:'46%',minHeight:44,borderRadius:8,alignItems:'center',justifyContent:'center',backgroundColor:t.id===tab?C.selection:C.panel2}}><Text style={{color:C.text,fontWeight:'700'}}>{t.name}</Text></Pressable>)}</View>
   {visited.includes('camp')?<View style={tab==='camp'?undefined:{display:'none'}} importantForAccessibility={tab==='camp'?'auto':'no-hide-descendants'}><WorldBossAuthenticatedPreparationV131 client={client} accountId={accountId}/></View>:null}
   {visited.includes('raid')?<View style={tab==='raid'?undefined:{display:'none'}} importantForAccessibility={tab==='raid'?'auto':'no-hide-descendants'}><WorldBossAuthenticatedRaidV132 client={client} eventId={raid.eventId} reduceMotion={reduceMotion}/></View>:null}
   {visited.includes('gear')?<View style={tab==='gear'?undefined:{display:'none'}} importantForAccessibility={tab==='gear'?'auto':'no-hide-descendants'}><WorldBossAuthenticatedGatheringV132 client={client} characters={raid.heroes.map(h=>({id:h.characterId,name:h.name}))}/></View>:null}
   {visited.includes('sigils')?<View style={tab==='sigils'?undefined:{display:'none'}} importantForAccessibility={tab==='sigils'?'auto':'no-hide-descendants'}><WorldBossAuthenticatedSigilShopV133 client={client} eventId={raid.eventId}/></View>:null}
  </View>:null}
 </View>;
}
