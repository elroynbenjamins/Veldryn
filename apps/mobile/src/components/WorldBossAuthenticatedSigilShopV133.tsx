/** Private review utility shop; no cosmetic purchases or local wallet writes.
 * A committed receipt is distinct from delivery to the real inventory. */
import {useEffect,useRef,useState} from 'react';
import {Image,Pressable,Text,View} from 'react-native';
import {worldBossGatheringArtworkSourceV146} from '../theme/world-boss-gathering-assets-v146';
import {useGameTheme} from '../theme/ThemeContext';
import type {WorldBossReviewClientV131} from '../online/world-boss-review-client-v131';
import type {SigilShopV133,SigilBuyV133,SigilReceiptV133,DeliveryViewV133} from '../online/world-boss-sigil-decode-v133';
export function WorldBossAuthenticatedSigilShopV133({client,eventId}:{client:WorldBossReviewClientV131;eventId:string}){
 const C=useGameTheme(),[shop,setShop]=useState<SigilShopV133|null>(null),[delivery,setDelivery]=useState<DeliveryViewV133|null>(null),[receipt,setReceipt]=useState<SigilReceiptV133|null>(null);
 const [selected,setSelected]=useState<Record<string,string>>({}),[confirm,setConfirm]=useState<string|null>(null),[busy,setBusy]=useState(false),[stale,setStale]=useState(true),[error,setError]=useState('');
 const pending=useRef<SigilBuyV133|null>(null),lock=useRef(false),generation=useRef(0);
 const refresh=async(g:number)=>{
  const s=await client.sigilShop(eventId);
  if(g!==generation.current)return;
  setShop(s);setStale(false);
  try{const d=await client.rewardDelivery(eventId);if(g===generation.current)setDelivery(d);}
  catch{if(g===generation.current)setDelivery(null);}
 };
 useEffect(()=>{const g=++generation.current;setShop(null);setDelivery(null);setReceipt(null);setStale(true);setError('');setConfirm(null);setSelected({});pending.current=null;
  void refresh(g).catch(()=>{if(g===generation.current)setError('Shop unavailable.');});
  return()=>{++generation.current;};},[client,eventId]);
 const run=async(fn:(g:number)=>Promise<void>)=>{
  if(lock.current)return;lock.current=true;const g=generation.current;setBusy(true);setError('');
  try{await fn(g);}catch{if(g===generation.current){setError('Request or refresh not confirmed. Retry the same purchase if pending.');setStale(true);}}
  finally{lock.current=false;if(g===generation.current)setBusy(false);}
 };
 const buy=(itemId:string,optionId:string)=>void run(async g=>{
  if(!pending.current&&confirm!==itemId){setConfirm(itemId);return;}
  if(!pending.current&&(stale||!shop?.utility.some(x=>x.item.itemId===itemId&&x.state==='available')))return;
  const cmd=pending.current??{eventId,itemId,optionId,requestId:'sigil:'+Date.now()+':'+Math.random().toString(36).slice(2,14)};
  if(cmd.itemId!==itemId)return;
  pending.current=cmd;setConfirm(null);setStale(true);
  const r=await client.buySigil(cmd);
  if(g!==generation.current)return;
  pending.current=null;setReceipt(r);await refresh(g);
 });
 const button=(label:string,action:()=>void,disabled=false)=><Pressable accessibilityRole="button" disabled={disabled} onPress={action} style={{minHeight:44,backgroundColor:C.panel2,borderWidth:1,borderColor:C.line,borderRadius:8,alignItems:'center',justifyContent:'center',opacity:disabled?.5:1}}><Text style={{color:C.text,fontWeight:'700'}}>{label}</Text></Pressable>;
 const status=receipt?delivery?.grants.find(g=>g.key===receipt.grantKey):null;
 return <View style={{gap:10}}>
  <Text accessibilityRole="header" style={{color:C.text,fontSize:19,fontWeight:'800'}}>World Boss Sigil shop</Text>
  <Text style={{color:C.muted,fontSize:12}}>Gathering equipment and utility supplies. Cosmetics use Premium Currency.</Text>
  {button(busy?'Working…':'Refresh shop and deliveries',()=>void run(g=>refresh(g)),busy)}
  {error?<Text accessibilityLiveRegion="polite" style={{color:C.warning}}>{error}</Text>:null}
  {shop?<><Text style={{color:C.accent,fontSize:23,fontWeight:'800'}}>{shop.balance.toLocaleString()} Sigils</Text>
   {shop.utility.map(offer=>{
    const item=offer.item,optionId=selected[item.itemId]??item.options[0]?.optionId,waiting=pending.current?.itemId===item.itemId,blocked=busy||!!pending.current&&!waiting;
    return <View key={item.itemId} style={{backgroundColor:C.panel2,borderWidth:1,borderColor:C.line,borderRadius:10,padding:10,gap:8}}>
     <Text style={{color:C.text,fontWeight:'800'}}>{item.name} · {item.price} Sigils</Text><Text style={{color:C.muted,fontSize:12}}>{item.description} · {offer.bought} / {offer.limit} purchased this event</Text>
     {item.options.map(o=><Pressable key={o.optionId} accessibilityRole="radio" accessibilityState={{checked:o.optionId===optionId}} disabled={busy||!!pending.current} onPress={()=>{setSelected(s=>({...s,[item.itemId]:o.optionId}));setConfirm(null);}} style={{padding:9,minHeight:44,borderRadius:7,borderWidth:1,borderColor:o.optionId===optionId?C.accent:C.line}}><Text style={{color:C.text}}>{o.name} × {o.quantity}</Text></Pressable>)}
     {offer.state==='available'||waiting?button(waiting?'Retry purchase':confirm===item.itemId?'Confirm · '+item.price+' Sigils':'Buy',()=>buy(item.itemId,optionId),blocked||!waiting&&stale):<Text style={{color:C.warning,fontSize:12}}>{offer.state==='sold_out'?'Event limit reached':offer.state==='closed'?'Shop closed':offer.missingSigils+' more Sigils needed'}</Text>}
     {confirm===item.itemId?button('Cancel',()=>setConfirm(null),busy):null}
    </View>;
   })}
  </>:null}
  {receipt?<View style={{backgroundColor:C.panel2,padding:10,borderRadius:8,gap:5}}><Text style={{color:C.text,fontWeight:'800'}}>Purchase receipt · {receipt.price} Sigils</Text><View style={{flexDirection:'row',alignItems:'center',gap:10}}>{receipt.equipmentItemId&&worldBossGatheringArtworkSourceV146(receipt.equipmentItemId)?<Image source={worldBossGatheringArtworkSourceV146(receipt.equipmentItemId)} resizeMode="contain" style={{width:56,height:56}} accessible={false}/>:null}<View style={{flex:1}}><Text style={{color:C.text,fontWeight:'700'}}>{receipt.equipmentName??(receipt.grant.name+' × '+receipt.grant.quantity)}</Text>{receipt.equipmentRarity&&receipt.equipmentQuality!==undefined?<Text style={{color:C.muted,fontSize:12,textTransform:'capitalize'}}>{receipt.equipmentRarity} · Quality {receipt.equipmentQuality}</Text>:null}</View></View><Text style={{color:receipt.equipmentName||status?.status==='delivered'?C.good:C.warning}}>{receipt.equipmentName?'Added to your gathering collection':status?.status==='delivered'?'Delivered to account':status?.status==='retrying'?'Delivery will be retried':status?'Awaiting delivery':'Delivery not verified'}</Text></View>:null}
  {delivery?<View style={{gap:4}}><Text style={{color:C.text,fontWeight:'800'}}>Reward delivery status</Text><Text style={{color:C.muted}}>{delivery.grants.filter(g=>g.status==='delivered').length} delivered · {delivery.grants.filter(g=>g.status!=='delivered').length} awaiting delivery</Text>{delivery.grants.some(g=>g.reason==='storage_full'&&g.status!=='delivered')?<Text style={{color:C.warning}}>Some rewards need inventory or bank space. Make room before delivery retries.</Text>:null}</View>:null}
 </View>;
}
