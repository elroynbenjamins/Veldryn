/** Unmounted authenticated review screen, not the sample workbench.
 * Keep controlled panels mounted across tabs so ambiguous mutation retries
 * preserve the request ID. Never substitute fixtures on a network failure. */
import {useEffect,useRef,useState} from 'react';
import {Pressable,Text,View} from 'react-native';
import {useGameTheme} from '../theme/ThemeContext';
import {WorldBossWarCampPanelV127} from './WorldBossWarCampPanelV127';
import {WorldBossPremiumShopPanelV129,WorldBossContributionBoardV129,type PremiumShopViewV129,type ContributionBoardV129} from './WorldBossRewardsPanelsV129';
import type {WorldBossReviewClientV131} from '../online/world-boss-review-client-v131';
type Camp=Awaited<ReturnType<WorldBossReviewClientV131['camp']>>;
export function WorldBossAuthenticatedPreparationV131({client,accountId}:{client:WorldBossReviewClientV131;accountId:string}){
 return <Preparation key={accountId} client={client}/>;
}
function Preparation({client}:{client:WorldBossReviewClientV131}){
 const C=useGameTheme(),[camp,setCamp]=useState<Camp|null>(null),[shop,setShop]=useState<PremiumShopViewV129|null>(null),[board,setBoard]=useState<ContributionBoardV129|null>(null);
 const [tab,setTab]=useState<'camp'|'premium'|'rankings'>('camp'),[error,setError]=useState(''),[loading,setLoading]=useState(false),[stale,setStale]=useState(true);
 const generation=useRef(0),event=useRef<string|undefined>(undefined),alive=useRef(false),active=useRef(0);
 const refresh=async()=>{
  const g=++generation.current;setLoading(true);setError('');setStale(true);
  try{
   const next=await client.camp(event.current);
   if(!alive.current||g!==generation.current)return;
   event.current=next.view.eventId;setCamp(next);
   const [premium,rankings]=await Promise.allSettled([client.premiumShop(),client.contributionBoard(next.view.eventId)]);
   if(!alive.current||g!==generation.current)return;
   setShop(premium.status==='fulfilled'?premium.value:null);setBoard(rankings.status==='fulfilled'?rankings.value:null);setStale(false);
   if(premium.status==='rejected'||rankings.status==='rejected')setError('Some reward views are unavailable. Refresh to try again.');
  }catch{if(alive.current&&g===generation.current){setError('Account status could not be refreshed. New actions are disabled.');}}
  finally{if(alive.current&&g===generation.current)setLoading(false);}
 };
 useEffect(()=>{alive.current=true;event.current=undefined;setCamp(null);setShop(null);setBoard(null);setStale(true);void refresh();
  return()=>{alive.current=false;++generation.current;};},[client]);
 const mutate=async<T,>(fn:()=>Promise<T>)=>{
  if(active.current>0)throw Error('world_boss_request_in_progress');
  ++active.current;setStale(true);
  try{const receipt=await fn();if(alive.current)await refresh();return receipt;}
  finally{--active.current;}
 };
 return <View style={{gap:10}}>
  <Text style={{color:C.accent,fontSize:11,fontWeight:'800'}}>PRIVATE 2.2 REVIEW · AUTHENTICATED DATA</Text>
  <View style={{flexDirection:'row',gap:6}}>{(['camp','premium','rankings'] as const).map(t=><Pressable key={t} accessibilityRole="tab" accessibilityState={{selected:t===tab}} onPress={()=>setTab(t)} style={{flex:1,minHeight:44,justifyContent:'center',alignItems:'center',borderRadius:8,backgroundColor:t===tab?C.selection:C.panel2}}><Text style={{color:C.text,fontWeight:'700'}}>{t==='camp'?'War Camp':t==='premium'?'Cosmetics':'Rankings'}</Text></Pressable>)}</View>
  <Pressable accessibilityRole="button" disabled={loading} onPress={()=>void refresh()} style={{minHeight:44,justifyContent:'center',alignItems:'center',backgroundColor:C.panel2,borderRadius:8}}><Text style={{color:C.text}}>{loading?'Refreshing…':'Refresh account status'}</Text></Pressable>
  {error?<Text accessibilityLiveRegion="polite" style={{color:C.warning}}>{error}</Text>:null}
  {camp?<View style={tab==='camp'?undefined:{display:'none'}}><WorldBossWarCampPanelV127 key={camp.view.eventId} view={{...camp.view,canDonate:camp.view.canDonate&&!stale}} nowMs={camp.serverNowMs} onDonate={cmd=>mutate(()=>client.donate(cmd))}/></View>:null}
  {shop?<View style={tab==='premium'?undefined:{display:'none'}}><WorldBossPremiumShopPanelV129 view={{...shop,sets:shop.sets.map(s=>stale&&s.status==='available'?{...s,status:'coming_soon'}:s)}} onBuy={cmd=>mutate(()=>client.buyPremium(cmd))}/></View>:null}
  {board&&tab==='rankings'&&!stale?<WorldBossContributionBoardV129 board={board}/>:null}
  {!camp&&!loading?<Text style={{color:C.muted}}>No verified event status available.</Text>:null}
 </View>;
}
