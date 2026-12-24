import {ScoutingApplicationService} from './scouting-application';
import {alreadySettledClaimResult,type ScoutingRolloutSettlement} from './scouting-rollout-settle';
import type {ScoutingClaimResult,ScoutingDispatchResult,ScoutingSnapshotProjection} from './scouting-types';
export type ScoutingRolloutSettle=(accountId:string,characterId:string,nowMs:number)=>Promise<ScoutingRolloutSettlement>;
export class ScoutingHttpApplication{
 constructor(private readonly service:ScoutingApplicationService,private readonly now=()=>Date.now(),private readonly settle?:ScoutingRolloutSettle){}
 // Every request first settles the account's camps for the 2.0.7 rollout (a no-op once they are claimed).
 private settleFirst(accountId:string,characterId:string):Promise<ScoutingRolloutSettlement>{return this.settle?this.settle(accountId,characterId,this.now()):Promise.resolve({settled:[]});}
 async get(accountId:string,characterId:string):Promise<ScoutingSnapshotProjection>{await this.settleFirst(accountId,characterId);return this.service.snapshot(accountId,characterId)}
 async dispatch(accountId:string,characterId:string,body:unknown):Promise<ScoutingDispatchResult>{await this.settleFirst(accountId,characterId);return this.service.dispatch(accountId,characterId,body,this.now())}
 resolve(accountId:string,characterId:string,body:unknown){return this.service.resolve(accountId,characterId,body)}
 async claim(accountId:string,characterId:string,body:unknown):Promise<ScoutingClaimResult>{
  const rollout=await this.settleFirst(accountId,characterId);
  const parsedId=typeof (body as {assignmentId?:unknown})?.assignmentId==='string'?(body as {assignmentId:string}).assignmentId:undefined;
  // A claim on a camp the rollout already paid out is a no-op, not an error.
  if(parsedId&&rollout.settled.includes(parsedId)&&rollout.snapshot)return alreadySettledClaimResult(`rollout_claim_${parsedId}`.replace(/[^A-Za-z0-9_-]/g,'_').slice(0,128),parsedId,rollout.snapshot);
  return this.service.claim(accountId,characterId,body,this.now());
 }
}
