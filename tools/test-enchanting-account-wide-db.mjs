/** In-memory PostgreSQL harness for the account-wide Enchanting foundation.
 * No network, no credentials, no saved data. The migration body is the real one;
 * only auth.users and online_game_states are fixtures.
 * Run with PGLITE_MODULE pointing at an isolated @electric-sql/pglite install.
 */
import {readFileSync} from 'node:fs';
import {resolve} from 'node:path';
import {createRequire} from 'node:module';
import {pathToFileURL,fileURLToPath} from 'node:url';
const root=resolve(fileURLToPath(new URL('..',import.meta.url)));
// Resolve from backend's own install so the suite runs from any working directory.
const moduleHref=process.env.PGLITE_MODULE
 ? pathToFileURL(process.env.PGLITE_MODULE).href
 : pathToFileURL(createRequire(resolve(root,'backend/package.json')).resolve('@electric-sql/pglite')).href;
const {PGlite}=await import(moduleHref);
const db=new PGlite();
const read=file=>readFileSync(resolve(root,'backend/supabase',file),'utf8');

const account='00000000-0000-0000-0000-0000000000a1';
const busy='00000000-0000-0000-0000-0000000000a2';
const charA='00000000-0000-0000-0000-0000000000b1';
const charB='00000000-0000-0000-0000-0000000000b2';

// char A keeps a larger second legacy mirror than its skills[] row; char B has
// only the skills[] row. Faith's merge rule takes max() per unique character.
const migratedState={
  character:{id:charA,enchantingXp:2500},
  skills:[{skillId:'enchanting',xp:1000,level:7}],
  otherCharacters:[{character:{id:charB},skills:[{skillId:'enchanting',xp:500,level:5}]}],
  account:{longTermAccountScopeId:account},
};
// An unclaimed gem merge must block the cutover.
const busyState={
  character:{id:charA},
  skills:[{skillId:'enchanting',xp:100,level:2}],
  account:{equipmentCraftingQueue:[{id:'gemcraft:1',recipeId:'gem_combine:effect_ember:g2',ownerCharacterId:charA,startedAtMs:1,completesAtMs:2}]},
};

try{
  await db.exec(`
  create role anon;create role authenticated;create role service_role;
  create schema auth;
  create table auth.users(id uuid primary key);
  create table public.online_game_states(account_id uuid primary key references auth.users(id) on delete cascade,state jsonb not null);
  insert into auth.users(id) values('${account}'),('${busy}');
  `);
  await db.query('insert into public.online_game_states(account_id,state) values($1,$2),($3,$4)',
    [account,JSON.stringify(migratedState),busy,JSON.stringify(busyState)]);
  await db.exec(read('migrations/20261220101500_enchanting_account_wide_foundation_v1.sql'));
  const results=await db.exec(read('tests/enchanting_account_wide_foundation_v1.sql'));
  const pass=results.flatMap(result=>result.rows ?? []).find(row=>typeof row.result==='string');
  if(!pass)throw new Error('suite produced no PASS row');
  console.log(pass.result);

  // The ops activation pass runs on the same schema, after the suite rolled back.
  await db.query(`update public.online_game_states set state=state #- '{account,equipmentCraftingQueue}' where account_id=$1`,[busy]);
  await db.exec(read('ops/enchanting-account-wide-activation-v1.sql'));
  const rows=(await db.query('select account_id,xp from public.account_enchanting_v1 order by account_id')).rows;
  if(rows.length!==2)throw new Error('activation did not migrate every playable account: '+JSON.stringify(rows));
  if(Number(rows.find(r=>r.account_id===account).xp)!==3000)throw new Error('activation merged the wrong total');
  const drift=(await db.query(`select count(*)::int as n from public.online_game_states s join public.account_enchanting_v1 a on a.account_id=s.account_id where s.state#>>'{account,enchantingProgress,xp}' is distinct from a.xp::text`)).rows[0].n;
  if(drift!==0)throw new Error('activation left the client mirror out of step');
  // The read-only census must parse and run against the same schema.
  await db.exec(read('ops/enchanting-account-wide-preview.sql'));
  // Re-running is a no-op.
  await db.exec(read('ops/enchanting-account-wide-activation-v1.sql'));
  console.log('PASS: activation pass migrates every playable account, keeps mirrors in step and is re-runnable');
}catch(error){console.error('FAIL: '+(error?.message??error));process.exitCode=1;}finally{await db.close();}
