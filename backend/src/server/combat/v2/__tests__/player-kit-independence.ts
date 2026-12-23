import assert from 'node:assert/strict';
import {launchPlayer} from '../../content/launch-combat';
import {playerBaseAbilityV2} from '../extra-active-skills';
import {CLASS_NAMES_V2,SKILL_IDENTITIES_V2} from '../skill-catalog';

// Every skill a player can equip needs a base definition, whatever launchPlayer()'s
// synthetic kit contains. A missing one makes the server reject that player's build.
for(const skill of SKILL_IDENTITIES_V2)
 assert.ok(playerBaseAbilityV2(skill.name,skill.classId,launchPlayer(CLASS_NAMES_V2[skill.classId],25).abilities),
  skill.classId+' '+skill.name+' has no base definition');
// Hexweaver's synthetic kit was retuned for dungeon tests; its real skills were not.
const needle=playerBaseAbilityV2('Arcane Needle','HEXWEAVER',launchPlayer('Hexweaver',25).abilities)!;
assert.equal(needle.cooldownMs,5000);
const thread=playerBaseAbilityV2('Black Thread','HEXWEAVER',[])!;
assert.equal(thread.castTimeMs,600);
assert.ok(!thread.effects.some(effect=>effect.kind==='debuff'));
const nullScript=playerBaseAbilityV2('Null Script','HEXWEAVER',[])!;
assert.ok(nullScript.effects.some(effect=>effect.kind==='interrupt')&&nullScript.aiCondition==='target_casting');
console.log('PASS: '+SKILL_IDENTITIES_V2.length+' player skills keep their own base definition');
