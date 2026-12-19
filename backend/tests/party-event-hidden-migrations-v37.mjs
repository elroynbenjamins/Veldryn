/**
 * V37 static hidden SQL compatibility guard. No DB connections and no DDL.
 * Audits the draft migration dependency chain against the actual V35 reader
 * contract and the canonical starter gathering content.
 */
import assert from 'node:assert/strict';
import {readFileSync,readdirSync} from 'node:fs';
import {join} from 'node:path';
import {fileURLToPath} from 'node:url';
const root=fileURLToPath(new URL('../../',import.meta.url));
const read=p=>readFileSync(join(root,p),'utf8');
const base='docs/roadmap/party-events/hidden-migrations/';
const files={
 v11:'20261113041500_party_event_receipt_ledger_v11.sql',
 v16:'20261113114000_party_event_supply_donations_v16.sql',
 v17:'20261113131000_party_event_stage_transitions_v17.sql',
 v22:'20261113184500_party_event_audited_herb_v22.sql',
 v29:'20261115173500_party_event_paid_receipt_inbox_v29.sql',
 v30:'20261115190000_party_event_locked_claim_snapshot_v30.sql',
 v45:'20261118143000_party_event_canonical_source_writer_v45.sql',
 v46:'20261118173000_party_event_source_outbox_v46.sql',
 v47:'20261118183000_party_event_source_leases_v47.sql',
 v48:'20261118194500_party_event_server_gateway_v48.sql',
 v49Source:'20261118212000_party_event_coop_node_attestation_v49.sql',
 v49Credit:'20261118213000_party_event_v14_coop_attestation_patch_v49.sql',
 v50:'20261118220000_party_event_coop_actor_outbox_v50.sql',
};
const sql=Object.fromEntries(Object.entries(files).map(([key,path])=>
 [key,read(base+path)]));
const spec=read('backend/online/party-event-schema-readiness-v35.ts');
const rows=[...spec.matchAll(/\['(party_event_\w+)','(\w+)','(\w+)'\]/g)]
 .map(([,table,column,type])=>({table,column,type}));
assert.equal(rows.length,28,'V35 snapshot should have exactly 28 columns');
const parent={
 party_event_weeks_v11:'v11',party_event_roster_v11:'v11',
 party_event_receipts_v11:'v11',party_event_stages_v11:'v11',
 party_event_supply_orders_v16:'v16',party_event_ballots_v17:'v17',
};
const sqlTypes={int2:'smallint',int4:'integer',uuid:'uuid',
 timestamptz:'timestamptz',text:'text'};
for(const {table,column,type} of rows){
 const source=sql[parent[table]];
 assert.ok(source,'unknown V35 table '+table);
 const tableMarker='create table private.'+table+' (';
 const start=source.indexOf(tableMarker);
 assert.ok(start>=0,'draft missing expected table '+table);
 const end=source.indexOf('\n);',start);
 assert.ok(end>start,'draft table definition not terminated '+table);
 const body=source.slice(start+tableMarker.length,end);
 assert.match(body,new RegExp('(?:^|\\n)\\s*'+column+'\\s+'+sqlTypes[type]+'(?=\\s|,|\\))','m'),
  'V35 column/type mismatch '+table+'.'+column);
 assert.match(source,new RegExp('alter table private\\.'+table+' enable row level security;','i'),
  'private table must be RLS enabled: '+table);
}
assert.match(sql.v11,/revoke all on private\.party_event_weeks_v11/i);
assert.match(sql.v16,/revoke all on private\.party_event_supply_catalogue_v16/i);
assert.match(sql.v17,/revoke all on private\.party_event_stage_seals_v17/i);
assert.match(sql.v22,/values\('DEWLEAF','herb',true\)/i);
assert.match(sql.v22,/category='herb' and item_id<>'DEWLEAF'/i);
assert.match(sql.v16,/values\('THORN_SAP','herb',false\)/i);
const herbs=read('apps/mobile/src/content/herbalism.ts');
const skills=read('apps/mobile/src/content/skills.ts');
const v22=read('backend/online/party-event-canonical-supplies-v22.ts');
for(const [src,id,item] of [
 [herbs,'DEWLEAF_PATCH','DEWLEAF'],
 [skills,'GREENWOOD_TREE','GREENWOOD_LOG'],
 [skills,'GREENFIELDS_COPPER_OUTCROP','COPPER_ORE'],
]){
 const match=src.match(new RegExp('\\{id:\\x27'+id+'\\x27[^}]*\\}'));
 assert.ok(match,'missing source node '+id);
 const def=match[0];
 assert.ok(def.includes("itemId:'"+item+"'")
  &&def.includes("zoneId:'GREENFIELDS'")
  &&def.includes('unlockLevel:1'),
  'source renamed or level-gated '+id);
 assert.ok(v22.includes("nodeId:'"+id+"'")
  &&v22.includes("itemId:'"+item+"'"),
  'V22 adapter diverged from source '+id);
}
assert.match(sql.v29,/create table private\.party_event_paid_claim_receipts_v29/i);
assert.match(sql.v29,/create table private\.party_event_paid_claim_inbox_v29/i);
assert.match(sql.v30,/inspect_party_event_claim_lock_v30/i);
assert.match(sql.v45,/private\.commit_online_game_party_sources_v45/i);
assert.match(sql.v46,/private\.party_event_source_outbox_v46/i);
assert.match(sql.v47,/private\.lease_party_event_sources_v47/i);
assert.match(sql.v48,/public\.commit_online_game_party_sources_server_v48/i);
assert.match(sql.v48,/grant execute on function public\.commit_online_game_party_sources_server_v48\([\s\S]*?\)\s*to service_role/i);
assert.match(sql.v49Source,/after insert on public\.coop_node_results/i);
assert.match(sql.v49Source,/private\.party_event_coop_node_actors_v49/i);
assert.match(sql.v49Source,/m\.member_kind='human'/);
assert.match(sql.v49Source,/m\.echo_profile_version is null/);
assert.match(sql.v49Source,/access\.active/);
assert.match(sql.v49Credit,/create or replace function private\.credit_party_event_activity_v14/i);
assert.match(sql.v49Credit,/private\.party_event_coop_node_actors_v49 witness/i);
assert.doesNotMatch(sql.v49Credit,/join public\.coop_run_access_memberships access/i,
 'Co-op credit must never depend on mutable live access status');
