import {releasePolicyPlatform} from './release-policy-platform';
import {APP_BUILD_INFO} from '../app-build';
import {currentNetworkMetricsRoute,networkRequestCategory,networkRequestMetricsEnabled,beginNetworkRequestMeasurement} from '../core/network-request-metrics';
type ReleaseBlock={error:'app_update_required'|'app_maintenance';policy:Record<string,unknown>};
const listeners=new Set<(block:ReleaseBlock)=>void>();
export function onReleaseBlocked(listener:(block:ReleaseBlock)=>void){listeners.add(listener);return()=>{listeners.delete(listener);};}
/** Also used by direct Edge requests, which bypass supabase-js. */
export const versionedFetch:typeof fetch=async(input,init)=>{
  const headers=new Headers(input instanceof Request?input.headers:undefined);
  new Headers(init?.headers).forEach((value,key)=>headers.set(key,value));
  headers.set('x-app-version',APP_BUILD_INFO.version);
  headers.set('x-app-platform',releasePolicyPlatform);
  const capture=networkRequestMetricsEnabled();
  const category=capture?networkRequestCategory(typeof input==='string'?input:input instanceof Request?input.url:String(input)):'';
  const finish=capture?beginNetworkRequestMeasurement(category,currentNetworkMetricsRoute()):undefined;
  const response=await fetch(input,{...init,headers}).then(result=>{finish?.(result.ok,result.headers.get('content-length'));return result;},error=>{finish?.(false);throw error;});
  if(response.status===426||response.status===503){
    try{const block=await response.clone().json();if((block.error==='app_update_required'||block.error==='app_maintenance')&&block.policy&&(releasePolicyPlatform!=='ios'||block.policy.platform==='ios'))for(const listener of listeners)listener(block);}catch{/* Ordinary service errors remain owned by the caller. */}
  }
  return response;
};
