import assert from 'node:assert/strict';
import {reviewMobileLayoutV2,reviewGridCellWidthV2} from '../apps/mobile/src/core/mobile-layout-v2-review.ts';
let cases=0;
for(const width of [320,360,390,412])for(const height of [568,640,844])for(const font of [1,1.25,1.5,2]){
 const policy=reviewMobileLayoutV2(width,height,font);
 assert.equal(policy.compact,width<375||font>=1.25);
 assert.equal(policy.largeText,font>=1.5);
 assert.equal(policy.stackFields,width<350||font>=1.3);
 assert.equal(policy.short,height<650);
 assert(policy.treeFooterMaxHeight<=height*.38);
 for(const inset of [40,56,80]){
  const available=width-inset,gap=5;
  const cell=reviewGridCellWidthV2(available,policy.gearColumns,gap);
  assert(cell>=44);
  assert(cell*policy.gearColumns+gap*(policy.gearColumns-1)<=available);
  assert(available-(cell*policy.gearColumns+gap*(policy.gearColumns-1))<policy.gearColumns);
  cases++;
 }
}
assert.deepEqual(reviewMobileLayoutV2(NaN,0,NaN),reviewMobileLayoutV2(320,568,1));
for(const [width,columns,gap] of [[0,2,5],[320,0,5],[320,2,-1],[NaN,2,5]])assert.equal(reviewGridCellWidthV2(width,columns,gap),0);
console.log('PASS: '+cases+' measured-grid combinations, 48 viewport policies and invalid-input checks');
