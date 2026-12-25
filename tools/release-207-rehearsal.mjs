/**
 * What can be proven on the installed STAGING without a phone, through the same requests the app makes:
 * a closed mode does not exist for an account; a tester sees it and nobody else does; a refund and a removal give
 * everything back; closing hides it again. Started by tools/release-207-database.mjs, never against production.
 *
 * It makes two throwaway accounts (release-207-qa-...@example.invalid), like the other hosted staging tools, touches no
 * other account and deletes them at the end. It does not fight a World Boss, play a Party Event or trade between two
 * testers: the PostgreSQL tests in backend/tests and an evening with testers do that.
 */
import assert from 'node:assert/strict';
import {randomBytes,randomUUID} from 'node:crypto';
import {readFileSync} from 'node:fs';
import {setTimeout as delay} from 'node:timers/promises';
import {ENVIRONMENTS,MODES} from './release-207-database.manifest.mjs';
import {SECRET,blocked,inspect,isClosed,loadFiles,print,safeError,waiting} from './release-207-database.mjs';

const MAIL='release-207-qa-',DOMAIN='@example.invalid',ITEM='GREENWOOD_LOG',SEED=100,LIST=20,PRICE=10;
const version=JSON.parse(readFileSync(new URL('../apps/mobile/app.json',import.meta.url),'utf8')).expo.version;
const UUID=/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;
const KEYS=Object.values(MODES).map(key=>`'${key}'`).join(',');
/** Character names hold letters only. */
const letters=()=>[...randomBytes(8)].map(byte=>String.fromCharCode(97+byte%16)).join('');
const stagingOnly=target=>assert.ok(target.environment==='staging'&&target.ref===ENVIRONMENTS.staging.ref&&target.ref!==ENVIRONMENTS.production.ref,'staging only');

/** Calls one of the owner's functions and returns its rows. */
const rows=async(target,call)=>(await target.write(`select coalesce(jsonb_agg(to_jsonb(t)),'[]') as r from ${call} t`))[0].r;
const value=async(target,call)=>(await target.write(`select to_jsonb(${call}) as r`))[0].r;
const qaAccounts=target=>target.read(`select coalesce(jsonb_agg(id::text),'[]') from auth.users where email like '${MAIL}%${DOMAIN}'`);

export async function cleanup(target){
 stagingOnly(target);
 const ids=await qaAccounts(target),problems=[];
 assert.ok(ids.every(id=>UUID.test(id)));
 if(await target.read("to_jsonb(to_regprocedure('private.live_mode_testers_remove_v1(text,text,text)') is not null)")){
  if(ids.length)for(const row of await rows(target,`private.live_mode_testers_remove_v1('${ids.join(',')}','','all')`))if(row.what==='NOT DONE')problems.push('refund: '+safeError(row.note));
  // Only when nobody else is testing on staging: then everything goes back to closed, and rows made for this run disappear.
  const others=await target.read(`to_jsonb(exists(select 1 from public.ops_remote_config where config_key in (${KEYS}) and current_value::text ~* '[0-9a-f]{8}-[0-9a-f]{4}-') or exists(select 1 from private.live_mode_testers_v1))`);
  if(!others){
   await value(target,"private.live_mode_close_v1('all')");
   if(await target.read("to_jsonb(to_regprocedure('private.party_event_testing_stop_v1()') is not null)"))await value(target,'private.party_event_testing_stop_v1()');
   await target.write(`delete from public.ops_remote_config where config_key in (${KEYS}) and not enabled and label like 'Hidden mode: %'`);
  }else problems.push('somebody else is a tester on staging now, so the modes were left as they are');
 }
 if(ids.length&&!problems.some(p=>p.startsWith('refund'))){
  const {service}=await target.keys();
  for(const id of ids){
   const response=await fetch(`${target.origin}/auth/v1/admin/users/${id}`,{method:'DELETE',headers:{apikey:service,Authorization:'Bearer '+service},signal:AbortSignal.timeout(30_000)});
   if(!response.ok)problems.push(`a throwaway account could not be deleted: HTTP ${response.status}`);
  }
  if((await qaAccounts(target)).length)problems.push('throwaway accounts remain');
 }
 assert.deepEqual(problems,[],'cleanup is not complete');
 console.log(`cleaned up: ${ids.length} throwaway account(s) removed`);
}

