import {useCallback,useEffect,useMemo,useState} from 'react';
import {Pressable,ScrollView,StyleSheet,Text,View} from 'react-native';
import type {GameState} from '../core/types';
import {marketText} from '../i18n/market-text';
import {formatLocalizedNumber} from '../i18n/translator';
import {UiIcon} from '../components/UiIcon';
import {LoadingState} from '../components/LoadingState';
import {ScreenHeadingV2,ScreenTitleV2} from '../components/GameUiV2';
import {useGameTheme} from '../theme/ThemeContext';
import type {UiIconName} from '../theme/ui-icons';
import {spacing,typography,touchTargetMin,type ThemeColors} from '../theme/theme';
import {MARKET_CLOSED_STATUS,MARKET_ERROR_COPY,loadMarketStatus,
 type MarketDepthPage,type MarketGearPage,type MarketMaterial,type MarketStatus} from '../online/market';
import {loadMarketInbox} from '../online/market-inbox';
import {MarketScreen} from './MarketScreen';
import {MarketGearScreen} from './MarketGearScreen';
import {MarketInboxPanel} from './MarketInboxPanel';

/** Which counter the player walked up to. */
export type MarketCounter='resources'|'equipment'|'components'|'gems'|'deliveries'|'trades';

interface Counter{
 id:MarketCounter;
 label:string;
 blurb:string;
 icon:UiIconName;
 /** How many kinds the server will trade here, when it says. */
 kinds?:number;
 open:boolean;
 /** Shown instead of a count when the counter is shut. */
 shut?:string;
}

/** The counters, and whether the SERVER says each one is open.
 *
 *  The fee is deliberately absent here. A player at the door is choosing what
 *  to look at, not what to pay; the fee belongs on the screen where they name
 *  a price, and repeating it four times on the way in only makes the Market
 *  look expensive.
 *
 *  Resources and Equipment are open exactly when the server lists ids for
 *  them, so a policy change opens or shuts a counter with no client build.
 *  Components and Gems have no id list on the server yet -- the fee rows exist
 *  but nothing is tradable -- so they are shown shut rather than hidden: a
 *  counter that will open reads better than a gap where one should be. */
export function marketCounters(status:MarketStatus,
 a:(s:string,p?:Record<string,string|number>)=>string):readonly Counter[]{
 const gear=status.tradableEquipmentIds??[];
 return [
  {id:'resources',label:a('Resources'),icon:'inventory',
   blurb:a('Ore, cloth, wood and more, in any amount.'),
   kinds:status.tradableItemIds.length,open:status.enabled&&!!status.tradableItemIds.length},
  {id:'equipment',label:a('Equipment'),icon:'character',
   blurb:a('Weapons and armour, sold one copy at a time.'),
   kinds:gear.length,open:!!status.equipmentEnabled&&!!gear.length},
  {id:'components',label:a('Components'),icon:'skills',
   blurb:a('Crafted parts that go into something larger.'),
   open:false,shut:a('Not trading yet')},
  {id:'gems',label:a('Gems & other'),icon:'ward',
   blurb:a('Socket stones and the odds and ends.'),
   open:false,shut:a('Not trading yet')},
 ];
}

