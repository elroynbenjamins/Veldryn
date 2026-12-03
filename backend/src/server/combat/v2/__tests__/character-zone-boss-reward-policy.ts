import {strict as assert} from 'node:assert';
import {accountBossPityKey,characterBossRewardKey,reviewCharacterBossStatus,reviewCharacterBossVictory,ZONE_BOSS_REVIEW_RULESET,CHARACTER_ZONE_BOSS_REVIEW_RELEASED,type BossScope,type BossReceipt} from '../character-zone-boss-reward-policy';
const a:BossScope={accountId:'A',characterId:'tank',bossId:'BOSS_002'};
const b:BossScope={...a,characterId:'damage'};
const c:BossScope={...a,characterId:'support'};
const frost:BossScope={...a,bossId:'BOSS_003'};
const knight:BossScope={...a,bossId:'FALLEN_KNIGHT'};
const now=Date.UTC(2026,11,3,12),midnight=Date.UTC(2026,11,4),monday=Date.UTC(2026,11,7);
const receipt=(scope:BossScope,id:string,start:number,victory=true):BossReceipt=>({...scope,receiptId:id,startedAtMs:start,completedAtMs:start+1000,victory,mode:'rematch',ruleset:ZONE_BOSS_REVIEW_RULESET});
const rows=[receipt(a,'a1',now-1_800_000),receipt(a,'a2',now-1_200_000),receipt(a,'a3',now-600_000)];
const status=(scope:BossScope,history=rows,clock=now)=>reviewCharacterBossStatus(scope,history,[],clock);
assert.equal(CHARACTER_ZONE_BOSS_REVIEW_RELEASED,false);
assert.equal(status(a).remaining,0);assert.equal(status(a).canStart,false);
assert.equal(status(b).remaining,3);assert.equal(status(c).remaining,3);
assert.equal(status(frost).remaining,3);assert.equal(status(knight).remaining,3);
assert.equal(status(a).resetAtMs,monday);assert.equal(status(a,rows,midnight).remaining,0);assert.equal(status(a,rows,monday).remaining,3);assert.equal(status(frost).resetAtMs,monday);
assert.equal(status(knight).resetAtMs,monday);
const k=receipt(knight,'k1',now-3000);
assert.equal(status(knight,[k]).remaining,2);assert.equal(status(knight,[k],midnight).remaining,2);assert.equal(status(knight,[k],monday).remaining,3);
const fail=receipt(b,'b1',now-2000,false);
assert.equal(status(b,[...rows,fail]).remaining,3);assert.equal(status(b,[...rows,fail]).canStart,false);
assert.equal(status(c,[...rows,fail]).canStart,true);
assert.equal(reviewCharacterBossStatus(b,rows,[{...b,startedAtMs:now-1}],now).canStart,false);
assert.equal(reviewCharacterBossStatus(c,rows,[{...b,startedAtMs:now-1}],now).canStart,true);
assert.equal(status(a,[...rows,rows[0]]).victories,3);
assert.throws(()=>status(a,[...rows,{...rows[0],victory:false}]),/boss_receipt_conflict/);
assert.throws(()=>status(a,[receipt({...a,accountId:'B'},'x',now-5000)]),/foreign_account/);
assert.equal(accountBossPityKey(a,'gem'),accountBossPityKey(b,'gem'));
assert.notEqual(accountBossPityKey(a,'gem'),accountBossPityKey(frost,'gem'));
assert.notEqual(accountBossPityKey(a,'gem'),accountBossPityKey(a,'blueprint'));
assert.notEqual(characterBossRewardKey(a,'x'),characterBossRewardKey(b,'x'));
const v=receipt(b,'b2',now-400000);
const verify=(r:Readonly<BossReceipt>)=>JSON.stringify(r)===JSON.stringify(v);
const result=reviewCharacterBossVictory(b,rows,v,verify);
assert.equal(result.ordinaryRewardEligible,true);assert.equal(status(b,[...result.history]).remaining,2);
assert.equal(reviewCharacterBossVictory(b,result.history,v,verify).duplicate,true);
assert.equal(reviewCharacterBossVictory(b,result.history,v,verify).ordinaryRewardEligible,false);
assert.throws(()=>reviewCharacterBossVictory(a,rows,v,verify),/unverified_boss_receipt/);
assert.throws(()=>reviewCharacterBossVictory(b,rows,v,()=>false),/unverified_boss_receipt/);
assert.throws(()=>reviewCharacterBossVictory(a,rows,receipt(a,'a4',now-2000),()=>true),/character_boss_cap/);
assert.equal(reviewCharacterBossVictory(b,rows,fail,()=>true).ordinaryRewardEligible,false);
const crossing={...receipt(c,'cross',monday-500),completedAtMs:monday+500};
assert.equal(status(c,[crossing],monday+1000).victories,0);
assert.equal(status(c,[crossing],monday+1000).canStart,false); // original cooldown survives reset
assert.equal(reviewCharacterBossVictory(c,[],crossing,()=>true).ordinaryRewardEligible,true);
assert.equal(status(c,[crossing],monday+300000).canStart,true);
const fullRoster:BossReceipt[]=[];
for(const actor of [a,b,c])for(const bossId of ['FALLEN_KNIGHT','BOSS_002','BOSS_003'] as const)for(let i=0;i<3;i++){
 const scope={...actor,bossId};
 fullRoster.push(receipt(scope,scope.characterId+':'+bossId+':'+i,now-(3-i)*600000));
}
assert.equal(fullRoster.length,27);
for(const actor of [a,b,c])for(const bossId of ['FALLEN_KNIGHT','BOSS_002','BOSS_003'] as const){
 const scope={...actor,bossId};
 assert.equal(status(scope,fullRoster).remaining,0);
 assert.equal(status(scope,fullRoster,midnight).remaining,0);
 assert.equal(status(scope,fullRoster,monday).remaining,3);
}
console.log('PASS: independent character/boss cadence, UTC reset, defeat, cooldown, pending, shared boss pity identity, scope, cap, duplicate and crossing-reset review');
