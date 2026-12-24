/**
 * World Boss chat emotes: the migration that adds the three emotes to the chat ownership rule, on the rule production
 * runs today, with its rollback. Runs on a disposable embedded Postgres.
 *
 *   node backend/tests/world-boss-chat-emotes-v112.mjs
 */
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {PGlite} from '@electric-sql/pglite';
const sql=name=>readFileSync(new URL('../supabase/'+name,import.meta.url),'utf8');
const before=sql('migrations/20261125104500_frostfall_chat_emote_ownership.sql');
const migration=sql('migrations/20261224170000_world_boss_chat_emote_ownership_v1.sql');
const rollback=sql('release-candidates/world_boss_chat_emote_ownership_v1.rollback.sql');
const OWNER='11111111-1111-4111-8111-111111111111',OTHER='22222222-2222-4222-8222-222222222222',NEW='33333333-3333-4333-8333-333333333333';
const EMOTES=['emote_rooted','emote_sunforged_flex','emote_frozen_tears'];
const db=await PGlite.create();
try{
 await db.exec('create role anon;create role authenticated;'+
  'create table public.online_game_states(account_id uuid primary key,state jsonb not null);'+
  'create table public.chat_messages(id serial primary key,account_id uuid not null,body text);');
 await db.exec(before);
 await db.exec('create trigger chat_emote_entitlements_v1 before insert or update of body on public.chat_messages for each row execute function public.enforce_chat_guild_emote_ownership_v1();');
 await db.query('insert into public.online_game_states values($1,$2),($3,$4)',[OWNER,JSON.stringify({account:{unlockedEmoteIds:[...EMOTES,'emote_cozy_hearth']}}),OTHER,JSON.stringify({account:{}})]);
 const say=(account,body)=>db.query('insert into public.chat_messages(account_id,body) values($1,$2)',[account,body]);
 const locked=(account,body)=>assert.rejects(()=>say(account,body),/CHAT_EMOTE_LOCKED/,body);
 // Today a World Boss emote is ordinary text, so anybody can send it.
 await say(OTHER,':emote_rooted:');
 await db.exec(migration);
 for(const id of EMOTES){await say(OWNER,'gg :'+id+':');await locked(OTHER,'gg :'+id+':');await locked(NEW,':'+id+':');}
 // Everything else keeps its rule.
 await say(OTHER,'hello :male_01: :female_05:');await say(OTHER,'plain text :not_an_emote:');
 await say(OWNER,':emote_cozy_hearth:');await locked(OTHER,':emote_cozy_hearth:');await locked(OTHER,':male_06:');await locked(OTHER,':pet_set_a_01:');
 await assert.rejects(()=>say(OWNER,EMOTES.map(id=>':'+id+':').join('')),/CHAT_EMOTE_LIMIT/);
 // An edit is checked as well; applying the file twice is harmless; the trigger function is not callable by players.
 await say(OTHER,'draft');
 await assert.rejects(()=>db.query('update public.chat_messages set body=$1 where body=$2',[':emote_rooted:','draft']),/CHAT_EMOTE_LOCKED/);
 await db.exec(migration);await locked(OTHER,':emote_frozen_tears:');
 for(const role of ['anon','authenticated'])
  assert.equal((await db.query("select has_function_privilege($1,'public.enforce_chat_guild_emote_ownership_v1()','execute') as ok",[role])).rows[0].ok,false);
 await db.exec(rollback);await say(OTHER,':emote_rooted:');await locked(OTHER,':emote_cozy_hearth:');
 // A rule somebody changed in the meantime is not overwritten.
 await db.exec("create or replace function public.enforce_chat_guild_emote_ownership_v1() returns trigger language plpgsql as $$begin return new;end$$;");
 await assert.rejects(()=>db.exec(migration),/not the one this migration was written for/);
 console.log('world-boss-chat-emotes-v112: PASS');
}finally{await db.close();}
