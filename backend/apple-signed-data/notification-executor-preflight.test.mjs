import test from 'node:test';
import assert from 'node:assert/strict';
import {createAppleNotificationExecutionPreflight} from './notification-executor-preflight.mjs';

const stage='https://iqfmmpvwanvvmxcftfxw.supabase.co';
const task={notificationId:'aaaaaaaa-bbbb-4ccc-8ddd-eeeeeeeeeeee',
 accountId:'11111111-2222-4333-8444-555555555555',
 leaseToken:'99999999-8888-4777-8666-555555555555',
 revision:2,action:'reconcile_subscription'};
function fixture(){
 const calls=[];
 const state={response:{accountId:task.accountId,notificationId:task.notificationId,
   revision:task.revision,action:task.action},
  unknownCommit:false,wrongCommand:false,sqlFailure:false,failConnect:false,
  rows:undefined,roleName:'veldryn_apple_notification_preflight_candidate',
  loginName:'veldryn_apple_notification_preflight_login'};
 const client={
  async query(sql,args){
   calls.push([sql,args]);
   if(sql.includes('current_user::text'))return {rows:[{role_name:state.roleName,login_name:state.loginName}]};
   if(sql==='COMMIT'){
    if(state.unknownCommit)throw Error('SECRET_POSTGRES_COMMIT');
    return {command:state.wrongCommand?'ROLLBACK':'COMMIT'};
   }
   if(sql.includes('apple_notification_executor_preflight_candidate')){
    if(state.sqlFailure)throw Error('SECRET_POSTGRES_ROLE');
    return {rows:state.rows??[{preflight:state.response}]};
   }
   return {command:sql};
  },release:discard=>calls.push(['release',discard])
 };
 const pool={connect:async()=>{if(state.failConnect)throw Error('SECRET_POOL');return client}};
 const config={enabled:true,supabaseUrl:stage,workerReleased:true,preflightVerified:true};
 const create=()=>createAppleNotificationExecutionPreflight({config,pool});
 return {calls,state,pool,config,create};
}
test('checks leased current task under minimal role, returns no entitlement proof',async()=>{
 const x=fixture();
 const result=await x.create()(task);
 assert.deepEqual(result,{kind:'claim_preflight_only',notificationId:task.notificationId,
  accountId:task.accountId,revision:task.revision,action:task.action});
 assert.equal(result.ledgerCommitVerified,undefined);
 assert.equal(result.providerEvidenceVerified,undefined);
 assert.equal(result.receiptId,undefined);
 const statement=x.calls.find(row=>String(row[0]).includes('apple_notification_executor_preflight_candidate'));
 assert.deepEqual(statement[1],[task.notificationId,task.revision,task.leaseToken,task.action]);
 assert.deepEqual(x.calls.at(-2),['COMMIT',undefined]);
 assert.deepEqual(x.calls.at(-1),['release',false]);
});
test('preflight cannot accept unexpected account, notification, revision or kind',async()=>{
 for(const patch of [{accountId:'other'},{notificationId:'other'},
  {revision:3},{action:'reconcile_transaction'}]){
  const x=fixture();x.state.response={...x.state.response,...patch};
  await assert.rejects(x.create()(task),/APPLE_NOTIFICATION_PREFLIGHT_UNAVAILABLE/);
  assert.ok(x.calls.some(c=>c[0]==='ROLLBACK'));
  assert.ok(!x.calls.some(c=>c[0]==='COMMIT'));
  assert.deepEqual(x.calls.at(-1),['release',true]);
 }
});
test('wrong database principal or privileged fallback pool cannot approve a lease',async()=>{
 for(const patch of [
  {roleName:'postgres'},
  {roleName:'service_role'},
  {loginName:'postgres'},
  {loginName:'veldryn_apple_notification_owner'}
 ]){
  const x=fixture();Object.assign(x.state,patch);
  await assert.rejects(x.create()(task),/APPLE_NOTIFICATION_PREFLIGHT_UNAVAILABLE/);
  assert.ok(!x.calls.some(c=>String(c[0]).includes('apple_notification_executor_preflight_candidate')));
  assert.ok(!x.calls.some(c=>c[0]==='COMMIT'));
  assert.ok(x.calls.some(c=>c[0]==='ROLLBACK'));
 }
});
test('invalid lease, UUID, revision and unsupported product action never reach DB',async()=>{
 for(const patch of [{leaseToken:'bad'},{accountId:'bad'},{notificationId:'bad'},
  {revision:0},{action:'claim_anything'}]){
  const x=fixture();
  await assert.rejects(x.create()({...task,...patch}),/APPLE_NOTIFICATION_PREFLIGHT_UNAVAILABLE/);
  assert.equal(x.calls.length,0);
 }
});
test('a provider or ledger success cannot be inferred from a failed SQL preflight',async()=>{
 for(const patch of [{sqlFailure:true},{failConnect:true},{rows:[]},{rows:[{preflight:null}]}]){
  const x=fixture();Object.assign(x.state,patch);
  await assert.rejects(x.create()(task),/APPLE_NOTIFICATION_PREFLIGHT_UNAVAILABLE/);
  assert.ok(!x.calls.some(c=>c[0]==='COMMIT'));
 }
});
test('unknown COMMIT and non-COMMIT response always discard connection and fail',async()=>{
 for(const patch of [{unknownCommit:true},{wrongCommand:true}]){
  const x=fixture();Object.assign(x.state,patch);
  await assert.rejects(x.create()(task),/APPLE_NOTIFICATION_PREFLIGHT_UNAVAILABLE/);
  assert.deepEqual(x.calls.at(-1),['release',true]);
 }
});
test('production or missing privileged worker release gate cannot initialize preflight',()=>{
 const x=fixture();
 for(const patch of [{enabled:false},{workerReleased:false},
  {preflightVerified:false},{supabaseUrl:'https://example.invalid'}]){
  assert.throws(()=>createAppleNotificationExecutionPreflight({
   config:{...x.config,...patch},pool:x.pool
  }),/APPLE_NOTIFICATION_PREFLIGHT_DISABLED/);
 }
 assert.equal(x.calls.length,0);
});
