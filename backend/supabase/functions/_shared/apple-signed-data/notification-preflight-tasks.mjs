// GENERATED COPY of backend/apple-signed-data/notification-preflight-tasks.mjs. Do not edit here.
// Regenerate with: node tools/build-apple-edge.mjs
// Fail-closed task wrapper: a separately credentialed, READ-ONLY preflight
// principal must validate each claimed lease and account gate BEFORE owner
// lookup or Apple network. The actual mutation writer rechecks the SAME gate
// and lease inside its atomic settlement transaction. No implicit retries.
import {createAppleNotificationExecutionPreflight} from './notification-executor-preflight.mjs';

export function createApplePreflightEnforcedTasks({
 config,tasks,preflightPool,settlementPool
}){
 if(config?.preflightVerified!==true||
  typeof tasks?.claimNext!=='function'||typeof tasks?.finish!=='function'||
  typeof preflightPool?.connect!=='function'||!settlementPool||
  preflightPool===settlementPool)
  throw Error('APPLE_PREFLIGHT_TASKS_DISABLED');
 const preflight=createAppleNotificationExecutionPreflight({config,pool:preflightPool});
 return Object.freeze({
  async claimNext(){
   const task=await tasks.claimNext();
   if(task===null)return null;
   // A rejected or unknown preflight MUST NOT trigger provider calls or a
   // ledger retry. The claim remains leased until the worker quarantines it.
   await preflight(task);
   return task;
  },
  finish:(task,result)=>tasks.finish(task,result)
 });
}
