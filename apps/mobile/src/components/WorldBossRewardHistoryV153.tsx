/** Private, account-scoped archive. No expired shop or raid commands.
 * Chest opening reuses the existing idempotent journal and entitlement.
 */
import {useEffect,useRef,useState} from 'react';
import {Image,Pressable,Text,View} from 'react-native';
import {useGameTheme} from '../theme/ThemeContext';
import {worldBossCacheSourceV174} from '../theme/world-boss-art-v174';
import {resourceIconSource} from '../theme/resource-assets';
import {worldBossGatheringArtworkSourceV146} from '../theme/world-boss-gathering-assets-v146';
import type {WorldBossReviewClientV131} from '../online/world-boss-review-client-v131';
import type {ChestViewV132} from '../online/world-boss-review-decode-v132';
type Page=Awaited<ReturnType<WorldBossReviewClientV131['rewardHistory']>>;
type Detail=Awaited<ReturnType<WorldBossReviewClientV131['pastRewards']>>;
const names={hollowroot:'Hollowroot',sunscar:'Solbrand',frostmarch:'Rimewarden'};
export function WorldBossRewardHistoryV153({client,onRecoveryNeeded}:{client:WorldBossReviewClientV131;onRecoveryNeeded:()=>void}){
 const C=useGameTheme(),[page,setPage]=useState<Page|null>(null),[detail,setDetail]=useState<Detail|null>(null),[receipt,setReceipt]=useState<ChestViewV132|null>(null),[busy,setBusy]=useState(false),[error,setError]=useState('');
 const locked=useRef(false),epoch=useRef(0);
 const run=async(fn:(g:number)=>Promise<void>)=>{
  if(locked.current)return;locked.current=true;const g=epoch.current;setBusy(true);setError('');
  try{await fn(g);}catch{if(g===epoch.current){setError('Reward status not confirmed. Refresh before continuing.');try{if(await client.pendingIntent()&&g===epoch.current)onRecoveryNeeded();}catch{/* keep current error */}}}
  finally{locked.current=false;if(g===epoch.current)setBusy(false);}
 };
 const load=(before:string|null=null)=>void run(async g=>{
  const result=await client.rewardHistory(before);if(g!==epoch.current)return;
  setPage(result);setDetail(null);setReceipt(null);
 });
 useEffect(()=>{++epoch.current;load();return()=>{++epoch.current;};},[client]);
 const select=(eventId:string)=>void run(async g=>{
  const result=await client.pastRewards(eventId);if(g!==epoch.current)return;
  setDetail(result);setReceipt(null);
 });
 const button=(label:string,action:()=>void,disabled=false)=><Pressable accessibilityRole="button" onPress={action} disabled={disabled||busy} style={{padding:10,minHeight:44,borderRadius:8,borderWidth:1,borderColor:C.line,backgroundColor:C.panel2,opacity:disabled||busy?.5:1}}><Text style={{color:C.text,fontWeight:'700',textAlign:'center'}}>{label}</Text></Pressable>;
 return <View style={{gap:10}}>
  <Text accessibilityRole="header" style={{color:C.text,fontSize:19,fontWeight:'800'}}>Previous event rewards</Text>
  <Text style={{color:C.muted,fontSize:12}}>Earned chests and Sigils do not expire. Select a past event to recover outstanding milestones. Expired shops remain closed.</Text>
  {button(busy?'Checking…':'Refresh history',()=>load())}
  {error?<Text accessibilityLiveRegion="polite" style={{color:C.warning}}>{error}</Text>:null}
  {!detail&&page?.events.map(e=><Pressable key={e.eventId} accessibilityRole="button" disabled={busy} onPress={()=>select(e.eventId)} style={{flexDirection:'row',alignItems:'center',gap:10,padding:10,backgroundColor:C.panel2,borderRadius:9}}><Image source={worldBossCacheSourceV174(e.bossId)} resizeMode="contain" style={{width:44,height:44}} accessible={false}/><View style={{flex:1}}><Text style={{color:C.text,fontWeight:'800'}}>{names[e.bossId]}</Text><Text style={{color:C.muted,fontSize:12}}>Battle ended {new Date(e.endsAtMs).toLocaleDateString()}</Text></View><Text style={{color:C.accent}}>Rewards</Text></Pressable>)}
  {!detail&&page?.events.length===0?<Text style={{color:C.muted}}>No previous event records on this page.</Text>:null}
  {!detail&&page?.nextCursor?button('Older events',()=>load(page.nextCursor)):null}
  {detail?<View style={{gap:8}}>
   {button('Back to event list',()=>{setDetail(null);setReceipt(null);})}
   <Text style={{color:C.text,fontSize:17,fontWeight:'800'}}>{names[detail.bossId]} · {new Date(detail.endsAtMs).toLocaleDateString()}</Text>
   <Text style={{color:C.accent}}>{detail.sigilsThisEvent} Sigils earned · {detail.walletBalance.toLocaleString()} account balance</Text>
   {button('Refresh rewards',()=>select(detail.eventId))}
   {detail.chests.length===0?<Text style={{color:C.muted}}>No chests earned.</Text>:null}
   {detail.chests.map(c=><View key={c.sourceKey} style={{backgroundColor:C.panel2,padding:10,borderRadius:9,gap:6}}><View style={{flexDirection:'row',alignItems:'center',gap:10}}><Image source={worldBossCacheSourceV174(detail.bossId)} resizeMode="contain" style={{width:44,height:44}} accessible={false}/><Text style={{color:C.text,flex:1}}>{c.kind==='shop_equipment'?'Purchased equipment chest':c.kind.replace(/_/g,' ')} · {c.opened?'Opened':'Ready'}</Text></View>
    {button(c.opened?'View receipt':'Open chest',()=>void run(async g=>{
     const r=await client.chest(detail.eventId,c.sourceKey);if(g!==epoch.current)return;setReceipt(r);
     const updated=await client.pastRewards(detail.eventId);if(g===epoch.current)setDetail(updated);
    }))}</View>)}
   {receipt?<View style={{backgroundColor:C.panel2,padding:10,gap:5,borderRadius:9}}>
    <Text style={{color:C.text,fontWeight:'800'}}>Chest receipt</Text>
    {receipt.gearItemId&&worldBossGatheringArtworkSourceV146(receipt.gearItemId)?<Image source={worldBossGatheringArtworkSourceV146(receipt.gearItemId)} style={{width:48,height:48}} resizeMode="contain"/>:null}
    {receipt.gearName?<Text style={{color:C.good}}>{receipt.gearName} · {receipt.gearRarity} · Quality {receipt.gearQuality}</Text>:null}
    {receipt.resources.map(r=>{const icon=resourceIconSource(r.itemId);return <View key={r.itemId} style={{flexDirection:'row',alignItems:'center',gap:8}}>{icon?<Image source={icon} resizeMode="contain" style={{width:28,height:28}} accessible={false}/>:null}<Text style={{color:C.text,flex:1}}>{r.name}</Text><Text style={{color:C.text}}>× {r.quantity.toLocaleString()}</Text></View>;})}
   </View>:null}
   <Text style={{color:C.muted}}>{detail.delivery.grants.filter(g=>g.status==='delivered').length} deliveries confirmed · {detail.delivery.grants.filter(g=>g.status!=='delivered').length} pending</Text>
   {detail.delivery.grants.some(g=>g.reason==='storage_full'&&g.status!=='delivered')?<Text style={{color:C.warning}}>Make inventory or bank space for pending rewards.</Text>:null}
  </View>:null}
 </View>;
}
