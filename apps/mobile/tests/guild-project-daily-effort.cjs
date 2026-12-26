const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const Module=require('node:module');
const ts=require('../node_modules/typescript');
const root=path.resolve(__dirname,'../../..');
const helperFile=path.join(root,'apps/mobile/src/core/guild-project-daily-effort.ts');
const js=ts.transpileModule(fs.readFileSync(helperFile,'utf8'),{
 compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022},
}).outputText;
const mod=new Module(helperFile,module);
mod.filename=helperFile;
mod.paths=Module._nodeModulePaths(path.dirname(helperFile));
mod._compile(js,helperFile);
const {guildProjectDailyEffortStatus}=mod.exports;
const now=Date.parse('2026-11-20T12:00:00Z');
const progress=(creditedMs,earnedDay='2026-11-20')=>({earnedDay,creditedMs,capMs:7200000});
assert.deepEqual(guildProjectDailyEffortStatus(progress(0),now),{creditedEffort:0,capEffort:2400,complete:false});
assert.deepEqual(guildProjectDailyEffortStatus(progress(4500000),now),{creditedEffort:1500,capEffort:2400,complete:false});
assert.deepEqual(guildProjectDailyEffortStatus(progress(7200000),now),{creditedEffort:2400,capEffort:2400,complete:true});
assert.deepEqual(guildProjectDailyEffortStatus(progress(9999999),now),{creditedEffort:2400,capEffort:2400,complete:true});
assert.equal(guildProjectDailyEffortStatus(progress(7200000,'2026-11-19'),now),null,'Yesterday must never display as today');
assert.equal(guildProjectDailyEffortStatus(progress(7200000),Date.parse('2026-11-21T00:00:00Z')),null,'Reset at UTC midnight');
assert.equal(guildProjectDailyEffortStatus(undefined,now),null,'Missing RPC must not invent zero');
assert.equal(guildProjectDailyEffortStatus({earnedDay:'2026-11-20',creditedMs:NaN,capMs:7200000},now),null);
const read=p=>fs.readFileSync(path.join(root,p),'utf8');
const sql=read('backend/supabase/migrations/20261120114000_guild_project_daily_effort_status_v1.sql');
const client=read('apps/mobile/src/online/guild-projects-v18.ts');
const ui=read('apps/mobile/src/components/OnlineGuildProjectsPanel.tsx');
const i18n=read('apps/mobile/src/i18n/online-guild-project-ui.ts');
assert.match(sql,/auth\.uid\(\)/,'Require signed-in account');
assert.match(sql,/gm\.account_id=v_account/,'Restrict reads to current guild');
assert.match(sql,/d\.account_id=v_account/,'Return own daily ledger only');
assert.match(sql,/p\.status='active'/,'Do not show completed projects');
assert.match(sql,/mode','effort'\)<>'donation'/,'Donation-only projects have no activity cap');
assert.match(sql,/revoke all on function[\s\S]*from public,anon,authenticated/i);
assert.match(sql,/grant execute on function[\s\S]*to authenticated/i);
assert.match(client,/db\.rpc\('guild_project_my_daily_effort_v1'\)/);
assert.match(client,/dailyResult\.error\?\[\]:/,'Missing RPC cannot break board');
assert.match(ui,/guildProjectDailyEffortStatus\(project\.dailyEffort\)/);
assert.match(ui,/daily\.complete/);
assert.match(ui,/Resets at 00:00 UTC/);
assert.match(ui,/contributors · Min/);
assert.match(ui,/project\.projectMode!=='donation'/);
for(const key of ['{count} contributors · Min {minimum}','Daily effort','Daily limit reached','Resets at 00:00 UTC'])
 assert.ok(i18n.includes(JSON.stringify(key)+':'),'Missing translated key '+key);
assert.deepEqual(guildProjectDailyEffortStatus({...progress(10500000),capMs:10500000},now),{creditedEffort:3500,capEffort:3500,complete:true},'Current server cap projects 3500 base effort');
console.log('PASS: verified UTC Guild Project daily cap, reset, status and auth scope');

const attentionSql=read('backend/supabase/migrations/20261130094103_guild_project_reward_attention_v1.sql');
assert.match(attentionSql,/SECURITY INVOKER/i);
assert.match(attentionSql,/m\.account_id=v_uid AND m\.guild_id=p_guild_id/);
assert.match(attentionSql,/p\.personal_reward_threshold>0 AND m\.raw_points>=p\.personal_reward_threshold/);
assert.match(attentionSql,/c\.reward_key='completion'/);
assert.match(attentionSql,/v_now<p\.ends_at\+interval '168 hours'/);
assert.match(attentionSql,/REVOKE ALL ON FUNCTION[\s\S]*FROM PUBLIC, anon, service_role/i);
const vm=require('node:vm');
async function rewardAttentionTransport(){
 const start=client.indexOf('export async function claimableOnlineGuildProjectRewardCount('),end=client.indexOf('export async function loadOnlineGuildProjectsV18(',start);
 assert.ok(start>=0&&end>start);
 let rpc=0,table=0,response={data:2,error:null};
 const cache={clear(){},read:async(key,fetch)=>fetch()};
 const scoped={exports:{}};
 const membership={account_id:'account-one',guild_id:'guild-one'};
 const db={rpc:async(name,args)=>{rpc++;assert.equal(name,'guild_project_reward_attention_v1');assert.equal(args.p_guild_id,membership.guild_id);return response;},
 from:()=>{table++;const q={select:()=>q,eq:()=>q,gte:()=>q,order:()=>q,limit:async()=>({data:[],error:null})};return q;}};
 vm.runInNewContext(ts.transpileModule(client.slice(start,end),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}}).outputText,{module:scoped,exports:scoped.exports,claimRewardReads:cache,client:()=>db});
 const fn=scoped.exports.claimableOnlineGuildProjectRewardCount;
 assert.equal(await fn(membership),2);assert.equal(rpc,1);assert.equal(table,0,'successful batch never hydrates tables');
 response={data:0,error:null};assert.equal(await fn(membership),0);
 response={data:null,error:{code:'PGRST202'}};assert.equal(await fn(membership),0);assert.equal(table,1,'legacy empty project list');
 response={data:null,error:{code:'57014'}};await assert.rejects(fn(membership),e=>e.code==='57014');assert.equal(table,1,'no fallback fanout for timeout');
 response={data:-1,error:null};await assert.rejects(fn(membership),/Invalid guild reward attention response/);
 const before=rpc;assert.equal(await fn(null),0);assert.equal(rpc,before,'no request without membership');
 console.log('PASS: guild project reward badge single RPC, missing-RPC fallback, invalid response, no timeout fan-out');
}
rewardAttentionTransport().catch(error=>{console.error(error);process.exitCode=1;});

