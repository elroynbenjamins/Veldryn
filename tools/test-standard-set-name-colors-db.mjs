/** Owners of a standard animated set may save and show its name colour without VIP+ or Supporter.
 * Replays every migration in an in-memory PostgreSQL, so the real functions are tested. */
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import {migrationsDir,openDatabase,replay,replayPlan} from './replay-migrations-pglite.mjs';
const file='20261224200600_standard_set_name_colors_v1.sql',sql=fs.readFileSync(path.join(migrationsDir,file),'utf8');
const app=fs.readFileSync(path.join(migrationsDir,'../../../apps/mobile/src/core/ultra-luxe-name-gradients.ts'),'utf8');
const inSql=[...sql.matchAll(/\('(cosmetic:[^']+)','(#[0-9A-F]{6})'\)/g)].map(m=>[m[1].split(':')[1],m[2],m[1]]);
const inApp=[...app.matchAll(/'cosmetic:([a-z-]+):name',name:'[^']*',color:'(#[0-9A-F]{6})'/g)].map(m=>[m[1],m[2]]);
assert.equal(inApp.length,8);
assert.deepEqual(inSql.map(r=>r.slice(0,2)).sort(),inApp.sort(),'server and app must name the same colours');

const db=await openDatabase();
await replay(db,replayPlan());
await db.exec(sql);
const owner='00000000-0000-4000-8000-0000000000a1',other='00000000-0000-4000-8000-0000000000a2';
const [,color,frame]=inSql[0],foreign=inSql[1][1];
for(const [id,borders] of [[owner,[frame]],[other,[]]]){
 await db.query('insert into auth.users(id,email) values($1,$2) on conflict do nothing',[id,id+'@test.invalid']);
 await db.query("insert into public.online_game_states(account_id,state) values($1,$2::jsonb) on conflict(account_id) do update set state=excluded.state",[id,JSON.stringify({character:{id,name:'T'},account:{unlockedProfileBorderIds:borders}})]);
}
const save=async(id,mode,solid)=>{
 await db.query("select set_config('request.jwt.claim.sub',$1,false)",[id]);
 return db.query('select public.update_player_name_style_v1($1,$2,null,$3)',[mode,solid,'none']);
};
const shown=async()=>JSON.stringify((await db.query('select * from public.guild_identities($1::uuid[])',[[owner]])).rows);
await save(owner,'solid',color);
assert(JSON.stringify((await db.query('select * from public.player_name_styles_v1 where account_id=$1',[owner])).rows).includes(color));
await assert.rejects(save(owner,'solid',foreign),/VIP_PLUS_OR_SUPPORTER_REQUIRED/,'a colour of a set that is not owned');
await assert.rejects(save(other,'solid',color),/VIP_PLUS_OR_SUPPORTER_REQUIRED/,'an account without the set');
await assert.rejects(save(owner,'gradient',null),/REQUIRED|INVALID/,'gradients stay for Supporters');
const before=await shown();
await db.query("update public.online_game_states set state=jsonb_set(state,'{account,unlockedProfileBorderIds}','[]') where account_id=$1",[owner]);
const after=await shown();
assert(before.includes(color),'other players see the colour of an owned set');
assert(!after.includes(color),'without the set nobody sees the colour');
for(const role of ['anon','authenticated'])assert.equal((await db.query("select has_function_privilege($1,'private.standard_set_name_color_owned_v1(uuid,text)','execute') ok",[role])).rows[0].ok,false);
console.log('PASS: Premium set owners may use the colour of their set, and nobody else.');
