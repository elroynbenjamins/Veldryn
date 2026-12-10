const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),vm=require('node:vm'),ts=require('typescript');
function load(file,dependencies={}){
 const box={exports:{},URL,URLSearchParams,require:name=>{if(!(name in dependencies))throw Error(`Unexpected dependency ${name}`);return dependencies[name];}};
 vm.runInNewContext(ts.transpileModule(fs.readFileSync(path.join(__dirname,'../src',file),'utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022,jsx:ts.JsxEmit.ReactJSX}}).outputText,box);
 return box.exports;
}
const callback=load('core/auth-callback.ts'),link=load('core/auth-account-link.ts',{'./auth-callback':callback}),flag=link.GUEST_PASSWORD_PENDING;
const copy=value=>JSON.parse(JSON.stringify(value));
const guest=()=>({id:'guest-a',is_anonymous:true,email:'',user_metadata:{display_name:'Aster'}});
const verified=()=>({...guest(),email:'aster@example.test',is_anonymous:false,email_confirmed_at:'2026-10-04T20:00:00Z'});
const token=user=>`header.${Buffer.from(JSON.stringify({is_anonymous:Boolean(user.is_anonymous),email:user.email||''})).toString('base64url')}.signature`;
const sessionFor=user=>({access_token:token(user),refresh_token:'test-refresh',user:copy(user)});
function fixture(initial=guest()){
 const f={server:copy(initial),session:sessionFor(initial),writes:[],refreshes:0,resends:0,signups:0,exchanges:0,googleLinks:0,googleTokenSignIns:0,googlePickerCalls:0,signOuts:0,identityReads:0,identityFailure:null,linkFailure:null,onGoogleIdentity:null,readFailure:null,writeFailure:null,refreshFailure:null,sessionReadFailure:null,guestSignIns:0};
 const auth={
  getSession:async()=>({data:{session:f.session},error:f.sessionReadFailure}),
  signOut:async()=>{f.signOuts++;f.session=null;return {error:null};},
  signInAnonymously:async()=>{f.guestSignIns++;f.session=sessionFor(guest());return {data:{user:f.session.user},error:null};},
  getUser:async()=>({data:{user:copy(f.server)},error:f.readFailure}),
  updateUser:async(attributes,options)=>{
   f.writes.push(copy({attributes,options}));
   if(f.writeFailure){const error=f.writeFailure;f.writeFailure=null;return {data:{user:null},error};}
   if(attributes.email)f.server.new_email=attributes.email;
   if(attributes.data)f.server.user_metadata={...f.server.user_metadata,...attributes.data};
   f.session={...f.session,user:copy(f.server)};
   return {data:{user:copy(f.server)},error:null};
  },
  refreshSession:async()=>{f.refreshes++;if(f.refreshFailure)return {data:{session:null},error:f.refreshFailure};f.session=sessionFor(f.server);return {data:{session:f.session,user:copy(f.server)},error:null};},
  resend:async()=>{f.resends++;return {error:null};},
  signUp:async()=>{f.signups++;throw Error('Unexpected account creation');},
  exchangeCodeForSession:async()=>{f.exchanges++;return {error:null};},
  getUserIdentities:async()=>{f.identityReads++;return {data:{identities:copy(f.server.identities??[])},error:f.identityFailure};},
  linkIdentity:async credentials=>{f.googleLinks++;assert.equal(credentials.provider,'google');assert.equal(credentials.nonce,'fixture-raw-google-nonce');assert.ok(credentials.token);if(f.linkFailure)return {data:{user:null},error:f.linkFailure};f.server={...f.server,is_anonymous:false,email:'google@example.test',email_confirmed_at:'2026-10-06T08:00:00Z',identities:[{provider:'google'}]};f.session=sessionFor(f.server);return {data:{user:copy(f.server)},error:null};},
  signInWithIdToken:async credentials=>{f.googleTokenSignIns++;assert.equal(credentials.provider,'google');assert.equal(credentials.token,'google-id-token');assert.equal(credentials.nonce,'fixture-raw-google-nonce');if(f.session)throw Error('Existing guest must link rather than replace its identity');f.server={...verified(),id:'new-google-user',email:'google@example.test',identities:[{provider:'google'}]};f.session=sessionFor(f.server);return {data:{user:copy(f.server),session:f.session},error:null};},
 };
 const client={auth,from:()=>{throw Error('Account linking must not depend on a profile write');}};
 f.api=load('online/account.ts',{'expo-linking':{createURL:()=> 'veldryn://auth'},'./supabase':{supabase:client},'./google-signin.js':{requestNativeGoogleIdentity:async()=>{f.googlePickerCalls++;if(f.onGoogleIdentity)await f.onGoogleIdentity();return {idToken:'google-id-token',nonce:'fixture-raw-google-nonce',email:'google@example.test',displayName:'Google Aster'};}},'../core/auth-callback':callback,'../core/auth-account-link':link});
 return f;
}
function deferred(){let resolve,reject;const promise=new Promise((yes,no)=>{resolve=yes;reject=no;});return {promise,resolve,reject};}
(async()=>{
 let checks=0;
 assert.equal(link.accountLinkStep(guest()),'guest');
 assert.equal(link.accountLinkStep({...guest(),user_metadata:{email_verified:true}}),'guest','editable metadata cannot verify a guest');
 assert.equal(link.accountLinkStep(verified()),'linked','accounts linked by older builds stay linked');
 assert.equal(link.accountLinkStep({...verified(),user_metadata:{[flag]:'true'}}),'linked','only a boolean flag requests password setup');checks++;

 // SecureStore: a missing chunk is a restore error, never a clean signed-out state.
 const stored=new Map();
 let failRemove=false;
 const storage=callback.chunkedAuthStorage({
  getItem:async key=>stored.get(key)??null,
  setItem:async(key,value)=>{stored.set(key,value);},
  removeItem:async key=>{if(failRemove&&key!=='session')throw Error('cleanup failed');stored.delete(key);},
 });
 assert.equal(await storage.getItem('session'),null);
 await storage.setItem('session','a'.repeat(3500));
 assert.equal(await storage.getItem('session'),'a'.repeat(3500));
 failRemove=true;
 await storage.setItem('session','b'.repeat(3500));
 assert.equal(await storage.getItem('session'),'b'.repeat(3500),'post-commit cleanup failure does not invalidate the new session');
 const manifest=JSON.parse(stored.get('session'));
 stored.delete('session.'+manifest.generation+'.1');
 await assert.rejects(()=>storage.getItem('session'),/Unable to restore your account/);
 await storage.removeItem('session');
 assert.equal(await storage.getItem('session'),null);checks++;

 const guestEntry=fixture();
 assert.equal((await guestEntry.api.signInAsGuest()).id,'guest-a');
 assert.equal(guestEntry.guestSignIns,0,'existing guest reused');
 guestEntry.session=null;guestEntry.sessionReadFailure=Error('storage unavailable');
 await assert.rejects(()=>guestEntry.api.signInAsGuest(),/storage unavailable/);
 assert.equal(guestEntry.guestSignIns,0,'a session read error must not create an account');
 guestEntry.sessionReadFailure=null;
 await Promise.all([guestEntry.api.signInAsGuest(),guestEntry.api.signInAsGuest()]);
 assert.equal(guestEntry.guestSignIns,1,'concurrent explicit guest requests create at most one session');checks++;

 const f=fixture();
 await f.api.upgradeGuestAccount(' Aster@Example.Test ',' Aster ','guest-a');
 assert.equal(f.writes.length,1);assert.equal(f.writes[0].attributes.email,'aster@example.test');
 assert.equal(f.writes[0].attributes.password,undefined,'email step never sends or stores a password');
 assert.deepEqual(f.writes[0].attributes.data,{display_name:'Aster',[flag]:true});
 assert.equal(f.writes[0].options.emailRedirectTo,'veldryn://auth');
 assert.equal(f.session.user.id,'guest-a');assert.equal(link.accountLinkStep(copy(f.session.user)),'verify_email','pending setup survives session serialization/restart');checks++;

 await f.api.resendGuestAccountConfirmation('guest-a');
 assert.equal(f.resends,0,'guest resend must use the authenticated pending email update, not unauthenticated email lookup');
 assert.equal(f.writes.length,2);assert.deepEqual(f.writes[1].attributes,{email:'aster@example.test'});
 assert.equal(f.writes[1].options.emailRedirectTo,'veldryn://auth');assert.equal(f.session.user.user_metadata[flag],true);checks++;

 await assert.rejects(()=>f.api.finishGuestAccount('Asterfall9!','guest-a'),/Confirm your email/);
 assert.equal(f.writes.length,2,'unverified password rejected before auth mutation');checks++;

 // Confirming in a browser changes the server user but does not update the app's
 // cached getSession result. The next startup/resume/manual check must renew it.
 f.server={...verified(),user_metadata:{display_name:'Aster',[flag]:true}};
 assert.equal(f.session.user.is_anonymous,true);
 const linked=await f.api.refreshCurrentAccountSession();
 assert.equal(linked.user.id,'guest-a');assert.equal(linked.user.is_anonymous,false);assert.equal(f.refreshes,1);
 assert.equal(link.accountLinkStep(linked.user),'set_password');assert.equal(link.accountTokenNeedsRefresh(linked,f.server),false);checks++;

 const unchanged=await f.api.refreshCurrentAccountSession();assert.equal(unchanged,linked);assert.equal(f.refreshes,1,'ordinary foreground checks do not force another token refresh');checks++;

 await f.api.finishGuestAccount('Asterfall9!','guest-a');
 assert.equal(f.writes.at(-1).attributes.password,'Asterfall9!');assert.deepEqual(f.writes.at(-1).attributes.data,{[flag]:false});
 assert.equal(f.session.user.id,'guest-a');assert.equal(link.accountLinkStep(f.session.user),'linked');assert.equal(f.signups,0);checks++;

 const passwordFailure=fixture({...verified(),user_metadata:{[flag]:true}});
 passwordFailure.writeFailure=Object.assign(Error('Password service unavailable'),{code:'unexpected_failure'});
 await assert.rejects(()=>passwordFailure.api.finishGuestAccount('Asterfall9!','guest-a'),/unavailable/);
 assert.equal(passwordFailure.session.user.user_metadata[flag],true,'failed password writes keep the resumable prompt');
 await passwordFailure.api.finishGuestAccount('Asterfall9!','guest-a');assert.equal(passwordFailure.session.user.user_metadata[flag],false);checks++;

 const samePassword=fixture({...verified(),user_metadata:{[flag]:true}});
 samePassword.writeFailure=Object.assign(Error('New password should be different'),{code:'same_password'});
 await samePassword.api.finishGuestAccount('Asterfall9!','guest-a');
 assert.equal(samePassword.writes.length,2);assert.deepEqual(samePassword.writes[1].attributes,{data:{[flag]:false}});assert.equal(link.accountLinkStep(samePassword.session.user),'linked');checks++;

 const exists=fixture();exists.writeFailure=Object.assign(Error('Already registered'),{code:'email_exists'});
 await assert.rejects(()=>exists.api.upgradeGuestAccount('other@example.test','Aster','guest-a'),/already in use/);
 assert.equal(exists.session.user.id,'guest-a');assert.equal(exists.session.user.email,'');assert.equal(exists.signups,0);
 await assert.rejects(()=>exists.api.createOnlineAccount('other@example.test','Asterfall9!','Aster'),/keep your progress/);assert.equal(exists.signups,0);checks++;

 const wrongAccount=fixture();
 await assert.rejects(()=>wrongAccount.api.upgradeGuestAccount('aster@example.test','Aster','different-user'),/account changed/);
 await assert.rejects(()=>wrongAccount.api.finishGuestAccount('Asterfall9!','different-user'),/account changed/);
 assert.equal(wrongAccount.writes.length,0);checks++;

 const oldJwt=fixture(verified());oldJwt.session.access_token=token(guest());
 await oldJwt.api.refreshCurrentAccountSession();assert.equal(oldJwt.refreshes,1,'USER_UPDATED may save a permanent user while its JWT still identifies a guest');checks++;

 const unicodeUser={...verified(),email:'élroy@example.test'};
 assert.equal(link.accountTokenNeedsRefresh(sessionFor(unicodeUser),unicodeUser),false,'UTF-8 claims work without browser atob/TextDecoder globals');checks++;

 const failedRefresh=fixture();failedRefresh.server=verified();failedRefresh.refreshFailure=Error('offline');
 await assert.rejects(()=>failedRefresh.api.refreshCurrentAccountSession(),/offline/);assert.equal(failedRefresh.session.user.is_anonymous,true);
 failedRefresh.refreshFailure=null;await failedRefresh.api.refreshCurrentAccountSession();assert.equal(failedRefresh.refreshes,2);assert.equal(failedRefresh.session.user.is_anonymous,false);checks++;

 for(const replacement of [null,sessionFor({...verified(),id:'different-user'})]){
  let current=sessionFor(guest()),started=deferred(),release=deferred(),renewals=0;
  const request=link.reconcileAccountSession({readSession:async()=>current,readUser:async()=>{started.resolve();return release.promise;},refreshSession:async()=>{renewals++;return null;}});
  await started.promise;current=replacement;release.resolve(verified());
  assert.equal(await request,replacement);assert.equal(renewals,0,'an old user read cannot refresh after sign-out/account switch');checks++;
 }

 let current=sessionFor(guest()),started=deferred(),release=deferred();
 const userUpdate=link.reconcileAccountSession({readSession:async()=>current,readUser:async()=>{started.resolve();return release.promise;},refreshSession:async()=>{throw Error('Do not replace newer user state');}});
 await started.promise;current={...current,user:{...guest(),new_email:'fresh@example.test',user_metadata:{[flag]:true}}};release.resolve(guest());
 assert.equal(await userUpdate,current,'a later USER_UPDATED event wins over an older user fetch');checks++;

 for(const replacement of [null,sessionFor({...verified(),id:'different-user'})]){
  let current=sessionFor(guest()),started=deferred(),release=deferred();
  const request=link.reconcileAccountSession({readSession:async()=>current,readUser:async()=>verified(),refreshSession:async()=>{started.resolve();return release.promise;}});
  await started.promise;current=replacement;release.resolve(sessionFor(verified()));
  assert.equal(await request,replacement,'late token refresh completion cannot restore the previous account');checks++;
 }

 await assert.rejects(()=>link.reconcileAccountSession({readSession:async()=>sessionFor(guest()),readUser:async()=>({...verified(),id:'wrong-id'}),refreshSession:async()=>{throw Error('Unexpected refresh');}}),/account changed/);checks++;

 assert.equal(callback.authCallbackCode('not a url','veldryn://auth'),null);
 assert.equal(callback.authCallbackCode('https://evil.example/auth?code=steal','veldryn://auth'),null);
 assert.equal(callback.authCallbackCode('veldryn://credentials@auth?code=steal','veldryn://auth'),null);
 assert.equal(callback.authCallbackCode('veldryn://auth/other?code=steal','veldryn://auth'),null);
 assert.equal(callback.authCallbackCode('veldryn://auth?code=confirmed','veldryn://auth'),'confirmed');
 assert.throws(()=>callback.authCallbackCode('veldryn://auth#error_code=otp_expired&error_description=Use%20the%20latest%20email','veldryn://auth'),/latest email/);
 assert.throws(()=>callback.authCallbackCode('veldryn://auth?error=access_denied','veldryn://auth'),/could not be verified/);checks++;

 const googleSignedOut=fixture();googleSignedOut.session=null;
 const googleSignedOutUser=await googleSignedOut.api.signInOrLinkGoogle(null);
 assert.equal(googleSignedOutUser.id,'new-google-user');
 assert.equal(googleSignedOut.googleTokenSignIns,1,'Signed-out Google login uses the nonce-bound ID token');
 assert.equal(googleSignedOut.googleLinks,0,'Signed-out Google login does not link to an old account');checks++;

 const googleGuest=fixture();
 const googleUser=await googleGuest.api.signInOrLinkGoogle('guest-a');
 assert.equal(googleGuest.googleLinks,1);assert.equal(googleUser.id,'guest-a');
 assert.equal(googleUser.is_anonymous,false);assert.equal(googleUser.email,'google@example.test');
 assert.equal(googleGuest.refreshes,1,'Google linking refreshes the same VELDRYN session');
 assert.equal(googleGuest.session.user.id,'guest-a','Google linking preserves the guest UUID/progress owner');checks++;

 assert.equal((await googleGuest.api.inspectGoogleAccountConnection('guest-a')).status,'linked','Google account connection uses fresh Supabase identities, not Play Games');checks++;

 const existingGoogle=fixture({...verified(),identities:[{provider:'google'}]});
 const already=await existingGoogle.api.signInOrLinkGoogle('guest-a');
 assert.equal(already.id,'guest-a');assert.equal(existingGoogle.googlePickerCalls,0,'already-linked Google account does not reopen the picker');
 assert.equal(existingGoogle.googleLinks,0,'already-linked Google account does not issue a duplicate mutation');checks++;

 const noGoogle=fixture();
 assert.equal((await noGoogle.api.inspectGoogleAccountConnection('guest-a')).status,'not_linked');
 assert.equal((await noGoogle.api.inspectGoogleAccountConnection('other-user')).status,'error','status never leaks across VELDRYN accounts');
 noGoogle.identityFailure=Error('temporary network error');
 assert.equal((await noGoogle.api.inspectGoogleAccountConnection('guest-a')).status,'error','unavailable status is not mistaken for unlinked');checks++;

 const alreadyUsed=fixture();alreadyUsed.linkFailure=Object.assign(Error('identity already exists'),{code:'identity_already_exists'});
 await assert.rejects(()=>alreadyUsed.api.signInOrLinkGoogle('guest-a'),/another VELDRYN account/);
 assert.equal(alreadyUsed.session.user.id,'guest-a','an identity conflict cannot replace existing progress');checks++;

 const changedDuringPicker=fixture();changedDuringPicker.onGoogleIdentity=async()=>{
  changedDuringPicker.session=sessionFor({...verified(),id:'different-user'});
 };
 await assert.rejects(()=>changedDuringPicker.api.signInOrLinkGoogle('guest-a'),/account changed/);
 assert.equal(changedDuringPicker.googleLinks,0,'account switch during Google picker must stop linking');checks++;

 const wrongGoogleIntent=fixture();
 await assert.rejects(()=>wrongGoogleIntent.api.signInOrLinkGoogle(null),/account changed/);
 await assert.rejects(()=>wrongGoogleIntent.api.signInOrLinkGoogle('other-user'),/account changed/);
 assert.equal(wrongGoogleIntent.googlePickerCalls,0);
 const freshIntent=fixture();freshIntent.session=null;
 freshIntent.onGoogleIdentity=async()=>{freshIntent.session=sessionFor({...verified(),id:'replacement-account'});};
 await assert.rejects(()=>freshIntent.api.signInOrLinkGoogle(null),/account changed/);
 assert.equal(freshIntent.googleTokenSignIns+freshIntent.googleLinks,0);
 assert.equal(freshIntent.session.user.id,'replacement-account');checks++;

 const staleLogout=fixture();
 await assert.rejects(()=>staleLogout.api.signOut('previous-account'),/account changed/);
 assert.equal(staleLogout.signOuts,0);
 const pickerStarted=deferred(),pickerDone=deferred();
 staleLogout.onGoogleIdentity=async()=>{pickerStarted.resolve();await pickerDone.promise;};
 const linking=staleLogout.api.signInOrLinkGoogle('guest-a');
 await pickerStarted.promise;
 const logout=staleLogout.api.signOut('guest-a');
 staleLogout.session=sessionFor({...verified(),id:'replacement-account'});
 pickerDone.resolve();
 await assert.rejects(linking,/account changed/);await assert.rejects(logout,/account changed/);
 assert.equal(staleLogout.signOuts,0);
 await staleLogout.api.signOut('replacement-account');
 assert.equal(staleLogout.signOuts,1);assert.equal(staleLogout.session,null);checks++;

 const codeLess=fixture();codeLess.server=verified();
 await codeLess.api.completeMagicLink('veldryn://auth');assert.equal(codeLess.exchanges,0);
 assert.equal((await codeLess.api.refreshCurrentAccountSession()).user.is_anonymous,false,'a code-less callback can discover external verification using the same guest');checks++;

 // Exercise the real AuthSessionProvider: a delayed initial read and a
 // failed deep link cannot disturb a newer session.
 const React=require('react'),{act,create}=require('react-test-renderer');
 globalThis.IS_REACT_ACT_ENVIRONMENT=true;
 const initial=deferred(),exchange=deferred();
 let authListener,linkListener,refreshCalls=0,stops=0,unsubscribed=false,removed=false,latest;
 let providerSession=sessionFor(guest());
 const alerts=[];
 const provider=load('online/AuthSessionProvider.tsx',{
  react:React,'react/jsx-runtime':require('react/jsx-runtime'),
  'react-native':{AppState:{currentState:'active',addEventListener:()=>({remove(){}})}},
  'expo-linking':{getInitialURL:async()=>null,addEventListener:(_event,fn)=>{linkListener=fn;return{remove(){removed=true}}}},
  '../core/game-alerts':{gameAlert:{alert:(...args)=>alerts.push(args)}},
  '../core/auth-callback':callback,'../core/auth-account-link':link,
  './account-recovery':{accountRecoveryStorage:{read:async()=>null,write:async()=>{}}},
  './account':{accountRedirect:()=> 'veldryn://auth',currentSession:async()=>providerSession,completeMagicLink:()=>exchange.promise,
   refreshCurrentAccountSession:async()=>{refreshCalls++;return providerSession;}},
  './supabase':{supabase:{auth:{
   onAuthStateChange:fn=>{authListener=fn;return{data:{subscription:{unsubscribe(){unsubscribed=true}}}}},
   getSession:()=>initial.promise,startAutoRefresh:async()=>{},stopAutoRefresh:async()=>{stops++},
  }}},
 });
 function Observe(){latest=provider.useAuthSession();return null;}
 let renderer;
 await act(async()=>{renderer=create(React.createElement(provider.AuthSessionProvider,null,React.createElement(Observe)));});
 await act(async()=>{providerSession=null;authListener('SIGNED_OUT',null);});
 await act(async()=>initial.resolve({data:{session:sessionFor(guest())},error:null}));
 assert.equal(latest.session,null);assert.equal(refreshCalls,0,'stale initial session cannot refresh after sign-out');
 await act(async()=>{providerSession=sessionFor(guest());authListener('SIGNED_IN',providerSession);});
 await act(async()=>{linkListener({url:'veldryn://auth?code=old-confirmation'});});
 await act(async()=>{providerSession=sessionFor({...verified(),id:'replacement'});authListener('SIGNED_IN',providerSession);});
 await act(async()=>exchange.reject(Error('old callback expired')));
 assert.equal(latest.session.user.id,'replacement');assert.equal(latest.error,'');assert.equal(alerts.length,0);assert.equal(refreshCalls,0);
 await act(async()=>renderer.unmount());
 assert.ok(unsubscribed&&removed);assert.equal(stops,1,'provider teardown stops auto refresh');
 checks++;
 console.log(`PASS: ${checks} guest account linking, authenticated resend, verified password, stale JWT, callback and account-switch regressions`);
})().catch(error=>{console.error(error);process.exitCode=1;});
