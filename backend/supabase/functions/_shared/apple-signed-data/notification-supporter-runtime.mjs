// GENERATED COPY of backend/apple-signed-data/notification-supporter-runtime.mjs. Do not edit here.
// Regenerate with: node tools/build-apple-edge.mjs
// Unmounted server-only Apple Sandbox Supporter notification worker.
// Requires reviewed migration, dedicated trusted owner pools and release flags.
// No player session, public route or notification-derived entitlement grant.
import {createAppleNotificationTaskStore} from './notification-task-db.mjs';
import {createAppleNotificationAccountReader} from './notification-owner-lookup.mjs';
import {createAppleNotificationCurrentStateProbe} from './notification-current-state.mjs';
import {createAppleNotificationSupporterSettlement} from './notification-supporter-settlement.mjs';
import {createAppleNotificationReconciliationWorker} from './notification-reconcile-worker.mjs';
import {createApplePreflightEnforcedTasks} from './notification-preflight-tasks.mjs';

export function createAppleSandboxSupporterNotificationWorker({config,db,pool,preflightPool,settlementPool,provider,verifier,now=Date.now}){
 // Queue claims/finishes, preflight and ledger mutation use separate pools.
 if(config?.writerIdentityVerified!==true||typeof settlementPool?.connect!=='function'||
  settlementPool===pool||settlementPool===preflightPool||settlementPool===db||
  preflightPool===pool||db===pool||db===preflightPool)throw Error('APPLE_NOTIFICATION_WRITER_DISABLED');
 const store=createAppleNotificationTaskStore({config,pool});
 const verifyAccount=createAppleNotificationAccountReader({config,db});
 const probe=createAppleNotificationCurrentStateProbe({config,provider,verifier,now});
 const reconcileCurrentState=createAppleNotificationSupporterSettlement({config,pool:settlementPool,probe,now});
 // Run the pending Supporter renewals and refunds ONLY when the trusted
 // status/ledger+badge/receipt writer exists. Permanent VIP/VIP+ tasks are
 // always claimed by their separate proven worker, never consumed here.
 const tasks=createApplePreflightEnforcedTasks({
  config,preflightPool,settlementPool,
  tasks:{
   claimNext:()=>store.claimNext('reconcile_subscription'),
   finish:(task,result)=>store.finish(task,result)
  }
 });
 return createAppleNotificationReconciliationWorker({
  config,tasks,verifyAccount,reconcileCurrentState
 });
}
