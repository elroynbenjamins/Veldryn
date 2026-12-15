/** 2.0 private read-only event UI. Decoders remain the data boundary.
 * No commands, claims, local clock progression or fabricated active event. */
import {useState} from 'react';
import {ScrollView,Text,View,StyleSheet} from 'react-native';
import {decodeWorldBossReadOnlyStatusV46,type WorldBossScreenSnapshotV46} from '../core/world-boss-readonly-snapshot';
import {decodePartyEventReadTransportV39,type PartyEventScreenSnapshot} from '../core/party-event-readonly-snapshot';
import {decodePartyEventRewardReadOnlyV62,type PartyRewardMobileV62} from '../core/party-event-reward-readonly-v62';
import {WORLD_BOSS_PRESENTATION,worldBossPresentationFor} from '../core/world-boss-presentation';
import {SectionV2,StatStripV2,TabsV2,DisclosureV2} from './GameUiV2';
import {GameButton} from './GameButton';
import {PartyEventActions23,type PartyCommandHost23} from './PartyEventActions23';
import {PartyEventEnrollment23,type PartyEnrollmentHost23} from './PartyEventEnrollment23';
import {PartyEventChestClaims23,type PartyChestHost23} from './PartyEventChestClaims23';
import {PartySigilExchange23,type PartySigilExchangeHost23} from './PartySigilExchange23';
import {PartyEventHistory23} from './PartyEventHistory23';
import {PartyEquipmentCollection23} from './PartyEquipmentCollection23';
import {partyGearFamilyTiers23} from '../../../../backend/src/server/party/weekly-party-gear-tier-policy-23';
import {useGameTheme} from '../theme/ThemeContext';
import {gameplayAccentV2} from '../theme/gameplay-identity-v2';
import {spacing,typography} from '../theme/theme';
type Mode='boss'|'party';type Tab='overview'|'prepare'|'rewards'|'history';
const tracks=['fortifications','fieldProvisions','siegecraft'] as const;
const trackNames={fortifications:'Fortifications',fieldProvisions:'Field provisions',siegecraft:'Siegecraft'};
// Party Event 2.3 review content only. The server still owns all progression.
type Story=PartyEventScreenSnapshot['family'];
type Stage=PartyEventScreenSnapshot['stage'];
const stages:readonly Stage[]=[1,2,3];
const stageNames:Record<Stage,string>={1:'Expedition',2:'Confrontation',3:'Final preparations'};
const names:Record<Story,string>={caravan:'Broken Caravan',hunt:'Nightfall Hunt',wards:'Broken Wards',reliquary:'Lost Reliquary'};
const storyDetails:Record<Story,{boss:string;mechanic:string;stages:readonly [string,string,string];choices:Readonly<Record<string,string>>}>={
 caravan:{boss:'Roadbreaker Captain',mechanic:'Protect the convoy and manage cargo breaches.',
  stages:['Scout the crossing and inspect the cargo.','Choose a passage and secure the supply route.','Brace the wagons or disrupt the raiders.'],
  choices:{safe_pass:'Safe Pass',fast_pass:'Fast Pass',brace_wagons:'Brace Wagons',disrupt_raiders:'Disrupt Raiders'}},
 hunt:{boss:'Nightfall Alpha',mechanic:'Track the alpha, withstand its howl and exploit exposure windows.',
  stages:['Follow tracks and locate the den.','Choose a trail and secure the hunting ground.','Hold ground or pursue the alpha.'],
  choices:{clear_trail:'Clear Trail',shadow_trail:'Shadow Trail',hold_ground:'Hold Ground',hunt_alpha:'Hunt the Alpha'}},
 wards:{boss:'Unbound Guardian',mechanic:'Maintain ward stability and break magical barriers.',
  stages:['Survey the damaged runestones.','Choose how to handle unstable energy.','Protect or overload the wards.'],
  choices:{ground_spires:'Ground Spires',charge_sigils:'Charge Sigils',protect_wards:'Protect Wards',overload_wards:'Overload Wards'}},
 reliquary:{boss:'Reliquary Sentinel',mechanic:'Control seal pressure while exposing the guardian.',
  stages:['Map the archives and locate the seal.','Choose a passage into the vault.','Preserve or break the seals.'],
  choices:{quiet_passage:'Quiet Passage',deep_passage:'Deep Passage',preserve_seals:'Preserve Seals',break_seals:'Break Seals'}},
};
const rewardFamily:Record<Story,PartyRewardMobileV62['family']>={
 caravan:'broken_caravan',hunt:'nightfall_hunt',wards:'broken_wards',reliquary:'lost_reliquary',
};
const rewardSets:Record<Story,readonly [string,string]>={
 caravan:["Wayfarer's Pact","Smuggler's Guile"],
 hunt:['Moonfang Pursuit',"Predator's Mark"],
 wards:['Runebound Vigil',"Warden's Seal"],
 reliquary:['Echoheart Vestment',"Curator's Oath"],
};
const chestGuide=[
 {kind:'participation',title:'Adventure Chest',hint:'Earn at least 15 recurring activity Event Points',odds:[12,14,16],sigils:8,gold:200,dust:2,essence:4},
 {kind:'preparation',title:'Preparation Chest',hint:'Meet the activity requirement, donate and complete the optional preparation goal',odds:[16,18,20],sigils:10,gold:300,dust:3,essence:5},
 {kind:'finale',title:'Victory Chest',hint:'Meet the activity requirement and win the verified finale',odds:[24,27,29],sigils:16,gold:500,dust:5,essence:8},
] as const;
const personalObjectives=[
 {stage:1,id:'scout_route',label:'Scout the route',hint:'Settle an eligible gathering activity of at least 60 seconds, started after enrollment and stage opening.'},
 {stage:2,id:'secure_approach',label:'Secure the approach',hint:'After the route vote is resolved, clear an eligible co-op combat node with at least two enrolled party members.'},
 {stage:2,id:'support_expedition',label:'Support the expedition',hint:'After the route vote is resolved, settle an eligible crafting recipe on your enrolled character.'},
 {stage:3,id:'prepare_finale',label:'Prepare the finale',hint:'After the final route vote is resolved, settle another eligible crafting recipe.'},
] as const;
const displayId=(value:string)=>value.replace(/[_-]+/g,' ').replace(/\b[a-z]/g,ch=>ch.toUpperCase());
const fmt=(n:number)=>n.toLocaleString('en-US');
function Bar({label,value,max,domain='dungeons'}:{label:string;value:number;max:number;domain?:'dungeons'|'social'}){
 const C=useGameTheme(),p=max>0?Math.max(0,Math.min(100,Math.floor(value/max*100))):0;
 return <View style={s.bar}><Text style={[typography.caption,{color:C.text,fontVariant:['tabular-nums']}]}>{label} · {fmt(value)} / {fmt(max)}</Text><View accessibilityRole="progressbar" accessibilityLabel={label} accessibilityValue={{min:0,max:100,now:p}} style={[s.track,{backgroundColor:C.panelRaised}]}><View style={{width:p+'%' as `${number}%`,height:'100%',backgroundColor:gameplayAccentV2(C,domain)}}/></View></View>;
}
export function WorldEncounterHubV2({initialMode,onClose,bossRaw,partyRaw,partyRewardRaw,expectedAccountId,readTimeMs,partyCommandHost23,partyEnrollmentHost23,partyChestHost23,partyExchangeHost23}:{initialMode:Mode;onClose:()=>void;bossRaw?:unknown;partyRaw?:unknown;partyRewardRaw?:unknown;expectedAccountId?:string;readTimeMs?:number;partyCommandHost23?:PartyCommandHost23;partyEnrollmentHost23?:PartyEnrollmentHost23;partyChestHost23?:PartyChestHost23;partyExchangeHost23?:PartySigilExchangeHost23}){
 const C=useGameTheme(),[chosenTab,setTab]=useState<Tab>('overview'),[expanded,setExpanded]=useState<string|null>(null);
 // Only a caller supplying trusted transport metadata may pass a snapshot.
 // The private shell passes no raw data: never infer a running event.
 const boss=expectedAccountId&&readTimeMs!==undefined?decodeWorldBossReadOnlyStatusV46(bossRaw,expectedAccountId,readTimeMs):null;
 const party=readTimeMs!==undefined?decodePartyEventReadTransportV39(partyRaw,readTimeMs).event:null;
 // Bind the reward read to the same validated event, not merely its family.
 const transport=partyRaw as {event?:{eventStartsAt?:string}}|null|undefined;
 const partyStart=party?Date.parse(transport?.event?.eventStartsAt??''):NaN;
 const rewardCandidate=party?.status==='settled'&&expectedAccountId&&readTimeMs!==undefined&&Number.isSafeInteger(partyStart)
  ?decodePartyEventRewardReadOnlyV62(partyRewardRaw,expectedAccountId,partyStart,readTimeMs):null;
 const partyReward=party&&rewardCandidate&&rewardCandidate.family===rewardFamily[party.family]&&
  rewardCandidate.difficulty===party.difficulty?rewardCandidate:null;
 const isBoss=initialMode==='boss',domain=isBoss?'dungeons':'social';
 const historyHost=!isBoss&&expectedAccountId&&partyChestHost23?.accountId===expectedAccountId?partyChestHost23:undefined;
 const tab=chosenTab==='history'&&!historyHost?'overview':chosenTab;
 const exchangeHost=!isBoss&&party?.status==='settled'&&expectedAccountId&&partyExchangeHost23?.accountId===expectedAccountId&&Number.isSafeInteger(partyStart)?partyExchangeHost23:undefined;
 const chestHost=!isBoss&&party?.status==='settled'&&expectedAccountId&&partyChestHost23?.accountId===expectedAccountId&&Number.isSafeInteger(partyStart)?partyChestHost23:undefined;
 const enrollmentHost=!isBoss&&!party&&expectedAccountId&&partyEnrollmentHost23?.accountId===expectedAccountId?partyEnrollmentHost23:undefined;
 const actionsHost=!isBoss&&party&&expectedAccountId&&partyCommandHost23?.accountId===expectedAccountId&&
  Number.isSafeInteger(partyStart)&&readTimeMs!==undefined?partyCommandHost23:undefined;
 return <ScrollView showsVerticalScrollIndicator={false} showsHorizontalScrollIndicator={false} contentContainerStyle={s.root}>
  <View style={s.row}><Text accessibilityRole="header" style={[typography.hero,s.flex,{color:gameplayAccentV2(C,domain)}]}>{isBoss?'World bosses':'Party events'}</Text><GameButton compact tone="secondary" title="Back" onPress={onClose}/></View>
  <Text style={[typography.caption,{color:C.muted}]}>{actionsHost||enrollmentHost||chestHost||exchangeHost||historyHost?'Private interaction review · server-confirmed actions only.':'Private read-only review · no command host connected.'}</Text>
  <TabsV2<Tab> domain={domain} active={tab} onChange={v=>{setTab(v);setExpanded(null)}} maxColumns={historyHost?4:3} options={[{id:'overview',label:'Overview'},{id:'prepare',label:'Preparation'},{id:'rewards',label:'Rewards'},...(historyHost?[{id:'history' as const,label:'History'}]:[])]}/>
  {historyHost&&tab==='history'?<PartyEventHistory23 key={historyHost.accountId} host={historyHost} exchangeHost={partyExchangeHost23?.accountId===historyHost.accountId?partyExchangeHost23:undefined}/>:isBoss?<>{boss?<BossSnapshot snapshot={boss} tab={tab}/>:<SectionV2 title={tab==='overview'?'Boss rotation':tab==='prepare'?'War camp':'Reward overview'} domain="dungeons">
   <Text style={[typography.body,{color:C.muted}]}>Verified event status unavailable. No active phase, HP, countdown or attempts inferred.</Text>
   {tab==='overview'?<><Text style={[typography.caption,{color:C.text}]}>Five days preparation · two days raid · fourteen-day cycle in the review contract.</Text>{Object.entries(WORLD_BOSS_PRESENTATION).map(([id,b])=><DisclosureV2 key={id} title={b.name} summary={b.region} expanded={expanded===id} onToggle={()=>setExpanded(old=>old===id?null:id)}><Text style={[typography.body,{color:C.text}]}>{b.motif}</Text></DisclosureV2>)}</>:tab==='prepare'?tracks.map(t=><Text key={t} style={[typography.bodyStrong,{color:C.text}]}>{trackNames[t]}</Text>):<Text style={[typography.body,{color:C.text}]}>Gathering gear and reward chests require verified contribution and settlement. No claim amount inferred.</Text>}
  </SectionV2>}</>:party?<>{chestHost&&tab==='rewards'?<PartyEventChestClaims23 key={chestHost.accountId+':'+partyStart} host={chestHost} weekStartMs={partyStart} expectedFamily={rewardFamily[party.family]} expectedDifficulty={party.difficulty}/>:<PartySnapshot snapshot={party} tab={tab} rewards={partyReward}/>}{actionsHost&&tab==='prepare'&&readTimeMs!==undefined?<PartyEventActions23 key={expectedAccountId+':'+partyStart} host={actionsHost} weekStartMs={partyStart} snapshot={party} raw={partyRaw} readTimeMs={readTimeMs}/>:null}</>:<SectionV2 title={tab==='overview'?'Weekly stories':tab==='prepare'?'Party supplies':'Reward overview'} domain="social">
   <Text style={[typography.body,{color:C.muted}]}>Verified party event unavailable. No active stage, votes, donations or claim inferred.</Text>
   {tab==='overview'?<><Text style={[typography.caption,{color:C.muted}]}>Seven days to prepare · Day 8 boss resolution · two rest weeks. Parties of 2–4, any class combination. Design preview, not a live schedule.</Text><PartyAdventureGuide/>{(Object.keys(names) as Story[]).map(id=><DisclosureV2 key={id} title={names[id]} summary={storyDetails[id].boss} expanded={expanded===id} onToggle={()=>setExpanded(old=>old===id?null:id)}><Text style={[typography.body,{color:C.text}]}>{storyDetails[id].mechanic}</Text>{stages.map(stage=><Text key={stage} style={[typography.caption,{color:C.muted}]}>{stageNames[stage]}: {storyDetails[id].stages[stage-1]}</Text>)}</DisclosureV2>)}</>:tab==='prepare'?<Text style={[typography.body,{color:C.text}]}>Required supplies, optional supplies and route votes remain distinct. Preparation is not proof of combat or reward eligibility.</Text>:<PartyRewardGuide/>}
  </SectionV2>}
  {!isBoss&&party&&tab==='rewards'&&!chestHost?<PartyEquipmentCollection23 key={party.family} family={rewardFamily[party.family]} gearTier={null}/>:null}
  {exchangeHost&&party&&tab==='rewards'?<PartySigilExchange23 key={exchangeHost.accountId+':'+partyStart} host={exchangeHost} weekStartMs={partyStart} family={rewardFamily[party.family]}/>:null}
  {enrollmentHost&&tab==='overview'?<PartyEventEnrollment23 key={enrollmentHost.accountId+':'+enrollmentHost.partyId} host={enrollmentHost}/>:null}
 </ScrollView>;
}
function BossSnapshot({snapshot:b,tab}:{snapshot:WorldBossScreenSnapshotV46;tab:Tab}){
 const C=useGameTheme(),boss=worldBossPresentationFor(b.bossId);
 return <SectionV2 title={boss?.name??'World boss'} domain="dungeons" summary={b.phase}>
  {tab==='overview'?<><Bar label="Shared HP" value={b.remainingHp} max={b.maxHp}/><StatStripV2 domain="dungeons" items={[{label:'Attempts remaining',value:String(b.attemptsRemaining)},{label:'Donations remaining',value:String(b.donationsRemaining)}]}/><Text style={[typography.caption,{color:C.muted}]}>Snapshot phase: {b.phase} · {b.status}</Text></>:tab==='prepare'?<>{tracks.map(t=><Bar key={t} label={trackNames[t]} value={b.warCamp.contributions[t]} max={b.warCamp.goals[t].tier2At}/>)}<Text style={[typography.caption,{color:C.muted}]}>{b.warCamp.frozen?'Preparation locked':'Preparation not frozen'}</Text></>:<StatStripV2 domain="dungeons" items={[{label:'Reward balance',value:fmt(b.rewards.balance)},{label:'Claimed this event',value:fmt(b.rewards.claimedThisEvent)}]}/>}
 </SectionV2>;
}
function PartyVoteSummary({snapshot:p,stage}:{snapshot:PartyEventScreenSnapshot;stage:2|3}){
 const C=useGameTheme(),choice=stage===2?p.votes.stage2:p.votes.stage3;
 const submitted=stage===2?p.votes.myStage2Ballot:p.votes.myStage3Ballot;
 const label=choice?storyDetails[p.family].choices[choice]:undefined;
 const status=choice?(label??'Unrecognized choice'):submitted?'Your ballot is recorded':p.stage<stage?'Later stage':'No personal ballot recorded';
 return <View style={[s.detailRow,{borderColor:C.panelRaised}]}><Text style={[typography.bodyStrong,s.flex,{color:C.text}]}>{stageNames[stage]} vote</Text><Text style={[typography.caption,s.detailValue,{color:C.muted}]}>{status}</Text></View>;
}
/** Compact onboarding guide, not a second quest tracker. EP and loadout
 * status are deliberately not inferred from the V39 read-only snapshot. */
