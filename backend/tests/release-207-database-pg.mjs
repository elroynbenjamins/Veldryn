/**
 * The 2.0.7 installer (tools/release-207-database.mjs) against a REAL PostgreSQL: a throwaway cluster holding every
 * migration of this repository from before the release. The installer runs as its own process, unchanged, and talks to a
 * stand-in of the Supabase Management API and of the GitHub API on this machine. Each request reaches PostgreSQL as one
 * simple query, the way the hosted API sends it.
 *
 *   pnpm --dir backend test:release-207        PG_BIN=<folder with initdb> when it is not /usr/lib/postgresql/<n>/bin
 *
 * The stand-ins of the Edge Functions below only ask the same database questions as the real ones; whether the deployed
 * functions answer like that is what the rehearsal on staging finds out.
 */
import assert from 'node:assert/strict';
import {spawn,spawnSync} from 'node:child_process';
import {createHash,randomUUID} from 'node:crypto';
import {existsSync,mkdtempSync,readFileSync,readdirSync,rmSync,writeFileSync} from 'node:fs';
import http from 'node:http';
import net from 'node:net';
import {tmpdir} from 'node:os';
import path from 'node:path';
import {fileURLToPath} from 'node:url';
import {bootstrap,migrationsDir,replayPlan} from '../../tools/replay-migrations-pglite.mjs';
import {ADOPTED,EXPECTED,FINGERPRINT,PREPARE} from '../../tools/release-207-market-adoption.mjs';
import {ENVIRONMENTS,FILES} from '../../tools/release-207-database.manifest.mjs';
import {CONFIRMATION,Refusal,apply,project,SECRET,WORKFLOW,artifactName,loadFiles,manifestHash,safeError,statements,transaction} from '../../tools/release-207-database.mjs';

const root=fileURLToPath(new URL('../../',import.meta.url)),tool=path.join(root,'tools/release-207-database.mjs');
const versions=existsSync('/usr/lib/postgresql')?readdirSync('/usr/lib/postgresql').sort((a,b)=>b-a):[];
const bin=process.env.PG_BIN||versions.map(v=>`/usr/lib/postgresql/${v}/bin`).find(dir=>existsSync(path.join(dir,'initdb')));
if(!bin)throw Error('PostgreSQL was not found, set PG_BIN');
const STAGING=ENVIRONMENTS.staging.ref,PRODUCTION=ENVIRONMENTS.production.ref,KEYS={anon:'anon-key',service:'service-key'},TOKEN='management-token';

/* ---------------------------------------------------------------- without a database */
const files=loadFiles(),hash=manifestHash(files);
assert.equal(files.length,28);
assert.deepEqual(files.map(f=>f.version),files.map(f=>f.version).sort(),'the versions follow the order of installation');
const folder=readdirSync(migrationsDir).map(name=>name.slice(0,14));
for(const file of files.filter(f=>f.path.includes('/release-candidates/')))assert.ok(!folder.includes(file.version),'an activation must not use the version of a migration');
// A file added to the release and forgotten here would be missed on both projects.
assert.deepEqual(folder.filter(v=>v>='20261224140000'&&v<='20261224200600'),files.filter(f=>f.path.includes('/migrations/')).map(f=>f.version));
assert.deepEqual(statements("select ';' as a;-- x;\n/* ; */ do $a$ begin; end $a$;select E'\\';' ;select \"a;b\"").map(s=>s.text.trim()),["select ';' as a","do $a$ begin; end $a$","select E'\\';'",'select "a;b"']);
const some={version:'20990101000000',name:'x',path:'x'};
for(const bad of ['begin;select 1;','begin;select 1;commit;select 2;','select 1;commit;','begin;select 1;rollback;','begin;commit;begin;commit;','create index concurrently a on b(c);','vacuum;',"alter type t add value 'x';",'',"select 'x"])
 assert.throws(()=>transaction(some,bad),Refusal,bad);
for(const file of files.filter(f=>f.name.startsWith('market_')))assert.deepEqual(file.before,files.filter(f=>f.name.startsWith('market_')&&f.version>file.version).map(f=>f.version),'an older Market file must refuse after every later one');
assert.equal(safeError('ERROR: duplicate key 11111111-2222-3333-4444-555555555555 a@b.c Key (name)=(Bram) exists\nDETAIL: secret'),'ERROR: duplicate key <id> <mail> Key (...) exists');

/* ---------------------------------------------------------------- the cluster */
const work=mkdtempSync(path.join(tmpdir(),'release-207-')),port=5491;
const as=process.getuid?.()===0?['unshare','--user','--map-user=1000','--map-group=1000']:[];
const run=(command,args,options={})=>{const all=[...(options.server?as:[]),command,...args],r=spawnSync(all[0],all.slice(1),{encoding:'utf8',maxBuffer:1e9,...options});if(r.status!==0&&!options.may)throw Error(`${command}: ${r.stderr}`);return r;};
const admin=sql=>run(path.join(bin,'psql'),['-X','-q','-At','-v','ON_ERROR_STOP=1','-h',work,'-p',String(port),'-U','postgres','-d','template1','-c',sql]);

