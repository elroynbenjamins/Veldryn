/** Disposable embedded PostgreSQL exercises the actual SQL projection using a canonical social RPC fixture.
 * No live records are read. The fixture's guild RPC only returns canonical entitled styles when auth.uid has the viewer. */
import assert from 'node:assert/strict';
import {PGlite} from '@electric-sql/pglite';
import {createRequire} from 'node:module';
import {readFileSync} from 'node:fs';
const require=createRequire(import.meta.url);
const {readWorldBossPublicBoardV114,projectWorldBossPublicBoardV114}=require('../dist/online/backend/src/server/combat/v2/world-boss-public-rankings-v114.js');
const {worldBossBoardViewV108}=require('../dist/online/backend/src/server/combat/v2/world-boss-rankings-v108.js');
const db=await PGlite.create();
const ids=Array.from({length:9},(_,i)=>`11111111-1111-4111-8111-11111111111${i}`);
const [viewer,other,hidden,blocked,reverse,deleted,noChar,guild,guildOther]=ids;
const pg={query:async(sql,params)=>({rows:(await db.query(sql,params)).rows}),async transaction(work){await db.query('begin');try{const result=await work(pg);await db.query('commit');return result;}catch(e){await db.query('rollback');throw e;}}};
try{
 await db.exec(`create schema auth;
 create function auth.uid() returns uuid language sql stable as $$ select nullif(current_setting('request.jwt.claim.sub',true),'')::uuid $$;
 create table public.player_profiles(account_id uuid primary key,social_name text,display_name text);
 create table public.characters(id uuid primary key,account_id uuid,created_at timestamptz not null,name text);
 create table public.player_profile_extensions(account_id uuid primary key,visibility text);
 create table public.player_blocks(blocker_id uuid,blocked_id uuid);
 create table public.guild_members(account_id uuid,guild_id uuid);
 create table public.guild_fixture(account_id uuid,guild_tag text,guild_tag_color_id text,style jsonb);
 create function public.guild_identities(p_account_ids uuid[]) returns table(account_id uuid,guild_tag text,guild_tag_color_id text,player_name_style jsonb)
 language sql stable as $$ select g.account_id,g.guild_tag,g.guild_tag_color_id,g.style from public.guild_fixture g
 where auth.uid() is not null and g.account_id=any(p_account_ids) $$;`);
 for(const [i,id] of ids.entries()){
  if(id!==deleted)await db.query('insert into public.player_profiles values($1,$2,$3)',[id,i===0?'Viewer Social':i===1?'Canonical Social':i===7?'Guild Social':null,'Legacy Social '+i]);
  if(id!==noChar){await db.query('insert into public.characters values($1,$2,$3,$4)',[`21111111-1111-4111-8111-11111111111${i}`,id,'2026-01-02','Later Secret '+i]);await db.query('insert into public.characters values($1,$2,$3,$4)',[`31111111-1111-4111-8111-11111111111${i}`,id,'2026-01-01','First Secret '+i]);}
  const style=i===1?{mode:'gradient',gradientColors:['#55E6D1','#58A6FF','#A978FF'],animation:'flow'}:i===7?{mode:'solid',solidColor:'#61C7FF'}:i===0?{mode:'solid',solidColor:'#FF7FA8'}:{mode:'solid',solidColor:'unsafe'};
  await db.query('insert into public.guild_fixture values($1,$2,$3,$4::jsonb)',[id,'ABC','winter-hearth-2026',JSON.stringify(style)]);
 }
 await db.query("insert into public.player_profile_extensions values($1,'private'),($2,'guild'),($3,'guild')",[hidden,guild,guildOther]);
 await db.query('insert into public.player_blocks values($1,$2),($3,$1)',[viewer,blocked,reverse]);
 await db.query('insert into public.guild_members values($1,$1),($2,$1),($3,$3)',[viewer,guild,guildOther]);
 const rows=ids.map((accountId,i)=>({accountId,displayName:'Old Character '+i,attempts:1,creditedDamage:10000-i*500,impact:.1,bestAttemptDamage:10000-i*500,reachedAtMs:100+i,party:[{classId:'IRONWARDEN',level:50}]}));
 const legacy=worldBossBoardViewV108(rows,'damage',viewer);
 const projected=await readWorldBossPublicBoardV114(pg,viewer,legacy);
 assert.equal(projected.schema,'wb_public_ranks_v114');assert.equal(projected.totalRanked,legacy.totalRanked);
 assert.deepEqual(projected.top.map(r=>[r.rank,r.creditedDamage]),legacy.top.map(r=>[r.rank,r.creditedDamage]));
 assert.equal(projected.viewer.displayName,'Viewer Social');assert.equal(projected.top[1].displayName,'Canonical Social');
 assert.deepEqual(projected.top[1].nameStyle,{mode:'gradient',gradientColors:['#55E6D1','#58A6FF','#A978FF'],animation:'flow'});
 assert.equal(projected.top[1].guildTag,'ABC');assert.equal(projected.top[7].displayName,'Guild Social');
 for(const i of [2,3,4,5,6,8])assert.deepEqual(projected.top[i],{rank:legacy.top[i].rank,isViewer:false,creditedDamage:legacy.top[i].creditedDamage,displayName:'Adventurer'});
 assert.doesNotMatch(JSON.stringify(projected),/accountId|party|First Secret|Later Secret|Old Character|unsafe/);
 assert.equal((await db.query('select auth.uid() as uid')).rows[0].uid,null,'viewer claim must not persist after transaction');
 await db.query('update public.player_profiles set social_name=$2 where account_id=$1',[other,'New Social']);
 const fresh=await readWorldBossPublicBoardV114(pg,viewer,legacy);assert.equal(fresh.top[1].displayName,'New Social','live public identity is not a stale attempt snapshot');
 await db.query("update public.guild_fixture set style='{\"mode\":\"default\"}' where account_id=$1",[other]);
 assert.equal((await readWorldBossPublicBoardV114(pg,viewer,legacy)).top[1].nameStyle,undefined,'no paid style when canonical authority returns default');
 const empty=projectWorldBossPublicBoardV114(legacy,[]);assert.ok(empty.top.every(r=>r.displayName==='Adventurer'));
 assert.equal(legacy.top[1].displayName,'Old Character 1');assert.ok(legacy.top[1].party.length,'old wire untouched');
 const source=readFileSync(new URL('../src/server/combat/v2/world-boss-public-rankings-v114.ts',import.meta.url),'utf8');
 assert.match(source,/order by c.created_at,c.id limit 1/);assert.doesNotMatch(source,/online_game_states|state->/);
 console.log('PASS World Boss V114: live social names, valid canonical colors/tags, first-character existence/order, guild/blocked/private/deleted/missing redaction, no wire account/party, rank parity, transaction-local claim');
}finally{await db.close();}
