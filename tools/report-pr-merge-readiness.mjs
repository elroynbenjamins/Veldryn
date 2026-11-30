// Read-only merge triage. Requires Node 22+ and a read-only GitHub token.
// This is not a merge gate: required-check policy must be verified separately.
import assert from 'node:assert/strict';

function classifyReport({failed, pending, flags, nonSuccess}) {
  if (failed.length) return 'investigate failed checks';
  if (pending.length) return 'wait for checks';
  if (flags.length) return 'review merge state';
  if (nonSuccess.length) return 'review skipped, neutral or unknown conclusions';
  return 'visible checks complete — verify policy';
}
function flagReport(row, flag) {
  row.flags.push(flag);
  row.classification = classifyReport(row);
}
function summarize(pr, checks, statuses, currentHead, baseTip) {
  const failed = [], pending = [], nonSuccess = [];
  for (const c of checks) {
    const name = (c.app?.slug || 'unknown-app') + ': ' + c.name;
    if (c.head_sha !== pr.head.sha) { pending.push(name + ' (wrong SHA)'); continue; }
    if (c.status !== 'completed') pending.push(name);
    else if (['failure','cancelled','timed_out','action_required','startup_failure','stale'].includes(c.conclusion)) failed.push(name);
    else if (c.conclusion !== 'success') nonSuccess.push(name + ' (' + String(c.conclusion) + ')');
  }
  for (const s of statuses) {
    const name = 'status: ' + s.context;
    if (s.state === 'failure' || s.state === 'error') failed.push(name);
    else if (s.state !== 'success') pending.push(name);
  }
  const flags = [];
  if (pr.state !== 'open') flags.push('not open');
  if (pr.draft) flags.push('draft');
  if (pr.base.ref !== 'main') flags.push('stacked / non-main target');
  if (currentHead !== pr.head.sha) flags.push('head changed during read');
  if (pr.base.sha !== baseTip) flags.push('base moved / merge snapshot needs refresh');
  if (pr.mergeable !== true || pr.mergeable_state !== 'clean') flags.push('merge state: ' + String(pr.mergeable_state));
  if (!checks.length && !statuses.length) flags.push('no visible checks');
  const classification = classifyReport({failed, pending, flags, nonSuccess});
  return {number:pr.number,title:pr.title,head:pr.head.sha,base:pr.base.ref,baseSha:pr.base.sha,
    classification,flags,failed,pending,nonSuccess,
    successfulChecks:checks.filter(c=>c.head_sha===pr.head.sha&&c.status==='completed'&&c.conclusion==='success').length,
    requiredPolicy:'not verified',mergeAuthorized:false};
}

function selfTest() {
  const sha='a'.repeat(40), base='b'.repeat(40);
  const p={number:1,title:'test',state:'open',draft:false,head:{sha},base:{ref:'main',sha:base},mergeable:true,mergeable_state:'clean'};
  const c={name:'core',app:{slug:'github-actions'},head_sha:sha,status:'completed',conclusion:'success'};
  const run=(pr=p,checks=[c],statuses=[],head=sha,tip=base)=>summarize(pr,checks,statuses,head,tip);
  assert.equal(run().classification,'visible checks complete — verify policy');
  assert.equal(run().mergeAuthorized,false);
  assert.equal(run().requiredPolicy,'not verified');
  assert.equal(run(p,[{...c,conclusion:'failure'}]).failed.length,1);
  assert.equal(run(p,[{...c,conclusion:'cancelled'}]).failed.length,1);
  assert.equal(run(p,[{...c,status:'queued',conclusion:null}]).pending.length,1);
  assert.equal(run(p,[{...c,head_sha:base}]).pending.length,1);
  assert.equal(run(p,[{...c,conclusion:'skipped'}]).nonSuccess.length,1);
  assert.equal(run(p,[],[]).flags.includes('no visible checks'),true);
  assert.equal(run({...p,draft:true}).flags.includes('draft'),true);
  assert.equal(run({...p,base:{ref:'feature',sha:base}}).flags.includes('stacked / non-main target'),true);
  assert.equal(run(p,[c],[],base).flags.includes('head changed during read'),true);
  assert.equal(run(p,[c],[],sha,sha).flags.includes('base moved / merge snapshot needs refresh'),true);
  assert.equal(run(p,[c],[{context:'external',state:'error'}]).failed.length,1);
  assert.equal(run({...p,mergeable_state:'unstable'}).classification,'review merge state');
  assert.equal(run(p,[{...c,conclusion:'skipped'}]).classification,'review skipped, neutral or unknown conclusions');
  assert.equal(run(p,[{...c,conclusion:'neutral'}]).classification,'review skipped, neutral or unknown conclusions');
  assert.equal(run(p,[{...c,conclusion:null}]).classification,'review skipped, neutral or unknown conclusions');
  const moved=run(); flagReport(moved,'main moved during report');
  assert.equal(moved.classification,'review merge state');
  const changed=run(); flagReport(changed,'PR metadata changed during read');
  assert.equal(changed.classification,'review merge state');
  const blocked=run(p,[{...c,conclusion:'failure'}]); flagReport(blocked,'main moved during report');
  assert.equal(blocked.classification,'investigate failed checks');
  assert.equal(changed.mergeAuthorized,false);
  console.log('PASS: 22 read-only merge triage assertions');
}