/** One simple query on a connection of its own. Answers the rows of the last statement, or throws the database error. */
function simple(database,sql,{hold}={}){
 return new Promise((resolve,reject)=>{
  const socket=net.connect(path.join(work,`.s.PGSQL.${port}`));let data=Buffer.alloc(0),fields=[],rows=[],error,sent=false;
  const message=(type,body)=>{const length=Buffer.alloc(4);length.writeInt32BE(body.length+4);return Buffer.concat([Buffer.from(type),length,body]);};
  const close=()=>new Promise(gone=>{socket.once('close',gone);socket.end(message('X',Buffer.alloc(0)));});
  const finish=async()=>{if(hold&&!error)return resolve({rows,release:close});await close();if(error)reject(error);else resolve(rows);};
  socket.on('error',reject);
  socket.on('connect',()=>socket.write(message('',Buffer.concat([Buffer.from([0,3,0,0]),Buffer.from(`user\0postgres\0database\0${database}\0\0`)]))));
  socket.on('data',chunk=>{
   data=Buffer.concat([data,chunk]);
   while(data.length>=5&&data.length>=data.readInt32BE(1)+1){
    const type=String.fromCharCode(data[0]),body=data.subarray(5,data.readInt32BE(1)+1);data=data.subarray(data.readInt32BE(1)+1);
    if(type==='E'){const part=code=>body.toString().split('\0').find(x=>x[0]===code)?.slice(1);error??=Object.assign(Error(`ERROR:  ${part('C')}: ${part('M')}`),{code:part('C')});}
    else if(type==='T'){rows=[];fields=[];for(let i=0,at=2;i<body.readInt16BE(0);i++){const end=body.indexOf(0,at);fields.push({name:body.toString('utf8',at,end),type:body.readInt32BE(end+7)});at=end+19;}}
    else if(type==='D'){const row={};for(let i=0,at=2;i<body.readInt16BE(0);i++){const n=body.readInt32BE(at);at+=4;const text=n<0?null:body.toString('utf8',at,at+n);if(n>0)at+=n;const {name,type:oid}=fields[i];row[name]=text!==null&&(oid===3802||oid===114)?JSON.parse(text):text;}rows.push(row);}
    else if(type==='Z'){if(sent)finish();else{sent=true;socket.write(message('Q',Buffer.from(sql+'\0')));}}
   }
  });
 });
}
const one=async(database,sql)=>Object.values((await simple(database,sql))[0]??{})[0];

