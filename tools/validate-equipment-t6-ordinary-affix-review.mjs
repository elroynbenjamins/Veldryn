import {readFileSync} from 'node:fs';
import assert from 'node:assert/strict';
function audit(d,source){
 const errors=[],check=(x,m)=>{if(!x)errors.push(m);};
 check(d.policy.releaseActivation===false&&d.policy.existingInstancesUnchanged&&d.policy.rarityCountsUnchanged&&d.policy.engineT6Unsupported&&d.policy.rawEnvelopeOnly&&d.policy.healingChannelSharedBudgetRequired,'authority');
 check(d.channels.length===15&&new Set(d.channels.map(x=>x.id)).size===15&&d.summary.rangeRows===90,'coverage');
 for(const x of d.channels){
 const line=source.split('\n').find(l=>l.trim().startsWith(x.id+':{id:'));
 check(line&&line.includes("unit:'"+x.unit+"'")&&!/tenacity|resolute/i.test(x.id),'channel '+x.id);
 const slots=line?[...line.matchAll(/'([^']+)'/g)].map(y=>y[1]).slice(2,-1):[];
 check(JSON.stringify(slots)===JSON.stringify(x.slots),'slots '+x.id);
 check(x.ranges.length===6&&x.ranges.every((q,i,a)=>q.tier===i+1&&Number.isSafeInteger(q.minBps)&&Number.isSafeInteger(q.maxBps)&&q.minBps>0&&q.maxBps>=q.minBps&&(!i||q.minBps>=a[i-1].minBps&&q.maxBps>a[i-1].maxBps)),'ranges '+x.id);
 check(x.t6SingleChannelRawUpperEnvelopeBps===x.slots.length*x.ranges[5].maxBps,'envelope '+x.id);
 }
 const policy=d.policy.specialization;
 check(policy.minimaUnchanged&&policy.oneSameStatPerPhysicalItem&&policy.noUniversalHardCapChange&&policy.rollDistributionPending&&policy.healingAliasesCannotDoubleApply,'specialization guardrails');
 check(d.supersedes.previousRanges.length===15,'prior range coverage');
 for(const x of d.channels){
  const prior=d.supersedes.previousRanges.find(y=>y.id===x.id);
  check(prior&&prior.ranges.length===6&&x.previousT6SingleChannelRawUpperEnvelopeBps===prior.t6SingleChannelRawUpperEnvelopeBps,'prior '+x.id);
  check(x.ranges.every((q,i)=>q.minBps===prior?.ranges[i]?.minBps&&q.maxBps>prior?.ranges[i]?.maxBps&&q.maxBps===Math.round(policy.maxCeilingByChannelBps[x.id]*policy.ceilingIndexByUnit[x.unit][i]/100/5)*5),'wider range '+x.id);
  check(x.t6SingleChannelRawUpperEnvelopeBps>x.previousT6SingleChannelRawUpperEnvelopeBps,'higher specialization '+x.id);
 }
 return errors;
}
const load=p=>readFileSync(new URL('../'+p,import.meta.url),'utf8');
const d=JSON.parse(load('docs/equipment-2-0/t6-ordinary-affix-tier-review-v1.json'));
assert.deepEqual(audit(d,load(d.source.path)),[]);
console.log('PASS Ashlands ordinary affix review');
