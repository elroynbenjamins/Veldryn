/** Offline acceptance checker for sanitized Admin QA captures. No network access. */
import {readFileSync} from 'node:fs';
import {pathToFileURL} from 'node:url';
export function evaluateCapture(capture,policy){
 const reasons=[];
 const integer=v=>Number.isSafeInteger(v)&&v>=0;
 if(capture?.schema!=='veldryn-network-capture-v1'||!capture.snapshot||!policy||!integer(policy.maxStarted)||!integer(policy.minDurationMs))return {passed:false,reasons:['invalid capture or policy']};
 const s=capture.snapshot;
 for(const key of ['started','count','pending','abandoned','discontinuities','failures','evictedGroups','reportedResponseBytes','responsesWithLength'])if(!integer(s[key]))reasons.push('invalid '+key);
 if(s.captureActive!==false||!integer(s.captureStartedAt)||!integer(s.captureEndedAt)||s.captureEndedAt-s.captureStartedAt<policy.minDurationMs)reasons.push('capture must be stopped after required duration');
 if(s.pending||s.abandoned||s.discontinuities)reasons.push('unfinished or interrupted capture');
 if(s.started!==s.count+s.pending+s.abandoned||s.failures>s.count||s.responsesWithLength>s.count)reasons.push('inconsistent totals');
 if(s.started>policy.maxStarted)reasons.push('request ceiling exceeded');
 if(s.failures>0)reasons.push('request failures');
 if(policy.maxKnownResponseBytes!==undefined){
  if(!integer(policy.maxKnownResponseBytes))reasons.push('invalid byte ceiling');
  if(s.responsesWithLength!==s.count)reasons.push('unknown response lengths');
  if(s.reportedResponseBytes>policy.maxKnownResponseBytes)reasons.push('response byte ceiling exceeded');
 }
 if(!Array.isArray(s.rows))reasons.push('missing request groups');
 else if(s.rows.some(row=>!row||typeof row.operation!=='string'||!integer(row.count)))reasons.push('invalid request groups');
 else if(policy.operationLimits!==undefined){
  if(s.evictedGroups)reasons.push('incomplete operation coverage');
  if(!policy.operationLimits||typeof policy.operationLimits!=='object'||Array.isArray(policy.operationLimits))reasons.push('invalid operation limits');
  else for(const [operation,max] of Object.entries(policy.operationLimits)){
   if(!integer(max))reasons.push('invalid operation ceiling');
   else if(s.rows.filter(row=>row.operation===operation).reduce((sum,row)=>sum+row.count,0)>max)reasons.push(operation+' ceiling exceeded');
  }
 }
 if(Array.isArray(s.rows)){
  if(s.rows.some(row=>!row||typeof row.operation!=='string'||!integer(row.count)))reasons.push('invalid request groups');
  else if(!s.evictedGroups&&s.rows.reduce((sum,row)=>sum+row.count,0)!==s.count)reasons.push('group totals inconsistent');
 }
 return {passed:reasons.length===0,reasons,started:s.started,completed:s.count,knownResponseBytes:s.reportedResponseBytes,lengthCoverage:s.count?s.responsesWithLength/s.count:null};
}
if(process.argv[1]&&import.meta.url===pathToFileURL(process.argv[1]).href){
 const [capturePath,policyPath]=process.argv.slice(2);
 if(!capturePath||!policyPath){console.error('Usage: node tools/check-network-capture.mjs capture.json policy.json');process.exitCode=2;}
 else{try{const result=evaluateCapture(JSON.parse(readFileSync(capturePath,'utf8')),JSON.parse(readFileSync(policyPath,'utf8')));console.log(JSON.stringify(result,null,2));if(!result.passed)process.exitCode=1;}catch(error){console.error(error.message);process.exitCode=2;}}
}