/* ---------------------------------------------------------------- the stand-ins */
const world={database:'',ref:STAGING,secrets:new Map(),sets:0,queries:[],before:null,after:null,cut:null,github:null,brokenBoss:false};
const accounts=new Map();
const json=(response,status,body)=>{response.writeHead(status,{'Content-Type':'application/json'});response.end(JSON.stringify(body));};
const server=http.createServer((request,response)=>{
 const chunks=[];request.on('data',c=>chunks.push(c));request.on('end',()=>answer(request,response,Buffer.concat(chunks).toString()).catch(error=>json(response,error.code?.length===5?400:500,{message:error.message,error:error.message})));
});
async function answer(request,response,raw){
 const url=new URL(request.url,'http://x'),body=raw?JSON.parse(raw):undefined,route=url.pathname,bearer=(request.headers.authorization??'').slice(7),db=world.database;
 if(route.startsWith('/repos/')){
  assert.equal(bearer,'github-token');const found=world.github?.[route.slice('/repos/owner/repo'.length)];
  return found?json(response,200,found):json(response,404,{message:'Not Found'});
 }
 if(route.startsWith('/v1/projects/')){
  assert.equal(bearer,TOKEN);assert.ok(route.startsWith(`/v1/projects/${world.ref}/`),'the tool asked for another project');
  const action=route.slice(`/v1/projects/${world.ref}`.length);
  if(action==='/secrets'&&request.method==='GET')return json(response,200,[...world.secrets].map(([name,value])=>({name,value:createHash('sha256').update(value).digest('hex')})));
  if(action==='/secrets'){world.sets++;for(const {name,value} of body)world.secrets.set(name,value);return json(response,201,null);}
  if(action==='/api-keys')return json(response,200,[{name:'anon',api_key:KEYS.anon},{name:'service_role',api_key:KEYS.service}]);
  assert.equal(action,'/database/query');
  if(!body.read_only)world.queries.push(body.query);
  await world.before?.(body);
  if(world.cut?.(body)){world.cut=null;simple(db,body.query).catch(()=>{});return response.destroy();}
  let rows;
  try{rows=await simple(db,(body.read_only?'set session characteristics as transaction read only;set role supabase_read_only_user;':'')+body.query);}
  catch(error){return json(response,400,{message:'Failed to run sql query: '+error.message+'\nDETAIL: Key (name)=(Bram)'});}
  if(await world.after?.(body))return response.destroy();
  return json(response,201,rows);
 }
 if(route==='/auth/v1/admin/users'){assert.equal(bearer,KEYS.service);const id=randomUUID();await simple(db,`insert into auth.users(id,email) values('${id}','${body.email}')`);accounts.set(id,body);return json(response,200,{id});}
 if(route.startsWith('/auth/v1/admin/users/')){assert.equal(request.method,'DELETE');await simple(db,`delete from auth.users where id='${route.split('/').at(-1)}'`);return json(response,200,{});}
 if(route==='/auth/v1/token'){const found=[...accounts].find(([,a])=>a.email===body.email&&a.password===body.password);return json(response,200,{access_token:found[0]});}
 const id=bearer;assert.ok(accounts.has(id));
 const allowed=mode=>one(db,`select to_jsonb(private.live_mode_allows_v1('${mode}','${id}'))`);
 if(route==='/functions/v1/gameplay'){
  if(request.method==='POST'){
   const character=randomUUID();
   const state={version:11,character:{id:character,name:body.command.args.name,classId:'WAYFINDER',gold:0,xp:0,equipment:{},equipmentInstanceIds:{},equipmentPouch:{capacity:20,stacks:[]}},inventory:{capacity:30,stacks:[{itemId:'TRAVEL_RATION',quantity:10}]},
    bank:{capacity:50,stacks:[]},overflow:{stacks:[],expiresAtMs:null},activity:null,currentRegionId:'STARFALL',settings:{lockedItemIds:[],favoriteItemIds:[]},account:{explorationProgress:{version:1,accountId:id,xp:0,retainedSlots:0}},otherCharacters:[]};
   await simple(db,`insert into public.characters(id,account_id,name,class_id) values('${character}','${id}','${body.command.args.name}','WAYFINDER') on conflict do nothing;
    insert into public.character_wallets(character_id,gold) values('${character}',0) on conflict do nothing;
    insert into public.online_game_states(account_id,character_id,revision,state) values('${id}','${character}',1,'${JSON.stringify(state)}') on conflict(account_id) do update set character_id=excluded.character_id,state=excluded.state`);
  }
  const [game]=await simple(db,`select state,revision::text from public.online_game_states where account_id='${id}'`),liveModes=[];
  for(const mode of ['world_boss','party_events','player_market'])if(await allowed(mode))liveModes.push(mode);
  return json(response,200,{state:game?.state??{character:null},version:Number(game?.revision??0),...(liveModes.length?{liveModes}:{})});
 }
 if(route==='/functions/v1/world-boss')return world.brokenBoss?json(response,404,{code:'NOT_FOUND'}):await allowed('world_boss')?json(response,200,{ok:true,data:{eventId:null}}):json(response,404,{ok:false,error:'feature_disabled'});
 const asPlayer=async sql=>simple(db,`begin;select set_config('request.jwt.claims','{"sub":"${id}","role":"authenticated"}',true),set_config('request.jwt.claim.sub','${id}',true),set_config('request.jwt.claim.role','authenticated',true);set local role authenticated;${sql};commit`.replace(/;commit$/,''));
 if(route==='/functions/v1/coop/party-event')return json(response,200,await one(db,`select public.party_event_status_server_v1('${id}')`));
 if(route==='/functions/v1/coop/party-event/start'){assert.equal(body.difficulty,'standard');try{return json(response,200,await one(db,`select public.party_event_planning_server_v1('${id}')`));}catch(error){return json(response,409,{error:error.message.split(': ').at(-1)});}}
 if(route==='/rest/v1/ops_remote_config'){try{return json(response,200,await asPlayer("select config_key from public.ops_remote_config where config_key like 'feature.%.live'"));}catch{return json(response,401,{message:'permission denied'});}}
 if(route.startsWith('/rest/v1/rpc/')){
  // PostgREST commits a request that did not fail.
  const args=Object.entries(body).map(([k,v])=>`${k}=>${v===null?'null':typeof v==='number'?v:`'${v}'`}`).join(',');
  const claims=`set session role authenticated;set request.jwt.claims='{"sub":"${id}","role":"authenticated"}';set request.jwt.claim.sub='${id}';`;
  try{return json(response,200,(await simple(db,`${claims}select to_jsonb(public.${route.split('/').at(-1)}(${args})) as r`))[0].r);}
  catch(error){return json(response,400,{message:error.message.replace(/^ERROR: {2}\w{5}: /,'')});}
 }
 throw Error('unexpected request '+route);
}

