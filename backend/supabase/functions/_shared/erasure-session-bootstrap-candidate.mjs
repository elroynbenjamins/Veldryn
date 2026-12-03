// REVIEW ONLY: not mounted, bundled, or deployed. Never pass a transaction client.
const UUID=/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

// Only decode claims after the SAME bearer has passed the existing trusted
// Supabase Auth /user authenticator. Decoding is not signature verification.
function boundSession(token,accountId){
 if(typeof token!=='string'||token.length>16384||!UUID.test(accountId))return null;
 const parts=token.split('.');
 if(parts.length!==3||!parts.every(p=>p.length>0&&/^[A-Za-z0-9_-]+$/.test(p)))return null;
 try{
  const b64=parts[1].replace(/-/g,'+').replace(/_/g,'/');
  const raw=atob(b64+'='.repeat((4-b64.length%4)%4));
  const claims=JSON.parse(new TextDecoder('utf-8',{fatal:true}).decode(Uint8Array.from(raw,c=>c.charCodeAt(0))));
  if(claims.sub!==accountId||typeof claims.session_id!=='string'||!UUID.test(claims.session_id)||claims.role!=='authenticated')return null;
  return claims.session_id;
 }catch{return null;}
}

// Supply an independently authenticated player verifier (the existing
// authenticatePlayer from backend/online/edge.ts is the intended port).
// This wrapper is opt-in; disabled behavior is the original authenticator.
// No provisioning on invalid tokens, failed identity binding or unavailable DB.
export function createProvisionedPlayerAuthenticator({enabled=false,authenticatePlayer,bootstrapCommitted}){
 if(typeof authenticatePlayer!=='function')throw Error('AUTHENTICATOR_REQUIRED');
 if(enabled===true&&typeof bootstrapCommitted!=='function')throw Error('ERASURE_BOOTSTRAP_NOT_CONFIGURED');
 return async token=>{
  const player=await authenticatePlayer(token);
  if(!player||enabled!==true)return player;
  const sessionId=boundSession(token,player.accountId);
  if(!sessionId)return null;
  // A DB error propagates to the existing 503 path. It must not bypass the gate.
  // Never cache success: session/fence status changes across requests.
  if(await bootstrapCommitted(player.accountId,sessionId)!==true)return null;
  return player;
 };
}

export function createSessionBootstrapStore({autocommitPool}){
 if(typeof autocommitPool?.query!=='function')throw Error('ERASURE_BOOTSTRAP_STORE_UNAVAILABLE');
 return async(accountId,sessionId)=>{
  if(!UUID.test(accountId)||!UUID.test(sessionId))return false;
  const result=await autocommitPool.query('select private.erasure_bootstrap_session_candidate($1::uuid,$2::uuid) as allowed',[accountId,sessionId]);
  if(!Array.isArray(result?.rows)||result.rows.length!==1||typeof result.rows[0].allowed!=='boolean')throw Error('ERASURE_BOOTSTRAP_INVALID_RESULT');
  return result.rows[0].allowed;
 };
}
