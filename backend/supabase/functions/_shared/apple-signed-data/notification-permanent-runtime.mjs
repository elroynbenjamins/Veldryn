// GENERATED COPY of backend/apple-signed-data/notification-permanent-runtime.mjs. Do not edit here.
// Regenerate with: node tools/build-apple-edge.mjs
// Server-only, unmounted iOS Apple Sandbox permanent-purchase worker.
// This composition never leases Supporter notifications. Release gates remain
// false until reviewed migrations, trusted hosting and real signed device QA.
import {createAppleNotificationTaskStore} from './notification-task-db.mjs';
import {createAppleNotificationAccountReader} from './notification-owner-lookup.mjs';
import {createAppleNotificationCurrentStateProbe} from './notification-current-state.mjs';
import {createAppleNotificationPermanentSettlement} from './notification-permanent-settlement.mjs';
import {createAppleNotificationReconciliationWorker} from './notification-reconcile-worker.mjs';
import {createApplePreflightEnforcedTasks} from './notification-preflight-tasks.mjs';

export function createAppleSandboxPermanentNotificationWorker({config,db,pool,preflightPool,settlementPool,provider,verifier,now=Date.now}){
 // Queue claims/finishes, preflight and ledger mutation use separate pools.
 if(config?.writerIdentityVerified!==true||typeof settlementPool?.connect!=='function'||
  settlementPool===pool||settlementPool===preflightPool||settlementPool===db||
  preflightPool===pool||db===pool||db===preflightPool)throw Error('APPLE_NOTIFICATION_WRITER_DISABLED');
 const store=createAppleNotificationTaskStore({config,pool});
 const verifyAccount=createAppleNotificationAccountReader({config,db});
 const probe=createAppleNotificationCurrentStateProbe({config,provider,verifier,now});
 const reconcileCurrentState=createAppleNotificationPermanentSettlement({config,pool:settlementPool,probe});
 // The generic task table can include Supporter renewals, but this adapter's
 // only signed+atomically committed ledger writer is VIP/VIP+ at present.
 // Never claim subscription tasks and then mark them "review" as if processed.
 const tasks=createApplePreflightEnforcedTasks({
  config,preflightPool,settlementPool,
  tasks:{
   claimNext:()=>store.claimNext('reconcile_transaction'),
   finish:(task,result)=>store.finish(task,result)
  }
 });
 return createAppleNotificationReconciliationWorker({
  config,tasks,verifyAccount,reconcileCurrentState
 });
}
