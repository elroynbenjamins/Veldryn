/** Separate isolated compiler process entrypoint. No terminal private
 * key, reward finalizer or scheduler needed in this process. The host
 * supplies a disposable fixture and invokes one bounded poll at a time. */
import type {ChestPoolV70} from '../loot/chest-postgres-store-v70';
import {createPartyCompiledInputWorker23} from './weekly-party-compiled-input-23-review';
import {dispatchPartyJob23} from './weekly-party-dispatch-23-review';
export function createPartyCompilerDispatch23(pool:ChestPoolV70,config:Parameters<typeof createPartyCompiledInputWorker23>[1],qaEnabled=false){
 if(!qaEnabled||process.env.NODE_ENV==='production')throw Error('party_compiler_dispatch_23_unreleased');
 const compile=createPartyCompiledInputWorker23(pool,config,true);
 return ()=>dispatchPartyJob23(pool,config,'compiler',async j=>{
  if(j.kind!=='compile_tier')throw Error('party_compiler_dispatch_23_wrong_role');
  return compile({partyId:j.partyId,weekStartMs:j.weekStartMs},j.tier);
 },true);
}
