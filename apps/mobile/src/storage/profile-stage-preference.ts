import AsyncStorage from '@react-native-async-storage/async-storage';
import {useEffect,useSyncExternalStore} from 'react';

// Presentation preference only: shared by all customization tabs and local to this device.
const KEY='veldryn.device.profile-stage-expanded.v1';
let expanded=true;
let loaded=false;
let loadTask:Promise<void>|undefined;
let writeQueue:Promise<void>=Promise.resolve();
const listeners=new Set<()=>void>();
const subscribe=(listener:()=>void)=>{listeners.add(listener);return()=>{listeners.delete(listener)}};
const getSnapshot=()=>expanded;
function publish(next:boolean){
 if(expanded===next)return;
 expanded=next;
 for(const listener of listeners)listener();
}
function loadPreference():Promise<void>{
 if(loaded)return Promise.resolve();
 if(!loadTask)loadTask=(async()=>{
  try{
   const saved=await AsyncStorage.getItem(KEY);
   // A user tap while storage is loading always wins over an older saved value.
   if(!loaded&&(saved==='expanded'||saved==='collapsed'))publish(saved==='expanded');
  }catch{/* Keep the default when device storage is unavailable. */}
  finally{loaded=true}
 })();
 return loadTask;
}
function togglePreference(){
 const next=!expanded;
 loaded=true;
 publish(next);
 // Serialize writes so rapid toggles cannot persist in reverse order.
 writeQueue=writeQueue.then(()=>AsyncStorage.setItem(KEY,next?'expanded':'collapsed')).catch(()=>{});
}
export function useProfileStagePreference():readonly [boolean,()=>void]{
 const value=useSyncExternalStore(subscribe,getSnapshot,getSnapshot);
 useEffect(()=>{void loadPreference()},[]);
 return [value,togglePreference];
}
