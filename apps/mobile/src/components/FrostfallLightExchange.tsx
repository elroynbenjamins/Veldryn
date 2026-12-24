import {countText} from '../i18n/context-text';
import {gameErrorText} from '../i18n/game-error-text';
import {useEffect,useRef,useState} from 'react';
import {ActivityIndicator,AppState,Image,Text,View} from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import * as Crypto from 'expo-crypto';
import {supabase} from '../online/supabase';
import {GameButton} from './GameButton';
import {Panel} from './Panel';
import {ItemArtwork} from './ItemArtwork';
import {GoldIcon} from './GoldIcon';
import {liveEventVisuals} from '../ui/live-event-visuals-active';
import {useGameTheme} from '../theme/ThemeContext';
import {useGameLanguage} from '../i18n/GameLanguageProvider';
import {localizeGameplay} from '../i18n/gameplay';
import type {GameState} from '../core/types';
import type {GameCommand} from '../core/game-commands';

type Mode='tokens'|'gold';
type Quote={mode:Mode|'closed';stock:number;tokenLightsRemaining:number;characterId?:string};
type Pending={characterId:string;mode:'tokens';quantity:number;requestKey:string};
const ITEM='FROSTFALL_CHRISTMAS_LIGHTS_2026';
const safe=(v:unknown,min:number,max:number):v is number=>typeof v==='number'&&Number.isSafeInteger(v)&&v>=min&&v<=max;
const isPending=(x:unknown):x is Pending=>{
 if(!x||typeof x!=='object')return false;
 const p=x as Pending;return typeof p.characterId==='string'&&p.mode==='tokens'&&safe(p.quantity,1,1000)&&p.quantity%10===0&&typeof p.requestKey==='string'&&/^fx-[A-Za-z0-9-]{8,90}$/.test(p.requestKey);
};
function quoteFrom(value:unknown):Quote{
 if(!value||typeof value!=='object')throw Error('Exchange unavailable.');
 const q=value as Quote;if(!['closed','tokens','gold'].includes(q.mode)||!safe(q.stock,0,Number.MAX_SAFE_INTEGER)||!safe(q.tokenLightsRemaining,0,1000)||(q.mode!=='closed'&&typeof q.characterId!=='string'))throw Error('Exchange unavailable.');
 return q;
}
export function FrostfallLightExchange({state,refresh,onCommand,gameplayBusy=false}:{state:GameState;refresh:()=>Promise<void>;onCommand:(command:GameCommand)=>Promise<boolean>;gameplayBusy?:boolean}){
 const C=useGameTheme(),language=useGameLanguage(),gl=(key:string)=>localizeGameplay(language,key);
 const [quote,setQuote]=useState<Quote|null>(null),[pending,setPending]=useState<Pending|null>(null),[ready,setReady]=useState(false),[busy,setBusy]=useState(false),[error,setError]=useState(''),[notice,setNotice]=useState(''),[quantity,setQuantity]=useState(10);
 const running=useRef(false),mounted=useRef(true);
 const [quoteLoading,setQuoteLoading]=useState(true),[quoteError,setQuoteError]=useState(''),[refreshNonce,setRefreshNonce]=useState(0);
 const characterId=state.character?.id;
 const hasLights=state.inventory.stacks.some(x=>x.itemId===ITEM&&x.quantity>0);
 const scope=state.account.longTermAccountScopeId;
 const storageKey=(accountId:string)=>'frostfall-light-exchange-2026:'+accountId;
 const read=async()=>{if(!supabase)throw Error('Exchange unavailable.');const {data,error}=await supabase.rpc('frostfall_light_exchange_snapshot_2026');if(error)throw Error('Exchange unavailable.');const next=quoteFrom(data);if(next.characterId&&next.characterId!==characterId)throw Error('Your active character changed. Refresh the exchange.');return next;};
 useEffect(()=>{mounted.current=true;return()=>{mounted.current=false;};},[]);
 useEffect(()=>{
  let live=true,reading=false;
  if(!supabase||!characterId){setReady(false);setQuoteLoading(false);setQuote(null);return()=>{live=false;};}
  const load=async()=>{
   if(reading||running.current||!live)return;
   reading=true;setQuoteLoading(true);
   try{
    const {data:{session}}=await supabase!.auth.getSession();if(!live||running.current)return;
    if(!session||(scope&&scope!==session.user.id)){setReady(false);setQuote(null);setQuoteError('Sign in to exchange lights.');return;}
    const raw=await AsyncStorage.getItem(storageKey(session.user.id));
    if(!live||running.current)return;
    const saved:unknown=raw?JSON.parse(raw):null;
    if(saved!==null&&!isPending(saved))throw Error('Saved exchange could not be read. Contact support.');
    setPending(isPending(saved)?saved:null);setReady(true);
    if(!hasLights&&!saved){setQuote(null);setQuoteError('');return;}
    const q=await read();if(live&&!running.current){setQuote(q);setQuoteError('');}
   }catch(e){if(live&&!running.current){setQuote(null);setQuoteError(gameErrorText(language,e,'Exchange unavailable.'));}}
   finally{reading=false;if(live)setQuoteLoading(false);}
  };
  void load();const sub=AppState.addEventListener('change',status=>{if(status==='active')void load();});
  const timer=setInterval(()=>{if(AppState.currentState==='active')void load();},30_000);
  return()=>{live=false;sub.remove();clearInterval(timer);};
 },[characterId,scope,hasLights,refreshNonce]);
 const max=quote?.mode==='tokens'?Math.floor(Math.min(quote.stock,quote.tokenLightsRemaining,1000)/10)*10:quote?.mode==='gold'?Math.min(quote.stock,1000):0;
 const step=quote?.mode==='gold'?1:10;
 const chosen=Math.min(max,Math.max(step,Math.floor(quantity/step)*step));
 const redeem=async()=>{
  if(!supabase||running.current||gameplayBusy||!ready||(!pending&&(quoteLoading||!quote||quote.mode==='closed'||chosen<step)))return;
  running.current=true;setBusy(true);setError('');setNotice('');
  try{
   const {data:{session}}=await supabase.auth.getSession();if(!session||(scope&&scope!==session.user.id))throw Error('Sign in to exchange lights.');
   const key=storageKey(session.user.id),raw=await AsyncStorage.getItem(key),stored:unknown=raw?JSON.parse(raw):null;
   if(stored!==null&&!isPending(stored))throw Error('Saved exchange could not be read. Contact support.');
   if(!stored&&(!quote||quote.mode==='closed'||quote.characterId!==characterId||!characterId))throw Error('Refresh the exchange first.');
   if(!stored&&quote?.mode==='gold'){
    if(!await onCommand({type:'event_light_gold',args:{characterId,quantity:chosen}}))throw Error('Exchange could not be confirmed. Refresh and retry.');
    if(mounted.current){setNotice(gl('Exchange confirmed.')+' +'+chosen.toLocaleString(language)+' '+gl('Gold'));try{const next=await read();if(mounted.current)setQuote(next);}catch{if(mounted.current)setQuote(null);}}
    return;
   }
   const request:Pending=isPending(stored)?stored:{characterId:characterId!,mode:'tokens',quantity:chosen,requestKey:'fx-'+Crypto.randomUUID()};
   if(!stored){await AsyncStorage.setItem(key,JSON.stringify(request));if(mounted.current)setPending(request);}
   const {data,error}=await supabase.rpc('frostfall_light_exchange_redeem_2026',{p_character_id:request.characterId,p_mode:request.mode,p_quantity:request.quantity,p_request_key:request.requestKey});
   if(error){
    const definite:Record<string,string>={LIGHT_EXCHANGE_INVALID:'Invalid exchange amount.',LIGHT_EXCHANGE_CHARACTER_CHANGED:'Your active character changed. Refresh the exchange.',LIGHT_EXCHANGE_CLOSED:'The exchange is closed.',LIGHT_EXCHANGE_LIMIT:'Your seasonal exchange limit has been reached.',LIGHT_EXCHANGE_PROTECTED:'Unlock and unfavorite your lights first.',LIGHT_EXCHANGE_STOCK:'Not enough unlocked Christmas Lights.'};
    if(error.code==='P0001'&&definite[error.message]){await AsyncStorage.removeItem(key);if(mounted.current)setPending(null);throw Error(definite[error.message]);}
    throw Error('Exchange confirmation unavailable. Retry the saved exchange.');
   }
   const expected=request.quantity/2;
   if(!data||data.characterId!==request.characterId||data.mode!==request.mode||data.quantity!==request.quantity||data.reward!==expected||data.requestKey!==request.requestKey)throw Error('Exchange confirmation unavailable. Retry the saved exchange.');
   // Keep the receipt retryable until authoritative refresh succeeds.
   await refresh();await AsyncStorage.removeItem(key);
   if(mounted.current){setPending(null);setNotice(gl('Exchange confirmed.')+' +'+expected.toLocaleString(language)+' '+gl('Frostbell Tokens'));try{const next=await read();if(mounted.current)setQuote(next);}catch{if(mounted.current)setQuote(null);}}
  }catch(e){if(mounted.current)setError(gameErrorText(language,e,'Exchange unavailable.'));}
  finally{running.current=false;if(mounted.current){setBusy(false);setQuoteLoading(false);}}
 };
 if(!hasLights&&!pending&&!notice&&!error)return null;
 const tokenIcon=liveEventVisuals('frostfall').commonCurrencyIcon;
 const tokenArtwork=tokenIcon?<Image source={tokenIcon} accessible={false} fadeDuration={0} resizeMode="contain" style={{width:24,height:24}}/>:null;
 const fmt=(n:number)=>n.toLocaleString(language);
 const payoutMode=pending?'tokens':quote?.mode;
 const payoutQuantity=pending?pending.quantity:chosen;
 const amountPreview=(amount:number,mode:Mode)=>(
  <View style={{flexDirection:'row',alignItems:'center',gap:6,backgroundColor:C.panel2,borderRadius:8,borderWidth:1,borderColor:C.line,padding:6}}>
   <View style={{flex:1,minWidth:0,flexDirection:'row',alignItems:'center',gap:6}}><ItemArtwork itemId={ITEM} size={24}/><View style={{flex:1}}><Text style={{color:C.text,fontSize:17,fontWeight:'800',fontVariant:['tabular-nums']}}>{fmt(amount)}</Text><Text style={{color:C.muted,fontSize:11}}>{gl('Christmas Lights')}</Text></View></View>
   <Text accessible={false} style={{color:C.muted,fontSize:17}}>→</Text>
   <View style={{flex:1,minWidth:0,flexDirection:'row',alignItems:'center',gap:6}}>{mode==='tokens'?tokenArtwork:<GoldIcon size={24}/>}<View style={{flex:1}}><Text style={{color:C.accent,fontSize:17,fontWeight:'800',fontVariant:['tabular-nums']}}>{fmt(mode==='tokens'?amount/2:amount)}</Text><Text style={{color:C.muted,fontSize:11}}>{gl(mode==='tokens'?'Frostbell Tokens':'Gold')}</Text></View></View>
  </View>);
 return <Panel accentColor={C.lineStrong}>
  <View style={{flexDirection:'row',alignItems:'center',gap:8}}><ItemArtwork itemId={ITEM} size={28}/><View style={{flex:1,minWidth:0}}><Text accessibilityRole="header" style={{color:C.text,fontSize:15,fontWeight:'800'}}>{gl('Winter Hearth Exchange')}</Text>{quote?.mode==='tokens'||quote?.mode==='gold'?<Text style={{color:C.muted,fontSize:12}}>{quote.mode==='tokens'?gl('10 Christmas Lights')+' → '+gl('5 Frostbell Tokens'):gl('1 Christmas Light')+' → '+gl('1 Gold')}</Text>:null}</View></View>
  {notice?<Text accessibilityLiveRegion="polite" style={{color:C.good,fontSize:13,fontWeight:'700'}}>{notice}</Text>:null}
  {error?<Text accessibilityRole="alert" style={{color:C.warning,fontSize:12}}>{gl(error)}</Text>:null}
  {pending?<><Text style={{color:C.warning,fontSize:12,fontWeight:'700'}}>{gl('Saved exchange')}{pending.characterId!==characterId?' · '+gl('Saved exchange from another character.'):''}</Text>{amountPreview(pending.quantity,'tokens')}<GameButton compact title={gl('Retry saved exchange')} loading={busy} disabled={busy||gameplayBusy||!ready} onPress={()=>redeem()}/></>:null}
  {!pending&&quoteLoading&&!quote?<View style={{flexDirection:'row',alignItems:'center',gap:8}}><ActivityIndicator color={C.accent} size="small"/><Text accessibilityLiveRegion="polite" style={{color:C.muted,fontSize:12}}>{gl('Loading exchange…')}</Text></View>:null}
  {!pending&&quoteError?<><Text accessibilityRole="alert" style={{color:C.warning,fontSize:12}}>{gl(quoteError)}</Text><GameButton compact tone="secondary" title={gl('Refresh exchange')} disabled={busy||gameplayBusy||quoteLoading} onPress={()=>setRefreshNonce(v=>v+1)}/></>:null}
  {!pending&&quote?.mode==='closed'?<Text style={{color:C.muted,fontSize:12}}>{gl('Exchange surplus Christmas Lights after your guild completes Winter Hearth, or during the final claim window.')}{' '+gl('The gold exchange opens after Frostfall claims close.')}</Text>:null}
  {!pending&&quote&&(quote.mode==='tokens'||quote.mode==='gold')?<>
   <View style={{flexDirection:'row',flexWrap:'wrap',justifyContent:'space-between',gap:4}}><Text style={{color:C.muted,fontSize:12}}>{countText(language,fmt(quote.stock),gl('available'))}</Text>{quote.mode==='tokens'?<Text style={{color:C.muted,fontSize:12}}>{fmt(quote.tokenLightsRemaining)} {gl('seasonal allowance remaining')}</Text>:null}</View>
   {max>0&&payoutMode&&payoutMode!=='closed'?<>
    <View style={{flexDirection:'row',alignItems:'center',gap:6}}>{[step,step*5,max].filter((v,i,a)=>v<=max&&a.indexOf(v)===i).map(v=><GameButton key={v} style={{flex:1}} compact tone="secondary" selected={chosen===v} title={v===max?gl('Max'):fmt(v)} accessibilityLabel={v===max?gl('Max')+' '+fmt(v):fmt(v)} disabled={busy||gameplayBusy||quoteLoading||!ready} onPress={()=>setQuantity(v)}/>)}</View>
    {amountPreview(payoutQuantity,payoutMode)}
    <GameButton compact title={gl('Exchange')} loading={busy} disabled={busy||gameplayBusy||quoteLoading||!ready} onPress={()=>redeem()}/>
   </>:<Text style={{color:C.muted,fontSize:12}}>{gl(quote.mode==='tokens'&&quote.tokenLightsRemaining<10?'Your seasonal exchange limit has been reached.':quote.mode==='tokens'&&quote.stock>0?'At least 10 unlocked Christmas Lights are needed.':'No unlocked Christmas Lights.')}</Text>}
  </>:null}
 </Panel>;
}
