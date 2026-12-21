/** Co-op and expeditions resolve a whole saved build.
 *
 * The keystone families a member's Stat Tree grants are published onto the
 * loadout record, attested by the frozen snapshot's hash, and handed to the
 * shared engine as one grant per member. Two properties matter most here:
 *
 *  - Publication is additive. A build that grants no keystones publishes and
 *    freezes exactly as it does today, hash included, so nothing already
 *    queued or published is invalidated by shipping the field.
 *  - Execution has its own release gate. Until it is set, a run that carries
 *    grants resolves on the same path and to the same replay as one that
 *    does not.
 */
import {strict as assert} from 'node:assert';
import {createHash} from 'node:crypto';
import {keystoneGrantsFromSnapshots,resolveAndFreezeLoadout,type AuthoritativeLoadoutRecord} from '../loadout-snapshots';
import {resolveExpeditionCombat} from '../../combat/expedition-combat-service';
import {launchPlayer} from '../../combat/content/launch-combat';
import {RESOURCE_BY_CLASS_V2} from '../../combat/v2/resource-runtime';

const baseRecord=():AuthoritativeLoadoutRecord=>{
 const kit=launchPlayer('Dawnkeeper',25);
 return {accountId:'acct-1',characterId:'char-1',classId:'DAWNKEEPER',loadoutId:'current',revision:4,
  characterLevel:25,dungeonUnlocked:true,legalEquipment:true,capabilities:['restore','mitigate','utility'],
  abilities:structuredClone(kit.abilities),
  stats:{characterId:'char-1',classId:'DAWNKEEPER',displayName:'Keystone Member',level:25,...kit.stats}};
};
const freeze=(record:AuthoritativeLoadoutRecord)=>resolveAndFreezeLoadout({accountId:record.accountId,
 characterId:record.characterId,loadoutId:record.loadoutId,expectedRevision:record.revision,
 minLevel:1,syncLevel:25,repository:{getOwnedLoadout:()=>record}});

// Additive: a build without keystones is byte-for-byte the snapshot it is today.
const plain=freeze(baseRecord());
assert.equal(plain.statTreeEffectFamilies,undefined,'no keystones must leave no trace on the snapshot');
assert.deepEqual(keystoneGrantsFromSnapshots([plain]),[],'a legacy party grants nothing');

// With keystones the families are carried, sorted, and covered by the hash.
const keyed=freeze({...baseRecord(),statTreeEffectFamilies:['effect2_predator','effect2_momentum']});
assert.deepEqual(keyed.statTreeEffectFamilies,['effect2_momentum','effect2_predator']);
assert.notEqual(keyed.snapshotHash,plain.snapshotHash,'published keystones must be attested, not free-floating');
const [grant]=keystoneGrantsFromSnapshots([plain,keyed]);
assert.equal(keystoneGrantsFromSnapshots([plain,keyed]).length,1,'only members with keystones produce a grant');
assert.equal(grant.actorId,'char-1');
assert.deepEqual(grant.families,['effect2_momentum','effect2_predator']);
assert.ok(/^[a-f0-9]{64}$/.test(grant.buildDigest));
// The digest is of the frozen snapshot, so a later revision is a different build.
assert.notEqual(keystoneGrantsFromSnapshots([freeze({...baseRecord(),revision:5,
 statTreeEffectFamilies:['effect2_predator','effect2_momentum']})])[0].buildDigest,grant.buildDigest);

// Execution. The party is opted into the 2.0 runtime the keystones need.
const party=(['Ironwarden','Wayfinder','Ravager','Dawnkeeper'] as const).map(id=>({
 ...launchPlayer(id,60),
 combatV2:{version:2 as const,resource:RESOURCE_BY_CLASS_V2[id.toUpperCase() as keyof typeof RESOURCE_BY_CLASS_V2],specializationId:'QA'}}));
const room=(statTreeGrants?:Parameters<typeof resolveExpeditionCombat>[0]['statTreeGrants'])=>
 resolveExpeditionCombat({runId:'keystone-room',nodeIndex:1,serverSeed:'keystone-seed',
  encounterId:'ROOT_GUARDIANS',players:structuredClone(party),maxDurationMs:20000,statTreeGrants});
const hex=(seed:string)=>createHash('sha256').update(seed).digest().toString('hex');
const grants=party.slice(0,2).map((actor,index)=>({actorId:actor.id,buildDigest:hex(actor.id),
 families:index===0?['effect2_momentum']:['effect2_predator']}));

delete process.env.STAT_TREE_EFFECT_GEM_AUTHORITY;
const control=room();
assert.equal(room(grants).resultJson.eventDigest,control.resultJson.eventDigest,
 'a run that carries grants must resolve identically until the gate is set');

process.env.STAT_TREE_EFFECT_GEM_AUTHORITY='true';
try{
 const granted=room(grants);
 assert.notEqual(granted.resultJson.eventDigest,control.resultJson.eventDigest,
  'with the gate set, both members\u2019 keystones must execute');
 assert.equal(room(grants).resultJson.eventDigest,granted.resultJson.eventDigest,'the granted run stays deterministic');

 // A member that already carries legacy effect gems keeps them: the two gem
 // generations never share one actor's channels, and that member is skipped
 // rather than failing the room for the other three.
 const mixed=[{...party[0],effectGems:[{familyId:'effect_predator',copies:1,resonance:1 as const,totalValue:.05}]},...party.slice(1)];
 const mixedRoom=resolveExpeditionCombat({runId:'keystone-room',nodeIndex:1,serverSeed:'keystone-seed',
  encounterId:'ROOT_GUARDIANS',players:structuredClone(mixed),maxDurationMs:20000,statTreeGrants:[grants[0]]});
 assert.ok(mixedRoom.resultJson.eventDigest,'a member with legacy gems must not fail the room');

 // A grant for somebody who is not in this encounter is dropped, not refused.
 assert.equal(room([{actorId:'not-in-this-run',buildDigest:hex('absent'),families:['effect2_momentum']}])
  .resultJson.eventDigest,control.resultJson.eventDigest);
}finally{delete process.env.STAT_TREE_EFFECT_GEM_AUTHORITY;}

console.log('PASS: co-op publishes, attests and executes a saved build\u2019s keystones, dark until its gate is set');