const api = 'https://api.github.com';
async function get(path, token) {
  if (!path.startsWith('/repos/') || path.includes('://')) throw Error('Unsupported API path');
  const res=await fetch(api+path,{method:'GET',redirect:'error',headers:{
    Authorization:'Bearer '+token,Accept:'application/vnd.github+json','X-GitHub-Api-Version':'2022-11-28'
  },signal:AbortSignal.timeout(20000)});
  if (!res.ok) throw Error('GitHub read failed (HTTP '+res.status+') for '+path);
  return res.json();
}
async function pages(path, token, key) {
  const items=[];
  for(let page=1;page<=30;page++){
    const data=await get(path+(path.includes('?')?'&':'?')+'per_page=100&page='+page,token);
    const batch=key?data[key]:data;
    if(!Array.isArray(batch))throw Error('Missing API collection');
    items.push(...batch);
    if(batch.length<100){
      if(key && Number.isInteger(data.total_count) && items.length!==data.total_count)throw Error('Incomplete collection');
      return items;
    }
  }
  throw Error('Pagination limit exceeded; refuse partial result');
}
async function main() {
  const args=process.argv.slice(2);
  if(args.length===1&&args[0]==='--self-test'){selfTest();return;}
  const token=process.env.GH_TOKEN||process.env.GITHUB_TOKEN;
  const repo=process.env.GITHUB_REPOSITORY||'elroynbenjamins/Veldryn';
  if(!token)throw Error('Set GH_TOKEN or GITHUB_TOKEN to a read-only token');
  if(!/^[\w.-]+\/[\w.-]+$/.test(repo))throw Error('Invalid repository');
  if(args.some(x=>!/^[1-9]\d*$/.test(x)))throw Error('Use PR numbers or no arguments');
  const root='/repos/'+repo;
  const mainRef=await get(root+'/branches/main',token);
  const selected=args.length?await Promise.all([...new Set(args)].map(n=>get(root+'/pulls/'+n,token))):
    (await pages(root+'/pulls?state=open',token)).filter(p=>!p.draft&&p.base.ref==='main');
  const rows=[];
  for(const initial of selected){
    // Full PR detail, not the list endpoint's potentially absent merge state.
    const pr=await get(root+'/pulls/'+initial.number,token);
    if(!/^[a-f0-9]{40}$/.test(pr.head.sha))throw Error('Invalid PR head SHA');
    const commit=root+'/commits/'+pr.head.sha;
    const checks=await pages(commit+'/check-runs?filter=latest',token,'check_runs');
    const statuses=await pages(commit+'/status',token,'statuses');
    const fresh=await get(root+'/pulls/'+pr.number,token);
    const row=summarize(pr,checks,statuses,fresh.head.sha,mainRef.commit.sha);
    if(fresh.state!==pr.state||fresh.draft!==pr.draft||fresh.base.ref!==pr.base.ref||fresh.base.sha!==pr.base.sha||fresh.mergeable!==pr.mergeable||fresh.mergeable_state!==pr.mergeable_state||fresh.merge_commit_sha!==pr.merge_commit_sha)flagReport(row,'PR metadata changed during read');
    rows.push(row);
  }
  const endMain=await get(root+'/branches/main',token);
  if(endMain.commit.sha!==mainRef.commit.sha)for(const row of rows)flagReport(row,'main moved during report');
  const failures={};
  for(const r of rows)for(const f of new Set(r.failed))failures[f]=(failures[f]||0)+1;
  console.log(JSON.stringify({repository:repo,mainSnapshot:mainRef.commit.sha,readOnly:true,requiredPolicy:'not verified',sharedFailures:failures,prs:rows},null,2));
}
main().catch(error=>{console.error(error.message);process.exitCode=1;});
