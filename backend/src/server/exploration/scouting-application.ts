import {parseScoutingClaimBody,parseScoutingDispatchBody,parseScoutingResolveBody} from './scouting-api-contracts';
import type {ScoutingRepository} from './scouting-persistence';
import {assertScoutingDispatchRoute,SCOUTING_CUTOVER_DEFAULT,type ScoutingCutoverEvidence} from './scouting-command-cutover';
const owner=(value:string,name:string)=>{const v=value?.trim();if(!v||v.length>128)throw Error(name);return v};
const time=(value:number)=>{if(!Number.isSafeInteger(value)||value<0)throw Error('INVALID_TIME');return value};
export class ScoutingApplicationService{
 constructor(private readonly repository:ScoutingRepository,private readonly cutover:()=>Readonly<ScoutingCutoverEvidence>=()=>SCOUTING_CUTOVER_DEFAULT){}
 snapshot(accountId:string,characterId:string){return this.repository.snapshot(owner(accountId,'AUTH_REQUIRED'),owner(characterId,'CHARACTER_REQUIRED'))}
 dispatch(accountId:string,characterId:string,body:unknown,nowMs:number){const parsed=parseScoutingDispatchBody(body);assertScoutingDispatchRoute(this.cutover(),'scouting');return this.repository.dispatch({accountId:owner(accountId,'AUTH_REQUIRED'),characterId:owner(characterId,'CHARACTER_REQUIRED'),...parsed,nowMs:time(nowMs)})}
 claim(accountId:string,characterId:string,body:unknown,nowMs:number){const parsed=parseScoutingClaimBody(body);return this.repository.claim({accountId:owner(accountId,'AUTH_REQUIRED'),characterId:owner(characterId,'CHARACTER_REQUIRED'),...parsed,nowMs:time(nowMs)})}
 resolve(accountId:string,characterId:string,body:unknown){if(!this.repository.resolve)throw Error('SCOUTING_RESOLUTION_UNAVAILABLE');return this.repository.resolve({accountId:owner(accountId,'AUTH_REQUIRED'),characterId:owner(characterId,'CHARACTER_REQUIRED'),command:parseScoutingResolveBody(body)})}
 migrateAccount(accountId:string,nowMs:number){return this.repository.migrateAccount({accountId:owner(accountId,'AUTH_REQUIRED'),nowMs:time(nowMs)})}
}
