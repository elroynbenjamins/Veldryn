import assert from 'node:assert/strict';
import {appendFileSync} from 'node:fs';
const STAGING='https://iqfmmpvwanvvmxcftfxw.supabase.co';
const QUERY='https://api.supabase.com/v1/projects/iqfmmpvwanvvmxcftfxw/database/query';
const marker=process.env.EXPO_PUBLIC_IOS_SMOKE_RUN_ID;
const token=process.env.IOS_STAGING_CLEANUP_TOKEN;
const command=process.argv[2];
assert.equal(process.env.EXPO_PUBLIC_SUPABASE_URL,STAGING);
assert.equal(process.env.EXPO_PUBLIC_RELEASE_CHANNEL,'staging');
assert.match(marker??'',/^ios-[0-9]+-[0-9]+-[a-f0-9]{32}$/);
assert.ok(token,'Missing staging cleanup credential; no guest test may run.');
assert.ok(['prepare','cleanup'].includes(command));
async function sql(query,read_only){
 const response=await fetch(QUERY,{method:'POST',headers:{Authorization:'Bearer '+token,'Content-Type':'application/json'},body:JSON.stringify({query,read_only}),signal:AbortSignal.timeout(30000)});
 if(!response.ok)throw Error('Staging cleanup database API returned HTTP '+response.status);
 const rows=await response.json();
 if(!Array.isArray(rows))throw Error('Unexpected cleanup query result');
 return rows;
}
// Metadata is correlation only. The privileged runner creates a new, random marker,
// checks there was no matching user before the run, and never accepts a user-supplied ID.
const tagged=`raw_user_meta_data->>'veldryn_ios_smoke_run' = '${marker}'`;
if(command==='prepare'){
 const rows=await sql(`select clock_timestamp()::text as cutoff, has_table_privilege(current_user,'auth.users','DELETE') as can_delete, (select count(*)::int from auth.users where ${tagged}) as existing`,false);
 assert.equal(rows.length,1);assert.equal(rows[0].existing,0);assert.equal(rows[0].can_delete,true,'Cleanup token lacks deletion access.');
 const cutoff=new Date(rows[0].cutoff).toISOString();
 assert.match(cutoff,/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}\.\d{3}Z$/);
 appendFileSync(process.env.GITHUB_ENV,'IOS_SMOKE_CUTOFF='+cutoff+'\n');
 console.log('Staging cleanup preflight passed. No pre-existing tagged user.');
}else{
 const cutoff=process.env.IOS_SMOKE_CUTOFF;
 assert.match(cutoff??'',/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}\.\d{3}Z$/);
 const guard=`${tagged} and created_at >= '${cutoff}'::timestamptz and is_anonymous is true and coalesce(email,'')='' and coalesce(phone,'')='' and coalesce(email_change,'')='' and coalesce(phone_change,'')='' and not exists(select 1 from auth.identities i where i.user_id=auth.users.id and i.provider <> 'anonymous')`;
 const rows=await sql(`select id::text as id, (${guard}) as eligible from auth.users where ${tagged}`,true);
 if(rows.length===0){console.log('Cleanup verified: no tagged staging guest exists.');process.exit(0);}
 assert.equal(rows.length,1,'Multiple matching users; refusing deletion.');
 assert.equal(rows[0].eligible,true,'Tagged user no longer an eligible anonymous test account; refusing deletion.');
 const id=rows[0].id;assert.match(id,/^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/);
 // Stop simulator before this step. Delete exactly one eligible, freshly created
 // anonymous auth user; FK cascades remove associated gameplay rows. No broad deletes.
 const deleted=await sql(`delete from auth.users where id='${id}'::uuid and ${guard} and (select count(*) from auth.users where ${tagged})=1 returning id::text as id`,false);
 assert.equal(deleted.length,1);assert.equal(deleted[0].id,id);
 const verify=await sql(`select (select count(*)::int from auth.users where id='${id}'::uuid or ${tagged}) as users, (select count(*)::int from public.characters where account_id='${id}'::uuid) as characters, (select count(*)::int from public.online_game_states where account_id='${id}'::uuid) as saves, (select count(*)::int from auth.sessions where user_id='${id}'::uuid) as sessions, (select count(*)::int from auth.identities where user_id='${id}'::uuid) as identities`,true);
 assert.deepEqual(verify,[{users:0,characters:0,saves:0,sessions:0,identities:0}]);
 console.log('Cleanup verified: disposable guest, character, save, sessions and identities removed.');
}
