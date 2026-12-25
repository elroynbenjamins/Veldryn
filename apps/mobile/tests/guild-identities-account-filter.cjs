'use strict';
// One malformed id makes the server refuse the whole identity batch, and local
// previews use placeholder ids. Only real account ids may be requested.
const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),vm=require('node:vm'),ts=require('typescript');
const real='11111111-2222-4333-8444-555555555555',calls=[];let sessions=0;
const client={auth:{getSession:async()=>{sessions++;return {data:{session:{user:{id:'viewer'}}}};}},
 rpc:async(name,args)=>{calls.push([name,[...args.p_account_ids]]);return {data:[{account_id:real,guild_tag:'TAG',profile_icon_id:'icon'}],error:null};}};
const cache=new Map();
const deps={
 './supabase':{supabase:client},
 './player-identity-cache':{ensurePlayerIdentityViewer:async()=>{},playerIdentityNeedsRefresh:id=>!cache.has(id),playerIdentityDetailsNeedRefresh:()=>false,
  playerIdentityIconWriteVersion:()=>0,currentPlayerIdentityViewer:()=>'viewer',peekPlayerIdentity:id=>cache.get(id),
  storePlayerIdentities:rows=>{for(const [id,row] of rows)cache.set(id,row);}},
};
const quiet=new Proxy({},{get:(_,key)=>key==='__esModule'?true:()=>undefined});
const source=fs.readFileSync(path.join(__dirname,'../src/online/social.ts'),'utf8');
const sandbox={exports:{},console,setTimeout,clearTimeout,require:name=>deps[name]??quiet};
vm.runInNewContext(ts.transpileModule(source,{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}}).outputText,sandbox);
const {guildIdentities}=sandbox.exports;
(async()=>{
 assert.equal((await guildIdentities(['store-preview'])).size,0);
 assert.equal((await guildIdentities(['','me',real+'x','not-a-uuid'])).size,0);
 assert.deepEqual([calls.length,sessions],[0,0],'placeholders alone send nothing');
 assert.equal((await guildIdentities(['store-preview',real,real])).get(real)?.guild_tag,'TAG');
 assert.ok(calls.length>=1);
 for(const [name,ids] of calls)assert.deepEqual(ids,[real],`${name} receives the real account only`);
 console.log('PASS guild identities ask only for real account ids');
})().catch(error=>{console.error(error);process.exit(1);});
