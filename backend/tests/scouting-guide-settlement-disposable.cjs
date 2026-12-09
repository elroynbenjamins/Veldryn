// Disposable database only. Apply real hidden schema and staged candidate SQL,
// never run this against a hosted database.
const assert=require('node:assert/strict');
const {readFileSync}=require('node:fs');
const {join}=require('node:path');
const {PGlite}=require('@electric-sql/pglite');
const {SCOUT_ROUTES}=require('../../apps/mobile/.core-build/apps/mobile/src/core/exploration-scouting-review.js');
const root=join(__dirname,'../supabase');
(async()=>{
 const db=new PGlite();
 try{
 const q=async(s,p=[])=> (await db.query(s,p)).rows;
 const one=async(s,p=[])=>(await q(s,p))[0];
 await db.exec("create role anon;create role authenticated;create role service_role;create schema auth;create table auth.users(id uuid primary key);create table public.online_game_states(account_id uuid primary key,state jsonb not null);");
 for(const f of ['migrations/20261124123857_exploration_scouting_2_hidden_foundation_v1.sql','migrations/20261124123959_exploration_scouting_2_hidden_foundation_indexes_v1.sql','release-candidates/exploration-guide-settlement-v1.sql'])await db.exec(readFileSync(join(root,f),'utf8'));
 const actual=await q('select * from public.scouting_guide_routes_candidate_v1() order by route_id');
 const expected=SCOUT_ROUTES.filter(r=>r.released).map(r=>({route_id:r.legacyId,prerequisite:r.prerequisite??null,required_level:r.requiredExplorationLevel,seconds:r.seconds,xp:r.xp})).sort((a,b)=>a.route_id.localeCompare(b.route_id));
 assert.deepEqual(actual.sort((a,b)=>a.route_id.localeCompare(b.route_id)),expected);
 const a='00000000-0000-4000-8000-000000000001',c='00000000-0000-4000-8000-000000000002',alt='00000000-0000-4000-8000-000000000003',foreign='00000000-0000-4000-8000-000000000004';
 const char=(id,xp)=>({character:{id,level:1},skills:[{skillId:'exploration',xp}],activity:null,exploredRouteIds:[],currentRegionId:'GREENFIELDS'});
 const save={...char(c,100),otherCharacters:[char(alt,200)],account:{unlockedCharacterSlots:2}};
 await q('insert into auth.users values($1),($2)',[a,foreign]);
 await q('insert into public.online_game_states values($1,$2::jsonb)',[a,JSON.stringify(save)]);
 const start='2026-12-04T00:00:00Z',early='2026-12-04T00:00:01Z',end='2026-12-04T00:01:00Z',later='2026-12-04T00:10:00Z';
 const rpc=async(name,args)=>{const marks=args.map((_,i)=>'$'+(i+1)).join(',');return (await one('select public.'+name+'('+marks+') as result',args)).result;};
 const dispatch=(owner,character,cmd,id,now=start)=>rpc('scouting_dispatch_server_v1',[owner,character,JSON.stringify(cmd),id,now]);
 const claim=(owner,character,id,request,now=end)=>rpc('scouting_claim_server_v1',[owner,character,id,request,now]);
 // Only the disposable fixture can advance stored assignment clocks. The RPC
 // intentionally ignores caller-supplied time; verify duration from its DB start.
 const mature=async(id)=>{const rows=await q("update public.scouting_assignments_v1 set started_at=clock_timestamp()-(ends_at-started_at)-interval '1 second',ends_at=clock_timestamp()-interval '1 second' where account_id=$1 and assignment_id=$2 and status='active' returning assignment_id",[a,id]);assert.equal(rows.length,1);};
 const route={kind:'route',routeId:'scout2:SCOUT_GREENFIELDS',companionIds:[]};
 const m=await rpc('scouting_migrate_account_server_v1',[a,start]);assert.equal(m.xp,300);assert.equal(m.characters,2);
 await assert.rejects(()=>dispatch(a,c,route,'dispatch_01'),/SCOUTING_2_NOT_RELEASED/);
 // Explicit temporary activation solely in this disposable database.
 await db.exec('update public.scouting_runtime_config_v1 set released=true');
 for(const command of [{...route,kind:'survey',companionIds:['UNIT_001'],trainingMinutes:5},{...route,companionIds:['UNIT_001']}])await assert.rejects(()=>dispatch(a,c,command,'blocked_01'),/SETTLEMENT_NOT_READY/);
 await assert.rejects(()=>dispatch(a,c,{...route,routeId:'scout2:SCOUT_ASHLANDS'},'blocked_02'),/ROUTE_UNAVAILABLE/);
 await assert.rejects(()=>dispatch(a,c,{...route,routeId:'scout2:SCOUT_SILVERBROOK'},'blocked_03'),/PREREQUISITE/);
 await assert.rejects(()=>dispatch(a,c,{...route,xp:10000},'blocked_04'),/INVALID_REQUEST/);
 const first=await dispatch(a,c,route,'dispatch_01');assert.equal(first.assignment.explorationXp,24);assert.equal(first.idempotentReplay,false);
 const timing=await one("select (extract(epoch from (ends_at-started_at))*1000)::integer as duration_ms,started_at>=$2::timestamptz as server_time from public.scouting_assignments_v1 where account_id=$1 and assignment_id=$3",[a,start,first.assignment.assignmentId]);
 assert.equal(timing.duration_ms,60000);assert.equal(timing.server_time,true);
 assert.equal((await dispatch(a,c,route,'dispatch_01')).idempotentReplay,true);
 await assert.rejects(()=>dispatch(a,alt,route,'dispatch_01'),/NONCE_CONFLICT/);
 await assert.rejects(()=>dispatch(a,alt,route,'dispatch_02',end),/SLOT_BUSY/);
 await assert.rejects(()=>claim(a,c,first.assignment.assignmentId,'claim_001','2099-01-01T00:00:00Z'),/NOT_READY/);
 await assert.rejects(()=>claim(a,alt,first.assignment.assignmentId,'claim_001'),/OWNER_MISMATCH/);
 await mature(first.assignment.assignmentId);
 const r=await claim(a,c,first.assignment.assignmentId,'claim_001');assert.equal(r.explorationXpAwarded,24);assert.equal(r.snapshot.account.xp,324);assert.equal(r.reward.travelUnlocked,false);
 const alias=await claim(a,c,first.assignment.assignmentId,'claim_002');assert.equal(alias.idempotentReplay,true);assert.equal(alias.snapshot.account.xp,324);
 const second=await dispatch(a,alt,route,'dispatch_02',end);
 await assert.rejects(()=>claim(a,alt,second.assignment.assignmentId,'claim_002',later),/NONCE_CONFLICT/);
 await mature(second.assignment.assignmentId);
 const repeat=await claim(a,alt,second.assignment.assignmentId,'claim_003',later);assert.equal(repeat.explorationXpAwarded,0);assert.equal(repeat.snapshot.account.xp,324);assert.deepEqual(repeat.snapshot.character.discoveredRouteIds,['SCOUT_GREENFIELDS']);
 const practice=await dispatch(a,c,{...route,kind:'practice',trainingMinutes:5},'practice_01',later);
 assert.equal(practice.assignment.explorationXp,150);
 await mature(practice.assignment.assignmentId);
 const result=await claim(a,c,practice.assignment.assignmentId,'claim_004','2026-12-04T00:20:00Z');assert.equal(result.snapshot.account.xp,474);
 assert.deepEqual((await one('select state from public.online_game_states where account_id=$1',[a])).state,save);

 const practiceCmd={...route,kind:'practice',trainingMinutes:5};
 const setSave=async(state)=>q('update public.online_game_states set state=$2::jsonb where account_id=$1',[a,JSON.stringify(state)]);
 await setSave({...save,activity:{kind:'exploration'}});
 await assert.rejects(()=>dispatch(a,c,practiceCmd,'practice_02',later),/NOT_DRAINED/);
 await setSave({...save,otherCharacters:[{...char(alt,200),activityQueue:[{kind:'exploration',targetId:'SCOUT_GREENFIELDS'}]}]});
 await assert.rejects(()=>dispatch(a,c,practiceCmd,'practice_02',later),/NOT_DRAINED/);
 await setSave({...save,otherCharacters:[char(alt,201)]});
 await assert.rejects(()=>dispatch(a,c,practiceCmd,'practice_02',later),/LEGACY_XP_DRIFT/);
 await setSave({...save,otherCharacters:[{...char(alt,200),exploredRouteIds:['SCOUT_SILVERBROOK']}]});
 await assert.rejects(()=>dispatch(a,c,practiceCmd,'practice_02',later),/LEGACY_DISCOVERY_DRIFT/);
 await setSave({...save,otherCharacters:[]});
 await assert.rejects(()=>dispatch(a,c,practiceCmd,'practice_02',later),/ROSTER_DRIFT/);
 await setSave(save);
 const longNonce='n'.repeat(128),longDispatch=await dispatch(a,c,practiceCmd,longNonce,later);
 assert.ok(longDispatch.assignment.assignmentId.length<=128);
 assert.equal((await dispatch(a,c,practiceCmd,longNonce,later)).assignment.assignmentId,longDispatch.assignment.assignmentId);
 await mature(longDispatch.assignment.assignmentId);
 assert.equal((await claim(a,c,longDispatch.assignment.assignmentId,'claim_005','2026-12-04T00:20:00Z')).snapshot.account.xp,624);
 assert.equal((await one("select has_function_privilege('authenticated','public.scouting_dispatch_server_v1(uuid,uuid,jsonb,text,timestamptz)','execute') as allowed")).allowed,false);
 assert.equal((await one("select has_table_privilege('anon','public.scouting_claim_requests_v1','select') as allowed")).allowed,false);
 await db.exec('update public.scouting_runtime_config_v1 set released=false');
 await assert.rejects(()=>db.exec(readFileSync(join(root,'release-gates/exploration_scouting_2_release_check.sql'),'utf8')),/placeholder_remaining/);
 console.log('PASS disposable actual-schema guide settlement, migration, route parity, account XP, per-character discovery, nonce replay and disabled release gate');
 }finally{await db.close();}
})().catch(e=>{console.error(e);process.exitCode=1;});
