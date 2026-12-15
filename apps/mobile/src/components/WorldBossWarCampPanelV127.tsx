/** Point-mode War Camp interface. Controlled server read model + command
 * callback; the preview below uses only isolated sample state.
 * No live route or local inventory mutation is authorized by this component. */
import {useMemo,useRef,useState} from 'react';
import {Image,Pressable,StyleSheet,Text,TextInput,View} from 'react-native';
import {useGameTheme} from '../theme/ThemeContext';
import type {ThemeColors} from '../theme/theme';
import {resourceIconSource} from '../theme/resource-assets';
import {WorldBossPremiumShopPanelV129,WorldBossContributionBoardV129,type PremiumShopViewV129,type PremiumBuyCommandV129,type PremiumBuyResultV129} from './WorldBossRewardsPanelsV129';
import {WORLD_BOSS_PREMIUM_SETS_V124} from '../../../../backend/src/server/combat/v2/world-boss-premium-catalog-v129';
import {itemDef} from '../content/items';
import {WORLD_BOSS_PRESENTATION,type WorldBossPresentationId} from '../core/world-boss-presentation';
import {CONTRIBUTION_TRACKS_V121,PERSONAL_DONATION_MILESTONES_V121,campGoalsForPopulationV121,campResourcesV121,campTierV121,
 personalDonationPremiumV121,personalDonationSigilsV121,quoteCampContributionV121,campPersonalCatchupAvailableV148,campCanAcceptDonationV148,type CampGoalsV121,type CampCountsV121,type CampResourceV121}
 from '../../../../backend/src/server/combat/v2/world-boss-contribution-policy-v121';
type Track=(typeof CONTRIBUTION_TRACKS_V121)[number];
type Quote=ReturnType<typeof quoteCampContributionV121>;
type Phase='preparation'|'raid'|'cooldown'|'upcoming'|'expired';
export interface WorldBossCampViewV127{
 readonly eventId:string;readonly bossId:WorldBossPresentationId;readonly phase:Phase;
 readonly startsAtMs:number;readonly battleStartsAtMs:number;readonly endsAtMs:number;readonly shopClosesAtMs:number;
 readonly goals:CampGoalsV121;readonly counts:CampCountsV121;readonly personalPoints:number;readonly contributors:number;
 readonly premiumBalance:number;readonly sigilBalance:number;
 readonly inventory:Readonly<Record<string,number>>;readonly canDonate:boolean;
 readonly resources:Readonly<Record<Track,readonly CampResourceV121[]>>;
}
export type WorldBossCampDonationV127={eventId:string;requestId:string;track:Track;itemId:string;quantity:number};
export type WorldBossCampDonationResultV127={acceptedQuantity:number;personalPointsAdded:number;premiumAwarded:number;sigilsAwarded:number};
const TRACKS:Record<Track,{name:string;glyph:string;description:string}>={
 fortifications:{name:'Fortifications',glyph:'▣',description:'Protect every party from boss damage.'},
 fieldProvisions:{name:'Field Provisions',glyph:'✚',description:'Strengthen every party’s health and healing.'},
 siegecraft:{name:'Siegecraft',glyph:'⚒',description:'Break Guard and exploit weak points.'},
};
const ROMAN=['—','I','II','III','IV','V'];
const fmt=(n:number)=>Math.round(n).toLocaleString();
const name=(id:string)=>{try{return itemDef(id).name;}catch{return id.toLowerCase().replace(/_/g,' ').replace(/\b\w/g,c=>c.toUpperCase());}};
const bonus=(track:Track,tier:number)=>track==='fortifications'?(tier?'−'+tier*3+'% boss damage':'No boss damage reduction'):
 track==='fieldProvisions'?(tier?'+'+tier*3+'% max HP'+(tier===5?' · +10% healing':''):'No health bonus'):
 (tier?'+'+tier*5+'% Guard damage'+(tier===5?' · +10% weak-point damage':''):'No Guard bonus');
