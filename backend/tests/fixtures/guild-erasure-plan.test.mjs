import test from 'node:test';
import assert from 'node:assert/strict';
import {planGuildAccountDeparture as plan} from './guild-erasure-plan.mjs';
const DAY=86400000,nowMs=100*DAY;
const uid=n=>'00000000-0000-4000-8000-'+String(n).padStart(12,'0');
const guild={id:uid(99),ownerAccountId:uid(1)};
const member=(n,role,joined=1,active=99,extra={})=>({guildId:guild.id,accountId:uid(n),role,joinedAtMs:joined*DAY,lastActiveAtMs:active*DAY,accountExists:true,deletionPending:false,...extra});
const leader=member(1,'leader',0,99,{deletionPending:true});
const input=(members,extra={})=>({accountId:uid(1),guild,members,nowMs,...extra});
test('officer first, then oldest join and UUID tie-break; no mutation',()=>{
 const members=[leader,member(2,'member'),member(4,'officer',4),member(3,'officer',4)];
 const before=JSON.stringify(members);
 assert.deepEqual(plan(input(members)),{action:'transfer_then_leave',guildId:guild.id,accountId:uid(1),expectedOwner:uid(1),successorAccountId:uid(3),successorExpectedRole:'officer'});
 assert.equal(JSON.stringify(members),before);
});
test('inactive, missing and deleting accounts are excluded',()=>{
 const members=[leader,member(2,'officer',1,79),member(3,'officer',1,99,{deletionPending:true}),member(4,'officer',1,99,{accountExists:false}),member(5,'member')];
 assert.equal(plan(input(members)).successorAccountId,uid(5));
});
test('no active successor and sole membership never disband automatically',()=>{
 assert.deepEqual(plan(input([leader])),{action:'review',reason:'sole_member'});
 assert.deepEqual(plan(input([leader,member(2,'member',1,79)])),{action:'review',reason:'no_active_successor'});
});
test('ordinary departure does not transfer guild ownership',()=>{
 const m=member(2,'member',1,99,{deletionPending:true});
 assert.deepEqual(plan(input([{...leader,deletionPending:false},m],{accountId:uid(2)})),{action:'leave',guildId:guild.id,accountId:uid(2),expectedOwner:uid(1),expectedRole:'member'});
 assert.deepEqual(plan(input([],{guild:null})),{action:'no_membership'});
});
test('fails closed on inconsistent, duplicate and unapproved snapshots',()=>{
 assert.equal(plan(input([leader,member(2,'leader')])).reason,'ownership_mismatch');
 assert.equal(plan(input([leader,leader])).reason,'invalid_membership');
 assert.equal(plan(input([leader],{guild:{...guild,ownerAccountId:uid(2)}})).reason,'ownership_mismatch');
 assert.equal(plan(input([{...leader,deletionPending:false}])).reason,'deletion_not_pending');
 assert.equal(plan(input([leader,member(2,'officer',1,101)])).reason,'invalid_membership');
 assert.equal(plan(input([leader,member(2,'officer',1,99,{guildId:uid(98)})])).reason,'invalid_membership');
 assert.equal(plan(input([leader],{guild:null})).reason,'missing_guild');
 assert.equal(plan(input([leader],{accountId:uid(2)})).reason,'membership_mismatch');
});
