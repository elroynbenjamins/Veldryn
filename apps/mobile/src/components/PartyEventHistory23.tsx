/** Historical rewards browser. Uses the same account/week chest adapter
 * as the current event, never the active party's family or gear tier.
 * Archive counts describe persisted ledgers, not fresh eligibility. */
import {useEffect,useRef,useState} from 'react';
import {StyleSheet,Text,View} from 'react-native';
import {GameButton} from './GameButton';
import {SectionV2} from './GameUiV2';
import {PartyEventChestClaims23,type PartyChestHost23} from './PartyEventChestClaims23';
import {PartySigilExchange23,type PartySigilExchangeHost23} from './PartySigilExchange23';
import {useGameTheme} from '../theme/ThemeContext';
import {spacing,typography} from '../theme/theme';
import {decodePartyHistoryPage23,type PartyHistoryRow23,type PartyHistoryPage23} from '../core/party-event-chest-claim-23';
const names:Record<PartyHistoryRow23['family'],string>={
 broken_caravan:'Broken Caravan',nightfall_hunt:'Nightfall Hunt',
 broken_wards:'Broken Wards',lost_reliquary:'Lost Reliquary',
};
const day=(ms:number)=>new Date(ms).toISOString().slice(0,10);
const title=(s:string)=>s.charAt(0).toUpperCase()+s.slice(1);
export function PartyEventHistory23({host,exchangeHost}:{host:PartyChestHost23;exchangeHost?:PartySigilExchangeHost23}){
 const C=useGameTheme(),[rows,setRows]=useState<readonly PartyHistoryRow23[]>([]);
 const [next,setNext]=useState<number|null>(null),[loaded,setLoaded]=useState(false);
 const [selected,setSelected]=useState<PartyHistoryRow23|null>(null),[busy,setBusy]=useState(false);
 const [message,setMessage]=useState('');
 const lock=useRef(false),mounted=useRef(true);
 useEffect(()=>{mounted.current=true;return()=>{mounted.current=false}},[]);
 const load=async(before:number|null)=>{
  if(lock.current)return;
  lock.current=true;setBusy(true);setMessage('');
  try{
   const result=await host.submit({kind:'history',beforeWeekStartMs:before});
   const page:PartyHistoryPage23|null=decodePartyHistoryPage23(result.response,host.accountId,before,result.readTimeMs);
   if(!page)throw Error('invalid_history_page');
   if(!mounted.current)return;
   // Refresh replaces previous pages. Older pages are strictly descending
   // and validated against the cursor; never merge a foreign or duplicate week.
   if(before!==null&&(rows.length===0||rows[rows.length-1].weekStartMs!==before||
    page.rows.some(r=>rows.some(old=>old.weekStartMs===r.weekStartMs))))throw Error('history_cursor_changed');
   setRows(before===null?page.rows:[...rows,...page.rows]);setNext(page.nextBeforeWeekStartMs);setLoaded(true);
  }catch{if(mounted.current)setMessage('Could not verify adventure history. Refresh or retry the same page.');}
  finally{lock.current=false;if(mounted.current)setBusy(false);}
 };
 if(selected)return <View style={s.stack}>
  <SectionV2 title={names[selected.family]} domain="social" summary={title(selected.difficulty)}>
   <Text style={[typography.caption,{color:C.muted}]}>{day(selected.weekStartMs)} – {day(selected.weekStartMs+6*86400000)} UTC</Text>
   <GameButton compact tone="secondary" title="Back to history" onPress={()=>{setSelected(null);void load(null)}}/>
  </SectionV2>
  <PartyEventChestClaims23 key={host.accountId+':'+selected.weekStartMs} host={host}
   weekStartMs={selected.weekStartMs} expectedFamily={selected.family} expectedDifficulty={selected.difficulty}/>
  {exchangeHost?.accountId===host.accountId&&selected.status==='settled'&&!selected.skippedTierRecords?<PartySigilExchange23 key={host.accountId+':exchange:'+selected.weekStartMs} host={exchangeHost} weekStartMs={selected.weekStartMs} family={selected.family}/>:null}
 </View>;
 return <SectionV2 title="Adventure history" domain="social" summary="Private review">
  <Text style={[typography.caption,{color:C.muted}]}>Revisit your earlier adventures, even after leaving the original party. Open recorded rewards using that adventure's own settlement. An unused Sigil exchange can be checked for that adventure as well.</Text>
  <GameButton compact tone="secondary" title={loaded?'Refresh history':'Load history'} loading={busy&&!loaded} disabled={busy} onPress={()=>load(null)}/>
  {loaded&&!rows.length?<Text style={[typography.caption,{color:C.muted}]}>No closed or settled adventures recorded for this account.</Text>:null}
  {rows.map(r=><View key={r.weekStartMs} style={[s.card,{borderColor:C.panelRaised}]}>
   <View style={s.row}><Text style={[typography.bodyStrong,s.flex,{color:C.text}]}>{names[r.family]}</Text>
    <Text style={[typography.caption,{color:C.muted}]}>{title(r.difficulty)}</Text></View>
   <Text style={[typography.caption,{color:C.muted}]}>{day(r.weekStartMs)} – {day(r.weekStartMs+6*86400000)} UTC</Text>
   {r.status==='closed'?<Text style={[typography.caption,{color:C.muted}]}>Awaiting settlement</Text>:<>
    <Text style={[typography.caption,{color:!r.skippedTierRecords&&r.recordedUnopened>r.futureTierUnopened?C.good:C.muted}]}>{r.recordedUnopened} recorded unopened · {r.recordedClaimed} claimed{r.futureTierUnopened?' · '+r.futureTierUnopened+' future tier':''}</Text>
    {r.skippedTierRecords?<Text style={[typography.caption,{color:C.muted}]}>Older tier records require reconciliation. No recorded reward has been converted or removed.</Text>:null}
    <GameButton compact tone="secondary" title="View rewards" disabled={busy||r.skippedTierRecords>0} onPress={()=>setSelected(r)}/>
   </>}
  </View>)}
  {next!==null?<GameButton compact tone="secondary" title="Load older adventures" loading={busy} disabled={busy} onPress={()=>load(next)}/>:null}
  {message?<Text accessibilityLiveRegion="polite" style={[typography.caption,{color:C.muted}]}>{message}</Text>:null}
  <Text style={[typography.caption,{color:C.muted}]}>Counts reflect recorded entitlements and claims only. Select an adventure to verify eligibility, including any rewards still awaiting an entitlement.</Text>
 </SectionV2>;
}
const s=StyleSheet.create({stack:{gap:spacing.sm},card:{gap:spacing.xs,borderWidth:1,borderRadius:8,padding:spacing.sm},
 row:{flexDirection:'row',alignItems:'center',gap:spacing.sm},flex:{flex:1,minWidth:0}});
