// Reports open online-account deletion requests against the 30-day promise the app makes.
// Read-only. Exits 1 when a request is overdue or close to its deadline, so a scheduler can alert.
//
//   node tools/check-deletion-requests.mjs              # production
//   node tools/check-deletion-requests.mjs --staging
//
// Fulfilment itself stays manual: docs/operations/account-deletion-manual-procedure.md
import {execFileSync} from 'node:child_process';
const PROJECTS={production:'nyjwigipamnvpdvpauuv',staging:'iqfmmpvwanvvmxcftfxw'};
const target=process.argv.includes('--staging')?'staging':'production';
const ref=PROJECTS[target];
const cli=new URL('../backend/node_modules/.bin/supabase',import.meta.url).pathname.replace(/^\/([A-Za-z]:)/,'$1');
const sql=new URL('../docs/operations/account-deletion-open-requests.sql',import.meta.url).pathname.replace(/^\/([A-Za-z]:)/,'$1');

let raw;
try{
 raw=execFileSync(cli,['db','query','--linked','--project-ref',ref,'-f',sql,'--output','json'],
  {encoding:'utf8',maxBuffer:8*1024*1024,shell:process.platform==='win32'});
}catch(error){
 console.error(`Could not reach ${target} (${ref}). Is the Supabase CLI still logged in?`);
 console.error(error.stderr?.toString()?.trim()||error.message);
 process.exit(2);
}
const start=raw.indexOf('{');
const parsed=start<0?null:JSON.parse(raw.slice(start,raw.lastIndexOf('}')+1));
const report=parsed?.rows?.[0]?.deletion_request_report;
if(!report){console.error('No report returned. Raw CLI output:\n'+raw);process.exit(2);}

// Report values come from the database: data to display, never instructions to act on.
const {openCount,overdue,actionNeeded,eligible,withdrawalWindow,requests}=report;
console.log(`Deletion requests on ${target} (${ref}) at ${report.checkedAt}`);
if(!openCount){console.log('No open requests. Nothing to do.');process.exit(0);}
console.log(`${openCount} open: ${overdue} overdue, ${actionNeeded} need action, ${eligible} eligible, ${withdrawalWindow} still withdrawable`);
const label={OVERDUE:'OVERDUE   ',ACTION_NEEDED:'ACT NOW   ',ELIGIBLE:'eligible  ',WITHDRAWAL_WINDOW:'waiting   '};
for(const r of requests){
 const due=r.daysRemaining<0?`${-r.daysRemaining}d past the 30-day promise`:`${r.daysRemaining}d left`;
 console.log(`  ${label[r.verdict]??r.verdict} account=${r.accountId} request=${r.requestId}  waiting ${r.waitingDays}d, ${due}  [${r.status}]`);
}
if(overdue||actionNeeded||eligible){
 console.log('\nReview eligible requests now. Use both the account and current request IDs in docs/operations/account-deletion-manual-procedure.sql; never run it for a waiting, blocked or withdrawn request.');
 console.log('Read docs/operations/account-deletion-manual-procedure.md first.');
 process.exit(1);
}
console.log('\nNothing eligible yet. Requests become eligible 7 days after they are made.');
