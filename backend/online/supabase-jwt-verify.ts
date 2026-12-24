/**
 * Local check of a Supabase access token (ES256), for answers that hold no player data.
 *
 * It proves who signed the token and that it has not expired. It cannot see a sign-out, ban or deletion
 * before the token expires (at most one hour). Writes, money, admin and private saves must keep asking
 * `/auth/v1/user`.
 *
 * `invalid` is a proven refusal. `unknown` means "not decided here": the caller asks Auth, as before.
 */
export type LocalJwtResult={accountId:string}|'invalid'|'unknown';
type Key={kid:string;key:CryptoKey};
const KEYS_TTL_MS=600_000,KEYS_RETRY_MS=30_000,CLOCK_SKEW_S=60;
const UUID=/^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/i;
const bytes=(part:string):Uint8Array<ArrayBuffer>|null=>{
 if(!/^[A-Za-z0-9_-]+$/.test(part))return null;
 try{const raw=atob(part.replace(/-/g,'+').replace(/_/g,'/')),out=new Uint8Array(raw.length);for(let i=0;i<raw.length;i++)out[i]=raw.charCodeAt(i);return out;}catch{return null;}
};
const object=(part:string):Record<string,unknown>|null=>{
 const raw=bytes(part);if(!raw)return null;
 try{const value:unknown=JSON.parse(new TextDecoder('utf-8',{fatal:true}).decode(raw));return value&&typeof value==='object'&&!Array.isArray(value)?value as Record<string,unknown>:null;}catch{return null;}
};

export function supabaseJwtVerifier(projectUrl:string,options:{fetch?:typeof fetch;now?:()=>number}={}){
 const now=options.now??Date.now,issuer=projectUrl+'/auth/v1';
 let keys:Key[]=[],readAt=-Infinity,triedAt=-Infinity,pending:Promise<void>|undefined;
 const load=()=>{
  if(pending)return pending;
  triedAt=now();
  return pending=read().finally(()=>{pending=undefined;});
 };
 const read=async()=>{
  const at=triedAt;
  try{
   const response=await (options.fetch??fetch)(issuer+'/.well-known/jwks.json',{signal:AbortSignal.timeout(3000)});
   if(!response.ok)return;
   const body=await response.json() as {keys?:unknown};if(!Array.isArray(body?.keys))return;
   const next:Key[]=[];
   for(const row of body.keys as (JsonWebKey&{kid?:unknown})[]){
    if(!row||row.kty!=='EC'||row.crv!=='P-256'||typeof row.kid!=='string'||!row.kid||(row.alg!==undefined&&row.alg!=='ES256')||(row.use!==undefined&&row.use!=='sig'))continue;
    next.push({kid:row.kid,key:await crypto.subtle.importKey('jwk',{kty:'EC',crv:'P-256',x:row.x,y:row.y},{name:'ECDSA',namedCurve:'P-256'},false,['verify'])});
   }
   keys=next;readAt=at;
  }catch{/* Auth stays the fallback; the next attempt is at most 30 seconds away. */}
 };
 const fresh=()=>{const age=now()-readAt;return age>=0&&age<KEYS_TTL_MS;};
 const find=(kid:string)=>fresh()?keys.find(row=>row.kid===kid)?.key:undefined;
 return async(token:string):Promise<LocalJwtResult>=>{
  const parts=token.length<=8192?token.split('.'):[];
  if(parts.length!==3)return 'invalid';
  const header=object(parts[0]),claims=object(parts[1]),signature=bytes(parts[2]);
  if(!header||!claims||!signature||header.crit!==undefined)return 'invalid';
  if(header.alg!=='ES256'){
   // Unsigned tokens are refused. Another real algorithm is never accepted here, but Auth may know its key.
   return typeof header.alg==='string'&&/^(?:HS|RS|PS|ES)\d{3}$|^EdDSA$/.test(header.alg)?'unknown':'invalid';
  }
  if(typeof header.kid!=='string'||!header.kid||signature.length!==64)return 'invalid';
  const seconds=now()/1000,{iss,aud,role,exp,iat,nbf,sub}=claims;
  if(iss!==issuer||aud!=='authenticated'||role!=='authenticated'||typeof sub!=='string'||!UUID.test(sub))return 'invalid';
  if(typeof exp!=='number'||!(exp>seconds)||typeof iat!=='number'||!(iat<=seconds+CLOCK_SKEW_S)||(nbf!==undefined&&!(typeof nbf==='number'&&nbf<=seconds+CLOCK_SKEW_S)))return 'invalid';
  let key=find(header.kid);
  if(!key){
   // Join a running read, or start one at most every 30 seconds, so made-up key IDs cannot flood Auth.
   const wait=now()-triedAt;if(pending||wait<0||wait>=KEYS_RETRY_MS)await load();
   key=find(header.kid);
  }
  if(!key)return 'unknown';
  try{return await crypto.subtle.verify({name:'ECDSA',hash:'SHA-256'},key,signature,new TextEncoder().encode(parts[0]+'.'+parts[1]))?{accountId:sub.toLowerCase()}:'invalid';}
  catch{return 'unknown';}
 };
}
