import type {TrainingConfig,TrainingResult,TrainingOptions} from '../core/training-grounds';
import {supabase,supabasePublicEndpoint,edgeFunctionRegionHeaders} from './supabase';
import {versionedFetch as fetch} from './versioned-fetch';
declare const process:{env:Record<string,string|undefined>};
const production='https://nyjwigipamnvpdvpauuv.supabase.co';
export function trainingPreviewBase(){
 const origin=supabasePublicEndpoint?.replace(/\/$/,'');
 if(typeof __DEV__==='undefined'||!__DEV__||process.env.EXPO_PUBLIC_TRAINING_GROUNDS_PREVIEW!=='true'||!origin||origin===production||!/^https:\/\/[a-z0-9-]+\.supabase\.co$/.test(origin))return undefined;
 return origin+'/functions/v1/training-grounds';
}
async function requestTraining<T>(characterId:string,route:'run'|'options',requestBody:unknown,version:string):Promise<T>{
 const base=trainingPreviewBase();if(!base||!supabase)throw Error('training_unavailable');
 const session=(await supabase.auth.getSession()).data.session;if(!session)throw Error('training_auth_required');
 const abort=new AbortController(),timeout=setTimeout(()=>abort.abort(),20000);
 try{
  const res=await fetch(base+'/v1/'+route,{method:'POST',signal:abort.signal,headers:{...edgeFunctionRegionHeaders,Authorization:'Bearer '+session.access_token,apikey:process.env.EXPO_PUBLIC_SUPABASE_ANON_KEY??'','Content-Type':'application/json'},body:JSON.stringify(requestBody)});
  const body=await res.json().catch(()=>null);
  if((await supabase.auth.getSession()).data.session?.user.id!==session.user.id)throw Error('training_unavailable');
  if(!res.ok)throw Error(typeof body?.error==='string'?body.error:'training_unavailable');
  if(body?.version!==version||body.characterId!==characterId||route==='run'&&(!Number.isFinite(body.durationMs)||!Array.isArray(body.breakdown))||route==='options'&&(!Array.isArray(body.skills)||!Array.isArray(body.selectedSkills)||![2,3].includes(body.slots)))throw Error('training_unavailable');
  return body as T;
 }finally{clearTimeout(timeout);}
}
export const runTrainingPreview=(characterId:string,config:TrainingConfig)=>requestTraining<TrainingResult>(characterId,'run',{characterId,config},'training-grounds-v1');
export const readTrainingPreviewOptions=(characterId:string)=>requestTraining<TrainingOptions>(characterId,'options',{characterId},'training-options-v1');