/** Staging only: takes every tester off the list, whoever added them, with the refund of their tests. Prints when and how
 * they came in, never who: this log is public. */
export async function clearTesters(target){
 stagingOnly(target);
 const list=await target.read(`(select coalesce(jsonb_agg(x order by x->>'added',x->>'mode'),'[]') from (
  select jsonb_build_object('id',a.id,'mode',a.mode,'added',t.added_at,'words',cardinality(t.names),'account',exists(select 1 from auth.users u where u.id::text=a.id),
   'mail',(select case when u.email like '%.invalid' or u.email ~* '(qa|test|smoke)' then 'test account' else 'other account' end from auth.users u where u.id::text=a.id)) x
  from (select c.mode,i.id from (values ${Object.entries(MODES).map(([mode,key])=>`('${mode}','${key}')`).join(',')}) c(mode,config_key) join public.ops_remote_config o using(config_key)
    cross join lateral (select distinct lower(m[1]) id from regexp_matches(o.current_value::text,'[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}','gi') m) i
   union select mode,account_id::text from private.live_mode_testers_v1) a left join private.live_mode_testers_v1 t on t.mode=a.mode and t.account_id::text=a.id) y)`);
 const ids=[...new Set(list.map(row=>row.id))];
 for(const row of list)console.log(`tester ${ids.indexOf(row.id)+1}: ${row.mode}, ${row.account?row.mail:'no such account'}, ${row.added?`added ${row.added} with ${row.words} name(s)`:'only in the settings row'}`);
 assert.ok(ids.every(id=>UUID.test(id)));
 const known=[...new Set(list.filter(row=>row.account).map(row=>row.id))];
 if(known.length){const left=(await rows(target,`private.live_mode_testers_remove_v1('${known.join(',')}','','all')`)).filter(row=>row.what==='NOT DONE');assert.deepEqual(left.map(row=>safeError(row.note)),[],'not everybody could be refunded');}
 await value(target,"private.live_mode_close_v1('all')");await value(target,'private.party_event_testing_stop_v1()');
 // An id of an account that no longer exists has nothing to refund.
 if(ids.length>known.length)await target.write(`update public.ops_remote_config set current_value=jsonb_set(current_value,'{accounts}','[]') where config_key in (${KEYS}) and not enabled and jsonb_typeof(current_value)='object'`);
 const {closed}=await inspect(target,loadFiles());
 assert.ok(isClosed(closed),'still not closed');
 console.log(`PASS: ${ids.length} tester(s) removed, all three modes closed`);
}

