import {readFileSync} from 'node:fs';
const gate=readFileSync(new URL('../backend/supabase/release-gates/exploration_scouting_2_release_check.sql',import.meta.url),'utf8').toLowerCase();
const migration=readFileSync(new URL('../backend/supabase/migrations/20261124123857_exploration_scouting_2_hidden_foundation_v1.sql',import.meta.url),'utf8').toLowerCase();
const indexMigration=readFileSync(new URL('../backend/supabase/migrations/20261124123959_exploration_scouting_2_hidden_foundation_indexes_v1.sql',import.meta.url),'utf8').toLowerCase();
const required=[
 'scouting_runtime_config_v1','account_exploration_v1','character_scouting_access_v1','scouting_assignments_v1','scouting_claims_v1',
 'scouting_snapshot_server_v1','scouting_dispatch_server_v1','scouting_claim_server_v1','scouting_migrate_account_server_v1',
 'achievement_snapshot_server_v1','achievement_claim_server_v1','achievement_showcase_update_server_v1',
 'exploration2_first_report','exploration2_asterfall_cartographer','exploration2_sunscar_cartographer','exploration2_frostmarch_cartographer','exploration2_known_realm',
 'relrowsecurity',"has_function_privilege('service_role'","has_function_privilege('authenticated'","has_function_privilege('anon'","runtime_not_released","placeholder_remaining"
];
const missing=required.filter(x=>!gate.includes(x));
if(missing.length)throw Error('Exploration 2.0 release gate missing: '+missing.join(', '));
// Inspect executable SQL, not words that merely appear inside comments or
// string literals such as has_table_privilege(...,'SELECT,INSERT,UPDATE,DELETE').
// Preserve dollar-quoted DO bodies because that is executable PL/pgSQL.
function executableSql(value){
 let out='',i=0,inSingle=false;
 while(i<value.length){
  const ch=value[i],next=value[i+1];
  if(!inSingle&&ch==='-'&&next==='-'){
   while(i<value.length&&value[i]!=='\n')i++;
   out+='\n';continue;
  }
  if(ch==="'"){
   if(inSingle&&next==="'"){out+='  ';i+=2;continue;}
   inSingle=!inSingle;out+=' ';i++;continue;
  }
  out+=inSingle?' ':ch;i++;
 }
 if(inSingle)throw Error('Exploration release gate contains unterminated SQL string literal');
 return out;
}
const executable=executableSql(gate);
if(/\b(insert|update|delete|create|alter|drop|truncate|execute)\b/.test(executable))
 throw Error('Exploration release gate must remain read-only');
for(const token of ['released boolean not null default false','values(true,false)','enable row level security','from public,anon,authenticated','to service_role','scouting_dispatch_settlement_not_ready','scouting_claim_settlement_not_ready','achievement_reward_settlement_not_ready']){
 if(!migration.includes(token))throw Error('Hidden foundation migration missing: '+token);
}
if(!indexMigration.includes('achievement_claims_achievement_idx_v1'))throw Error('Exploration foundation index migration missing');
console.log('Exploration 2.0 migration/release static checks passed ('+required.length+')');

const read=path=>readFileSync(new URL('../'+path,import.meta.url),'utf8');
// This verifier is for the hidden review branch, not the final release.
for(const [path,flag] of [
 ['apps/mobile/src/core/scouting-action-queue-review.ts','SCOUTING_2_ACTIONS_RELEASED'],
 ['apps/mobile/src/core/exploration-scouting-tutorial-review.ts','SCOUT_TUTORIAL_RELEASED'],
 ['apps/mobile/src/core/exploration-scouting-cutover-ui-review.ts','SCOUTING_2_UI_CUTOVER_RELEASED'],
]){
 if(!new RegExp('export const '+flag+'\\s*=\\s*false\\b').test(read(path)))throw Error('Hidden Scouting flag changed: '+flag);
}
const sqlCandidate=read('tools/scouting-starter-settlement-candidate.sql');
if(!sqlCandidate.includes("current_database()<>'scouting_review_ci'"))throw Error('Disposable SQL guard missing');
if(!read('backend/online/scouting-settlement-transaction-review.ts').includes('private readonly enabled=false'))throw Error('Review transaction must stay disabled by default');
if(!read('backend/src/server/exploration/scouting-http-handler-review.ts').includes('enabled=false'))throw Error('Review HTTP route must stay disabled by default');
console.log('PASS hidden Scouting action, tutorial, cutover, transaction and HTTP fences');

for(const path of ['backend/online/scouting-sql-store-review.ts','backend/online/scouting-sql-repository-review.ts','tools/scouting-full-settlement-storage-review.sql']){
 if(!read(path).includes('scouting_review_ci'))throw Error('Full Scouting candidate lost disposable database fence: '+path);
}
if(!read('backend/online/scouting-sql-repository-review.ts').includes('enabled=false'))throw Error('Full Scouting repository enabled by default');
console.log('PASS full settlement candidate database and repository fences');
