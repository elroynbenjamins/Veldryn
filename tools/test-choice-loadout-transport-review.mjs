import assert from 'node:assert/strict';
import {createChoiceLoadoutTransportV2} from '../apps/mobile/src/core/choice-loadout-transport-v2.ts';
let account='A',calls=[],reply={status:200,ok:true,body:{ok:true,view:{characterId:'C'},receiptRevision:null}},switchOnPost=false;
const transport=createChoiceLoadoutTransportV2({accountId:'A',characterId:'C',policyVersion:'V',session:async()=>({accountId:account,accessToken:'token'}),post:async(body,token)=>{calls.push({body,token});if(switchOnPost)account='B';return {status:reply.status,ok:reply.ok,json:async()=>reply.body};}});
assert.equal((await transport.read('C','V')).ok,true);
assert.deepEqual(calls[0],{body:{characterId:'C',policyVersion:'V'},token:'token'});
await assert.rejects(transport.read('other','V'),/scope/);assert.equal(calls.length,1);
account='B';await assert.rejects(transport.read('C','V'),/session/);assert.equal(calls.length,1);account='A';
const command={characterId:'C',policyVersion:'V',requestId:'same',request:{action:'tree',slot:1,expectedRevision:2,operation:{kind:'allocate',nodeId:'root'}}};
for(const status of [401,404,408,429,500,503,426]){
 reply={status,ok:false,body:{ok:false,error:'failure',definitive:true}};
 assert.equal((await transport.send(command)).definitive,false);
}
for(const status of [400,409]){
 reply={status,ok:false,body:{ok:false,error:'rejected',definitive:true}};
 assert.equal((await transport.send(command)).definitive,true);
}
reply={status:200,ok:true,body:{ok:true,view:{characterId:'C'},receiptRevision:3}};
assert.equal((await transport.send(command)).receiptRevision,3);
assert.deepEqual(calls.at(-1).body,command);
reply.body={ok:true,view:null,receiptRevision:3};assert.equal((await transport.send(command)).definitive,false);
switchOnPost=true;await assert.rejects(transport.send(command),/session/);
console.log('PASS: authenticated scope, exact request, conservative errors, account switch and malformed readback');
