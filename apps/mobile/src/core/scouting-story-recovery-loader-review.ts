/** Review-only snapshot coordinator. No dispatch, claim, or quest mutation.
 * A scope is established by the authenticated host, not by the response.
 * Every refresh invalidates prior evidence, including same-character retries. */
import type {ScoutingSnapshotProjection} from '../../../../backend/src/server/exploration/scouting-types';
import {scoutingStoryRecovery,type ScoutStoryRecovery} from './exploration-scouting-tutorial-review';
import type {FirstSessionTutorialHost} from './first-session-tutorial';
export type ScoutRecoveryScope={accountId:string;characterId:string};
export type ScopedQuestHost=ScoutRecoveryScope&{host:FirstSessionTutorialHost};
export type ScoutRecoveryLoad=
 |{status:'idle'|'loading'|'unavailable';scope:ScoutRecoveryScope}
 |{status:'ready';scope:ScoutRecoveryScope;snapshot:ScoutingSnapshotProjection};
const same=(a:ScoutRecoveryScope,b:ScoutRecoveryScope)=>a.accountId===b.accountId&&a.characterId===b.characterId;
export function projectLoadedScoutRecovery(scope:ScoutRecoveryScope,quest:ScopedQuestHost|undefined,load:ScoutRecoveryLoad,nowMs:number):ScoutStoryRecovery{
 if(!quest||!same(scope,quest)||!same(scope,load.scope)||load.status!=='ready')return {status:'unverified'};
 return scoutingStoryRecovery({...scope,host:quest.host,snapshot:load.snapshot,nowMs});
}
export function createScoutRecoveryLoader(fetchSnapshot:(characterId:string)=>Promise<ScoutingSnapshotProjection>,publish:(load:ScoutRecoveryLoad)=>void,onGameplayRevisionChanged?:()=>void){
 let generation=0;
 return {
  invalidate(){generation++;},
  accept(input:ScoutRecoveryScope,snapshot:ScoutingSnapshotProjection){
   const scope={...input};
   if(!scope.accountId||!scope.characterId||snapshot?.account?.accountId!==scope.accountId||snapshot?.character?.characterId!==scope.characterId)return false;
   generation++;publish({status:'ready',scope,snapshot});return true;
  },
  async refresh(input:ScoutRecoveryScope){
   const scope={...input},ticket=++generation;
   if(!scope.accountId||!scope.characterId){publish({status:'unavailable',scope});return;}
   publish({status:'loading',scope});
   try{
    const snapshot=await fetchSnapshot(scope.characterId);
    // The server reports this once, so a superseded read must still pass it on.
    if(snapshot?.gameplayRevisionChanged===true&&snapshot.account?.accountId===scope.accountId)onGameplayRevisionChanged?.();
    if(ticket!==generation)return;
    if(snapshot?.account?.accountId!==scope.accountId||snapshot?.character?.characterId!==scope.characterId){publish({status:'unavailable',scope});return;}
    publish({status:'ready',scope,snapshot});
   }catch{
    if(ticket===generation)publish({status:'unavailable',scope});
   }
  },
 };
}
