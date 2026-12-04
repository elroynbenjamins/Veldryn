import AsyncStorage from '@react-native-async-storage/async-storage';
import {useEffect,useState} from 'react';
import {gameAlert} from '../core/game-alerts';
import type {EffectQualityV2} from '../content/skill-effects-v2';
const KEY='veldryn.device.combat-effects.v2';
const valid=(value:unknown):value is EffectQualityV2=>value==='off'||value==='minimal'||value==='standard'||value==='enhanced';
let quality:EffectQualityV2='standard',loaded=false,loading:Promise<void>|undefined;
let queue:Promise<void>=Promise.resolve(),revision=0;
const listeners=new Set<(value:EffectQualityV2)=>void>();
const notify=()=>{for(const fn of listeners)fn(quality);};
function load():Promise<void>{
 if(loaded)return Promise.resolve();
 if(loading)return loading;
 loading=Promise.resolve().then(async()=>{
  try{const saved=await AsyncStorage.getItem(KEY);if(!loaded&&valid(saved))quality=saved;}catch{/* use defaults */}
  if(!loaded){loaded=true;notify();}
 }).finally(()=>{loading=undefined;});
 return loading;
}
export async function setCombatEffectQualityV2(next:EffectQualityV2):Promise<void>{
 if(!valid(next))return;
 quality=next;loaded=true;notify();
 const current=++revision;
 const write=queue.catch(()=>{}).then(()=>AsyncStorage.setItem(KEY,next));queue=write;
 try{await write;}catch{if(current===revision)gameAlert.alert('Setting not saved','Combat effects changed for this session, but could not be saved to your device.');}
}
export function useCombatEffectQualityV2():EffectQualityV2{
 const [value,setValue]=useState(quality);
 useEffect(()=>{listeners.add(setValue);setValue(quality);void load();return()=>{listeners.delete(setValue);};},[]);
 return value;
}
