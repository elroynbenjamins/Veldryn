import {PGlite} from '@electric-sql/pglite';
import fs from 'node:fs';
const db=new PGlite();
await db.exec(`create schema private; create schema auth; create role anon; create role authenticated;
create function auth.uid() returns uuid language sql stable as $$ select nullif(current_setting('app.viewer',true),'')::uuid $$;
create table player_blocks(blocker_id uuid,blocked_id uuid);
create table player_profile_extensions(account_id uuid,visibility text,world_feed_opt_out boolean,bio text,achievement_showcase_ids text[],collection_showcase jsonb,record_showcase_ids text[],mastery_showcase_action_ids text[],selected_character_id uuid,favorite_skill_id text,favorite_companion_id text,revision integer);
create table player_profiles(account_id uuid,active_character_id uuid,display_name text,profile_title text,profile_background_id text);
create table online_game_states(account_id uuid,state jsonb);
create table private.adventurers_journal_state(account_id uuid,state jsonb);
create table guild_members(account_id uuid,guild_id uuid);
create table characters(account_id uuid,id uuid,name text,class_id text,level int,body_presentation text,profile_title text,profile_background_id text,updated_at timestamptz,created_at timestamptz,customization jsonb);
create table character_profile_showcases_v1(account_id uuid,character_id uuid,favorite_skill_id text,favorite_companion_id text,achievement_showcase_ids text[],collection_showcase jsonb,record_showcase_ids text[],mastery_showcase_action_ids text[]);
create function private.wave2_profile_icon_v1(jsonb,text,text) returns text language sql as $$select $3$$;
create function private.wave2_profile_owned_id_v1(jsonb,text,text) returns text language sql as $$select $3$$;`);
const root=new URL('../supabase/',import.meta.url);
// Reproduce real source evolution: November RPCs, then the actual December
// cosmetics helper and guarded patch. No simplified replacement RPCs.
const november=fs.readFileSync(new URL('migrations/20261126135034_profile_wave2_public_projection_v1.sql',root),'utf8');
await db.exec(november.slice(november.indexOf('CREATE OR REPLACE FUNCTION public.profile_public_v43'),november.indexOf('-- Smoke assertions')));
// Actual November Luxe wrapper and grant sanitization, before December's
// owned-animation patch. Only trusted grant lookup is fixture-backed.
await db.exec(`create role service_role; create function public.ultra_luxe_grants_server_v1(uuid) returns jsonb language sql as $$select '{}'::jsonb$$;`);
const luxe=fs.readFileSync(new URL('migrations/20261129171006_ultra_luxe_six_collection_authority.sql',root),'utf8');
await db.exec(luxe.slice(luxe.indexOf('create function private.ultra_luxe_project_hero_v1'),luxe.indexOf('create function private.ultra_luxe_project_state_v1')));
await db.exec(luxe.slice(luxe.indexOf('create function private.ultra_luxe_project_public_v1'),luxe.indexOf('-- Verified private name selection')));
const december=fs.readFileSync(new URL('migrations/20261220153000_profile_collection_ownership_v1.sql',root),'utf8');
await db.exec(december.slice(december.indexOf('create or replace function private.wave2_profile_owned_id_v1'),december.indexOf('-- Service-only permanent grant')));
await db.exec(fs.readFileSync(new URL('migrations/20261225180000_profile_record_showcase_privacy_v2.sql',root),'utf8'));
await db.exec(fs.readFileSync(new URL('tests/profile_record_showcase_privacy_v2.sql',root),'utf8'));
const owner='00000000-0000-0000-0000-000000000001', viewer='00000000-0000-0000-0000-000000000002', hero='00000000-0000-0000-0000-000000000003', hero2='00000000-0000-0000-0000-000000000004';
await db.exec(`insert into player_profile_extensions(account_id,visibility,selected_character_id,record_showcase_ids) values('${owner}','public','${hero}',array['highest_single_hit','longest_activity_seconds']); insert into player_profiles(account_id,active_character_id) values('${owner}','${hero}'); insert into characters(account_id,id,name,class_id,level) values('${owner}','${hero}','A','A',1),('${owner}','${hero2}','B','B',1); insert into character_profile_showcases_v1(account_id,character_id,record_showcase_ids) values('${owner}','${hero2}',array['highest_single_heal','highest_single_hit']); insert into private.adventurers_journal_state values('${owner}','{"records":{"highest_single_hit":{"value":900,"characterId":"${hero}"},"highest_single_heal":{"value":500,"characterId":"${hero2}"},"longest_activity_seconds":{"value":108000,"characterId":"${hero}"}}}'); set app.viewer='${viewer}';`);
await db.exec(`insert into public.online_game_states(account_id,state) values('${owner}','{"account":{"unlockedProfileBackgroundIds":["premium:owned:scene"]},"character":{"id":"${hero}","name":"A","classId":"A","profileBackgroundId":"premium:owned:scene"},"otherCharacters":[{"character":{"id":"${hero2}","name":"B","classId":"B","profileBackgroundId":"premium:unowned:scene","profileTitle":"Dragon Sovereign"}}]}');`);
const get=async id=>(await db.query('select public.profile_character_public_v1($1,$2) p',[owner,id])).rows[0].p;
const assert=(x,m)=>{if(!x)throw Error(m)};
assert(JSON.stringify((await get(hero)).recordShowcaseIds)==='["highest_single_hit"]','public first hero');
assert(JSON.stringify((await get(hero2)).recordShowcaseIds)==='["highest_single_heal"]','public second hero');
assert((await get(hero)).cosmeticsPreview===true,'owned December marker preserved');
assert((await get(hero2)).cosmeticsPreview===false,'unowned December marker denied');
assert((await get(hero2)).title==='New Adventurer','unowned Luxe title sanitized after record projection');
await db.exec("update player_profile_extensions set visibility='private'");assert(await get(hero)===null,'private outsider');
await db.exec(`set app.viewer='${owner}'`);assert((await get(hero)).recordEntries.highest_single_hit.value===900,'owner');
await db.exec(`set app.viewer='${viewer}'; update player_profile_extensions set visibility='guild'`);assert(await get(hero)===null,'guild outsider');
await db.exec(`insert into guild_members values('${owner}','00000000-0000-0000-0000-000000000005'),('${viewer}','00000000-0000-0000-0000-000000000005')`);assert(await get(hero)!==null,'guild viewer');
await db.exec(`insert into player_blocks values('${owner}','${viewer}')`);assert(await get(hero)===null,'blocked');
console.log('PASS actual SQL definitions and helper on PGlite stub schema, public/private/owner/guild/blocked and character isolation');await db.close();
