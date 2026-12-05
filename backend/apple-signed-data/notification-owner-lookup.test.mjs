import test from 'node:test';
import assert from 'node:assert/strict';
import {createAppleNotificationOwnerLookup,createAppleNotificationAccountReader} from './notification-owner-lookup.mjs';
const stage='https://iqfmmpvwanvvmxcftfxw.supabase.co';
const token='00000000-0000-4000-8000-000000000003';
const owner='00000000-0000-4000-8000-000000000001';
function fixture(){
 const state={row:{account_id:owner,app_account_token:token,fenced:false,is_anonymous:false},
  error:false,rows:undefined};
 const calls=[];
 const db={query:async(sql,args)=>{calls.push({sql,args});if(state.error)throw Error('SECRET_POSTGRES');
  return {rows:state.rows??(state.row?[state.row]:[])}}};
 const config={enabled:true,supabaseUrl:stage};
 const lookup=createAppleNotificationOwnerLookup({config,db});
 return {state,db,calls,lookup,config};
}
test('verified token reads existing private binding with parameterized SQL only',async()=>{
 const x=fixture();
 assert.deepEqual(await x.lookup(token),{accountId:owner,expectedAppAccountToken:token});
 assert.equal(x.calls.length,1);
 assert.deepEqual(x.calls[0].args,[token]);
 assert.match(x.calls[0].sql,/where b\.app_account_token=\$1::uuid/);
 assert.match(x.calls[0].sql,/auth\.users/);
 assert.match(x.calls[0].sql,/account_erasure_write_fence_candidate/);
});
test('unknown, fenced, deleted or anonymous accounts return review instead of granting',async()=>{
 const x=fixture();
 for(const patch of [{fenced:true},{fenced:null},{is_anonymous:true},{is_anonymous:null}]){
  x.state.row={...x.state.row,...patch};
  assert.equal(await x.lookup(token),null);
  x.state.row={account_id:owner,app_account_token:token,fenced:false,is_anonymous:false};
 }
 x.state.row=null;assert.equal(await x.lookup(token),null);
});
test('DB errors, malformed account row or ambiguous multiple matches trigger retry not acceptance',async()=>{
 const x=fixture();x.state.error=true;
 await assert.rejects(x.lookup(token),{message:'APPLE_NOTIFICATION_OWNER_UNAVAILABLE'});
 x.state.error=false;x.state.row={...x.state.row,account_id:'invalid'};
 await assert.rejects(x.lookup(token),/APPLE_NOTIFICATION_OWNER_UNAVAILABLE/);
 x.state.row={account_id:owner,app_account_token:token,fenced:false,is_anonymous:false};
 x.state.rows=[x.state.row,x.state.row];
 await assert.rejects(x.lookup(token),/APPLE_NOTIFICATION_OWNER_UNAVAILABLE/);
});
test('unsigned/malformed token cannot query database and wrong project is disabled',async()=>{
 const x=fixture();
 await assert.rejects(x.lookup('not-a-uuid'),/APPLE_NOTIFICATION_TOKEN_INVALID/);
 assert.equal(x.calls.length,0);
 assert.throws(()=>createAppleNotificationOwnerLookup({db:x.db,config:{enabled:true,supabaseUrl:'https://example.invalid'}}),/DISABLED/);
 assert.throws(()=>createAppleNotificationOwnerLookup({db:x.db,config:{enabled:false,supabaseUrl:stage}}),/DISABLED/);
});

test('notification worker reads immutable Apple token from account identity without a user session',async()=>{
 const x=fixture();const read=createAppleNotificationAccountReader({config:x.config,db:x.db});
 assert.deepEqual(await read(owner),{
  accountId:owner,expectedAppAccountToken:token,
  linkedAccount:true,anonymous:false,writeFenced:false,verifiedServerSide:true
 });
 assert.deepEqual(x.calls[0].args,[owner]);
 assert.match(x.calls[0].sql,/where b\.account_id=\$1::uuid/);
 assert.match(x.calls[0].sql,/auth\.users/);
 assert.match(x.calls[0].sql,/account_erasure_write_fence_candidate/);
});
test('unlinked, anonymous, missing or erasure-fenced notification accounts are never processed',async()=>{
 const x=fixture(),read=createAppleNotificationAccountReader({config:x.config,db:x.db});
 for(const patch of [{fenced:true},{fenced:null},{is_anonymous:true},{is_anonymous:null}]){
  x.state.row={...x.state.row,...patch};
  assert.equal(await read(owner),null);
  x.state.row={account_id:owner,app_account_token:token,fenced:false,is_anonymous:false};
 }
 x.state.row=null;assert.equal(await read(owner),null);
});
test('private database errors and forged account rows fail closed',async()=>{
 const x=fixture(),read=createAppleNotificationAccountReader({config:x.config,db:x.db});
 x.state.error=true;
 await assert.rejects(read(owner),{message:'APPLE_NOTIFICATION_OWNER_UNAVAILABLE'});
 x.state.error=false;x.state.row={...x.state.row,account_id:'not-uuid'};
 await assert.rejects(read(owner),/APPLE_NOTIFICATION_OWNER_UNAVAILABLE/);
 x.state.row={account_id:owner,app_account_token:token,fenced:false,is_anonymous:false};
 x.state.rows=[x.state.row,x.state.row];
 await assert.rejects(read(owner),/APPLE_NOTIFICATION_OWNER_UNAVAILABLE/);
});
test('invalid claimed account and production project cannot read private Apple bindings',async()=>{
 const x=fixture(),read=createAppleNotificationAccountReader({config:x.config,db:x.db});
 await assert.rejects(read('invalid-id'),/APPLE_NOTIFICATION_ACCOUNT_INVALID/);
 assert.equal(x.calls.length,0);
 assert.throws(()=>createAppleNotificationAccountReader({
  config:{...x.config,supabaseUrl:'https://example.invalid'},db:x.db
 }),/APPLE_OWNER_READER_DISABLED/);
});
