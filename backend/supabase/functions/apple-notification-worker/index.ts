// Drains durable Apple notification tasks: refunds, renewals, expiry and
// receipt recovery. Called on a schedule with the x-veldryn-worker-secret
// header; players and Apple never call it.
import {createAppleNotificationWorkerHost} from '../_shared/apple-edge-host.mjs';
import {env,openPool,createVerifier,createProvider} from '../_shared/apple-edge-deno.ts';

const host=createAppleNotificationWorkerHost({env,openPool,createVerifier,createProvider});
Deno.serve(request=>host.handle(request));
