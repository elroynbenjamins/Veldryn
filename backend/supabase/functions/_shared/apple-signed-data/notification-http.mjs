// GENERATED COPY of backend/apple-signed-data/notification-http.mjs. Do not edit here.
// Regenerate with: node tools/build-apple-edge.mjs
// Unmounted Apple App Store Server Notifications V2 ingress, Sandbox only.
// A trusted host injects the real signed-data verifier, owner-binding reader,
// owner-only PostgreSQL inbox, network rate limits and secrets. Never expose
// the database tables, this handler or any administrative action to mobile.
import {acceptAppleNotification} from './notification-worker.mjs';
import {appleDeploymentKnown} from '../apple-deployment.mjs';
const MAX_BODY=70000,MAX_JWS=65536;
const JWS=/^[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+$/;
const respond=(status,error,extra={})=>Response.json(error?{error}:{accepted:true},{
 status,headers:{'Cache-Control':'no-store','Content-Type':'application/json; charset=utf-8',...extra}
});
async function readBoundedBody(request){
 // Consume a Web stream by bytes, NOT request.text() which could allocate
 // unbounded memory when a Content-Length header is missing or forged.
 const rawLength=request.headers.get('content-length');
 if(rawLength!==null&&(!/^[0-9]{1,10}$/.test(rawLength)||Number(rawLength)>MAX_BODY))
  throw Error('INPUT_TOO_LARGE');
 if(!request.body||typeof request.body.getReader!=='function')throw Error('INVALID_INPUT');
 const reader=request.body.getReader();
 const decoder=new TextDecoder('utf-8',{fatal:true});
 let length=0,body='';
 try{
  for(;;){
   const {done,value}=await reader.read();
   if(done)break;
   if(!(value instanceof Uint8Array))throw Error('INVALID_INPUT');
   length+=value.byteLength;
   if(length>MAX_BODY)throw Error('INPUT_TOO_LARGE');
   body+=decoder.decode(value,{stream:true});
  }
  body+=decoder.decode();
  if(!length)throw Error('INVALID_INPUT');
  return body;
 }finally{try{await reader.cancel()}catch{/* stream already finished */}}
}
export async function handleAppleNotificationHttp(request,deps){
 const config=deps?.config;
 if(config?.enabled!==true||!appleDeploymentKnown(config.supabaseUrl)||
  config.ingressReleased!==true||config.verifierReady!==true||
  config.inboxReady!==true)return respond(503,'APPLE_NOTIFICATIONS_DISABLED');
 if(request?.method!=='POST')return respond(405,'METHOD_NOT_ALLOWED',{Allow:'POST'});
 if(!/^application\/json(?:\s*;\s*charset=utf-8)?$/i.test(request.headers.get('content-type')??''))
  return respond(415,'UNSUPPORTED_MEDIA_TYPE');
 let body;
 try{body=JSON.parse(await readBoundedBody(request))}
 catch(e){return respond(e instanceof Error&&e.message==='INPUT_TOO_LARGE'?413:400,'INVALID_NOTIFICATION_REQUEST')}
 if(!body||typeof body!=='object'||Array.isArray(body)||
  Object.keys(body).length!==1||typeof body.signedPayload!=='string'||
  body.signedPayload.length>MAX_JWS||!JWS.test(body.signedPayload))
  return respond(400,'INVALID_NOTIFICATION_REQUEST');
 try{
  const verified=await acceptAppleNotification(body.signedPayload,{
   config:{enabled:true,supabaseUrl:config.supabaseUrl},
   now:deps.now(),
   verifier:deps.verifier,lookupBinding:deps.lookupBinding,inbox:deps.inbox
  });
  // Only an affirmed durable PostgreSQL COMMIT (or matching already-committed
  // duplicate) receives HTTP 200. In production Apple retries non-2xx;
  // Sandbox does not retry, so recover missed events via Notification History.
  return verified?.durablyAccepted===true?respond(200):respond(503,'APPLE_INBOX_UNAVAILABLE');
 }catch{return respond(503,'APPLE_INBOX_UNAVAILABLE')}
}
