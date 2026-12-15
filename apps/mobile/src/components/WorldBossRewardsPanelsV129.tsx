/** Controlled premium collection storefront and donation prestige board.
 * No server access or local balance writes in either presentation component.
 * The surrounding debug preview supplies sample state. */
import {useRef,useState} from 'react';
import {Image,Pressable,StyleSheet,Text,View} from 'react-native';
import {useGameTheme} from '../theme/ThemeContext';
import {worldBossCosmeticSourceV174} from '../theme/world-boss-art-v174';
import {WORLD_BOSS_PRESENTATION} from '../core/world-boss-presentation';
import type {PremiumCosmeticSetV124} from '../../../../backend/src/server/combat/v2/world-boss-premium-catalog-v129';
export type PremiumOfferV129=PremiumCosmeticSetV124&{ownedPieces:number;ownedIds:readonly string[];status:'owned'|'coming_soon'|'insufficient_premium'|'available'};
export type PremiumShopViewV129={currency:'premium_currency';balance:number;sets:readonly PremiumOfferV129[]};
export type PremiumBuyCommandV129={setId:string;requestId:string};
export type PremiumBuyResultV129={setId:string;premiumSpent:number;balanceAfter:number;grantedIds:readonly string[]};
const GLYPH={icon:'◈',border:'▣',background:'▧',pet:'✦'} as const;
const LABEL={icon:'Profile icon',border:'Profile border',background:'Background',pet:'Cosmetic pet'} as const;
const fmt=(v:number)=>Math.round(v).toLocaleString();
export function WorldBossPremiumShopPanelV129({view,onBuy,preview=false}:{view:PremiumShopViewV129;onBuy:(command:PremiumBuyCommandV129)=>Promise<PremiumBuyResultV129>;preview?:boolean}){
 const C=useGameTheme();
 const [expanded,setExpanded]=useState<string|null>(view.sets[0]?.id??null),[confirm,setConfirm]=useState<string|null>(null);
 const [busy,setBusy]=useState(false),[notice,setNotice]=useState('');
 const locked=useRef(false),pending=useRef<PremiumBuyCommandV129|null>(null),sequence=useRef(0);
 const submit=async(set:PremiumOfferV129)=>{
  if(locked.current||pending.current&&pending.current.setId!==set.id)return;
  if(!pending.current&&set.status!=='available')return;
  if(!pending.current&&confirm!==set.id){setConfirm(set.id);setNotice('');return;}
  const cmd=pending.current??{setId:set.id,requestId:'premium:'+Date.now()+':'+(++sequence.current)+':'+Math.random().toString(36).slice(2,12)};
  pending.current=cmd;locked.current=true;setBusy(true);setConfirm(null);
  try{
   const result=await onBuy(cmd);
   if(result.setId!==cmd.setId)throw Error('wrong_purchase_receipt');
   pending.current=null;setNotice('Collection unlocked · '+fmt(result.premiumSpent)+' Premium Currency spent.');
  }catch{setNotice('Purchase not confirmed. Retry this same request to check its outcome.');}
  finally{locked.current=false;setBusy(false);}
 };
 return <View style={[s.card,{backgroundColor:C.panel,borderColor:C.line}]}>
  <Text style={{color:C.special,fontSize:10,fontWeight:'800',letterSpacing:1}}>PERMANENT COLLECTIONS</Text>
  <Text accessibilityRole="header" style={[s.heading,{color:C.text}]}>World Boss cosmetics</Text>
  <View style={[s.wallet,{backgroundColor:C.specialSurface,borderColor:C.special}]}><View style={s.flex}><Text style={{color:C.muted,fontSize:12}}>Premium Currency</Text><Text style={{color:C.special,fontSize:25,fontWeight:'800'}}>{fmt(view.balance)}</Text></View><Text style={{color:C.special,fontSize:28}}>◆</Text></View>
  <Text style={{color:C.muted,fontSize:12,lineHeight:18}}>Earn up to 25 Premium Currency from personal War Camp milestones per event. World Boss Sigils are used separately for supplies.</Text>
  {view.sets.map(set=>{
   const accent=set.bossId==='hollowroot'?C.good:set.bossId==='sunscar'?C.warning:C.info;
   const open=expanded===set.id,waiting=pending.current?.setId===set.id;
   const progress=Math.min(1,view.balance/set.price);
   return <View key={set.id} style={[s.offer,{backgroundColor:C.panel2,borderColor:open?accent:C.line}]}>
    <Pressable accessibilityRole="button" accessibilityState={{expanded:open}} disabled={busy||!!pending.current} onPress={()=>{setExpanded(open?null:set.id);setConfirm(null);}} style={s.row}>
     <View style={[s.emblem,{backgroundColor:C.stage,borderColor:accent}]}><Text style={{color:accent,fontSize:28}}>{set.bossId==='hollowroot'?'❖':set.bossId==='sunscar'?'☀':'❄'}</Text></View>
     <View style={s.flex}><Text style={{color:accent,fontSize:10,fontWeight:'800'}}>{WORLD_BOSS_PRESENTATION[set.bossId].region.toUpperCase()}</Text><Text style={[s.value,{color:C.text}]}>{set.name}</Text><Text style={{color:C.muted,fontSize:12}}>{set.ownedPieces} / {set.pieces.length} owned · {set.status==='owned'?'Owned':fmt(set.price)+' Premium'}</Text></View>
     <Text style={{color:C.muted}}>{open?'−':'+'}</Text>
    </Pressable>
    {open?<><View style={s.grid}>{set.pieces.map(p=><View key={p.id} style={[s.piece,{backgroundColor:C.stage,borderColor:C.line}]}>
     {worldBossCosmeticSourceV174(p.id)?<Image source={worldBossCosmeticSourceV174(p.id)} resizeMode="contain" style={{width:48,height:48}} accessible={false}/>:<Text style={{color:accent,fontSize:24}}>{GLYPH[p.slot]}</Text>}<Text style={{color:C.muted,fontSize:10}}>{LABEL[p.slot]}</Text><Text style={[s.value,{color:C.text}]}>{p.name}</Text><Text style={{color:set.ownedIds.includes(p.id)?C.good:C.muted,fontSize:11}}>{set.ownedIds.includes(p.id)?'Owned':'Not owned'}</Text>
    </View>)}</View>
    <Text style={{color:C.muted,fontSize:11}}>{set.pieces.every(p=>!!worldBossCosmeticSourceV174(p.id))?'Complete collection ownership is account-wide.':'Artwork preview unavailable for some pieces · complete collection ownership is account-wide.'}</Text>
    {set.status!=='owned'?<><View style={[s.bar,{backgroundColor:C.stage}]} accessibilityRole="progressbar" accessibilityLabel="Premium Currency progress" accessibilityValue={{min:0,max:100,now:Math.round(progress*100)}}><View style={[s.fill,{backgroundColor:C.special,width:`${progress*100}%`}]}/></View>
    <Text style={{color:C.muted,fontSize:12}}>{view.balance<set.price?fmt(set.price-view.balance)+' more Premium Currency needed':'Enough Premium Currency'}</Text></>:null}
    {set.status==='coming_soon'&&!waiting?<Text style={{color:C.warning,fontWeight:'700'}}>Coming soon · artwork not yet available</Text>:null}
    {set.status==='owned'&&!waiting?<Text style={{color:C.good,fontWeight:'700'}}>Collection unlocked</Text>:null}
    {(set.status==='available'||waiting)&&<><Pressable accessibilityRole="button" disabled={busy||!!pending.current&&!waiting} onPress={()=>void submit(set)} style={[s.action,{backgroundColor:C.primaryButton,borderColor:C.primaryButtonBorder,opacity:busy?.6:1}]}><Text style={{color:C.primaryButtonText,fontWeight:'800'}}>{busy?'Submitting…':waiting?'Retry purchase':confirm===set.id?'Confirm · '+set.price+' Premium':'Unlock collection · '+set.price}</Text></Pressable>
     {confirm===set.id?<><Text style={{color:C.warning,fontSize:12}}>{preview?'Sample purchase only.':'This spends Premium Currency permanently. The complete set price applies even if some pieces are already owned.'}</Text><Pressable accessibilityRole="button" onPress={()=>setConfirm(null)} style={[s.action,{borderColor:C.line}]}><Text style={{color:C.text,fontWeight:'700'}}>Cancel</Text></Pressable></>:null}</>}
    </>:null}
   </View>;
  })}
  {notice?<Text accessibilityLiveRegion="polite" style={{color:C.muted,fontSize:12}}>{notice}</Text>:null}
 </View>;
}
export type ContributionBoardV129={eventId:string;totalContributors:number;top:readonly {rank:number;points:number;displayName:string;isViewer:boolean}[];viewer:{rank:number;points:number}|null};
export function WorldBossContributionBoardV129({board}:{board:ContributionBoardV129}){
 const C=useGameTheme();
 return <View style={[s.card,{backgroundColor:C.panel,borderColor:C.line}]}>
  <Text accessibilityRole="header" style={[s.heading,{color:C.text}]}>War Camp rankings</Text>
  <Text style={{color:C.muted,fontSize:12}}>Total resource contribution points · {fmt(board.totalContributors)} contributors. Rankings are for recognition only and grant no extra rewards.</Text>
  {board.top.length===0?<Text style={{color:C.muted}}>No contributions yet.</Text>:null}
  {board.top.map(row=><View key={row.rank} style={[s.line,{borderColor:C.line,backgroundColor:row.isViewer?C.selection:C.panel2}]}>
   <Text style={{color:row.rank<=3?C.accent:C.muted,fontWeight:'800',width:30}}>#{row.rank}</Text><Text numberOfLines={1} style={[s.flex,{color:C.text,fontWeight:row.isViewer?'800':'600'}]}>{row.isViewer?'You':row.displayName}</Text><Text style={{color:C.text,fontWeight:'700'}}>{fmt(row.points)} pts</Text>
  </View>)}
  <View style={[s.wallet,{backgroundColor:C.stage,borderColor:C.lineStrong}]}><View style={s.flex}><Text style={{color:C.muted,fontSize:11}}>YOUR RANK</Text><Text style={[s.value,{color:C.text}]}>{board.viewer?'#'+fmt(board.viewer.rank)+' of '+fmt(board.totalContributors):'Unranked'}</Text></View><Text style={{color:C.accent,fontWeight:'800'}}>{fmt(board.viewer?.points??0)} pts</Text></View>
 </View>;
}
const s=StyleSheet.create({card:{borderWidth:1,borderRadius:12,padding:12,gap:10},heading:{fontSize:18,fontWeight:'800'},wallet:{borderWidth:1,borderRadius:9,padding:12,flexDirection:'row',alignItems:'center',gap:10},flex:{flex:1,minWidth:0},offer:{borderWidth:1,borderRadius:10,padding:10,gap:9},row:{flexDirection:'row',alignItems:'center',gap:9,minHeight:44},emblem:{width:48,height:48,borderRadius:8,borderWidth:1,alignItems:'center',justifyContent:'center'},value:{fontSize:13,fontWeight:'800'},grid:{flexDirection:'row',flexWrap:'wrap',gap:6},piece:{flexGrow:1,flexBasis:'46%',borderWidth:1,borderRadius:8,padding:9,gap:3,minHeight:90},bar:{height:7,borderRadius:4,overflow:'hidden'},fill:{height:7},action:{minHeight:46,borderWidth:1,borderRadius:8,alignItems:'center',justifyContent:'center',paddingHorizontal:6},line:{flexDirection:'row',alignItems:'center',gap:6,padding:9,borderRadius:7,borderWidth:1,minHeight:38}});
