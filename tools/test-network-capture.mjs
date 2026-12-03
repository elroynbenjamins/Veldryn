import assert from 'node:assert/strict';
import {evaluateCapture} from './check-network-capture.mjs';
const valid={schema:'veldryn-network-capture-v1',snapshot:{started:0,count:0,pending:0,abandoned:0,discontinuities:0,failures:0,evictedGroups:0,reportedResponseBytes:0,responsesWithLength:0,captureStartedAt:1000,captureEndedAt:31000,captureActive:false,rows:[]}};
const policy={maxStarted:0,minDurationMs:30000,operationLimits:{'function:gameplay':0}};
assert.equal(evaluateCapture(valid,policy).passed,true);
for(const patch of [{captureActive:true},{captureEndedAt:30999},{started:1,pending:1},{started:1,abandoned:1},{discontinuities:1},{started:1,count:1,failures:1},{evictedGroups:1},{count:1},{captureStartedAt:null},{started:-1}]){
 assert.equal(evaluateCapture({...valid,snapshot:{...valid.snapshot,...patch}},policy).passed,false);
}
const one={...valid,snapshot:{...valid.snapshot,started:1,count:1,rows:[{operation:'function:gameplay',count:1}]}};
assert.equal(evaluateCapture(one,{maxStarted:1,minDurationMs:30000}).passed,true);
assert.equal(evaluateCapture(one,{...policy,maxStarted:1}).passed,false);
assert.equal(evaluateCapture(one,{maxStarted:1,minDurationMs:30000,maxKnownResponseBytes:1000}).passed,false);
assert.equal(evaluateCapture({...one,snapshot:{...one.snapshot,responsesWithLength:1,reportedResponseBytes:999}},{maxStarted:1,minDurationMs:30000,maxKnownResponseBytes:1000}).passed,true);
assert.equal(evaluateCapture({...one,snapshot:{...one.snapshot,responsesWithLength:1,reportedResponseBytes:1001}},{maxStarted:1,minDurationMs:30000,maxKnownResponseBytes:1000}).passed,false);
assert.equal(evaluateCapture({...one,snapshot:{...one.snapshot,rows:[null]}},policy).passed,false);
console.log('PASS 17 capture budget cases (synthetic only)');
