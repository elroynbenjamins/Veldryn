// The real online/supabase.ts and the real auth-js client against a mocked auth server.
const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),vm=require('node:vm'),ts=require('typescript');
const src=path.join(__dirname,'../src'),realNow=Date.now.bind(Date),HOUR=3600e3,BASE='https://auth.example.test';
let server,calls,secure,skew=0;
Date.now=()=>realNow()+skew;
const native={
 'expo-linking':{createURL:()=>'veldryn://auth'},
 'react-native':{Platform:{OS:'android'}},
 '@react-native-async-storage/async-storage':{__esModule:true,default:{getItem:async()=>null,setItem:async()=>{},removeItem:async()=>{}}},
 'expo-secure-store':{getItemAsync:async key=>secure.get(key)??null,setItemAsync:async(key,value)=>{secure.set(key,value);},deleteItemAsync:async key=>{secure.delete(key);}},
};
const fakeFetch=async(url,init)=>{calls.push({url:String(url),at:realNow()});return server(String(url),init);};
/** Loads a fresh module graph so every scenario gets its own client and storage. */
function load(file,cache=new Map()){
 const full=[file,file+'.ts',file+'.tsx'].find(name=>fs.existsSync(name)&&fs.statSync(name).isFile());
 if(cache.has(full))return cache.get(full).exports;
 const module={exports:{}};cache.set(full,module);
 const box={module,exports:module.exports,process:{env:{EXPO_PUBLIC_SUPABASE_URL:BASE,EXPO_PUBLIC_SUPABASE_ANON_KEY:'publishable'}},__DEV__:true,fetch:fakeFetch,Response,Headers,Request,URL,URLSearchParams,console,setTimeout,clearTimeout,setInterval,clearInterval,Date,JSON,Number,Map,Set,Promise,Error,
  require:name=>name.startsWith('.')?load(path.join(path.dirname(full),name),cache):native[name]??require(name)};
 vm.runInNewContext(ts.transpileModule(fs.readFileSync(full,'utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022,esModuleInterop:true}}).outputText,box);
 return module.exports;
}
const reply=(status,body,headers={})=>new Response(typeof body==='string'?body:JSON.stringify(body),{status,headers:{'content-type':'application/json',...headers}});
const user={id:'00000000-0000-4000-8000-000000000001',aud:'authenticated',is_anonymous:true};
let serial=0;
const session=(expiresIn=3600)=>({access_token:`a.b.${++serial}`,refresh_token:`refresh-${serial}`,token_type:'bearer',expires_in:expiresIn,expires_at:Math.floor(realNow()/1000)+expiresIn,user});
const isRefresh=url=>url.includes('/auth/v1/token')&&url.includes('grant_type=refresh_token');
const KEY='sb-auth-auth-token';
async function client({stored,clock=0,onRefresh=()=>reply(200,session())}){
 skew=clock;calls=[];secure=new Map();server=url=>isRefresh(url)?onRefresh():url.includes('/auth/v1/signup')?reply(200,session()):reply(200,{});
 if(stored)secure.set(KEY,JSON.stringify(stored));
 const graph=new Map(),{supabase}=load(path.join(src,'online/supabase'),graph);
 assert.equal(supabase.auth.storageKey,KEY);
 await supabase.auth.stopAutoRefresh();
 const events=[];supabase.auth.onAuthStateChange(event=>events.push(event));
 return {supabase,events,account:()=>load(path.join(src,'online/account'),graph),refreshes:()=>calls.filter(row=>isRefresh(row.url)).length,read:async()=>(await supabase.auth.getSession()).data.session,saved:()=>secure.has(KEY)};
}
const expired=()=>({...session(),expires_at:Math.floor(Date.now()/1000)-60});
(async()=>{
 // A phone two hours fast: one refresh heals the session, then no more traffic.
 for(const [label,clock] of [['+2h',2*HOUR],['-2h',-2*HOUR],['+50min',50*60e3],['exact',0]]){
  const c=await client({clock});
  assert.equal((await c.supabase.auth.signInAnonymously()).error,null,label);
  for(let i=0;i<14;i++)assert.ok(await c.read(),label);
  assert.equal(c.refreshes(),0,`${label}: a new session is not refreshed again and again`);
  const left=(await c.read()).expires_at-Date.now()/1000;
  assert.ok(left>3500&&left<3700,`${label}: expiry is measured on the device clock (${left})`);
  assert.ok(!c.events.includes('SIGNED_OUT'),label);
 }
 {
  const stored=session(),c=await client({clock:2*HOUR,stored});
  for(let i=0;i<14;i++)assert.ok(await c.read());
  assert.equal(c.refreshes(),1,'a session stored by an older build heals after one refresh');
 }
 // Rate limit: the session stays, auth-js backs off and the limit is not hammered.
 {
  skew=0;let limited=true;
  const stored=expired(),c=await client({stored,onRefresh:()=>limited?reply(429,{code:'over_request_rate_limit',message:'limit'}):reply(200,session())});
  const {data,error}=await c.supabase.auth.getSession();
  assert.equal(data.session,null);assert.equal(error.name,'AuthRetryableFetchError');
  assert.ok(c.saved(),'429 keeps the stored session');assert.ok(!c.events.includes('SIGNED_OUT'));
  assert.ok(c.refreshes()<=3,`retries wait for the limit (${c.refreshes()} requests)`);
  const before=c.refreshes();for(let i=0;i<10;i++)await c.read();
  assert.equal(c.refreshes(),before,'further reads during the cooldown send nothing');
  limited=false;skew=61e3+15e3;
  assert.ok(await c.read(),'the same session recovers after the limit');assert.ok(c.saved());
 }
 // Answers that say nothing about the token keep a guest's only credential.
 const {refreshRefused}=load(path.join(src,'online/auth-fetch'));
 for(const [status,body] of [[403,null],[404,{message:'no Route matched'}],[401,{message:'Invalid API key',hint:'x'}],[401,{code:'UNAUTHORIZED_INVALID_API_KEY'}],[409,{code:'conflict'}],[408,{code:'request_timeout'}],[429,{code:'refresh_token_not_found'}],[500,{code:'refresh_token_not_found'}]])assert.equal(refreshRefused(status,body),false,`${status} ${JSON.stringify(body)}`);
 for(const [status,body] of [[400,{code:'refresh_token_not_found',message:'x'}],[400,{code:400,error_code:'refresh_token_already_used',msg:'x'}],[400,{error:'invalid_grant',error_description:'x'}],[400,{code:400,msg:'Invalid Refresh Token'}],[403,{code:'user_banned',message:'x'}],[403,{code:'session_not_found',message:'x'}]])assert.equal(refreshRefused(status,body),true,`${status} ${JSON.stringify(body)}`);
 {
  skew=0;const c=await client({stored:expired(),onRefresh:()=>calls.length===1?new Response('<html>Sign in to this Wi-Fi</html>',{status:403}):reply(200,session())});
  assert.ok(await c.read(),'a proxy page is retried');assert.ok(c.saved());assert.ok(!c.events.includes('SIGNED_OUT'));
 }
 // A refused refresh token still ends the session.
 {
  skew=0;const c=await client({stored:expired(),onRefresh:()=>reply(400,{code:'refresh_token_not_found',message:'Invalid Refresh Token: Refresh Token Not Found'},{'x-supabase-api-version':'2024-01-01'})});
  assert.equal(await c.read(),null);assert.equal(c.refreshes(),1);assert.ok(!c.saved());assert.ok(c.events.includes('SIGNED_OUT'));
 }
 // A clock corrected after sign-in leaves an expired token looking valid; the server's refusal renews it.
 {
  const stored={...session(),expires_at:Math.floor(realNow()/1000)+7200},c=await client({stored}),serve=server;
  server=(url,init)=>url.includes('/auth/v1/user')?init.headers.Authorization===`Bearer ${stored.access_token}`?reply(403,{code:'bad_jwt',message:'token is expired'},{'x-supabase-api-version':'2024-01-01'}):reply(200,user):serve(url,init);
  const next=await c.account().refreshCurrentAccountSession();
  assert.notEqual(next.access_token,stored.access_token);assert.equal(next.user.id,user.id);assert.equal(c.refreshes(),1);
 }
 // The rebuilt response and the untouched endpoints.
 {
  const {authSafeFetch}=load(path.join(src,'online/auth-fetch'));
  const body=JSON.stringify(session()),original=()=>new Response(body,{status:200,headers:{'content-length':String(body.length),'content-encoding':'gzip','x-kept':'1'}});
  const wrapped=authSafeFetch(async()=>original());
  for(const endpoint of ['token?grant_type=password','token?grant_type=pkce','signup','verify?redirect_to=x']){
   const next=await wrapped(`${BASE}/auth/v1/${endpoint}`),json=await next.json();
   assert.equal(next.status,200);assert.equal(next.ok,true);assert.equal(next.headers.get('content-length'),null);assert.equal(next.headers.get('content-encoding'),null);assert.equal(next.headers.get('x-kept'),'1');
   assert.ok(!('expires_at'in json),endpoint);assert.deepEqual({...json,expires_at:JSON.parse(body).expires_at},JSON.parse(body));
  }
  for(const endpoint of ['auth/v1/user','auth/v1/token/other','rest/v1/rpc/token','functions/v1/gameplay']){
   const exact=original(),through=authSafeFetch(async()=>exact);
   assert.equal(await through(`${BASE}/${endpoint}`),exact,`${endpoint} is passed through`);
  }
  const limited=reply(429,{code:'over_request_rate_limit'}),passwords=authSafeFetch(async()=>limited);
  assert.equal(await passwords(`${BASE}/auth/v1/token?grant_type=password`),limited,'a rate-limited password sign-in keeps its own error');
  const unconfirmed=await authSafeFetch(async()=>reply(200,{id:user.id,email:'x'}))(`${BASE}/auth/v1/signup`);
  assert.equal((await unconfirmed.json()).id,user.id);
 }
 console.log('PASS auth clock skew, rate limits and guest credential');process.exit(0);
})().catch(error=>{console.error(error);process.exit(1);});