function PartyAdventureGuide({snapshot:p}:{snapshot?:PartyEventScreenSnapshot}){
 const C=useGameTheme(),accent=gameplayAccentV2(C,'social');
 const current=p?.status==='active'?p.stage:null;
 const orders=p?.orders.filter(o=>o.stage===current&&o.kind==='required')??[];
 const missing=orders.filter(o=>o.donated<o.target);
 const vote=current===2?p?.votes.stage2:current===3?p?.votes.stage3:null;
 const ballot=current===2?p?.votes.myStage2Ballot:current===3?p?.votes.myStage3Ballot:false;
 const objective=current?personalObjectives.filter(o=>o.stage===current&&!p?.completedActions.includes(o.id)):[];
 const hints:string[]=[];
 if(current&&missing.length)hints.push('Deliver '+missing.length+' remaining required '+(missing.length===1?'order':'orders')+'.');
 if(current&&current>1&&!vote)hints.push(ballot?'Your ballot is recorded. Await the party decision.':'A route decision is still unresolved.');
 if(objective.length)hints.push(...objective.map(o=>o.label+'.'));
 return <View style={[s.stageCard,{borderColor:C.panelRaised}]}>
  <Text accessibilityRole="header" style={[typography.bodyStrong,{color:accent}]}>Adventure guide</Text>
  <Text style={[typography.caption,{color:C.text}]}>1. Form a party of 2–4 adventurers. Everyone selects a character and agrees to a difficulty.</Text>
  <Text style={[typography.caption,{color:C.text}]}>2. Earn Event Points through eligible gameplay and complete the three stages' required supply orders. Optional preparations strengthen your party.</Text>
  <Text style={[typography.caption,{color:C.text}]}>3. Vote on the route in stages 2 and 3. Save a legal combat loadout before the seven-day event closes.</Text>
  <Text style={[typography.caption,{color:C.text}]}>4. Review the recorded Day 8 boss battle and its results. Rewards require verified personal contributions and settlement.</Text>
  {p?<><Text style={[typography.bodyStrong,{color:C.text}]}>From your latest snapshot</Text>
   {current?hints.length?hints.map((hint,i)=><Text key={i} style={[typography.caption,{color:C.muted}]}>• {hint}</Text>):<Text style={[typography.caption,{color:C.muted}]}>No outstanding task is shown in this snapshot. Event Points and saved loadouts still require server confirmation.</Text>:<Text style={[typography.caption,{color:C.muted}]}>{p.status==='settled'?'Event closed and marked settled. Check verified rewards.':'Preparation is closed. New donations, ballots and loadout changes are unavailable.'}</Text>}
  </>:<Text style={[typography.caption,{color:C.muted}]}>Design guide only. No enrollment or live journal objective is created here.</Text>}
 </View>;
}
function PartyStageTimeline({snapshot:p}:{snapshot:PartyEventScreenSnapshot}){
 const C=useGameTheme(),accent=gameplayAccentV2(C,'social'),story=storyDetails[p.family];
 return <View style={s.stack}>{stages.map(stage=>{
  const current=p.status==='active'&&stage===p.stage;
  const status=stage<p.stage?'Earlier stage':stage>p.stage?'Later stage':current?'Current stage':'Last recorded stage';
  const required=p.orders.filter(o=>o.stage===stage&&o.kind==='required');
  const complete=required.filter(o=>o.donated===o.target).length;
  return <View key={stage} style={[s.stageCard,{backgroundColor:C.panelRaised,borderColor:current?accent:C.panelRaised}]}>
   <View style={s.row}><Text style={[typography.bodyStrong,s.flex,{color:current?accent:C.text}]}>{stage}. {stageNames[stage]}</Text><Text style={[typography.caption,{color:C.muted}]}>{status}</Text></View>
   <Text style={[typography.caption,{color:C.muted}]}>{story.stages[stage-1]}</Text>
   {required.length>0?<Bar domain="social" label="Required orders completed" value={complete} max={required.length}/>:<Text style={[typography.caption,{color:C.muted}]}>Required orders unavailable</Text>}
   {personalObjectives.filter(o=>o.stage===stage).map(o=>{
    const recorded=p.completedActions.includes(o.id);
    const waitingVote=stage===2?!p.votes.stage2:stage===3?!p.votes.stage3:false;
    const label=recorded?'Recorded':stage>p.stage?'Upcoming':!current?'Not recorded':waitingVote?'Await vote':'To complete';
    return <View key={o.id} style={s.stack}>
     <View style={s.row}><Text style={[typography.caption,s.flex,{color:C.text}]}>{o.label}</Text><Text style={[typography.caption,{color:recorded?accent:C.muted}]}>{label}</Text></View>
     {current&&!recorded?<Text style={[typography.caption,{color:C.muted}]}>{o.hint} · 5 EP on verified credit.</Text>:null}
    </View>;
   })}
  </View>;
 })}<View style={[s.stageCard,{borderColor:C.panelRaised}]}><Text style={[typography.bodyStrong,{color:C.text}]}>Day 8 · {story.boss}</Text><Text style={[typography.caption,{color:C.muted}]}>{story.mechanic}</Text><Text style={[typography.caption,{color:C.muted}]}>{p.status==='settled'?'Event marked settled; battle result not supplied.':'Finale result not supplied. Preparation is not a boss victory.'}</Text></View></View>;
}
function PartySupplies({snapshot:p}:{snapshot:PartyEventScreenSnapshot}){
 const C=useGameTheme();
 return <View style={s.stack}>{stages.filter(stage=>stage<=p.stage||p.orders.some(o=>o.stage===stage)).map(stage=><View key={stage} style={[s.stageCard,{borderColor:C.panelRaised}]}>
  <Text style={[typography.bodyStrong,{color:C.text}]}>{stageNames[stage]}</Text>
  {(['required','optional'] as const).map(kind=>{
   const orders=p.orders.filter(o=>o.stage===stage&&o.kind===kind);
   const completed=orders.filter(o=>o.donated===o.target).length;
   if(orders.length===0)return <Text key={kind} style={[typography.caption,{color:C.muted}]}>{kind==='required'?'Required':'Optional'} orders not supplied</Text>;
   return <View key={kind} style={s.stack}><Bar domain="social" label={kind==='required'?'Required orders':'Optional orders'} value={completed} max={orders.length}/>{orders.map(o=><View key={o.itemId} style={s.row}><Text style={[typography.caption,s.flex,{color:C.text}]}>{displayId(o.itemId)}</Text><Text style={[typography.caption,{color:C.muted,fontVariant:['tabular-nums']}]}>{fmt(o.donated)} / {fmt(o.target)}</Text></View>)}</View>;
  })}
 </View>)}<PartyVoteSummary snapshot={p} stage={2}/><PartyVoteSummary snapshot={p} stage={3}/><Text style={[typography.caption,{color:C.muted}]}>Optional orders do not block preparation. This snapshot cannot submit donations or ballots.</Text></View>;
}
function PartyRewardGuide({snapshot,rewards}:{snapshot?:PartyEventScreenSnapshot;rewards?:PartyRewardMobileV62|null}){
 const C=useGameTheme(),accent=gameplayAccentV2(C,'social');
 const index=snapshot?['standard','veteran','heroic'].indexOf(snapshot.difficulty):-1;
 return <View style={s.stack}>
  <Text style={[typography.bodyStrong,{color:C.text}]}>Adventure rewards</Text>
  <Text style={[typography.caption,{color:C.muted}]}>{rewards?'Recorded settlement · read-only':'Design catalog · no verified eligibility or balance'}</Text>
  {chestGuide.map((chest,i)=>{
   const receipt=rewards?.chests[i];
   const state=receipt?displayId(receipt.state):'Unverified';
   const chance=receipt?receipt.gearChancePercent+'%':index>=0?chest.odds[index]+'%':chest.odds[0]+'–'+chest.odds[2]+'%';
   return <View key={chest.kind} style={[s.stageCard,{borderColor:C.panelRaised}]}>
    <View style={s.row}><Text style={[typography.bodyStrong,s.flex,{color:C.text}]}>{chest.title}</Text><Text style={[typography.caption,{color:receipt?.state==='earned'?accent:C.muted}]}>{state}</Text></View>
    <Text style={[typography.caption,{color:C.muted}]}>{receipt?.unlockHint??chest.hint}</Text>
    <StatStripV2 domain="social" items={[{label:'Gear chance',value:chance},{label:'Party Sigils',value:String(chest.sigils)},{label:'Gold',value:String(chest.gold)}]}/>
    <Text style={[typography.caption,{color:C.muted}]}>Loot table: {chest.dust} Gem Dust · {chest.essence} Companion Essence</Text>
   </View>;
  })}
  <Text style={[typography.bodyStrong,{color:C.text}]}>Exclusive collections</Text>
  {rewards?rewards.sets.map(set=><View key={set.id} style={[s.stageCard,{borderColor:C.panelRaised}]}>
   <Bar domain="social" label={set.name} value={set.collected} max={set.size}/>
   {set.pieces.map(piece=><View key={piece.id} style={s.row}><Text style={[typography.caption,s.flex,{color:C.text}]}>{displayId(piece.slot)}</Text><Text style={[typography.caption,{color:piece.owned?accent:C.muted}]}>{piece.owned?'Collected':'Missing'}</Text></View>)}
   <Text style={[typography.caption,{color:C.muted}]}>{set.size===3?'2 / 3':'2'} equipped · set effect design pending EQ2 activation</Text>
  </View>):(snapshot?[snapshot.family]:(Object.keys(rewardSets) as Story[])).map(family=><View key={family} style={[s.stageCard,{borderColor:C.panelRaised}]}>
   <Text style={[typography.bodyStrong,{color:C.text}]}>{names[family]}</Text>
   <Text style={[typography.caption,{color:C.muted}]}>Equipment tiers: {partyGearFamilyTiers23(rewardFamily[family]).map(t=>'T'+t).join(' · ')}</Text>
   {rewardSets[family].map((set,i)=><Text key={set} style={[typography.caption,{color:C.text}]}>{set} · {i===0?3:2} pieces</Text>)}
   <Text style={[typography.caption,{color:C.muted}]}>Collection status unavailable</Text>
  </View>)}
  <Text style={[typography.caption,{color:C.text}]}>Party Sigils: {rewards?fmt(rewards.partySigilsBalance):'Unverified'} · Targeted exchange: 60 Sigils, once per event week.</Text>
  <Text style={[typography.caption,{color:C.muted}]}>Reward eligibility is confirmed after settlement. Open earned chests and use the Sigil exchange when the verified reward host becomes available.</Text>
 </View>;
}
function PartyProgressOverview23({snapshot:p}:{snapshot:PartyEventScreenSnapshot}){
 const C=useGameTheme(),v=p.progress23;
 const end=p.eventEndsAtMs,now=p.serverTimeMs;
 const utc=(ms:number)=>new Date(ms).toISOString().slice(0,16).replace('T',' ')+' UTC';
 const remaining=end!==undefined&&now!==undefined?Math.max(0,Math.ceil((end-now)/60000)):null;
 const timeLeft=remaining===null?null:Math.floor(remaining/1440)+'d '+Math.floor(remaining%1440/60)+'h '+remaining%60+'m';
 const requirements=v?[{label:'Required supplies',done:v.suppliesReady},{label:'Route decision',done:v.voteLocked},{label:'Stage objectives',done:v.missingObjectives===0}]:[];
 return <View style={[s.stageCard,{borderColor:C.panelRaised}]}>
  <Text accessibilityRole="header" style={[typography.bodyStrong,{color:C.text}]}>{p.status==='active'?'Preparation progress':'Finale processing'}</Text>
  {end!==undefined?<Text style={[typography.caption,{color:C.muted}]}>Preparation ends: {utc(end)}{p.status==='active'&&timeLeft?' · '+timeLeft+' at last update':''}</Text>:null}
  {!v?<Text style={[typography.caption,{color:C.muted}]}>Detailed progress unavailable. Refresh adventure to verify Event Points and saved loadouts.</Text>:<>
   <Bar domain="social" label="Party Event Points · stage target" value={v.totalPoints} max={v.stageTarget}/>
   <Bar domain="social" label="Your recurring EP · chest minimum" value={v.personalActivityPoints} max={15}/>
   <Text style={[typography.caption,{color:C.muted}]}>Personal recurring activity cap: {v.personalActivityPoints}/40 EP. Special objectives contribute separately.</Text>
   <Bar domain="social" label="Saved finale loadouts" value={v.savedLoadouts} max={p.rosterSize}/>
   <Text style={[typography.caption,{color:v.myLoadoutSaved?C.good:C.muted}]}>{v.myLoadoutSaved?'Your finale loadout is recorded.':'No verified finale loadout saved for you.'}</Text>
   {p.status==='active'?<>
    {requirements.map(x=><View key={x.label} style={s.row}><Text style={[typography.caption,s.flex,{color:C.text}]}>{x.label}</Text><Text style={[typography.caption,{color:x.done?C.good:C.muted}]}>{x.done?'Complete':'Outstanding'}</Text></View>)}
    <Text style={[typography.caption,{color:v.canAdvance?C.good:C.muted}]}>{v.canAdvance?'Stage ready for advancement.':p.stage===3?'Final readiness is checked after the deadline.':'Complete the outstanding stage requirements.'}</Text>
   </>:<>
    <Text style={[typography.caption,{color:C.text}]}>{p.status==='settled'?'Settlement recorded. Check Rewards.':v.certificateRecorded?'Terminal record available; reward settlement pending.':v.reserved?'Finale reserved; combat processing underway.':v.sourceClosed?'Contribution window sealed; reconciliation or readiness check pending.':'Preparation closed; awaiting contribution cutoff.'}</Text>
    {v.reserved?<><Bar domain="social" label="Recorded boss tiers cleared" value={v.clearedTiers} max={12}/><Text style={[typography.caption,{color:C.muted}]}>{v.recordedTiers} tier results recorded. These counts do not confirm rewards.</Text></>:null}
   </>}
  </>}
 </View>;
}
function PartySnapshot({snapshot:p,tab,rewards}:{snapshot:PartyEventScreenSnapshot;tab:Tab;rewards:PartyRewardMobileV62|null}){
 const C=useGameTheme();
 const status=p.status==='active'?'Active':p.status==='closed'?'Closed':'Settled';
 return <SectionV2 title={names[p.family]} domain="social" summary={status}>
  {tab==='overview'?<><Text style={[typography.caption,{color:C.muted}]}>{displayId(p.variation)}</Text><StatStripV2 domain="social" items={[{label:'Roster',value:String(p.rosterSize)},{label:'Difficulty',value:displayId(p.difficulty)},{label:'Stage',value:String(p.stage)+'/3'}]}/><PartyProgressOverview23 snapshot={p}/><PartyAdventureGuide snapshot={p}/><PartyStageTimeline snapshot={p}/></>:tab==='prepare'?<PartySupplies snapshot={p}/>:<PartyRewardGuide snapshot={p} rewards={rewards}/>}
 </SectionV2>;
}
const s=StyleSheet.create({root:{padding:spacing.md,gap:spacing.md},row:{flexDirection:'row',alignItems:'center',gap:spacing.sm},flex:{flex:1,minWidth:0},bar:{gap:spacing.xs},track:{height:8,borderRadius:4,overflow:'hidden'},stack:{gap:spacing.sm},stageCard:{gap:spacing.sm,padding:spacing.sm,borderRadius:8,borderWidth:1},detailRow:{flexDirection:'row',alignItems:'center',gap:spacing.sm,paddingVertical:spacing.sm,borderBottomWidth:1},detailValue:{flexShrink:1,maxWidth:'55%',textAlign:'right'}});
