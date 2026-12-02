import assert from 'node:assert/strict';
import {gearDraftIssueV2,changeGearDraftV2,sameGearDraftV2,compareGearRowsV2} from '../apps/mobile/src/core/choice-loadout-gear-draft-v2.ts';
const item=(instanceId,slot,hands=null,eligible=true)=>({instanceId,slot,tier:'T1',requiredLevel:1,eligible,display:{label:instanceId,rarity:'common',quality:50,hands,primary:[],bonus:[],innate:[]}});
const opts=[item('one','weapon','one'),item('two','weapon','two'),item('pair','weapon','dual'),item('shield','offhand'),item('locked','ring',null,false),{...item('missing','helmet'),display:null}];
let draft={weapon:'one',offhand:'shield'};
assert.equal(gearDraftIssueV2(draft,opts),null);
for(const id of ['two','pair']){
 const next=changeGearDraftV2(draft,opts,'weapon',id);
 assert.equal(next.offhand,'shield');assert.match(gearDraftIssueV2(next,opts),/one-handed/);
 assert.equal(gearDraftIssueV2(changeGearDraftV2(next,opts,'offhand',null),opts),null);
}
assert.equal(changeGearDraftV2(draft,opts,'ring','locked'),null);
assert.equal(changeGearDraftV2(draft,opts,'helmet','missing'),null);
assert.equal(changeGearDraftV2(draft,opts,'ring','shield'),null);
assert.equal(changeGearDraftV2(draft,opts,'weapon','foreign'),null);
assert.equal(gearDraftIssueV2({offhand:'shield'},opts),'Offhand requires a one-handed weapon.');
assert.equal(gearDraftIssueV2({weapon:'one',ring:'one'},opts),'Review duplicate equipment.');
assert.equal(sameGearDraftV2(draft,{offhand:'shield',weapon:'one'}),true);
assert.equal(sameGearDraftV2(draft,{weapon:'one'}),false);
const old=[{key:'attack',label:'Attack',value:10,unit:'flat'},{key:'haste',label:'Haste',value:2,unit:'percent'}];
const next=[{key:'attack',label:'Attack',value:15,unit:'flat'},{key:'haste',label:'Haste',value:3,unit:'percentage_points'},{key:'ward',label:'Ward',value:1,unit:'percent'}];
const rows=compareGearRowsV2(old,next);
assert.deepEqual(rows.map(r=>[r.id,r.current,r.candidate]),[['attack|flat',10,15],['haste|percent',2,null],['haste|percentage_points',null,3],['ward|percent',null,1]]);
console.log('PASS: gear draft ownership/slot/grip checks, explicit offhand removal, stable comparison of stat units, no invented missing values.');
