/** 2.0 private read-only event UI. Decoders remain the data boundary.
 * No commands, claims, local clock progression or fabricated active event. */
import {useState} from 'react';
import {ScrollView,Text,View,StyleSheet} from 'react-native';
import {decodeWorldBossReadOnlyStatusV46,type WorldBossScreenSnapshotV46} from '../core/world-boss-readonly-snapshot';
import {decodePartyEventReadTransportV39,partyEventSupplyProgress,type PartyEventScreenSnapshot} from '../core/party-event-readonly-snapshot';
import {WORLD_BOSS_PRESENTATION,worldBossPresentationFor} from '../core/world-boss-presentation';
import {SectionV2,StatStripV2,TabsV2,DisclosureV2} from './GameUiV2';
import {GameButton} from './GameButton';
import {useGameTheme} from '../theme/ThemeContext';
import {gameplayAccentV2} from '../theme/gameplay-identity-v2';
import {spacing,typography} from '../theme/theme';
type Mode='boss'|'party';type Tab='overview'|'prepare'|'rewards';
const tracks=['fortifications','fieldProvisions','siegecraft'] as const;
const trackNames={fortifications:'Fortifications',fieldProvisions:'Field provisions',siegecraft:'Siegecraft'};
const names={caravan:'Broken Caravan',hunt:'Nightfall Hunt',wards:'Broken Wards',reliquary:'Lost Reliquary'};
const fmt=(n:number)=>n.toLocaleString('en-US');
function Bar({label,value,max}:{label:string;value:number;max:number}){
 const C=useGameTheme(),p=max>0?Math.max(0,Math.min(100,Math.floor(value/max*100))):0;
 return <View style={s.bar}><Text style={[typography.caption,{color:C.text,fontVariant:['tabular-nums']}]}>{label} · {fmt(value)} / {fmt(max)}</Text><View accessibilityRole="progressbar" accessibilityLabel={label} accessibilityValue={{min:0,max:100,now:p}} style={[s.track,{backgroundColor:C.panelRaised}]}><View style={{width:p+'%' as `${number}%`,height:'100%',backgroundColor:gameplayAccentV2(C,'dungeons')}}/></View></View>;
}
export function WorldEncounterHubV2({initialMode,onClose,bossRaw,partyRaw,expectedAccountId,readTimeMs}:{initialMode:Mode;onClose:()=>void;bossRaw?:unknown;partyRaw?:unknown;expectedAccountId?:string;readTimeMs?:number}){
 const C=useGameTheme(),[tab,setTab]=useState<Tab>('overview'),[expanded,setExpanded]=useState<string|null>(null);
 // Only a caller supplying trusted transport metadata may pass a snapshot.
 // The private shell passes no raw data: never infer a running event.
 const boss=expectedAccountId&&readTimeMs!==undefined?decodeWorldBossReadOnlyStatusV46(bossRaw,expectedAccountId,readTimeMs):null;
 const party=readTimeMs!==undefined?decodePartyEventReadTransportV39(partyRaw,readTimeMs).event:null;
 const isBoss=initialMode==='boss',domain=isBoss?'dungeons':'social';
 return <ScrollView showsVerticalScrollIndicator={false} showsHorizontalScrollIndicator={false} contentContainerStyle={s.root}>
  <View style={s.row}><Text accessibilityRole="header" style={[typography.hero,s.flex,{color:gameplayAccentV2(C,domain)}]}>{isBoss?'World bosses':'Party events'}</Text><GameButton compact tone="secondary" title="Back" onPress={onClose}/></View>
  <Text style={[typography.caption,{color:C.muted}]}>Private read-only review · no authenticated event feed or actions connected in the shell.</Text>
  <TabsV2<Tab> domain={domain} active={tab} onChange={v=>{setTab(v);setExpanded(null)}} options={[{id:'overview',label:'Overview'},{id:'prepare',label:'Preparation'},{id:'rewards',label:'Rewards'}]}/>
  {isBoss?<>{boss?<BossSnapshot snapshot={boss} tab={tab}/>:<SectionV2 title={tab==='overview'?'Boss rotation':tab==='prepare'?'War camp':'Reward overview'} domain="dungeons">
   <Text style={[typography.body,{color:C.muted}]}>Verified event status unavailable. No active phase, HP, countdown or attempts inferred.</Text>
   {tab==='overview'?<><Text style={[typography.caption,{color:C.text}]}>Five days preparation · two days raid · fourteen-day cycle in the review contract.</Text>{Object.entries(WORLD_BOSS_PRESENTATION).map(([id,b])=><DisclosureV2 key={id} title={b.name} summary={b.region} expanded={expanded===id} onToggle={()=>setExpanded(old=>old===id?null:id)}><Text style={[typography.body,{color:C.text}]}>{b.motif}</Text></DisclosureV2>)}</>:tab==='prepare'?tracks.map(t=><Text key={t} style={[typography.bodyStrong,{color:C.text}]}>{trackNames[t]}</Text>):<Text style={[typography.body,{color:C.text}]}>Gathering gear and reward chests require verified contribution and settlement. No claim amount inferred.</Text>}
  </SectionV2>}</>:party?<PartySnapshot snapshot={party} tab={tab}/>:<SectionV2 title={tab==='overview'?'Weekly stories':tab==='prepare'?'Party supplies':'Reward overview'} domain="social">
   <Text style={[typography.body,{color:C.muted}]}>Verified party event unavailable. No active stage, votes, donations or claim inferred.</Text>
   {tab==='overview'?<>{Object.values(names).map(n=><Text key={n} style={[typography.bodyStrong,{color:C.text}]}>{n}</Text>)}<Text style={[typography.caption,{color:C.muted}]}>Seven-day stories · three stages · 2–4 enrolled members in the review contract.</Text></>:tab==='prepare'?<Text style={[typography.body,{color:C.text}]}>Required supplies, optional supplies and route votes remain distinct. Preparation is not proof of combat or reward eligibility.</Text>:<Text style={[typography.body,{color:C.text}]}>Pending and settled rewards require server receipts. No payouts here.</Text>}
  </SectionV2>}
 </ScrollView>;
}
function BossSnapshot({snapshot:b,tab}:{snapshot:WorldBossScreenSnapshotV46;tab:Tab}){
 const C=useGameTheme(),boss=worldBossPresentationFor(b.bossId);
 return <SectionV2 title={boss?.name??'World boss'} domain="dungeons" summary={b.phase}>
  {tab==='overview'?<><Bar label="Shared HP" value={b.remainingHp} max={b.maxHp}/><StatStripV2 domain="dungeons" items={[{label:'Attempts remaining',value:String(b.attemptsRemaining)},{label:'Donations remaining',value:String(b.donationsRemaining)}]}/><Text style={[typography.caption,{color:C.muted}]}>Snapshot phase: {b.phase} · {b.status}</Text></>:tab==='prepare'?<>{tracks.map(t=><Bar key={t} label={trackNames[t]} value={b.warCamp.contributions[t]} max={b.warCamp.goals[t].tier2At}/>)}<Text style={[typography.caption,{color:C.muted}]}>{b.warCamp.frozen?'Preparation locked':'Preparation not frozen'}</Text></>:<StatStripV2 domain="dungeons" items={[{label:'Reward balance',value:fmt(b.rewards.balance)},{label:'Claimed this event',value:fmt(b.rewards.claimedThisEvent)}]}/>}
 </SectionV2>;
}
function PartySnapshot({snapshot:p,tab}:{snapshot:PartyEventScreenSnapshot;tab:Tab}){
 const C=useGameTheme(),required=partyEventSupplyProgress(p,p.stage,'required'),optional=partyEventSupplyProgress(p,p.stage,'optional');
 return <SectionV2 title={names[p.family]} domain="social" summary={'Stage '+p.stage+'/3'}>
  {tab==='overview'?<StatStripV2 domain="social" items={[{label:'Roster',value:String(p.rosterSize)},{label:'Difficulty',value:p.difficulty},{label:'Status',value:p.status}]}/>:tab==='prepare'?<><Bar label="Required supplies" value={required.donated} max={required.target}/><Bar label="Optional supplies" value={optional.donated} max={optional.target}/><Text style={[typography.caption,{color:C.muted}]}>Vote evidence: {p.votes.myStage2Ballot?'Stage 2 submitted':'Stage 2 not submitted'} - {p.votes.myStage3Ballot?'Stage 3 submitted':'Stage 3 not submitted'}</Text></>:<Text style={[typography.body,{color:C.muted}]}>Reward receipt not supplied by this read model. Claims unavailable.</Text>}
 </SectionV2>;
}
const s=StyleSheet.create({root:{padding:spacing.md,gap:spacing.md},row:{flexDirection:'row',alignItems:'center',gap:spacing.sm},flex:{flex:1,minWidth:0},bar:{gap:spacing.xs},track:{height:8,borderRadius:4,overflow:'hidden'}});
