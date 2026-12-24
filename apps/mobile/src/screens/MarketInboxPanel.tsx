import {useCallback,useEffect,useMemo,useRef,useState} from 'react';
import {Pressable,StyleSheet,Text,View} from 'react-native';
import {PLAYER_MARKET_RELEASED,MARKET_AUTHENTICATED_SERVICE_READY} from '../core/release-flags';
import {itemDef} from '../content/items';
import {localizedItemName} from '../i18n/starter-item-names';
import {formatLocalizedNumber} from '../i18n/translator';
import {
  loadMarketInbox,claimMarketInboxDelivery,claimMarketInboxEquipmentDelivery,
  type MarketInboxEntry,type MarketInboxDestination,type MarketInboxSnapshot,
} from '../online/market-inbox';
import {GoldIcon} from '../components/GoldIcon';
import {ResourceIcon} from '../components/ResourceIcon';
import {ItemArtwork} from '../components/ItemArtwork';
import {SocialActionButton} from '../components/SocialActionButton';
import {LoadingState} from '../components/LoadingState';
import {useGameTheme} from '../theme/ThemeContext';
import {recentScreenText} from '../i18n/recent-screens';
import {spacing,typography,type ThemeColors} from '../theme/theme';
import type {GameState} from '../core/types';
import {planMarketEquipmentClaimV16,marketClaimRosterV16,
 type MarketClaimTargetV16,
} from '../core/market-equipment-claim-targets-v16';

/** Future third tab inside Rewards Inbox. Never mounted until full Market
 * release, including authenticated RPCs and item claim routes, is ready. */
