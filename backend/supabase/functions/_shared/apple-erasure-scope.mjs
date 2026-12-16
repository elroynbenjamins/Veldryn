// Server-owned configuration only; never construct from client request data.
// Production capture requires an independent explicit pilot gate and one
// allowlisted disposable account. Staging behavior remains unchanged.
export const APPLE_ERASURE_STAGING_URL='https://iqfmmpvwanvvmxcftfxw.supabase.co';
export const APPLE_ERASURE_PRODUCTION_URL='https://nyjwigipamnvpdvpauuv.supabase.co';
export const APPLE_ERASURE_CLIENT_ID='com.elroybenjamins.veldryn';
const UUID=/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
export function appleErasureScopeEnabled(config){
 if(config?.enabled!==true||config?.clientId!==APPLE_ERASURE_CLIENT_ID)return false;
 return config.supabaseUrl===APPLE_ERASURE_STAGING_URL||
  (config.supabaseUrl===APPLE_ERASURE_PRODUCTION_URL&&config.productionPilot===true&&typeof config.qaAccountId==='string'&&UUID.test(config.qaAccountId));
}
export function appleErasureAccountAllowed(config,accountId){
 if(!appleErasureScopeEnabled(config)||typeof accountId!=='string'||!UUID.test(accountId))return false;
 return config.supabaseUrl===APPLE_ERASURE_STAGING_URL||accountId.toLowerCase()===config.qaAccountId.toLowerCase();
}
