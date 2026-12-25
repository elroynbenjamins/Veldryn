import {gameErrorText} from '../i18n/game-error-text';
import {useEffect,useMemo,useRef,useState} from 'react';
import {guildBankResourceName,guildBankResourceShortName,useGuildBankUiText} from '../i18n/guild-bank-ui';
import {useGameLanguage} from '../i18n/GameLanguageProvider';
import {Keyboard,Pressable,ScrollView,StyleSheet,Text,TextInput,View,useWindowDimensions} from 'react-native';
import {gameplayAccentV2} from '../theme/gameplay-identity-v2';
import {GameButton} from './GameButton';
import {FilterChipV2,ScreenTitleV2,SectionHeadingV2,StatStripV2,TabsV2} from './GameUiV2';
import {ItemIdentityV2} from './ItemIdentityV2';
import {GameModalHeader,GameModalSurface} from './GameModalSurface';
import {ResourceArtwork} from './ResourceArtwork';
import {GoldIcon} from './GoldIcon';
import {guildUpgradeComponentName} from '../theme/guild-upgrade-component-art';
import {gameAlert} from '../core/game-alerts';
import {useGameTheme} from '../theme/ThemeContext';
import type {GameState} from '../core/types';
import {radii,type ThemeColors} from '../theme/theme';
import type {GuildTokenShopSnapshot} from '../online/guild-token-shop';
import {loadOnlineGuildSkills,type GuildSkillsSnapshot} from '../online/guild-skills';
import {depositOnlineGuildBank,pendingGuildBankDeposit,discardPendingGuildBankDeposit,type PendingGuildBankDeposit} from '../online/guild-bank';