const boardSql=read('backend/supabase/migrations/20261130101904_guild_project_board_details_v1.sql');
assert.match(boardSql,/SECURITY INVOKER/i);
assert.match(boardSql,/m\.account_id=v_uid AND m\.guild_id=p_guild_id/);
assert.match(boardSql,/cardinality\(p_project_ids\),0\)>12/);
assert.match(boardSql,/p\.guild_id=p_guild_id AND p\.id=ANY\(p_project_ids\)/);
assert.match(boardSql,/account_id=v_uid AND reward_key='completion' AND project_instance_id=ANY\(v_ids\)/);
assert.match(boardSql,/REVOKE ALL ON FUNCTION[\s\S]*FROM PUBLIC,anon,service_role/i);
const detailStart=client.indexOf(' let progress:ProgressRow[]=[]'),detailEnd=client.indexOf(' const progressByProjectAndAccount=',detailStart);
assert.ok(detailStart>=0&&detailEnd>detailStart);
async function boardDetailsTransport(){
 const code='export async function test(db,membership,ids){'+client.slice(detailStart,detailEnd)+'return {progress,resources,activitySources,activityData,claimed:[...claimed]};}';
 const module={exports:{}};
 vm.runInNewContext(ts.transpileModule(code,{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}}).outputText,{module,exports:module.exports});
 const rows={progress:[{project_instance_id:'p',raw_points:2}],resources:[],sources:[],activity:[],claims:[{project_instance_id:'p'}]};
 let response={data:rows,error:null},rpc=0,tables=0;
 const db={rpc:async(name,args)=>{rpc++;assert.equal(name,'guild_project_board_details_v1');assert.equal(args.p_guild_id,'g');assert.equal(args.p_project_ids[0],'p');return response;},
 from:()=>{tables++;const q={select:()=>q,eq:()=>q,in:()=>q,order:()=>q,limit:()=>q,then:resolve=>resolve({data:[],error:null})};return q;}};
 const load=()=>module.exports.test(db,{guild_id:'g',account_id:'a'},['p']);
 const result=await load();assert.equal(result.progress,rows.progress);assert.equal(result.claimed[0],'p');assert.equal(rpc,1);assert.equal(tables,0);
 response={data:null,error:{code:'57014'}};await assert.rejects(load(),e=>e.code==='57014');assert.equal(tables,0);
 response={data:{progress:[]},error:null};await assert.rejects(load(),/Invalid guild project details response/);assert.equal(tables,0);
 response={data:null,error:{code:'PGRST202'}};await load();assert.equal(tables,5,'Missing endpoint uses five legacy reads only');
 console.log('PASS guild board details one RPC, own receipts, invalid payload rejection, legacy fallback and no timeout fan-out');
}
boardDetailsTransport().catch(error=>{console.error(error);process.exitCode=1;});
