import {strict as assert} from 'node:assert';
import {readFileSync} from 'node:fs';
import {resolve} from 'node:path';
import {PGlite} from '@electric-sql/pglite';
import {handlePrivateChoiceRequestV2} from '../choice-allocation-api';
import {transactionalChoiceStoreV2} from '../choice-allocation-sql-store';
import {readChoiceAllocationV2,mutateChoiceAllocationV2,type ChoiceMutationRequestV2} from '../choice-allocation-service';
import {CHOICE_POLICY_VERSION} from '../choice-progression-engine-authority';
import {statTreeV2} from '../stat-tree-constellation.generated';
import type {CombatV2SqlPool} from '../solo-reward-transactional-store';
const A='00000000-0000-4000-8000-000000000001',B='00000000-0000-4000-8000-000000000002',C='00000000-0000-4000-8000-000000000003';
async function main(){
 const db=new PGlite();
 try{
  await db.exec(`create role anon;create role authenticated;
   create table public.characters(id uuid primary key,account_id uuid not null,class_id text not null,level integer not null);
   create table public.online_game_states(account_id uuid primary key,revision bigint not null,busy boolean not null);
   insert into public.characters values ('${C}','${A}','IRONWARDEN',3);
   insert into public.online_game_states values ('${A}',1,false);`);
  await db.exec(readFileSync(resolve(__dirname,'../../../../../../docs/2-0/choice-allocation-storage-review.sql'),'utf8'));
  // One disposable DB session, serialized leases. Production uses a real pool.
  let tail=Promise.resolve();
  const pool:CombatV2SqlPool={async connect(){
   const prior=tail;let unlock!:()=>void;
   tail=new Promise<void>(r=>{unlock=r;});await prior;
   return {query:async <Row>(sql:string,params:readonly unknown[]=[])=>({rows:(await db.query<Row>(sql,[...params])).rows}),release:unlock};
  }};
  const make=()=>transactionalChoiceStoreV2({pool,resolveBusy:async(tx,scope)=>{
   const r=await tx.query<{busy:boolean}>('select busy from public.online_game_states where account_id=$1::uuid',[scope.accountId]);
   if(r.rows.length!==1)throw Error('fixture_busy_missing');return r.rows[0].busy;
  }});
  const store=make(),tree={roots:statTreeV2('IRONWARDEN').nodes.filter(n=>n.root).map(n=>n.id)};
  const req=(expectedRevision:number,requestId:string,operation:ChoiceMutationRequestV2['operation']):ChoiceMutationRequestV2=>({characterId:C,expectedRevision,requestId,operation,policyVersion:CHOICE_POLICY_VERSION});
  const initial=await readChoiceAllocationV2(store,A,C);
  assert.equal(initial.row.revision,0);assert.equal(initial.pointsAvailable,2);
  assert.equal((await db.query('select * from private.combat_v2_choice_allocations_v1')).rows.length,0);
  await assert.rejects(readChoiceAllocationV2(store,B,C),/ownership/);
  const a=req(0,'first',{kind:'allocate',nodeId:tree.roots[0]});
  const first=await mutateChoiceAllocationV2(store,A,a);assert.equal(first.row.revision,1);
  // New adapter instance reads committed PostgreSQL state, not process memory.
  assert.deepEqual(await readChoiceAllocationV2(make(),A,C),first);
  assert.deepEqual(await mutateChoiceAllocationV2(make(),A,a),JSON.parse(JSON.stringify(first)));
  const race=await Promise.allSettled([
   mutateChoiceAllocationV2(store,A,req(1,'raceA',{kind:'allocate',nodeId:tree.roots[1]})),
   mutateChoiceAllocationV2(make(),A,req(1,'raceB',{kind:'allocate',nodeId:tree.roots[1]}))]);
  assert.equal(race.filter(x=>x.status==='fulfilled').length,1);
  assert.equal(race.filter(x=>x.status==='rejected').length,1);
  assert.equal((await readChoiceAllocationV2(store,A,C)).row.revision,2);
  assert.equal((await db.query('select * from private.combat_v2_choice_receipts_v1')).rows.length,2);
  // Force a real DB error after allocation update but before receipt insert.
  await db.exec(`alter table private.combat_v2_choice_receipts_v1 add constraint qa_forced_failure check(request_id<>'fail');`);
  await assert.rejects(mutateChoiceAllocationV2(store,A,req(2,'fail',{kind:'reset'})));
  assert.equal((await readChoiceAllocationV2(store,A,C)).pointsSpent,2);
  assert.equal((await readChoiceAllocationV2(store,A,C)).row.revision,2);
  assert.equal((await db.query('select * from private.combat_v2_choice_receipts_v1')).rows.length,2);
  await db.exec(`update public.online_game_states set busy=true;`);
  await assert.rejects(mutateChoiceAllocationV2(store,A,req(2,'busy',{kind:'reset'})),/encounter_active/);
  await db.exec(`update public.online_game_states set busy=false;`);
  const reset=await mutateChoiceAllocationV2(store,A,req(2,'reset',{kind:'reset'}));
  assert.equal(reset.row.revision,3);assert.equal(reset.pointsAvailable,2);
  let enabled=false,authCalls=0,eligible=true;
  const deps={store,enabled:()=>enabled,authenticate:async(token:string)=>{authCalls++;return token==='owner'?{accountId:A}:token==='other'?{accountId:B}:null;},eligible:async()=>eligible};
  const api=(body:unknown,token='owner')=>handlePrivateChoiceRequestV2(deps,'Bearer '+token,body);
  assert.equal((await api({characterId:C})).status,404);assert.equal(authCalls,0);
  enabled=true;assert.equal((await api({characterId:C},'invalid')).status,401);
  eligible=false;assert.equal((await api({characterId:C})).status,404);eligible=true;
  assert.equal((await api({characterId:C},'other')).status,404);
  assert.equal((await api({characterId:C,accountId:A})).status,400);
  const apiCommand=req(3,'api-first',{kind:'allocate',nodeId:tree.roots[0]});
  assert.equal((await api({...apiCommand,level:100})).status,400);
  assert.equal((await api({...apiCommand,operation:{kind:'allocate',nodeId:tree.roots[0],amount:999}})).status,400);
  const applied=await api(apiCommand);
  assert.equal(applied.status,200);assert.ok(applied.body.ok);
  if(!applied.body.ok)throw Error('api_failed');
  assert.equal(applied.body.receiptRevision,4);assert.equal(applied.body.tree.revision,4);
  assert.ok(!JSON.stringify(applied.body).includes('"accountId"'));
  const later=await api(req(4,'api-second',{kind:'allocate',nodeId:tree.roots[1]}));
  assert.equal(later.status,200);
  const replay=await api(apiCommand);
  assert.ok(replay.body.ok);
  if(!replay.body.ok)throw Error('api_replay_failed');
  assert.equal(replay.body.receiptRevision,4);assert.equal(replay.body.tree.revision,5);
  assert.equal((await api(req(4,'api-stale',{kind:'reset'}))).status,409);
  const priv=await db.query<{allowed:boolean}>(`select has_table_privilege('authenticated','private.combat_v2_choice_allocations_v1','SELECT') or has_table_privilege('anon','private.combat_v2_choice_receipts_v1','INSERT') as allowed`);
  assert.equal(priv.rows[0].allowed,false);
  await db.query('delete from public.characters where id=$1::uuid',[C]);
  assert.equal((await db.query('select * from private.combat_v2_choice_allocations_v1')).rows.length,0);
  assert.equal((await db.query('select * from private.combat_v2_choice_receipts_v1')).rows.length,0);
  console.log('PASS: disposable PostgreSQL allocation readback, CAS race, failed receipt rollback, active lock, private ACL and cascade cleanup.');
 }finally{await db.close();}
}
main().catch(e=>{console.error(e);process.exitCode=1;});
