import {gameErrorText} from '../i18n/game-error-text';
import {useEffect,useMemo,useRef,useState} from 'react';
import {guildBankResourceName,guildBankResourceShortName,useGuildBankUiText} from '../i18n/guild-bank-ui';
import {useGameLanguage} from '../i18n/GameLanguageProvider';
import {Keyboard,Pressable,ScrollView,StyleSheet,Text,TextInput,View,useWindowDimensions} from 'react-native';
import {gameplayAccentV2} from '../theme/gameplay-identity-v2';
import {GameButton} from './GameButton';
import {ScreenTitleV2,SectionHeadingV2,TabsV2} from './GameUiV2';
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
type BankSection='materials'|'activity';
type MaterialFilter='needed'|'all'|'upcoming'|'covered';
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
 const [view,setView]=useState<BankSection>('materials'),[filter,setFilter]=useState<MaterialFilter>('needed');
 const [filterOpen,setFilterOpen]=useState(false),[infoOpen,setInfoOpen]=useState(false);
 const [pending,setPending]=useState<PendingGuildBankDeposit|null>(null);
 const scope=JSON.stringify([playerState?.account.longTermAccountScopeId,playerState?.character?.id]);
 const scopeRef=useRef(scope);scopeRef.current=scope;
 const [checkedScope,setCheckedScope]=useState<string|null>(null),[receiptRetry,setReceiptRetry]=useState(0);
 const receiptChecked=checkedScope===scope;
 const [refreshRequired,setRefreshRequired]=useState(false);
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
 useEffect(()=>{let active=true;setCheckedScope(null);setPending(null);setSelection(null);setError('');setRefreshRequired(false);void pendingGuildBankDeposit().then(value=>{if(active){setPending(value);setCheckedScope(scope)}}).catch(reason=>{if(active){setCheckedScope(null);setError(gameErrorText(language,reason,'Action failed. Please try again.'))}});return()=>{active=false}},[receiptRetry,scope]);
 const needs=useMemo(()=>projectNeeds(snapshot,skillSnapshot),[snapshot,skillSnapshot]);
 const stored=new Map((snapshot.bank?.balances??[]).map(row=>[row.resourceId,row.amount]));
 const balance=(id:string)=>stored.get(id)??0;
 // Published upcoming Construction may be pre-funded, just like released Skill ranks.
 const depositCapacity=(id:string)=>Math.max(0,(needs.get(id)?.current??0)+(needs.get(id)?.upcoming??0)+(needs.get(id)?.skills??0)-balance(id));
 const lockedIds=new Set((playerState as unknown as {settings?:{lockedItemIds?:string[]}}|undefined)?.settings?.lockedItemIds??[]);
 const ownedQuantity=(id:string)=>id==='gold'?Math.max(0,Math.floor(playerState?.character?.gold??0)):
  (playerState?.inventory.stacks??[]).filter(row=>row.itemId===id).reduce((sum,row)=>sum+Math.max(0,Math.floor(row.quantity)),0);
 const unlockedQuantity=(id:string):number|null=>{
  if(!playerState?.character)return null;
  if(id==='gold')return ownedQuantity(id);
  if(lockedIds.has(id))return 0;
  return playerState.inventory.stacks.filter(row=>row.itemId===id&&!(row as typeof row&{locked?:boolean}).locked)
   .reduce((sum,row)=>sum+Math.max(0,Math.floor(row.quantity)),0);
 };
 const availableQuantity=(id:string)=>{const stock=unlockedQuantity(id);return stock===null?null:Math.max(0,stock-(localDeductions[id]??0));};
 const maxDeposit=(id:string)=>Math.max(0,Math.min(1000000,depositCapacity(id),availableQuantity(id)??0));
 // The Construction shortcut focuses this material once. Clearing the focus
 // prevents the sheet from reopening after a successful deposit or dismissal.
 useEffect(()=>{
  if(!focusResourceId||!receiptChecked||skillLoading)return;
  const capacity=maxDeposit(focusResourceId);
  if(capacity>0&&!pending&&!busy&&!refreshRequired&&snapshot.bank!==null){
   setView('materials');setSelection(focusResourceId);setQuantity(String(Math.min(10,capacity,1000000)));
  }
  onFocusHandled?.();
 // The focus is a one-shot navigation instruction, not a subscription to balances.
 // eslint-disable-next-line react-hooks/exhaustive-deps
 },[focusResourceId,receiptChecked,skillLoading]);
 const ids=[...new Set([...needs.keys(),...stored.keys()])].sort((a,b)=>{
  const aNow=(needs.get(a)?.current??0)+(needs.get(a)?.skills??0)>0?0:1,bNow=(needs.get(b)?.current??0)+(needs.get(b)?.skills??0)>0?0:1;
  return aNow-bNow||Number(b==='gold')-Number(a==='gold')||a.localeCompare(b);
 });
  const shortageNow=(id:string)=>Math.max(0,(needs.get(id)?.current??0)+(needs.get(id)?.skills??0)-balance(id));
 const shortageUpcoming=(id:string)=>Math.max(0,(needs.get(id)?.upcoming??0)-Math.max(0,balance(id)-(needs.get(id)?.current??0)-(needs.get(id)?.skills??0)));
 const materialIds=ids.filter(id=>id!=='gold');
 const currentIds=materialIds.filter(id=>shortageNow(id)>0);
 const upcomingIds=materialIds.filter(id=>shortageUpcoming(id)>0);
 const coveredIds=materialIds.filter(id=>depositCapacity(id)===0);
 const filters:Array<{id:MaterialFilter;label:ReturnType<typeof ui>;items:string[]}>= [
  {id:'needed',label:ui('Needed now'),items:currentIds},{id:'all',label:ui('All materials'),items:materialIds},
  {id:'upcoming',label:ui('Upcoming'),items:upcomingIds},{id:'covered',label:ui('Covered'),items:coveredIds}];
 const activeFilter=filters.find(option=>option.id===filter)!;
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
 const close=()=>{if(!writeLock.current){Keyboard.dismiss();setSelection(null);setQuantity('1');setError('');}};
 const deposit=async(input:{resourceId:string;amount:number})=>{
  if(!mounted.current||writeLock.current||!receiptChecked||!onRefreshInventory||(!pending&&(input.amount>maxDeposit(input.resourceId)||snapshot.bank===null||refreshRequired)))return;
  if(pending&&(pending.resourceId!==input.resourceId||pending.amount!==input.amount))return;
  const current=()=>mounted.current&&scopeRef.current===scope;
  writeLock.current=true;setBusy(true);setError('');setNotice('');
  try{
   const response=await depositOnlineGuildBank(input);
   if(!current())return;
   setPending(null);setSelection(null);
   // A confirmed retry may report alreadyProcessed even when the original request
   // timed out, so update displayed local stock for either confirmed receipt.
   setLocalDeductions(previous=>({...previous,[input.resourceId]:(previous[input.resourceId]??0)+input.amount}));
   setNotice(response.alreadyProcessed?ui('Saved deposit confirmed. No additional resources were deducted.'):
    ui('{amount} {resource} deposited into the Guild Bank.',{amount:input.amount.toLocaleString(language),resource:resourceTitle(input.resourceId)}));
   try{const results=await Promise.all([onReload(),Promise.resolve().then(()=>onRefreshInventory?.())]);if(results.some(value=>value===false))throw Error('Refresh failed');if(current())setSkillRefresh(x=>x+1)}catch{if(current()){setRefreshRequired(true);setNotice(ui('Deposit confirmed. Bank refresh is unavailable; reopen the Bank to update balances.'));}}
  }catch(reason){
   if(!current())return;
   setError(gameErrorText(language,reason,'Unable to confirm Guild Bank deposit.'));
   try{const saved=await pendingGuildBankDeposit();if(current()){setPending(saved);setCheckedScope(scope);}}catch{if(current())setCheckedScope(null)}
  }finally{writeLock.current=false;if(mounted.current)setBusy(false)}
 };
 const discard=()=>gameAlert.alert(ui('Discard saved deposit?'),
  ui('Only discard after checking the Guild Bank. If the original request was completed, donating again spends resources again.'),
  [{text:ui('Keep receipt'),style:'cancel'},{text:ui('Discard local retry'),style:'destructive',
   onPress:()=>{if(mounted.current&&!writeLock.current)void discardPendingGuildBankDeposit().then(()=>{if(mounted.current)setPending(null)}).catch(reason=>{if(mounted.current)setError(gameErrorText(language,reason,'Action failed. Please try again.'))})}}]);
 const choose=(id:string)=>{
  if(busy||pending||!receiptChecked||refreshRequired||snapshot.bank===null)return;
  setError('');setSelection(id);setQuantity(String(Math.max(1,Math.min(10,maxDeposit(id)))));
 };
 const depositDisabled=busy||!onRefreshInventory||!!pending||!receiptChecked||refreshRequired||snapshot.bank===null;
 const art=(id:string,size:number)=>id==='gold'?<GoldIcon size={size}/>:<ResourceArtwork itemId={id} size={size} framed={false}/>;
 const inventoryCard=(id:string)=>{
  const state=status(id);
  return <Pressable key={id} accessibilityRole="button"
   accessibilityLabel={ui('{resource}, {stored} in Guild Bank. {more} more can be donated.',{resource:resourceTitle(id),stored:balance(id).toLocaleString(language),more:maxDeposit(id).toLocaleString(language)})}
   disabled={depositDisabled} onPress={()=>choose(id)}
   style={({pressed})=>[s.bankSlot,accessibleGrid&&s.accessibleSlot,roomyGrid&&s.roomySlot,pressed&&s.pressed]}>
   <View style={s.cardTop}>{art(id,38)}<Text style={s.stackText}>{balance(id).toLocaleString(language)}</Text></View>
   <Text style={s.slotName}>{shortName(id)}</Text>
   <Text style={[s.slotNeed,state==='Needed now'?s.nowText:state==='Upcoming'?s.futureText:null]}>
    {state==='Needed now'?ui('+{count} needed',{count:compactQuantity(shortageNow(id))}):state==='Upcoming'?ui('{count} needed later',{count:compactQuantity(shortageUpcoming(id))}):ui('✓ Covered')}
   </Text>
  </Pressable>;
 };
 const neededRow=(id:string,upcoming:boolean)=>{
  const shortage=upcoming?shortageUpcoming(id):shortageNow(id),canDonate=maxDeposit(id)>0;
  return <View key={id} style={[s.neededRow,roomyGrid&&s.wrapRow]}>
   <ItemIdentityV2 name={resourceTitle(id)} artwork={<View style={s.neededArt}>{art(id,34)}</View>}
     details={[ui('{stored} stored · {more} more to deposit',{stored:balance(id).toLocaleString(language),more:shortage.toLocaleString(language)})]}>
    {!canDonate&&shortage>0?<Text style={s.meta}>{ui('No unlocked stock available to donate.')}</Text>:null}
   </ItemIdentityV2>
   {canDonate?<GameButton compact tone="secondary" title={ui("Donate")} disabled={depositDisabled} onPress={()=>choose(id)}/>:null}
  </View>;
 };
 const maxAmount=selected?maxDeposit(selected):0,available=selected?availableQuantity(selected):null;
 const canDonateSelected=!!selected&&!depositDisabled&&maxAmount>0;
 const ledger=snapshot.bank?.activity.slice(0,20)??[];
 const day=(iso:string)=>{const d=new Date(iso);return Number.isFinite(d.getTime())?d.toLocaleDateString(language,{year:'numeric',month:'short',day:'numeric'}):ui('Recent');};
 return <View style={s.root}>
  <View style={s.headingRow}><View style={s.flex}><ScreenTitleV2 title={ui("Guild Bank")} domain="social"/></View>
   <Pressable accessibilityRole="button" accessibilityLabel={ui('How Guild funding works')} onPress={()=>setInfoOpen(true)} style={s.infoButton}><Text style={s.infoText}>i</Text></Pressable></View>
  {snapshot.bank===null?<View style={s.banner}><Text accessibilityRole="alert" style={s.bannerText}>{ui('Bank balances are unavailable. Donations are paused until a refresh succeeds.')}</Text><GameButton compact tone="secondary" title={ui("Retry")} disabled={busy} onPress={()=>onReload()}/></View>:null}
  {skillLoading?<Text style={s.meta}>{ui('Checking released Guild Skill requirements…')}</Text>:null}
  {skillError?<View style={s.actions}><Text accessibilityRole="alert" style={[s.warning,s.flex]}>{ui('Guild Skill requirements could not load. Construction deposits remain available.')}</Text><GameButton compact tone="secondary" title={ui("Retry")} onPress={()=>setSkillRefresh(v=>v+1)}/></View>:null}
  {!!error&&!selected?<Text accessibilityRole="alert" style={s.warning}>{error}</Text>:null}
  { !!notice?<Text accessibilityLiveRegion="polite" style={s.help}>{notice}</Text>:null}
  {refreshRequired?<GameButton compact title={ui('Retry')} disabled={busy} onPress={()=>{if(writeLock.current)return;writeLock.current=true;setBusy(true);void Promise.all([onReload(),Promise.resolve().then(()=>onRefreshInventory?.())]).then(results=>{if(mounted.current&&scopeRef.current===scope&&!results.some(value=>value===false)){setRefreshRequired(false);setNotice('');setSkillRefresh(v=>v+1)}}).catch(()=>{}).finally(()=>{writeLock.current=false;if(mounted.current)setBusy(false)})}}/>:null}
  {!receiptChecked&&!pending&&error?<GameButton compact tone="secondary" title={ui("Retry")} disabled={busy} onPress={()=>setReceiptRetry(v=>v+1)}/>:null}
  {pending?<View style={s.pending}>
   <Text style={s.name}>{ui('Deposit needs confirmation')}</Text>
   <Text style={s.help}>{ui('{amount} {resource} · Retry the saved receipt. Do not create a second donation.',{amount:pending.amount.toLocaleString(language),resource:resourceTitle(pending.resourceId)})}</Text>
   <View style={s.actions}><GameButton compact title={ui("Retry saved deposit")} disabled={busy} loading={busy} onPress={()=>void deposit(pending)}/>
    <GameButton compact tone="secondary" title={ui("Discard local retry")} disabled={busy} onPress={discard}/></View>
  </View>:null}
  <TabsV2<BankSection> domain="social" options={[{id:'materials',label:ui('Materials')},{id:'activity',label:ui('Activity')}]} active={view} onChange={setView}/>
  {view==='materials'?<View style={s.section}>
   {ids.includes('gold')?<View style={s.goldRow}><ItemIdentityV2 name={resourceTitle('gold')} artwork={art('gold',36)}
     details={[snapshot.bank?balance('gold').toLocaleString(language):'—', ...(snapshot.bank&&shortageNow('gold')>0?[ui('+{count} needed',{count:shortageNow('gold').toLocaleString(language)})]:snapshot.bank&&shortageUpcoming('gold')>0?[ui('{count} needed later',{count:shortageUpcoming('gold').toLocaleString(language)})]:[])]}/>
    {maxDeposit('gold')>0?<GameButton compact tone="secondary" title={ui('Donate')} disabled={depositDisabled} onPress={()=>choose('gold')}/>:null}</View>:null}
   <Pressable accessibilityRole="button" accessibilityLabel={ui('Material filter')} onPress={()=>setFilterOpen(true)} style={s.filterRow}>
    <Text style={s.name}>{activeFilter.label} · {(snapshot.bank?activeFilter.items.length.toLocaleString(language):'—')}</Text><Text style={s.help}>⌄</Text>
   </Pressable>
   {!snapshot.bank?null:filter==='all'||filter==='covered'?<View style={s.bankGrid}>{activeFilter.items.map(inventoryCard)}</View>:activeFilter.items.map(id=>neededRow(id,filter==='upcoming'))}
   {snapshot.bank&&activeFilter.items.length===0?<Text style={s.help}>{ui('No matching materials')}</Text>:null}
  </View>:null}
  {view==='activity'?<View style={s.section}>
   {ledger.length?ledger.map((item,index)=><View key={item.createdAt+'-'+item.resourceId+'-'+index}>
    {(index===0||day(ledger[index-1].createdAt)!==day(item.createdAt))?<Text style={s.dateHeading}>{day(item.createdAt)}</Text>:null}
    <View style={s.activityRow}><ItemIdentityV2 name={item.kind==='deposit'&&!item.mine&&item.actorName?ui('{name} donated',{name:item.actorName}):ui(item.kind==='project_reward'?'Guild Project reward':item.kind==='deposit'?(item.mine?'You donated':'Member donated'):item.kind==='skill_upgrade'?'Spent on Guild Skill':'Allocated to construction')}
     artwork={art(item.resourceId,30)} details={[resourceTitle(item.resourceId)+' · '+activityTime(item.createdAt).split(' · ').slice(-1)[0],
     ...(item.kind==='project_reward'&&(item.memberCount??0)>1?[ui('{count} members claimed',{count:item.memberCount??0})]:item.kind!=='deposit'&&item.actorName?[item.mine?ui('You'):item.actorName]:[])]}/>
     <Text style={[s.activityAmount,{color:item.kind==='deposit'||item.kind==='project_reward'?C.good:C.muted}]}>{item.kind==='deposit'||item.kind==='project_reward'?'+':'−'}{item.amount.toLocaleString(language)}</Text></View></View>)
    :<Text style={s.help}>{ui('No recorded activity yet')}</Text>}
  </View>:null}
  <GameModalSurface visible={filterOpen} presentation="dialog" surfaceStyle={{maxHeight:windowHeight*.86}} reduceMotion={playerState?.settings.reduceMotion} onClose={()=>setFilterOpen(false)}>
   <GameModalHeader domain="social" title={ui('Material filter')} onClose={()=>setFilterOpen(false)}/>
   <ScrollView contentContainerStyle={s.modalBody} showsVerticalScrollIndicator={false} showsHorizontalScrollIndicator={false}>{filters.map(option=><Pressable key={option.id} accessibilityRole="button" accessibilityState={{selected:filter===option.id}} onPress={()=>{setFilter(option.id);setFilterOpen(false)}} style={[s.filterRow,filter===option.id&&s.selectedFilter]}><Text style={s.name}>{option.label}</Text><Text style={s.help}>{snapshot.bank?option.items.length.toLocaleString(language):'—'}</Text></Pressable>)}</ScrollView>
  </GameModalSurface>
  <GameModalSurface visible={infoOpen} presentation="dialog" reduceMotion={playerState?.settings.reduceMotion} onClose={()=>setInfoOpen(false)}>
   <GameModalHeader domain="social" title={ui('How Guild funding works')} onClose={()=>setInfoOpen(false)}/>
   <ScrollView contentContainerStyle={s.modalBody} showsVerticalScrollIndicator={false} showsHorizontalScrollIndicator={false}><Text style={s.help}>{ui('Only materials required by published Construction or released Guild Skills can be deposited. Donations cannot be withdrawn.')}</Text>
    <Text style={s.help}>{ui('Construction and released Guild Skills draw from the same Bank. Donate supplies first; spending is done in the relevant Guild screen.')}</Text>
    {onOpenConstruction?<GameButton tone="secondary" title={ui('Open Construction')} onPress={()=>{setInfoOpen(false);onOpenConstruction()}}/>:null}</ScrollView>
  </GameModalSurface>
  <GameModalSurface visible={!!selected} presentation="dialog" reduceMotion={playerState?.settings.reduceMotion} surfaceStyle={{maxHeight:windowHeight*.86}} dismissOnBackdrop={!busy} onClose={close}>
   <GameModalHeader domain="social" title={selected?resourceTitle(selected):ui('Guild Bank')} closeDisabled={busy} onClose={close}/>
   {selected?<ScrollView keyboardShouldPersistTaps="handled" showsVerticalScrollIndicator={false} contentContainerStyle={s.modalBody} showsHorizontalScrollIndicator={false}>
    <View style={s.modalSummary}>{art(selected,48)}<View style={s.flex}><Text style={s.name}>{resourceTitle(selected)}</Text><Text style={s.help}>{ui('Can donate')}: {maxAmount.toLocaleString(language)}</Text></View></View>
    {!!error?<Text accessibilityRole="alert" style={s.warning}>{error}</Text>:null}
    {pending||!receiptChecked?<><Text style={s.warning}>{ui('Deposit needs confirmation')}</Text><GameButton tone="secondary" title={ui('Back')} disabled={busy} onPress={close}/></>:<>
    <Text style={s.name}>{ui('Donation amount')}</Text>
    <TextInput value={quantity} onChangeText={setQuantity} selectTextOnFocus keyboardType="number-pad" maxLength={7} accessibilityLabel={ui('Guild Bank donation amount')} style={s.input} editable={canDonateSelected}/>
    <View style={s.presetRow}>{[1,10,'Half' as const,'Max' as const].map(preset=>{const value=String(preset==='Max'?maxAmount:preset==='Half'?Math.max(1,Math.floor(maxAmount/2)):Math.min(maxAmount,preset));return <View key={preset} style={s.flex}><GameButton compact tone="secondary" selected={quantity===value} title={typeof preset==='number'?String(preset):ui(preset)} disabled={!canDonateSelected} onPress={()=>setQuantity(value)}/></View>})}</View>
    <View style={s.preview}><View style={s.flex}><Text style={s.meta}>{ui('Guild Bank')}</Text><Text style={s.name}>{balance(selected).toLocaleString(language)}{valid?' → '+(balance(selected)+amount).toLocaleString(language):''}</Text></View>
     <View style={s.flex}><Text style={s.meta}>{ui('Available unlocked: {count}',{count:available===null?'—':available.toLocaleString(language)})}</Text><Text style={s.name}>{available===null?'—':available.toLocaleString(language)}{valid&&available!==null?' → '+(available-amount).toLocaleString(language):''}</Text></View></View>
    {maxAmount<=0?<Text style={s.warning}>{depositCapacity(selected)>0?ui('No unlocked stock available to donate.'):ui('The Guild Bank already holds enough for all published requirements.')}</Text>:!valid?<Text style={s.warning}>{ui('Enter a whole number between 1 and {max}.',{max:maxAmount.toLocaleString(language)})}</Text>:null}
    <Text style={s.warning}>{ui('This donation is permanent and cannot be withdrawn. Guild Construction or Guild Skills can spend it separately.')}</Text>
    <View style={[s.actions,roomyGrid&&s.stackActions]}><View style={roomyGrid?s.fullWidth:s.flex}><GameButton tone="secondary" title={ui('Cancel')} disabled={busy} onPress={close}/></View>
     <View style={roomyGrid?s.fullWidth:s.actionPrimary}><GameButton title={valid?ui('Donate {amount}',{amount:amount.toLocaleString(language)}):ui('Confirm donation')} accessibilityLabel={ui('Confirm donation')} disabled={!valid||depositDisabled} loading={busy} onPress={()=>{if(valid&&!depositDisabled){Keyboard.dismiss();void deposit({resourceId:selected,amount})}}}/></View></View></>}
   </ScrollView>:null}
  </GameModalSurface>
 </View>;
}
function styles(C:ThemeColors){const social=gameplayAccentV2(C,'social'),quest=gameplayAccentV2(C,'quests');return StyleSheet.create({
 root:{minWidth:0,gap:10},flex:{flex:1,minWidth:0},headingRow:{flexDirection:'row',alignItems:'center',gap:8},
 infoButton:{width:48,height:48,alignItems:'center',justifyContent:'center'},infoText:{fontSize:18,fontWeight:'800',color:social},
 banner:{padding:10,borderRadius:8,backgroundColor:C.panelRaised,gap:6},bannerText:{fontSize:13,lineHeight:18,color:C.text},
 help:{fontSize:12,lineHeight:18,color:C.muted},meta:{fontSize:11,lineHeight:16,color:C.muted},warning:{fontSize:12,lineHeight:18,color:C.warning},
 name:{fontSize:13,lineHeight:18,fontWeight:'800',color:C.text},section:{gap:8},pressed:{opacity:.75},
 bankGrid:{flexDirection:'row',flexWrap:'wrap',columnGap:6,rowGap:7},
 bankSlot:{width:'23%',flexGrow:1,maxWidth:'24%',minWidth:0,minHeight:98,gap:4,padding:8,borderWidth:1,borderColor:C.line,borderRadius:8,backgroundColor:C.panel},
 accessibleSlot:{width:'31%',maxWidth:'32%'},roomySlot:{width:'47%',maxWidth:'49%'},
 cardTop:{flexDirection:'row',alignItems:'center',flexWrap:'wrap',justifyContent:'space-between',gap:4},stackText:{fontSize:13,fontWeight:'800',color:C.text,fontVariant:['tabular-nums']},
 slotName:{fontSize:12,color:C.text,fontWeight:'700'},slotNeed:{fontSize:11,color:C.muted},nowText:{color:quest},futureText:{color:social},
 goldRow:{flexDirection:'row',flexWrap:'wrap',alignItems:'center',gap:8,padding:8,borderBottomWidth:1,borderColor:C.line},
 filterRow:{minHeight:48,padding:10,borderWidth:1,borderColor:C.line,borderRadius:8,flexDirection:'row',alignItems:'center',justifyContent:'space-between',gap:8},selectedFilter:{borderColor:social},
 neededRow:{flexDirection:'row',alignItems:'center',gap:8,borderBottomWidth:StyleSheet.hairlineWidth,borderBottomColor:C.line,paddingVertical:8,minHeight:58},
 wrapRow:{flexWrap:'wrap'},neededArt:{width:38,height:38,alignItems:'center',justifyContent:'center'},
 activityRow:{flexDirection:'row',flexWrap:'wrap',gap:8,paddingVertical:9,alignItems:'center',borderBottomWidth:StyleSheet.hairlineWidth,borderBottomColor:C.line},
 activityAmount:{fontSize:14,fontWeight:'800',fontVariant:['tabular-nums']},dateHeading:{fontSize:12,fontWeight:'700',color:C.muted,marginTop:8},
 pending:{gap:8,padding:12,borderLeftWidth:3,borderLeftColor:C.warning,borderRadius:8,backgroundColor:C.panelRaised},
 actions:{flexDirection:'row',gap:8,alignItems:'center',flexWrap:'wrap'},stackActions:{flexDirection:'column',alignItems:'stretch'},actionPrimary:{flex:1.6,minWidth:0},fullWidth:{width:'100%'},modalBody:{paddingTop:8,paddingBottom:12,gap:10},
 modalSummary:{flexDirection:'row',alignItems:'center',gap:10},input:{minHeight:48,borderWidth:1,borderColor:C.lineStrong,borderRadius:radii.sm,color:C.text,backgroundColor:C.inputBg,paddingHorizontal:12,fontSize:17,textAlign:'center'},
 presetRow:{flexDirection:'row',flexWrap:'wrap',gap:6},preview:{flexDirection:'row',flexWrap:'wrap',gap:12,padding:10,borderRadius:8,backgroundColor:C.panel},
 });}
