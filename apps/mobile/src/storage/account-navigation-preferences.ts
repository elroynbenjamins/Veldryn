import AsyncStorage from '@react-native-async-storage/async-storage';
import {useEffect,useRef,useState} from 'react';
import {ACCOUNT_LAYOUTS,DEFAULT_ACCOUNT_LAYOUT,normalizeAccountLayout,accountNavigationReveal,PROGRESSIVE_ACCOUNT_DESTINATIONS,type AccountLayout,type ProgressiveAccountDestination} from '../core/account-navigation-layout';
const LAYOUT_KEY='veldryn.device.account-layout.v1';
let layout:AccountLayout=DEFAULT_ACCOUNT_LAYOUT,loaded=false,loading:Promise<void>|undefined;
let queue:Promise<unknown>=Promise.resolve(),revision=0;
const listeners=new Set<(value:AccountLayout)=>void>();
const publish=()=>{for(const listener of listeners)listener(layout);};
export function loadAccountLayout():Promise<void>{
 if(loaded)return Promise.resolve();
 if(loading)return loading;
 loading=Promise.resolve().then(async()=>{
  try{const saved=await AsyncStorage.getItem(LAYOUT_KEY);if(!loaded)layout=normalizeAccountLayout(saved);}catch{/* default */}
  if(!loaded){loaded=true;publish();}
 }).finally(()=>{loading=undefined;});
 return loading;
}
export async function setAccountLayout(next:AccountLayout):Promise<boolean>{
 if(!ACCOUNT_LAYOUTS.includes(next))return false;
 layout=next;loaded=true;publish();
 const rev=++revision,write=queue.catch(()=>{}).then(()=>AsyncStorage.setItem(LAYOUT_KEY,next));queue=write;
 try{await write;return true;}catch{return rev!==revision;}
}
export function useAccountLayout():AccountLayout{
 const [value,setValue]=useState(layout);
 useEffect(()=>{listeners.add(setValue);setValue(layout);void loadAccountLayout();return()=>{listeners.delete(setValue);};},[]);
 return value;
}
/** Device-only scoped notice receipts. Serialize reads and writes to avoid a
 * duplicate after a quick tab switch. Never use these receipts for eligibility. */
const noticeSeenByScope=new Map<string,ProgressiveAccountDestination[]>();
const noticeQueueByScope=new Map<string,Promise<unknown>>();
const keyFor=(scope:string)=>'veldryn.device.account-navigation-reveals.v1:'+encodeURIComponent(scope);
function decode(raw:string|null):ProgressiveAccountDestination[]|null{
 if(raw===null)return null;
 try{const parsed=JSON.parse(raw);return Array.isArray(parsed)?PROGRESSIVE_ACCOUNT_DESTINATIONS.filter(id=>parsed.includes(id)):null;}catch{return null;}
}
export function observeAccountNavigationReveal(scope:string,available:readonly ProgressiveAccountDestination[]):Promise<ProgressiveAccountDestination[]>{
 if(!scope)return Promise.resolve([]);
 const next=(noticeQueueByScope.get(scope)??Promise.resolve()).catch(()=>{}).then(async()=>{
  const previous=noticeSeenByScope.get(scope)??await AsyncStorage.getItem(keyFor(scope)).then(decode).catch(()=>null);
  const result=accountNavigationReveal(previous,available);
  noticeSeenByScope.set(scope,result.seen);
  try{await AsyncStorage.setItem(keyFor(scope),JSON.stringify(result.seen));}catch{/* memory still prevents repetition in this session */}
  return result.newDestinations;
 });
 noticeQueueByScope.set(scope,next);
 return next;
}
/** Existing feature-unlock popup acknowledged by the player. If the device
 * has never observed this account, let its first observation seed silently. */
export function acknowledgeAccountNavigationReveal(scope:string|undefined,id:ProgressiveAccountDestination):Promise<void>{
 if(!scope)return Promise.resolve();
 const next=(noticeQueueByScope.get(scope)??Promise.resolve()).catch(()=>{}).then(async()=>{
  const previous=noticeSeenByScope.get(scope)??await AsyncStorage.getItem(keyFor(scope)).then(decode).catch(()=>null);
  if(previous===null)return;
  const seen=accountNavigationReveal(previous,[id]).seen;
  noticeSeenByScope.set(scope,seen);
  try{await AsyncStorage.setItem(keyFor(scope),JSON.stringify(seen));}catch{/* memory receipt */}
 });
 noticeQueueByScope.set(scope,next);
 return next;
}
export function useAccountNavigationReveal(scope:string|undefined,available:readonly ProgressiveAccountDestination[],popupDestinations:readonly ProgressiveAccountDestination[]=[]){
 const [notice,setNotice]=useState<{scope:string;ids:ProgressiveAccountDestination[]}|null>(null);
 const mounted=useRef(false),currentScope=useRef(scope),popupSeen=useRef(new Set<ProgressiveAccountDestination>());
 if(currentScope.current!==scope){currentScope.current=scope;popupSeen.current=new Set();}
 for(const id of popupDestinations)popupSeen.current.add(id);
 const signature=available.join('|'),popupSignature=popupDestinations.join('|');
 useEffect(()=>{mounted.current=true;return()=>{mounted.current=false;};},[]);
 useEffect(()=>{
  if(!scope)return;
  const ids=PROGRESSIVE_ACCOUNT_DESTINATIONS.filter(id=>signature.split('|').includes(id));
  void observeAccountNavigationReveal(scope,ids).then(revealed=>{
   // Merge concurrent real unlock transitions rather than losing the first
   // notification during another state refresh. Never cross account scope.
   if(!mounted.current||currentScope.current!==scope)return;
   const contextual=revealed.filter(id=>!popupSeen.current.has(id));
   if(contextual.length)setNotice(current=>({scope,ids:[...new Set([...(current?.scope===scope?current.ids:[]),...contextual])]}));
  });
 },[scope,signature]);
 useEffect(()=>{if(popupSignature)setNotice(current=>current&&current.scope===scope?{...current,ids:current.ids.filter(id=>!popupSeen.current.has(id))}:current);},[scope,popupSignature]);
 return {ids:notice?.scope===scope?(notice?.ids??[]).filter(id=>!popupSeen.current.has(id)):[],dismiss:()=>setNotice(null)};
}
