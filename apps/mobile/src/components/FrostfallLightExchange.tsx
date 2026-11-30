import {useEffect,useRef,useState} from 'react';
import {AppState,Text,View} from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import * as Crypto from 'expo-crypto';
import {supabase} from '../online/supabase';
import {GameButton} from './GameButton';
import {Panel} from './Panel';
import {useGameTheme} from '../theme/ThemeContext';
import {useGameLanguage} from '../i18n/GameLanguageProvider';
import {localizeGameplay} from '../i18n/gameplay';
import type {GameState} from '../core/types';
import type {GameCommand} from '../core/game-commands';

type Mode='tokens'|'gold';
type Quote={mode:Mode|'closed';stock:number;tokenLightsRemaining:number;characterId?:string};
type Pending={characterId:string;mode:Mode;quantity:number;requestKey:string};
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
 const characterId=state.character?.id;
 const hasLights=state.inventory.stacks.some(x=>x.itemId===ITEM&&x.quantity>0);
 const scope=state.account.longTermAccountScopeId;
 const storageKey=(accountId:string)=>'frostfall-light-exchange-2026:'+accountId;
 const read=async()=>{if(!supabase)throw Error('Exchange unavailable.');const {data,error}=await supabase.rpc('frostfall_light_exchange_snapshot_2026');if(error)throw Error('Exchange unavailable.');return quoteFrom(data);};
 useEffect(()=>{mounted.current=true;return()=>{mounted.current=false;};},[]);
 useEffect(()=>{
  let live=true;setQuote(null);setReady(false);setPending(null);setError('');setNotice('');
  if(!supabase||!characterId)return()=>{live=false;};
  const load=async()=>{try{
   const {data:{session}}=await supabase!.auth.getSession();if(!session||!live)return;
   if(scope&&scope!==session.user.id)return;
   const raw=await AsyncStorage.getItem(storageKey(session.user.id));
   const saved:unknown=raw?JSON.parse(raw):null;
   if(saved!==null&&!isPending(saved))throw Error('Saved exchange could not be read. Contact support.');
   if(live){setPending(isPending(saved)?saved:null);setReady(true);}
   if(!hasLights&&!saved)return;
   const q=await read();if(live)setQuote(q);
  }catch(e){if(live)setError(e instanceof Error?e.message:'Exchange unavailable.');}};
  void load();const sub=AppState.addEventListener('change',status=>{if(status==='active'&&!running.current)void load();});
  const timer=setInterval(()=>{if(!running.current)void load();},30_000);
  return()=>{live=false;sub.remove();clearInterval(timer);};
 },[characterId,scope,hasLights]);
 const max=quote?.mode==='tokens'?Math.floor(Math.min(quote.stock,quote.tokenLightsRemaining,1000)/10)*10:quote?.mode==='gold'?Math.min(quote.stock,1000):0;
 const step=quote?.mode==='gold'?1:10;
 const chosen=Math.min(max,Math.max(step,Math.floor(quantity/step)*step));
 const redeem=async()=>{
  if(!supabase||running.current||gameplayBusy||!ready||(!pending&&(!quote||quote.mode==='closed'||chosen<step)))return;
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
   const request:Pending=isPending(stored)?stored:{characterId:characterId!,mode:quote!.mode as Mode,quantity:chosen,requestKey:'fx-'+Crypto.randomUUID()};
   if(!stored){await AsyncStorage.setItem(key,JSON.stringify(request));if(mounted.current)setPending(request);}
   const {data,error}=await supabase.rpc('frostfall_light_exchange_redeem_2026',{p_character_id:request.characterId,p_mode:request.mode,p_quantity:request.quantity,p_request_key:request.requestKey});
   if(error){
    const definite:Record<string,string>={LIGHT_EXCHANGE_INVALID:'Invalid exchange amount.',LIGHT_EXCHANGE_CHARACTER_CHANGED:'Your active character changed. Refresh the exchange.',LIGHT_EXCHANGE_CLOSED:'The exchange is closed.',LIGHT_EXCHANGE_LIMIT:'Your seasonal exchange limit has been reached.',LIGHT_EXCHANGE_PROTECTED:'Unlock and unfavorite your lights first.',LIGHT_EXCHANGE_STOCK:'Not enough unlocked Christmas Lights.'};
    if(error.code==='P0001'&&definite[error.message]){await AsyncStorage.removeItem(key);if(mounted.current)setPending(null);throw Error(definite[error.message]);}
    throw Error('Exchange confirmation unavailable. Retry the saved exchange.');
   }
   const expected=request.mode==='tokens'?request.quantity/2:request.quantity;
   if(!data||data.characterId!==request.characterId||data.mode!==request.mode||data.quantity!==request.quantity||data.reward!==expected||data.requestKey!==request.requestKey)throw Error('Exchange confirmation unavailable. Retry the saved exchange.');
   // Keep the receipt retryable until authoritative refresh succeeds.
   await refresh();await AsyncStorage.removeItem(key);
   if(mounted.current){setPending(null);setNotice(gl('Exchange confirmed.')+' +'+expected.toLocaleString(language)+' '+gl(request.mode==='tokens'?'Frostbell Tokens':'Gold'));try{const next=await read();if(mounted.current)setQuote(next);}catch{if(mounted.current)setQuote(null);}}
  }catch(e){if(mounted.current)setError(e instanceof Error?e.message:'Exchange unavailable.');}
  finally{running.current=false;if(mounted.current)setBusy(false);}
 };
 if(!hasLights&&!pending&&!notice)return null;
 return <Panel accentColor={C.accent}><Text accessibilityRole="header" style={{color:C.text,fontSize:15,fontWeight:'800'}}>{gl('Winter Hearth Exchange')}</Text>
  <Text style={{color:C.muted,fontSize:12}}>{gl('Exchange surplus Christmas Lights after your guild completes Winter Hearth, or during the final claim window.')}</Text>
  {quote?.mode==='tokens'?<><Text style={{color:C.text,fontSize:13,fontWeight:'700'}}>{gl('10 Christmas Lights')} → {gl('5 Frostbell Tokens')}</Text><Text style={{color:C.muted,fontSize:12}}>{quote.stock.toLocaleString(language)} {gl('available')} · {quote.tokenLightsRemaining.toLocaleString(language)} {gl('seasonal allowance remaining')}</Text></>:quote?.mode==='gold'?<><Text style={{color:C.text,fontSize:13,fontWeight:'700'}}>{gl('1 Christmas Light')} → {gl('1 Gold')}</Text><Text style={{color:C.muted,fontSize:12}}>{quote.stock.toLocaleString(language)} {gl('available')}</Text></>:<Text style={{color:C.muted,fontSize:12}}>{gl('Exchange locked until eligible. After the claim window, leftover lights can be redeemed for Gold.')}</Text>}
  {max>0&&!pending?<><View style={{flexDirection:'row',alignItems:'center',gap:6}}>{[step,step*5,max].filter((v,i,a)=>v<=max&&a.indexOf(v)===i).map(v=><View key={v} style={{flex:1}}><GameButton title={v===max?gl('Max'):String(v)} disabled={busy||gameplayBusy} onPress={()=>setQuantity(v)}/></View>)}</View><Text style={{color:C.text,fontSize:13}}>{chosen} → {quote?.mode==='tokens'?chosen/2:chosen} {gl(quote?.mode==='tokens'?'Frostbell Tokens':'Gold')}</Text></>:null}
  {pending||max>0?<GameButton title={gl(pending?'Retry saved exchange':'Exchange')} disabled={busy||gameplayBusy||!ready} onPress={()=>void redeem()}/>:null}
  {notice?<Text style={{color:C.good,fontSize:12}}>{notice}</Text>:null}{error?<Text style={{color:C.warning,fontSize:12}}>{gl(error)}</Text>:null}
 </Panel>;
}
