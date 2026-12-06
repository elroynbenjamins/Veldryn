// App Store Server Notifications V2 ingress. Apple posts {signedPayload} here.
// There is no Supabase JWT: the reviewed library verifies Apple's signature
// chain and only answers 200 after the notification is durably stored.
// Configure this URL in App Store Connect for the Sandbox server URL.
import {createAppleNotificationIngressHost} from '../_shared/apple-edge-host.mjs';
import {env,openPool,createVerifier} from '../_shared/apple-edge-deno.ts';

const host=createAppleNotificationIngressHost({env,openPool,createVerifier});
Deno.serve(request=>host.handle(request));
