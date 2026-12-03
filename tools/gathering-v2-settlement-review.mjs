// Isolated 2.0 fixture. NOT a reward issuer, authenticated receipt, runtime import or DB adapter.
import {createHmac} from 'node:crypto';
import {catalogue,gatheringReviewView} from './gathering-v2-resource-review.mjs';
import {settleFractionalYield} from './gathering-v2-yield-review.mjs';
import {reviewModifiers} from './gathering-v2-modifier-review.mjs';
const sources=new Map(catalogue.resources.filter(r=>r.source.kind==='targeted_node').map(r=>[r.source.candidateNodeId,r]));
const MAX_MS=24*60*60*1000;
const validId=x=>typeof x==='string'&&/^[A-Za-z0-9_:-]{1,128}$/.test(x)&&!['constructor','prototype','__proto__'].includes(x);
const safe=x=>Number.isSafeInteger(x)&&x>=0;
const deny=reason=>({reason,releaseEnabled:false,mayGrant:false,mayCommit:false,mayTrade:false,sourceVerified:false});
const methods=Object.freeze({
 balanced:Object.freeze({time:10000,yield:10000,rare:10000}),
 quick:Object.freeze({time:8500,yield:9000,rare:7500}),
 careful:Object.freeze({time:11800,yield:10000,rare:15000}),
 bountiful:Object.freeze({time:11200,yield:12000,rare:10000})
});
const methodFloors={balanced:1,quick:20,careful:45,bountiful:70};
const snapshots=new WeakMap();
const validSecret=s=>typeof s==='string'&&s.length>=16&&s.length<=256;
// A trusted-service-shaped fixture constructor. Nothing here authenticates a real player.
export function makeReviewSnapshot(input,fixtureSecret){
 if(!validSecret(fixtureSecret))return deny('invalid_fixture_secret');
 if(!input||!validId(input.accountId)||!validId(input.characterId)||!validId(input.activityId)||!validId(input.nodeId)||!safe(input.startedAtMs)||!safe(input.revision)||!safe(input.professionLevel)||input.professionLevel<1)return deny('invalid_snapshot');
 const r=sources.get(input.nodeId);if(!r)return deny('unknown_node');
 const loc=r.source.authoredLocation??r.source.locationCandidate;
 if(input.skillId!==r.skill||input.zoneId!==loc.zoneId||(input.areaId??null)!==loc.areaId)return deny('source_mismatch');
 if(input.professionLevel<loc.unlockLevel)return deny('profession_level');
 const method=input.method??'balanced';
 if(!Object.hasOwn(methods,method)||input.professionLevel<methodFloors[method]||(r.skill!=='herbalism'&&method!=='balanced'))return deny('method_locked');
 const modifier=reviewModifiers({skill:r.skill,level:input.professionLevel,activeTools:input.activeTools??[],specialization:input.specialization??null,season:input.season??null,weather:input.weather??null});
 if(!modifier.bonusesBps)return deny(modifier.reason);
 const bonuses=Object.freeze({...modifier.bonusesBps});
 const rule=methods[method],cycleMs=Math.round(r.preview.seconds*1000*rule.time/(10000+bonuses.speed));
 const rare=gatheringReviewView(r.skill,r.tier).find(x=>x.source.kind==='bonus_discovery');
 const snapshot=Object.freeze({accountId:input.accountId,characterId:input.characterId,activityId:input.activityId,nodeId:input.nodeId,skillId:r.skill,itemId:r.itemId,rareId:rare.itemId,startedAtMs:input.startedAtMs,lastClaimAtMs:input.startedAtMs,revision:input.revision,ordinal:0,remainderMs:0,yieldRemainder:0,method,cycleMs,min:r.preview.quantityMin,max:r.preview.quantityMax,rareBp:Math.min(10000,Math.round(rare.preview.bonusChance*rule.rare*(1+bonuses.rare/10000))),yieldBp:Math.round(rule.yield*(1+bonuses.yield/10000)),bonusesBps:bonuses});
 snapshots.set(snapshot,fixtureSecret);
 return {...deny('review_only'),snapshot};
}
function randomBp(secret,s,ordinal,kind){
 const key=JSON.stringify([s.accountId,s.characterId,s.activityId,s.nodeId,s.startedAtMs,ordinal,kind]);
 return createHmac('sha256',secret).update(key).digest().readUInt32BE(0)/4294967296;
}
// Preview complete actions only. Use immutable, source-owned snapshot + absolute ordinal
// so splitting a claim cannot reroll an action. Excess capped time is consumed.
export function previewClaim(snapshot,nowMs){
 if(!snapshot||!snapshots.has(snapshot))return deny('untrusted_snapshot');
 const fixtureSecret=snapshots.get(snapshot);
 if(!safe(nowMs)||nowMs<snapshot.lastClaimAtMs)return deny('invalid_claim_time');
 const delta=nowMs-snapshot.lastClaimAtMs,eligible=Math.min(delta,MAX_MS);
 const progress=snapshot.remainderMs+eligible,actions=Math.floor(progress/snapshot.cycleMs);
 if(!safe(snapshot.ordinal+actions)||!safe(snapshot.revision+1))return deny('counter_overflow');
 let raw=0,rare=0;
 for(let i=0;i<actions;i++){
  const ordinal=snapshot.ordinal+i;
  raw+=snapshot.min+Math.floor(randomBp(fixtureSecret,snapshot,ordinal,'yield')*(snapshot.max-snapshot.min+1));
  if(randomBp(fixtureSecret,snapshot,ordinal,'rare')<snapshot.rareBp/10000)rare++;
 }
 const {quantity,remainderBps}=settleFractionalYield(raw,snapshot.yieldBp,snapshot.yieldRemainder);
 const next=Object.freeze({...snapshot,lastClaimAtMs:nowMs,revision:snapshot.revision+1,ordinal:snapshot.ordinal+actions,remainderMs:progress%snapshot.cycleMs,yieldRemainder:remainderBps});
 snapshots.set(next,fixtureSecret);
 return {...deny('review_only'),expectedRevision:snapshot.revision,elapsedMs:eligible,discardedMs:delta-eligible,actions,previewItems:[...(quantity?[{itemId:snapshot.itemId,quantity}]:[]),...(rare?[{itemId:snapshot.rareId,quantity:rare}]:[])],next};
}
// Simulates ONLY a single compare-and-swap boundary. No database or real state writes.
// Replaying a previously consumed revision is denied, even with a matching fixture.
export function makeFixtureLedger(initial){
 if(!snapshots.has(initial))throw Error('untrusted_snapshot');
 let current=initial;
 const carries=new Map(),usedActivities=new Set([initial.activityId]);
 return Object.freeze({read:()=>current,previewAndAdvance(expectedRevision,nowMs){
  if(expectedRevision!==current.revision)return deny('stale_revision');
  const result=previewClaim(current,nowMs);
  if(result.next){current=result.next;carries.set(current.itemId,current.yieldRemainder);}
  return result;
 },previewAndSwitch(expectedRevision,nowMs,request){
  if(expectedRevision!==current.revision)return deny('stale_revision');
  if(!request||request.accountId!==current.accountId||request.characterId!==current.characterId||usedActivities.has(request.activityId))return deny('activity_identity');
  const settled=previewClaim(current,nowMs);
  if(!settled.next)return settled;
  // Validate target before advancing either snapshot or remainder ledger.
  const proposed=makeReviewSnapshot({...request,startedAtMs:nowMs,revision:settled.next.revision},snapshots.get(current));
  if(!proposed.snapshot)return proposed;
  carries.set(current.itemId,settled.next.yieldRemainder);
  const next=Object.freeze({...proposed.snapshot,yieldRemainder:carries.get(proposed.snapshot.itemId)??0});
  snapshots.set(next,snapshots.get(current));usedActivities.add(next.activityId);current=next;
  return {...settled,next,previousItemId:settled.next.itemId};
 }});
}