export function MarketHubScreen({state,online,onRefresh,preview}:{
 state:GameState;online:boolean;onRefresh:()=>Promise<unknown>;
 /** Design-review fixture: when set the hub renders this instead of calling
  *  the server, exactly as RewardsInboxScreen does. Never set in the app. */
 preview?:{status:MarketStatus;pendingCount:number;gear?:MarketGearPage;
  depth?:MarketDepthPage;material?:(itemId:string)=>MarketMaterial};
}){
 const C=useGameTheme(),s=useMemo(()=>styles(C),[C]);
 const a=(str:string,params?:Record<string,string|number>)=>
  marketText(state.settings.language,str,params);
 const n=(value:number)=>formatLocalizedNumber(state.settings.language,value);
 const [status,setStatus]=useState<MarketStatus>(preview?.status??MARKET_CLOSED_STATUS);
 const [pending,setPending]=useState(preview?.pendingCount??0);
 const [ready,setReady]=useState(!!preview);
 const [counter,setCounter]=useState<MarketCounter|null>(null);

 // The hub asks for the status and the delivery count and nothing else. The
 // board behind each counter is fetched only once a player walks up to it,
 // which is the whole reason the counters exist.
 const refresh=useCallback(async()=>{
  if(preview)return;
  if(!online){setReady(true);return;}
  try{
   const next=await loadMarketStatus();
   setStatus(next);
   // The status counts deliveries as well; a server without that number is asked once more.
   if(typeof next.pendingDeliveries==='number')setPending(next.pendingDeliveries);
   else if(next.enabled){
    try{setPending((await loadMarketInbox()).pendingCount);}
    catch{/* A delivery count is not worth failing the door over. */}
   }
  }finally{setReady(true);}
 },[online,preview]);
 useEffect(()=>{void refresh();},[refresh]);

 const back=useCallback(()=>{setCounter(null);void refresh();},[refresh]);

 if(counter==='trades')return <MarketScreen state={state} online={online&&!preview} onRefresh={onRefresh} onBack={back} initialStatus={status} onOpenDeliveries={()=>setCounter('deliveries')} initialTab="mine" tradesOnly preview={preview?.depth?{status:preview.status,depth:preview.depth,material:preview.material}:undefined}/>;
 if(counter==='resources')return <MarketScreen state={state} online={online}
  onRefresh={onRefresh} onBack={back} initialStatus={status}
  preview={preview?.depth?{status:preview.status,depth:preview.depth,material:preview.material}:undefined}/>;
 if(counter==='equipment')return <MarketGearScreen state={state} online={online}
  tradableGearIds={status.tradableEquipmentIds??[]} tradeTaxVersion={status.tradeTaxVersion} onBack={back}
  preview={preview?.gear} onRefresh={async()=>{await onRefresh();}}/>;
 if(counter==='deliveries')return <ScrollView contentContainerStyle={s.root}
  showsVerticalScrollIndicator={false} showsHorizontalScrollIndicator={false}>
  <ScreenHeadingV2 domain="social" title={a('Deliveries')} onBack={back}
   backLabel={a('Back to the Market')}/>
  <MarketInboxPanel state={state} online={online&&!preview} onRefresh={async()=>{
   await onRefresh();await refresh();}}/>
 </ScrollView>;

 if(!ready)return <View style={s.root}><LoadingState compact
  label={a('Opening the Market…')}/></View>;
 const listed=(status.openListings??0)+(status.openOrders??0);
 // Closed for this account. What it still has inside stays reachable, unless the emergency stop holds everything.
 if(!status.enabled)return <ScrollView contentContainerStyle={s.root} showsVerticalScrollIndicator={false} showsHorizontalScrollIndicator={false}>
  <ScreenTitleV2 title={a('Player Market')} domain="social"
   summary={a(status.unreachable?MARKET_ERROR_COPY.market_unavailable:MARKET_ERROR_COPY.market_disabled)}/>
  {status.unreachable?<Pressable accessibilityRole="button" onPress={()=>void refresh()}
   style={({pressed})=>[s.quiet,pressed&&s.pressed]}><Text style={s.quietLabel}>{a('Try again')}</Text></Pressable>:null}
  {status.paused&&listed+pending>0?<Text style={s.muted}>{a('Trading is paused for everyone. Your listings and deliveries wait here.')}</Text>:null}
  {!status.paused&&listed+pending>0?<Text style={s.muted}>{a('You can still take back what you have here.')}</Text>:null}
  {!status.paused&&listed?<Pressable accessibilityRole="button" onPress={()=>setCounter('resources')}
   style={({pressed})=>[s.quiet,pressed&&s.pressed]}>
   <UiIcon name="inventory" size={18}/>
   <Text style={s.quietLabel}>{a('My trades')+' · '+n(listed)}</Text><UiIcon name="next" size={16} muted/>
  </Pressable>:null}
  {!status.paused&&pending?<Pressable accessibilityRole="button" onPress={()=>setCounter('deliveries')}
   style={({pressed})=>[s.quiet,pressed&&s.pressed]}>
   <UiIcon name="rewards" size={18}/>
   <Text style={s.quietLabel}>{a('Deliveries')+' · '+n(pending)}</Text><UiIcon name="next" size={16} muted/>
  </Pressable>:null}
 </ScrollView>;

 const counters=marketCounters(status,a);
 return <ScrollView contentContainerStyle={s.root} showsVerticalScrollIndicator={false} showsHorizontalScrollIndicator={false}>
  <ScreenTitleV2 title={a('Player Market')} domain="social"
   summary={a('Choose what to trade.')}/>
  {!online?<Text style={s.muted}>{a('Sign in to buy and sell.')}</Text>:null}
  {status.test?<Text style={s.muted}>{a('Test: everything you trade here is undone when the test ends.')}</Text>:null}

  {pending?<Pressable accessibilityRole="button"
   accessibilityLabel={a('Deliveries, {count} waiting',{count:n(pending)})}
   onPress={()=>setCounter('deliveries')}
   style={({pressed})=>[s.deliveries,pressed&&s.pressed]}>
   <UiIcon name="rewards" size={22}/>
   <View style={s.flex}>
    <Text style={s.deliveriesTitle}>{a('Deliveries')}</Text>
    <Text style={s.blurb}>{pending===1?a('One delivery is waiting for you.')
     :a('{count} deliveries are waiting for you.',{count:n(pending)})}</Text>
   </View>
   <UiIcon name="next" size={18}/>
  </Pressable>:null}

  <View style={s.grid}>
   {counters.map(item=><Pressable key={item.id} disabled={!item.open}
    accessibilityRole="button" accessibilityState={{disabled:!item.open}}
    accessibilityLabel={item.open
     ?a('{label}, {count} kinds for sale',{label:item.label,count:n(item.kinds??0)})
     :a('{label}, {reason}',{label:item.label,reason:item.shut??a('Closed')})}
    accessibilityHint={item.open?item.blurb:undefined}
    onPress={()=>setCounter(item.id)}
    style={({pressed})=>[s.tile,!item.open&&s.tileShut,pressed&&item.open&&s.pressed]}>
    <UiIcon name={item.icon} size={26} muted={!item.open}/>
    <Text style={[s.tileLabel,!item.open&&s.tileLabelShut]}>{item.label}</Text>
    <Text style={s.blurb}>{item.blurb}</Text>
    <Text style={[s.tileFoot,!item.open&&s.tileFootShut]}>
     {item.open?a('{count} kinds',{count:n(item.kinds??0)}):item.shut}</Text>
   </Pressable>)}
  </View>

  <Pressable accessibilityRole="button" accessibilityLabel={a('My trades')} onPress={()=>setCounter('trades')} style={({pressed})=>[s.quiet,pressed&&s.pressed]}><UiIcon name="inventory" size={18}/><Text style={s.quietLabel}>{a('My trades')}{listed?' · '+n(listed):''}</Text><UiIcon name="next" size={16} muted/></Pressable>
  {!pending?<Pressable accessibilityRole="button"
   accessibilityLabel={a('Deliveries')} onPress={()=>setCounter('deliveries')}
   style={({pressed})=>[s.quiet,pressed&&s.pressed]}>
   <UiIcon name="rewards" size={18} muted/>
   <Text style={s.quietLabel}>{a('Deliveries')}</Text>
   <UiIcon name="next" size={16} muted/>
  </Pressable>:null}
 </ScrollView>;
}

