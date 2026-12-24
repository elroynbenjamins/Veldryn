/**
 * Two auth-server answers must not be read against the device clock.
 *
 * 1. The server sends `expires_at` in server time, but auth-js compares it with the device
 *    clock. A phone running an hour fast then refreshes on every request. Without
 *    `expires_at`, auth-js derives it from `expires_in` on the device clock itself.
 * 2. auth-js deletes the stored session after any refresh failure outside 5xx. A rate limit
 *    or a proxy page says nothing about the refresh token, and for a guest that token is the
 *    only way back to the save, so only a real verdict of the auth server may end a session.
 */
const AUTH_SESSION=/\/auth\/v1\/(token|signup|verify)\/?(?:\?([^#]*))?(?:#.*)?$/;
const REFRESH=/(?:^|&)grant_type=refresh_token(?:&|$)/;
const TRANSIENT_STATUS=new Set([408,409,425,429]);
const TRANSIENT_CODE=/^(?:over_\w*rate_limit|conflict|request_timeout|hook_timeout\w*|unexpected_failure)$/;
const DEFAULT_COOLDOWN_MS=15_000,MAX_COOLDOWN_MS=60_000;

type Body=Record<string,unknown>;
function parsed(text:string):Body|null{try{const value=JSON.parse(text);return value&&typeof value==='object'&&!Array.isArray(value)?value:null;}catch{return null;}}
/** The body was read and may have changed, so its old length and encoding no longer apply. */
function rebuilt(source:Response,text:string,status=source.status){
 const headers=new Headers(source.headers);
 for(const name of ['content-length','content-encoding','transfer-encoding'])headers.delete(name);
 return new Response(text,{status,statusText:status===source.status?source.statusText:'',headers});
}
/** True only when the auth server itself refused this refresh token or its session. */
export function refreshRefused(status:number,body:unknown){
 if(status<400||status>=500||TRANSIENT_STATUS.has(status)||!body||typeof body!=='object')return false;
 const row=body as Body,code=typeof row.code==='string'?row.code:row.error_code;
 if(typeof code==='string')return /^[a-z][a-z0-9_]*$/.test(code)&&!TRANSIENT_CODE.test(code);
 return row.error==='invalid_grant'||/invalid refresh token/i.test(String(row.msg??row.message??row.error_description??''));
}
function cooldown(response:Response){
 const seconds=Number(response.headers.get('retry-after'));
 return Number.isFinite(seconds)&&seconds>0?Math.min(MAX_COOLDOWN_MS,seconds*1000):DEFAULT_COOLDOWN_MS;
}

export function authSafeFetch(base:typeof fetch,now:()=>number=Date.now):typeof fetch{
 // auth-js retries a 5xx several times within 30 seconds. Answer those retries
 // locally after a rate limit instead of spending more of the same limit.
 let limitedUntil=0;
 const retryLater=(source?:Response)=>{
  const text=JSON.stringify({code:'over_request_rate_limit',message:'Sign-in is busy. Please try again shortly.'});
  return source?rebuilt(source,text,503):new Response(text,{status:503,headers:{'Content-Type':'application/json'}});
 };
 return async(input,init)=>{
  const url=typeof input==='string'?input:typeof input==='object'&&input&&'url'in input?String(input.url):String(input);
  const match=AUTH_SESSION.exec(url);
  if(!match)return base(input,init);
  const refresh=match[1]==='token'&&REFRESH.test(match[2]??'');
  if(refresh){
   const wait=limitedUntil-now();
   if(wait>0&&wait<=MAX_COOLDOWN_MS)return retryLater();
  }
  const response=await base(input,init);
  if(!response.ok){
   if(!refresh||response.status>=500)return response;
   if(response.status===429){limitedUntil=now()+cooldown(response);return retryLater(response);}
   const text=await response.text();
   return refreshRefused(response.status,parsed(text))?rebuilt(response,text):retryLater(response);
  }
  const text=await response.text(),body=parsed(text);
  if(!body||typeof body.access_token!=='string'||typeof body.expires_in!=='number'||!(body.expires_in>0)||!('expires_at'in body))return rebuilt(response,text);
  const {expires_at:_serverTime,...session}=body;
  return rebuilt(response,JSON.stringify(session));
 };
}
