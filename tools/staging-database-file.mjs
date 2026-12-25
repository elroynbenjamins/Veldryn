/**
 * Installs one committed migration on staging, for a live fix that has to be tried there before production.
 * First everything runs in a transaction that is rolled back, together with the check of that file; then the file is
 * installed and recorded, and the check runs once more. The check itself always rolls back.
 * Check: backend/supabase/ops/checks/<name of the migration>.sql, statements without begin or commit, raising an error when wrong.
 */
import {existsSync,readFileSync} from 'node:fs';
import {pathToFileURL} from 'node:url';

const STAGING='iqfmmpvwanvvmxcftfxw';
const root=new URL('../',import.meta.url);

export function requests(name,read=path=>readFileSync(new URL(path,root),'utf8'),exists=path=>existsSync(new URL(path,root))){
 if(!/^\d{14}_[a-z0-9_]+$/.test(name))throw Error('Give the name of a file in backend/supabase/migrations, without .sql');
 const file=`backend/supabase/migrations/${name}.sql`,checkFile=`backend/supabase/ops/checks/${name.slice(15)}.sql`;
 for(const path of [file,checkFile])if(!exists(path))throw Error(path+' does not exist');
 const sql=read(file),check=read(checkFile);
 // Outside a quoted body a line cannot start with these; the transaction around the file must stay ours.
 for(const text of [sql,check])if(/^\s*(begin|start\s+transaction|commit|rollback|abort)\s*;/im.test(text)||/^[^-]*\b(create|drop)\s+index\s+concurrently\b/im.test(text))throw Error('A file with its own transaction cannot be tried this way');
 const limits="set local lock_timeout='5s';set local statement_timeout='90s';\n",version=name.slice(0,14);
 const record=`insert into supabase_migrations.schema_migrations(version,name,statements) values('${version}','${name.slice(15)}',array['-- ${file} installed by tools/staging-database-file.mjs']) on conflict do nothing;\n`;
 return [
  ['tried and rolled back',`begin;${limits}${sql}\n;${check}\n;rollback;`],
  ['installed',`begin;${limits}${sql}\n;${record}commit;`],
  ['checked after the installation',`begin;${limits}${check}\n;rollback;`],
 ];
}

if(import.meta.url===pathToFileURL(process.argv[1]??'').href){
 const token=process.env.SUPABASE_ACCESS_TOKEN;if(!token)throw Error('SUPABASE_ACCESS_TOKEN is missing');
 for(const [what,query] of requests(process.argv[2]??'')){
  const started=Date.now();
  const response=await fetch(`https://api.supabase.com/v1/projects/${STAGING}/database/query`,{method:'POST',headers:{authorization:`Bearer ${token}`,'content-type':'application/json'},body:JSON.stringify({query}),signal:AbortSignal.timeout(120_000)});
  if(!response.ok){
   // This log is public: no ids, addresses or row contents.
   const text=(await response.text()).split(/\\n|\n/)[0].replace(/[0-9a-f]{8}-[0-9a-f-]{27}/gi,'<id>').replace(/\S+@\S+/g,'<mail>').slice(0,300);
   console.error(`FAILED: not ${what}. ${response.status} ${text}`);process.exit(1);
  }
  console.log(`PASS: ${what} (${((Date.now()-started)/1000).toFixed(1)} s)`);
 }
}