function countdown(ms:number){
 const minutes=Math.max(0,Math.ceil(ms/60000)),days=Math.floor(minutes/1440),hours=Math.floor(minutes%1440/60),mins=minutes%60;
 return (days?days+'d ':'')+(hours||days?hours+'h ':'')+mins+'m';
}
export function WorldBossWarCampPanelV127({view,nowMs,onDonate}:{view:WorldBossCampViewV127;nowMs:number;
 onDonate:(command:WorldBossCampDonationV127)=>Promise<WorldBossCampDonationResultV127>}){
 const C=useGameTheme(),s=useMemo(()=>styles(C),[C]);
 const [track,setTrack]=useState<Track>('fortifications'),[item,setItem]=useState<string|null>(null),[quantity,setQuantity]=useState('100');
 const [busy,setBusy]=useState(false),[notice,setNotice]=useState(''),[confirm,setConfirm]=useState<string|null>(null);
 const pending=useRef<WorldBossCampDonationV127|null>(null),lock=useRef(false),sequence=useRef(0);
 const boss=WORLD_BOSS_PRESENTATION[view.bossId],colors={fortifications:C.info,fieldProvisions:C.good,siegecraft:C.warning};
 const resources=view.resources[track],selected=resources.find(r=>r.itemId===item)??resources.find(r=>(view.inventory[r.itemId]??0)>0)??resources[0];
 const owned=selected?view.inventory[selected.itemId]??0:0,cap=Math.min(1000000,owned);
 const requested=/^\d+$/.test(quantity)?Number(quantity):0;
 const personalCatchup=campPersonalCatchupAvailableV148(view.counts,view.goals,view.personalPoints);
 let quote:Quote|null=null;
 if(selected&&view.canDonate&&view.phase==='preparation'&&requested>0&&requested<=cap){
  try{quote=quoteCampContributionV121({bossId:view.bossId,track,itemId:selected.itemId,quantity:requested,goals:view.goals,
   communityPoints:view.counts[track],personalPoints:view.personalPoints,personalCatchup});}catch{/* incomplete/closed quote */}
 }
 const enabled=!!quote&&!busy;
 // A refresh can change quantity or the split of personal and community
 // credit. A stale confirmation must not authorize the newly quoted terms.
 const quoteKey=quote?JSON.stringify([view.eventId,track,quote.itemId,quote.acceptedQuantity,quote.personalPointsAdded,quote.communityPointsAdded,quote.premiumAwards,quote.sigilAwards]):null;
 const confirmed=quoteKey!==null&&confirm===quoteKey;
 const premium=personalDonationPremiumV121(view.personalPoints),sigils=personalDonationSigilsV121(view.personalPoints);
 const nextPersonal=PERSONAL_DONATION_MILESTONES_V121.find(m=>m.points>view.personalPoints);
 const change=()=>{setConfirm(null);setNotice('');};
 const selectTrack=(id:Track)=>{if(lock.current||pending.current)return;setTrack(id);setItem(null);change();};
 const choose=(id:string)=>{if(lock.current||pending.current)return;setItem(id);change();};
 const setQty=(value:string)=>{if(lock.current||pending.current)return;setQuantity(value.replace(/[^0-9]/g,'').slice(0,7));change();};
 const send=async()=>{
  if(lock.current||(!pending.current&&!quote))return;
  if(!pending.current&&!confirmed){setConfirm(quoteKey);return;}
  const command=pending.current??{eventId:view.eventId,requestId:'camp:'+Date.now()+':'+(++sequence.current)+':'+Math.random().toString(36).slice(2,12),track,itemId:selected!.itemId,quantity:quote!.acceptedQuantity};
  pending.current=command;lock.current=true;setBusy(true);setConfirm(null);setNotice('');
  try{
   const r=await onDonate(command);
   pending.current=null;
   setNotice('Donated '+fmt(r.acceptedQuantity)+' · +'+fmt(r.personalPointsAdded)+' points'+(r.premiumAwarded?' · +'+r.premiumAwarded+' Premium':'')+(r.sigilsAwarded?' · +'+r.sigilsAwarded+' Sigils':''));
  }catch{setNotice('Donation not confirmed. Retry the same request to check its outcome.');}
  finally{lock.current=false;setBusy(false);}
 };
 const progress=(value:number,color:string,label:string)=><View style={s.bar} accessibilityRole="progressbar" accessibilityLabel={label} accessibilityValue={{min:0,max:100,now:Math.round(Math.max(0,Math.min(1,value))*100)}}><View style={[s.fill,{backgroundColor:color,width:`${Math.max(0,Math.min(1,value))*100}%`}]}/></View>;
 const button=(label:string,action:()=>void,disabled=false,secondary=false)=><Pressable accessibilityRole="button" disabled={disabled} accessibilityState={{disabled}} onPress={action} style={[s.button,secondary&&s.secondary,disabled&&s.disabled]}><Text style={[s.buttonText,secondary&&{color:C.text}]}>{label}</Text></Pressable>;
 const deadline=view.phase==='preparation'?view.battleStartsAtMs:view.phase==='raid'?view.endsAtMs:view.phase==='upcoming'?view.startsAtMs:view.shopClosesAtMs;
 const phaseLabel=view.phase==='preparation'?'Preparation':view.phase==='raid'?'Battle active':view.phase==='cooldown'?'Recovery':view.phase==='upcoming'?'Upcoming':'Event ended';
 return <View style={s.card}>
  <View style={s.hero}>
   <View style={s.row}><Text style={s.kicker}>WORLD BOSS · {boss.region.toUpperCase()}</Text><View style={s.tag}><Text style={s.tagText}>{phaseLabel}</Text></View></View>
   <Text accessibilityRole="header" style={s.title}>{boss.name}</Text><Text style={s.caption}>{boss.motif}</Text>
   <View style={s.timeline}>{['5d Preparation','2d Battle','7d Recovery'].map((label,i)=><View key={label} style={[s.timelineStep,(i===0&&view.phase==='preparation'||i===1&&view.phase==='raid'||i===2&&view.phase==='cooldown')&&{backgroundColor:C.selection,borderColor:C.selectionLine}]}><Text style={s.small}>{label}</Text></View>)}</View>
   <Text style={s.timer}>{view.phase==='preparation'?'Awakens in ':view.phase==='raid'?'Battle ends in ':view.phase==='upcoming'?'Preparation starts in ':view.phase==='cooldown'?'Next cycle in ':''}{view.phase==='expired'?'Cycle complete':countdown(deadline-nowMs)}</Text>
  </View>
  <View style={s.wallets}>
   <View style={s.stat}><Text style={s.caption}>Premium Currency</Text><Text style={[s.number,{color:C.special}]}>{fmt(view.premiumBalance)}</Text></View>
   <View style={s.stat}><Text style={s.caption}>World Boss Sigils</Text><Text style={[s.number,{color:C.accent}]}>{fmt(view.sigilBalance)}</Text></View>
  </View>
  <View style={s.row}><Text accessibilityRole="header" style={s.heading}>Realm War Camp</Text><Text style={s.small}>{fmt(view.contributors)} contributors</Text></View>
  <Text style={s.small}>Every donation strengthens the entire realm. Milestones lock when battle begins.</Text>
  {CONTRIBUTION_TRACKS_V121.map(t=>{
   const tier=campTierV121(view.counts[t],view.goals),next=tier<5?view.goals[tier]:view.goals[4],color=colors[t];
   return <Pressable key={t} accessibilityRole="button" accessibilityState={{selected:track===t,disabled:busy||!!pending.current}} disabled={busy||!!pending.current} onPress={()=>selectTrack(t)} style={[s.trackCard,track===t&&{borderColor:color}]}>
    <View style={s.row}><Text style={[s.trackTitle,{color}]}>{TRACKS[t].glyph}  {TRACKS[t].name}</Text><Text style={s.value}>Tier {ROMAN[tier]} / V</Text></View>
    {progress(view.counts[t]/view.goals[4],color,TRACKS[t].name+' total progress')}
    <View style={s.milestones}>{view.goals.map((goal,i)=><View key={goal} style={[s.marker,i<tier&&{backgroundColor:color,borderColor:color}]}><Text style={[s.markerText,i<tier&&{color:C.bg}]}>{ROMAN[i+1]}</Text></View>)}</View>
    <View style={s.row}><Text style={s.small}>{fmt(view.counts[t])} / {fmt(next)} pts</Text><Text style={[s.small,{color}]}>{bonus(t,tier)}</Text></View>
    {tier<5?<Text style={s.small}>Next: {bonus(t,tier+1)} · {fmt(next-view.counts[t])} pts needed</Text>:<Text style={[s.small,{color:C.good}]}>Maximum milestone reached</Text>}
   </Pressable>;
  })}
  <View style={s.panel}>
   <View style={s.row}><Text accessibilityRole="header" style={s.heading}>Your contribution</Text><Text style={s.number}>{fmt(view.personalPoints)} pts</Text></View>
   {progress(view.personalPoints/5000,C.special,'Personal reward progress')}
   <View style={s.wallets}><Text style={[s.value,{color:C.special}]}>{premium} / 25 Premium</Text><Text style={[s.value,{color:C.accent}]}>{sigils} / 10 Sigils</Text></View>
   {PERSONAL_DONATION_MILESTONES_V121.map((m,i)=><View key={m.points} style={s.rewardRow}>
    <Text style={[s.value,{color:view.personalPoints>=m.points?C.good:C.muted}]}>{view.personalPoints>=m.points?'✓':'◇'}  {fmt(m.points)} pts</Text>
    <Text style={[s.small,{color:C.special}]}>+5 Premium</Text>{i<2?<Text style={[s.small,{color:C.accent}]}>+5 Sigils</Text>:<Text style={s.small}>—</Text>}
   </View>)}
   <Text style={s.small}>{nextPersonal?fmt(nextPersonal.points-view.personalPoints)+' points to your next reward.':(view.canDonate?'All personal rewards earned. You can still help the realm.':'All personal rewards earned.')}</Text>
  </View>
  <View style={s.panel}>
   <Text accessibilityRole="header" style={s.heading}>Donate resources · {TRACKS[track].name}</Text><Text style={s.small}>{TRACKS[track].description}</Text>
   {personalCatchup&&view.phase==='preparation'?<Text style={[s.small,{color:C.good}]}>The realm is fully prepared. You can still finish your personal rewards; these donations do not increase community bonuses.</Text>:null}
   {!view.canDonate||view.phase!=='preparation'?<Text style={[s.value,{color:C.warning}]}>Donations are closed.</Text>:null}
   <View style={s.resources}>{resources.map(r=>{
    const amount=view.inventory[r.itemId]??0,art=resourceIconSource(r.itemId),active=selected?.itemId===r.itemId;
    return <Pressable key={r.itemId} disabled={busy||!!pending.current} accessibilityRole="button" accessibilityState={{selected:active}} onPress={()=>choose(r.itemId)} style={[s.resource,active&&{borderColor:colors[track],backgroundColor:C.selection},amount===0&&{opacity:.55}]}>
     {art?<Image source={art} style={s.icon} resizeMode="contain"/>:<View style={s.iconFallback}><Text style={s.small}>◇</Text></View>}
     <View style={s.flex}><Text style={s.value} numberOfLines={1}>{name(r.itemId)}</Text><Text style={s.small}>{fmt(amount)} owned · {r.points} pts each</Text></View>
    </Pressable>;
   })}</View>
   {selected?<><Text style={s.caption}>Quantity · {fmt(owned)} available</Text>
    <TextInput value={quantity} onChangeText={setQty} editable={!busy&&!pending.current} keyboardType="number-pad" accessibilityLabel="Donation quantity" style={s.input}/>
    <View style={s.quick}>{[10,100,1000,cap].map((n,i)=><Pressable key={i} accessibilityRole="button" disabled={busy||!!pending.current||n<1} onPress={()=>setQty(String(Math.min(n,cap)))} style={s.quickChip}><Text style={s.value}>{i===3?'Max':fmt(n)}</Text></Pressable>)}</View>
    {quote?<View style={s.quote}><Text style={s.value}>{fmt(quote.acceptedQuantity)} × {name(selected.itemId)}</Text><Text style={[s.number,{color:colors[track]}]}>+{fmt(quote.personalPointsAdded)} points</Text>
     <Text style={s.small}>{fmt(quote.communityPointsAdded)} community points · {fmt(quote.personalPointsAdded)} personal points</Text>
     {quote.acceptedQuantity<requested?<Text style={s.small}>{personalCatchup?'Only the quantity needed for your final personal reward will be accepted.':'Only the remaining track capacity will be accepted.'}</Text>:null}
     {quote.premiumAwards.length?<Text style={[s.value,{color:C.special}]}>+{quote.premiumAwards.length*5} Premium Currency</Text>:null}
     {quote.sigilAwards.length?<Text style={[s.value,{color:C.accent}]}>+{quote.sigilAwards.length*5} World Boss Sigils</Text>:null}
    </View>:<Text style={s.small}>Select an owned resource and enter an available quantity.</Text>}
    {confirmed?<Text style={[s.small,{color:C.warning}]}>Confirm donation? Resources are consumed permanently. The server may accept fewer items if capacity or remaining personal rewards change.</Text>:null}
    {button(busy?'Submitting…':pending.current?'Retry donation':confirmed?'Confirm donation':'Review donation',()=>void send(),busy||(!pending.current&&!enabled))}
    {confirm?button('Cancel',()=>setConfirm(null),busy,true):null}
   </>:null}
   {notice?<Text accessibilityLiveRegion="polite" style={s.small}>{notice}</Text>:null}
  </View>
 </View>;
}
const DAY=86400000;
function makePreview(bossId:WorldBossPresentationId):WorldBossCampViewV127{
 const startsAtMs=Date.UTC(2026,0,5),resources=Object.fromEntries(CONTRIBUTION_TRACKS_V121.map(t=>[t,campResourcesV121(bossId,t)])) as WorldBossCampViewV127['resources'];
 const inventory=Object.fromEntries(Object.values(resources).flatMap(rows=>rows.map((r,i)=>[r.itemId,1600+i*125])));
 return {eventId:'preview-'+bossId,bossId,phase:'preparation',startsAtMs,battleStartsAtMs:startsAtMs+5*DAY,endsAtMs:startsAtMs+7*DAY,shopClosesAtMs:startsAtMs+14*DAY,
  goals:campGoalsForPopulationV121(100),counts:{fortifications:24700,fieldProvisions:48000,siegecraft:9300},personalPoints:0,contributors:48,
  premiumBalance:225,sigilBalance:60,inventory,resources,canDonate:true};
}
export function WorldBossWarCampPreviewV127(){
 const C=useGameTheme(),s=useMemo(()=>styles(C),[C]);
 const [view,setView]=useState(()=>makePreview('hollowroot'));
 const [tab,setTab]=useState<'camp'|'premium'|'rankings'>('camp');
 const [ownedIds,setOwnedIds]=useState<readonly string[]>([]);
 const ownedRef=useRef<readonly string[]>([]),purchases=useRef(new Map<string,PremiumBuyResultV129>());
 const stateRef=useRef(view);stateRef.current=view;
 const receipts=useRef(new Map<string,WorldBossCampDonationResultV127>());
 const reset=(bossId:WorldBossPresentationId)=>{receipts.current.clear();purchases.current.clear();ownedRef.current=[];setOwnedIds([]);setView(makePreview(bossId));};
 const donate=async(cmd:WorldBossCampDonationV127)=>{
  const prior=receipts.current.get(cmd.requestId);if(prior)return prior;
  const v=stateRef.current;
  if(cmd.eventId!==v.eventId||!v.canDonate||(v.inventory[cmd.itemId]??0)<cmd.quantity)throw Error('preview_donation_unavailable');
  const q=quoteCampContributionV121({bossId:v.bossId,track:cmd.track,itemId:cmd.itemId,quantity:cmd.quantity,goals:v.goals,communityPoints:v.counts[cmd.track],personalPoints:v.personalPoints,
   personalCatchup:campPersonalCatchupAvailableV148(v.counts,v.goals,v.personalPoints)});
  const result={acceptedQuantity:q.acceptedQuantity,personalPointsAdded:q.personalPointsAdded,premiumAwarded:q.premiumAwards.length*5,sigilsAwarded:q.sigilAwards.length*5};
  const next={...v,counts:{...v.counts,[cmd.track]:q.communityPoints},personalPoints:q.personalPoints,contributors:v.contributors+(v.personalPoints===0?1:0),
   inventory:{...v.inventory,[cmd.itemId]:v.inventory[cmd.itemId]-q.acceptedQuantity},premiumBalance:v.premiumBalance+result.premiumAwarded,sigilBalance:v.sigilBalance+result.sigilsAwarded};
  next.canDonate=campCanAcceptDonationV148(next.counts,next.goals,next.personalPoints);
  receipts.current.set(cmd.requestId,result);stateRef.current=next;setView(next);return result;
 };
 const shop:PremiumShopViewV129={currency:'premium_currency',balance:view.premiumBalance,sets:WORLD_BOSS_PREMIUM_SETS_V124.map(set=>{
  const ids=set.pieces.filter(p=>ownedIds.includes(p.id)).map(p=>p.id);
  return {...set,ownedIds:ids,ownedPieces:ids.length,status:ids.length===set.pieces.length?'owned':view.premiumBalance<set.price?'insufficient_premium':'available'};
 })};
 const buy=async(cmd:PremiumBuyCommandV129)=>{
  const prior=purchases.current.get(cmd.requestId);if(prior){if(prior.setId!==cmd.setId)throw Error('request_reused');return prior;}
  const v=stateRef.current,set=WORLD_BOSS_PREMIUM_SETS_V124.find(x=>x.id===cmd.setId);
  if(!set||v.premiumBalance<set.price||set.pieces.every(p=>ownedRef.current.includes(p.id)))throw Error('preview_purchase_unavailable');
  const grantedIds=set.pieces.filter(p=>!ownedRef.current.includes(p.id)).map(p=>p.id),balanceAfter=v.premiumBalance-set.price;
  const result={setId:set.id,premiumSpent:set.price,balanceAfter,grantedIds};
  purchases.current.set(cmd.requestId,result);ownedRef.current=[...ownedRef.current,...grantedIds];setOwnedIds(ownedRef.current);
  const next={...v,premiumBalance:balanceAfter};stateRef.current=next;setView(next);return result;
 };
 // Illustrative 48 realm donors, with totals bounded by the initial camp
 // progress. Viewer rank reacts to real sample donation points.
 const rows=Array.from({length:48},(_,i)=>({displayName:['Aster Scout','Ironwood Keeper','Dune Ranger','Frost Sentinel'][i%4]+' '+(i+1),points:Math.max(100,3000-i*58),isViewer:false}));
 if(view.personalPoints>0)rows.push({displayName:'You',points:view.personalPoints,isViewer:true});
 const sorted=rows.sort((a,b)=>b.points-a.points).map((row,i)=>({...row,rank:i+1}));
 const viewer=sorted.find(r=>r.isViewer);
 if(!__DEV__)return null;
 return <View style={s.card}>
  <Text style={s.kicker}>2.2 PREPARATION & REWARDS PREVIEW · SAMPLE DATA ONLY</Text>
  <View style={s.quick}>{(['hollowroot','sunscar','frostmarch'] as const).map(id=><Pressable key={id} accessibilityRole="button" accessibilityState={{selected:view.bossId===id}} onPress={()=>reset(id)} style={[s.quickChip,view.bossId===id&&{borderColor:C.accent}]}><Text style={s.value}>{WORLD_BOSS_PRESENTATION[id].name}</Text></Pressable>)}</View>
  <View style={s.quick}>{(['camp','premium','rankings'] as const).map(id=><Pressable key={id} accessibilityRole="tab" accessibilityState={{selected:tab===id}} onPress={()=>setTab(id)} style={[s.quickChip,tab===id&&{borderColor:C.accent}]}><Text style={s.value}>{id==='camp'?'War Camp':id==='premium'?'Cosmetics':'Rankings'}</Text></Pressable>)}</View>
  {tab==='camp'?<WorldBossWarCampPanelV127 key={view.eventId} view={view} nowMs={view.startsAtMs+2*DAY+5*3600000} onDonate={donate}/>:tab==='premium'?<WorldBossPremiumShopPanelV129 key={view.eventId} view={shop} onBuy={buy} preview/>:<WorldBossContributionBoardV129 board={{eventId:view.eventId,totalContributors:rows.length,top:sorted.slice(0,10),viewer:viewer?{rank:viewer.rank,points:viewer.points}:null}}/>}
  <Text style={s.small}>Separate from recorded combat below. No resources, currency or progress are saved.</Text>
 </View>;
}
const styles=(C:ThemeColors)=>StyleSheet.create({
 card:{backgroundColor:C.panel,borderWidth:1,borderColor:C.line,borderRadius:14,padding:10,gap:10},
 hero:{backgroundColor:C.stage,borderWidth:1,borderColor:C.lineStrong,borderRadius:12,padding:14,gap:8},
 row:{flexDirection:'row',alignItems:'center',justifyContent:'space-between',gap:6,flexWrap:'wrap'},
 kicker:{color:C.accent,fontSize:10,fontWeight:'800',letterSpacing:.6},
 title:{color:C.text,fontSize:27,fontWeight:'800'},caption:{color:C.muted,fontSize:11,fontWeight:'600'},
 tag:{backgroundColor:C.selection,borderRadius:7,paddingHorizontal:7,paddingVertical:4},tagText:{color:C.good,fontSize:11,fontWeight:'700'},
 timeline:{flexDirection:'row',gap:5},timelineStep:{flex:1,borderWidth:1,borderColor:C.line,borderRadius:6,padding:5,alignItems:'center'},
 timer:{color:C.accent,fontWeight:'800',fontSize:14},wallets:{flexDirection:'row',gap:8,justifyContent:'space-between'},
 stat:{flex:1,backgroundColor:C.panel2,padding:10,borderRadius:9,gap:4},number:{color:C.text,fontSize:19,fontWeight:'800',fontVariant:['tabular-nums']},
 heading:{color:C.text,fontSize:16,fontWeight:'800'},small:{color:C.muted,fontSize:12,lineHeight:17},value:{color:C.text,fontSize:13,fontWeight:'700'},
 trackCard:{borderWidth:1,borderColor:C.line,borderRadius:10,padding:10,gap:6,backgroundColor:C.panel2},
 trackTitle:{fontSize:14,fontWeight:'800'},bar:{height:8,borderRadius:5,overflow:'hidden',backgroundColor:C.stage},fill:{height:8,borderRadius:5},
 milestones:{flexDirection:'row',justifyContent:'space-between',gap:4},marker:{borderWidth:1,borderColor:C.lineStrong,borderRadius:5,paddingHorizontal:8,paddingVertical:3},markerText:{fontSize:11,fontWeight:'800',color:C.muted},
 panel:{backgroundColor:C.panel2,borderRadius:10,padding:10,gap:9},rewardRow:{flexDirection:'row',alignItems:'center',justifyContent:'space-between',gap:4},
 resources:{flexDirection:'row',flexWrap:'wrap',gap:6},resource:{flexGrow:1,flexBasis:'47%',maxWidth:'49%',minHeight:49,borderWidth:1,borderColor:C.line,borderRadius:8,padding:6,flexDirection:'row',alignItems:'center',gap:6},
 icon:{width:30,height:30},iconFallback:{width:30,height:30,alignItems:'center',justifyContent:'center',backgroundColor:C.stage,borderRadius:6},flex:{flex:1},
 input:{minHeight:44,color:C.text,backgroundColor:C.inputBg,borderColor:C.lineStrong,borderWidth:1,borderRadius:8,paddingHorizontal:10,fontSize:17,fontWeight:'700'},
 quick:{flexDirection:'row',gap:5,flexWrap:'wrap'},quickChip:{flexGrow:1,minHeight:44,alignItems:'center',justifyContent:'center',paddingHorizontal:6,borderWidth:1,borderColor:C.lineStrong,borderRadius:8},
 quote:{backgroundColor:C.stage,borderRadius:8,padding:9,gap:4},
 button:{minHeight:48,alignItems:'center',justifyContent:'center',borderRadius:9,borderWidth:1,borderColor:C.primaryButtonBorder,backgroundColor:C.primaryButton},
 buttonText:{color:C.primaryButtonText,fontSize:14,fontWeight:'800'},secondary:{backgroundColor:C.secondaryButton,borderColor:C.line},disabled:{opacity:.5},
});
