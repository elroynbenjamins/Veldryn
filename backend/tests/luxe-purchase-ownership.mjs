// A bought cosmetic set survives the next save: the real SQL functions, and the projection the gameplay function runs.
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {PGlite} from '@electric-sql/pglite';
import {build} from 'esbuild';
const migration=name=>readFileSync(new URL('../supabase/migrations/'+name,import.meta.url),'utf8');
const authority=migration('20261129171006_ultra_luxe_six_collection_authority.sql'),grants=migration('20261222144129_profile_cosmetic_grants_v1.sql');
const fix=migration('20261225101641_luxe_purchase_ownership_v1.sql');
const cut=(from,to)=>{const a=authority.indexOf(from),b=authority.indexOf(to,a);assert.ok(a>=0&&b>a,from);return authority.slice(a,b);};
const root=new URL('../../',import.meta.url).pathname;
const {outputFiles}=await build({stdin:{contents:`export {withVerifiedUltraLuxeGrants} from './apps/mobile/src/core/ultra-luxe-grants';export {withoutDeletedProfileCosmetics} from './apps/mobile/src/core/deleted-profile-cosmetics';export {PROFILE_COSMETIC_GRANTS} from './backend/src/shared/profile-cosmetic-commerce';`,resolveDir:root,loader:'ts'},bundle:true,format:'esm',platform:'node',write:false,logLevel:'silent'});
const {withVerifiedUltraLuxeGrants,withoutDeletedProfileCosmetics,PROFILE_COSMETIC_GRANTS}=await import('data:text/javascript;base64,'+Buffer.from(outputFiles[0].contents).toString('base64'));
const FIELD={border:'unlockedProfileBorderIds',effect:'unlockedProfileEffectIds',icon:'unlockedProfileIconIds',background:'unlockedProfileBackgroundIds',title:'unlockedTitleIds',badge:'unlockedBadgeIds',name:'unlockedNameStyleIds'};

const db=await PGlite.create();
await db.exec(`create role anon;create role authenticated;create role service_role;create schema auth;create schema private;
create table auth.users(id uuid primary key);create function auth.uid() returns uuid language sql as 'select null::uuid';
create table public.online_game_states(account_id uuid primary key references auth.users(id),state jsonb,revision bigint not null default 1,updated_at timestamptz default now());
create table private.google_play_purchases_v1(purchase_token text primary key,account_id uuid,product_id text,entitlement_active boolean);`);
await db.exec(cut('create table private.ultra_luxe_collection_grants_v1','create function public.load_online_game_ultra_luxe_v1'));
await db.exec(grants);
const one=async(sql,args=[])=>Object.values((await db.query(sql,args)).rows[0])[0];
let n=0;
const player=async()=>{const id=`00000000-0000-4000-8000-${String(++n).padStart(12,'0')}`;await db.query('insert into auth.users values($1)',[id]);
 await db.query('insert into public.online_game_states(account_id,state) values($1,$2)',[id,{character:{id:'c',classId:'IRONWARDEN'},account:{unlockedProfileBorderIds:['earned-border']}}]);return id;};
const grant=(id,sku,key='play:token-'+id,source='verified_google_play')=>one('select public.profile_cosmetic_grant_server_v1($1,$2,$3,$4)',[id,sku,key,source]);
const owned=id=>one('select public.ultra_luxe_grants_server_v1($1)',[id]);
/** What the gameplay function reads, and then what the database makes of it when it is saved. */
const nextSave=async id=>{const list=await owned(id),state=await one('select state from public.online_game_states where account_id=$1',[id]);
 return one('select private.ultra_luxe_project_state_v1($1,$2)',[withoutDeletedProfileCosmetics(withVerifiedUltraLuxeGrants(state,list,true,true)),JSON.stringify(list)]);};
const missing=(state,row,skip=[])=>row.grants.filter(g=>!skip.includes(g.kind)&&!(state.account[FIELD[g.kind]]??[]).includes(g.id)).map(g=>g.kind);
// The first version of the SQL projection knows no Luxe portraits; 20261209230522 added them. The gameplay function adds them on every load.
const SQL_V1=['icon'];
const luxe=PROFILE_COSMETIC_GRANTS.filter(row=>row.tier==='luxe'),standard=PROFILE_COSMETIC_GRANTS.filter(row=>row.tier==='standard');
assert.equal(luxe.length,2);assert.equal(standard.length,8);

// The bug, as players had it.
const early=await player(),refunded=await player(),revoked=await player();
for(const [id,active] of [[early,true],[refunded,false],[revoked,true]]){await grant(id,luxe[1].sku);await db.query('insert into private.google_play_purchases_v1 values($1,$2,$3,$4)',['t'+id,id,luxe[1].sku,active]);}
assert.deepEqual(missing(await nextSave(early),luxe[1],SQL_V1),['border','background','title']);
await one("select public.set_ultra_luxe_grant_server_v1($1,'ascendant-stormforged-sovereign',true,'test')",[revoked]);await one("select public.set_ultra_luxe_grant_server_v1($1,'ascendant-stormforged-sovereign',false,'test')",[revoked]);

await db.exec(fix);
assert.deepEqual(await owned(early),['ascendant-stormforged-sovereign'],'an earlier buyer is repaired');
assert.deepEqual(missing(await nextSave(early),luxe[1],SQL_V1),[]);
assert.deepEqual(await owned(refunded),[],'a refunded purchase is not');assert.deepEqual(await owned(revoked),[],'nor a set that was taken away');
await grant(revoked,luxe[1].sku);assert.deepEqual(await owned(revoked),[],'a repeated receipt does not undo a revoke');
await assert.rejects(db.exec(fix),/LUXE_PURCHASE_GRANT_DRIFT/);

for(const row of PROFILE_COSMETIC_GRANTS)for(const source of ['verified_google_play','ops_comp']){
 const id=await player(),first=await grant(id,row.sku,'play:token-'+id,source);assert.equal(first.applied,true);
 const state=await nextSave(id),list=await owned(id);
 assert.deepEqual(missing(state,row,row.tier==='luxe'?SQL_V1:[]),[],row.sku);assert.ok(state.account.unlockedProfileBorderIds.includes('earned-border'));
 assert.deepEqual(missing(withVerifiedUltraLuxeGrants(state,list,true,true),row),[],row.sku+' after loading again');
 assert.deepEqual(list,row.tier==='luxe'?[row.collectionId]:[]);
 assert.equal((await grant(id,row.sku,'play:token-'+id,source)).replayed,true);
}
// No save yet: nothing is granted, and nothing is left behind.
const empty=`00000000-0000-4000-8000-${String(++n).padStart(12,'0')}`;await db.query('insert into auth.users values($1)',[empty]);
await assert.rejects(grant(empty,luxe[0].sku),/game_not_loaded/);assert.deepEqual(await owned(empty),[]);
await db.close();console.log('luxe-purchase-ownership: ok (10 sets, bought and comped)');