const styles=(C:ThemeColors)=>StyleSheet.create({
 root:{padding:spacing.lg,gap:spacing.md},
 flex:{flex:1},
 muted:{...typography.caption,color:C.muted},
 blurb:{...typography.caption,color:C.muted},
 grid:{flexDirection:'row',flexWrap:'wrap',gap:spacing.sm},
 tile:{flexBasis:'47%',flexGrow:1,minHeight:124,gap:spacing.xs,padding:spacing.md,
  borderWidth:1,borderColor:C.lineStrong,borderRadius:12,backgroundColor:C.panelRaised},
 tileShut:{borderColor:C.line,backgroundColor:C.panel},
 tileLabel:{...typography.bodyStrong,color:C.text},
 tileLabelShut:{color:C.muted},
 tileFoot:{...typography.caption,color:C.accent,marginTop:'auto'},
 tileFootShut:{color:C.muted},
 deliveries:{minHeight:touchTargetMin,flexDirection:'row',alignItems:'center',
  gap:spacing.sm,padding:spacing.md,borderWidth:1,borderColor:C.accent,
  borderRadius:12,backgroundColor:C.panelRaised},
 deliveriesTitle:{...typography.bodyStrong,color:C.text},
 quiet:{minHeight:touchTargetMin,flexDirection:'row',alignItems:'center',
  gap:spacing.sm,paddingHorizontal:spacing.md,borderWidth:StyleSheet.hairlineWidth,
  borderColor:C.line,borderRadius:10,backgroundColor:C.panel},
 quietLabel:{...typography.body,color:C.muted,flex:1},
 pressed:{opacity:0.75},
});
