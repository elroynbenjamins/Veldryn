// REVIEW ONLY. Not mounted or deployed.
function legacyAnonKey(key){
 try{
  const p=key.split('.');
  if(p.length!==3||!p.every(v=>/^[A-Za-z0-9_-]+$/.test(v)))return false;
  const alphabet='ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-_';
  let bits=0,n=0,raw='';
  for(const c of p[1]){bits=(bits<<6)|alphabet.indexOf(c);n+=6;if(n>=8){n-=8;raw+=String.fromCharCode((bits>>n)&255);}}
  return JSON.parse(raw).role==='anon';
 }catch{return false;}
}
export function createSelfBootstrapAuthenticator({enabled=false,authenticatePlayer,projectUrl,publishableKey,fetchImpl}){
 if(typeof authenticatePlayer!=='function')throw Error('AUTHENTICATOR_REQUIRED');
 if(enabled!==true)return authenticatePlayer;
 if(typeof projectUrl!=='string'||!/^https:\/\/[a-z0-9-]+\.supabase\.co$/.test(projectUrl)||typeof publishableKey!=='string'||!publishableKey||typeof fetchImpl!=='function')throw Error('ERASURE_SELF_BOOTSTRAP_NOT_CONFIGURED');
 // The supplied key MUST be a public/anon key, never a secret/service key.
 // Key format screening is not authentication; the provider validates keys.
 if(!publishableKey.startsWith('sb_publishable_')&&!legacyAnonKey(publishableKey))throw Error('ERASURE_SELF_BOOTSTRAP_KEY_REQUIRED');
 return async token=>{
  const player=await authenticatePlayer(token);
  if(!player)return null;
  if(typeof token!=='string'||token.length>16384||!/^[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+$/.test(token))return null;
  // Same verified bearer; no accountId, sessionId or metadata from caller.
  // Database independently derives caller from gateway-validated claims.
  const response=await fetchImpl(projectUrl+'/rest/v1/rpc/erasure_bootstrap_self_candidate',{
   method:'POST',headers:{apikey:publishableKey,Authorization:'Bearer '+token,'Content-Type':'application/json'},body:'{}',redirect:'error'
  });
  if(!response.ok)throw Error('ERASURE_SELF_BOOTSTRAP_UNAVAILABLE');
  const value=await response.json();
  if(typeof value!=='boolean')throw Error('ERASURE_SELF_BOOTSTRAP_INVALID_RESULT');
  return value?player:null;
 };
}