export async function rehearse(target,files,{pause=process.env.RELEASE_207_TEST_API?50:5000,waitFor=100_000}={}){
 stagingOnly(target);
 if((await qaAccounts(target)).length)await cleanup(target);
 const report=await inspect(target,files);
 assert.ok(!waiting(files,report).length&&!blocked(files,report).length,'Install every file first (mode apply)');
 assert.ok(isClosed(report.closed),'The modes must be closed and without testers before a rehearsal');
 assert.ok(report.secret,SECRET+' is missing');
 const proven=[],pass=text=>{proven.push(text);console.log('PASS '+text);};
 const {anon,service}=await target.keys();

 const request=async(route,{method='GET',body,token=anon,key=anon}={})=>{
  const response=await fetch(target.origin+route,{method,headers:{apikey:key,Authorization:'Bearer '+token,'Content-Type':'application/json','x-app-version':version,'x-app-platform':'android'},
   ...(body===undefined?{}:{body:JSON.stringify(body)}),signal:AbortSignal.timeout(45_000)});
  return {status:response.status,ok:response.ok,data:await response.json().catch(()=>null)};
 };
 // Never the whole answer: only the status and a short error word.
 const good=(answer,label)=>{assert.ok(answer.ok,`${label}: HTTP ${answer.status} ${safeError(answer.data?.error??answer.data?.message??'')}`);return answer.data;};
 const account=async label=>{
  const email=`${MAIL}${label}-${randomUUID()}${DOMAIN}`,password=randomBytes(32).toString('base64url')+'!9Aa';
  const id=good(await request('/auth/v1/admin/users',{method:'POST',body:{email,password,email_confirm:true},token:service,key:service}),'Create a throwaway account').id;
  assert.match(id,UUID);
  const token=good(await request('/auth/v1/token?grant_type=password',{method:'POST',body:{email,password}}),'Sign in').access_token;
  assert.ok(token);
  const who={label,id,token},game=good(await request('/functions/v1/gameplay',{token}),'Load the game');
  if(!game.state?.character)good(await request('/functions/v1/gameplay',{method:'POST',token,body:{requestId:randomUUID(),expectedVersion:game.version,command:{type:'create',args:{name:'Probe '+letters(),classId:'WAYFINDER'}}}}),'Create a character');
  return who;
 };
 const rpc=(who,name,body={})=>request('/rest/v1/rpc/'+name,{method:'POST',body,token:who.token});
 const boss=who=>request('/functions/v1/world-boss',{method:'POST',body:{action:'overview'},token:who.token});
 const party=who=>request('/functions/v1/coop/party-event',{token:who.token});
 /** The menu entries. Each server worker keeps the list for 30 seconds, so a change needs a moment. */
 const menu=async(who,expected)=>{
  const until=Date.now()+waitFor;
  for(;;){
   const game=good(await request('/functions/v1/gameplay',{token:who.token}),'Load the game'),seen=[...(game.liveModes??[])].sort();
   if(!game.liveModesUnknown&&JSON.stringify(seen)===JSON.stringify([...expected].sort()))return;
   if(Date.now()>until)assert.fail(`${who.label}: the menu shows [${seen}], expected [${expected}]`);
   await delay(pause);
  }
 };
 const list=(who,index,key)=>rpc(who,'market_list_resource_v18',{p_location:'bank',p_holder:null,p_index:index,p_item_id:ITEM,p_quantity:LIST,p_unit_price:PRICE,p_request_key:key});
 const hidden=async who=>{
  const b=await boss(who);
  assert.ok(b.status===404&&b.data?.error==='feature_disabled',`${who.label}: World Boss answers HTTP ${b.status} ${safeError(b.data?.error??'without a known error; is the function deployed?')}`);
  const p=good(await party(who),'Party Event status');
  assert.ok(p.released===false&&p.event===null&&!p.test,`${who.label}: Party Events are visible`);
  const started=await request('/functions/v1/coop/party-event/start',{method:'POST',token:who.token,body:{difficulty:'standard'}});
  assert.ok(!started.ok&&typeof started.data?.error==='string'&&!/^invalid_|^PARTY_EVENT_/i.test(started.data.error),`${who.label}: starting a Party Event was not refused as expected`);
  const m=good(await rpc(who,'market_status_v18'),'Market status');
  assert.ok(m.enabled===false&&m.equipmentEnabled===false&&m.ordersEnabled===false&&m.test===false&&m.tradableItemIds.length===0,`${who.label}: the Market is visible`);
  for(const answer of [await rpc(who,'market_depth_v19'),await list(who,0,'rehearsal-'+randomUUID())])assert.ok(!answer.ok&&answer.data?.message==='market_disabled',`${who.label}: the Market answered HTTP ${answer.status}`);
  const settings=await request('/rest/v1/ops_remote_config?select=config_key&config_key=like.feature.*.live',{token:who.token});
  assert.ok(!settings.ok||settings.data.length===0,`${who.label}: the list of testers is readable`);
  await menu(who,[]);
 };
 const holdings=async who=>target.read(`select jsonb_build_object('logs',(select coalesce(sum((s->>'quantity')::bigint),0) from jsonb_array_elements(coalesce(g.state#>'{bank,stacks}','[]')||coalesce(g.state#>'{inventory,stacks}','[]')) s where s->>'itemId'='${ITEM}'),
   'gold',w.gold,'waiting',(select count(*) from private.live_mode_test_ledger_v1 where account_id=g.account_id and settlement_id is null)) from public.online_game_states g join public.character_wallets w on w.character_id=g.character_id where g.account_id='${who.id}'`);
 const settled=(result,label)=>assert.deepEqual(result.filter(row=>row.what==='NOT DONE').map(row=>safeError(row.note)),[],label);

 let failure;
 try{
  const tester=await account('tester'),ordinary=await account('ordinary');
  for(const who of [tester,ordinary])await hidden(who);
  pass('closed: neither account sees or can use World Boss, Party Events or the Market');

  await target.write(`update public.online_game_states set revision=revision+1,updated_at=now(),state=jsonb_set(state,'{bank,stacks}',coalesce(state#>'{bank,stacks}','[]')||'[{"itemId":"${ITEM}","quantity":${SEED}}]') where account_id='${tester.id}'`);
  const index=await target.read(`select to_jsonb(jsonb_array_length(state#>'{bank,stacks}')-1) from public.online_game_states where account_id='${tester.id}'`);
  const start=await holdings(tester);assert.equal(start.logs,SEED);

  const preview=await rows(target,`private.live_mode_testers_preview_v1('${tester.id}')`);
  assert.equal(preview.length,1);assert.match(preview[0].result,/can be added/);
  assert.ok(isClosed((await inspect(target,files)).closed),'a preview changed something');
  const added=await rows(target,`private.live_mode_testers_add_v1('${tester.id}')`);
  assert.equal(added.length,1);assert.equal(added[0].result.match(/ADDED/g)?.length,3);
  // A mode that was closed before stays closed when a tester is added.
  await value(target,"private.live_mode_open_for_testers_v1('all')");
  await value(target,'private.party_event_testing_start_v1(1)');

  await menu(tester,Object.keys(MODES));
  const b=await boss(tester);
  assert.ok(b.status===200&&b.data?.ok===true||b.status===409&&b.data?.error!=='feature_disabled',`tester: World Boss answers HTTP ${b.status} ${safeError(b.data?.error??'')}`);
  const p=good(await party(tester),'Party Event status');assert.ok(p.released===true&&p.test?.refundable===true,'tester: Party Events are not open');
  const m=good(await rpc(tester,'market_status_v18'),'Market status');assert.ok(m.enabled&&m.equipmentEnabled&&m.ordersEnabled&&m.test&&m.tradableItemIds.includes(ITEM),'tester: the Market is not open');
  await hidden(ordinary);
  pass('a tester sees all three modes; the other account still sees nothing');

  const trade=async()=>{
   good(await list(tester,index,'rehearsal-'+randomUUID()),'List on the Market');
   const now=await holdings(tester);assert.equal(now.logs,SEED-LIST);assert.ok(now.waiting>0,'the listing was not written down for the refund');
  };
  await trade();
  settled(await rows(target,`private.live_mode_test_refund_preview_v1('${tester.id}')`),'refund preview');
  assert.equal((await holdings(tester)).logs,SEED-LIST,'a refund preview changed something');
  settled(await rows(target,`private.live_mode_test_refund_v1('${tester.id}')`),'refund');
  assert.deepEqual(await holdings(tester),start);
  assert.equal(good(await rpc(tester,'market_status_v18'),'Market status').enabled,true,'a refund must not remove the tester');
  pass('refund: a real Market listing was undone, the save is as before, the tester stays');

  await trade();
  settled(await rows(target,`private.live_mode_testers_remove_v1('${tester.id}')`),'remove');
  assert.deepEqual(await holdings(tester),start);
  await hidden(tester);
  pass('remove: refunded at once and everything is hidden again');
 }catch(error){failure=error;}
 try{await cleanup(target);}
 catch(error){if(!failure)failure=error;else console.error('Cleanup also failed: '+safeError(error.message));}
 if(failure)throw failure;
 assert.ok(isClosed((await inspect(target,files)).closed),'the modes are not closed after the rehearsal');
 print(['### Rehearsal on staging passed','',...proven.map(text=>'* '+text),'* the throwaway accounts are gone and all modes are closed','',
  'Not covered here: a World Boss fight, a Party Event, a trade between two testers, and the screens on a phone.']);
}
