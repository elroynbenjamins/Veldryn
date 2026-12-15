import {readFileSync} from 'node:fs';
import {createHash} from 'node:crypto';
import {pathToFileURL} from 'node:url';
import assert from 'node:assert/strict';
// Offline assembly only. Does not connect, execute SQL, deploy, or record migrations.
// These are the exact reviewed SQL blobs at consolidated head d8f0a3fbb8c5890d1e24114bd102f283d5a6b744.
const sources=[
  {
    "path": "backend/supabase/migrations/20261211113000_native_gem_reward_identity_prepare_v2.sql",
    "sha": "5d179a0141bcc3e3bc62ae0db53f5e105795e81c",
    "wrapped": true
  },
  {
    "path": "backend/supabase/migrations/20261214211514_dungeon_shop_effect_gem_chest_v1.sql",
    "sha": "b5927d764e2418e1c4d72ca12f2f0004d5f750ce",
    "wrapped": false
  },
  {
    "path": "backend/supabase/migrations/20261214212243_dungeon_shop_native_effect_gem_chest_v2.sql",
    "sha": "39ebfe35f7fa7fc4f97557490d9fed0b239e1d35",
    "wrapped": false
  },
  {
    "path": "backend/supabase/migrations/20261214215525_dungeon_shop_native_effect_chest_release_guard_v1.sql",
    "sha": "2b20eb8ba734ea27576733fa1f6a536eeb35ae71",
    "wrapped": false
  },
  {
    "path": "backend/supabase/release-candidates/native-gem-reward-versioned-cutover-v2.sql",
    "sha": "efee300f62a5ae05c21e2bf64847a92b875ef871",
    "wrapped": true
  }
];
const pre="-- Preparation rehearsal only; always rolls back. Never run on production.\n-- A lock conflict or any schema mismatch aborts the entire rehearsal.\nbegin;\nset local lock_timeout = '1500ms';\nset local statement_timeout = '15s';\nset constraints all immediate;\nlock table public.regional_combat_receipts_v1,public.expedition_runs,public.dungeon_shop_catalogue_v1,public.regional_chest_inventory_v2,public.regional_chest_open_receipts_v2,public.dungeon_shop_receipts_v1 in access exclusive mode;\ndo $before$\nbegin\n if to_regprocedure('public.native_gem_reward_family_v2(text)') is not null\n or to_regprocedure('public.native_gem_reward_raw_id_v2(text,integer)') is not null\n or to_regprocedure('public.native_gem_reward_recipe_v2(text,jsonb)') is not null\n or to_regprocedure('public.native_gem_cache_choices_v2(text[])') is not null\n or to_regprocedure('public.native_gem_reward_reservations_released_v2()') is not null\n or to_regprocedure('public.guard_frozen_gem_reward_version_v2()') is not null\n or exists(select 1 from information_schema.columns where table_schema='public' and table_name in ('regional_combat_receipts_v1','expedition_runs') and column_name='gem_reward_version')\n then raise exception 'native_preparation_not_pristine';end if;\n if exists(select 1 from supabase_migrations.schema_migrations where version='20261211113000') then raise exception 'native_identity_history_mismatch';end if;\n if exists(select 1 from pg_policies where schemaname='public' and tablename in ('regional_combat_receipts_v1','expedition_runs') and cmd in ('ALL','INSERT','UPDATE','DELETE') and roles && array['public','anon','authenticated']::name[]) then raise exception 'gem_reward_client_write_policy';end if;\n if (select count(*) from pg_class c join pg_namespace n on n.oid=c.relnamespace where n.nspname='public' and c.relname in ('regional_combat_receipts_v1','expedition_runs') and c.relrowsecurity)<>2 then raise exception 'gem_reward_rls_required';end if;\nend $before$;\n";
const profiles={fresh:"do $profile$\nbegin\n if to_regprocedure('public.dungeon_shop_native_effect_chest_ready_v1()') is not null\n or to_regprocedure('public.regional_chest_snapshot_server_v3(uuid)') is not null\n or exists(select 1 from public.dungeon_shop_catalogue_v1 where item_id='dshop_effect_gem_chest')\n or exists(select 1 from supabase_migrations.schema_migrations where version in ('20261214211514','20261214212243','20261214215525'))\n then raise exception 'fresh_chest_profile_mismatch';end if;\nend $profile$;\n",'chest-prepared':"do $profile$\nbegin\n if (select count(*) from supabase_migrations.schema_migrations where version in ('20261214211514','20261214212243','20261214215525'))<>3\n or to_regprocedure('public.dungeon_shop_native_effect_chest_ready_v1()') is null\n or to_regprocedure('public.regional_chest_snapshot_server_v3(uuid)') is null\n or not exists(select 1 from public.dungeon_shop_catalogue_v1 where item_id='dshop_effect_gem_chest' and not enabled)\n then raise exception 'prepared_chest_profile_mismatch';end if;\n if public.dungeon_shop_native_effect_chest_ready_v1() then raise exception 'prepared_chest_already_released';end if;\nend $profile$;\n"};
const post="do $after$\ndeclare v_pool text[]; v_table text; v_default text;\nbegin\n if public.native_gem_reward_reservations_released_v2() or public.dungeon_shop_native_effect_chest_ready_v1() then raise exception 'preparation_must_not_release';end if;\n if not exists(select 1 from public.dungeon_shop_catalogue_v1 where item_id='dshop_effect_gem_chest' and not enabled and price=1000 and grant_kind='regional_chest' and reward_field='EffectGem' and reward_quantity=1 and required_region is null and per_utc_week=3 and not permanent) then raise exception 'disabled_chest_contract_mismatch';end if;\n select array_agg(reward_id order by reward_id) into v_pool from public.regional_chest_reward_table_v2() where region='EffectGem' and kind='bank' and min_qty=1 and max_qty=1;\n if (select count(*) from public.regional_chest_reward_table_v2() where region='EffectGem')<>14 or v_pool is distinct from array['gem:effect2_aegis:g1','gem:effect2_benediction:g1','gem:effect2_bulwark:g1','gem:effect2_cadence:g1','gem:effect2_execution:g1','gem:effect2_guardians_gift:g1','gem:effect2_last_stand:g1','gem:effect2_mercy:g1','gem:effect2_momentum:g1','gem:effect2_opportunist:g1','gem:effect2_predator:g1','gem:effect2_retaliation:g1','gem:effect2_ruin:g1','gem:effect2_sustenance:g1']::text[] then raise exception 'native_chest_pool_mismatch';end if;\n foreach v_table in array array['regional_combat_receipts_v1','expedition_runs'] loop\n  select column_default into v_default from information_schema.columns where table_schema='public' and table_name=v_table and column_name='gem_reward_version' and is_nullable='NO' and data_type='smallint';\n  if v_default is null or v_default not in ('1','1::smallint','''1''::smallint') then raise exception 'native_preparation_default_mismatch:%',v_table;end if;\n  if (select count(*) from pg_trigger t join pg_class c on c.oid=t.tgrelid join pg_namespace n on n.oid=c.relnamespace where n.nspname='public' and c.relname=v_table and not t.tgisinternal and t.tgfoid='public.guard_frozen_gem_reward_version_v2()'::regprocedure and t.tgenabled in ('O','A'))<>1 then raise exception 'native_preparation_guard_missing:%',v_table;end if;\n end loop;\n if has_function_privilege('anon','public.native_gem_reward_reservations_released_v2()','execute') or has_function_privilege('authenticated','public.native_gem_reward_reservations_released_v2()','execute') or not has_function_privilege('service_role','public.native_gem_reward_reservations_released_v2()','execute')\n or has_function_privilege('anon','public.dungeon_shop_native_effect_chest_ready_v1()','execute') or has_function_privilege('authenticated','public.dungeon_shop_native_effect_chest_ready_v1()','execute') or not has_function_privilege('service_role','public.dungeon_shop_native_effect_chest_ready_v1()','execute') then raise exception 'native_preparation_acl_mismatch';end if;\nend $after$;\nselect 'native_gem_atomic_preparation_rehearsed' as result;\nrollback;\n";
const read=path=>readFileSync(new URL('../'+path,import.meta.url));
export function buildPreparationReview(profile,readSource=read){
 assert.ok(Object.hasOwn(profiles,profile),'profile must be fresh or chest-prepared');
 const chosen=profile==='fresh'?sources:[sources[0],sources[4]];
 const bodies=chosen.map(row=>{
  const bytes=readSource(row.path);
  const digest=createHash('sha1').update('blob '+bytes.length+'\0').update(bytes).digest('hex');
  assert.equal(digest,row.sha,'reviewed SQL changed: '+row.path);
  const sql=bytes.toString('utf8');
  const controls=sql.match(/^\s*(?:begin|commit|rollback);[ \t]*$/gim)??[];
  assert.equal(controls.length,row.wrapped?2:0,'unexpected transaction controls: '+row.path);
  if(!row.wrapped)return '-- Source '+row.path+' '+row.sha+'\n'+sql;
  assert.ok(/^begin;$/m.test(sql)&&/commit;\s*$/.test(sql),'outer transaction mismatch');
  return '-- Source '+row.path+' '+row.sha+'\n'+sql.replace(/^begin;\r?\n/m,'').replace(/commit;\s*$/,'');
 });
 return [pre,profiles[profile],...bodies,post].join('\n');
}
if(process.argv[1]&&pathToFileURL(process.argv[1]).href===import.meta.url){
 assert.equal(process.argv.length,3,'usage: node tools/build-native-gem-preparation-review.mjs fresh|chest-prepared');
 process.stdout.write(buildPreparationReview(process.argv[2]));
}