assert.doesNotMatch(sql.v49Credit,/join public\.expedition_run_members/i,
 'Co-op credit must use committed human witnesses, not live roster');
assert.match(sql.v50,/create table private\.party_event_coop_actor_outbox_v50/i);
assert.match(sql.v50,/after insert on private\.party_event_coop_node_actors_v49/i);
assert.match(sql.v50,/count\(distinct cohort\.account_id\)/i);
assert.match(sql.v50,/for update of q skip locked/i);
assert.match(sql.v50,/grant execute on function private\.lease_party_event_coop_actors_v50\([\s\S]*?\)\s*to service_role/i);
const hiddenCoopWorker=read('backend/online/party-event-coop-source-dispatcher-v50.ts');
assert.match(hiddenCoopWorker,/export const PARTY_EVENT_COOP_SOURCE_DISPATCH_V50_RELEASED=false;/);
assert.doesNotMatch(hiddenCoopWorker,/fetch\(|\/rest\/v1\//i,
 'Server-only V50 worker must not become an HTTP endpoint');

const commitPreview=read('backend/online/party-event-gameplay-commit-v48.ts');
const gameplay=read('backend/online/gameplay.ts');
assert.match(commitPreview,/export const PARTY_EVENT_GAMEPLAY_COMMIT_V48_RELEASED=false;/,
 'V48 gameplay route must remain hidden pending staging approval');
// Release-maintenance branches may intentionally omit the entire future V48
// bridge. Absence is an isolation boundary, not a reason to wire a draft
// commit path into the live gameplay handler merely to satisfy this audit.
// On the future integration branch, require the original default-off gate.
function verifyGameplayBridgeIsolation(gameplaySource,edgeSource){
 const directGateway=/commit_online_game_party_sources_server_v48|commit_online_game_party_sources_v45/;
 assert.doesNotMatch(gameplaySource,directGateway,'gameplay must not directly invoke a hidden SQL gateway');
 assert.doesNotMatch(edgeSource,/party-event-gameplay-commit-v48|planHiddenPartyGameCommitV48|PARTY_EVENT_GAMEPLAY_COMMIT_V48_RELEASED|commit_online_game_party_sources_server_v48|commit_online_game_party_sources_v45/,
  'Edge entry must not expose or directly wire the hidden gateway');
 const bridgeReference=/party-event-gameplay-commit-v48|planHiddenPartyGameCommitV48|PARTY_EVENT_GAMEPLAY_COMMIT_V48_RELEASED|enableDraftBridge/;
 if(bridgeReference.test(gameplaySource)){
  assert.match(gameplaySource,/planHiddenPartyGameCommitV48\s*\(/,'integrated bridge must use the reviewed planner');
  assert.match(gameplaySource,/enableDraftBridge\s*:\s*PARTY_EVENT_GAMEPLAY_COMMIT_V48_RELEASED/,
   'normal gameplay must stay behind the shared release gate');
 }else{
  assert.match(gameplaySource,/commit_online_game_guild_pve_v1/,'isolated release must retain the ordinary commit');
 }
}
const edge=read('backend/online/edge.ts');
verifyGameplayBridgeIsolation(gameplay,edge);
// Negative controls ensure that absent wiring does not waive the gate for
// partly wired or directly invoked hidden gateways.
const normal="const rpc='commit_online_game_guild_pve_v1';";
assert.doesNotThrow(()=>verifyGameplayBridgeIsolation(normal,''));
assert.throws(()=>verifyGameplayBridgeIsolation(normal+' planHiddenPartyGameCommitV48({enableDraftBridge:true});',''));
assert.throws(()=>verifyGameplayBridgeIsolation(normal+" rpc('commit_online_game_party_sources_server_v48');",''));
assert.throws(()=>verifyGameplayBridgeIsolation(normal,"rpc('commit_online_game_party_sources_server_v48');"));
assert.doesNotThrow(()=>verifyGameplayBridgeIsolation(normal+' planHiddenPartyGameCommitV48({enableDraftBridge:PARTY_EVENT_GAMEPLAY_COMMIT_V48_RELEASED});',''));
for(const [key,source] of Object.entries(sql)){
 assert.doesNotMatch(source,/\bgrant\s+(?:all|execute|select|insert|update|delete)\b[^;]*\bto\s+(?:public|anon|authenticated)\b/i,
  'unapproved player-facing permission '+key);
}
const executable=readdirSync(join(root,'backend/supabase/migrations'));
for(const filename of executable){
 assert.ok(!/20261113|20261115|20261118/.test(filename)||!filename.includes('party_event_'),
  'draft hidden Party Event migration mistakenly added to live migration path '+filename);
}
console.log('PARTY_EVENTS_V37_DRAFT_SQL_OK: V45–V50 drafts unpromoted, source-time human/queue trust, V48/V50 OFF, RLS and source content aligned');
