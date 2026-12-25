import {useCallback,useEffect,useMemo,useRef,useState} from 'react';
import {AppState,Linking,StyleSheet,Text,View} from 'react-native';
import {CommerceCatalog} from './CommerceCatalog';
import {Panel} from './Panel';
import {GameButton} from './GameButton';
import {useAuthSession} from '../online/AuthSessionProvider';
import {loadAccountCommerceEntitlements} from '../online/play-billing';
import {currentCommerceEntitlements,commerceEntitlementsMatchState,type CommerceEntitlementSnapshot} from '../core/commerce-presentation';
import {appleCommerceProduct,APPLE_SUPPORTER_PLAN_PRODUCTS} from '../content/apple-commerce-products';
import {APPLE_NATIVE_PURCHASES_RELEASED,appleSandboxRefundTestEnabled,requestAppleSandboxRefund} from '../online/apple-native-purchase';
import {useApplePurchaseRuntime,type AppleStoreRuntime} from '../online/ApplePurchaseProvider';
import {accountText} from '../i18n/account';
import {useGameTheme} from '../theme/ThemeContext';
import type {GameState} from '../core/types';
import type {CommerceProductId,SupporterPlanId} from '../content/commerce-products';

type Props={state:GameState;onChange:(next:GameState)=>void;online?:boolean;onRefreshCommerce?:(expectedAccountId:string)=>Promise<void>};
export function AppleCommercePanel({state,online=false,onRefreshCommerce,runtime:runtimeOverride}:{state:Props['state'];online?:boolean;onRefreshCommerce?:Props['onRefreshCommerce'];runtime?:AppleStoreRuntime;onChange?:Props['onChange']}){
 const auth=useAuthSession(),C=useGameTheme(),language=state.settings.language;
 const appRuntime=useApplePurchaseRuntime(),runtime=runtimeOverride??appRuntime.port;
 const a=(key:string)=>accountText(language,key);
 const accountId=auth.session?.user.is_anonymous?undefined:auth.session?.user.id;
 const viewer=useRef(accountId);viewer.current=accountId;
 const revision=useRef(0),flight=useRef(false);
 const stateRef=useRef(state);stateRef.current=state;
 const refreshRef=useRef(onRefreshCommerce);refreshRef.current=onRefreshCommerce;
 const [snapshot,setSnapshot]=useState<CommerceEntitlementSnapshot>();
 const [clock,setClock]=useState(Date.now);
 const [checking,setChecking]=useState(false),[busy,setBusy]=useState(false);
 const [error,setError]=useState(''),[notice,setNotice]=useState('');
 const owned=currentCommerceEntitlements(snapshot,accountId,Math.max(clock,Date.now()));
 const port=APPLE_NATIVE_PURCHASES_RELEASED&&runtime?.accountId===accountId?runtime:undefined;
 const refresh=useCallback(async()=>{
  const owner=viewer.current;if(!owner)return;
  const rev=++revision.current;
  const current=()=>viewer.current===owner&&revision.current===rev;
  setChecking(true);setError('');
  try{
   const entitlements=await loadAccountCommerceEntitlements(owner);
   if(!current())return;
   setSnapshot({accountId:owner,entitlements});setClock(Date.now());
   if(online&&refreshRef.current&&!commerceEntitlementsMatchState(stateRef.current,entitlements))await refreshRef.current(owner);
  }catch{if(current()){setSnapshot(undefined);setError('Could not load account benefits. Please try again.');}}
  finally{if(current())setChecking(false)}
 },[online]);
 useEffect(()=>{
  viewer.current=accountId;setSnapshot(undefined);setError('');setNotice('');setChecking(false);
  void refresh();
  const listener=AppState.addEventListener('change',next=>{if(next==='active')void refresh()});
  return()=>{revision.current++;viewer.current=undefined;listener.remove()};
 },[accountId,refresh]);
 useEffect(()=>{if(appRuntime.delivery?.accountId===accountId&&appRuntime.delivery)void refresh()},[appRuntime.delivery,accountId,refresh]);
 const fingerprint=JSON.stringify(state.account.entitlements??{}),last=useRef(fingerprint);
 useEffect(()=>{if(last.current!==fingerprint){last.current=fingerprint;void refresh()}},[fingerprint,refresh]);
 const expires=Date.parse(snapshot?.entitlements.supporterExpiresAt??'');
 useEffect(()=>{
  if(!Number.isFinite(expires)||expires<=Date.now()||!snapshot?.entitlements.supporter)return;
  const timer=setTimeout(()=>{setClock(Date.now());void refresh()},Math.min(expires-Date.now()+1,2147483647));
  return()=>clearTimeout(timer);
 },[expires,snapshot,clock,refresh]);
 const available=(id:CommerceProductId)=>{
  const sku=appleCommerceProduct(id).productId;
  return !!port?.prices[sku]&&port.checkoutAvailable&&port.restoreAvailable&&(id!=='supporter_monthly'||port.supporterAvailable);
 };
 const supporterPlanAvailable=(plan:SupporterPlanId)=>{
  const sku=APPLE_SUPPORTER_PLAN_PRODUCTS[plan];
  return !!port?.prices[sku]&&port.checkoutAvailable&&port.restoreAvailable&&port.supporterAvailable;
 };
 const ready=!!port&&!!owned&&!checking&&!busy&&!!accountId&&port.checkoutAvailable&&port.restoreAvailable;
 const run=async(action:()=>Promise<void>)=>{
  if(flight.current||!accountId)return;
  const owner=accountId;flight.current=true;setBusy(true);setError('');setNotice('');
  try{await action()}catch{if(viewer.current===owner)setError('The purchase could not be verified. Restore purchases or try again later.')}
  finally{flight.current=false;if(viewer.current===owner)setBusy(false)}
 };
 const buy=(id:CommerceProductId,plan?:SupporterPlanId)=>{
  if(!ready||!port||!available(id)||!owned|| (id==='vip'&&(owned.vip||owned.vipPlus))||(id==='vip_plus'&&owned.vipPlus)||(id==='supporter_monthly'&&owned.supporter))return;
  if(id==='supporter_monthly'&&plan){
   const sku=APPLE_SUPPORTER_PLAN_PRODUCTS[plan];
   void run(async()=>{await port.buy(sku)});
  }else{
   void run(async()=>{await port.buy(appleCommerceProduct(id).productId)});
  }
 };
 const restore=()=>{
  if(!port?.restoreAvailable||busy||checking)return;
  const owner=accountId;
  void run(async()=>{const result=await port.restore();if(viewer.current!==owner)return;await refresh();
   if(viewer.current===owner)setNotice(result.complete?'Purchase check completed.':'Some purchases could not be verified. Please try again.');});
 };
 const refundTest=()=>{if(!appleSandboxRefundTestEnabled||busy)return;void requestAppleSandboxRefund('vip').then(()=>setNotice('Sandbox refund requested. Refresh after the notification is processed.'),()=>setError('The sandbox refund request could not be started.'))};
 const manage=()=>{void Linking.openURL('https://apps.apple.com/account/subscriptions').catch(()=>setError('Could not open subscription management.'))};
 const s=useMemo(()=>StyleSheet.create({root:{gap:10,minWidth:0},title:{fontSize:14,lineHeight:20,fontWeight:'800',color:C.text},copy:{fontSize:12,lineHeight:18,color:C.muted},error:{fontSize:12,lineHeight:18,color:C.bad},notice:{fontSize:12,lineHeight:18,color:C.good},actions:{gap:6},managementRow:{flexDirection:'row',flexWrap:'wrap',gap:6},managementAction:{flexGrow:1,flexBasis:145,minHeight:48},managementTarget:{minHeight:48}}),[C]);
 return <View style={s.root}>
  {!port?<Panel><Text style={s.title}>{a('Memberships')}</Text><Text style={s.copy}>{a('New purchases are not available in this iOS test build. Your existing account benefits remain active.')}</Text></Panel>:null}
  {!accountId?<Text style={s.copy}>{a('Secure your account or sign in before purchasing.')}</Text>:null}
  {!!error&&<Text accessibilityRole="alert" style={s.error}>{a(error)}</Text>}
  {!!notice&&<Text accessibilityLiveRegion="polite" style={s.notice}>{a(notice)}</Text>}
  <CommerceCatalog billingStore="apple" language={language} owned={owned} checking={checking} signedIn={!!accountId} reduceMotion={state.settings.reduceMotion} textScale={state.settings.textScale}
   ready={ready} price={id=>port?.prices[appleCommerceProduct(id).productId]??a('Unavailable')}
   supporterPlanPrice={plan=>port?.prices[APPLE_SUPPORTER_PLAN_PRODUCTS[plan]]??a('Unavailable')}
   supporterPlanAvailable={supporterPlanAvailable}
   available={available} onBuy={buy}/>
  <Panel>
   <View style={s.actions}>
    <Text style={s.title}>{a('App Store purchases')}</Text>
    <Text style={s.copy}>{a('Owned and active benefits include redeemed codes.')}</Text>
    <View style={s.managementRow}>
     <GameButton compact style={s.managementAction} title={a('Restore purchases')} tone="secondary" disabled={!port?.restoreAvailable||!accountId||busy||checking} onPress={restore}/>
     <GameButton compact style={s.managementAction} title={a(checking?'Checking purchases…':'Refresh purchases')} tone="secondary" loading={checking} disabled={!accountId||busy||checking} onPress={()=>{if(accountId&&APPLE_NATIVE_PURCHASES_RELEASED)appRuntime.reconnect();void refresh();}}/>
    </View>
    <GameButton compact style={s.managementTarget} title={a('Manage App Store subscriptions')} tone="secondary" onPress={manage}/>
    {appleSandboxRefundTestEnabled?<GameButton compact title="Staging test: request VIP refund" tone="secondary" disabled={!accountId||busy} onPress={refundTest}/>:null}
   </View>
  </Panel>
 </View>;
}