type Need={current:number;upcoming:number;skills:number};
type BankSection='inventory'|'needed'|'activity';
function projectNeeds(snapshot:GuildTokenShopSnapshot,skillSnapshot:GuildSkillsSnapshot|null){
 const needed=new Map<string,Need>();
 for(const template of snapshot.constructionTemplates){
  if(!template.enabled)continue; // Future content is not donatable until released.
  const progress=snapshot.construction.find(row=>row.templateId===template.id);
  if(progress?.completed)continue;
  const upcoming=template.guildLevel>snapshot.guildLevel;
  const requirements=[...(template.gold>0?[{resourceId:'gold',amount:template.gold}]:[]),
    ...template.materials.map(material=>({resourceId:material.materialKey,amount:material.amount}))];
  for(const req of requirements){
   const remainder=Math.max(0,req.amount-Math.max(0,progress?.resources[req.resourceId]??0));
   if(!remainder)continue;
   const before=needed.get(req.resourceId)??{current:0,upcoming:0,skills:0};
   needed.set(req.resourceId,{...before,[upcoming?'upcoming':'current']:before[upcoming?'upcoming':'current']+remainder});
  }
 }
 // Released Guild Skills' next-rank costs may be banked before points are earned.
 if(skillSnapshot&&skillSnapshot.guildLevel===snapshot.guildLevel){
  for(const node of skillSnapshot.nodes){
   if(!node.released||node.rank>=node.maxRank)continue;
   for(const cost of node.costs){
    if(cost.rank!==node.rank+1||cost.amount<=0)continue;
    const before=needed.get(cost.resourceId)??{current:0,upcoming:0,skills:0};
    needed.set(cost.resourceId,{...before,skills:before.skills+cost.amount});
   }
  }
 }
 return needed;
}
export function OnlineGuildBankPanel({snapshot,playerState,onReload,onRefreshInventory,focusResourceId,onFocusHandled,onOpenConstruction}:{
 snapshot:GuildTokenShopSnapshot;playerState?:GameState;onReload:()=>Promise<unknown>;onRefreshInventory?:()=>void|Promise<unknown>;
 focusResourceId?:string|null;onFocusHandled?:()=>void;onOpenConstruction?:()=>void;
}){
 const ui=useGuildBankUiText(),language=useGameLanguage(),C=useGameTheme(),s=useMemo(()=>styles(C),[C]),{height:windowHeight,width:windowWidth,fontScale}=useWindowDimensions();
  const resourceTitle=(id:string)=>{
   const english=id==='gold'?'Gold':guildUpgradeComponentName(id)??id.toLowerCase().replace(/_/g,' ').replace(/\b\w/g,letter=>letter.toUpperCase());
   return guildBankResourceName(language,id,english);
  };
 // Preserve readable touch targets when accessibility fonts are significantly enlarged.
 const accessibleGrid=windowWidth<430||fontScale>=1.25;
 const roomyGrid=windowWidth<350||fontScale>=1.55;
 const [selection,setSelection]=useState<string|null>(null),[quantity,setQuantity]=useState('1');
 const [view,setView]=useState<BankSection>('inventory'),[search,setSearch]=useState('');
 const [pending,setPending]=useState<PendingGuildBankDeposit|null>(null);
 const [confirming,setConfirming]=useState(false);
 const [skillSnapshot,setSkillSnapshot]=useState<GuildSkillsSnapshot|null>(null);
 const [skillLoading,setSkillLoading]=useState(true),[skillError,setSkillError]=useState(false);
 const [skillRefresh,setSkillRefresh]=useState(0);
 // The server owns the balance; local deductions keep the displayed stock
 // accurate until the next authoritative game-state refresh arrives.
 const [localDeductions,setLocalDeductions]=useState<Record<string,number>>({});
 useEffect(()=>{setLocalDeductions({})},[playerState?.inventory.stacks,playerState?.character?.gold]);
 useEffect(()=>{
  let active=true;setSkillLoading(true);setSkillError(false);
  void loadOnlineGuildSkills().then(value=>{
   if(active){setSkillSnapshot(value);setSkillError(!value);}
  }).catch(()=>{if(active){setSkillSnapshot(null);setSkillError(true)}})
   .finally(()=>{if(active)setSkillLoading(false)});
  return()=>{active=false};
 },[snapshot.guildLevel,skillRefresh]);
 const mounted=useRef(true),writeLock=useRef(false);
 useEffect(()=>{mounted.current=true;return()=>{mounted.current=false}},[]);
 const [busy,setBusy]=useState(false),[notice,setNotice]=useState(''),[error,setError]=useState('');
 useEffect(()=>{let active=true;void pendingGuildBankDeposit().then(value=>{if(active)setPending(value)}).catch(reason=>{if(active)setError(gameErrorText(language,reason,'Action failed. Please try again.'))});return()=>{active=false}},[]);
 const needs=useMemo(()=>projectNeeds(snapshot,skillSnapshot),[snapshot,skillSnapshot]);
 const stored=new Map((snapshot.bank?.balances??[]).map(row=>[row.resourceId,row.amount]));
 const balance=(id:string)=>stored.get(id)??0;
 // Published upcoming Construction may be pre-funded, just like released Skill ranks.
 const depositCapacity=(id:string)=>Math.max(0,(needs.get(id)?.current??0)+(needs.get(id)?.upcoming??0)+(needs.get(id)?.skills??0)-balance(id));
 const lockedIds=new Set((playerState as unknown as {settings?:{lockedItemIds?:string[]}}|undefined)?.settings?.lockedItemIds??[]);
 const ownedQuantity=(id:string)=>id==='gold'?Math.max(0,Math.floor(playerState?.character?.gold??0)):
  (playerState?.inventory.stacks??[]).filter(row=>row.itemId===id).reduce((sum,row)=>sum+Math.max(0,Math.floor(row.quantity)),0);
 const unlockedQuantity=(id:string):number|null=>{
  if(!playerState)return null;
  if(id==='gold')return ownedQuantity(id);
  if(lockedIds.has(id))return 0;
  return playerState.inventory.stacks.filter(row=>row.itemId===id&&!(row as typeof row&{locked?:boolean}).locked)
   .reduce((sum,row)=>sum+Math.max(0,Math.floor(row.quantity)),0);
 };
 const availableQuantity=(id:string)=>{const stock=unlockedQuantity(id);return stock===null?null:Math.max(0,stock-(localDeductions[id]??0));};
 const maxDeposit=(id:string)=>Math.max(0,Math.min(1000000,depositCapacity(id),availableQuantity(id)??1000000));
 // The Construction shortcut focuses this material once. Clearing the focus
 // prevents the sheet from reopening after a successful deposit or dismissal.
 useEffect(()=>{
  if(!focusResourceId)return;
  const capacity=maxDeposit(focusResourceId);
  if(capacity>0&&!pending&&!busy&&snapshot.bank!==null){
   setView('inventory');setSearch('');setSelection(focusResourceId);setQuantity(String(Math.min(10,capacity,1000000)));
  }
  onFocusHandled?.();
 // The focus is a one-shot navigation instruction, not a subscription to balances.
 // eslint-disable-next-line react-hooks/exhaustive-deps
 },[focusResourceId]);
 const ids=[...new Set([...needs.keys(),...stored.keys()])].sort((a,b)=>{
  const aNow=(needs.get(a)?.current??0)+(needs.get(a)?.skills??0)>0?0:1,bNow=(needs.get(b)?.current??0)+(needs.get(b)?.skills??0)>0?0:1;
  return aNow-bNow||Number(b==='gold')-Number(a==='gold')||a.localeCompare(b);
 });
 const visibleIds=ids.filter(id=>[resourceTitle(id),guildUpgradeComponentName(id)??''].some(name=>name.toLocaleLowerCase(language).includes(search.trim().toLocaleLowerCase(language))));
 const shortageNow=(id:string)=>Math.max(0,(needs.get(id)?.current??0)+(needs.get(id)?.skills??0)-balance(id));
 const shortageUpcoming=(id:string)=>Math.max(0,(needs.get(id)?.upcoming??0)-Math.max(0,balance(id)-(needs.get(id)?.current??0)-(needs.get(id)?.skills??0)));
 const currentIds=ids.filter(id=>(needs.get(id)?.current??0)+(needs.get(id)?.skills??0)>0);
 const upcomingIds=ids.filter(id=>(needs.get(id)?.upcoming??0)>0);
 const remainingTotal=ids.reduce((sum,id)=>sum+depositCapacity(id),0);
 const storedTypes=ids.filter(id=>balance(id)>0).length;
 const shortName=(id:string)=>guildBankResourceShortName(language,id,resourceTitle(id));
 const status=(id:string)=>shortageNow(id)>0?'Needed now':shortageUpcoming(id)>0?'Upcoming':'Covered';
 const compactQuantity=(value:number)=>value>=10000?(Math.round(value/100)/10).toLocaleString(language)+'k':value.toLocaleString(language);
 const activityTime=(iso:string)=>{
  const date=new Date(iso);
  if(!Number.isFinite(date.getTime()))return ui('Recent');
  return date.toLocaleDateString(language,{month:'short',day:'numeric'})+' · '+date.toLocaleTimeString(language,{hour:'2-digit',minute:'2-digit'});
 };
 const selected=selection&&ids.includes(selection)?selection:null;
 const amount=Number(quantity);
 const valid=!!selected&&Number.isSafeInteger(amount)&&amount>=1&&amount<=maxDeposit(selected);
 const close=()=>{if(!busy){Keyboard.dismiss();setConfirming(false);setSelection(null);setQuantity('1');}};
 const deposit=async(input:{resourceId:string;amount:number})=>{
  if(!mounted.current||writeLock.current)return;writeLock.current=true;setBusy(true);setError('');setNotice('');
  try{
   const response=await depositOnlineGuildBank(input);
   if(!mounted.current)return;
   setPending(null);setConfirming(false);setSelection(null);
   // A confirmed retry may report alreadyProcessed even when the original request
   // timed out, so update displayed local stock for either confirmed receipt.
   setLocalDeductions(previous=>({...previous,[input.resourceId]:(previous[input.resourceId]??0)+input.amount}));
   setNotice(response.alreadyProcessed?ui('Saved deposit confirmed. No additional resources were deducted.'):
    ui('{amount} {resource} deposited into the Guild Bank.',{amount:input.amount.toLocaleString(language),resource:resourceTitle(input.resourceId)}));
   try{await Promise.all([onReload(),Promise.resolve().then(()=>onRefreshInventory?.())]);if(mounted.current)setSkillRefresh(x=>x+1)}catch{if(mounted.current)setNotice(ui('Deposit confirmed. Bank refresh is unavailable; reopen the Bank to update balances.'));}
  }catch(reason){
   if(!mounted.current)return;
   setConfirming(false);setSelection(null);
   setError(gameErrorText(language,reason,'Unable to confirm Guild Bank deposit.'));
   try{const saved=await pendingGuildBankDeposit();if(mounted.current)setPending(saved)}catch{/* Keep original error. */}
  }finally{writeLock.current=false;if(mounted.current)setBusy(false)}
 };
 const confirmDeposit=()=>{
  if(!selected||!valid||pending||busy||snapshot.bank===null)return;
  Keyboard.dismiss();setConfirming(true);
 };
 const discard=()=>gameAlert.alert(ui('Discard saved deposit?'),
  ui('Only discard after checking the Guild Bank. If the original request was completed, donating again spends resources again.'),
  [{text:ui('Keep receipt'),style:'cancel'},{text:ui('Discard local retry'),style:'destructive',
   onPress:()=>{if(mounted.current&&!writeLock.current)void discardPendingGuildBankDeposit().then(()=>{if(mounted.current)setPending(null)}).catch(reason=>{if(mounted.current)setError(gameErrorText(language,reason,'Action failed. Please try again.'))})}}]);
 const choose=(id:string)=>{
  if(busy||pending||snapshot.bank===null)return;
  setConfirming(false);setSelection(id);setQuantity(String(Math.max(1,Math.min(10,maxDeposit(id)))));
 };
 const depositDisabled=busy||!!pending||snapshot.bank===null;
 const inventoryCard=(id:string)=>{
  const onHand=balance(id),remaining=depositCapacity(id),state=status(id),stock=availableQuantity(id);
  return <Pressable key={id} accessibilityRole="button"
   accessibilityLabel={ui('{resource}, {stored} in Guild Bank. {more} more can be donated.',{resource:resourceTitle(id),stored:onHand.toLocaleString(language),more:remaining.toLocaleString(language)})}
   accessibilityHint={ui("Opens material details and donation options")}
   disabled={depositDisabled} onPress={()=>choose(id)}
   style={({pressed})=>[s.bankSlot,accessibleGrid&&s.accessibleSlot,roomyGrid&&s.roomySlot,state==='Covered'&&s.fundedSlot,
    state==='Needed now'?s.nowSlot:state==='Upcoming'?s.futureSlot:null,pressed&&s.pressed]}>
   <View style={[s.statusDot,state==='Needed now'?s.nowDot:state==='Upcoming'?s.futureDot:s.fundedDot]}/>
   <View style={s.artFrame}>
    {id==='gold'?<GoldIcon size={39}/>:<ResourceArtwork itemId={id} size={39} framed={false}/>}
    <View style={s.stackCount}><Text numberOfLines={1} style={s.stackText}>{compactQuantity(onHand)}</Text></View>
   </View>
   <Text numberOfLines={2} style={s.slotName}>{shortName(id)}</Text>
   {stock!==null?<Text numberOfLines={1} style={s.slotOwned}>{ui('Owned: {count}',{count:compactQuantity(ownedQuantity(id))})}</Text>:null}
   <Text numberOfLines={1} style={[s.slotNeed,state==='Needed now'?s.nowText:state==='Upcoming'?s.futureText:null]}>
    {remaining>0?ui('+{count} needed',{count:compactQuantity(remaining)}):state==='Upcoming'
      ?ui('{count} needed later',{count:compactQuantity(shortageUpcoming(id))}):ui('✓ Covered')}
   </Text>
  </Pressable>;
 };
 const neededRow=(id:string,upcoming:boolean)=>{
  const shortage=upcoming?shortageUpcoming(id):shortageNow(id);
  return <View key={(upcoming?'later-':'now-')+id} style={s.neededRow}>
   <ItemIdentityV2 name={resourceTitle(id)} artwork={<View style={s.neededArt}>{id==='gold'?<GoldIcon size={34}/>:<ResourceArtwork itemId={id} size={34} framed={false}/>}</View>}
    details={[ui('{stored} stored · {more} more to deposit',{stored:balance(id).toLocaleString(language),more:shortage.toLocaleString(language)})+(!upcoming&&(needs.get(id)?.skills??0)>0?' · '+ui('Guild Skills'):'')]}>
    {playerState?<Text style={s.meta}>{ui('You own {count} · {available} available',{count:ownedQuantity(id).toLocaleString(language),available:(availableQuantity(id)??0).toLocaleString(language)})}</Text>:null}
   </ItemIdentityV2>
   {shortage>0?<GameButton compact tone="secondary" title={ui("Donate")} disabled={depositDisabled} onPress={()=>choose(id)}/>:
    <View style={s.inlineStatus}><View style={[s.dot,{backgroundColor:C.good}]}/><Text style={[s.meta,s.nowText]}>{ui('In bank')}</Text></View>}
  </View>;
 };
 const canDonateSelected=!!selected&&!depositDisabled&&maxDeposit(selected)>0;
 const maxAmount=selected?maxDeposit(selected):0;
 return <View style={s.root}>
  <ScreenTitleV2 title={ui("Guild Bank")} domain="social" summary={ui('Deposit only · Construction & Guild Skills')}/>
  <View style={s.statsGap}><StatStripV2 domain="quests" items={[
   {label:ui('Stored materials'),value:snapshot.bank?storedTypes+' '+ui('types'):'—'},
   {label:ui('Still to deposit'),value:snapshot.bank?remainingTotal.toLocaleString(language)+' '+ui('units'):'—'},
   {label:ui('Needed now'),value:snapshot.bank?currentIds.length.toLocaleString(language):'—'},
  ]}/></View>
  <View style={s.fundingGuide}>
   <Text style={s.guideTitle}>{ui('How Guild funding works')}</Text>
   <Text style={s.help}>{ui('1. Deposit your resources here into shared Guild storage.')}</Text>
   <Text style={s.help}>{ui('2. Allocate Bank resources to Construction or Guild Skills. Deposits cannot be withdrawn.')}</Text>
   {view!=='needed'&&currentIds.length>0?<GameButton compact tone="secondary"
    title={ui('See {count} materials needed now',{count:currentIds.length})} onPress={()=>setView('needed')}/>:null}
  </View>
  {snapshot.bank===null?<View style={[s.banner,{borderLeftColor:C.warning}]}><Text accessibilityRole="alert" style={s.bannerText}>{ui('Bank balances are unavailable. Donations are paused until a refresh succeeds.')}</Text><GameButton compact tone="secondary" title={ui("Retry")} loading={busy} disabled={busy} onPress={()=>void onReload()}/></View>:null}
  {skillLoading?<Text style={s.meta}>{ui('Checking released Guild Skill requirements…')}</Text>:null}
  {skillError?<View style={s.actions}>
   <Text accessibilityRole="alert" style={[s.warning,s.flex]}>{ui('Guild Skill requirements could not load. Construction deposits remain available.')}</Text>
   <GameButton compact tone="secondary" title={ui("Retry")} onPress={()=>setSkillRefresh(v=>v+1)}/>
  </View>:null}
  {!!error&&<View style={[s.banner,{borderLeftColor:C.bad}]}><Text accessibilityRole="alert" style={s.bannerText}>{error}</Text></View>}
  {!!notice&&<View style={[s.banner,{borderLeftColor:C.good}]}><Text accessibilityLiveRegion="polite" style={s.bannerText}>{notice}</Text></View>}
  {pending?<View style={s.pending}>
   <Text style={s.name}>{ui('Deposit needs confirmation')}</Text>
   <Text style={s.help}>{ui('{amount} {resource} · Retry the saved receipt. Do not create a second donation.',{amount:pending.amount.toLocaleString(language),resource:resourceTitle(pending.resourceId)})}</Text>
   <View style={s.actions}>
    <GameButton compact title={ui("Retry saved deposit")} disabled={busy} loading={busy} onPress={()=>deposit(pending)}/>
    <GameButton compact tone="secondary" title={ui("Discard local retry")} disabled={busy} onPress={discard}/>
   </View>
  </View>:null}
  <View style={s.tabsGap}><TabsV2<BankSection> domain="social" options={[{id:'inventory',label:ui('Inventory')},{id:'needed',label:ui('Needed')},{id:'activity',label:ui('Activity')}]}
   active={view} onChange={id=>{setView(id);setNotice('')}}/></View>
  {view==='inventory'?<View style={s.section}>
   <SectionHeadingV2 domain="social" summary={ui('Tap to inspect')}>{ui('Guild materials')}</SectionHeadingV2>
   <TextInput value={search} onChangeText={setSearch} placeholder={ui("Search materials")}
    placeholderTextColor={C.muted} accessibilityLabel={ui("Search Guild Bank materials")}
    autoCorrect={false} returnKeyType="search" style={s.search}/>
   <View style={s.bankGrid}>{visibleIds.map(inventoryCard)}</View>
   {!visibleIds.length?<View style={s.empty}><Text style={s.name}>{ui('No matching materials')}</Text>
    <Text style={s.help}>{ui('Try a different search. Only published upgrade materials are accepted.')}</Text></View>:null}
   <Text style={s.footerHelp}>{ui('Only materials required by published Construction or released Guild Skills can be deposited. Donations cannot be withdrawn.')}</Text>
   <GameButton compact tone="secondary" title={ui("View materials needed")} onPress={()=>{setView('needed');setNotice('')}}/>
  </View>:null}
  {view==='needed'?<View style={s.section}>
   <SectionHeadingV2 domain="social" summary={ui('{count} needed now',{count:currentIds.length})}>{ui('Guild supply requirements')}</SectionHeadingV2>
   <GameButton compact tone="secondary" title={ui(skillLoading?'Refreshing Guild Skill needs…':'Refresh requirements')} disabled={skillLoading}
    onPress={()=>{setSkillRefresh(v=>v+1);void onReload()}}/>
   <View style={s.group}><SectionHeadingV2 domain="quests">{ui('Needed now')}</SectionHeadingV2></View>
   {currentIds.length?currentIds.map(id=>neededRow(id,false)):
    <Text style={s.help}>{ui('No current construction or released Guild Skill requirements need more materials.')}</Text>}
   <View style={s.group}><SectionHeadingV2 domain="quests">{ui('Upcoming')}</SectionHeadingV2></View>
   {upcomingIds.length?upcomingIds.map(id=>neededRow(id,true)):
    <Text style={s.help}>{ui('No upcoming published material requirements.')}</Text>}
   <View style={s.constructionCard}>
    <SectionHeadingV2 domain="social">{ui('Guild Construction')}</SectionHeadingV2>
    <Text style={s.help}>{ui('Use stored resources to fund specific Hall, Forge, Library, Treasury, War Room or Lodge upgrades.')}</Text>
    {onOpenConstruction?<GameButton compact tone="secondary" title={ui("Open Construction")} onPress={onOpenConstruction}/>:null}
   </View>
  </View>:null}
  {view==='activity'?<View style={s.section}>
   <SectionHeadingV2 domain="social" summary={ui('Shared ledger')}>{ui('Recent guild activity')}</SectionHeadingV2>
   {snapshot.bank?.activity.length?snapshot.bank.activity.slice(0,20).map((item,index)=><View key={item.createdAt+'-'+item.resourceId+'-'+index} style={s.activityRow}>
    <ItemIdentityV2 name={item.kind==='deposit'&&!item.mine&&item.actorName?ui('{name} donated',{name:item.actorName}):ui(item.kind==='project_reward'?'Guild Project reward':item.kind==='deposit'?(item.mine?'You donated':'Member donated'):item.kind==='skill_upgrade'?'Spent on Guild Skill':'Allocated to construction')}
     artwork={<View style={s.neededArt}>{item.resourceId==='gold'?<GoldIcon size={30}/>:<ResourceArtwork itemId={item.resourceId} size={30} framed={false}/>}</View>}
     details={[resourceTitle(item.resourceId)+' · '+activityTime(item.createdAt),
      // Project claims arrive merged per project; spends name the officer who made them.
      ...(item.kind==='project_reward'&&(item.memberCount??0)>1?[ui('{count} members claimed',{count:item.memberCount??0})]
       :item.kind!=='deposit'&&item.actorName?[item.mine?ui('You'):item.actorName]:[])]}/>
    <Text style={[s.activityAmount,{color:item.kind==='deposit'||item.kind==='project_reward'?C.good:C.muted}]}>
     {item.kind==='deposit'||item.kind==='project_reward'?'+':'−'}{item.amount.toLocaleString(language)}
    </Text>
   </View>):<View style={s.empty}><Text style={s.name}>{ui('No recorded activity yet')}</Text>
    <Text style={s.help}>{ui('Deposits and project allocations will appear here after they are confirmed.')}</Text></View>}
  </View>:null}
  <GameModalSurface visible={!!selected} presentation="sheet" surfaceStyle={{maxHeight:windowHeight*.86}}
   dismissOnBackdrop={!busy} onClose={close}>
   <GameModalHeader domain="social" eyebrow={ui(confirming?"CONFIRM DONATION":"GUILD BANK · DONATE")} title={confirming?ui("Donate to Guild Bank?"):selected?resourceTitle(selected):ui("Guild Bank")}
    closeDisabled={busy} onClose={close}/>
   {selected?(confirming?<View style={s.confirmBody}>
    <View style={s.modalSummary}>
     <View style={s.modalArt}>{selected==='gold'?<GoldIcon size={56}/>:<ResourceArtwork itemId={selected} size={56} framed={false}/>}</View>
     <View style={s.flex}><Text style={s.name}>{resourceTitle(selected)}</Text>
      <Text style={s.help}>{ui('{amount} from your inventory into the shared Guild Bank',{amount:amount.toLocaleString(language)})}</Text>
      <Text style={s.meta}>{ui('{count} currently stored',{count:balance(selected).toLocaleString(language)})}</Text>
     </View>
    </View>
    <View style={s.warningCard}><Text style={s.help}>{ui('This donation is permanent and cannot be withdrawn. Guild Construction or Guild Skills can spend it separately.')}</Text></View>
    <View style={s.actions}>
     <View style={s.flex}><GameButton tone="secondary" title={ui("Back")} disabled={busy} onPress={()=>setConfirming(false)}/></View>
     <View style={s.flex}><GameButton title={ui("Confirm donation")} disabled={!valid||depositDisabled} loading={busy}
      onPress={()=>void deposit({resourceId:selected,amount})}/></View>
    </View>
   </View>:<ScrollView keyboardShouldPersistTaps="handled" showsVerticalScrollIndicator={false}
    showsHorizontalScrollIndicator={false} contentContainerStyle={s.modalBody}>
    <View style={s.modalSummary}>
     <View style={s.modalArt}>{selected==='gold'?<GoldIcon size={56}/>:<ResourceArtwork itemId={selected} size={56} framed={false}/>}</View>
     <View style={s.flex}><Text style={s.name}>{resourceTitle(selected)}</Text>
      <Text style={s.help}>{ui('{count} stored in the shared Bank',{count:balance(selected).toLocaleString(language)})}</Text>
      <Text style={s.meta}>{ui('Only published Construction and released Skill materials can be deposited')}</Text>
     </View>
    </View>
    <StatStripV2 domain="quests" items={[
     {label:ui('Guild owns'),value:balance(selected).toLocaleString(language)},
     {label:ui('You own'),value:playerState?ownedQuantity(selected).toLocaleString(language):'—'},
     {label:ui('Can donate'),value:maxAmount.toLocaleString(language)},
    ]}/>
    <Text style={s.name}>{ui('Donation amount')}</Text>
    <TextInput value={quantity} onChangeText={setQuantity} selectTextOnFocus keyboardType="number-pad"
     maxLength={7} accessibilityLabel={ui("Guild Bank donation amount")} style={s.input}
     editable={canDonateSelected}/>
    <View accessibilityLabel={ui('Donate quantity {amount}',{amount:quantity})} style={s.presetRow}>{[1,10,'Half' as const,'Max' as const].map(preset=>{const value=String(preset==='Max'?maxAmount:preset==='Half'?Math.max(1,Math.floor(maxAmount/2)):Math.min(maxAmount,preset));return <FilterChipV2 key={preset} domain="quests"
     label={typeof preset==='number'?String(preset):ui(preset)} selected={quantity===value} disabled={!canDonateSelected} onPress={()=>setQuantity(value)}/>;})}</View>
    {playerState?<Text style={s.meta}>{ui('Available unlocked: {count}',{count:(availableQuantity(selected)??0).toLocaleString(language)})}</Text>:null}
    {maxAmount<=0?<Text style={s.warning}>{depositCapacity(selected)>0?ui('No unlocked stock available to donate.'):ui('The Guild Bank has enough for current requirements. Upcoming construction unlocks at its required Guild Level.')}</Text>:
     !valid?<Text style={s.warning}>{ui('Enter a whole number between 1 and {max}.',{max:maxAmount.toLocaleString(language)})}</Text>:
     <Text style={s.meta}>{ui('Up to {max} can be donated now. The server rechecks your inventory and Guild requirements.',{max:maxAmount.toLocaleString(language)})}</Text>}
    <View style={s.warningCard}><Text style={s.help}>{ui('Deposits are permanent. Only Guild systems may allocate these supplies; members cannot withdraw or transfer them.')}</Text></View>
    <View style={s.actions}><View style={s.flex}><GameButton tone="secondary" title={ui("Cancel")} disabled={busy} onPress={close}/></View>
     <View style={s.flex}><GameButton title={ui("Review donation")} disabled={!valid||depositDisabled} loading={busy} onPress={confirmDeposit}/></View></View>
   </ScrollView>):null}
  </GameModalSurface>
 </View>;
}
function styles(C:ThemeColors){const social=gameplayAccentV2(C,'social'),quest=gameplayAccentV2(C,'quests');return StyleSheet.create({
 root:{minWidth:0},flex:{flex:1,minWidth:0},
 statsGap:{marginTop:10},tabsGap:{marginTop:16},group:{marginTop:8},
 banner:{marginTop:10,paddingVertical:10,paddingHorizontal:12,borderLeftWidth:3,borderRadius:12,backgroundColor:C.panelRaised},bannerText:{fontSize:13,lineHeight:18,color:C.text},
 inlineStatus:{flexDirection:'row',alignItems:'center',gap:6},dot:{width:7,height:7,borderRadius:4},
 help:{fontSize:12,lineHeight:18,color:C.muted},
 meta:{fontSize:11,lineHeight:16,color:C.muted},
 warning:{fontSize:12,lineHeight:18,color:C.warning,marginTop:6},
 name:{fontSize:13,lineHeight:18,fontWeight:'800',color:C.text},
 fundingGuide:{gap:4,marginTop:12,paddingVertical:12,paddingHorizontal:14,borderLeftWidth:3,borderLeftColor:social,borderRadius:12,backgroundColor:C.panelRaised},
 guideTitle:{fontSize:13,fontWeight:'800',color:social,marginBottom:2},
 section:{gap:10,marginTop:12},
 pressed:{opacity:.75},
 search:{minHeight:44,borderWidth:1,borderColor:C.lineStrong,borderRadius:radii.sm,backgroundColor:C.inputBg,color:C.text,paddingHorizontal:12,fontSize:13},
 bankGrid:{flexDirection:'row',flexWrap:'wrap',columnGap:6,rowGap:7},
 bankSlot:{width:'23%',flexGrow:1,maxWidth:'24%',minWidth:0,minHeight:124,gap:4,paddingHorizontal:4,paddingTop:12,paddingBottom:8,alignItems:'center',justifyContent:'space-between',position:'relative',borderWidth:1.5,borderColor:'transparent',borderRadius:14,backgroundColor:C.panel},
 accessibleSlot:{width:'31%',maxWidth:'32%',minHeight:119},roomySlot:{width:'47%',maxWidth:'49%',minHeight:134},
 fundedSlot:{opacity:.72},nowSlot:{borderColor:quest,backgroundColor:C.panelRaised},futureSlot:{},
 statusDot:{position:'absolute',width:7,height:7,borderRadius:4,right:7,top:7},
 nowDot:{backgroundColor:C.good},futureDot:{backgroundColor:social},fundedDot:{backgroundColor:C.muted},
 artFrame:{width:49,height:45,alignItems:'center',justifyContent:'center'},
 stackCount:{position:'absolute',right:-4,bottom:-1,backgroundColor:C.bg,borderRadius:6,minWidth:20,maxWidth:51,paddingHorizontal:4,alignItems:'center'},
 stackText:{fontSize:11,fontWeight:'800',color:quest,fontVariant:['tabular-nums']},
 slotName:{fontSize:11,lineHeight:13,color:C.text,textAlign:'center',fontWeight:'700',minHeight:26},
 slotOwned:{fontSize:11,lineHeight:14,color:C.muted,textAlign:'center',fontWeight:'600'},
 slotNeed:{fontSize:10,lineHeight:13,color:C.muted,textAlign:'center',fontWeight:'700'},
 nowText:{color:quest},futureText:{color:social},
 footerHelp:{fontSize:11,lineHeight:16,color:C.muted},
 neededRow:{flexDirection:'row',alignItems:'center',gap:10,borderBottomWidth:StyleSheet.hairlineWidth,borderBottomColor:C.line,paddingVertical:8,minHeight:58},
 neededArt:{width:38,height:38,alignItems:'center',justifyContent:'center'},
 constructionCard:{gap:10,padding:12,borderRadius:14,backgroundColor:C.panel,marginTop:12},
 activityRow:{flexDirection:'row',gap:8,paddingVertical:9,alignItems:'center',borderBottomWidth:StyleSheet.hairlineWidth,borderBottomColor:C.line},
 activityAmount:{fontSize:14,fontWeight:'800',fontVariant:['tabular-nums']},
 empty:{padding:12,borderRadius:12,backgroundColor:C.panel,gap:5},
 pending:{gap:8,padding:12,borderLeftWidth:3,borderLeftColor:C.warning,borderRadius:12,backgroundColor:C.panelRaised,marginTop:12},
 actions:{flexDirection:'row',gap:8,alignItems:'center',flexWrap:'wrap'},
 modalBody:{paddingTop:8,paddingBottom:18,gap:11},
 confirmBody:{paddingTop:8,paddingBottom:20,gap:14},
 modalSummary:{flexDirection:'row',alignItems:'center',gap:11,borderRadius:12,backgroundColor:C.panel2,padding:12},
 modalArt:{width:59,height:59,alignItems:'center',justifyContent:'center'},
 input:{minHeight:48,borderWidth:1,borderColor:C.lineStrong,borderRadius:radii.sm,color:C.text,backgroundColor:C.inputBg,paddingHorizontal:12,fontSize:17},
 presetRow:{flexDirection:'row',flexWrap:'wrap',gap:8},
 warningCard:{borderLeftWidth:3,borderLeftColor:C.warning,paddingVertical:10,paddingHorizontal:12,backgroundColor:C.panelRaised,borderRadius:12},
 });}
