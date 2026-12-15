/** Separate isolated terminal signer process entrypoint. Compiler public
 * keys only; never inject the compiler private key here. A poll processes
 * at most one logical job. No gameplay or chest-serving route. */
import type {ChestPoolV70} from '../loot/chest-postgres-store-v70';
import {createPartyCombatIssuer23} from './weekly-party-combat-issuer-23-review';
import {createPartyNoFinaleIssuer23} from './weekly-party-no-finale-issuer-23-review';
import {dispatchPartyJob23} from './weekly-party-dispatch-23-review';
export function createPartyIssuerDispatch23(pool:ChestPoolV70,config:Parameters<typeof createPartyCombatIssuer23>[1],qaEnabled=false){
 if(!qaEnabled||process.env.NODE_ENV==='production')throw Error('party_issuer_dispatch_23_unreleased');
 const combat=createPartyCombatIssuer23(pool,config,true);
 const noFinale=createPartyNoFinaleIssuer23(pool,{keyId:config.keyId,privateKeyPem:config.privateKeyPem,
  publicKeys:config.terminalPublicKeys,verifyDisposableFixture:tx=>config.verifyDisposableFixture(tx)},true);
 return ()=>dispatchPartyJob23(pool,config,'issuer',async j=>{
  const scope={partyId:j.partyId,weekStartMs:j.weekStartMs};
  switch(j.kind){
   case 'execute_tier':return combat(scope,j.tier);
   case 'issue_terminal':return combat(scope,0);
   case 'issue_no_finale':return noFinale(scope);
   default:throw Error('party_issuer_dispatch_23_wrong_role');
  }
 },true);
}
