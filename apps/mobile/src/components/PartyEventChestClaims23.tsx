/** Private rewards interaction. No local rolls, balance increments or
 * optimistic claims. A lost response retries the same account/week/kind. */
import {useEffect,useRef,useState} from 'react';
import {StyleSheet,Text,View} from 'react-native';
import {GameButton} from './GameButton';
import {PartyEquipmentCollection23} from './PartyEquipmentCollection23';
import {EquipmentArtwork} from './EquipmentArtwork';
import {SectionV2,StatStripV2} from './GameUiV2';
import {useGameTheme} from '../theme/ThemeContext';
import {spacing,typography} from '../theme/theme';
import {partyEquipmentTemplate23} from '../content/party-event-equipment-catalog-23';
import {decodePartyChestView23,decodePartyChestOpened23,PARTY_CHEST_GUIDE_23,
 type PartyChestKind23,type PartyChestRequest23,type PartyChestView23,type PartyChestOpened23} from '../core/party-event-chest-claim-23';

export interface PartyChestHost23{
 readonly accountId:string;
 submit(request:PartyChestRequest23):Promise<{response:unknown;readTimeMs:number}>;
 /** Optional refresh of the account's authoritative inventory, not a local grant. */
 onOpened?(result:PartyChestOpened23):void|Promise<void>;
}
const labels:Record<PartyChestView23['chests'][number]['state'],string>={
 locked:'Locked',awaiting_entitlement:'Awaiting settlement',earned:'Ready to open',
 future_tier:'Future equipment tier',claimed:'Claimed',
};
const pretty=(id:string)=>id.replace(/^PE_/,'').replace(/_/g,' ').toLowerCase().replace(/\b[a-z]/g,c=>c.toUpperCase());
export function PartyEventChestClaims23({host,weekStartMs,expectedFamily,expectedDifficulty}:{
 host:PartyChestHost23;weekStartMs:number;expectedFamily:PartyChestView23['family'];
 expectedDifficulty:PartyChestView23['difficulty'];
}){
 const C=useGameTheme();
 const [view,setView]=useState<PartyChestView23|null>(null);
 const [selected,setSelected]=useState<PartyChestKind23|null>(null);
 const [opened,setOpened]=useState<PartyChestOpened23|null>(null);
 const [openedTier,setOpenedTier]=useState<number|null>(null);
 const [uncertain,setUncertain]=useState(false),[busy,setBusy]=useState(false);
 const [notice,setNotice]=useState('');
 const lock=useRef(false),mounted=useRef(true);
 useEffect(()=>{mounted.current=true;return()=>{mounted.current=false}},[]);
 const read=async()=>{
  const result=await host.submit({kind:'read',weekStartMs});
  const next=decodePartyChestView23(result.response,host.accountId,weekStartMs,result.readTimeMs);
  if(!next||next.family!==expectedFamily||next.difficulty!==expectedDifficulty)
   throw Error('party_chest_view_scope_mismatch');
  return next;
 };
 const refresh=async()=>{
  if(lock.current)return;
  lock.current=true;setBusy(true);setNotice('');
  try{
   const next=await read();
   if(mounted.current)setView(next);
  }catch{
   if(mounted.current){setView(null);setNotice('Rewards unavailable. Refresh to check the verified settlement.');}
  }finally{lock.current=false;if(mounted.current)setBusy(false);}
 };
 const send=async()=>{
  if(lock.current||!selected||(!uncertain&&view?.chests.find(c=>c.kind===selected)?.state!=='earned'))return;
  lock.current=true;setBusy(true);setNotice('');
  const kind=selected,tier=view?.gearTier??null;
  try{
   const result=await host.submit({kind:'open',weekStartMs,chestKind:kind});
   const confirmed=decodePartyChestOpened23(result.response,host.accountId,weekStartMs,kind,expectedFamily);
   if(!confirmed)throw Error('party_chest_open_readback_invalid');
   // The committed claim is acknowledged independently of a later refresh.
   // A refresh failure must never turn a confirmed opening into a new roll.
   if(mounted.current){
    setOpened(confirmed);setOpenedTier(tier);setSelected(null);setUncertain(false);setView(null);
   }
   let inventoryRefreshFailed=false;
   try{await host.onOpened?.(confirmed);}catch{inventoryRefreshFailed=true;}
   try{
    const next=await read();
    if(next.chests.find(c=>c.kind===kind)?.state!=='claimed')throw Error('claim_missing_from_view');
    if(mounted.current){
     setView(next);setOpenedTier(next.gearTier);
     setNotice(inventoryRefreshFailed?'Chest confirmed. Refresh your character inventory separately.':'Chest confirmed and rewards refreshed.');
    }
   }catch{if(mounted.current)setNotice('Chest confirmed. Refresh the rewards view before opening another chest.');}
  }catch{
   if(mounted.current){
    setUncertain(true);setNotice('Opening not confirmed. Retry this same chest. No new reward roll or local credit is created by the retry.');
   }
  }finally{lock.current=false;if(mounted.current)setBusy(false);}
 };
 const selectedGuide=PARTY_CHEST_GUIDE_23.find(g=>g.kind===selected);
 const openedGuide=PARTY_CHEST_GUIDE_23.find(g=>g.kind===opened?.chestKind);
 const gear=opened?.gearPieceId&&openedTier?partyEquipmentTemplate23(opened.gearPieceId+':T'+openedTier):undefined;
 const difficultyIndex=['standard','veteran','heroic'].indexOf(expectedDifficulty);
 return <><SectionV2 title="Adventure chests" domain="social" summary="Private review">
  <Text style={[typography.caption,{color:C.muted}]}>Open earned chests after verified settlement. Rewards are credited by the server, not by this screen.</Text>
  <View style={s.row}>
   <Text style={[typography.bodyStrong,s.flex,{color:C.text}]}>Party Sigils: {view?view.sigilsBalance.toLocaleString('en-US'):'Unverified'}</Text>
   <GameButton compact tone="secondary" title="Refresh" loading={busy&&!selected} disabled={busy||!!selected} onPress={refresh}/>
  </View>
  {PARTY_CHEST_GUIDE_23.map((g,i)=>{
   const row=view?.chests[i];
   const state=row?labels[row.state]:'Unverified';
   return <View key={g.kind} style={[s.card,{borderColor:C.panelRaised}]}>
    <View style={s.row}><Text style={[typography.bodyStrong,s.flex,{color:C.text}]}>{g.title}</Text>
     <Text style={[typography.caption,{color:row?.state==='earned'||row?.state==='claimed'?C.good:C.muted}]}>{state}</Text></View>
    <Text style={[typography.caption,{color:C.muted}]}>{g.hint}</Text>
    <StatStripV2 domain="social" items={[{label:'Sigils',value:String(g.sigils)},{label:'Gold',value:String(g.gold)},{label:'Gear chance',value:g.odds[difficultyIndex]+'%'}]}/>
    <Text style={[typography.caption,{color:C.muted}]}>{g.dust} Gem Dust · {g.essence} Companion Essence{view?' · T'+view.gearTier+' gear pool':''}</Text>
    {row?.state==='earned'?<GameButton compact title="Open chest" disabled={busy||!!selected} onPress={()=>{setSelected(g.kind);setUncertain(false);setNotice('')}}/>:null}
    {row?.state==='future_tier'?<Text style={[typography.caption,{color:C.muted}]}>Stored for a future equipment tier. Opening remains disabled.</Text>:null}
    {row?.state==='awaiting_entitlement'?<Text style={[typography.caption,{color:C.muted}]}>Eligibility verified; persistent entitlement is not yet available.</Text>:null}
   </View>;
  })}
  {selectedGuide?<View style={[s.card,{borderColor:C.panelRaised}]}>
   <Text style={[typography.bodyStrong,{color:C.text}]}>Open {selectedGuide.title}?</Text>
   <Text style={[typography.caption,{color:C.muted}]}>The server resolves equipment once and delivers all rewards atomically. If storage is full, an equipment hit may leave the chest unopened.</Text>
   <View style={s.row}>
    <GameButton compact style={s.flex} title={uncertain?'Retry same chest':'Confirm opening'} loading={busy} onPress={send}/>
    {!uncertain?<GameButton compact tone="secondary" style={s.flex} title="Cancel" disabled={busy} onPress={()=>setSelected(null)}/>:null}
   </View>
  </View>:null}
  {opened&&openedGuide?<View style={[s.card,{borderColor:C.panelRaised}]}>
   <Text style={[typography.bodyStrong,{color:C.good}]}>{opened.replayed?'Previously opened':'Chest opened'} · {openedGuide.title}</Text>
   <Text style={[typography.caption,{color:C.text}]}>Recorded rewards: {openedGuide.sigils} Sigils · {openedGuide.gold} Gold · {openedGuide.dust} Gem Dust · {openedGuide.essence} Companion Essence</Text>
   <View style={s.row}>{gear?<EquipmentArtwork item={gear.item} compact framed={false} size={48}/>:null}
    <Text style={[typography.bodyStrong,s.flex,{color:C.text}]}>{opened.gearPieceId?'Equipment: '+(gear?.item.name??pretty(opened.gearPieceId)):'No equipment drop'}</Text></View>
   {opened.gearPieceId?<Text style={[typography.caption,{color:C.muted}]}>Delivered to the enrolled character at original settlement. Check the Equipment Pouch or inventory for the exact copy and its rolls.</Text>:null}
  </View>:null}
  {notice?<Text accessibilityLiveRegion="polite" style={[typography.caption,{color:C.muted}]}>{notice}</Text>:null}
 </SectionV2><PartyEquipmentCollection23 family={expectedFamily} gearTier={view?.gearTier??openedTier}/></>;
}
const s=StyleSheet.create({row:{flexDirection:'row',alignItems:'center',gap:spacing.sm},
 flex:{flex:1,minWidth:0},card:{padding:spacing.sm,borderWidth:1,borderRadius:8,gap:spacing.sm}});
