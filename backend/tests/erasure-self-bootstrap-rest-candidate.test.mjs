import {test} from 'node:test';
import assert from 'node:assert/strict';
import {createSelfBootstrapAuthenticator} from '../supabase/functions/_shared/erasure-self-bootstrap-rest-candidate.mjs';
async function regression(make){
 const assert=(x,m)=>{if(!x)throw Error(m)};
 const player={accountId:'00000000-0000-4000-8000-000000000311',adminQa:false};
 const token='abc.def.ghi',url='https://fixture.supabase.co',key='sb_publishable_fixture';
 const cfg={enabled:true,authenticatePlayer:async()=>player,projectUrl:url,publishableKey:key,fetchImpl:async()=>({ok:true,json:async()=>true})};
 let calls=0;
 const good=make({...cfg,fetchImpl:async(u,o)=>{calls++;assert(u===url+'/rest/v1/rpc/erasure_bootstrap_self_candidate'&&o.headers.Authorization==='Bearer '+token&&o.headers.apikey===key&&o.body==='{}'&&o.redirect==='error','request');return {ok:true,json:async()=>true};}});
 assert(await good(token)===player&&await good(token)===player&&calls===2,'success/no cache');
 assert(await good('bad')===null&&calls===2,'malformed token');
 assert(await make({...cfg,authenticatePlayer:async()=>null,fetchImpl:async()=>{throw Error('unexpected')}})(token)===null,'unverified');
 assert(await make({...cfg,fetchImpl:async()=>({ok:true,json:async()=>false})})(token)===null,'closed');
 assert(await make({enabled:false,authenticatePlayer:async()=>player})('legacy')===player,'disabled');
 for(const patch of [{publishableKey:'sb_secret_fixture'},{publishableKey:'a.eyJyb2xlIjoic2VydmljZV9yb2xlIn0.c'},{projectUrl:'http://fixture.supabase.co'},{fetchImpl:undefined}]){
  let rejected=false;try{make({...cfg,...patch})}catch{rejected=true}assert(rejected,'invalid configuration');
 }
 for(const response of [{ok:false},{ok:true,json:async()=>({allowed:true})}]){
  let rejected=false;try{await make({...cfg,fetchImpl:async()=>response})(token)}catch{rejected=true}assert(rejected,'failed response');
 }
 let denied=false;try{await make({...cfg,fetchImpl:async()=>{throw Error('unavailable')}})(token)}catch{denied=true}assert(denied,'transport failure');
 assert(await make({...cfg,publishableKey:'a.eyJyb2xlIjoiYW5vbiJ9.c'})(token)===player,'legacy key');
 return 13;
}
test('Self-bootstrap REST adapter regression',async()=>assert.equal(await regression(createSelfBootstrapAuthenticator),13));
