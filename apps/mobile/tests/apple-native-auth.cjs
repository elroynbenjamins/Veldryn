const assert=require('node:assert/strict');
const fs=require('node:fs'),path=require('node:path'),vm=require('node:vm');
const ts=require('typescript');
const {createHash}=require('node:crypto');
const root=path.join(__dirname,'../src');
function load(file,modules={},globals={}){
 const context={exports:{},URL,URLSearchParams,...globals,require:name=>{
  assert.ok(Object.hasOwn(modules,name),'Unexpected dependency '+name);
  return modules[name];
 }};
 const source=fs.readFileSync(path.join(root,file),'utf8');
 vm.runInNewContext(ts.transpileModule(source,{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}}).outputText,context);
 return context.exports;
}
const callback=load('core/auth-callback.ts'),core=load('core/auth-account-link.ts',{'./auth-callback':callback});
const copy=v=>JSON.parse(JSON.stringify(v));
const guest={id:'guest-original',is_anonymous:true,identities:[],user_metadata:{}};
const linked={...guest,is_anonymous:false,identities:[{provider:'apple'}],email:'relay@privaterelay.appleid.com',email_confirmed_at:'2026-11-30T12:00:00Z'};
const session=user=>({user:copy(user),access_token:'test',refresh_token:'test'});
function nativeFixture(platform='ios',enabled='true',channel='staging',endpoint='https://iqfmmpvwanvvmxcftfxw.supabase.co'){
 let count=0;
 const f={calls:[],available:true,result:{identityToken:'id-token'},error:null};
 f.api=load('online/apple-signin.ts',{
  'react-native':{Platform:{OS:platform}},
  'expo-crypto':{getRandomBytesAsync:async length=>{assert.equal(length,32);count++;return Uint8Array.from({length:32},(_,i)=>(i+count)%256);},CryptoDigestAlgorithm:{SHA256:'sha256'},digestStringAsync:async(_,raw)=>createHash('sha256').update(raw).digest('hex')},
  'expo-apple-authentication':{isAvailableAsync:async()=>f.available,AppleAuthenticationScope:{EMAIL:0},signInAsync:async options=>{f.calls.push(options);if(f.error)throw f.error;return f.result;}}
 },{process:{env:{EXPO_PUBLIC_APPLE_ACCOUNT_LINKING_ENABLED:enabled,EXPO_PUBLIC_RELEASE_CHANNEL:channel,EXPO_PUBLIC_SUPABASE_URL:endpoint}}});
 return f;
}
function accountFixture(initial=guest){
 const f={session:initial?session(initial):null,server:initial?copy(initial):null,links:0,signIns:0,pickers:0,identity:{idToken:'id-token',nonce:'raw-nonce'},linkError:null,afterPicker:null,refreshWrong:false,readError:null};
 const auth={
  getSession:async()=>({data:{session:f.session},error:f.readError}),
  getUserIdentities:async()=>({data:{identities:f.server?.identities??[]},error:null}),
  linkIdentity:async args=>{
   f.links++;assert.equal(args.provider,'apple');assert.equal(args.token,'id-token');assert.equal(args.nonce,'raw-nonce');
   if(f.linkError)return {error:f.linkError};
   f.server={...f.server,...linked,id:f.server.id};f.session=session(f.server);return {error:null};
  },
  refreshSession:async()=>{const user=f.refreshWrong?{...f.server,id:'unexpected'}:f.server;f.session=session(user);return {data:{user,session:f.session},error:null};},
  signInWithIdToken:async args=>{
   f.signIns++;assert.equal(args.provider,'apple');assert.equal(args.nonce,'raw-nonce');assert.equal(args.token,'id-token');
   assert.equal(f.session,null,'never replace an existing session');
   f.server={...linked,id:'apple-account'};f.session=session(f.server);return {data:{user:f.server,session:f.session},error:null};
  }
 };
 f.api=load('online/account.ts',{
  'expo-linking':{createURL:()=> 'veldryn://auth'},'./supabase':{supabase:{auth}},'../core/auth-callback':callback,'../core/auth-account-link':core,
  './apple-signin.js':{requestNativeAppleIdentity:async()=>{f.pickers++;if(f.afterPicker)f.afterPicker();return f.identity;}}
 });
 return f;
}
(async()=>{
 const n=nativeFixture();
 const first=await n.api.requestNativeAppleIdentity(),second=await n.api.requestNativeAppleIdentity();
 assert.equal(first.nonce.length,64);assert.notEqual(first.nonce,second.nonce);
 assert.equal(n.calls[0].nonce,createHash('sha256').update(first.nonce).digest('hex'));
 assert.notEqual(n.calls[0].nonce,first.nonce);
 assert.equal(first.idToken,'id-token');
 n.error={code:'ERR_REQUEST_CANCELED'};assert.equal(await n.api.requestNativeAppleIdentity(),null);
 n.error=null;n.result={identityToken:null};await assert.rejects(()=>n.api.requestNativeAppleIdentity(),/could not be completed/);
 for(const f of [nativeFixture('android'),nativeFixture('ios','false'),nativeFixture('ios','true','production','https://nyjwigipamnvpdvpauuv.supabase.co')]){
  assert.equal(f.api.appleAccountLinkingEnabled,false);await assert.rejects(()=>f.api.requestNativeAppleIdentity(),/unavailable/);assert.equal(f.calls.length,0);
 }
 const unavailable=nativeFixture();unavailable.available=false;await assert.rejects(()=>unavailable.api.requestNativeAppleIdentity(),/unavailable/);assert.equal(unavailable.calls.length,0);
 const g=accountFixture();assert.equal((await g.api.signInOrLinkApple(guest.id)).id,guest.id);assert.equal(g.links,1);assert.equal(g.signIns,0);
 assert.equal((await g.api.inspectAppleAccountConnection(guest.id)).status,'linked');
 assert.equal((await g.api.signInOrLinkApple(guest.id)).id,guest.id);assert.equal(g.pickers,1,'already linked identity must not open another prompt');
 const email=accountFixture({...guest,id:'email-existing',email:'email@example.test',is_anonymous:false});
 assert.equal((await email.api.signInOrLinkApple('email-existing')).id,'email-existing');assert.equal(email.signIns,0);
 const fresh=accountFixture(null);assert.equal((await fresh.api.signInOrLinkApple(null)).id,'apple-account');assert.equal(fresh.links,0);assert.equal(fresh.signIns,1);
 const conflict=accountFixture();conflict.linkError={code:'identity_already_exists'};
 await assert.rejects(()=>conflict.api.signInOrLinkApple(guest.id),/already linked/);assert.equal(conflict.session.user.id,guest.id);assert.equal(conflict.signIns,0);
 const cancel=accountFixture();cancel.identity=null;assert.equal(await cancel.api.signInOrLinkApple(guest.id),null);assert.equal(cancel.links+cancel.signIns,0);
 const stale=accountFixture();await assert.rejects(()=>stale.api.signInOrLinkApple(null),/account changed/);assert.equal(stale.pickers,0);
 const switched=accountFixture();switched.afterPicker=()=>{switched.session=session({...guest,id:'different'});};
 await assert.rejects(()=>switched.api.signInOrLinkApple(guest.id),/account changed/);assert.equal(switched.links+switched.signIns,0);
 const wrong=accountFixture();wrong.refreshWrong=true;await assert.rejects(()=>wrong.api.signInOrLinkApple(guest.id),/account changed/);assert.equal(wrong.signIns,0);
 const failedRead=accountFixture();failedRead.readError=Error('storage failure');await assert.rejects(()=>failedRead.api.signInOrLinkApple(guest.id),/storage failure/);assert.equal(failedRead.pickers,0);
 assert.equal(core.accountLinkStep({...linked,user_metadata:{[core.GUEST_PASSWORD_PENDING]:true}}),'linked');
 assert.equal(core.accountLinkStep({...guest,identities:[{provider:'apple'}]}),'guest','anonymous state cannot be secured by identity hint');
 const app=require('../app.json').expo,eas=require('../eas.json');
 assert.equal(app.ios.usesAppleSignIn,true);assert.ok(app.plugins.includes('expo-apple-authentication'));
 assert.equal(eas.build['ios-testflight'].env.EXPO_PUBLIC_APPLE_ACCOUNT_LINKING_ENABLED,'false');
 assert.equal(eas.build.production.env.EXPO_PUBLIC_APPLE_ACCOUNT_LINKING_ENABLED,'false');
 for(const [name,profile] of Object.entries(eas.build))assert.notEqual(profile.env?.EXPO_PUBLIC_APPLE_ACCOUNT_LINKING_ENABLED,'true');
 // Production and explicitly held builds strip Apple sign-in; opt-in QA remains possible.
 const {applyAppleSignInHold}=require('../app.config.js');
 const held=applyAppleSignInHold(app,{EXPO_PUBLIC_RELEASE_CHANNEL:'production',EXPO_PUBLIC_APPLE_ACCOUNT_LINKING_ENABLED:'false'});
 assert.equal(held.ios.usesAppleSignIn,false);assert.ok(!held.plugins.includes('expo-apple-authentication'));assert.equal(held.plugins.length,app.plugins.length);assert.equal(held.plugins.at(-1),'./plugins/with-veldryn-apple-signin-hold');assert.equal(held.ios.bundleIdentifier,app.ios.bundleIdentifier);
 for(const env of [{EXPO_PUBLIC_RELEASE_CHANNEL:'staging'},{}])assert.equal(applyAppleSignInHold(app,env),app);
 const testflight=applyAppleSignInHold(app,{...eas.build.staging.env,...eas.build['ios-testflight'].env});
 assert.deepEqual(testflight,held,'TestFlight must hide Apple sign-in and strip entitlement');
 const conflicting=applyAppleSignInHold(app,{EXPO_PUBLIC_RELEASE_CHANNEL:'production',EXPO_PUBLIC_APPLE_ACCOUNT_LINKING_ENABLED:'true'});
 assert.deepEqual(conflicting,held,'a stray env flag cannot enable the production capability');
 const entitlement='com.apple.developer.applesignin',original={[entitlement]:['Default'],'aps-environment':'development'};
 const {appleSignInHeld}=require('../plugins/apple-signin-hold-policy');
 for(const env of [{EXPO_PUBLIC_RELEASE_CHANNEL:'production'},{EXPO_PUBLIC_APPLE_ACCOUNT_LINKING_ENABLED:'false'},{...eas.build.staging.env,...eas.build['ios-testflight'].env}])assert.equal(appleSignInHeld(env),true,'held builds must strip the native entitlement, not only the config');
 for(const env of [{EXPO_PUBLIC_RELEASE_CHANNEL:'staging'},{}])assert.equal(appleSignInHeld(env),false);
 const holdMod=require('../plugins/with-veldryn-apple-signin-hold');
 const priorChannel=process.env.EXPO_PUBLIC_RELEASE_CHANNEL,priorLinking=process.env.EXPO_PUBLIC_APPLE_ACCOUNT_LINKING_ENABLED;
 try{
  delete process.env.EXPO_PUBLIC_RELEASE_CHANNEL;process.env.EXPO_PUBLIC_APPLE_ACCOUNT_LINKING_ENABLED='false';
  assert.equal(typeof holdMod({name:'VELDRYN'}).mods?.ios?.entitlements,'function','a TestFlight hold must register the entitlement mod, not pass the config through');
  delete process.env.EXPO_PUBLIC_APPLE_ACCOUNT_LINKING_ENABLED;
  assert.equal(holdMod({name:'VELDRYN'}).mods,undefined,'an unheld build must leave the native project alone');
 }finally{
  if(priorChannel===undefined)delete process.env.EXPO_PUBLIC_RELEASE_CHANNEL;else process.env.EXPO_PUBLIC_RELEASE_CHANNEL=priorChannel;
  if(priorLinking===undefined)delete process.env.EXPO_PUBLIC_APPLE_ACCOUNT_LINKING_ENABLED;else process.env.EXPO_PUBLIC_APPLE_ACCOUNT_LINKING_ENABLED=priorLinking;
 }
 const {removeAppleSignInEntitlement}=require('../plugins/with-veldryn-apple-signin-hold');
 assert.deepEqual(removeAppleSignInEntitlement(original),{'aps-environment':'development'});
 assert.deepEqual(original[entitlement],['Default'],'do not mutate unrelated config objects');
 assert.deepEqual(applyAppleSignInHold({...app,ios:{...app.ios,entitlements:original}},{EXPO_PUBLIC_RELEASE_CHANNEL:'production'}).ios.entitlements,{'aps-environment':'development'});
 console.log('Apple native authentication: nonce, cancellation, account preservation, conflicts, session races and build fences passed');
})().catch(error=>{console.error(error);process.exitCode=1;});