export function MarketInboxPanel({state,online,onRefresh}:{
  state:GameState;online:boolean;onRefresh:()=>Promise<unknown>;
}){
  const C=useGameTheme(),s=useMemo(()=>styles(C),[C]);
  const a=(str:string,params?:Record<string,string|number>)=>recentScreenText(state.settings.language,str,params);
  const formatNumber=(value:number)=>formatLocalizedNumber(state.settings.language,value);
  const [history,setHistory]=useState(false);
  const [snapshot,setSnapshot]=useState<MarketInboxSnapshot>({entries:[],pendingCount:0,total:0});
  const [loading,setLoading]=useState(false),[busy,setBusy]=useState(false);
  const [error,setError]=useState(''),[notice,setNotice]=useState('');
  const generation=useRef(0),running=useRef(false);
  // Exact gear binds to one chosen character and the server refuses a holder
  // below the V16 acquisition requirement, so the player picks the holder
  // here instead of silently inheriting whoever is active.
  const roster=useMemo(()=>marketClaimRosterV16(state),[state.character,state.otherCharacters]);
  const [holderByRow,setHolderByRow]=useState<Record<string,string>>({});
  const load=useCallback(async(append=false)=>{
    if(!PLAYER_MARKET_RELEASED||!MARKET_AUTHENTICATED_SERVICE_READY||!online)return;
    const generationId=++generation.current;
    setLoading(true);
    try{
      const data=await loadMarketInbox(history,append?snapshot.entries.length:0);
      if(generation.current!==generationId)return;
      setSnapshot(previous=>({...data,entries:append?[...previous.entries,...data.entries]:data.entries}));
      setError('');
    }catch(e){if(generation.current===generationId)setError(e instanceof Error?e.message:a('Inbox unavailable.'));}
    finally{if(generation.current===generationId)setLoading(false);}
  },[online,history,snapshot.entries.length]);
  useEffect(()=>{void load();return()=>{generation.current++;};},[history,online]);

  const claim=async(row:MarketInboxEntry,destination:MarketInboxDestination,holderId?:string)=>{
    if(running.current||!row.deliveryId||row.kind==='sold')return;
    running.current=true;setBusy(true);setError('');setNotice('');
    try{
      const deliveryKind=row.kind==='purchased'?'purchased':'returned';
      // Exact Forge receipts require a target character and their own
      // dedicated equipment-claim route. Never treat gear as a stack/gem.
      const result=row.assetKind==='equipment'
        ?await (async()=>{
          if(destination==='gem_pouch'||!holderId)
            throw new Error(a('Choose a character to claim equipment.'));
          return claimMarketInboxEquipmentDelivery(
            deliveryKind,row.deliveryId!,destination,holderId);
        })()
        :await claimMarketInboxDelivery(deliveryKind,row.deliveryId!,destination);
      if(result.blocked||!result.claimed){
        setError(result.message||a('Make room in your inventory.'));
      }else{
        setNotice(a('Item claimed.'));
        await onRefresh();
      }
      await load();
    }catch(e){setError(e instanceof Error?e.message:a('Could not claim. Your rewards remain safe.'));}
    finally{running.current=false;setBusy(false);}
  };
  /**
   * Claim every waiting delivery that needs no decision from the player, one
   * call at a time: each claim bumps the account revision that the next one
   * fences on, so they cannot be sent together. A refusal stops the run and
   * keeps what already landed — nothing is rolled back, and the rest stay
   * waiting rather than being silently dropped.
   *
   * Gear is left out on purpose. It binds to one character, so choosing the
   * holder is a decision this button must not make for the player.
   */
  const claimAllReady=async()=>{
    if(running.current)return;
    const queue=snapshot.entries.filter(row=>
      row.status==='ready'&&!!row.deliveryId&&row.kind!=='sold'&&row.assetKind!=='equipment');
    if(!queue.length)return;
    running.current=true;setBusy(true);setError('');setNotice('');
    let claimed=0,failure='';
    try{
      for(const row of queue){
        const deliveryKind=row.kind==='purchased'?'purchased':'returned';
        const result=await claimMarketInboxDelivery(deliveryKind,row.deliveryId!,'inventory');
        if(result.blocked||!result.claimed){
          failure=result.message||a('Make room in your inventory.');
          break;
        }
        claimed++;
      }
      if(claimed)await onRefresh();
      setNotice(claimed?a('Claimed {count} of {total}.',{count:claimed,total:queue.length}):'');
      if(failure)setError(failure);
      await load();
    }catch(e){
      if(claimed)await onRefresh();
      setError(e instanceof Error?e.message:a('Could not claim. Your rewards remain safe.'));
      await load();
    }
    finally{running.current=false;setBusy(false);}
  };
  const readyToClaimAll=snapshot.entries.filter(row=>
    row.status==='ready'&&!!row.deliveryId&&row.kind!=='sold'&&row.assetKind!=='equipment').length;
  if(!PLAYER_MARKET_RELEASED||!MARKET_AUTHENTICATED_SERVICE_READY)return null;
  return <View style={s.root}>
    <Text style={s.subtitle}>{a('Purchases, sales and returned listings are kept here. Items stay safe until claimed.')}</Text>
    <View accessibilityRole="tablist" style={s.tabs}>
      {[false,true].map(value=><Pressable key={String(value)}
        accessibilityRole="tab" accessibilityState={{selected:history===value}}
        disabled={busy} onPress={()=>{setHistory(value);setSnapshot({entries:[],pendingCount:0,total:0});setError('');}}
        style={[s.tab,history===value&&s.tabActive]}>
        <Text style={[s.tabLabel,history===value&&s.tabLabelActive]}>
          {value?a('Completed'):a('To claim')+(snapshot.pendingCount&&!history?' · '+snapshot.pendingCount:'')}
        </Text>
      </Pressable>)}
    </View>
    {!history&&readyToClaimAll>1?<SocialActionButton primary busy={busy}
      label={a('Claim all {count}',{count:formatNumber(readyToClaimAll)})}
      disabled={busy||!online} onPress={()=>void claimAllReady()}/>:null}
    {!!error?<Text accessibilityRole="alert" style={s.error}>{error}</Text>:null}
    {!!notice?<Text accessibilityRole="alert" style={s.success}>{notice}</Text>:null}
    {snapshot.entries.map(row=>{
      const itemName=localizedItemName(state.settings.language,row.itemId);
      let isKnown=false;
      try{itemDef(row.itemId);isKnown=true;}catch{ /* Unknown catalog entries display safely. */ }
      // Gear only: who may hold it, and why a character may not. The plan
      // predicts the server gate and never withholds the claim itself.
      const plan=row.assetKind==='equipment'&&row.status==='ready'&&row.deliveryId
        ?planMarketEquipmentClaimV16({itemId:row.itemId,roster,rarity:row.rarity}):null;
      const holderId=plan?(holderByRow[row.id]??plan.recommendedCharacterId??roster[0]?.id??null):null;
      const holder:MarketClaimTargetV16|null=plan&&holderId
        ?plan.targets.find(target=>target.characterId===holderId)??null:null;
      const needsHolder=row.assetKind==='equipment'&&!holderId;
      return <View style={s.entry} key={row.id}>
      <View style={s.entryTop}>
        {row.assetKind==='equipment'&&isKnown?<ItemArtwork itemId={row.itemId} size={36}/>:<ResourceIcon resourceId={row.itemId} size={36}/>}
        <View style={s.flex}>
          <Text style={s.kind}>{a(row.kind==='purchased'?'Purchased':row.kind==='sold'?'Sold':'Returned')}</Text>
          <Text numberOfLines={2} style={s.itemName}>{itemName} ×{formatNumber(row.quantity)}</Text>
        </View>
        <Text style={s.status}>{a(row.status==='ready'?'READY':row.status==='claimed'?'CLAIMED':'PAID')}</Text>
      </View>
      {row.kind==='returned'?<Text style={s.muted}>{a('Unsold items returned safely')}</Text>
        :<View style={s.goldLine}>
          <GoldIcon size={15}/>
          <Text style={row.kind==='sold'?s.gold:s.goldOut}>
            {row.kind==='sold'?'+':'−'}{formatNumber(Math.abs(row.goldChange))} {a('Gold')}</Text>
          <Text style={s.muted}>{a(row.kind==='sold'?'credited':'paid')}</Text>
        </View>}
      {plan?<View style={s.holders}>
        <Text style={s.holderHint}>{a('Choose who receives this item. Gear binds to that character, in the bank too.')}</Text>
        <View style={s.holderRow}>
          {plan.targets.map(target=><Pressable key={target.characterId}
            accessibilityRole="radio" accessibilityState={{selected:target.characterId===holderId}}
            disabled={busy} onPress={()=>setHolderByRow(previous=>({...previous,[row.id]:target.characterId}))}
            style={[s.holder,target.characterId===holderId&&s.holderActive]}>
            <Text style={[s.holderName,target.characterId===holderId&&s.holderNameActive]}>{target.name}</Text>
            <Text style={s.holderMeta}>{target.expectation==='eligible'
              ?a('Lv. {level}',{level:formatNumber(target.level)})
              :target.expectation==='needs_level'&&target.requiredLevel!==null
                ?a('Lv. {level} · needs {required}',{level:formatNumber(target.level),required:formatNumber(target.requiredLevel)})
                :a('Lv. {level} · server decides',{level:formatNumber(target.level)})}</Text>
          </Pressable>)}
        </View>
        {plan.noneExpectedEligible?<Text style={s.muted}>
          {a('No character is high enough yet. Your item stays here safely until one is.')}</Text>
          :holder&&holder.requiredLevelIsMinimum?<Text style={s.muted}>
          {a('This gear needs at least Lv. {required}; its exact roll is confirmed when you claim.',
            {required:formatNumber(holder.requiredLevel??0)})}</Text>:null}
        {holder?.classMismatch?<Text style={s.muted}>
          {a('{name} cannot equip this, but may still store it.',{name:holder.name})}</Text>:null}
      </View>:null}
      {row.status==='ready'&&row.deliveryId?
        <View style={s.actions}>
          {row.assetKind==='equipment'?<SocialActionButton primary label={a('Equipment Pouch')}
            disabled={busy||!online||needsHolder} busy={busy}
            onPress={()=>void claim(row,'equipment_pouch',holderId??undefined)}/>:null}
          <SocialActionButton primary={row.assetKind!=='equipment'} label={a('Claim to Inventory')}
            disabled={busy||!online||needsHolder}
            busy={busy} onPress={()=>void claim(row,'inventory',holderId??undefined)}/>
          <SocialActionButton label={a('Bank')} busy={busy}
            disabled={busy||!online||needsHolder}
            onPress={()=>void claim(row,'bank',holderId??undefined)}/>
          {row.assetKind==='gem'?<SocialActionButton label={a('Gem Pouch')} busy={busy}
            disabled={busy||!online} onPress={()=>void claim(row,'gem_pouch')}/>:null}
        </View>:null}
    </View>})}
    {loading?<LoadingState compact label={a('Loading market inbox…')}/>:null}
    {!loading&&!snapshot.entries.length&&!error?
      <Text style={s.empty}>{history?a('No completed market activity yet.'):a('No market deliveries waiting.')}</Text>:null}
    {snapshot.entries.length<snapshot.total?<SocialActionButton label={a('Load more')} busy={loading||busy}
      disabled={loading||busy} onPress={()=>void load(true)}/>:null}
  </View>;
}
function styles(C:ThemeColors){return StyleSheet.create({
  root:{gap:spacing.md},
  subtitle:{...typography.caption,color:C.muted},
  tabs:{flexDirection:'row',gap:8},tab:{flex:1,minHeight:42,borderWidth:1,borderColor:C.line,
    borderRadius:9,alignItems:'center',justifyContent:'center',backgroundColor:C.panel},
  tabActive:{borderColor:C.accent,backgroundColor:C.accentSurface},
  tabLabel:{...typography.bodyStrong,color:C.muted},tabLabelActive:{color:C.text},
  entry:{backgroundColor:C.panel,padding:12,borderWidth:1,borderColor:C.line,borderRadius:12,gap:9},
  entryTop:{flexDirection:'row',alignItems:'center',gap:9},flex:{flex:1,minWidth:0},
  kind:{fontSize:10,fontWeight:'800',color:C.accent,textTransform:'uppercase'},
  itemName:{...typography.bodyStrong,color:C.text,marginTop:3},
  status:{fontSize:10,fontWeight:'900',color:C.accent},
  muted:{...typography.caption,color:C.muted},gold:{...typography.bodyStrong,color:C.good,
    fontVariant:['tabular-nums']},
  goldLine:{flexDirection:'row',alignItems:'center',gap:5,flexWrap:'wrap'},
  goldOut:{...typography.bodyStrong,color:C.text,fontVariant:['tabular-nums']},
  actions:{flexDirection:'row',flexWrap:'wrap',gap:8},
  holders:{gap:6},holderRow:{flexDirection:'row',flexWrap:'wrap',gap:6},
  holderHint:{...typography.caption,color:C.muted},
  holder:{paddingHorizontal:10,paddingVertical:6,borderRadius:9,borderWidth:1,
    borderColor:C.line,backgroundColor:C.panel,minHeight:44,justifyContent:'center'},
  holderActive:{borderColor:C.accent,backgroundColor:C.accentSurface},
  holderName:{...typography.caption,fontWeight:'800',color:C.muted},
  holderNameActive:{color:C.text},
  holderMeta:{fontSize:10,color:C.muted},
  error:{...typography.caption,color:C.warning},success:{...typography.caption,color:C.good},
  empty:{...typography.body,color:C.muted,textAlign:'center',paddingVertical:30},
});}