let failed;
try{
 run(path.join(bin,'initdb'),['-D',path.join(work,'data'),'-U','postgres','-A','trust','-E','UTF8','--locale=C.UTF-8'],{server:true});
 // allow_system_table_mods: the shared bootstrap writes a stand-in row for pg_cron.
 run(path.join(bin,'pg_ctl'),['-D',path.join(work,'data'),'-o',`-p ${port} -k ${work} -c listen_addresses= -c fsync=off -c allow_system_table_mods=on`,'-l',path.join(work,'log'),'-w','start'],{server:true,stdio:'ignore'});
 admin('create database base template template0');
 await simple('base',bootstrap);
 let skipped=0;
 for(const {name,sql} of replayPlan().filter(file=>file.name<FILES[0].version))
  try{await simple('base','set search_path=public,extensions;'+sql.replace(/create\s+extension(?:\s+if\s+not\s+exists)?\s+"?pg_cron"?[^;]*;/gi,''));}catch{skipped++;}
 // A few old files never replay (tools/replay-known-unreplayable.json). Whether the base is good is judged by the installation below.
 console.log(`base: every earlier migration, ${skipped} known old files left out`);
 await simple('base',`create role supabase_read_only_user nologin bypassrls in role pg_read_all_data;grant anon,authenticated,service_role to postgres;
  create schema supabase_migrations;create table supabase_migrations.schema_migrations(version text primary key,statements text[],name text,created_by text,idempotency_key text,rollback text[]);
  insert into public.ops_remote_config(config_key,label,value_type,default_value,current_value) values('feature.other.live','x','json','{}','{}') on conflict do nothing`);
 await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));
 const api=`http://127.0.0.1:${server.address().port}`;

 let serial=0;
 const fresh=async(ref=STAGING,from='base')=>{
  const name='t'+(++serial);
  // A server process may need a moment to leave after its connection closed.
  for(let i=0;;i++)try{admin(`create database ${name} template ${from}`);break;}catch(error){if(i>50)throw error;await new Promise(r=>setTimeout(r,100));}
  Object.assign(world,{database:name,ref,secrets:new Map(),sets:0,queries:[],before:null,after:null,cut:null,github:null,brokenBoss:false});return name;};
 const start=(mode,environment,env={})=>new Promise(resolve=>{
  const child=spawn(process.execPath,[tool,...(mode?[mode]:[]),'--environment',environment],{env:{PATH:process.env.PATH,RELEASE_207_TEST_API:api,SUPABASE_ACCESS_TOKEN:TOKEN,PROJECT_REF:ENVIRONMENTS[environment]?.ref??'',...env}});
  let out='';child.stdout.on('data',c=>out+=c);child.stderr.on('data',c=>out+=c);child.on('close',code=>resolve({code,out}));
 });
 const ok=async(...args)=>{const r=await start(...args);assert.equal(r.code,0,r.out);return r.out;};
 const no=async(pattern,...args)=>{const r=await start(...args);assert.equal(r.code,1,r.out);assert.match(r.out,pattern);assert.ok(!r.out.includes('Bram'),'a DETAIL reached the log');return r.out;};
 const recorded=()=>one(world.database,`select count(*)::int from supabase_migrations.schema_migrations`).then(Number);
 const pass=text=>console.log('PASS '+text);

 // 1. Refusals that never reach a project.
 await fresh();
 await no(/PROJECT_REF does not belong to staging/,'inspect','staging',{PROJECT_REF:PRODUCTION});
 await no(/PROJECT_REF does not belong to production/,'apply','production',{PROJECT_REF:STAGING});
 await no(/Choose --environment/,'inspect','constructor');await no(/Unknown mode/,'push','staging');
 await no(/rehearse exists for staging only/,'rehearse','production');await no(/cleanup exists for staging only/,'cleanup','production');
 await no(/SUPABASE_ACCESS_TOKEN is missing/,'inspect','staging',{SUPABASE_ACCESS_TOKEN:''});
 await no(/must be a loopback address/,'inspect','staging',{RELEASE_207_TEST_API:'https://example.com'});
 assert.equal(world.queries.length,0);
 pass('refusals: wrong project, unknown mode or project, staging-only modes, missing token');

 // 2. Inspect reads only, and is what happens without a mode.
 const look=await ok('','staging');
 assert.match(look,/To install: 28\. Blocked: 0\. Nothing was changed/);assert.match(look,/all three modes closed, no testers/);assert.match(look,new RegExp(`Secret ${SECRET}: missing`));
 assert.equal(world.queries.length,0);assert.equal(await recorded(),0);assert.equal(world.sets,0);
 pass('inspect reads only');

 // 3. Production: every proof is needed before the project is touched.
 await fresh(PRODUCTION);
 const sha='a'.repeat(40),proof={RELEASE_CONFIRMATION:CONFIRMATION,STAGING_APPLY_RUN_ID:'11',STAGING_REHEARSAL_RUN_ID:'12',GH_TOKEN:'github-token',GITHUB_REPOSITORY:'owner/repo',GITHUB_SHA:sha};
 const gate=(...runs)=>({check_runs:runs.map(([id,conclusion,slug='github-actions'])=>({id,conclusion,status:'completed',app:{slug}}))});
 const stagingRun={path:WORKFLOW+'@main',event:'workflow_dispatch',head_branch:'main',conclusion:'success'};
 const github=()=>({[`/commits/${sha}/check-runs`]:gate([1,'failure'],[2,'success']),'/actions/runs/11':{...stagingRun},'/actions/runs/12':{...stagingRun},
  '/actions/runs/11/artifacts':{artifacts:[{name:artifactName('apply',hash),expired:false}]},'/actions/runs/12/artifacts':{artifacts:[{name:artifactName('rehearse',hash),expired:false}]}});
 const without=async(pattern,change,env={})=>{world.github=github();change?.(world.github);await no(pattern,'apply','production',{...proof,...env});await no(pattern,'evidence','production',{...proof,...env});};
 await without(/needs the confirmation/,null,{RELEASE_CONFIRMATION:'yes'});
 await without(/merge-gate of a+ is 'missing'/,g=>{g[`/commits/${sha}/check-runs`]=gate();});
 await without(/merge-gate of a+ is 'failure'/,g=>{g[`/commits/${sha}/check-runs`]=gate([3,'failure'],[2,'success']);});
 await without(/merge-gate of a+ is 'missing'/,g=>{g[`/commits/${sha}/check-runs`]=gate([2,'success','somebody-else']);});
 await without(/Give the run id of the successful staging 'apply'/,null,{STAGING_APPLY_RUN_ID:''});
 await without(/Give the run id of the successful staging 'rehearse'/,null,{STAGING_REHEARSAL_RUN_ID:'12/../11'});
 for(const wrong of [{conclusion:'failure'},{path:'.github/workflows/other.yml'},{head_branch:'x'},{event:'push'}])await without(/is not a successful run/,g=>{Object.assign(g['/actions/runs/11'],wrong);});
 await without(/is not a staging 'apply' of these files/,g=>{g['/actions/runs/11/artifacts'].artifacts[0].name=artifactName('apply','0'.repeat(64));});
 await without(/is not a staging 'rehearse' of these files/,g=>{g['/actions/runs/12/artifacts']={artifacts:[{name:artifactName('apply',hash),expired:false}]};});
 await without(/GitHub answered HTTP 404/,g=>{delete g['/actions/runs/12'];});
 await no(/only be installed from the GitHub workflow/,'apply','production',{...proof,GITHUB_SHA:''});
 assert.equal(world.queries.length,0);assert.equal(await recorded(),0);
 pass('production refuses without confirmation, merge gate, and an installed and rehearsed staging of the same files');

 // Production has only the first five Market layers, although its history lists all of them.
 await simple(world.database,`do $$ declare v record;begin
   for v in select c.oid::regclass as name from pg_class c where c.relnamespace='private'::regnamespace and c.relkind='r' and c.relname like 'market\\_%' loop execute 'drop table '||v.name||' cascade';end loop;
   for v in select p.oid::regprocedure as name from pg_proc p where p.pronamespace='private'::regnamespace and p.proname like 'market\\_%' loop execute 'drop function if exists '||v.name||' cascade';end loop;end $$`);
 const layers=[...readFileSync(path.join(root,'backend/supabase/tests/run_market_v12_full_stack_ci.sh'),'utf8').matchAll(/^\s*(\d{14}_\w+\.sql)\s*\\?\s*$/gm)].slice(0,5).map(match=>match[1]);
 for(const name of layers)await simple(world.database,readFileSync(path.join(migrationsDir,name),'utf8'));
 assert.equal(Number(await one(world.database,"select count(*) from pg_proc where pronamespace='private'::regnamespace and proname like 'market\\_%'")),7);
 // 4. The production run, with the companion file already there under its other version, as since 24 December.
 // The Sand Tyrant file works there too, without a line in the history: only that line is written.
 await simple(world.database,files[0].sql);
 await simple(world.database,files.find(f=>f.version==='20261224150000').sql+`;insert into supabase_migrations.schema_migrations(version,name) values('20261224213158','equip_scouting_companions_v1')`);
 world.github=github();await ok('evidence','production',proof);assert.equal(world.queries.length,0);
 const installed=await ok('apply','production',{...proof,GITHUB_ACTIONS:'true'});
 assert.match(installed,/PASS: every file is installed on production/);assert.ok(!/installed 20261224150000/.test(installed));assert.match(installed,/recorded  20261224140000/);assert.ok(!world.queries.some(q=>q.includes('create trigger sand_tyrant_victory_progress_v1')));assert.equal(await recorded(),28);
 const secret=world.secrets.get(SECRET);assert.match(secret,/^[0-9a-f]{64}$/);
 assert.deepEqual(installed.split('\n').filter(line=>line.includes(secret)),[`::add-mask::${secret}`],'the secret is only in the line that hides it');
 assert.equal(Number(await one(world.database,"select count(*) from public.ops_remote_config where config_key like 'feature.%.live' and config_key<>'feature.other.live'")),0);
 pass('production: 26 files installed, the two already there not run again, secret created and masked, modes closed');

 // 5. The whole installation on staging, twice.
 const done=await fresh();
 const first=await ok('apply','staging');assert.equal(first.match(/^installed \d/gm).length,27);assert.match(first,/recorded  20261224190000/);assert.equal(await recorded(),28);
 const kept=world.secrets.get(SECRET);world.queries=[];
 const again=await ok('apply','staging');assert.ok(!/^installed/m.test(again));assert.equal(world.queries.length,0,'the second run wrote something');
 assert.equal(world.secrets.get(SECRET),kept);assert.equal(world.sets,1);assert.match(again,/stays as it is/);
 // Two runs that both read "missing": the second is refused by the database, and an activation cannot repeat.
 await assert.rejects(simple(done,transaction(files.at(-1),files.at(-1).sql)),/RELEASE_207_ALREADY_RECORDED/);
 pass('staging: a second run changes nothing and keeps the secret');

 // 6. A file fails in the middle: nothing of it stays, the later ones do not start, and the next run goes on.
 await fresh();
 const victim=files.findIndex(f=>f.version==='20261224180000');
 world.before=body=>{if(!body.read_only&&body.query.includes(files[victim].path))body.query=body.query.replace(/commit;\n$/,"select 1/0;commit;\n");};
 const broken=await no(/20261224180000 party_events_live_service_v1 failed and changed nothing: HTTP 400: .*division by zero/,'apply','staging');
 assert.ok(!broken.includes('installed 20261224180100'));assert.equal(await recorded(),victim);assert.equal(await one(world.database,"select to_regprocedure('private.party_event_access_v1()')::text"),null);assert.equal(world.sets,0);
 world.before=null;await ok('apply','staging');assert.equal(await recorded(),28);
 pass('an error in the middle leaves whole files only, and the next run finishes');

 // 7. Somebody holds a lock: the file gives up after seconds, unchanged.
 await fresh();
 const holder=await simple(world.database,'begin;lock table public.regional_combat_receipts_v1 in access exclusive mode',{hold:true}),waited=Date.now();
 await no(/20261224140000 .*failed and changed nothing: .*lock timeout/,'apply','staging');assert.ok(Date.now()-waited<15_000);assert.equal(await recorded(),0);await holder.release();
 const other=await simple(world.database,"begin;select pg_advisory_xact_lock(hashtextextended('release-207-database',0))",{hold:true});
 await no(/RELEASE_207_ANOTHER_RUN_IS_BUSY/,'apply','staging');assert.equal(await recorded(),0);await other.release();
 pass('lock timeout and a second installer: refused, nothing changed');

 // 8. The answer gets lost although the file was committed.
 world.after=body=>!body.read_only&&body.query.includes(files[2].path);
 const lost=await ok('apply','staging');assert.match(lost,/installed 20261224150050 .*the history confirms it/);assert.equal(await recorded(),28);
 // The connection breaks while the file is still running: wait for it instead of saying that nothing changed.
 await fresh();world.before=async body=>{if(!body.read_only&&body.query.includes(files[2].path))body.query=body.query.replace(/commit;\n$/,'select pg_sleep(4);commit;\n');};
 world.cut=body=>!body.read_only&&body.query.includes(files[2].path);
 assert.match(await ok('apply','staging'),/installed 20261224150050 .*the history confirms it/);assert.equal(await recorded(),28);
 // It never arrived: nobody can know that yet, so it is not called unchanged.
 await fresh();world.before=async body=>{if(!body.read_only)body.query='select 1';};world.cut=body=>!body.read_only;
 const gone=await no(/no answer from the Management API.*It is not in the history\. Later files were not started\. Wait five minutes/,'apply','staging');assert.ok(!gone.includes('changed nothing'));assert.equal(await recorded(),0);
 pass('a lost answer is settled by the history, also when the file is still running');

 // An older Market file after the later ones would let everybody in. Neither the list nor the database lets it.
 await fresh(STAGING,done);world.secrets.set(SECRET,kept);
 const surface=files.find(f=>f.version==='20261224191000');
 await simple(world.database,"delete from supabase_migrations.schema_migrations where version='20261224191000'");
 await assert.rejects(simple(world.database,transaction(surface,surface.sql)),/RELEASE_207_WOULD_UNDO_A_LATER_FILE/);
 // On staging this file is known to be there: only its line comes back. One that nobody compared stops the run.
 await ok('apply','staging');assert.ok(!world.queries.some(q=>q.includes('create or replace function public.market_status_v18')));
 await simple(world.database,"delete from supabase_migrations.schema_migrations where version='20261224195500'");
 await no(/are there already|is there already|its objects are there/,'apply','staging');
 // By hand, past this tool: seen by inspect and by the check of a stranger in every transaction.
 await simple(world.database,surface.sql.replace(/create or replace function public\.market_status_v18/,'create or replace function public.market_status_v18'));
 assert.match(await ok('inspect','staging'),/the Market trades WITHOUT asking the tester list/);
 await assert.rejects(simple(world.database,transaction({version:'20990101000000',name:'x',path:'x'},'select 1;')),/RELEASE_207_MODES_NOT_CLOSED/);
 pass('an older Market file cannot run after a later one, and a Market without the tester list is seen');

 // Recorded by another tool: the same text counts, another text does not.
 const line=async(database,text)=>simple(database,`update supabase_migrations.schema_migrations set statements=array[$t$${text}$t$] where version='20261224150050'`);
 await fresh(STAGING,done);const third=files.find(f=>f.version==='20261224150050').sql;
 await line(world.database,third.replaceAll(';',' '));assert.match(await ok('inspect','staging'),/20261224150050 .*recorded \| by another tool/);
 await line(world.database,'select 1');await no(/recorded by another tool with another text/,'apply','staging');
 pass('a file that another tool recorded counts only with the same text');

 // 9. An open mode, a tester or an unexpected database stops everything before the first file.
 const open=(value,enabled)=>simple(world.database,`insert into public.ops_remote_config(config_key,label,value_type,default_value,current_value,enabled) values('feature.world_boss.live','x','json','{}','${value}',${enabled})`);
 await fresh();await open('{"mode":"all"}',true);await no(/Nothing was started\. NOT CLOSED: open feature.world_boss.live/,'apply','staging');assert.equal(world.queries.length,0);
 await fresh();await open(`{"mode":"accounts","accounts":["${randomUUID()}"]}`,false);await no(/NOT CLOSED: .*testers 1/,'apply','staging');assert.equal(world.queries.length,0);
 // Opened by somebody between the check and the file: the file's own transaction sees it.
 await fresh();world.before=async body=>{if(!body.read_only&&world.before){world.before=null;await open('{"mode":"all"}',true);}};await no(/RELEASE_207_MODES_NOT_CLOSED/,'apply','staging');assert.equal(await recorded(),0);
 await fresh();await simple(world.database,'drop table public.regional_combat_receipts_v1 cascade');await no(/missing: public.regional_combat_receipts_v1[\s\S]*Nothing was started\. 1 file/,'apply','staging');assert.equal(world.queries.length,0);
 await fresh();await simple(world.database,files.find(f=>f.version==='20261224165000').sql);await no(/its objects are there, but nothing is recorded[\s\S]*Nothing was started/,'apply','staging');
 // After somebody compared it, the note in the manifest lets the run write only the history for it.
 process.env.RELEASE_207_TEST_API=api;
 await apply({...project('staging',{PROJECT_REF:STAGING,SUPABASE_ACCESS_TOKEN:TOKEN}),recordWithoutRunning:['20261224165000']},files);assert.equal(await recorded(),28);
 await fresh();await simple(world.database,"insert into supabase_migrations.schema_migrations(version,name) values('20261220000000','world_boss_runtime_v110')");await no(/the same name is recorded as 20261220000000/,'apply','staging');
 await fresh();await simple(world.database,"insert into supabase_migrations.schema_migrations(version,name) values('20261224170100','world_boss_runtime_v110')");await no(/recorded, but its objects are not there/,'apply','staging');
 await fresh(STAGING,done);await simple(world.database,"update supabase_migrations.schema_migrations set statements=array['-- release-207-database sha256 0'] where version='20261224170100'");await no(/other contents now/,'apply','staging');
 pass('open modes, testers, missing or unrecorded objects and changed files stop the run before it starts');

 // Staging as it was found on 25 December: the Market up to V23 there without history, opened before the tester list.
 const byHand=files.filter(f=>ADOPTED.includes(f.version)),openers=files.filter(f=>['20261224200710','20261224200720'].includes(f.version));
 assert.equal(byHand.length,8);assert.deepEqual(ENVIRONMENTS.staging.recordWithoutRunning,ADOPTED);
 const found=await fresh();
 for(const file of byHand)await simple(found,file.sql);
 for(const file of openers){const old=file.sql.replace(/do \$(\w+order)\$[\s\S]*?\$\1\$;/,'');assert.notEqual(old,file.sql);await simple(found,old);}
 const v23=await one(found,FINGERPRINT),final=await one(done,FINGERPRINT),expected=JSON.stringify({v23,final},null,1)+'\n';
 assert.ok(Object.keys(v23).length>200&&Object.keys(final).length>Object.keys(v23).length);
 if(process.env.RELEASE_207_WRITE_EXPECTED==='1')writeFileSync(EXPECTED,expected);
 assert.equal(readFileSync(EXPECTED,'utf8').replace(/\r\n/g,'\n'),expected,'run once with RELEASE_207_WRITE_EXPECTED=1 and review the difference');
 await no(/NOT CLOSED: .*the Market trades WITHOUT asking the tester list/,'apply','staging');
 assert.match(await ok('compare','staging'),/compared at 'v23'[\s\S]*\n0 difference\(s\)/);assert.equal(world.queries.length,0);
 await no(/exist|staging only/,'prepare','production');
 // Another text of one function: seen, and nothing is closed or changed.
 await simple(found,"create or replace function private.market_fee_basis_points_v22(p_item_id text,p_asset_kind text) returns integer language sql as 'select 1'").catch(async()=>{const def=await one(found,"select pg_get_functiondef(to_regprocedure('private.market_fee_basis_points_v22(text,text)'))");await simple(found,def.replace(/\$function\$([\s\S]*)\$function\$/,'$function$$$1 $function$'));});
 await no(/Nothing was changed\. The Market differs from the files in 1 place[\s\S]*DIFFERENT function private\.market_fee_basis_points_v22/,'prepare','staging');assert.equal(world.queries.length,0);
 await fresh();for(const file of byHand)await simple(world.database,file.sql);for(const file of openers)await simple(world.database,file.sql.replace(/do \$(\w+order)\$[\s\S]*?\$\1\$;/,''));
 // Older price rules are written again by the activation.
 await simple(world.database,"update private.market_price_bands_v10 set max_unit_price=max_unit_price+1 where item_id=(select min(item_id) from private.market_price_bands_v10 where approved)");
 // What staging really had: a draft of the purchase, another browse, a lock less, and an experiment nothing uses.
 const altered=async(call,from,to)=>{const def=await one(world.database,`select pg_get_functiondef(to_regprocedure('${call}'))`);assert.ok(def.includes(from),call);await simple(world.database,def.replace(from,to));};
 await altered('private.market_purchase_stack_offer_v3(uuid,uuid,bigint,integer,bigint,bigint,text,text)','v_seller_gold:=v_seller_wallet;','null;');
 await altered('private.market_browse_verified_offers_v12(text,text,text,text,bigint,bigint,integer,integer)',"'hasMore',","'hasmore',");
 await simple(world.database,`alter table private.market_equipment_tier_bands_v10 drop constraint market_equipment_tier_bands_v10_unapproved_check;update private.market_equipment_tier_bands_v10 set approved=true;
  create table private.market_partial_fills_v17(a uuid primary key);alter table private.market_partial_fills_v17 enable row level security;revoke all on private.market_partial_fills_v17 from public,anon,authenticated,service_role;
  create function private.market_queue_due_returns_v17(p_limit integer) returns integer language sql as 'select 1';revoke all on function private.market_queue_due_returns_v17(integer) from public,anon,authenticated,service_role`);
 assert.match(await ok('compare','staging'),/unused: 4[\s\S]*\n4 difference\(s\)/);
 // An experiment that somebody may call is not unused.
 await simple(world.database,'grant execute on function private.market_queue_due_returns_v17(integer) to authenticated');
 await no(/differs from the files in 1 place[\s\S]*EXTRA function private\.market_queue_due_returns_v17/,'prepare','staging');
 await simple(world.database,'revoke execute on function private.market_queue_due_returns_v17(integer) from authenticated');
 assert.match(await ok('prepare','staging'),/for undoing:[\s\S]*'hasmore'[\s\S]*for undoing:[\s\S]*closed and ready/);
 assert.match(await ok('compare','staging'),/unused: 4/);
 await simple(world.database,'drop table private.market_partial_fills_v17;drop function private.market_queue_due_returns_v17(integer)');
 assert.match(await ok('inspect','staging'),/To install: 28\. Blocked: 0\./);
 const adopted=await ok('apply','staging');assert.equal(adopted.match(/^installed \d/gm).length,20);assert.equal(adopted.match(/^recorded /gm).length,8);assert.equal(await recorded(),28);
 assert.deepEqual(await one(world.database,FINGERPRINT),final,'the adopted Market is not the Market of a new installation');
 assert.match(await ok('compare','staging'),/compared at 'final'[\s\S]*\n0 difference\(s\)/);
 await no(/nothing to prepare/,'prepare','staging');await assert.rejects(simple(world.database,PREPARE),/ALREADY_HAS_THE_TESTER_LIST/);
 assert.equal((await ok('rehearse','staging')).match(/^PASS /gm).length,4);
 pass('the Market that was opened by hand: compared, closed, adopted, and then equal to a new installation');

 // 10. The rehearsal, and its cleanup.
 await fresh(STAGING,done);world.secrets.set(SECRET,kept);
 const before=await one(world.database,'select count(*) from auth.users');
 const played=await ok('rehearse','staging');assert.equal(played.match(/^PASS /gm).length,4);assert.match(played,/Rehearsal on staging passed/);
 const clean=async()=>{assert.equal(await one(world.database,'select count(*) from auth.users'),before);assert.equal(Number(await one(world.database,"select (select count(*) from private.live_mode_testers_v1)+(select count(*) from private.live_mode_test_ledger_v1)+(select count(*) from public.characters)+(select count(*) from public.ops_remote_config where config_key like 'feature.%.live' and config_key<>'feature.other.live')+(select count(*) from private.market_sale_offers_v3)")),0,'the rehearsal left something behind');assert.match(await ok('inspect','staging'),/all three modes closed, no testers/);};
 await clean();
 world.brokenBoss=true;await no(/is the function deployed\?/,'rehearse','staging');await clean();world.brokenBoss=false;
 // Killed halfway, with two testers in: the cleanup step of the workflow, or the next run, takes them away.
 const id=randomUUID();accounts.set(id,{});await simple(world.database,`insert into auth.users(id,email) values('${id}','release-207-qa-x@example.invalid')`);await simple(world.database,`select * from private.live_mode_testers_add_v1('${id}')`);
 await no(/Nothing was started\. NOT CLOSED/,'apply','staging');await ok('cleanup','staging');await clean();
 // Somebody else is testing on staging: their test is not closed.
 await simple(world.database,`insert into auth.users(id,email) values('${id}','someone@example.invalid')`);await simple(world.database,`select * from private.live_mode_testers_add_v1('${id}')`);
 await no(/must be closed and without testers/,'rehearse','staging');await no(/somebody else is a tester/,'cleanup','staging');
 assert.equal(await one(world.database,`select private.live_mode_allows_v1('world_boss','${id}')::text`),'true');
 // Staging is ours: this mode takes them all off, without saying who they were, and the rehearsal can start.
 await no(/exists for staging only/,'clear-testers','production');
 const cleared=await ok('clear-testers','staging');assert.match(cleared,/tester 1: world_boss, test account, added /);assert.match(cleared,/PASS: 1 tester\(s\) removed/);assert.ok(!cleared.includes(id)&&!cleared.includes('someone@'));
 assert.equal(await one(world.database,`select private.live_mode_allows_v1('world_boss','${id}')::text`),'false');
 // Goods left in the Market from an earlier test are no testers: named apart, and no reason to stop on staging.
 await simple(world.database,`update public.ops_remote_config set current_value='{"mode":"accounts","accounts":["${id}"]}' where config_key='feature.player_market.goods'`);
 const leftover=await ok('inspect','staging');assert.match(leftover,/all three modes closed, no testers; 1 account\(s\) still have goods/);assert.ok(!leftover.includes(id));
 assert.match(await ok('clear-testers','staging'),/PASS: 0 tester\(s\) removed/);
 assert.match(await ok('rehearse','staging'),/Rehearsal on staging passed/);
 pass('rehearsal: hidden, added, refunded, removed and cleaned up; also after a failure or an interruption');
 console.log('release-207-database: ok');
}catch(error){failed=error;console.error(error);}
finally{
 server.close();server.closeAllConnections();
 run(path.join(bin,'pg_ctl'),['-D',path.join(work,'data'),'-m','immediate','stop'],{server:true,may:true,stdio:'ignore'});
 rmSync(work,{recursive:true,force:true});
}
process.exitCode=failed?1:0;
