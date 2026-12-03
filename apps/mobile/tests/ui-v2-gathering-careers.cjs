const assert=require('node:assert/strict');
const fs=require('node:fs');const path=require('node:path');
const read=p=>fs.readFileSync(path.join(__dirname,'..',p),'utf8');
const src=read('src/content/gathering-career-reference-v2.ts'),rows=JSON.parse(src.match(/GATHERING_CAREER_RESOURCES_V2:readonly GatheringCareerResourceV2\[\]=([^\n]+);/)[1]);
assert.equal(rows.length,180);assert.equal(new Set(rows.map(r=>r.id)).size,180);
for(const skill of ['mining','woodcutting','fishing','herbalism'])for(let tier=1;tier<=9;tier++){const group=rows.filter(r=>r.skill===skill&&r.tier===tier);assert.equal(group.length,5);assert.equal(group.filter(r=>r.kind==='targeted_node').length,4);assert.equal(group.filter(r=>r.kind==='bonus_discovery').length,1);}
assert.ok(rows.filter(r=>r.tier>5).every(r=>r.seconds===null&&r.chance===null&&r.sourceLevel===null));
const screen=read('src/components/GatheringCareerV2Review.tsx'),review=read('src/dev/GameShellV2Review.tsx');
assert.match(screen,/not a separate node/);assert.match(screen,/not a verified entitlement/);assert.match(screen,/Herbalism tools/);
assert.match(review,/<GatheringCareerV2Review/);assert.doesNotMatch(read('App.tsx'),/GatheringCareerV2Review/);
for(const file of ['ClassSyncReferenceV2','PassiveTreeV2Modal','ChoiceLoadoutGearV2'])assert.doesNotMatch(read('src/components/'+file+'.tsx'),/['"] pp['"]/);
assert.match(read('src/components/PassiveTreeV2Modal.tsx'),/percentage_points/);
console.log('PASS: gathering catalogue, private navigation, display-only percent convention');
