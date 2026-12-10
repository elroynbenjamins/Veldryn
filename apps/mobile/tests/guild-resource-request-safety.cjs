const assert=require('node:assert/strict');
const fs=require('node:fs'),path=require('node:path'),vm=require('node:vm'),ts=require('typescript');
const deferred=()=>{let resolve;const promise=new Promise(r=>resolve=r);return {promise,resolve}};
async function check(file,submitName,discardName,input,prefix,receipt){
 const store=new Map(),network=deferred(),started=deferred();let authCalls=0,fetchCalls=0;
 const storage={getItem:async key=>store.get(key)??null,setItem:async(key,value)=>{store.set(key,value)},removeItem:async key=>{store.delete(key)}};
 const auth={getSession:async()=>({data:{session:{user:{id:++authCalls===1?'original':'replacement'},access_token:'token'}},error:null})};
 const fetch=async()=>{fetchCalls++;started.resolve();await network.promise;return {ok:true,json:async()=>receipt}};
 const source=fs.readFileSync(path.join(__dirname,'../src/online',file),'utf8');
 const code=ts.transpileModule(source,{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022,esModuleInterop:true}}).outputText;
 const sandbox={exports:{},AbortController,setTimeout,clearTimeout,require:name=>name==='@react-native-async-storage/async-storage'?{__esModule:true,default:storage}:name==='./versioned-fetch'?{versionedFetch:fetch}:name==='./supabase'?{supabase:{auth},supabasePublicEndpoint:'https://example.invalid',supabasePublicKey:'key',edgeFunctionRegionHeaders:{}}:{}};
 vm.runInNewContext(code,sandbox);
 const api=sandbox.exports;
 const first=api[submitName](input);
 await started.promise;
 assert.equal(authCalls,1,'A request must use a single captured account for its persisted receipt');
 assert.ok(store.has(prefix+'original'));assert.ok(!store.has(prefix+'replacement'));
 await assert.rejects(api[submitName](input),/in progress/);
 await assert.rejects(api[discardName](),/in progress/);
 assert.equal(fetchCalls,1,'Only one resource request can reach the server');
 network.resolve();await first;
 assert.equal(store.size,0,'Confirmed request clears only its captured account receipt');
}
(async()=>{
 await check('guild-bank.ts','depositOnlineGuildBank','discardPendingGuildBankDeposit',{resourceId:'gold',amount:5},'guild-bank-pending:',{alreadyProcessed:false,resourceId:'gold',amount:5});
 await check('guild-construction.ts','donateOnlineGuildConstruction','discardPendingGuildConstructionDonation',{templateId:'construction_hall_1',resourceId:'gold',amount:5},'guild-construction-pending:',{alreadyProcessed:false,completed:false});
 console.log('PASS guild resource request serialization and account-scoped receipts');
})().catch(error=>{console.error(error);process.exitCode=1});
