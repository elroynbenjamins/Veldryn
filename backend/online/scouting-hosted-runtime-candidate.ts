/** Unmounted hosted runtime candidate. No production flags are changed here. */
import {createScoutingHostedDatabaseCandidate,type ScoutingPgPool} from './scouting-hosted-db-candidate';
import {createScoutingSqlStoreHostedCandidate} from './scouting-sql-store-review';
import {ScoutingSettlementTransactionReview} from './scouting-settlement-transaction-review';
import {ScoutingApplicationService} from '../src/server/exploration/scouting-application';
import {ScoutingHttpApplication} from '../src/server/exploration/scouting-http-application';
import {createScoutingHttpHandlerReview} from '../src/server/exploration/scouting-http-handler-review';
import type {ScoutingRepository} from '../src/server/exploration/scouting-persistence';
import {migrateScoutingHostedCandidate} from './scouting-hosted-migration-candidate';
import type {ScoutingCutoverEvidence} from '../src/server/exploration/scouting-command-cutover';
export function createScoutingHostedRuntimeCandidate(input:{pool:ScoutingPgPool;authenticate:(authorization:string)=>Promise<{accountId:string}|null>;enabled?:boolean;cutover:()=>Readonly<ScoutingCutoverEvidence>}){
 const enabled=input.enabled===true;
 const db=createScoutingHostedDatabaseCandidate(input.pool);
 const engine=new ScoutingSettlementTransactionReview(createScoutingSqlStoreHostedCandidate(db),enabled);
 const repository:ScoutingRepository={
  snapshot:(a,c)=>engine.snapshot(a,c),
  dispatch:i=>engine.dispatch(i.accountId,i.characterId,{...i.command,requestId:i.requestId}),
  claim:i=>engine.claim(i.accountId,i.characterId,{assignmentId:i.assignmentId,requestId:i.requestId}),
  resolve:i=>engine.resolve(i.accountId,i.characterId,i.command),
  migrateAccount:i=>{if(!enabled)throw Error('SCOUTING_MIGRATION_CLOSED');return migrateScoutingHostedCandidate(db,i.accountId);}
 };
 return {repository,handler:createScoutingHttpHandlerReview(new ScoutingHttpApplication(new ScoutingApplicationService(repository,input.cutover)),input.authenticate,enabled)};
}
