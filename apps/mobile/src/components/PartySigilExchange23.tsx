import {isPartyGearTierOffered23} from '../../../../backend/src/server/party/weekly-party-gear-tier-policy-23';
/** Private 2.3 targeted exchange panel. No locally granted items, currency,
 * or optimistic ownership. A host must authenticate every request. */
import {useEffect,useRef,useState} from 'react';
import {StyleSheet,Text,View} from 'react-native';
import {GameButton} from './GameButton';
import {EquipmentArtwork} from './EquipmentArtwork';
import {SectionV2} from './GameUiV2';
import {useGameTheme} from '../theme/ThemeContext';
import {spacing,typography} from '../theme/theme';
import {partyEquipmentTemplate23} from '../content/party-event-equipment-catalog-23';
import {PARTY_CHEST_FAMILIES_23,isPartyChestWeek23,type PartyChestView23} from '../core/party-event-chest-claim-23';
type Family=PartyChestView23['family'];
type Request={kind:'read';weekStartMs:number}|{kind:'exchange';weekStartMs:number;pieceId:string};
export interface PartySigilExchangeHost23{
 readonly accountId:string;
 submit(request:Request):Promise<unknown>;
 onExchanged?():void|Promise<void>;
}
type Shop={balance:number;gearTier:number;eligible:boolean;purchased:string|null;pieces:{pieceId:string;owned:boolean}[]};
const record=(v:unknown):v is Record<string,unknown>=>!!v&&typeof v==='object'&&!Array.isArray(v);
const integer=(v:unknown,min:number,max:number):v is number=>typeof v==='number'&&Number.isSafeInteger(v)&&v>=min&&v<=max;
function readShop(v:unknown,accountId:string,week:number,family:Family):Shop|null{
 const [a,b]=PARTY_CHEST_FAMILIES_23[family];
 const expected=[...['BOOTS','GLOVES','CAPE'].map(s=>a+'_'+s),...['RING','AMULET'].map(s=>b+'_'+s)];
 if(!record(v)||v.schema!=='party-sigil-exchange-view-23-review'||v.reviewOnly!==true||
  v.accountId!==accountId||v.weekStartMs!==week||!isPartyChestWeek23(week)||v.family!==family||
  !integer(v.balance,0,2147483647)||!integer(v.gearTier,1,9)||(v.gearTier<=5&&!isPartyGearTierOffered23(family,v.gearTier))||typeof v.eligible!=='boolean'||v.cost!==60||
  (v.purchased!==null&&(typeof v.purchased!=='string'||!expected.includes(v.purchased)))||
  !Array.isArray(v.pieces)||v.pieces.length!==5)return null;
 const pieces:Shop['pieces']=[];
 for(const p of v.pieces){
  if(!record(p)||typeof p.pieceId!=='string'||!expected.includes(p.pieceId)||typeof p.owned!=='boolean'||
   pieces.some(x=>x.pieceId===p.pieceId))return null;
  pieces.push({pieceId:p.pieceId,owned:p.owned});
 }
 return {balance:v.balance,gearTier:v.gearTier,eligible:v.eligible,purchased:v.purchased as string|null,pieces};
}
export function PartySigilExchange23({host,weekStartMs,family}:{host:PartySigilExchangeHost23;weekStartMs:number;family:Family}){
 const C=useGameTheme(),[shop,setShop]=useState<Shop|null>(null),[selection,setSelection]=useState<string|null>(null);
 const [busy,setBusy]=useState(false),[uncertain,setUncertain]=useState(false),[notice,setNotice]=useState('');
 const lock=useRef(false),mounted=useRef(true);
 useEffect(()=>{mounted.current=true;return()=>{mounted.current=false}},[]);
 const label=(pieceId:string,tier=shop?.gearTier??1)=>partyEquipmentTemplate23(pieceId+':T'+tier)?.item.name??
  pieceId.replace(/^PE_/,'').replace(/_/g,' ').toLowerCase().replace(/\b[a-z]/g,c=>c.toUpperCase());
 const read=async()=>{
  const result=readShop(await host.submit({kind:'read',weekStartMs}),host.accountId,weekStartMs,family);
  if(!result)throw Error('invalid_exchange_view');return result;
 };
 const refresh=async()=>{
  if(lock.current)return;lock.current=true;setBusy(true);setNotice('');
  try{const next=await read();if(mounted.current)setShop(next);}
  catch{if(mounted.current){setShop(null);setNotice('Shop unavailable. Refresh to check eligibility and balance.');}}
  finally{lock.current=false;if(mounted.current)setBusy(false);}
 };
 const send=async()=>{
  if(lock.current||!selection)return;lock.current=true;setBusy(true);setNotice('');
  const pieceId=selection;
  try{
   const result=await host.submit({kind:'exchange',weekStartMs,pieceId});
   if(!record(result)||result.schema!=='party-sigil-exchanged-23-review'||result.reviewOnly!==true||
    result.accountId!==host.accountId||result.weekStartMs!==weekStartMs||result.pieceId!==pieceId||
    typeof result.replayed!=='boolean')throw Error('unconfirmed_exchange');
   if(mounted.current){setSelection(null);setUncertain(false);setShop(null);setNotice('Exchange confirmed. Check your enrolled character for '+label(pieceId)+'.');}
   // A refresh failure cannot undo the already confirmed purchase.
   try{await host.onExchanged?.();}catch{}
   try{const next=await read();if(next.purchased!==pieceId)throw Error('missing_exchange_receipt');if(mounted.current)setShop(next);}
   catch{if(mounted.current)setNotice('Exchange confirmed. Refresh the shop and character inventory.');}
  }catch{if(mounted.current){setUncertain(true);setNotice('Exchange not confirmed. Retry the same piece to recover its receipt.');}}
  finally{lock.current=false;if(mounted.current)setBusy(false);}
 };
 const available=!!shop&&shop.eligible&&!shop.purchased&&isPartyGearTierOffered23(family,shop.gearTier)&&shop.balance>=60;
 return <SectionV2 title="Party Sigil exchange" domain="social" summary="Private review">
  <Text style={[typography.caption,{color:C.muted}]}>Choose one piece you do not currently own at this adventure's earned tier for 60 Sigils. Other tiers do not count as duplicates. One exchange per account per event week.</Text>
  <View style={s.row}><Text style={[typography.bodyStrong,s.flex,{color:C.text}]}>Balance: {shop?shop.balance.toLocaleString('en-US'):'Unverified'}</Text>
   <GameButton compact tone="secondary" title="Refresh" disabled={busy||!!selection} onPress={refresh}/></View>
  {shop?<View style={s.stack}>
   {shop.purchased?<Text style={[typography.caption,{color:C.good}]}>Weekly exchange used: {label(shop.purchased)}</Text>:
    !shop.eligible?<Text style={[typography.caption,{color:C.muted}]}>Earn the Adventure Chest eligibility first.</Text>:
    shop.gearTier>5?<Text style={[typography.caption,{color:C.muted}]}>Future equipment tier: purchasing disabled.</Text>:
    shop.balance<60?<Text style={[typography.caption,{color:C.muted}]}>{60-shop.balance} more Sigils needed.</Text>:null}
   {shop.pieces.map(p=>{const gear=partyEquipmentTemplate23(p.pieceId+':T'+shop.gearTier);return <View key={p.pieceId} style={[s.row,s.card,{borderColor:C.panelRaised}]}>
    {gear?<EquipmentArtwork item={gear.item} compact framed={false} size={40}/>:null}
    <View style={s.flex}><Text style={[typography.bodyStrong,{color:C.text}]}>{label(p.pieceId)}</Text>
     <Text style={[typography.caption,{color:p.owned?C.good:C.muted}]}>{p.owned?'Owned':'Missing'} · T{shop.gearTier}</Text></View>
    <GameButton compact tone="secondary" title={p.owned?'Owned':'60 Sigils'} disabled={busy||!!selection||!available||p.owned}
     onPress={()=>{setSelection(p.pieceId);setUncertain(false);setNotice('')}}/>
   </View>})}
  </View>:null}
  {selection?<View style={[s.card,s.stack,{borderColor:C.panelRaised}]}>
   <Text style={[typography.bodyStrong,{color:C.text}]}>Exchange 60 Sigils for {label(selection)}?</Text>
   <Text style={[typography.caption,{color:C.muted}]}>Rarity, quality and bonuses are server rolled. If delivery fails, the purchase must roll back.</Text>
   <View style={s.row}><GameButton compact style={s.flex} title={uncertain?'Retry same piece':'Confirm exchange'} loading={busy} onPress={send}/>
    {!uncertain?<GameButton compact tone="secondary" style={s.flex} title="Cancel" disabled={busy} onPress={()=>setSelection(null)}/>:null}</View>
  </View>:null}
  {notice?<Text accessibilityLiveRegion="polite" style={[typography.caption,{color:C.muted}]}>{notice}</Text>:null}
 </SectionV2>;
}
const s=StyleSheet.create({stack:{gap:spacing.sm},row:{flexDirection:'row',alignItems:'center',gap:spacing.sm},flex:{flex:1,minWidth:0},card:{borderWidth:1,borderRadius:8,padding:spacing.sm}});
