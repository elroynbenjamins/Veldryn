// Apple in-app purchase settlement and restore for the iOS client
// (apps/mobile/src/online/apple-billing-transport.ts calls `apple-billing`).
//
// The reviewed library in ../_shared/apple-signed-data does the work: it verifies
// the player's session with Supabase Auth, verifies Apple's signed transaction,
// re-reads the transaction from Apple, binds it to the account's app account
// token and commits through the restricted settlement roles. This file only
// connects it to the Edge runtime.
//
// Off until APPLE_COMMERCE_ENABLED and the attestations are set; see
// docs/operations/ios-2-0-backend-reconciliation-20261206.md.
import {createClient} from 'npm:@supabase/supabase-js@2.115.0';
import {createAppleBillingHost,limitRequestBody} from '../_shared/apple-edge-host.mjs';
import {env,openPool,createVerifier,createProvider} from '../_shared/apple-edge-deno.ts';

// Session checks only need the public key: getClaims verifies the JWT and
// getUser re-reads the account from Auth. No service-role key is used here.
const auth=createClient(env('SUPABASE_URL')??'',env('SUPABASE_ANON_KEY')??'',{auth:{persistSession:false,autoRefreshToken:false}}).auth;
const host=createAppleBillingHost({env,auth,openPool,createVerifier,createProvider});

Deno.serve(async request=>{
  const bounded=await limitRequestBody(request,70_000);
  if(!bounded)return Response.json({error:'INVALID_INPUT'},{status:413,headers:{'Cache-Control':'no-store'}});
  return host.handle(bounded);
});
