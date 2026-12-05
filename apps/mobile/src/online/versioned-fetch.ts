import {Platform} from 'react-native';
import {APP_BUILD_INFO} from '../app-build';
import {currentNetworkMetricsRoute,networkRequestCategory,networkRequestMetricsEnabled,recordNetworkRequest} from '../core/network-request-metrics';
type ReleaseBlock={error:'app_update_required'|'app_maintenance';policy:Record<string,unknown>};
const listeners=new Set<(block:ReleaseBlock)=>void>();
export function onReleaseBlocked(listener:(block:ReleaseBlock)=>void){listeners.add(listener);return()=>{listeners.delete(listener);};}
/** Also used by direct Edge requests, which bypass supabase-js. */
export const versionedFetch:typeof fetch=async(input,init)=>{
  const headers=new Headers(input instanceof Request?input.headers:undefined);
  new Headers(init?.headers).forEach((value,key)=>headers.set(key,value));
  headers.set('x-app-version',APP_BUILD_INFO.version);
  headers.set('x-app-platform',Platform.OS==='android'?'android':'other');
  const capture=networkRequestMetricsEnabled();
  const category=capture?networkRequestCategory(typeof input==='string'?input:input instanceof Request?input.url:String(input)):'';
  const origin=capture?currentNetworkMetricsRoute():undefined,started=capture?Date.now():0;
  const response=await fetch(input,{...init,headers}).then(result=>{if(capture)recordNetworkRequest(category,Date.now()-started,result.ok,origin,result.headers.get('content-length'));return result;},error=>{if(capture)recordNetworkRequest(category,Date.now()-started,false,origin);throw error;});
  if(response.status===426||response.status===503){
    try{const block=await response.clone().json();if((block.error==='app_update_required'||block.error==='app_maintenance')&&block.policy)for(const listener of listeners)listener(block);}catch{/* Ordinary service errors remain owned by the caller. */}
  }
  return response;
};
