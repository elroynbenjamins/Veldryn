import {strict as assert} from 'node:assert';
import {profileAchievementOptions,normalizeClaimedProfileAchievements} from '../src/core/profile-achievement-options';
const claim={id:'receipt_delver_1',name:'First Delve',category:'Expeditions',points:10,accountId:'private',requestId:'private'};
assert.deepEqual(normalizeClaimedProfileAchievements([claim]),[{id:'receipt_delver_1',name:'First Delve',category:'Expeditions',points:10}]);
const list=profileAchievementOptions({combatant_novice:1,old_earned:2},[claim,{id:'combatant_novice',name:'Wrong',category:'Unknown',points:0},{id:'invalid',name:'',category:'',points:-1}]);
assert.equal(list.length,3);assert.equal(list[0].label,'Combatant — Novice');assert.equal(list[2].label,'First Delve');assert.equal(profileAchievementOptions({},undefined).length,0);
console.log('PASS profile picker accepts verified optional catalogue metadata while preserving journal labels and historical IDs');
