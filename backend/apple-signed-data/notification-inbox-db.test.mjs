import test from 'node:test';
import assert from 'node:assert/strict';
import {createAppleNotificationInbox} from './notification-inbox-db.mjs';

const stage='https://iqfmmpvwanvvmxcftfxw.supabase.co';
const id='aaaaaaaa-bbbb-4ccc-8ddd-eeeeeeeeeeee';
const owner='11111111-2222-4333-8444-555555555555';
const plan={notificationId:id,digest:'a'.repeat(64),signedDate:1800000000000,
 type:'DID_RENEW',action:'reconcile_subscription',accountId:owner,
 originalTransactionId:'1234',transactionId:'1235'};
function fixture(){
 const calls=[];
 const state={outcome:'inserted',commit:'COMMIT',failCommit:false,failInsert:false};
 const client={
  async query(sql,args){
   calls.push([sql,args]);
   if(sql.includes('current_user::text'))return {rows:state.identity??[{role_name:'veldryn_apple_notification_ingress_candidate',login_name:'veldryn_apple_notification_ingress_login'}]};
   if(sql==='COMMIT'){if(state.failCommit)throw Error('SECRET_COMMIT_FAILURE');return {command:state.commit}}
   if(sql.startsWith('select private.apple_accept_notification_candidate')){
    if(state.failInsert)throw Error('PRIVATE_DB_FAILED');
    return {rows:[{outcome:state.outcome}]};
   }
   return {command:sql};
  },
  release:discard=>calls.push(['release',discard])
 };
 const pool={connect:async()=>client};
 const inbox=createAppleNotificationInbox({config:{enabled:true,supabaseUrl:stage,ingressIdentityVerified:true},pool});
 return {calls,state,pool,inbox};
}
test('inbox returns inserted only after a confirmed COMMIT; bound SQL and no raw payload',async()=>{
 const f=fixture();
 assert.equal(await f.inbox.persist(plan),'inserted');
 assert.equal(f.calls[0][0],'BEGIN');
 const accepted=f.calls.find(c=>c[0].includes('apple_accept_notification_candidate'));
 assert.deepEqual(accepted[1],[id,'a'.repeat(64),1800000000000,'DID_RENEW',
  'reconcile_subscription',owner,'1234','1235']);
 assert.ok(!JSON.stringify(f.calls).includes('signed.outer'));
 assert.deepEqual(f.calls.at(-2),['COMMIT',undefined]);
 assert.deepEqual(f.calls.at(-1),['release',false]);
});
test('a committed matching duplicate is acknowledged, not resent or granted',async()=>{
 const f=fixture();f.state.outcome='duplicate';
 assert.equal(await f.inbox.persist({...plan}),'duplicate');
 assert.ok(f.calls.some(c=>c[0]==='COMMIT'));
});
test('ambiguous commit or unexpected SQL response must not acknowledge',async()=>{
 for(const patch of [{failCommit:true},{commit:'ROLLBACK'},{outcome:'wrong'}]){
  const f=fixture();Object.assign(f.state,patch);
  await assert.rejects(f.inbox.persist(plan),/NOTIFICATION_COMMIT_UNCONFIRMED|NOTIFICATION_INBOX_UNAVAILABLE/);
  assert.deepEqual(f.calls.at(-1),['release',true]);
 }
});
test('SQL failure rolls back and discards connection, without leaking DB secrets',async()=>{
 const f=fixture();f.state.failInsert=true;
 await assert.rejects(f.inbox.persist(plan),{message:'NOTIFICATION_INBOX_UNAVAILABLE'});
 assert.ok(f.calls.some(x=>x[0]==='ROLLBACK'));
 assert.ok(!f.calls.some(x=>x[0]==='COMMIT'));
 assert.deepEqual(f.calls.at(-1),['release',true]);
});
test('invalid plans and client-owned fields are rejected before obtaining connection',async()=>{
 const f=fixture();
 for(const patch of [{notificationId:'bad'},{digest:'invalid'},{signedDate:0},
  {type:'bad'},{action:'grant'},{accountId:'not-a-uuid'},
  {originalTransactionId:'not-a-number'},{transactionId:'12x'}]){
  await assert.rejects(f.inbox.persist({...plan,...patch}),/NOTIFICATION_PLAN_INVALID/);
 }
 assert.equal(f.calls.length,0);
});
test('TEST and unsupported-type review events never require a purchase identity',async()=>{
 const f=fixture();
 const t={notificationId:id,digest:'b'.repeat(64),signedDate:1800000000000,
  type:'TEST',action:'test'};
 assert.equal(await f.inbox.persist(t),'inserted');
 const x=f.calls.find(c=>c[0].includes('apple_accept_notification_candidate'));
 assert.deepEqual(x[1].slice(4),['test',null,null,null]);
});
test('missing/incompatible backend configuration cannot create an inbox',()=>{
 const f=fixture();
 for(const config of [{enabled:false,supabaseUrl:stage},{enabled:true,supabaseUrl:'https://example.invalid'}])
  assert.throws(()=>createAppleNotificationInbox({config,pool:f.pool}),/NOTIFICATION_INBOX_DISABLED/);
 assert.throws(()=>createAppleNotificationInbox({config:{enabled:true,supabaseUrl:stage,ingressIdentityVerified:true},pool:{}}),/NOTIFICATION_INBOX_DISABLED/);
});

test('incorrect ingress role or login cannot persist a signed plan',async()=>{
 for(const identity of [[],[{role_name:'postgres',login_name:'postgres'}],
  [{role_name:'veldryn_apple_notification_ingress_candidate',login_name:'postgres'}],
  [{role_name:'postgres',login_name:'veldryn_apple_notification_ingress_login'}]]){
  const f=fixture();f.state.identity=identity;
  await assert.rejects(f.inbox.persist(plan),/INBOX_UNAVAILABLE/);
  assert.ok(!f.calls.some(c=>String(c[0]).includes('apple_accept_notification_candidate')));
  assert.ok(f.calls.some(c=>c[0]==='ROLLBACK'));
  assert.ok(!f.calls.some(c=>c[0]==='COMMIT'));
 }
});
