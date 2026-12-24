/** Runtime assembly for disposable integration tests only.
 * Do not mount in the production Edge router: the SQL adapter enforces its
 * disposable database fence, and no hosted driver or release flag is supplied. */
import type {StarterSqlDatabase} from '../src/server/equipment/equipment-crafting-v2-starter-material-sql-adapter';
import {ScoutingApplicationService} from '../src/server/exploration/scouting-application';
import {ScoutingHttpApplication} from '../src/server/exploration/scouting-http-application';
import {createScoutingHttpHandlerReview} from '../src/server/exploration/scouting-http-handler-review';
import {settleScoutingForRollout} from '../src/server/exploration/scouting-rollout-settle';
import {SCOUTING_CUTOVER_DEFAULT,type ScoutingCutoverEvidence} from '../src/server/exploration/scouting-command-cutover';
import {createScoutingSqlRepositoryReview} from './scouting-sql-repository-review';
type Authenticator=(authorization:string)=>Promise<{accountId:string}|null>;
export function createScoutingRuntimeReview(input:{db:StarterSqlDatabase;authenticate:Authenticator;enabled?:boolean;cutover?:()=>Readonly<ScoutingCutoverEvidence>}){
 const enabled=input.enabled===true;
 const repository=createScoutingSqlRepositoryReview(input.db,enabled);
 const service=new ScoutingApplicationService(repository,input.cutover??(()=>SCOUTING_CUTOVER_DEFAULT));
 return createScoutingHttpHandlerReview(new ScoutingHttpApplication(service,undefined,(a,c,n)=>settleScoutingForRollout(repository,a,c,n)),input.authenticate,enabled);
}
