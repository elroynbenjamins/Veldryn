// GENERATED COPY of backend/apple-signed-data/notification-runtime.mjs. Do not edit here.
// Regenerate with: node tools/build-apple-edge.mjs
// Unmounted server-side composition point for Apple's signed V2 notifications.
// The host injects a verified Apple Server Library instance, a restricted
// PostgreSQL owner pool, config from server secrets, and HTTP limits.
// Never pass untrusted request fields into these constructors.
import {createAppleNotificationOwnerLookup} from './notification-owner-lookup.mjs';
import {createAppleNotificationInbox} from './notification-inbox-db.mjs';
import {handleAppleNotificationHttp} from './notification-http.mjs';
import {appleDeploymentKnown} from '../apple-deployment.mjs';
export function createAppleSandboxNotificationRuntime({config,verifier,db,pool,now=Date.now}){
 if(config?.enabled!==true||!appleDeploymentKnown(config.supabaseUrl)||
  config.ingressReleased!==true||config.verifierReady!==true||config.inboxReady!==true||db===pool||
  typeof verifier?.notification!=='function'||typeof verifier?.notificationTransaction!=='function'||
  typeof verifier?.renewal!=='function'||typeof now!=='function')
  throw Error('APPLE_NOTIFICATION_RUNTIME_DISABLED');
 const lookupBinding=createAppleNotificationOwnerLookup({config,db});
 const inbox=createAppleNotificationInbox({config,pool});
 return Object.freeze({
  handle:request=>handleAppleNotificationHttp(request,{config,verifier,lookupBinding,inbox,now})
 });
}
